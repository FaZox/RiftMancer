// @needs-card-content (scripts/run-tests.mjs: set aside without the card pictures and catalog)
// Couleurs par extension et par domaine (PLAN-collection-ecrin.md § 4.1, § 4.2) : src/lib/setColors.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { setColor, SET_COLORS, DEFAULT_SET_COLOR, domainColor, DOMAIN_COLORS } = await import('../src/lib/setColors.js');

test('chaque extension du catalogue a sa couleur, une extension inconnue donne l’or', () => {
  const j = JSON.parse(readFileSync(new URL('../public/card-hashes.json', import.meta.url), 'utf8'));
  const cards = Array.isArray(j) ? j : (j.cards || Object.values(j));
  const sets = [...new Set(cards.map(c => c && c.set).filter(Boolean))];
  assert.ok(sets.length >= 6);
  for (const s of sets) assert.ok(SET_COLORS[s], `couleur manquante pour ${s}`);
  assert.equal(setColor('ogn'), SET_COLORS.OGN);
  assert.equal(setColor('XYZ'), DEFAULT_SET_COLOR);
  assert.equal(setColor(null), DEFAULT_SET_COLOR);
});

test('couleur de domaine : premier domaine, or sinon, mêmes valeurs que tailwind', () => {
  assert.equal(domainColor({ domains: ['chaos', 'fury'] }), DOMAIN_COLORS.chaos);
  assert.equal(domainColor({ domain: 'calm' }), DOMAIN_COLORS.calm);
  assert.equal(domainColor({}), DEFAULT_SET_COLOR);
  assert.equal(domainColor(null), DEFAULT_SET_COLOR);
  const tw = readFileSync(new URL('../tailwind.config.js', import.meta.url), 'utf8');
  for (const [d, c] of Object.entries(DOMAIN_COLORS)) assert.match(tw, new RegExp(`${d}: '${c}'`));
});
