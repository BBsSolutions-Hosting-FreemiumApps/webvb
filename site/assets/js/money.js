// Bedragen weergeven in de notatie van de taal van de pagina.
// Wordt zowel door de build (Node) als in de browser gebruikt.

const LOCALES = { nl: 'nl-NL', en: 'en-IE' };
const formatters = new Map();

function formatter(lang, decimals) {
  const key = `${lang}:${decimals}`;
  if (!formatters.has(key)) {
    formatters.set(
      key,
      new Intl.NumberFormat(LOCALES[lang] ?? LOCALES.nl, {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    );
  }
  return formatters.get(key);
}

/**
 * @param {number} cents bedrag in centen
 * @param {'nl'|'en'} lang
 * @param {{ trim?: boolean }} [options] trim: laat ",00" weg bij hele euro's
 */
export function formatMoney(cents, lang = 'nl', { trim = false } = {}) {
  const decimals = trim && cents % 100 === 0 ? 0 : 2;
  return formatter(lang, decimals).format(cents / 100);
}
