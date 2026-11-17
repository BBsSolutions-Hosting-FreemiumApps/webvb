// Controle en opslagformaat van inhoud.json. Dezelfde controle draait in de
// editor (voordat je exporteert), bij het bouwen en in de tests. Zo komt een
// fout in de inhoud nooit online: de publicatie stopt en de oude site blijft.

export const SCHEMA_VERSION = 1;
export const ACCENTS = ['midnight', 'emerald', 'ocean', 'amber'];
export const MODES = ['dark', 'light', 'system'];
export const LANGS = ['nl', 'en'];
export const MAX_LOGO_BYTES = 300 * 1024;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => typeof v === 'string' && v.trim() !== '';
const isCents = (v) => Number.isInteger(v) && v >= 0;

/** Inhoud als JSON-tekst, met zachte afbreekstreepjes zichtbaar als \u00ad. */
export const toJson = (content) => `${JSON.stringify(content, null, 2).replace(/\u00ad/g, '\\u00ad')}\n`;

/**
 * Controleert de inhoud. Geeft een lijst problemen terug; leeg = in orde.
 * @returns {{ path: string, message: string }[]}
 */
export function checkContent(content) {
  const problems = [];
  const add = (path, message) => problems.push({ path, message });

  if (!isObject(content)) return [{ path: '', message: 'Dit is geen geldig inhoudsbestand.' }];
  if (content.schemaVersion !== SCHEMA_VERSION) {
    add('schemaVersion', `Onbekende versie van het inhoudsbestand (verwacht ${SCHEMA_VERSION}).`);
  }

  const bilingual = (value, path, label) => {
    for (const lang of LANGS) {
      if (!filled(value?.[lang])) add(`${path}.${lang}`, `${label} (${lang.toUpperCase()}) is leeg.`);
    }
  };

  // Bedrijf
  const site = content.site;
  if (!isObject(site)) {
    add('site', 'Bedrijfsgegevens ontbreken.');
  } else {
    if (!filled(site.name)) add('site.name', 'Vul de bedrijfsnaam in.');
    if (!/^https:\/\/\S*[^\s/]$/.test(site.url ?? '')) {
      add('site.url', 'Het websiteadres moet beginnen met https:// en mag niet op een / eindigen.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(site.email ?? '')) add('site.email', 'Vul een geldig e-mailadres in.');
    if (!/^\d{8,15}$/.test(site.whatsapp ?? '')) {
      add('site.whatsapp', 'WhatsApp-nummer: alleen cijfers met landcode, zonder + (bijv. 31612345678).');
    }
    if (!/^\+\d{8,15}$/.test(site.phone ?? '')) add('site.phone', 'Telefoonnummer: begin met + en landcode (bijv. +31612345678).');
    if (!filled(site.phoneDisplay)) add('site.phoneDisplay', 'Vul in hoe het telefoonnummer op de site staat.');
    for (const key of ['ajaxEndpoint', 'fallbackAction']) {
      if (!/^https:\/\/\S+$/.test(site.form?.[key] ?? '')) add(`site.form.${key}`, 'Het formulieradres moet beginnen met https://.');
    }
    if (!Number.isInteger(site.priceCap) || site.priceCap <= 0) add('site.priceCap', 'Het prijsplafond moet een bedrag boven nul zijn.');
    if (typeof site.rating?.score !== 'number' || site.rating.score < 0 || site.rating.score > 5) {
      add('site.rating.score', 'De beoordeling moet tussen 0 en 5 liggen.');
    }
    if (!Number.isInteger(site.rating?.customers) || site.rating.customers < 0) {
      add('site.rating.customers', 'Het aantal klanten moet een heel getal zijn.');
    }
    bilingual(site.tagline, 'site.tagline', 'Slogan');
  }

  // Stijl
  const style = content.style;
  if (!isObject(style)) {
    add('style', 'Stijlinstellingen ontbreken.');
  } else {
    if (!ACCENTS.includes(style.accent)) add('style.accent', 'Kies een van de kleurthema\'s.');
    if (!MODES.includes(style.mode)) add('style.mode', 'Kies donker, licht of systeem.');
    if (style.logo) {
      if (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(style.logo)) {
        add('style.logo', 'Het logo moet een PNG-, JPG-, WebP- of SVG-afbeelding zijn.');
      } else if (style.logo.length * 0.75 > MAX_LOGO_BYTES) {
        add('style.logo', `Het logo is te groot (maximaal ${MAX_LOGO_BYTES / 1024} kB).`);
      }
    }
  }

  // Pakketten, modules en extra's
  const catalog = content.catalog;
  if (!isObject(catalog)) {
    add('catalog', 'Pakketten en modules ontbreken.');
  } else {
    const ids = new Map();
    const checkItems = (list, key, label, { needsFeatures = false, minPrice = 0 } = {}) => {
      if (!Array.isArray(list)) {
        add(`catalog.${key}`, `${label}: lijst ontbreekt.`);
        return [];
      }
      list.forEach((item, i) => {
        const path = `catalog.${key}.${i}`;
        const name = item?.name?.nl || `nummer ${i + 1}`;
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item?.id ?? '')) {
          add(`${path}.id`, `${label} "${name}": de code mag alleen kleine letters, cijfers en streepjes bevatten.`);
        } else if (ids.has(item.id)) {
          add(`${path}.id`, `${label} "${name}": de code "${item.id}" wordt al gebruikt.`);
        } else {
          ids.set(item.id, key);
        }
        if (!isCents(item?.price) || item.price < minPrice) add(`${path}.price`, `${label} "${name}": ongeldige prijs.`);
        bilingual(item?.name, `${path}.name`, `${label} ${i + 1}, naam`);
        if (key === 'packages') {
          bilingual(item?.tagline, `${path}.tagline`, `${label} "${name}", ondertitel`);
          if (!Number.isInteger(item?.included) || item.included < 0) {
            add(`${path}.included`, `${label} "${name}": aantal inbegrepen modules moet een heel getal zijn.`);
          }
        } else {
          bilingual(item?.short, `${path}.short`, `${label} "${name}", korte naam`);
          bilingual(item?.desc, `${path}.desc`, `${label} "${name}", omschrijving`);
        }
        if (item?.features !== undefined || needsFeatures) {
          for (const lang of LANGS) {
            const features = item?.features?.[lang];
            if (!Array.isArray(features) || features.length === 0 || !features.every(filled)) {
              add(`${path}.features.${lang}`, `${label} "${name}": vul de kenmerken (${lang.toUpperCase()}) in.`);
            }
          }
        }
      });
      return list;
    };

    const packages = checkItems(catalog.packages, 'packages', 'Pakket');
    const modules = checkItems(catalog.modules, 'modules', 'Module', { minPrice: 1 });
    checkItems(catalog.extras, 'extras', 'Extra', { minPrice: 1 });

    if (!packages.some((p) => p?.price > 0 && p?.features)) {
      add('catalog.packages', 'Er moet minstens één pakket met een prijs en kenmerken zijn.');
    }
    if (modules.length === 0) add('catalog.modules', 'Er moet minstens één module zijn.');

    const selection = catalog.defaultSelection;
    if (!isObject(selection)) {
      add('catalog.defaultSelection', 'De startkeuze van de calculator ontbreekt.');
    } else {
      if (ids.get(selection.packageId) !== 'packages') {
        add('catalog.defaultSelection.packageId', 'De startkeuze verwijst naar een pakket dat niet bestaat.');
      }
      for (const [key, kind] of [
        ['moduleIds', 'modules'],
        ['extraIds', 'extras'],
      ]) {
        if (!Array.isArray(selection[key]) || selection[key].some((id) => ids.get(id) !== kind)) {
          add(`catalog.defaultSelection.${key}`, 'De startkeuze verwijst naar iets dat niet (meer) bestaat.');
        }
      }
    }
  }

  // Veelgestelde vragen
  for (const lang of LANGS) {
    const list = content.faq?.[lang];
    if (!Array.isArray(list) || list.length === 0) {
      add(`faq.${lang}`, `Vragen (${lang.toUpperCase()}): er moet minstens één vraag zijn.`);
      continue;
    }
    list.forEach((item, i) => {
      if (!filled(item?.q)) add(`faq.${lang}.${i}.q`, `Vraag ${i + 1} (${lang.toUpperCase()}) is leeg.`);
      if (!filled(item?.a)) add(`faq.${lang}.${i}.a`, `Antwoord ${i + 1} (${lang.toUpperCase()}) is leeg.`);
    });
  }

  // Teksten: Nederlands en Engels moeten dezelfde onderdelen hebben en
  // nergens leeg zijn.
  const walk = (nl, en, path) => {
    if (typeof nl === 'string') {
      if (!filled(nl)) add(`copy.nl.${path}`, `Tekst "${path}" (NL) is leeg.`);
      if (!filled(en)) add(`copy.en.${path}`, `Tekst "${path}" (EN) ontbreekt of is leeg.`);
      return;
    }
    if (Array.isArray(nl)) {
      if (!Array.isArray(en)) return add(`copy.en.${path}`, `Tekst "${path}" (EN) ontbreekt.`);
      nl.forEach((item, i) => walk(item, en[i] ?? (typeof item === 'string' ? '' : {}), `${path}.${i}`));
      return;
    }
    if (isObject(nl)) {
      for (const key of Object.keys(nl)) walk(nl[key], isObject(en) ? en[key] : undefined, path ? `${path}.${key}` : key);
    }
  };
  if (!isObject(content.copy?.nl) || !isObject(content.copy?.en)) add('copy', 'De teksten ontbreken.');
  else walk(content.copy.nl, content.copy.en, '');

  return problems;
}
