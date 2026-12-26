// Garde-fou Claude Code (hook UserPromptSubmit) : quand le contexte devient
// lourd, ajoute UNE ligne pour que Claude propose /clear ou une nouvelle
// session (l'historique entier est renvoyé à chaque appel).
// Taille = tokens réels du dernier appel, lus en fin de transcript ; à défaut
// (autre format, ex. Codex), taille du fichier.
import { openSync, fstatSync, readSync, closeSync, readFileSync } from 'node:fs';

const WARN = 120_000; // tokens de contexte (dont ~62 k de socle fixe)
const WARN_BYTES = 1.5 * 1024 * 1024; // secours sans compteur de tokens
const TAIL = 4 * 1024 * 1024; // seule la fin du transcript est lue

function contextTokens(path) {
  const fd = openSync(path, 'r');
  let lines;
  let size;
  try {
    size = fstatSync(fd).size;
    const buf = Buffer.alloc(Math.min(size, TAIL));
    readSync(fd, buf, 0, buf.length, size - buf.length);
    lines = buf.toString('utf8').split('\n');
  } finally { closeSync(fd); }
  for (let i = lines.length - 1; i >= 0; i--) {
    let row;
    try { row = JSON.parse(lines[i]); } catch { continue; }
    if (row.isSidechain) continue;
    if (row.subtype === 'compact_boundary') return 0; // vient d'être compacté
    const u = row.type === 'assistant' && row.message?.usage;
    if (!u) continue;
    const total = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0)
      + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
    if (total) return total;
  }
  return size >= WARN_BYTES ? WARN : 0;
}

let tokens = 0;
try {
  tokens = contextTokens(JSON.parse(readFileSync(0, 'utf8')).transcript_path);
} catch { process.exit(0); }
if (tokens < WARN) process.exit(0);
process.stdout.write(
  `[Garde-fou tokens] Contexte lourd (≥ ${Math.floor(tokens / 1000)} k tokens). ` +
  `Si cette demande n'a pas de lien avec la précédente, le signaler en une ligne à l'utilisateur ` +
  `et proposer /clear ou une nouvelle session.\n`
);
