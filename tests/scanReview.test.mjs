import test from 'node:test';
import assert from 'node:assert/strict';

const { classifyScan, topCandidates, makeReviewItem, removeItem, nextIndex, acceptAllPlan, recognitionRate, reviewSummary } = await import('../src/lib/scanReview.js');

const card = (id) => ({ id, name: id });
const doubt = { matched: true, accepted: false, level: 'uncertain', cardData: card('a'), candidates: [1, 2, 3, 4].map(i => ({ cardData: card('c' + i), similarity: 0.9 - i / 10 })) };

test('classifyScan : sure / doubt / fail', () => {
  assert.equal(classifyScan({ matched: true, accepted: true, level: 'sure', cardData: card('a') }), 'sure');
  assert.equal(classifyScan(doubt), 'doubt');
  assert.equal(classifyScan({ matched: false }), 'fail');
  assert.equal(classifyScan(null), 'fail');
});

test('topCandidates : 3 meilleurs, sans doublon', () => {
  assert.deepEqual(topCandidates(doubt).map(c => c.cardData.id), ['c1', 'c2', 'c3']);
  assert.equal(topCandidates({ cardData: card('x'), similarity: 0.5 }).length, 1);
});

test('lot de 50 cartes dont 10 doutes : file, acceptation groupée, résumé', () => {
  const queue = Array.from({ length: 10 }, (_, i) => makeReviewItem('doubt', doubt, null, i));
  assert.equal(queue.length, 10);
  const plan = acceptAllPlan([...queue, makeReviewItem('fail', null)]);
  assert.equal(plan.accept.length, 10);
  assert.equal(plan.skipped, 1);
  assert.equal(removeItem(queue, queue[0].id).length, 9);
  const s = reviewSummary({ sure: 40, doubt: 10, corrected: 8, discarded: 2 });
  assert.equal(s.rate, 0.8);
  assert.equal(s.added, 48);
  assert.equal(recognitionRate({}), 0);
});

test('nextIndex reste dans les bornes', () => {
  assert.equal(nextIndex(3, 2), 1);
  assert.equal(nextIndex(3, 0), 0);
  assert.equal(nextIndex(1, 0), 0);
});
