// Garde-fou Claude Code (hook PreToolUse) contre les sorties trop longues.
// 1. Bash : un grep qui affiche le contenu de fichiers .md (docs/dev a des lignes
//    de plusieurs Ko) sans `cut -c` ni comptage/liste → refusé avec la commande à utiliser.
// 2. Grep (outil) en mode content sur des .md ou docs/ → refusé (même raison).
// 3. Navigateur read_page / get_page_text sans max_chars → refusé (max_chars ≤ 3000).
import { readFileSync } from 'node:fs';

const PAGE_MAX = 3000;
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
const tool = input.tool_name || '';
const p = input.tool_input || {};

const deny = (msg) => { process.stderr.write(`Garde-fou tokens : ${msg}`); process.exit(2); };
const mdTarget = (s) => /(\.md\b|docs\/|DEV_NOTES)/.test(s || '');

if (tool === 'Bash') {
  // Heredocs et texte entre guillemets ignorés (messages de commit) : seule la commande compte.
  const cmd = (p.command || '')
    .replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\1\b/g, '')
    .replace(/"[^"]*"|'[^']*'/g, '""');
  const safe = /cut -c|\s-[a-zA-Z]*[lLc][a-zA-Z]*\b|--count|--files-with-matches|\s-o\b|wc -l/.test(cmd);
  const risky = cmd.split(/[;&\n]|\|\|/).some(seg => /\b(grep|rg)\b/.test(seg) && mdTarget(seg));
  if (risky && !safe) {
    deny('grep sur des .md/docs affiche des lignes de plusieurs Ko. Ajoute `| cut -c1-200` '
      + '(ou -l / -c pour lister/compter), puis lis la plage utile avec sed -n ou Read offset/limit.');
  }
  process.exit(0);
}

if (tool === 'Grep') {
  const content = p.output_mode === 'content';
  if (content && !p['-o'] && (mdTarget(p.path) || mdTarget(p.glob))) {
    deny('Grep en mode content sur des .md/docs renvoie des lignes énormes. '
      + 'Utilise Bash `grep -n MOT fichier | cut -c1-200`, ou output_mode files_with_matches/count.');
  }
  process.exit(0);
}

if (/Claude_Browser__(read_page|get_page_text)$/.test(tool) && !p.max_chars) {
  deny(`ajoute max_chars (≤ ${PAGE_MAX}) ; pour read_page, filter "interactive" ou find pour viser un bouton par son nom.`);
}
process.exit(0);
