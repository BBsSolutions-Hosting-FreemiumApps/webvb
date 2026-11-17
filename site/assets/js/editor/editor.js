// Editor voor de website, op /bewerk/. Werkt zoals de editor van de vcard:
// links pas je de inhoud aan, rechts zie je meteen de echte pagina.
//
// Wat je verandert, blijft als concept in deze browser. Online komt het pas
// als de eigenaar inhoud.json in de repository vervangt; daarna bouwt en
// publiceert GitHub de site vanzelf. Iedereen kan dus bewerken en exporteren,
// maar alleen de eigenaar publiceert.

import { renderPage } from '../render/page.js';
import { esc } from '../render/html.js';
import { SERVICE_ICONS } from '../render/icons.js';
import { checkContent, toJson, ACCENTS, MAX_LOGO_BYTES, SCHEMA_VERSION } from '../content.js';
import { formatMoney } from '../money.js';

const DRAFT_KEY = 'bbs-editor:draft';
const app = document.querySelector('[data-editor]');

const state = {
  content: null, // het concept waar je aan werkt
  published: null, // de live versie (site/inhoud.json)
  lang: 'nl',
  tab: 'bedrijf',
  device: 'desktop',
  open: new Set(), // opengeklapte items in lijsten, bijv. "modules.3"
  problemsOpen: false,
  notice: null,
};

/* ---------- Hulpmiddelen ---------- */

const clone = (value) => structuredClone(value);
const keysOf = (path) => path.split('.').map((key) => (/^\d+$/.test(key) ? Number(key) : key));
const getAt = (object, path) => keysOf(path).reduce((value, key) => (value == null ? undefined : value[key]), object);
function setAt(object, path, value) {
  const keys = keysOf(path);
  const last = keys.pop();
  const parent = keys.reduce((target, key) => target[key], object);
  if (value === undefined) delete parent[last];
  else parent[last] = value;
}

const centsToText = (cents) => (Number.isInteger(cents) ? (cents / 100).toFixed(2).replace('.', ',') : '');
function textToCents(text) {
  const clean = String(text).replace(/[\s€]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}
const euro = (cents) => (Number.isInteger(cents) ? formatMoney(cents, 'nl') : '–');
const debounce = (fn, ms) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

/* ---------- Concept in de browser ---------- */

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    return draft?.content?.schemaVersion === SCHEMA_VERSION ? draft : null;
  } catch {
    return null;
  }
}

const saveDraft = debounce(() => {
  try {
    if (toJson(state.content) === toJson(state.published)) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), content: state.content }));
  } catch {
    /* geen opslag beschikbaar: het concept blijft alleen zolang dit tabblad open is */
  }
}, 400);

/* ---------- Velden ---------- */

// Paden die een tabblad toont. "Overige teksten" toont de rest.
let registered = null;
let fieldCount = 0;
const register = (path) => registered?.add(path);
const nextId = () => `ed-f${++fieldCount}`;
const isLangPath = (path) => /(^|\.)(nl|en)(\.|$)/.test(path);
const badge = (path) => (isLangPath(path) ? ` <span class="ed-badge">${state.lang.toUpperCase()}</span>` : '');
const t = (key) => `copy.${state.lang}.${key}`;

function wrap(path, label, control, id, hint) {
  return (
    `<div class="field ed-field">` +
    `<label class="field__label" for="${id}">${esc(label)}${badge(path)}</label>${control}` +
    (hint ? `<p class="ed-hint">${hint}</p>` : '') +
    `</div>`
  );
}

function text(path, label, { hint = '', rows = 0, type = 'text', inputmode = '' } = {}) {
  register(path);
  const id = nextId();
  const value = getAt(state.content, path) ?? '';
  const control = rows
    ? `<textarea class="field__input" id="${id}" data-path="${esc(path)}" rows="${rows}">${esc(value)}</textarea>`
    : `<input class="field__input" id="${id}" data-path="${esc(path)}" type="${type}" value="${esc(value)}" autocomplete="off"${inputmode ? ` inputmode="${inputmode}"` : ''}>`;
  return wrap(path, label, control, id, hint);
}

function money(path, label, { hint = '' } = {}) {
  register(path);
  const id = nextId();
  const control =
    `<div class="ed-money"><span aria-hidden="true">€</span>` +
    `<input class="field__input" id="${id}" data-path="${esc(path)}" data-kind="money" inputmode="decimal" value="${esc(centsToText(getAt(state.content, path)))}" autocomplete="off"></div>`;
  return wrap(path, label, control, id, hint);
}

function number(path, label, { hint = '', decimal = false, max = '' } = {}) {
  register(path);
  const id = nextId();
  const value = getAt(state.content, path);
  const control = `<input class="field__input ed-number" id="${id}" data-path="${esc(path)}" data-kind="${decimal ? 'decimal' : 'int'}" inputmode="${decimal ? 'decimal' : 'numeric'}" value="${esc(value ?? '')}"${max !== '' ? ` data-max="${max}"` : ''} autocomplete="off">`;
  return wrap(path, label, control, id, hint);
}

function lines(path, label, { hint = '' } = {}) {
  register(path);
  const id = nextId();
  const value = (getAt(state.content, path) ?? []).join('\n');
  const control = `<textarea class="field__input" id="${id}" data-path="${esc(path)}" data-kind="lines" rows="4">${esc(value)}</textarea>`;
  return wrap(path, label, control, id, hint);
}

function select(path, label, options, { hint = '' } = {}) {
  register(path);
  const id = nextId();
  const current = getAt(state.content, path);
  const control =
    `<select class="field__input" id="${id}" data-path="${esc(path)}" data-kind="select">` +
    options.map((o) => `<option value="${esc(o.value)}"${o.value === current ? ' selected' : ''}>${esc(o.label)}</option>`).join('') +
    `</select>`;
  return wrap(path, label, control, id, hint);
}

function checkbox(path, label, { kind = 'bool', checked, extra = '' } = {}) {
  if (kind === 'bool') register(path);
  const on = checked ?? Boolean(getAt(state.content, path));
  return (
    `<label class="ed-check"><input type="checkbox" data-path="${esc(path)}" data-kind="${kind}"${extra}${on ? ' checked' : ''}>` +
    `<span>${esc(label)}</span></label>`
  );
}

function radios(path, label, options, { hint = '' } = {}) {
  register(path);
  const current = getAt(state.content, path);
  return (
    `<fieldset class="ed-field ed-fieldset"><legend class="field__label">${esc(label)}</legend><div class="segmented">` +
    options
      .map(
        (o) =>
          `<label class="segmented__option"><input type="radio" name="${esc(path)}" value="${esc(o.value)}" data-path="${esc(path)}" data-kind="radio"${o.value === current ? ' checked' : ''}>` +
          (o.swatch ? `<span class="swatch swatch--${o.swatch}" aria-hidden="true"></span>` : '') +
          `<span>${esc(o.label)}</span></label>`,
      )
      .join('') +
    `</div>${hint ? `<p class="ed-hint">${hint}</p>` : ''}</fieldset>`
  );
}

const group = (title, body, note = '') =>
  `<section class="ed-group"><h2 class="ed-group__title">${esc(title)}</h2>${note ? `<p class="ed-hint">${note}</p>` : ''}${body}</section>`;

const advanced = (title, body) =>
  `<details class="ed-advanced"><summary>${esc(title)}</summary><div class="ed-advanced__body">${body}</div></details>`;

/* ---------- Lijsten ---------- */

function uniqueId(prefix) {
  const { packages, modules, extras } = state.content.catalog;
  const used = new Set([...packages, ...modules, ...extras].map((item) => item.id));
  let n = 1;
  while (used.has(`${prefix}-${n}`)) n += 1;
  return `${prefix}-${n}`;
}

const nlOrEn = (nl, en) => (lang) => (lang === 'nl' ? nl() : en());

const LISTS = {
  services: {
    paired: true,
    path: (lang) => `copy.${lang}.services.items`,
    create: nlOrEn(
      () => ({ icon: 'monitor', title: 'Nieuwe dienst', text: 'Beschrijf kort wat je voor klanten doet.' }),
      () => ({ icon: 'monitor', title: 'New service', text: 'Briefly describe what you do for clients.' }),
    ),
  },
  steps: {
    paired: true,
    path: (lang) => `copy.${lang}.process.steps`,
    create: nlOrEn(
      () => ({ title: 'Nieuwe stap', text: 'Beschrijf wat er in deze stap gebeurt.' }),
      () => ({ title: 'New step', text: 'Describe what happens in this step.' }),
    ),
  },
  faq: {
    path: (lang) => `faq.${lang}`,
    create: nlOrEn(
      () => ({ q: 'Nieuwe vraag?', a: 'Schrijf hier het antwoord.' }),
      () => ({ q: 'New question?', a: 'Write the answer here.' }),
    ),
  },
  packages: {
    path: () => 'catalog.packages',
    create: () => ({
      id: uniqueId('pakket'),
      price: 1000,
      included: 1,
      name: { nl: 'Nieuw pakket', en: 'New package' },
      tagline: { nl: 'Korte omschrijving', en: 'Short description' },
      features: { nl: ['Eerste kenmerk'], en: ['First feature'] },
    }),
    onRemove: (item) => {
      const selection = state.content.catalog.defaultSelection;
      if (selection.packageId === item.id) selection.packageId = state.content.catalog.packages[0]?.id ?? '';
    },
  },
  modules: {
    path: () => 'catalog.modules',
    create: () => ({
      id: uniqueId('module'),
      price: 422,
      name: { nl: 'Nieuwe module', en: 'New module' },
      short: { nl: 'Nieuw', en: 'New' },
      desc: { nl: 'Wat doet deze module voor je klant?', en: 'What does this module do for your client?' },
    }),
    onRemove: (item) => {
      const selection = state.content.catalog.defaultSelection;
      selection.moduleIds = selection.moduleIds.filter((id) => id !== item.id);
    },
  },
  extras: {
    path: () => 'catalog.extras',
    create: () => ({
      id: uniqueId('extra'),
      price: 500,
      name: { nl: 'Nieuwe extra', en: 'New extra' },
      short: { nl: 'Extra', en: 'Extra' },
      desc: { nl: 'Wat krijgt de klant erbij?', en: 'What does the client get?' },
    }),
    onRemove: (item) => {
      const selection = state.content.catalog.defaultSelection;
      selection.extraIds = selection.extraIds.filter((id) => id !== item.id);
    },
  },
};

const listPaths = (name) => (LISTS[name].paired ? ['nl', 'en'].map(LISTS[name].path) : [LISTS[name].path(state.lang)]);

function list(name, { title, itemTitle, titlePath, body, add, note = '' }) {
  const path = LISTS[name].path(state.lang);
  const items = getAt(state.content, path) ?? [];
  const rows = items
    .map((item, i) => {
      const key = `${name}.${i}`;
      const p = `${path}.${i}`;
      return (
        `<details class="ed-item" data-open-key="${key}"${state.open.has(key) ? ' open' : ''}>` +
        `<summary><span data-title-path="${esc(titlePath(p))}">${esc(itemTitle(item) || 'Zonder titel')}</span></summary>` +
        `<div class="ed-item__body">${body(item, p, i)}` +
        `<div class="ed-item__tools">` +
        `<button type="button" class="btn btn--ghost btn--small" data-action="list" data-list="${name}" data-op="up" data-index="${i}"${i === 0 ? ' disabled' : ''}>Omhoog</button>` +
        `<button type="button" class="btn btn--ghost btn--small" data-action="list" data-list="${name}" data-op="down" data-index="${i}"${i === items.length - 1 ? ' disabled' : ''}>Omlaag</button>` +
        `<button type="button" class="btn btn--ghost btn--small ed-danger" data-action="list" data-list="${name}" data-op="remove" data-index="${i}">Verwijderen</button>` +
        `</div></div></details>`
      );
    })
    .join('');
  return (
    `<section class="ed-group ed-list"><h2 class="ed-group__title">${esc(title)}</h2>${note ? `<p class="ed-hint">${note}</p>` : ''}` +
    rows +
    `<button type="button" class="btn btn--outline btn--small ed-add" data-action="list" data-list="${name}" data-op="add">+ ${esc(add)}</button></section>`
  );
}

function listOp(name, op, index) {
  const def = LISTS[name];
  const paths = listPaths(name);
  const arrays = paths.map((p) => getAt(state.content, p));
  const primary = arrays[0];

  if (op === 'add') {
    arrays.forEach((array, k) => array.push(def.create(def.paired ? ['nl', 'en'][k] : state.lang)));
    state.open.add(`${name}.${primary.length - 1}`);
  } else if (op === 'remove') {
    const item = primary[index];
    const label = getAt(item, 'name.nl') || item?.title || item?.q || 'dit onderdeel';
    if (!confirm(`"${label}" verwijderen?`)) return;
    arrays.forEach((array) => index < array.length && array.splice(index, 1));
    def.onRemove?.(item);
    state.open.clear();
  } else {
    const target = op === 'up' ? index - 1 : index + 1;
    arrays.forEach((array) => {
      if (target >= 0 && target < array.length && index < array.length) [array[index], array[target]] = [array[target], array[index]];
    });
    state.open.clear();
    state.open.add(`${name}.${target}`);
  }
  changed();
  renderPanel();
}

/* ---------- Tabbladen ---------- */

const accentLabels = { midnight: 'Midnight (paars)', emerald: 'Emerald (groen)', ocean: 'Ocean (blauw)', amber: 'Amber (oranje)' };

const TABS = [
  {
    id: 'bedrijf',
    label: 'Bedrijf',
    target: '#contact',
    render: () =>
      group(
        'Bedrijf',
        text('site.name', 'Bedrijfsnaam', { hint: 'Het eerste woord staat vet in het logo, de rest ernaast.' }) +
          text(`site.tagline.${state.lang}`, 'Slogan', { hint: 'Staat onder het logo in de voet van de site.' }),
      ) +
      group(
        'Contactgegevens',
        text('site.email', 'E-mailadres', { type: 'email', hint: 'Staat op de site; aanvragen gaan via het formulieradres onder "Geavanceerd".' }) +
          text('site.phoneDisplay', 'Telefoonnummer zoals het op de site staat') +
          text('site.phone', 'Telefoonnummer voor de belknop', { hint: 'Met landcode, zonder spaties: <code>+31612345678</code>.' }) +
          text('site.whatsapp', 'WhatsApp-nummer', { inputmode: 'numeric', hint: 'Alleen cijfers met landcode, zonder +: <code>31612345678</code>.' }),
      ) +
      group(
        'Beoordeling en prijsplafond',
        number('site.rating.score', 'Beoordeling (0 tot 5)', { decimal: true, max: 5 }) +
          number('site.rating.customers', 'Aantal tevreden klanten') +
          money('site.priceCap', 'Maximale maandprijs voor pakket en modules', {
            hint: "Losse extra's komen hier bovenop. Dit bedrag staat ook in de veelgestelde vragen.",
          }),
      ) +
      advanced(
        'Geavanceerd',
        text('site.url', 'Adres van de website', { hint: 'Bijvoorbeeld <code>https://bbss.to</code>, zonder / aan het eind.' }) +
          text('site.form.ajaxEndpoint', 'FormSubmit-adres (met JavaScript)') +
          text('site.form.fallbackAction', 'FormSubmit-adres (zonder JavaScript)'),
      ),
  },
  {
    id: 'stijl',
    label: 'Stijl',
    target: '#top',
    render: () =>
      group(
        'Kleur en weergave',
        radios('style.accent', 'Kleurthema', ACCENTS.map((a) => ({ value: a, label: accentLabels[a], swatch: a }))) +
          radios('style.mode', 'Weergave', [
            { value: 'dark', label: 'Donker' },
            { value: 'light', label: 'Licht' },
            { value: 'system', label: 'Volgt het apparaat' },
          ]),
        'Hiermee opent de site. Bezoekers kunnen zelf nog een andere kleur, weergave of tekstgrootte kiezen.',
      ) + logoField(),
  },
  {
    id: 'begin',
    label: 'Begin',
    target: '#top',
    render: () =>
      group(
        'Bovenaan de pagina',
        text(t('hero.title'), 'Kop') +
          text(t('hero.lead'), 'Inleiding', { rows: 4 }) +
          text(t('hero.price'), 'Prijsregel', { hint: '<code>{price}</code> wordt de prijs van het goedkoopste pakket.' }) +
          text(t('hero.primary'), 'Hoofdknop') +
          text(t('hero.secondary'), 'Tweede knop') +
          text(t('hero.rating'), 'Beoordeling', { hint: '<code>{score}</code> wordt de beoordeling.' }) +
          text(t('hero.ratingNote'), 'Tekst na de beoordeling') +
          text(t('hero.customers'), 'Klanten', { hint: '<code>{n}</code> wordt het aantal klanten.' }) +
          text(t('hero.support'), 'Support') +
          text(t('hero.caption'), 'Onderschrift bij de tekening', { rows: 2 }) +
          text(t('hero.ghosts.reviews'), 'Gestippeld blok 1 in de tekening') +
          text(t('hero.ghosts.whatsapp'), 'Gestippeld blok 2 in de tekening'),
      ) +
      group(
        'Google en delen',
        text(t('meta.title'), 'Titel in Google en op het tabblad') +
          text(t('meta.description'), 'Omschrijving in Google', { rows: 3 }) +
          text(t('meta.ogTitle'), 'Titel bij delen via WhatsApp of LinkedIn'),
      ),
  },
  {
    id: 'diensten',
    label: 'Diensten',
    target: '#diensten',
    render: () =>
      group('Kop', text(t('services.title'), 'Titel') + text(t('services.intro'), 'Inleiding', { rows: 3 })) +
      list('services', {
        title: 'Diensten',
        add: 'Dienst toevoegen',
        note: 'Toevoegen, verwijderen en verplaatsen geldt voor beide talen.',
        itemTitle: (item) => item.title,
        titlePath: (p) => `${p}.title`,
        body: (item, p) =>
          select(`${p}.icon`, 'Icoon', Object.entries(SERVICE_ICONS).map(([value, label]) => ({ value, label }))) +
          text(`${p}.title`, 'Titel') +
          text(`${p}.text`, 'Tekst', { rows: 3 }),
      }),
  },
  {
    id: 'pakketten',
    label: 'Pakketten',
    target: '#pakketten',
    render: () =>
      group(
        'Kop',
        text(t('packages.title'), 'Titel') +
          text(t('packages.intro'), 'Inleiding', { rows: 3 }) +
          text(t('packages.popular'), 'Label bij het populaire pakket') +
          text(t('packages.capNote'), 'Regel onder de pakketten', { rows: 3, hint: '<code>{cap}</code> wordt het prijsplafond.' }),
      ) +
      list('packages', {
        title: 'Pakketten',
        add: 'Pakket toevoegen',
        itemTitle: (item) => item.name?.[state.lang],
        titlePath: (p) => `${p}.name.${state.lang}`,
        body: (item, p) =>
          text(`${p}.name.${state.lang}`, 'Naam') +
          text(`${p}.tagline.${state.lang}`, 'Ondertitel') +
          money(`${p}.price`, 'Prijs per maand') +
          number(`${p}.included`, 'Aantal modules inbegrepen') +
          checkbox(`${p}.popular`, 'Markeer als "meest gekozen"') +
          checkbox(`${p}.features`, 'Toon als pakketkaart (anders alleen in de calculator)', { kind: 'card', checked: Boolean(item.features) }) +
          (item.features ? lines(`${p}.features.${state.lang}`, 'Kenmerken op de kaart', { hint: 'Eén kenmerk per regel.' }) : ''),
      }) +
      group(
        'Startkeuze van de calculator',
        select(
          'catalog.defaultSelection.packageId',
          'Pakket dat al gekozen is',
          state.content.catalog.packages.map((p) => ({ value: p.id, label: `${p.name.nl} (${euro(p.price)})` })),
        ),
      ),
  },
  {
    id: 'modules',
    label: 'Modules',
    target: '#calculator',
    render: () => {
      const selection = state.content.catalog.defaultSelection;
      const itemBody = (kind) => (item, p) =>
        text(`${p}.name.${state.lang}`, 'Naam') +
        text(`${p}.short.${state.lang}`, 'Korte naam in de bouwtekening', { hint: 'Eén of twee woorden.' }) +
        text(`${p}.desc.${state.lang}`, 'Omschrijving', { rows: 3 }) +
        money(`${p}.price`, 'Prijs per maand', {
          hint: kind === 'moduleIds' ? 'Per € 4,22 wordt het blok in de bouwtekening een steen breder (maximaal vier).' : '',
        }) +
        checkbox(`catalog.defaultSelection.${kind}`, 'Staat aan als de calculator opent', {
          kind: 'selection',
          checked: selection[kind].includes(item.id),
          extra: ` data-id="${esc(item.id)}"`,
        });
      return (
        group('Kop van de calculator', text(t('calculator.title'), 'Titel') + text(t('calculator.intro'), 'Inleiding', { rows: 3 })) +
        list('modules', {
          title: 'Modules',
          add: 'Module toevoegen',
          note: 'De duurste gekozen modules vallen automatisch binnen het pakket.',
          itemTitle: (item) => `${item.name?.[state.lang] ?? ''}`,
          titlePath: (p) => `${p}.name.${state.lang}`,
          body: itemBody('moduleIds'),
        }) +
        list('extras', {
          title: "Losse extra's",
          add: 'Extra toevoegen',
          note: 'Extra\'s vallen buiten het prijsplafond.',
          itemTitle: (item) => `${item.name?.[state.lang] ?? ''}`,
          titlePath: (p) => `${p}.name.${state.lang}`,
          body: itemBody('extraIds'),
        })
      );
    },
  },
  {
    id: 'werkwijze',
    label: 'Werkwijze',
    target: '#werkwijze',
    render: () =>
      group('Kop', text(t('process.title'), 'Titel') + text(t('process.intro'), 'Inleiding', { rows: 2 })) +
      list('steps', {
        title: 'Stappen',
        add: 'Stap toevoegen',
        note: 'Toevoegen, verwijderen en verplaatsen geldt voor beide talen.',
        itemTitle: (item) => item.title,
        titlePath: (p) => `${p}.title`,
        body: (item, p) => text(`${p}.title`, 'Titel') + text(`${p}.text`, 'Tekst', { rows: 3 }),
      }),
  },
  {
    id: 'contact',
    label: 'Contact',
    target: '#contact',
    render: () =>
      group(
        'Contact',
        text(t('contact.title'), 'Titel') +
          text(t('contact.intro'), 'Inleiding', { rows: 2 }) +
          text(t('contact.direct'), 'Kop boven de contactgegevens') +
          text(t('contact.submit'), 'Knop om te versturen') +
          text(t('contact.note'), 'Regel onder het formulier', { rows: 2, hint: '<code>{email}</code> wordt het e-mailadres.' }),
      ) +
      group(
        'Na het versturen',
        text(t('contact.successTitle'), 'Kop als het gelukt is') +
          text(t('contact.successText'), 'Tekst als het gelukt is', { rows: 3, hint: '<code>{name}</code> en <code>{email}</code> worden ingevuld.' }) +
          text(t('contact.failTitle'), 'Kop als het mislukt is') +
          text(t('contact.failText'), 'Tekst als het mislukt is', { rows: 3 }),
      ) +
      group(
        'Bevestigingsmail',
        text(t('mail.body'), 'Tekst van de mail die de klant krijgt', {
          rows: 14,
          hint: '<code>{name}</code>, <code>{email}</code>, <code>{phone}</code>, <code>{package}</code> en <code>{message}</code> worden ingevuld.',
        }),
      ),
  },
  {
    id: 'vragen',
    label: 'Vragen',
    target: '#vragen',
    render: () =>
      group(
        'Kop',
        text(t('faq.title'), 'Titel') + text(t('faq.more'), 'Zin onder de vragen') + text(t('faq.moreLink'), 'Linktekst naar WhatsApp'),
      ) +
      list('faq', {
        title: 'Vragen',
        add: 'Vraag toevoegen',
        note: 'De Nederlandse en Engelse vragen zijn aparte lijsten.',
        itemTitle: (item) => item.q,
        titlePath: (p) => `${p}.q`,
        body: (item, p) =>
          text(`${p}.q`, 'Vraag') +
          text(`${p}.a`, 'Antwoord', { rows: 4, hint: '<code>{cap}</code> wordt het prijsplafond, <code>{lowest}</code> de goedkoopste module.' }),
      }),
  },
  {
    id: 'overig',
    label: 'Overige teksten',
    target: null,
    render: renderOther,
  },
];

const GROUP_NAMES = {
  meta: 'Google en delen',
  skip: 'Toegankelijkheid',
  nav: 'Menu',
  header: 'Kopbalk',
  hero: 'Bovenaan',
  services: 'Diensten',
  packages: 'Pakketten',
  calculator: 'Calculator',
  drawing: 'Bouwtekening',
  quoteText: 'Samenvatting in de aanvraag',
  process: 'Werkwijze',
  contact: 'Contact en formulier',
  mail: 'Bevestigingsmail',
  faq: 'Vragen',
  footer: 'Voet',
  settings: 'Instellingen',
  fab: 'WhatsApp-knop',
  whatsappText: 'WhatsApp-bericht',
};

function renderOther() {
  // Verzamel wat de andere tabbladen al tonen; de rest staat hier.
  const shown = new Set();
  registered = shown;
  TABS.filter((tab) => tab.id !== 'overig').forEach((tab) => tab.render());
  registered = null;

  const leaves = [];
  const walk = (value, path) => {
    if (typeof value === 'string') return shown.has(path) || leaves.push(path);
    if (Array.isArray(value)) return value.forEach((item, i) => walk(item, `${path}.${i}`));
    if (value && typeof value === 'object') Object.keys(value).forEach((key) => walk(value[key], `${path}.${key}`));
  };
  walk(state.content.copy[state.lang], `copy.${state.lang}`);

  const groups = new Map();
  for (const path of leaves) {
    const top = path.split('.')[2];
    if (!groups.has(top)) groups.set(top, []);
    groups.get(top).push(path);
  }
  return (
    `<p class="ed-hint">Alle andere teksten van de site: menu, formulier, foutmeldingen, knoppen en meer. Woorden tussen accolades, zoals <code>{name}</code>, worden automatisch ingevuld; laat die staan.</p>` +
    [...groups]
      .map(([top, paths]) =>
        advanced(
          GROUP_NAMES[top] ?? top,
          paths
            .map((path) => {
              const label = path.split('.').slice(3).join(' › ') || top;
              const long = (getAt(state.content, path) ?? '').length > 70;
              return text(path, label, { rows: long ? 3 : 0 });
            })
            .join(''),
        ),
      )
      .join('')
  );
}

function logoField() {
  const logo = state.content.style.logo;
  return group(
    'Logo',
    `<div class="ed-logo">` +
      (logo
        ? `<img src="${esc(logo)}" alt="Huidig logo">`
        : `<span class="ed-logo__none">Nu: het standaard beeldmerk (blokken op een fundering).</span>`) +
      `</div>` +
      `<div class="ed-item__tools">` +
      `<label class="btn btn--outline btn--small ed-file">Logo kiezen<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-logo-input></label>` +
      (logo ? `<button type="button" class="btn btn--ghost btn--small" data-action="logo-remove">Standaard beeldmerk gebruiken</button>` : '') +
      `</div>`,
    'PNG, JPG, WebP of SVG. Grote afbeeldingen worden verkleind tot 256 pixels. Het logo staat linksboven en in de voet.',
  );
}

/* ---------- Opbouw van het scherm ---------- */

function renderShell() {
  app.innerHTML = `
<div class="ed__side">
  <header class="ed__head">
    <h1 class="ed__title"><a href="../" target="_blank" rel="noopener">Website bewerken</a></h1>
    <div class="ed-lang" role="group" aria-label="Taal van de teksten">
      <button type="button" class="ed-lang__btn" data-action="lang" data-lang="nl">NL</button>
      <button type="button" class="ed-lang__btn" data-action="lang" data-lang="en">EN</button>
    </div>
    <button type="button" class="btn btn--outline btn--small ed__preview-toggle" data-action="toggle-preview">Voorbeeld</button>
  </header>
  <nav class="ed__tabs" role="tablist" aria-label="Onderdelen">
    ${TABS.map((tab) => `<button type="button" role="tab" class="ed__tab" id="ed-tab-${tab.id}" aria-controls="ed-panel" data-action="tab" data-tab="${tab.id}">${esc(tab.label)}</button>`).join('')}
  </nav>
  <div class="ed__notice" data-notice></div>
  <div class="ed__panel" id="ed-panel" role="tabpanel" tabindex="-1" data-panel></div>
  <footer class="ed__foot">
    <div class="ed__status" data-status aria-live="polite"></div>
    <div class="ed__actions">
      <button type="button" class="btn btn--accent btn--small" data-action="export">Exporteer</button>
      <button type="button" class="btn btn--outline btn--small" data-action="share">Stuur naar de eigenaar</button>
      <button type="button" class="btn btn--ghost btn--small" data-action="import">Importeer</button>
      <button type="button" class="btn-link" data-action="reset">Live versie laden</button>
      <input type="file" accept="application/json,.json" data-import-input hidden>
    </div>
    <details class="ed-help">
      <summary>Hoe komt dit online?</summary>
      <ol>
        <li>Klik op <strong>Exporteer</strong>. Je krijgt het bestand <code>inhoud.json</code>. Bewerkt iemand anders de site? Die kiest <strong>Stuur naar de eigenaar</strong>.</li>
        <li>Ga op GitHub naar de repository van de site en kies <strong>Add file → Upload files</strong>.</li>
        <li>Sleep <code>inhoud.json</code> erin en klik op <strong>Commit changes</strong>.</li>
        <li>GitHub controleert, bouwt en publiceert de site. Na een paar minuten staat de nieuwe versie online. Klopt er iets niet, dan blijft de oude site staan.</li>
      </ol>
    </details>
  </footer>
</div>
<section class="ed__preview" aria-label="Voorbeeld">
  <div class="ed__preview-bar">
    <div class="ed-lang" role="group" aria-label="Schermgrootte van het voorbeeld">
      <button type="button" class="ed-lang__btn" data-action="device" data-device="desktop">Computer</button>
      <button type="button" class="ed-lang__btn" data-action="device" data-device="phone">Telefoon</button>
    </div>
    <a class="btn-link" href="../" target="_blank" rel="noopener">Live site</a>
    <button type="button" class="btn btn--accent btn--small ed__preview-close" data-action="toggle-preview">Terug naar bewerken</button>
  </div>
  <div class="ed__frame" data-frame-wrap data-device="desktop">
    <iframe title="Voorbeeld van de website" data-preview></iframe>
  </div>
  <p class="ed__preview-error" data-preview-error hidden></p>
</section>`;

  frame = app.querySelector('[data-preview]');
  frame.addEventListener('load', onPreviewLoad);
  renderToggles();
}

function renderToggles() {
  for (const button of app.querySelectorAll('[data-action="tab"]')) {
    const active = button.dataset.tab === state.tab;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  }
  for (const button of app.querySelectorAll('[data-action="lang"]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === state.lang));
  }
  for (const button of app.querySelectorAll('[data-action="device"]')) {
    button.setAttribute('aria-pressed', String(button.dataset.device === state.device));
  }
  app.querySelector('[data-frame-wrap]').dataset.device = state.device;
  app.querySelector('[data-panel]').setAttribute('aria-labelledby', `ed-tab-${state.tab}`);
}

function renderPanel() {
  const panel = app.querySelector('[data-panel]');
  const scroll = panel.scrollTop;
  panel.innerHTML = TABS.find((tab) => tab.id === state.tab).render();
  panel.scrollTop = scroll;
  markProblems();
}

function renderNotice() {
  const box = app.querySelector('[data-notice]');
  box.innerHTML = state.notice
    ? `<div class="ed-notice ed-notice--${state.notice.kind}" role="${state.notice.kind === 'error' ? 'alert' : 'status'}"><p>${state.notice.html}</p>` +
      `<button type="button" class="tool" data-action="dismiss" aria-label="Melding sluiten">×</button></div>`
    : '';
}

const setNotice = (kind, message) => {
  state.notice = { kind, html: message };
  renderNotice();
};

/* ---------- Voorbeeld ---------- */

let frame;
let pendingScroll = 0;
let pendingTarget = null;

function renderPreview() {
  const error = app.querySelector('[data-preview-error]');
  let page;
  try {
    page = renderPage(state.content, state.lang, { preview: true, root: '../' });
  } catch (problem) {
    error.textContent = `Het voorbeeld kan nu niet worden getoond: los eerst de problemen hieronder op. (${problem.message})`;
    error.hidden = false;
    return;
  }
  error.hidden = true;
  try {
    pendingScroll = frame.contentWindow?.scrollY ?? 0;
  } catch {
    pendingScroll = 0;
  }
  frame.srcdoc = page;
}

const schedulePreview = debounce(renderPreview, 350);

function onPreviewLoad() {
  const win = frame.contentWindow;
  if (pendingTarget) {
    win.document.querySelector(pendingTarget)?.scrollIntoView({ block: 'start' });
    pendingTarget = null;
  } else {
    win.scrollTo(0, pendingScroll);
  }
}

function showInPreview(selector) {
  if (!selector) return;
  const target = frame.contentDocument?.querySelector(selector);
  if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
  else pendingTarget = selector;
}

/* ---------- Status en problemen ---------- */

function tabForPath(path) {
  if (path.startsWith('site')) return 'bedrijf';
  if (path.startsWith('style')) return 'stijl';
  if (path.startsWith('faq')) return 'vragen';
  if (path.startsWith('catalog.packages') || path === 'catalog.defaultSelection.packageId') return 'pakketten';
  if (path.startsWith('catalog')) return 'modules';
  const section = path.match(/^copy\.(?:nl|en)\.([^.]+)/)?.[1];
  const bySection = { meta: 'begin', hero: 'begin', services: 'diensten', packages: 'pakketten', calculator: 'modules', process: 'werkwijze', faq: 'vragen' };
  if (bySection[section]) return bySection[section];
  if (section === 'contact' || section === 'mail') return 'contact';
  return 'overig';
}

function markProblems(problems = checkContent(state.content)) {
  const bad = new Set(problems.map((p) => p.path));
  for (const input of app.querySelectorAll('[data-panel] [data-path]')) {
    if (bad.has(input.dataset.path)) input.setAttribute('aria-invalid', 'true');
    else if (!input.dataset.invalidInput) input.removeAttribute('aria-invalid');
  }
}

function refreshStatus() {
  const problems = checkContent(state.content);
  const changedFromLive = toJson(state.content) !== toJson(state.published);
  const status = app.querySelector('[data-status]');
  status.innerHTML =
    `<p class="ed-status__line"><span class="ed-dot${changedFromLive ? ' is-changed' : ''}" aria-hidden="true"></span>` +
    (changedFromLive ? 'Gewijzigd. Bewaard als concept in deze browser.' : 'Gelijk aan de live versie.') +
    `</p>` +
    (problems.length
      ? `<details class="ed-problems" data-problems${state.problemsOpen ? ' open' : ''}><summary>${problems.length === 1 ? '1 probleem' : `${problems.length} problemen`} om op te lossen</summary><ul>` +
        problems
          .slice(0, 40)
          .map((p) => `<li><button type="button" class="btn-link" data-action="goto" data-path="${esc(p.path)}">${esc(p.message)}</button></li>`)
          .join('') +
        `</ul></details>`
      : '');
  markProblems(problems);
}

const scheduleStatus = debounce(refreshStatus, 250);

function goTo(path) {
  const lang = path.match(/(?:^|\.)(nl|en)(?:\.|$)/)?.[1];
  if (lang && lang !== state.lang && !path.startsWith('catalog.defaultSelection')) {
    state.lang = lang;
    schedulePreview();
  }
  state.tab = tabForPath(path);
  const listMatch = path.match(/^(catalog\.(packages|modules|extras)|copy\.(?:nl|en)\.(services)\.items|copy\.(?:nl|en)\.process\.(steps)|(faq)\.(?:nl|en))\.(\d+)/);
  if (listMatch) {
    const name = listMatch[2] || listMatch[3] || listMatch[4] || listMatch[5];
    state.open.add(`${name}.${listMatch[6]}`);
  }
  renderToggles();
  renderPanel();
  const field = app.querySelector(`[data-panel] [data-path="${CSS.escape(path)}"]`);
  if (field) {
    field.scrollIntoView({ block: 'center' });
    field.focus({ preventScroll: true });
  }
}

/* ---------- Wijzigingen ---------- */

function changed() {
  saveDraft();
  schedulePreview();
  scheduleStatus();
}

function applyEditorTheme() {
  const { accent, mode } = state.content.style;
  const light = mode === 'light' || (mode === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.accent = ACCENTS.includes(accent) ? accent : 'midnight';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
}

function updateFromField(input) {
  const path = input.dataset.path;
  const kind = input.dataset.kind ?? 'text';
  let value;
  let error = '';

  switch (kind) {
    case 'money':
      value = textToCents(input.value);
      if (value === null) error = 'Vul een bedrag in, bijvoorbeeld 4,22.';
      break;
    case 'int':
      value = Number(input.value);
      if (input.value.trim() === '' || !Number.isInteger(value) || value < 0) error = 'Vul een heel getal in.';
      break;
    case 'decimal':
      value = Number(input.value.replace(',', '.'));
      if (input.value.trim() === '' || Number.isNaN(value) || (input.dataset.max && value > Number(input.dataset.max))) {
        error = `Vul een getal in${input.dataset.max ? ` tot en met ${input.dataset.max}` : ''}.`;
      }
      break;
    case 'lines':
      value = input.value.split('\n').map((line) => line.trim()).filter(Boolean);
      break;
    case 'bool':
      value = input.checked ? true : undefined;
      break;
    case 'radio':
      if (!input.checked) return;
      value = input.value;
      break;
    case 'card': {
      const pkgPath = path.replace(/\.features$/, '');
      const pkg = getAt(state.content, pkgPath);
      if (input.checked) pkg.features = { nl: ['Eerste kenmerk'], en: ['First feature'] };
      else delete pkg.features;
      changed();
      renderPanel();
      return;
    }
    case 'selection': {
      const ids = getAt(state.content, path);
      const id = input.dataset.id;
      setAt(state.content, path, input.checked ? [...new Set([...ids, id])] : ids.filter((x) => x !== id));
      changed();
      return;
    }
    default:
      value = input.value;
  }

  if (error) {
    input.setAttribute('aria-invalid', 'true');
    input.dataset.invalidInput = error;
    input.title = error;
    return;
  }
  delete input.dataset.invalidInput;
  input.removeAttribute('title');
  input.removeAttribute('aria-invalid');

  setAt(state.content, path, value);
  if (path.startsWith('style.')) applyEditorTheme();

  // Kop van een lijstitem meteen bijwerken.
  for (const title of app.querySelectorAll(`[data-title-path="${CSS.escape(path)}"]`)) title.textContent = value || 'Zonder titel';
  changed();
}

/* ---------- Logo ---------- */

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

async function readLogo(file) {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error('Kies een PNG-, JPG-, WebP- of SVG-bestand.');
  if (file.type === 'image/svg+xml') {
    const url = await readAsDataUrl(file);
    if (url.length * 0.75 > MAX_LOGO_BYTES) throw new Error('Dit SVG-bestand is te groot.');
    return url;
  }
  const image = new Image();
  image.src = URL.createObjectURL(file);
  await image.decode();
  const scale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(image.src);
  return canvas.toDataURL('image/png');
}

/* ---------- Exporteren, delen en importeren ---------- */

function download(name, contents) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function confirmProblems(action) {
  const count = checkContent(state.content).length;
  if (!count) return true;
  return confirm(
    `Er ${count === 1 ? 'is nog 1 probleem' : `zijn nog ${count} problemen`} in de inhoud. Zo kan de site niet worden gepubliceerd.\n\nToch ${action}, bijvoorbeeld om later verder te gaan?`,
  );
}

async function exportContent() {
  if (!confirmProblems('exporteren')) return;
  download('inhoud.json', toJson(state.content));
  setNotice('success', 'Het bestand <code>inhoud.json</code> staat in je downloads. Upload het in de repository om het te publiceren (zie "Hoe komt dit online?").');
}

async function shareContent() {
  if (!confirmProblems('versturen')) return;
  const json = toJson(state.content);
  const { name, email } = state.content.site;
  const message = `Nieuwe inhoud voor de website van ${name}. Zet dit bestand in de repository (vervang inhoud.json) om het te publiceren.`;
  const file = new File([json], 'inhoud.json', { type: 'application/json' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Nieuwe inhoud voor de website', text: message });
      setNotice('success', 'Verstuurd. De eigenaar kan het bestand nu publiceren.');
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }

  download('inhoud.json', json);
  const subject = encodeURIComponent('Nieuwe inhoud voor de website');
  const body = encodeURIComponent(`Hallo,\n\n${message}\n\nHet bestand inhoud.json zit in de bijlage.\n`);
  window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
  setNotice(
    'info',
    `<code>inhoud.json</code> staat in je downloads. Voeg het als bijlage toe aan de e-mail aan ${esc(email)} die nu opent.`,
  );
}

const SENSITIVE = [
  ['site.email', 'het e-mailadres'],
  ['site.phone', 'het telefoonnummer'],
  ['site.whatsapp', 'het WhatsApp-nummer'],
  ['site.form.ajaxEndpoint', 'het formulieradres'],
  ['site.form.fallbackAction', 'het formulieradres zonder JavaScript'],
  ['site.url', 'het websiteadres'],
];

async function importContent(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    setNotice('error', 'Dit bestand is geen geldig inhoudsbestand.');
    return;
  }
  if (data?.schemaVersion !== SCHEMA_VERSION || !data.site || !data.copy || !data.catalog) {
    setNotice('error', 'Dit is geen inhoudsbestand van deze website.');
    return;
  }
  state.content = data;
  state.open.clear();
  applyEditorTheme();
  renderPanel();
  changed();

  // Iemand anders kan inhoud sturen: wijzigt die contact- of formuliergegevens,
  // dan moet de eigenaar dat zien voordat hij publiceert.
  const differences = SENSITIVE.filter(([path]) => getAt(data, path) !== getAt(state.published, path)).map(([, label]) => label);
  const problems = checkContent(data).length;
  if (differences.length) {
    setNotice('warn', `Geïmporteerd. Let op: dit bestand wijzigt ${differences.join(', ')}. Controleer dat voordat je publiceert.`);
  } else {
    setNotice(problems ? 'warn' : 'success', problems ? 'Geïmporteerd, maar er zijn nog problemen om op te lossen.' : 'Geïmporteerd. Controleer het voorbeeld en exporteer daarna.');
  }
}

function resetToLive() {
  if (toJson(state.content) !== toJson(state.published) && !confirm('Je concept weggooien en de live versie laden?')) return;
  state.content = clone(state.published);
  state.open.clear();
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* niets te verwijderen */
  }
  applyEditorTheme();
  renderPanel();
  renderPreview();
  refreshStatus();
  setNotice('info', 'De live versie is geladen.');
}

/* ---------- Gebeurtenissen ---------- */

function handleAction(button) {
  const action = button.dataset.action;
  switch (action) {
    case 'tab':
      state.tab = button.dataset.tab;
      renderToggles();
      renderPanel();
      app.querySelector('[data-panel]').scrollTop = 0;
      showInPreview(TABS.find((tab) => tab.id === state.tab).target);
      break;
    case 'lang':
      if (state.lang === button.dataset.lang) break;
      state.lang = button.dataset.lang;
      renderToggles();
      renderPanel();
      renderPreview();
      break;
    case 'device':
      state.device = button.dataset.device;
      renderToggles();
      break;
    case 'toggle-preview':
      app.classList.toggle('ed--preview-open');
      break;
    case 'list':
      listOp(button.dataset.list, button.dataset.op, Number(button.dataset.index));
      break;
    case 'logo-remove':
      state.content.style.logo = '';
      renderPanel();
      changed();
      break;
    case 'export':
      exportContent();
      break;
    case 'share':
      shareContent();
      break;
    case 'import':
      app.querySelector('[data-import-input]').click();
      break;
    case 'reset':
      resetToLive();
      break;
    case 'goto':
      goTo(button.dataset.path);
      break;
    case 'dismiss':
      state.notice = null;
      renderNotice();
      break;
    default:
  }
}

function bindEvents() {
  app.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button && !button.disabled) handleAction(button);
  });

  app.addEventListener('input', (event) => {
    const input = event.target;
    if (input.matches('[data-path]') && !['bool', 'radio', 'card', 'selection', 'select'].includes(input.dataset.kind)) updateFromField(input);
  });

  app.addEventListener('change', async (event) => {
    const input = event.target;
    if (input.matches('[data-import-input]')) {
      if (input.files[0]) await importContent(input.files[0]);
      input.value = '';
      return;
    }
    if (input.matches('[data-logo-input]')) {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      try {
        state.content.style.logo = await readLogo(file);
        renderPanel();
        changed();
      } catch (error) {
        setNotice('error', esc(error.message || 'Dit logo kon niet worden gelezen.'));
      }
      return;
    }
    if (input.matches('[data-path]') && ['bool', 'radio', 'card', 'selection', 'select'].includes(input.dataset.kind)) updateFromField(input);
  });

  // Onthoud welke items open staan; "toggle" bubbelt niet, dus luisteren in de capture-fase.
  app.addEventListener(
    'toggle',
    (event) => {
      const details = event.target;
      if (details.matches?.('[data-open-key]')) {
        if (details.open) state.open.add(details.dataset.openKey);
        else state.open.delete(details.dataset.openKey);
      }
      if (details.matches?.('[data-problems]')) state.problemsOpen = details.open;
    },
    true,
  );

  // Pijltjestoetsen tussen de tabbladen.
  app.addEventListener('keydown', (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...app.querySelectorAll('[role="tab"]')];
    const index = tabs.indexOf(tab);
    const next =
      event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    handleAction(tabs[next]);
  });
}

/* ---------- Start ---------- */

async function start() {
  try {
    const response = await fetch('../inhoud.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.published = await response.json();
  } catch (error) {
    app.innerHTML = `<p class="ed__loading">De inhoud van de site kon niet worden geladen (${esc(error.message)}). Probeer het later opnieuw.</p>`;
    return;
  }

  const draft = loadDraft();
  if (draft && toJson(draft.content) !== toJson(state.published)) {
    state.content = draft.content;
    const when = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeStyle: 'short' }).format(draft.savedAt);
    state.notice = {
      kind: 'info',
      html: `Je werkt verder aan je concept van ${esc(when)}. <button type="button" class="btn-link" data-action="reset">Live versie laden</button>`,
    };
  } else {
    state.content = clone(state.published);
  }

  applyEditorTheme();
  renderShell();
  bindEvents();
  renderNotice();
  renderPanel();
  refreshStatus();
  renderPreview();
}

start();
