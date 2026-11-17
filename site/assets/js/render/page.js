// Bouwt de complete HTML-pagina voor één taal uit de inhoud (inhoud.json).
// Alle inhoud staat al in de HTML (goed voor Google en snel zichtbaar);
// JavaScript voegt alleen de interactie toe.
//
// Draait zowel bij het bouwen (Node) als in de editor (browser), zodat het
// voorbeeld in de editor precies de echte pagina is.

import { calculateQuote } from '../quote.js';
import { formatMoney } from '../money.js';
import { drawingMarkup, breakdownMarkup } from '../drawing.js';
import { html, raw, fill, fillHtml, jsonForScript } from './html.js';
import { icon, starIcon, whatsappIcon, brandMark } from './icons.js';

const SECTIONS = ['diensten', 'pakketten', 'calculator', 'werkwijze', 'vragen', 'contact'];
const ACCENTS = ['midnight', 'emerald', 'ocean', 'amber'];

export const pagePath = (lang) => (lang === 'nl' ? '' : `${lang}/`);

/**
 * @param {object} content de inhoud uit inhoud.json
 * @param {'nl'|'en'} lang
 * @param {{ year?: number, preview?: boolean, root?: string }} [options]
 *   preview: voor het voorbeeld in de editor (geen intro-animatie, formulier
 *   verstuurt niets, instellingen van bezoekers tellen niet mee).
 *   root: pad naar de hoofdmap van de site vanaf de pagina.
 */
export function renderPage(content, lang, { year = new Date().getFullYear(), preview = false, root: rootPath } = {}) {
  const { site, style, catalog, copy } = content;
  const { defaultSelection } = catalog;
  const t = copy[lang];
  const other = lang === 'nl' ? 'en' : 'nl';
  const root = rootPath ?? (lang === 'nl' ? '' : '../');
  const accent = ACCENTS.includes(style.accent) ? style.accent : 'midnight';
  const mode = ['dark', 'light', 'system'].includes(style.mode) ? style.mode : 'dark';
  const [brandFirst, ...brandRest] = site.name.trim().split(/\s+/);
  const brandName = html`<span class="brand__name">${brandFirst}${brandRest.length ? html` <span class="brand__suffix">${brandRest.join(' ')}</span>` : ''}</span>`;
  const mark = () =>
    style.logo ? html`<img class="brand__mark brand__mark--image" src="${style.logo}" alt="">` : brandMark();
  const money = (cents, trim = false) => formatMoney(cents, lang, { trim });
  const cap = money(site.priceCap, true);
  const lowestPackage = catalog.packages.filter((p) => p.price > 0).reduce((a, b) => (a.price < b.price ? a : b));

  const waLink = (text) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
  // Vaste spaties, zodat een telefoonnummer nooit over twee regels breekt.
  const phoneText = site.phoneDisplay.replace(/ /g, '\u00a0');
  const pageUrl = (l) => `${site.url}/${pagePath(l)}`;

  const defaultQuote = calculateQuote(defaultSelection, catalog, site.priceCap);
  const faqValues = {
    cap,
    lowest: money(Math.min(...catalog.modules.map((m) => m.price))),
  };
  const faqItems = content.faq[lang].map(({ q, a }) => ({ q: fill(q, faqValues), a: fill(a, faqValues) }));

  // ---------- Kop ----------
  const navLinks = SECTIONS.map((id) => html`<li><a href="#${id}">${t.nav[id]}</a></li>`);

  const header = html`
<header class="masthead">
  <div class="container masthead__inner">
    <a class="brand" href="#top" aria-label="${t.header.home}">
      ${mark()}
      ${brandName}
    </a>
    <nav class="masthead__nav" aria-label="${t.header.primaryNav}">
      <ul class="masthead__links" role="list">${navLinks}</ul>
    </nav>
    <div class="masthead__tools">
      <button type="button" class="tool js-only" data-text-size aria-label="${t.header.textSize}, ${t.header.textSizeState[0]}">
        ${icon('textSize')}<span class="tool__label">${t.header.textSize}</span><span class="tool__badge" data-text-size-badge hidden></span>
      </button>
      <button type="button" class="tool js-only" data-open="settings" aria-haspopup="dialog" aria-label="${t.header.settings}">
        ${icon('settings')}
      </button>
      <a class="btn btn--accent btn--small masthead__cta" href="#contact">${t.header.cta}</a>
      <button type="button" class="tool tool--menu js-only" data-open="menu" aria-haspopup="dialog" aria-label="${t.header.menu}">
        ${icon('menu')}<span class="tool__label">${t.header.menu}</span>
      </button>
    </div>
  </div>
</header>`;

  // ---------- Hero ----------
  const heroDrawing = raw(
    drawingMarkup(defaultQuote, catalog, lang, t.drawing, {
      intro: !preview,
      ghosts: [
        { id: 'ghost-reviews', label: t.hero.ghosts.reviews, units: 1 },
        { id: 'ghost-whatsapp', label: t.hero.ghosts.whatsapp, units: 4 },
      ],
    }),
  );

  const hero = html`
<section class="hero" id="top" aria-labelledby="hero-title">
  <div class="container hero__grid">
    <div class="hero__copy">
      <h1 class="hero__title" id="hero-title">${t.hero.title}</h1>
      <p class="hero__lead">${t.hero.lead}</p>
      <p class="hero__price">${fill(t.hero.price, { price: money(lowestPackage.price, true) })}</p>
      <div class="hero__actions">
        <a class="btn btn--accent btn--large" href="#calculator">${t.hero.primary}</a>
        <a class="btn btn--ghost btn--large" href="#contact">${t.hero.secondary}</a>
      </div>
      <ul class="trust" role="list">
        <li class="trust__item">
          <span class="trust__stars">${Array.from({ length: 5 }, () => starIcon('icon icon--star'))}</span>
          <span>${fillHtml(t.hero.rating, { score: html`<strong>${new Intl.NumberFormat(lang === 'nl' ? 'nl-NL' : 'en-GB', { minimumFractionDigits: 1 }).format(site.rating.score)}</strong>` })} ${t.hero.ratingNote}</span>
        </li>
        <li class="trust__item">${icon('users')}<span>${fillHtml(t.hero.customers, { n: html`<strong>${site.rating.customers}</strong>` })}</span></li>
        <li class="trust__item">${icon('clock')}<span>${t.hero.support}</span></li>
      </ul>
    </div>
    <figure class="hero__figure">
      <div class="sheet sheet--hero" aria-hidden="true">${heroDrawing}</div>
      <figcaption class="hero__caption">${t.hero.caption}</figcaption>
    </figure>
  </div>
</section>`;

  // ---------- Diensten ----------
  const services = html`
<section class="section" id="diensten" aria-labelledby="diensten-title">
  <div class="container">
    <div class="section__head">
      <h2 class="section__title" id="diensten-title">${t.services.title}</h2>
      <p class="section__intro">${t.services.intro}</p>
    </div>
    <ul class="services" role="list">
      ${t.services.items.map(
        (item) => html`
      <li class="service">
        <span class="service__icon">${icon(item.icon)}</span>
        <h3 class="service__title">${item.title}</h3>
        <p class="service__text">${item.text}</p>
      </li>`,
      )}
    </ul>
  </div>
</section>`;

  // ---------- Pakketten ----------
  const plans = catalog.packages
    .filter((p) => p.features)
    .map(
      (p) => html`
      <li class="plan${p.popular ? ' plan--popular' : ''}">
        ${p.popular ? html`<p class="plan__flag">${t.packages.popular}</p>` : ''}
        <h3 class="plan__name" id="plan-${p.id}">${p.name[lang]}</h3>
        <p class="plan__tagline">${p.tagline[lang]}</p>
        <p class="plan__price"><span class="plan__amount">${money(p.price, true)}</span> <span class="plan__per">${t.packages.perMonth}</span></p>
        <ul class="plan__features" role="list">
          ${p.features[lang].map((f) => html`<li>${icon('check', 'icon icon--check')}<span>${f}</span></li>`)}
        </ul>
        <a class="btn ${p.popular ? 'btn--accent' : 'btn--outline'} plan__cta" href="#calculator" data-choose-package="${p.id}">${fill(t.packages.choose, { name: p.name[lang] })}</a>
      </li>`,
    );

  const packagesSection = html`
<section class="section" id="pakketten" aria-labelledby="pakketten-title">
  <div class="container">
    <div class="section__head">
      <h2 class="section__title" id="pakketten-title">${t.packages.title}</h2>
      <p class="section__intro">${t.packages.intro}</p>
    </div>
    <ul class="plans" role="list">${plans}</ul>
    <p class="plans__note">${fill(t.packages.capNote, { cap })}</p>
  </div>
</section>`;

  // ---------- Calculator ----------
  const c = t.calculator;
  const includedText = (n) => (n === 0 ? c.includedNone : n === 1 ? c.includedOne : fill(c.includedMany, { n }));
  const priceTag = (cents, included) =>
    included ? c.included : `+ ${money(cents)} ${c.perMonthShort}`;

  const packageChoices = catalog.packages.map(
    (p) => html`
          <label class="choice choice--package">
            <input type="radio" name="package" value="${p.id}"${p.id === defaultSelection.packageId ? raw(' checked') : ''}>
            <span class="choice__body">
              <span class="choice__title">${p.name[lang]}</span>
              <span class="choice__meta">${includedText(p.included)}</span>
              <span class="choice__price">${p.price ? html`${money(p.price, true)} <span class="choice__per">${c.perMonthShort}</span>` : money(0, true)}</span>
            </span>
          </label>`,
  );

  const includedIds = new Set(defaultQuote.modules.filter((m) => m.included).map((m) => m.id));
  const optionChoice = (item, name, checked, included) => html`
          <label class="choice choice--option">
            <input type="checkbox" name="${name}" value="${item.id}"${checked ? raw(' checked') : ''}>
            <span class="choice__body">
              <span class="choice__row">
                <span class="choice__title">${item.name[lang]}</span>
                <span class="choice__tag${included ? ' is-included' : ''}" data-tag-for="${item.id}">${priceTag(item.price, included)}</span>
              </span>
              <span class="choice__desc">${item.desc[lang]}</span>
            </span>
          </label>`;

  const moduleChoices = catalog.modules.map((m) =>
    optionChoice(m, 'module', defaultSelection.moduleIds.includes(m.id), includedIds.has(m.id)),
  );
  const extraChoices = catalog.extras.map((e) => optionChoice(e, 'extra', defaultSelection.extraIds.includes(e.id), false));

  const calcBar = html`
<div class="calc-bar" data-calc-bar hidden>
  <p class="calc-bar__total"><span>${c.barTotal}</span> <strong data-bar-total>${money(defaultQuote.total)}</strong> <span>${c.perMonthShort}</span></p>
  <a class="btn btn--mint btn--small" href="#calc-summary">${c.barView}</a>
</div>`;

  const calculatorSection = html`
<section class="section section--calc" id="calculator" aria-labelledby="calculator-title">
  <div class="container">
    <div class="section__head">
      <h2 class="section__title" id="calculator-title">${c.title}</h2>
      <p class="section__intro">${c.intro}</p>
    </div>
    <form class="calc" id="calc-form" action="#contact" data-calculator>
      <div class="calc__steps">
        <fieldset class="calc__step">
          <legend class="calc__legend">${c.step1}</legend>
          <div class="choices choices--packages">${packageChoices}</div>
        </fieldset>
        <fieldset class="calc__step">
          <legend class="calc__legend">${c.step2}</legend>
          <p class="calc__count js-only" data-module-count>${fill(c.selected, { n: defaultSelection.moduleIds.length })}</p>
          <div class="choices">${moduleChoices}</div>
        </fieldset>
        <fieldset class="calc__step">
          <legend class="calc__legend">${c.step3}</legend>
          <p class="calc__hint">${fill(c.step3Hint, { cap })}</p>
          <div class="choices">${extraChoices}</div>
        </fieldset>
      </div>
      <div class="calc__summary" id="calc-summary">
        <div class="sheet sheet--summary">
          <h3 class="sheet__title" id="summary-title">${c.blueprint}</h3>
          <div class="sheet__drawing" data-drawing aria-hidden="true">${raw(drawingMarkup(defaultQuote, catalog, lang, t.drawing))}</div>
          <ul class="legend" role="list" aria-hidden="true">
            <li><span class="legend__key legend__key--included"></span>${t.drawing.legendIncluded}</li>
            <li><span class="legend__key legend__key--paid"></span>${t.drawing.legendPaid}</li>
            <li><span class="legend__key legend__key--extra"></span>${t.drawing.legendExtra}</li>
          </ul>
          <dl class="breakdown" data-breakdown>${raw(breakdownMarkup(defaultQuote, catalog, lang, c))}</dl>
          <p class="calc__savings" data-savings${defaultQuote.savings > 0 ? '' : raw(' hidden')}>${fill(c.savings, { amount: money(defaultQuote.savings) })}</p>
          <p class="calc__cap" data-cap-reached hidden>${c.capReached}</p>
          <button type="submit" class="btn btn--mint btn--block btn--large">${c.cta}</button>
          <button type="reset" class="btn-link js-only">${icon('reset')}<span>${c.reset}</span></button>
          <noscript><p class="calc__noscript">${c.noscript}</p></noscript>
          <p class="visually-hidden" aria-live="polite" data-live></p>
        </div>
      </div>
    </form>
  </div>
  ${calcBar}
</section>`;

  // ---------- Werkwijze ----------
  const processSection = html`
<section class="section" id="werkwijze" aria-labelledby="werkwijze-title">
  <div class="container">
    <div class="section__head">
      <h2 class="section__title" id="werkwijze-title">${t.process.title}</h2>
      <p class="section__intro">${t.process.intro}</p>
    </div>
    <ol class="steps" role="list">
      ${t.process.steps.map(
        (step) => html`
      <li class="step">
        <h3 class="step__title">${step.title}</h3>
        <p class="step__text">${step.text}</p>
      </li>`,
      )}
    </ol>
  </div>
</section>`;

  // ---------- Contact ----------
  const f = t.contact;
  const field = ({ id, name, label, type = 'text', autocomplete, inputmode, placeholder, required = true, multiline = false }) => html`
          <div class="field">
            <label class="field__label" for="${id}">${label}${required ? '' : html` <span class="field__optional">(${f.optional})</span>`}</label>
            ${
              multiline
                ? html`<textarea class="field__input" id="${id}" name="${name}" rows="4" placeholder="${placeholder}"></textarea>`
                : html`<input class="field__input" id="${id}" name="${name}" type="${type}" autocomplete="${autocomplete}"${inputmode ? raw(` inputmode="${inputmode}"`) : ''} placeholder="${placeholder}"${required ? raw(' required') : ''} aria-describedby="${id}-error">
            <p class="field__error" id="${id}-error" data-error-for="${id}" hidden></p>`
            }
          </div>`;

  const contactLinks = (className) => html`
        <ul class="${className}" role="list">
          <li><a href="${waLink(t.whatsappText)}" target="_blank" rel="noopener">${whatsappIcon()}<span><span class="contact-link__label">${f.whatsapp}</span> ${phoneText}</span></a></li>
          <li><a href="mailto:${site.email}">${icon('mail')}<span><span class="contact-link__label">${f.mail}</span> ${site.email}</span></a></li>
          <li><a href="tel:${site.phone}">${icon('phone')}<span><span class="contact-link__label">${f.call}</span> ${phoneText}</span></a></li>
        </ul>`;

  const contactSection = html`
<section class="section section--contact" id="contact" aria-labelledby="contact-title">
  <div class="container contact">
    <div class="contact__intro">
      <h2 class="section__title" id="contact-title">${f.title}</h2>
      <p class="section__intro">${f.intro}</p>
      <div class="direct">
        <h3 class="direct__title">${f.direct}</h3>
        ${contactLinks('contact-links')}
      </div>
    </div>
    <div class="contact__panel">
      <form class="form" id="request-form" action="${site.form.fallbackAction}" method="POST" novalidate data-request-form>
        <div class="form__package" data-chosen hidden>
          <p class="form__package-label">${f.chosen}</p>
          <p class="form__package-text" data-chosen-text></p>
          <a class="btn-link" href="#calculator">${f.change}</a>
        </div>
        <input type="hidden" name="pakket" value="" data-package-field>
        <input type="hidden" name="_subject" value="${fill(f.internalSubject, { name: '' }).replace(' ()', '')}">
        <input type="hidden" name="_template" value="table">
        <input type="text" name="_honey" value="" style="display:none" tabindex="-1" autocomplete="off">
        ${field({ id: 'f-name', name: 'naam', label: f.name, autocomplete: 'name', placeholder: f.namePlaceholder })}
        ${field({ id: 'f-email', name: 'email', label: f.email, type: 'email', autocomplete: 'email', inputmode: 'email', placeholder: f.emailPlaceholder })}
        ${field({ id: 'f-phone', name: 'telefoon', label: f.phone, type: 'tel', autocomplete: 'tel', inputmode: 'tel', placeholder: f.phonePlaceholder })}
        ${field({ id: 'f-message', name: 'wensen', label: f.message, placeholder: f.messagePlaceholder, required: false, multiline: true })}
        <div class="form__actions">
          <button type="submit" class="btn btn--mint btn--large" data-submit>${icon('send')}<span data-submit-label>${f.submit}</span></button>
          <button type="button" class="btn btn--ghost js-only" data-open="mail-preview" aria-haspopup="dialog">${icon('eye')}<span>${f.preview}</span></button>
        </div>
        <p class="form__note">${icon('mail')}<span>${fill(f.note, { email: site.email })}</span></p>
        <div class="form__alert" data-form-alert role="alert" hidden>
          <p class="form__alert-title">${f.failTitle}</p>
          <p>${f.failText}</p>
          <a class="btn btn--outline btn--small" href="${waLink(t.whatsappText)}" target="_blank" rel="noopener" data-whatsapp-fallback>${whatsappIcon()}<span>${f.failWhatsapp}</span></a>
        </div>
      </form>
      <div class="form-success" data-form-success tabindex="-1" hidden>
        <span class="form-success__icon">${icon('check')}</span>
        <h3 class="form-success__title">${f.successTitle}</h3>
        <p data-success-text></p>
        <button type="button" class="btn btn--outline" data-form-again>${f.again}</button>
      </div>
    </div>
  </div>
</section>`;

  // ---------- Vragen ----------
  const faqSection = html`
<section class="section" id="vragen" aria-labelledby="vragen-title">
  <div class="container faq">
    <h2 class="section__title" id="vragen-title">${t.faq.title}</h2>
    <div class="faq__list">
      ${faqItems.map(
        (item) => html`
      <details class="faq__item">
        <summary class="faq__question"><span>${item.q}</span>${icon('chevron', 'icon faq__chevron')}</summary>
        <div class="faq__answer"><p>${item.a}</p></div>
      </details>`,
      )}
    </div>
    <p class="faq__more">${t.faq.more} <a href="${waLink(t.whatsappText)}" target="_blank" rel="noopener">${t.faq.moreLink}</a></p>
  </div>
</section>`;

  // ---------- Voet ----------
  const fab = html`<a class="fab" href="${waLink(t.whatsappText)}" target="_blank" rel="noopener" aria-label="${t.fab}">${whatsappIcon('icon fab__icon')}</a>`;

  const footer = html`
<footer class="footer">
  <div class="container footer__grid">
    <div class="footer__brand">
      <a class="brand" href="#top" aria-label="${t.header.home}">${mark()}${brandName}</a>
      <p class="footer__tagline">${site.tagline[lang]}</p>
    </div>
    <nav class="footer__nav" aria-labelledby="footer-nav-title">
      <h2 class="footer__title" id="footer-nav-title">${t.footer.nav}</h2>
      <ul role="list">${navLinks}</ul>
    </nav>
    <div class="footer__contact">
      <h2 class="footer__title">${t.footer.contact}</h2>
      ${contactLinks('contact-links contact-links--plain')}
    </div>
  </div>
  <div class="container footer__base">
    <p>${fill(t.footer.rights, { year, name: site.name })}</p>
    <a href="${root}${pagePath(other)}" hreflang="${other}" lang="${other}">${t.footer.switchTo}</a>
  </div>
  ${fab}
</footer>`;

  // ---------- Vensters ----------
  const s = t.settings;
  const radio = (name, value, label, extra = '') => html`
          <label class="segmented__option">
            <input type="radio" name="${name}" value="${value}">
            ${extra}<span>${label}</span>
          </label>`;

  const settingsDialog = html`
<dialog class="dialog" id="settings" aria-labelledby="settings-title">
  <form method="dialog" class="dialog__body settings" data-settings>
    <div class="dialog__head">
      <h2 class="dialog__title" id="settings-title">${s.title}</h2>
      <button type="submit" class="tool" value="close" aria-label="${t.header.close}">${icon('close')}</button>
    </div>
    <fieldset class="settings__group">
      <legend class="settings__legend">${s.mode}</legend>
      <div class="segmented">${['dark', 'light', 'system'].map((m) => radio('mode', m, s.modes[m]))}</div>
    </fieldset>
    <fieldset class="settings__group">
      <legend class="settings__legend">${s.accent}</legend>
      <div class="segmented segmented--swatches">${ACCENTS.map((a) => radio('accent', a, s.accents[a], html`<span class="swatch swatch--${a}" aria-hidden="true"></span>`))}</div>
    </fieldset>
    <fieldset class="settings__group">
      <legend class="settings__legend">${s.size}</legend>
      <div class="segmented">${s.sizes.map((label, i) => radio('scale', String(i), label))}</div>
    </fieldset>
    <div class="settings__group">
      <h3 class="settings__legend">${s.language}</h3>
      <div class="segmented segmented--links">
        <a class="segmented__option" href="${root}" hreflang="nl" lang="nl"${lang === 'nl' ? raw(' aria-current="page"') : ''}>Nederlands</a>
        <a class="segmented__option" href="${root}en/" hreflang="en" lang="en"${lang === 'en' ? raw(' aria-current="page"') : ''}>English</a>
      </div>
    </div>
    <button type="submit" class="btn btn--accent btn--block" value="done">${s.done}</button>
  </form>
</dialog>`;

  const menuDialog = html`
<dialog class="dialog dialog--menu" id="menu" aria-labelledby="menu-title">
  <div class="dialog__body">
    <div class="dialog__head">
      <h2 class="dialog__title" id="menu-title">${t.header.menu}</h2>
      <button type="button" class="tool" data-close aria-label="${t.header.close}">${icon('close')}</button>
    </div>
    <ul class="menu-list" role="list">${SECTIONS.map((id) => html`<li><a href="#${id}" data-close>${t.nav[id]}</a></li>`)}</ul>
    <a class="btn btn--accent btn--block" href="#contact" data-close>${t.header.cta}</a>
    <button type="button" class="btn btn--ghost btn--block" data-open="settings">${icon('settings')}<span>${t.header.settings}</span></button>
  </div>
</dialog>`;

  const mailDialog = html`
<dialog class="dialog dialog--wide" id="mail-preview" aria-labelledby="mail-title" aria-describedby="mail-desc">
  <div class="dialog__body">
    <div class="dialog__head">
      <h2 class="dialog__title" id="mail-title">${t.mail.title}</h2>
      <button type="button" class="tool" data-close aria-label="${t.mail.close}">${icon('close')}</button>
    </div>
    <p class="dialog__text" id="mail-desc">${t.mail.description}</p>
    <p class="mail__to"><span>${t.mail.to}:</span> <span data-mail-to></span></p>
    <pre class="mail__body" data-mail-body tabindex="0" aria-labelledby="mail-title"></pre>
    <button type="button" class="btn btn--outline" data-close>${t.mail.close}</button>
  </div>
</dialog>`;

  // ---------- Overige ----------


  // Gegevens voor de calculator en het formulier in de browser.
  const strip = ({ desc, features, tagline, ...rest }) => rest;
  const clientData = {
    lang,
    preview,
    style: { accent, mode },
    cap: site.priceCap,
    whatsapp: site.whatsapp,
    endpoint: site.form.ajaxEndpoint,
    defaultSelection,
    catalog: {
      packages: catalog.packages.map(strip),
      modules: catalog.modules.map(strip),
      extras: catalog.extras.map(strip),
    },
    text: {
      calculator: c,
      drawing: t.drawing,
      quoteText: t.quoteText,
      contact: {
        sending: f.sending,
        submit: f.submit,
        errors: f.errors,
        successText: f.successText,
        internalSubject: f.internalSubject,
        noPackage: f.noPackage,
        noMessage: f.noMessage,
        whatsappRequest: f.whatsappRequest,
        previewNote: f.previewNote,
      },
      mail: { body: t.mail.body, notFilled: t.mail.notFilled },
      textSize: { label: t.header.textSize, states: t.header.textSizeState },
    },
  };

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfessionalService',
        '@id': `${site.url}/#business`,
        name: site.name,
        url: pageUrl('nl'),
        email: site.email,
        telephone: site.phone,
        slogan: site.tagline[lang],
        description: t.meta.description,
        areaServed: { '@type': 'Country', name: 'Nederland' },
        knowsLanguage: ['nl', 'en'],
      },
      {
        '@type': 'FAQPage',
        inLanguage: lang,
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  // Zet thema en tekstgrootte vóór het tekenen, zodat de pagina niet knippert.
  // ?edit=true achter het adres opent de editor, net als bij de vcard.
  // In het voorbeeld van de editor tellen de keuzes van bezoekers niet mee.
  const bootScript = raw(
    preview
      ? `(function(){var d=document.documentElement;d.classList.add('js');` +
          `d.dataset.theme='${mode}'==='light'||('${mode}'==='system'&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';})();`
      : `(function(){var d=document.documentElement;d.classList.add('js');` +
          `if(new URLSearchParams(location.search).get('edit')==='true'){location.replace('${root}bewerk/');return;}` +
          `try{var s=localStorage,m=s.getItem('bbs-mode')||'${mode}',a=s.getItem('bbs-accent'),z=s.getItem('bbs-scale');` +
          `d.dataset.theme=m==='light'||(m==='system'&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';` +
          `if(a)d.dataset.accent=a;if(z)d.dataset.scale=z;}catch(e){}})();`,
  );

  const doc = html`<!doctype html>
<html lang="${lang}" data-theme="${mode === 'light' ? 'light' : 'dark'}" data-accent="${accent}" data-scale="0"${preview ? raw(' data-preview') : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${t.meta.title}</title>
<meta name="description" content="${t.meta.description}">
<link rel="canonical" href="${pageUrl(lang)}">
<link rel="alternate" hreflang="nl" href="${pageUrl('nl')}">
<link rel="alternate" hreflang="en" href="${pageUrl('en')}">
<link rel="alternate" hreflang="x-default" href="${pageUrl('nl')}">
<meta name="theme-color" content="#150e20">
<meta name="color-scheme" content="dark light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${site.name}">
<meta property="og:title" content="${t.meta.ogTitle}">
<meta property="og:description" content="${t.meta.description}">
<meta property="og:url" content="${pageUrl(lang)}">
<meta property="og:locale" content="${t.meta.locale}">
<meta property="og:locale:alternate" content="${copy[other].meta.locale}">
<meta property="og:image" content="${site.url}/assets/img/og-${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${root}assets/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}assets/css/site.css">
<script>${bootScript}</script>
<script type="module" src="${root}assets/js/app.js"></script>
<script type="application/ld+json">${jsonForScript(structuredData)}</script>
</head>
<body>
<a class="skip-link" href="#inhoud">${t.skip}</a>
${header}
<main id="inhoud" tabindex="-1">
${hero}
${services}
${packagesSection}
${calculatorSection}
${processSection}
${contactSection}
${faqSection}
</main>
${footer}
${settingsDialog}
${menuDialog}
${mailDialog}
<script type="application/json" id="bbs-data">${jsonForScript(clientData)}</script>
</body>
</html>
`;

  // Lege regels en spaties aan regeleinden uit de sjablonen opruimen.
  return String(doc).replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}
