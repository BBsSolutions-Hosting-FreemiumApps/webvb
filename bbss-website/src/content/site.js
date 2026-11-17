/**
 * Bedrijfsgegevens en vaste instellingen.
 *
 * Alles wat op meerdere plekken op de site staat (contactgegevens, het
 * prijsplafond, de beoordeling) staat hier één keer. Pas het hier aan en
 * draai daarna `npm run build`.
 */
export const site = {
  name: 'BenBuilds Solutions',
  /** Volledige adres van de live site, zonder slash aan het eind. */
  url: 'https://bbss.to',

  tagline: {
    nl: 'De digitale fundering voor jouw succes.',
    en: 'The digital foundation for your success.',
  },

  email: 'b-t-w.top@proton.me',

  /** WhatsApp-nummer in internationaal formaat zonder plus, voor wa.me-links. */
  whatsapp: '31634001904',

  /**
   * Nummer voor de belknop. Op de vorige site wees "Bellen" naar het
   * voorbeeldnummer 06 12345678; hier staat nu het WhatsApp-nummer.
   */
  phone: '+31634001904',
  phoneDisplay: '06 34 00 19 04',

  /**
   * FormSubmit-adressen. Het AJAX-adres wordt gebruikt als JavaScript aan
   * staat, het gewone adres is de terugval zonder JavaScript.
   */
  form: {
    ajaxEndpoint: 'https://formsubmit.co/ajax/24a36fb3542b7dc20b50d0f1b1fe6096',
    fallbackAction: 'https://formsubmit.co/24a36fb3542b7dc20b50d0f1b1fe6096',
  },

  /**
   * Maximale maandprijs voor pakket + standaardmodules, in centen.
   * Losse extra's tellen niet mee voor dit plafond.
   */
  priceCap: 6600,

  rating: {
    score: 5,
    customers: 10,
  },
};
