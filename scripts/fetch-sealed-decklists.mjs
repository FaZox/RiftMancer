/**
 * Contents of the pre-built decks → public/data/sealed-catalog.json `contents.decklist` ([{ cardId, n }]).
 * Source: the product pages of https://riftbound.org/products/<slug> (« Cards » list: « 3 x Name OGN-185/298 »).
 * Only the decks whose list Riot has published; one request per page, 2 s apart.
 *
 *   node scripts/fetch-sealed-decklists.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(import.meta.dirname, '..');
const CATALOG = join(root, 'public', 'data', 'sealed-catalog.json');
const HEADERS = { 'User-Agent': 'RiftMancer (local collection app; https://github.com/FaZox/RiftMancer)' };

/** catalogue id → riftbound.org slug */
export const DECK_SLUGS = {
  845733: 'origins-champion-deck-jinx', 845734: 'origins-champion-deck-lee-sin', 845735: 'origins-champion-deck-viktor',
  861000: 'spiritforged-champion-deck-rumble', 861001: 'spiritforged-champion-deck-fiora',
  877275: 'unleashed-champion-deck-vi', 877298: 'unleashed-champion-deck-vex',
  888360: 'vendetta-showdown-decks', 897517: 'radiance-showdown-decks',
};

const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

/** « … 3 x Gust OGN-169/298 from €0.02 … » → [{ code: 'OGN-169/298', n: 3 }] (same card summed). */
export function parseDecklist(html) {
  const re = /(\d+) x ((?:(?!\d+ x ).){1,60}?) ([A-Z]{2,4}-\d+[a-z*]?\/\d+)/g;
  const t = text(html); const out = new Map(); let m;
  while ((m = re.exec(t))) out.set(m[3], (out.get(m[3]) || 0) + Number(m[1]));
  return [...out].map(([code, n]) => ({ code, n }));
}

/** code (« OGN-169/298 ») → app card id (« ogn-169-298 »), null when the card is unknown. */
export function cardIdOf(code, cards) {
  const c = cards.find((x) => x.code === code) || cards.find((x) => x.id === code.toLowerCase().replace('/', '-'));
  return c ? c.id : null;
}

async function main() {
  const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'));
  const cards = JSON.parse(readFileSync(join(root, 'public', 'card-hashes.json'), 'utf8')).cards;
  for (const [id, slug] of Object.entries(DECK_SLUGS)) {
    const p = catalog.products[id]; if (!p) continue;
    const r = await fetch(`https://riftbound.org/products/${slug}`, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
    if (!r.ok) { console.log(`${slug} : HTTP ${r.status}`); continue; }
    const list = parseDecklist(await r.text());
    const known = list.map((l) => ({ cardId: cardIdOf(l.code, cards), n: l.n })).filter((l) => l.cardId);
    console.log(`${p.name} : ${list.length} cartes lues, ${known.length} connues, ${known.reduce((s, l) => s + l.n, 0)} exemplaires`);
    if (known.length) p.contents = { ...p.contents, decklist: known };
    await new Promise((res) => setTimeout(res, 2000));
  }
  writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
