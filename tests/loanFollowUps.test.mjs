import './helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movedLoans, loanFollowUps } from '../src/lib/bourse.js';
import { moneyText, moneyValue } from '../src/lib/sealed.js';

const loan = { id: 'l1', personId: 'p', returnedAt: null, cardIds: ['a'] };
const byId = (l) => new Map([[l.id, l]]);

test('movedLoans signale le dernier exemplaire parti ou revenu', () => {
  assert.deepEqual(movedLoans([{ loanId: 'l1' }, { loanId: 'l1' }], [{ loanId: 'l1' }]), []);
  assert.deepEqual(movedLoans([{ loanId: 'l1' }], []), ['l1']);
  assert.deepEqual(movedLoans([{ loanId: null }], [{ loanId: 'l1' }]), ['l1']);
});

test('un prêt sans exemplaire se ferme, puis se rouvre quand ils reviennent', () => {
  const [closed] = loanFollowUps(byId(loan), [], ['l1'], 5);
  assert.equal(closed.returnedAt, 5);
  assert.equal(closed.closedBy, 'empty');
  const [open] = loanFollowUps(byId(closed), [{ loanId: 'l1' }], ['l1'], 6);
  assert.equal(open.returnedAt, null);
  assert.equal(open.closedBy, null);
});

test('ni les emprunts, ni les prêts rendus à la main, ni les inconnus ne changent', () => {
  assert.deepEqual(loanFollowUps(byId({ ...loan, dir: 'in' }), [], ['l1']), []);
  assert.deepEqual(loanFollowUps(byId({ ...loan, returnedAt: 3 }), [{ loanId: 'l1' }], ['l1']), []);
  assert.deepEqual(loanFollowUps(byId({ ...loan, returnedAt: 3 }), [], ['l1']), []);
  assert.deepEqual(loanFollowUps(new Map(), [], ['l1']), []);
});

test('montants des scellés : champ non touché sans dérive, virgule acceptée, vide = null', () => {
  assert.equal(moneyText(12.5), '12,5');
  assert.equal(moneyValue(moneyText(12.5), 12.5), 12.5);
  assert.equal(moneyValue('3,4'), 3.4);
  assert.equal(moneyValue('', 12.5), null);
});
