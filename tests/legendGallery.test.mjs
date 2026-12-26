import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { loadCatalog } from './helpers.mjs';
import { estimateStyle, styleOf, legendCatalog, galleryRows, searchLegends, discoverLegend } from '../src/lib/legendGallery.js';

const catalog = [
  { name:'Riven', card:{name:'The Exile',nameEn:'Riven, The Exile',domains:['fury']}, keys:['riven the exile'] },
  { name:'Kennen', card:{name:'Heart of the Tempest',nameEn:'Kennen, Heart of the Tempest',domains:['mind']}, keys:['kennen heart of the tempest'] },
  { name:'Vex', card:{name:'Gloomist',nameEn:'Vex, Gloomist',domains:['chaos']}, keys:['vex gloomist'] },
];

test('style estimates and written style precedence', () => {
  assert.equal(estimateStyle({avgCost:2.6,spellShare:.2}), 'rapide');
  assert.equal(estimateStyle({avgCost:3,spellShare:.45}), 'sorts');
  assert.equal(estimateStyle({avgCost:3,spellShare:.2}), 'milieu');
  assert.equal(estimateStyle({avgCost:null,spellShare:null}), null);
  assert.deepEqual(styleOf('riven the exile', {'riven the exile':{style:'sorts'}},{avgCost:1}), {style:'sorts',source:'redige'});
});

test('gallery rows group by played, collection, style, then undiscovered decks; search domains', () => {
  const rows = galleryRows({catalog, stats:{riven:{n:2,avgCost:2,spellShare:.1}}, tips:{'kennen heart of the tempest':{style:'sorts'}}, ownedLegends:['Vex']});
  assert.equal(rows[0].title,'Jouées en ce moment');
  assert.ok(rows.some(x=>x.title==='Dans ta collection' && x.items[0].name==='Vex'));
  assert.ok(searchLegends(catalog,'mind').some(x=>x.name==='Kennen'));
});

test('daily discovery is stable and honors exclusions', () => {
  const rows=galleryRows({catalog,stats:{riven:{n:1},kennen:{n:1},vex:{n:0}}});
  assert.equal(discoverLegend(rows,{day:'2026-12-05'}).name,discoverLegend(rows,{day:'2026-12-05'}).name);
  assert.equal(discoverLegend(rows,{day:'2026-12-05',excluded:['Riven','Kennen']}),null);
});

test('real catalog groups print variants into the 58 legend gallery entries', async () => {
  const matcher = await loadCatalog();
  const cards = matcher.cards.map(c => matcher.getCardData(c.id));
  const legends = legendCatalog(cards);
  assert.equal(legends.length, 58);
  assert.equal(legends.find(x => x.name === 'Sett').card.id, 'ogn-269-298');
});
