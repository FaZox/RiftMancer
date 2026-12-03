// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// Classement du fil d'actus (PLAN-actus.md § 5) : src/lib/newsRules.js — module pur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';   // __BUILD_TIME__ etc. pour worldSources.js (test des vraies réponses OpenRift)

const R = await import('../src/lib/newsRules.js');

const TODAY = '2026-12-01';
const D = (n) => { const t = Date.parse(`${TODAY}T12:00:00Z`) - n * 864e5; return new Date(t).toISOString().slice(0, 10); };
const raw = (o) => ({ src: 'prb', lang: 'en', date: D(3), title: 'Une annonce', text: '…', url: 'https://playriftbound.com/en-us/news/announcements/une-annonce', ...o });

test('mergeOfficial : FR prioritaire, EN gardé seulement sans slug FR', () => {
  const fr = [{ title: 'A', url: 'https://playriftbound.com/fr-fr/news/announcements/a' }];
  const en = [
    { title: 'A EN', url: 'https://playriftbound.com/en-us/news/announcements/a' },
    { title: 'B', url: 'https://playriftbound.com/en-us/news/announcements/b' },
  ];
  const m = R.mergeOfficial(fr, en);
  assert.equal(m.length, 2);
  assert.equal(m[0].lang, 'fr');
  assert.equal(m[1].title, 'B');
  assert.equal(m[1].lang, 'en');
});

test('classifyItem : R1/R2 externes retirés, R3/R4 produits et salons retirés', () => {
  assert.equal(R.classifyItem(raw({ title: 'K/DA', url: 'https://youtu.be/xyz', external: true })), null);
  assert.equal(R.classifyItem(raw({ title: 'TFT', url: 'https://teamfighttactics.leagueoflegends.com/x', external: true })), null);
  assert.equal(R.classifyItem(raw({ title: 'Tirage pour le T1 Player Bundle' })), null);
  assert.equal(R.classifyItem(raw({ title: 'Riftbound x K/DA: Couture Collection', url: 'https://www.youtube.com/watch?v=x', external: true })), null);
  assert.equal(R.classifyItem(raw({ title: 'Games Week convention' })), null);
  assert.equal(R.classifyItem(raw({ title: 'Store update' })), null);
});

test('classifyItem : R5/R6 riftbound.org (révélations, doublons officiels) retirés', () => {
  assert.equal(R.classifyItem(raw({ src: 'org', tag: 'Card reveals', title: 'New cards' })), null);
  assert.equal(R.classifyItem(raw({ src: 'org', title: 'Ban List Update — same as official' })), null);
  assert.equal(R.classifyItem(raw({ src: 'org', title: 'Release date, products and card list' })), null);
});

test('classifyItem : R7 banlist, R8 règles', () => {
  assert.deepEqual(R.classifyItem(raw({ title: 'Liste de bannissements Radiance' })), { theme: 'rules', level: 'main', flags: ['ban'] });
  assert.deepEqual(R.classifyItem(raw({ title: 'Ban List Updates (effective November 23)' })), { theme: 'rules', level: 'main', flags: ['ban'] });
  const r = R.classifyItem(raw({ title: 'Regional Championship NA Rules Update', categoryKey: 'organized_play', url: 'https://playriftbound.com/en-us/news/organizedplay/regional-championship-na-rules-update' }));
  assert.equal(r.theme, 'rules'); // R8 avant R12 : même pour l'Amérique du Nord
  assert.equal(r.level, 'main');
  assert.deepEqual(R.classifyItem(raw({ title: 'FAQ et clarifications' })).theme, 'rules');
  assert.deepEqual(R.classifyItem(raw({ title: 'Errata updates' })).theme, 'rules');
});

test('classifyItem : R9 best of (rfr → secondaire, sinon retiré), R10 rumeurs, R11 reste org', () => {
  assert.deepEqual(R.classifyItem(raw({ src: 'rfr', title: 'Best of Ningbo', cat: 'Tournoi' })), { theme: 'fr', level: 'secondary', flags: ['bestof'] });
  // R15 avant R9 ? non : R9 testé avant R15 — « Best of » rfr = bestof secondaire
  assert.equal(R.classifyItem(raw({ src: 'org', title: 'Worlds Best of decks' })), null);
  const rum = R.classifyItem(raw({ src: 'org', title: 'Reckoning card listings leaked' }));
  assert.equal(rum.theme, 'next');
  assert.equal(rum.level, 'main');
  assert.ok(rum.flags.includes('rumor'));
  assert.deepEqual(R.classifyItem(raw({ src: 'org', title: 'Some product news' })), { theme: 'next', level: 'secondary', flags: [] });
});

test('classifyItem : R12-R14 officiels, R15/R16 rfr, R17 repli', () => {
  const comp = R.classifyItem(raw({ title: 'World Showcase format', categoryKey: 'organized_play' }));
  assert.deepEqual(comp, { theme: 'comp', level: 'main', flags: [] });
  const na = R.classifyItem(raw({ title: 'Regional Championship NA Rules Update 2', categoryKey: 'organized_play' }));
  // « na » dans le titre → secondaire (mais R8 « rules » gagne avant : testé plus haut)
  assert.equal(na.theme, 'rules');
  const na2 = R.classifyItem(raw({ title: 'American Championship news', categoryKey: 'organized_play' }));
  assert.deepEqual(na2, { theme: 'comp', level: 'secondary', flags: ['na'] });
  assert.deepEqual(R.classifyItem(raw({ title: 'Core rules patch notes', categoryKey: 'rules_and_releases' })).theme, 'rules');
  assert.deepEqual(R.classifyItem(raw({ title: 'Some bundle announcement', categoryKey: 'announcements' })), { theme: 'comp', level: 'secondary', flags: [] });
  assert.deepEqual(R.classifyItem(raw({ src: 'rfr', cat: 'Tournoi', title: 'Récit de tournoi' })), { theme: 'fr', level: 'main', flags: [] });
  assert.deepEqual(R.classifyItem(raw({ src: 'rfr', cat: 'Guide', title: 'Guide du débutant' })), { theme: 'fr', level: 'main', flags: [] });
  assert.deepEqual(R.classifyItem(raw({ src: 'prb', title: 'Énigme communautaire' })), { theme: 'comp', level: 'secondary', flags: [] });
});

test('classifyNews : fenêtre 60 j, ≤ 200, tri date décroissante (main d’abord), dédoublonnage', () => {
  const items = [
    raw({ title: 'Radiance ban list updates effective november 23', date: D(13), url: 'https://playriftbound.com/en-us/news/announcements/radiance-ban-list-updates' }),
    raw({ src: 'org', title: 'World Championship 2026 results', date: D(12), url: 'https://riftbound.org/news/worlds-2026-results' }), // doublon inter-sources
    raw({ title: 'World Championship 2026 results', date: D(13), categoryKey: 'organized_play', url: 'https://playriftbound.com/en-us/news/organizedplay/worlds-2026-results' }),
    raw({ title: 'Vieille actu', date: D(90), categoryKey: 'organized_play' }),   // hors fenêtre
    raw({ title: 'Actu récente', date: D(1), categoryKey: 'organized_play' }),
    raw({ title: 'Secondaire', date: D(1), src: 'org' }),
  ];
  const out = R.classifyNews(items, { today: TODAY });
  assert.ok(out.length <= 200);
  assert.ok(!out.some(i => i.title === 'Vieille actu'), 'hors fenêtre 60 j');
  assert.ok(!out.some(i => i.src === 'org' && /World Championship/.test(i.title)), 'doublon org retiré (prb prioritaire)');
  const ban = out.find(i => (i.flags || []).includes('ban'));
  assert.ok(ban, 'la banlist officielle est gardée');
  assert.equal(ban.id, 'prb:radiance-ban-list-updates');
  // tri : date décroissante ; à date égale main avant secondary
  assert.equal(out[0].title, 'Actu récente');
  assert.ok(out[0].level === 'main' && out[1].level === 'secondary');
  assert.ok(out.every(i => i.text.length <= 400 && i.title.length <= 300));
});

test('buildCalendar : sorties à venir ≤ 180 j (FR prioritaire), dernières versions des règles ≤ 60 j', () => {
  const sets = [
    { slug: 'legacy', name: 'Legacy', setType: 'main', releases: { EN: '2027-01-29', FR: '2027-01-29', SC: null } },
    { slug: 'reckoning', name: 'Reckoning', setType: 'main', releases: { EN: '2027-04-30', FR: null, SC: null } },
    { slug: 'old', name: 'Old', setType: 'main', releases: { EN: '2026-01-01', FR: null, SC: null } },   // passée → exclue
  ];
  const rules = [
    { kind: 'core', version: D(5), label: 'Règles de base « Origins »', documentVersion: 'core 1.1', languages: ['en', 'fr'] },
    { kind: 'tournament', version: D(90), label: 'Règles de tournoi', documentVersion: 'v2', languages: ['en'] }, // > 60 j → exclue
  ];
  const cal = R.buildCalendar(sets, rules, TODAY);
  const rel = cal.filter(c => c.kind === 'release').map(c => c.title);
  assert.deepEqual(rel.sort(), ['Legacy', 'Reckoning']);
  assert.equal(cal.find(c => c.title === 'Legacy').detail, 'EN, FR');
  assert.equal(cal.find(c => c.title === 'Reckoning').date, '2027-04-30', 'repli EN quand pas de FR');
  const r = cal.filter(c => c.kind === 'rules');
  assert.deepEqual(r.map(c => c.title), ['Règles de base']);
  assert.equal(r[0].detail, 'Règles de base « Origins » · vcore 1.1');
  assert.ok(cal.every(c => /^\d{4}-\d{2}-\d{2}$/.test(c.date)));
  // une seule entrée par document : l'API répète la même version par langue
  const dup = R.buildCalendar([], [
    { kind: 'core', version: D(10), label: 'Radiance', documentVersion: '1.5' },
    { kind: 'core', version: D(10), label: 'Radiance', documentVersion: '1.5' },
    { kind: 'core', version: D(40), label: 'Vendetta', documentVersion: '1.4' },
  ], TODAY);
  assert.equal(dup.length, 1);
  assert.equal(dup[0].detail, 'Radiance · v1.5');
});

test('buildCalendar sur les vraies réponses OpenRift (2026-12-01) : Legacy et Reckoning à venir', async () => {
  const { readFileSync } = await import('node:fs');
  const W = await import('../src/lib/worldSources.js');
  const fx = (n) => readFileSync(new URL(`./fixtures/monde/${n}`, import.meta.url), 'utf8');
  const sets = W.parseOrSets(fx('ort-sets-2026-12-01.json'));
  assert.equal(sets.find(s => s.slug === 'LGC').releases.FR, '2027-01-29', 'releases.FR.releasedAt lu');
  assert.equal(sets.find(s => s.slug === 'FND').releases.SC, null, 'précision « year » ignorée');
  const rules = W.parseOrRulesVersions(fx('ort-rules-versions-2026-12-01.json'));
  assert.ok(rules.length > 0);
  const cal = R.buildCalendar(sets, rules, '2026-12-01');
  assert.deepEqual(cal.filter(c => c.kind === 'release').map(c => c.title), ['Legacy', 'Reckoning']);
  assert.ok(cal.filter(c => c.kind === 'rules').length <= 2);
});

test('importantNewItems : nouveaux ids seulement, ban ou rules/main, ≤ 14 j ; couche absente → []', () => {
  const now = Date.parse(`${TODAY}T12:00:00Z`);
  const prev = [{ id: 'prb:old-ban', date: D(20), flags: ['ban'], theme: 'rules', level: 'main' }];
  const next = [
    { id: 'prb:old-ban', date: D(20), flags: ['ban'], theme: 'rules', level: 'main' },       // déjà là
    { id: 'prb:new-ban', date: D(2), flags: ['ban'], theme: 'rules', level: 'main' },          // notifiée
    { id: 'prb:new-rules', date: D(3), flags: [], theme: 'rules', level: 'main' },             // notifiée
    { id: 'prb:old-rules', date: D(30), flags: [], theme: 'rules', level: 'main' },            // trop vieille
    { id: 'prb:sec', date: D(1), flags: [], theme: 'rules', level: 'secondary' },               // secondaire → non
    { id: 'prb:comp', date: D(1), flags: [], theme: 'comp', level: 'main' },                   // pas rules → non
  ];
  const out = R.importantNewItems(prev, next, now);
  assert.deepEqual(out.map(i => i.id).sort(), ['prb:new-ban', 'prb:new-rules']);
  assert.deepEqual(R.importantNewItems(null, next, now), [], 'pas de couche précédente → rien');
  assert.deepEqual(R.importantNewItems(prev, null, now), []);
});
