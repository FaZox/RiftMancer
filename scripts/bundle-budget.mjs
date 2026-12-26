/**
 * Budget du bundle (npm run bundle:budget, après `vite build`) :
 * échoue si le chunk d'entrée ou le total des `dist/assets/*.js` dépasse le budget.
 * Mesure du 2026-12-19 (après manualChunks) : entrée 17 119 o, total 2 366 938 o.
 * Mesure L16 (2026-12-19, + VirtualList) : entrée 18 317 o, total 2 444 028 o → budget total abaissé à 2 520 000 (+3 %).
 * Budget = mesure + 10 % de marge (un budget « mesure − 10 % » échouerait dès
 * la première exécution). Le resserrer à chaque vague.
 * 2026-12-25 : total relevé à 2 870 000 o (mesure 2 815 415 o + 2 %), décision de l'utilisateur :
 * boosters, scellé et moments ajoutés depuis le 19/12. Entrée inchangée.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
export const BUDGET = { entry: 18_900, total: 2_870_000 };

/** Taille des .js de dist/assets et nom du chunk d'entrée (celui que index.html charge). */
export function measure(distDir = dist) {
  const assets = join(distDir, 'assets');
  const sizes = new Map(readdirSync(assets).filter(f => f.endsWith('.js')).map(f => [f, statSync(join(assets, f)).size]));
  const html = readFileSync(join(distDir, 'index.html'), 'utf8');
  const m = html.match(/<script[^>]+src="[^"]*assets\/([^"]+\.js)"/);
  const entryName = m ? m[1] : null;
  return { entryName, entry: entryName ? sizes.get(entryName) || 0 : 0, total: [...sizes.values()].reduce((a, b) => a + b, 0) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!existsSync(dist)) { console.error('dist/ absent : lancer `vite build` d’abord.'); process.exit(2); }
  const r = measure();
  console.log(`Entrée ${r.entryName}: ${r.entry} o (budget ${BUDGET.entry}) · total ${r.total} o (budget ${BUDGET.total})`);
  if (!r.entryName || r.entry > BUDGET.entry || r.total > BUDGET.total) {
    console.error('Budget du bundle dépassé.');
    process.exit(1);
  }
}
