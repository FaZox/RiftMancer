import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { normalizeGrade, gradeLabel, gradedValue, gradeKey } = await import('../src/lib/grading.js');
const { valueData } = await import('../src/lib/valueData.js');
const { makeCopy } = await import('../src/lib/collectionDB.js');

test('normalizeGrade: valid grades only, optional manual value', () => {
  assert.deepEqual(normalizeGrade({ company: 'PSA', score: 10, cert: ' 123 ', value: 250 }), { company: 'PSA', score: 10, cert: '123', value: 250 });
  assert.equal(normalizeGrade({ company: 'XYZ', score: 10 }), null);
  assert.equal(normalizeGrade({ company: 'PSA', score: 11 }), null);
  assert.equal(normalizeGrade(null), null);
  assert.equal(gradeLabel({ company: 'BGS', score: 9.5 }), 'BGS 9,5');
  assert.equal(gradeLabel({ company: 'PSA', score: 10 }), 'PSA 10');
  assert.equal(gradedValue({ company: 'PSA', score: 10 }), null);
  assert.notEqual(gradeKey({ company: 'PSA', score: 10 }), gradeKey({ company: 'PSA', score: 9 }));
  assert.equal(gradeKey(null), '');
});

test('makeCopy keeps a valid grade only', () => {
  assert.equal(makeCopy({ cardId: 'a' }).grade, undefined);
  assert.equal(makeCopy({ cardId: 'a', grade: { company: 'PSA', score: 10, value: 100 } }).grade.value, 100);
});

const card = (id, set, setName) => ({ id, set, setName });
const prices = { updatedAt: 1, cards: { a: [5, null, 1, 5, 5, 5, null, null], b: [2, null, 2, 2, 2, 2, null, null] } };

test('valueData: a PSA 10 with a manual price changes the total and has its own line', () => {
  const plain = [{ cardData: card('a', 'OGN', 'Origins'), quantity: 2, foil: false, promo: false }];
  assert.equal(valueData(prices, plain).total.value, 10);
  const graded = [
    { cardData: card('a', 'OGN', 'Origins'), quantity: 1, foil: false, promo: false },
    { cardData: card('a', 'OGN', 'Origins'), quantity: 1, foil: false, promo: false, grade: { company: 'PSA', score: 10, value: 200 } },
  ];
  const d = valueData(prices, graded);
  assert.equal(d.total.value, 205);
  assert.equal(d.all.length, 2);
  assert.equal(d.all[0].grade, 'PSA 10');
  assert.equal(d.all[0].unit, 200);
});

test('valueData: plus-value by set and in total, from the purchase prices', () => {
  const stacks = [
    { cardData: card('a', 'OGN', 'Origins'), quantity: 2, foil: false, promo: false, paid: 3 },
    { cardData: card('b', 'SFD', 'Spiritforged'), quantity: 1, foil: false, promo: false, paid: 5 },
    { cardData: card('b', 'SFD', 'Spiritforged'), quantity: 4, foil: false, promo: false },
  ];
  const d = valueData(prices, stacks);
  assert.deepEqual(d.plusValueSets.map(s => [s.set, s.investi, s.valeur, s.plusValue, s.nbCopiesAvecPrix]), [['OGN', 6, 10, 4, 2], ['SFD', 5, 2, -3, 1]]);
  assert.deepEqual(d.plusValueTotal, { investi: 11, valeur: 12, plusValue: 1, nbCopiesAvecPrix: 3 });
});
