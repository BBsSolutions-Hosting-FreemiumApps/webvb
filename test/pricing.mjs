import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';

import { calculateQuote, describeQuote } from '../site/assets/js/quote.js';
import { formatMoney } from '../site/assets/js/money.js';
import { stackRows, unitsFor, drawingMarkup } from '../site/assets/js/drawing.js';

const content = JSON.parse(readFileSync(new URL('../inhoud.json', import.meta.url), 'utf8'));
const { site, catalog, copy } = content;
const { defaultSelection } = catalog;

const CAP = site.priceCap;
const quote = (selection) => calculateQuote(selection, catalog, CAP);
const allModuleIds = catalog.modules.map((m) => m.id);

test('standaardkeuze: Basis met agenda en CRM kost € 16 en bespaart € 12,66', () => {
  const q = quote(defaultSelection);
  assert.equal(q.total, 1600);
  assert.equal(q.includedValue, 1266);
  assert.equal(q.savings, 1266);
  assert.equal(q.capDiscount, 0);
  assert.deepEqual(
    q.modules.map((m) => [m.id, m.included]),
    [
      ['agenda', true],
      ['crm', true],
    ],
  );
});

test('inbegrepen modules zijn altijd de duurste', () => {
  const q = quote({ packageId: 'start', moduleIds: ['agenda', 'whatsapp', 'crm'] });
  assert.deepEqual(
    q.modules.filter((m) => m.included).map((m) => m.id),
    ['whatsapp'],
  );
  // € 8 + agenda € 4,22 + CRM € 8,44
  assert.equal(q.total, 800 + 422 + 844);
  assert.equal(q.savings, 1688);
});

test('bij gelijke prijs wint de module die eerst in de catalogus staat', () => {
  const q = quote({ packageId: 'start', moduleIds: ['reviews', 'agenda'] });
  assert.deepEqual(
    q.modules.filter((m) => m.included).map((m) => m.id),
    ['agenda'],
  );
});

test('zonder fundering betaal je alle modules los', () => {
  const q = quote({ packageId: 'none', moduleIds: ['agenda', 'forms'] });
  assert.equal(q.total, 844);
  assert.equal(q.savings, 0);
  assert.ok(q.modules.every((m) => !m.included));
});

test('meer inbegrepen plekken dan gekozen modules kost niets extra', () => {
  const q = quote({ packageId: 'plus', moduleIds: ['agenda'] });
  assert.equal(q.total, 3600);
  assert.equal(q.savings, 422);
});

test('het plafond begrenst pakket plus modules', () => {
  const q = quote({ packageId: 'plus', moduleIds: allModuleIds });
  const moduleSum = catalog.modules.reduce((sum, m) => sum + m.price, 0);
  const topFour = [...catalog.modules]
    .map((m) => m.price)
    .sort((a, b) => b - a)
    .slice(0, 4)
    .reduce((a, b) => a + b, 0);
  const subtotal = 3600 + moduleSum - topFour;

  assert.ok(subtotal > CAP, 'deze keuze moet boven het plafond uitkomen');
  assert.equal(q.total, CAP);
  assert.equal(q.capDiscount, subtotal - CAP);
  assert.equal(q.savings, topFour + (subtotal - CAP));
});

test('het plafond geldt ook zonder fundering', () => {
  const q = quote({ packageId: 'none', moduleIds: allModuleIds });
  assert.equal(q.total, CAP);
});

test("losse extra's komen bovenop het plafond", () => {
  const q = quote({ packageId: 'plus', moduleIds: allModuleIds, extraIds: ['ai-agent', 'wp-plugins'] });
  assert.equal(q.extrasTotal, 2533 + 140);
  assert.equal(q.total, CAP + 2533 + 140);
});

test("extra's tellen niet mee voor inbegrepen modules", () => {
  const q = quote({ packageId: 'start', moduleIds: [], extraIds: ['ai-agent'] });
  assert.equal(q.total, 800 + 2533);
  assert.equal(q.savings, 0);
});

test("onbekende pakketten en id's worden genegeerd", () => {
  const q = quote({ packageId: 'bestaat-niet', moduleIds: ['agenda', 'onzin', 'agenda'], extraIds: ['nep'] });
  assert.equal(q.packageId, 'none');
  assert.equal(q.modules.length, 1);
  assert.equal(q.extras.length, 0);
  assert.equal(q.total, 422);
});

test('alle bedragen zijn hele centen', () => {
  for (const pkg of catalog.packages) {
    const q = quote({ packageId: pkg.id, moduleIds: allModuleIds.slice(0, 7), extraIds: ['wp-plugins'] });
    for (const key of ['total', 'savings', 'moduleTotal', 'includedValue', 'capDiscount', 'extrasTotal']) {
      assert.ok(Number.isInteger(q[key]), `${pkg.id}.${key} = ${q[key]}`);
    }
  }
});

test('bedragen in Nederlandse en Engelse notatie', () => {
  assert.equal(formatMoney(422, 'nl').replace(/\s/g, ' '), '€ 4,22');
  assert.equal(formatMoney(800, 'nl', { trim: true }).replace(/\s/g, ' '), '€ 8');
  assert.equal(formatMoney(6600, 'en'), '€66.00');
});

test('samenvatting voor de aanvraag noemt pakket, modules en totaal', () => {
  const q = quote({ packageId: 'basis', moduleIds: ['agenda', 'crm', 'forms'], extraIds: ['ai-agent'] });
  const text = describeQuote(q, catalog, 'nl', copy.nl.quoteText).replace(/\s/g, ' ');
  assert.match(text, /^Basis \(€ 16,00\): /);
  assert.match(text, /Slimme agenda \(inbegrepen\)/);
  assert.match(text, /Slimme formulieren \(\+ € 4,22\)/);
  assert.match(text, /Extra's: AI-telefoon- en chatassistent \(\+ € 25,33\)/);
  assert.match(text, /Totaal: € 45,55 per maand \(je bespaart € 12,66\)\.$/);
});

test('bouwtekening: modules van € 4,22 tot € 16,88 zijn 1 tot 4 stenen breed', () => {
  assert.deepEqual(
    [422, 844, 1266, 1688].map(unitsFor),
    [1, 2, 3, 4],
  );
});

test('bouwtekening: rijen raken nooit voller dan vier stenen', () => {
  const blocks = [4, 3, 3, 2, 2, 1, 1, 1].map((units, i) => ({ id: String(i), units }));
  const rows = stackRows(blocks);
  for (const row of rows) {
    assert.ok(row.reduce((sum, b) => sum + b.units, 0) <= 4);
  }
  assert.equal(rows.flat().length, blocks.length);
  assert.equal(rows.length, 5);
});

test('bouwtekening: toont fundering, blokken en totaal', () => {
  const q = quote(defaultSelection);
  const markup = drawingMarkup(q, catalog, 'nl', copy.nl.drawing);
  assert.match(markup, /Fundering Basis/);
  assert.equal((markup.match(/bp-block--included/g) ?? []).length, 2);
  assert.match(markup.replace(/\s/g, ' '), /€ 16,00/);
});
