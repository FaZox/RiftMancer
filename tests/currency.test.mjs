import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { createRequire } from 'node:module';

const { parseEcbXml, convert, formatMoney, effectiveCurrency, toEuro, CURRENCIES } = await import('../src/lib/currency.js');
const pc = createRequire(import.meta.url)('../electron/prices.cjs');

const XML = `<gesmes:Envelope><Cube><Cube time="2026-12-18"><Cube currency="USD" rate="1.0500"/><Cube currency="JPY" rate="160"/><Cube currency="GBP" rate="0.8400"/><Cube currency="CAD" rate="1.5000"/></Cube></Cube></gesmes:Envelope>`;

test('ECB XML: date and the three display rates only (PC and app parsers agree)', () => {
  const fx = parseEcbXml(XML);
  assert.deepEqual(fx, { date: '2026-12-18', rates: { USD: 1.05, GBP: 0.84, CAD: 1.5 } });
  assert.deepEqual(pc.parseEcb(XML), fx);
  assert.equal(parseEcbXml('<html/>'), null);
  assert.deepEqual(CURRENCIES, ['EUR', 'USD', 'GBP', 'CAD']);
});

test('conversion and formatting: EUR by default, fallback to EUR without a rate', () => {
  const fx = parseEcbXml(XML);
  assert.equal(convert(10, 'USD', fx), 10.5);
  assert.equal(convert(10, 'EUR', fx), 10);
  assert.equal(convert(10, 'USD', null), 10);
  assert.equal(effectiveCurrency('GBP', { rates: { USD: 1 } }), 'EUR');
  assert.equal(toEuro(10.5, 'USD', fx), 10);
  assert.match(formatMoney(10, { cur: 'USD', fx }), /10[.,]50/);
  assert.match(formatMoney(10, { cur: 'USD', fx }), /\$/);
  assert.match(formatMoney(10, { cur: 'EUR', fx }), /€/);
  assert.equal(formatMoney(null), '—');
  assert.match(formatMoney(10, { cur: 'USD', fx, digits: 0 }), /^[^\d]*11[^\d]*$/);
});
