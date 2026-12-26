import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presentDeckTitle as present, civilDate, sameNameNumbers } from '../src/lib/deckPresentation.js';

const diana = 'Diana · S5 Chengdu City Challenge (2026-11-29)';

test('import « Légende · événement (date) » : titre, provenance et date, nom original gardé', () => {
  const input = Object.freeze({ name: diana, legendLabel: 'Diana, mépris de la lune' });
  assert.deepEqual(present(input), { title: 'Diana', subtitle: 'S5 Chengdu City Challenge', dateOnly: '2026-11-29', fullName: diana });
  assert.equal(present({ name: diana, legendLabel: 'Diane' }, ['Diana']).title, 'Diana');
});

test('au moindre doute le nom reste entier', () => {
  for (const name of ['Mon deck · V2', 'Diana · Tournoi (2026-02-30)', 'Soirée · chez Hugo (2026-11-29)', 'x'.repeat(150)]) {
    assert.equal(present({ name, legendLabel: 'Diana' }).title, name);
  }
  assert.equal(present({ name: '', legendLabel: 'Diana' }).title, 'Diana');
  assert.equal(present({ name: 'Diana · Coupe (2028-02-29)', legendLabel: 'Diana' }).dateOnly, '2028-02-29');
});

test('date civile locale : pas de décalage d’un jour', () => {
  const d = civilDate('2026-11-29');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate()], [2026, 10, 29]);
  assert.equal(civilDate('2026-13-01'), null);
});

test('deux listes de même nom : numéros stables selon les ID, aucune fusion', () => {
  const n = sameNameNumbers([{ id: 'b', name: diana }, { id: 'a', name: diana }, { id: 'c', name: 'Autre' }]);
  assert.deepEqual([n.get('a'), n.get('b'), n.has('c')], [1, 2, false]);
});

test('import « Champion, Titre · événement (date) » : le titre garde le champion', () => {
  const view = present({ name: 'Diana, Scorn of the Moon · S5 Chengdu (2026-11-29)', legendLabel: 'Scorn of the Moon' }, ['Diana, Scorn of the Moon']);
  assert.deepEqual([view.title, view.subtitle, view.dateOnly], ['Diana', 'S5 Chengdu', '2026-11-29']);
});
