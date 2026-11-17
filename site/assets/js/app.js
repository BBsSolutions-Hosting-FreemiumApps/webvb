// Interactie voor de site: instellingen, menu's, de pakketcalculator en het
// aanvraagformulier. Alle inhoud staat al in de HTML; dit script maakt hem
// alleen levendig. Zonder JavaScript werkt de site gewoon, op de live
// prijsberekening na.

import { calculateQuote, describeQuote } from './quote.js';
import { formatMoney } from './money.js';
import { drawingMarkup, breakdownMarkup } from './drawing.js';

const data = JSON.parse(document.getElementById('bbs-data').textContent);
const { lang, catalog, cap, text } = data;
const root = document.documentElement;

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match));
const money = (cents) => formatMoney(cents, lang);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// In het voorbeeld van de editor tellen opgeslagen keuzes van bezoekers niet
// mee: dan zie je precies de standaardinstellingen uit de inhoud.
const store = data.preview
  ? { get: () => null, set() {} }
  : {
      get(key) {
        try {
          return localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      set(key, value) {
        try {
          localStorage.setItem(key, value);
        } catch {
          /* privémodus of geblokkeerde opslag: instelling geldt dan alleen nu */
        }
      },
    };

/* ---------- Weergave-instellingen ---------- */

const MODES = ['dark', 'light', 'system'];
const ACCENTS = ['midnight', 'emerald', 'ocean', 'amber'];
const prefersLight = matchMedia('(prefers-color-scheme: light)');

const settings = {
  mode: MODES.includes(store.get('bbs-mode')) ? store.get('bbs-mode') : data.style.mode,
  accent: ACCENTS.includes(store.get('bbs-accent')) ? store.get('bbs-accent') : data.style.accent,
  scale: [0, 1, 2].includes(Number(store.get('bbs-scale'))) ? Number(store.get('bbs-scale')) : 0,
};

const themeColor = document.querySelector('meta[name="theme-color"]');
const sizeButton = document.querySelector('[data-text-size]');
const sizeBadge = document.querySelector('[data-text-size-badge]');
const settingsForm = document.querySelector('[data-settings]');

function applySettings() {
  const light = settings.mode === 'light' || (settings.mode === 'system' && prefersLight.matches);
  root.dataset.theme = light ? 'light' : 'dark';
  root.dataset.accent = settings.accent;
  root.dataset.scale = String(settings.scale);
  themeColor?.setAttribute('content', light ? '#f7f4fb' : '#150e20');

  if (sizeButton) {
    sizeButton.setAttribute('aria-label', `${text.textSize.label}, ${text.textSize.states[settings.scale]}`);
    sizeButton.toggleAttribute('data-active', settings.scale > 0);
    sizeBadge.hidden = settings.scale === 0;
    sizeBadge.textContent = settings.scale === 1 ? '+15%' : '+30%';
  }

  if (settingsForm) {
    for (const [name, value] of Object.entries(settings)) {
      const input = settingsForm.querySelector(`input[name="${name}"][value="${value}"]`);
      if (input) input.checked = true;
    }
  }
}

function setSetting(name, value) {
  settings[name] = value;
  store.set(`bbs-${name}`, String(value));
  applySettings();
}

prefersLight.addEventListener('change', () => {
  if (settings.mode === 'system') applySettings();
});

sizeButton?.addEventListener('click', () => setSetting('scale', (settings.scale + 1) % 3));

settingsForm?.addEventListener('change', (event) => {
  const input = event.target;
  if (input.name === 'mode' && MODES.includes(input.value)) setSetting('mode', input.value);
  if (input.name === 'accent' && ACCENTS.includes(input.value)) setSetting('accent', input.value);
  if (input.name === 'scale') setSetting('scale', Number(input.value));
});

applySettings();

/* ---------- Vensters (instellingen, menu, e-mailvoorbeeld) ---------- */

const dialogOpeners = { 'mail-preview': () => fillMailPreview() };

document.addEventListener('click', (event) => {
  const opener = event.target.closest('[data-open]');
  if (opener) {
    const dialog = document.getElementById(opener.dataset.open);
    if (!dialog || typeof dialog.showModal !== 'function') return;
    event.preventDefault();
    opener.closest('dialog')?.close();
    dialogOpeners[dialog.id]?.();
    dialog.showModal();
    return;
  }

  const closer = event.target.closest('[data-close]');
  if (closer) closer.closest('dialog')?.close();
});

for (const dialog of document.querySelectorAll('dialog')) {
  // Klik op de achtergrond sluit het venster.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

/* ---------- Pakketcalculator ---------- */

const calcForm = document.querySelector('[data-calculator]');
let currentQuote = calculateQuote(data.defaultSelection, catalog, cap);

if (calcForm) {
  const c = text.calculator;
  const drawingEl = calcForm.querySelector('[data-drawing]');
  const breakdownEl = calcForm.querySelector('[data-breakdown]');
  const savingsEl = calcForm.querySelector('[data-savings]');
  const capEl = calcForm.querySelector('[data-cap-reached]');
  const countEl = calcForm.querySelector('[data-module-count]');
  const liveEl = calcForm.querySelector('[data-live]');
  const barEl = document.querySelector('[data-calc-bar]');
  const barTotalEl = document.querySelector('[data-bar-total]');
  const tags = [...calcForm.querySelectorAll('[data-tag-for]')];
  const priceOf = new Map([...catalog.modules, ...catalog.extras].map((item) => [item.id, item.price]));

  let shownIds = new Set([...currentQuote.modules, ...currentQuote.extras].map((item) => item.id));
  let liveTimer;

  const readSelection = () => {
    const form = new FormData(calcForm);
    return {
      packageId: form.get('package') ?? 'none',
      moduleIds: form.getAll('module'),
      extraIds: form.getAll('extra'),
    };
  };

  const update = () => {
    const quote = calculateQuote(readSelection(), catalog, cap);
    currentQuote = quote;

    const included = new Set(quote.modules.filter((m) => m.included).map((m) => m.id));
    for (const tag of tags) {
      const id = tag.dataset.tagFor;
      const isIncluded = included.has(id);
      tag.textContent = isIncluded ? c.included : `+ ${money(priceOf.get(id))} ${c.perMonthShort}`;
      tag.classList.toggle('is-included', isIncluded);
    }

    const ids = [...quote.modules, ...quote.extras].map((item) => item.id);
    const freshIds = new Set(ids.filter((id) => !shownIds.has(id)));
    shownIds = new Set(ids);
    drawingEl.innerHTML = drawingMarkup(quote, catalog, lang, text.drawing, { freshIds });
    breakdownEl.innerHTML = breakdownMarkup(quote, catalog, lang, c);

    savingsEl.hidden = quote.savings === 0;
    savingsEl.textContent = fill(c.savings, { amount: money(quote.savings) });
    capEl.hidden = quote.capDiscount === 0;

    const freeSlots = Math.max(0, quote.includedSlots - quote.modules.length);
    let count = fill(c.selected, { n: quote.modules.length });
    if (freeSlots === 1) count += `. ${c.slotsLeftOne}`;
    if (freeSlots > 1) count += `. ${fill(c.slotsLeftMany, { n: freeSlots })}`;
    countEl.textContent = count;

    if (barTotalEl) barTotalEl.textContent = money(quote.total);

    // Kort wachten, zodat snel klikken niet tot een stroom meldingen leidt.
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      liveEl.textContent = fill(c.live, { amount: money(quote.total) });
    }, 600);
  };

  calcForm.addEventListener('change', update);
  calcForm.addEventListener('reset', () => setTimeout(update, 0));
  calcForm.addEventListener('submit', (event) => {
    event.preventDefault();
    useQuoteInRequest(currentQuote);
  });

  // "Kies Start" enz. bij de pakketten zet meteen de juiste fundering aan.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-choose-package]');
    if (!link) return;
    const input = calcForm.querySelector(`input[name="package"][value="${link.dataset.choosePackage}"]`);
    if (input) {
      input.checked = true;
      update();
    }
  });

  update();

  // Op kleine schermen: totaalbalk onderin zolang je in de calculator bent.
  const calcSection = document.getElementById('calculator');
  const summary = document.getElementById('calc-summary');
  if (barEl && calcSection && summary && 'IntersectionObserver' in window) {
    const visible = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
        const show = visible.get(calcSection) && !visible.get(summary);
        barEl.hidden = !show;
        document.body.classList.toggle('has-calc-bar', Boolean(show));
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    observer.observe(calcSection);
    observer.observe(summary);
  }
}

/* ---------- Aanvraagformulier ---------- */

const requestForm = document.querySelector('[data-request-form]');
const f = text.contact;

const fields = requestForm
  ? {
      name: requestForm.querySelector('#f-name'),
      email: requestForm.querySelector('#f-email'),
      phone: requestForm.querySelector('#f-phone'),
      message: requestForm.querySelector('#f-message'),
    }
  : {};

function useQuoteInRequest(quote) {
  if (!requestForm) return;
  const summary = describeQuote(quote, catalog, lang, text.quoteText);
  requestForm.querySelector('[data-package-field]').value = summary;
  requestForm.querySelector('[data-chosen-text]').textContent = summary;
  requestForm.querySelector('[data-chosen]').hidden = false;

  // Als de aanvraag al verstuurd was, toon het formulier weer.
  showForm();
  document.getElementById('contact').scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  fields.name.focus({ preventScroll: true });
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function errorFor(input) {
  const value = input.value.trim();
  if (input === fields.name) return value ? '' : f.errors.nameMissing;
  if (input === fields.email) {
    if (!value) return f.errors.emailMissing;
    return EMAIL_PATTERN.test(value) ? '' : f.errors.emailInvalid;
  }
  if (input === fields.phone) {
    if (!value) return f.errors.phoneMissing;
    const digits = value.replace(/\D/g, '');
    return /^[\d\s+\-().]+$/.test(value) && digits.length >= 10 && digits.length <= 15 ? '' : f.errors.phoneInvalid;
  }
  return '';
}

function showError(input, message) {
  const el = requestForm.querySelector(`[data-error-for="${input.id}"]`);
  el.textContent = message;
  el.hidden = !message;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function formValues() {
  return {
    name: fields.name.value.trim(),
    email: fields.email.value.trim(),
    phone: fields.phone.value.trim(),
    message: fields.message.value.trim(),
    package: requestForm.querySelector('[data-package-field]').value,
  };
}

function mailText(values, emptyText) {
  return fill(text.mail.body, {
    name: values.name || emptyText,
    email: values.email || emptyText,
    phone: values.phone || emptyText,
    package: values.package || f.noPackage,
    message: values.message || f.noMessage,
  });
}

function fillMailPreview() {
  if (!requestForm) return;
  const values = formValues();
  document.querySelector('[data-mail-to]').textContent = values.email || text.mail.notFilled;
  document.querySelector('[data-mail-body]').textContent = mailText(values, text.mail.notFilled);
}

function whatsappLink(values) {
  const message = fill(f.whatsappRequest, {
    name: values.name,
    email: values.email,
    phone: values.phone,
    package: values.package || f.noPackage,
    message: values.message || f.noMessage,
  });
  return `https://wa.me/${data.whatsapp}?text=${encodeURIComponent(message)}`;
}

const successEl = document.querySelector('[data-form-success]');
const alertEl = requestForm?.querySelector('[data-form-alert]');
const submitButton = requestForm?.querySelector('[data-submit]');
const submitLabel = requestForm?.querySelector('[data-submit-label]');

function setSending(sending) {
  submitButton.disabled = sending;
  submitLabel.textContent = sending ? f.sending : f.submit;
  requestForm.setAttribute('aria-busy', String(sending));
}

function showForm() {
  if (!successEl.hidden) {
    successEl.hidden = true;
    requestForm.hidden = false;
  }
}

if (requestForm) {
  for (const input of [fields.name, fields.email, fields.phone]) {
    // Pas controleren na het verlaten van een veld, daarna bij elke wijziging.
    input.addEventListener('blur', () => {
      if (input.value.trim() || input.hasAttribute('aria-invalid')) showError(input, errorFor(input));
    });
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid')) showError(input, errorFor(input));
    });
  }

  requestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertEl.hidden = true;

    const problems = [fields.name, fields.email, fields.phone].map((input) => [input, errorFor(input)]);
    for (const [input, message] of problems) showError(input, message);
    const firstProblem = problems.find(([, message]) => message);
    if (firstProblem) {
      firstProblem[0].focus();
      return;
    }

    // Honeypot: alleen spambots vullen dit verborgen veld in.
    if (requestForm.elements._honey.value) return;

    const values = formValues();
    const payload = {
      naam: values.name,
      email: values.email,
      telefoon: values.phone,
      pakket: values.package || f.noPackage,
      wensen: values.message || f.noMessage,
      _subject: fill(f.internalSubject, { name: values.name }),
      _replyto: values.email,
      _template: 'table',
      _autoresponse: mailText(values, ''),
    };

    // In de editor wordt er niets verstuurd.
    if (data.preview) {
      requestForm.hidden = true;
      successEl.querySelector('[data-success-text]').textContent = f.previewNote;
      successEl.hidden = false;
      successEl.focus();
      return;
    }

    setSending(true);
    try {
      const response = await fetch(data.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || String(result.success) !== 'true') {
        throw new Error(result.message || `HTTP ${response.status}`);
      }
      requestForm.hidden = true;
      successEl.querySelector('[data-success-text]').textContent = fill(f.successText, {
        name: values.name,
        email: values.email,
      });
      successEl.hidden = false;
      successEl.focus();
    } catch (error) {
      console.warn('Aanvraag niet verstuurd:', error);
      alertEl.querySelector('[data-whatsapp-fallback]').href = whatsappLink(values);
      alertEl.hidden = false;
    } finally {
      setSending(false);
    }
  });

  successEl.querySelector('[data-form-again]').addEventListener('click', () => {
    requestForm.reset();
    for (const input of [fields.name, fields.email, fields.phone]) showError(input, '');
    successEl.hidden = true;
    requestForm.hidden = false;
    fields.name.focus();
  });
}
