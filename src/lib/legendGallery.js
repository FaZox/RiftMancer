// @ts-check
import { groupKey } from './cardsBrowser.js';
import { legendKeysOfCard } from './legendBrief.js';
import { rfrCodeToEntries, rfrIdToCardId } from './worldSources.js';

const domainsOf = c => c?.domains?.length ? c.domains : c?.domain ? [c.domain] : [];
const norm = s => String(s || '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const match = (a, b) => (Array.isArray(a) ? a : legendKeysOfCard(a)).some(k => norm(k) === norm(b) || norm(k).startsWith(`${norm(b)} `) || norm(b).startsWith(`${norm(k)} `));

export function legendCatalog(cards = []) {
  const groups = new Map();
  const nonChampionTags = new Set(['yordle','vastaya','human','noxian','ionian','demacian','piltover','zaunite','targonian','shuriman','bilgewater','freljord','shadow isles','ixtal','bandle city','runeterra']);
  // Impression de référence = l'illustration de base (pas une alternative, showcase, promo…) :
  // sinon la Légende s'affiche avec l'illustration d'une variante.
  const VARIANT_RANK = { base: 0, alternate: 1, overnumbered: 2, signature: 3, showcase: 4, promo: 5 };
  const printRank = card => (VARIANT_RANK[card.variant || 'base'] ?? 5) + (card.rarity === 'showcase' ? 4 : 0) + (/\*/.test(card.code || '') || /-star-/.test(card.id || '') ? 1 : 0)
    + (card.set === 'OGS' ? 0.5 : 0); // réimpression « Starter » : l'originale d'abord
  const rank = card => printRank(card) * 1_000_000 + (Number(card.collectorNumber) || Number((card.id || '').match(/-(\d+)$/)?.[1]) || Number.MAX_SAFE_INTEGER);
  for (const card of cards.filter(c => /legend/i.test(c.type || ''))) {
    const tags = (card.tags || []).filter(t => !nonChampionTags.has(norm(t)));
    const name = tags[0] || card.nameEn || card.name;
    const key = tags.length ? `legend:${norm(name)}` : groupKey(card);
    const old = groups.get(key);
    if (!old || rank(card) < rank(old) || (rank(card) === rank(old) && String(card.id).localeCompare(old.id) < 0)) groups.set(key, card);
  }
  return [...groups.values()].map(card => {
    const tags=(card.tags||[]).filter(t=>!nonChampionTags.has(norm(t)));
    const name=tags[0]||card.nameEn||card.name;
    const keys=legendKeysOfCard(card).sort((a,b)=>Number(norm(b).startsWith(`${norm(name)} `))-Number(norm(a).startsWith(`${norm(name)} `)));
    return {card,keys,name:String(name||'').split(/\s*[,–—-]\s*/)[0],domains:domainsOf(card)};
  });
}

export function legendStats(monde, getCard, catalog = []) {
  const decks = Object.values(monde?.meta?.decks || {});
  const rows = new Map();
  for (const d of decks) {
    const names = [d.legendName, d.playerLegend, d.legend].filter(Boolean);
    const raw = String(names[0] || '');
    const champion = raw.split(/\s*[,–—-]\s*/)[0];
    const catalogMatch = catalog.find(c => /legend/i.test(c.type||'') && ((c.tags || []).some(t => norm(t) === norm(champion)) || legendKeysOfCard(c).some(k => norm(k) === norm(raw) || norm(raw).startsWith(`${norm(k)} `))));
    const key = norm(catalogMatch ? legendKeysOfCard(catalogMatch)[0] : raw.split(/\s*[,–—-]\s*/)[0]); if (!key) continue;
    let row = rows.get(key); if (!row) { row = { key, lists: [], names, cards: new Map(), spells: 0, count: 0, cost: 0, costCount: 0 }; rows.set(key, row); }
    row.lists.push(d);
    const entries = d.code ? rfrCodeToEntries(d.code) : null;
    if (!entries) continue;
    for (const zone of ['main', 'champion']) for (const item of entries[zone]) {
      const cardId = rfrIdToCardId(item.id, id => !!getCard(id)); const card = cardId && getCard(cardId); if (!card) continue;
      const k = groupKey(card); const prev = row.cards.get(k) || { cardId, lists: 0, qty: 0, seen: new Set() };
      prev.qty += item.qty; prev.seen.add(d); row.cards.set(k, prev);
      if (zone === 'main') { row.count += item.qty; if (/spell/i.test(card.type || '')) row.spells += item.qty; }
      if (Number.isFinite(card.energy)) { row.cost += card.energy * item.qty; row.costCount += item.qty; }
    }
  }
  const out = {};
  for (const [k, r] of rows) {
    const decksCount=r.lists.length;
    out[k] = { n: decksCount, spellShare: r.count ? r.spells / r.count : null, avgCost: r.costCount ? r.cost / r.costCount : null,
      keyCards: [...r.cards.values()].map(c=>({...c,lists:c.seen.size,share:c.seen.size/decksCount,avgQty:c.qty/c.seen.size})).sort((a,b)=>b.lists-a.lists||b.qty-a.qty), lists:r.lists };
  }
  return out;
}

export function estimateStyle({ spellShare, avgCost }) { if (avgCost == null) return null; if (avgCost <= 2.6) return 'rapide'; if (spellShare >= .45) return 'sorts'; return 'milieu'; }
export function styleOf(key, tips, stats) { const t=tips?.[key]; const written=t?.style; return written ? {style:written,source:'redige'} : {style:estimateStyle(stats || {}),source:'estime'}; }
export function galleryRows({ catalog=[], stats={}, tips={}, ownedLegends=[] }) {
  const list=catalog.map(x=>{const stat=Object.entries(stats).find(([k])=>match(x.keys?.length?x.keys:x.card,k))?.[1]||null;const tipKey=Object.keys(tips).find(k=>match(x.keys?.length?x.keys:x.card,k));return {...x,stat,style:styleOf(tipKey,tips,stat),difficulty:tipKey?tips[tipKey]?.difficulty:null,owned:ownedLegends.some(y=>norm(y)===norm(x.name)||x.keys.some(k=>norm(k)===norm(y))),collectionLabel:x.keys?.[0]};});
  const spec=/** @type {any[]} */ ([['Jouées en ce moment',x=>x.stat?.n>0,(a,b)=>(b.stat?.n||0)-(a.stat?.n||0)],['Dans ta collection',x=>x.owned],['Elles vont vite',x=>x.style.style==='rapide'],['Elles misent sur les sorts',x=>x.style.style==='sorts'],['Elles tiennent le milieu de partie',x=>x.style.style==='milieu'],['Les autres',x=>!x.stat?.n]]);
  return spec.map(([title,yes,cmp])=>({title,items:list.filter(yes).sort(cmp||(()=>0))})).filter(r=>r.items.length);
}
export function searchLegends(catalog,q) { const n=norm(q); return !n?catalog:catalog.filter(x=>norm(`${x.name} ${x.card.name} ${x.card.nameEn} ${domainsOf(x.card).join(' ')}`).includes(n)); }
export function discoverLegend(rows, { day = new Date().toISOString().slice(0,10), excluded = [] } = /** @type {any} */ ({})) { const all=rows.flatMap(r=>r.items).filter(x=>x.stat?.n&&!excluded.some(y=>norm(y)===norm(x.name))); if(!all.length)return null; let h=0; for(const c of day)h=(h*31+c.charCodeAt(0))>>>0; return all[h%all.length]; }
