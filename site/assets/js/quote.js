// Prijsberekening van de pakketcalculator. Puur en zonder DOM, zodat de
// build, de browser en de tests precies dezelfde regels gebruiken.
//
// Regels (gelijk aan de vorige site):
// 1. Een pakket bevat een aantal modules gratis. Dat zijn altijd de duurste
//    modules die je kiest.
// 2. Pakket + overige modules kosten samen nooit meer dan het plafond.
// 3. Losse extra's komen daar los bovenop.
// Alle bedragen zijn in centen.

import { formatMoney } from './money.js';

const sum = (items) => items.reduce((total, item) => total + item.price, 0);

/**
 * @param {{ packageId: string, moduleIds?: string[], extraIds?: string[] }} selection
 * @param {{ packages: any[], modules: any[], extras: any[] }} catalog
 * @param {number} capCents
 */
export function calculateQuote(selection, catalog, capCents) {
  const pkg = catalog.packages.find((p) => p.id === selection.packageId) ?? catalog.packages[0];
  const moduleIds = new Set(selection.moduleIds ?? []);
  const extraIds = new Set(selection.extraIds ?? []);

  // Catalogusvolgorde aanhouden; onbekende id's vallen vanzelf weg.
  const chosenModules = catalog.modules.filter((m) => moduleIds.has(m.id));
  const chosenExtras = catalog.extras.filter((e) => extraIds.has(e.id));

  // Stabiele sortering: bij gelijke prijs wint de eerste in de catalogus.
  const ranked = [...chosenModules].sort((a, b) => b.price - a.price);
  const includedIds = new Set(ranked.slice(0, pkg.included).map((m) => m.id));

  const moduleTotal = sum(chosenModules);
  const includedValue = sum(chosenModules.filter((m) => includedIds.has(m.id)));
  const subtotal = pkg.price + moduleTotal - includedValue;
  const capped = Math.min(subtotal, capCents);
  const capDiscount = subtotal - capped;
  const extrasTotal = sum(chosenExtras);

  return {
    packageId: pkg.id,
    packagePrice: pkg.price,
    includedSlots: pkg.included,
    modules: chosenModules.map((m) => ({ id: m.id, price: m.price, included: includedIds.has(m.id) })),
    extras: chosenExtras.map((e) => ({ id: e.id, price: e.price })),
    moduleTotal,
    includedValue,
    capDiscount,
    extrasTotal,
    total: capped + extrasTotal,
    savings: includedValue + capDiscount,
  };
}

/**
 * Leesbare samenvatting van een berekening, voor in de aanvraag-e-mail.
 * @param {ReturnType<typeof calculateQuote>} quote
 * @param {{ packages: any[], modules: any[], extras: any[] }} catalog
 * @param {'nl'|'en'} lang
 * @param {{ included: string, extras: string, total: string, perMonth: string, save: string, noModules: string }} labels
 */
export function describeQuote(quote, catalog, lang, labels) {
  const money = (cents) => formatMoney(cents, lang);
  const byId = (list, id) => list.find((item) => item.id === id);

  const pkg = byId(catalog.packages, quote.packageId);
  const head = quote.packagePrice > 0 ? `${pkg.name[lang]} (${money(quote.packagePrice)})` : pkg.name[lang];

  const moduleList = quote.modules.length
    ? quote.modules
        .map((m) => `${byId(catalog.modules, m.id).name[lang]} (${m.included ? labels.included : `+ ${money(m.price)}`})`)
        .join(', ')
    : labels.noModules;

  let text = `${head}: ${moduleList}.`;
  if (quote.extras.length) {
    const extraList = quote.extras.map((e) => `${byId(catalog.extras, e.id).name[lang]} (+ ${money(e.price)})`).join(', ');
    text += ` ${labels.extras}: ${extraList}.`;
  }
  text += ` ${labels.total}: ${money(quote.total)} ${labels.perMonth}`;
  if (quote.savings > 0) text += ` (${labels.save} ${money(quote.savings)})`;
  return `${text}.`;
}
