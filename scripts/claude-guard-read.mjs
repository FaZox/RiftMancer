// Garde-fou Claude Code (hook PreToolUse sur Read) : refuse la lecture
// COMPLÈTE d'un fichier texte de plus de 40 Ko. Claude doit alors chercher
// (Grep) ou lire une plage (offset/limit). Les images/PDF passent.
import { statSync, readFileSync } from 'node:fs';

const LIMIT = 40 * 1024;
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
const p = input.tool_input || {};
if (!p.file_path || p.limit || p.offset) process.exit(0);
if (/\.(png|jpe?g|gif|webp|svg|pdf|ipynb)$/i.test(p.file_path)) process.exit(0);
let size = 0;
try { size = statSync(p.file_path).size; } catch { process.exit(0); }
if (size <= LIMIT) process.exit(0);
process.stderr.write(
  `Garde-fou tokens : ${p.file_path} fait ${Math.round(size / 1024)} Ko. ` +
  `Cherche d'abord avec Grep (-n) puis lis seulement la plage utile avec offset/limit.`
);
process.exit(2);
