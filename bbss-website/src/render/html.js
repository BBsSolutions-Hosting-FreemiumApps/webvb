// Kleine HTML-helper: `html` escapet alle ingevoegde waarden, tenzij ze met
// `raw()` als veilige HTML zijn gemarkeerd. Zo kan inhoud uit de content-
// bestanden nooit per ongeluk de opmaak breken.

class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/** Markeer een string als veilige HTML. */
export const raw = (value) => new SafeHtml(String(value));

function serialize(value) {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(serialize).join('');
  if (value instanceof SafeHtml) return value.value;
  return esc(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => {
    out += serialize(value) + strings[i + 1];
  });
  return new SafeHtml(out);
}

/** Vul {plaatshouders} in een tekst. */
export const fill = (template, values) =>
  template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match));

/**
 * Vul plaatshouders met HTML-fragmenten (bijv. <strong>). De tekst zelf wordt
 * geëscapet, de ingevoegde waarden mogen SafeHtml zijn.
 */
export function fillHtml(template, values) {
  const parts = template.split(/(\{\w+\})/g).map((part) => {
    const key = part.match(/^\{(\w+)\}$/)?.[1];
    if (key && key in values) return serialize(values[key]);
    return esc(part);
  });
  return raw(parts.join(''));
}

/** JSON veilig in een <script>-blok zetten ("<" wordt \u003c, dus geen </script>). */
export const jsonForScript = (data) => raw(JSON.stringify(data).replace(/</g, '\\u003c'));
