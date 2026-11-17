// De "bouwtekening": een tekening van je pakket als gebouw. Het pakket is de
// fundering, elke module een blok erop. Inbegrepen modules zijn gearceerd,
// losse extra's staan als aanbouw ernaast. Eén bouwsteen = € 4,22, dus een
// module van € 12,66 is drie stenen breed.
//
// Levert een HTML-string op zodat de build (Node) en de browser dezelfde
// tekening maken.

import { formatMoney } from './money.js';

const BRICK = 422;
const ROW_SIZE = 4;

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');

export const unitsFor = (price) => Math.min(ROW_SIZE, Math.max(1, Math.round(price / BRICK)));

/**
 * Verdeelt blokken over rijen van vier stenen (first fit). De eerste rij is
 * de onderste laag van het gebouw.
 * @template {{ units: number }} T
 * @param {T[]} blocks
 * @returns {T[][]}
 */
export function stackRows(blocks) {
  const rows = [];
  for (const block of blocks) {
    let row = rows.find((r) => r.free >= block.units);
    if (!row) {
      row = { free: ROW_SIZE, blocks: [] };
      rows.push(row);
    }
    row.blocks.push(block);
    row.free -= block.units;
  }
  return rows.map((row) => row.blocks);
}

/**
 * @param {ReturnType<import('./quote.js').calculateQuote>} quote
 * @param {{ packages: any[], modules: any[], extras: any[] }} catalog
 * @param {'nl'|'en'} lang
 * @param {Record<string, string>} labels
 * @param {{ ghosts?: { id: string, label: string, units: number }[], freshIds?: Set<string>, intro?: boolean }} [options]
 */
export function drawingMarkup(quote, catalog, lang, labels, options = {}) {
  const { ghosts = [], freshIds = null, intro = false } = options;
  const find = (list, id) => list.find((item) => item.id === id);
  const money = (cents, trim = false) => formatMoney(cents, lang, { trim });
  const pkg = find(catalog.packages, quote.packageId);

  const placed = quote.modules.map((m) => ({
    id: m.id,
    units: unitsFor(m.price),
    label: find(catalog.modules, m.id).short[lang],
    note: m.included ? labels.included : `+ ${money(m.price)}`,
    kind: m.included ? 'included' : 'paid',
  }));
  const bySize = (a, b) => b.units - a.units;
  const ordered = [
    ...placed.filter((b) => b.kind === 'included').sort(bySize),
    ...placed.filter((b) => b.kind === 'paid').sort(bySize),
    ...ghosts.map((g) => ({ ...g, note: labels.later, kind: 'ghost' })),
  ];

  let index = 0;
  const block = (b) => {
    const classes = ['bp-block', `bp-block--${b.kind}`];
    if (intro) classes.push('is-intro');
    else if (freshIds?.has(b.id)) classes.push('is-new');
    return (
      `<span class="${classes.join(' ')}" style="--u:${b.units};--i:${index++}">` +
      `<span class="bp-block__label">${esc(b.label)}</span>` +
      `<span class="bp-block__note">${esc(b.note)}</span>` +
      `</span>`
    );
  };

  const rows = stackRows(ordered);
  const dense = rows.length > 4;
  const wall = rows.length
    ? rows.map((row) => `<span class="bp__row">${row.map(block).join('')}</span>`).join('')
    : `<span class="bp__empty">${esc(labels.empty)}</span>`;

  const annex = quote.extras.length
    ? `<span class="bp__annex">` +
      quote.extras
        .map((e) =>
          block({
            id: e.id,
            units: 1,
            label: find(catalog.extras, e.id).short[lang],
            note: `+ ${money(e.price)}`,
            kind: 'extra',
          }),
        )
        .join('') +
      `<span class="bp__annex-label">${esc(labels.outsideCap)}</span></span>`
    : '';

  const slab =
    pkg.price > 0
      ? `<span class="bp__slab${intro ? ' is-intro' : ''}">` +
        `<span>${esc(fill(labels.foundationOf, { name: pkg.name[lang] }))}</span>` +
        `<span class="bp__slab-price">${esc(money(pkg.price, true))}</span></span>`
      : `<span class="bp__slab bp__slab--none"><span>${esc(labels.noFoundation)}</span></span>`;

  return (
    `<span class="bp${intro ? ' bp--intro' : ''}${dense ? ' bp--dense' : ''}">` +
    annex +
    `<span class="bp__main"><span class="bp__wall">${wall}</span>${slab}</span>` +
    `<span class="bp__dim"><span class="bp__dim-value">${esc(money(quote.total))}</span>` +
    `<span class="bp__dim-unit">${esc(labels.perMonth)}</span></span>` +
    `<span class="bp__ground"></span>` +
    `</span>`
  );
}

/**
 * Prijsopbouw onder de tekening, als rijen voor een <dl>.
 * @param {ReturnType<import('./quote.js').calculateQuote>} quote
 * @param {{ packages: any[] }} catalog
 * @param {'nl'|'en'} lang
 * @param {Record<string, string>} labels teksten uit copy.calculator
 */
export function breakdownMarkup(quote, catalog, lang, labels) {
  const money = (cents) => formatMoney(cents, lang);
  const minus = (cents) => `− ${money(cents)}`;
  const pkg = catalog.packages.find((p) => p.id === quote.packageId);
  const row = (label, value, modifier) =>
    `<div class="breakdown__row${modifier ? ` breakdown__row--${modifier}` : ''}">` +
    `<dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;

  const rows = [
    row(
      quote.packagePrice > 0 ? fill(labels.foundationLine, { name: pkg.name[lang] }) : labels.noFoundation,
      money(quote.packagePrice),
    ),
    row(fill(labels.modulesLine, { n: quote.modules.length }), money(quote.moduleTotal)),
  ];
  if (quote.includedValue > 0) rows.push(row(labels.includedLine, minus(quote.includedValue), 'minus'));
  if (quote.capDiscount > 0) rows.push(row(labels.capLine, minus(quote.capDiscount), 'minus'));
  if (quote.extrasTotal > 0) rows.push(row(labels.extrasLine, money(quote.extrasTotal)));
  rows.push(row(labels.total, money(quote.total), 'total'));
  return rows.join('');
}
