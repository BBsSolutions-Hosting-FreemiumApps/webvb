/**
 * Pakketten, modules en losse extra's. Dit is de enige plek waar prijzen
 * staan: de pakketkaarten, de calculator en de tests lezen allemaal hieruit.
 *
 * Prijzen staan in centen per maand (422 = € 4,22) zodat er nooit
 * afrondingsfouten ontstaan bij het optellen.
 *
 * `short` is het korte label in de bouwtekening van de calculator. Lange
 * woorden bevatten een zacht afbreekstreepje (U+00AD) zodat ze in smalle
 * blokken netjes afbreken; het streepje is verder onzichtbaar.
 */

export const packages = [
  {
    id: 'none',
    price: 0,
    included: 0,
    name: { nl: 'Geen fundering', en: 'No foundation' },
    tagline: { nl: 'Alleen losse modules', en: 'Standalone modules only' },
  },
  {
    id: 'start',
    price: 800,
    included: 1,
    name: { nl: 'Start', en: 'Start' },
    tagline: { nl: 'Snel en voordelig online', en: 'Online fast and affordably' },
    features: {
      nl: [
        'Online visitekaartje: één strakke pagina met je gegevens en een contactknop',
        '1 module naar keuze inbegrepen',
        'Veilige, snelle hosting met SSL en dagelijkse back-ups',
      ],
      en: [
        'Online business card: one clean page with your details and a contact button',
        '1 module of your choice included',
        'Secure, fast hosting with SSL and daily backups',
      ],
    },
  },
  {
    id: 'basis',
    price: 1600,
    included: 2,
    name: { nl: 'Basis', en: 'Basic' },
    tagline: { nl: 'Voor de actieve ondernemer', en: 'For the active entrepreneur' },
    features: {
      nl: [
        "Website van één pagina met al je diensten en foto's",
        '2 modules naar keuze inbegrepen',
        'Slimme online agenda: klanten plannen zelf een afspraak',
      ],
      en: [
        'One-page website with all your services and photos',
        '2 modules of your choice included',
        'Smart online calendar: clients book their own appointments',
      ],
    },
  },
  {
    id: 'groei',
    price: 2400,
    included: 3,
    popular: true,
    name: { nl: 'Groei', en: 'Growth' },
    tagline: { nl: 'Automatiseer en schaal op', en: 'Automate and scale up' },
    features: {
      nl: [
        'Alles uit Basis',
        '3 modules naar keuze inbegrepen',
        "Meerdere pagina's, zoals over ons, diensten en contact",
      ],
      en: [
        'Everything in Basic',
        '3 modules of your choice included',
        'Multiple pages, such as about, services and contact',
      ],
    },
  },
  {
    id: 'plus',
    price: 3600,
    included: 4,
    name: { nl: 'Plus', en: 'Plus' },
    tagline: { nl: 'Maximale controle en bereik', en: 'Maximum control and reach' },
    features: {
      nl: [
        'Alles uit Groei',
        '4 modules naar keuze inbegrepen',
        'WhatsApp-berichten en klantenoverzicht (CRM)',
      ],
      en: [
        'Everything in Growth',
        '4 modules of your choice included',
        'WhatsApp messaging and client overview (CRM)',
      ],
    },
  },
];

export const modules = [
  {
    id: 'agenda',
    price: 422,
    name: { nl: 'Slimme agenda', en: 'Smart calendar' },
    short: { nl: 'Agenda', en: 'Calendar' },
    desc: {
      nl: 'Klanten kiezen zelf een datum en tijd op je site. De afspraak staat meteen in je agenda en ze krijgen een herinnering per sms.',
      en: 'Clients pick a date and time on your site. The appointment lands in your calendar straight away and they get an SMS reminder.',
    },
  },
  {
    id: 'newsletter',
    price: 422,
    name: { nl: 'Nieuwsbrieven en e-mail', en: 'Newsletters and email' },
    short: { nl: 'Nieuws\u00adbrief', en: 'News\u00adletter' },
    desc: {
      nl: 'Stuur al je klanten in één keer een nieuwsbrief of aanbieding, zonder iedereen apart te mailen.',
      en: 'Send all your clients a newsletter or offer in one go, without emailing everyone separately.',
    },
  },
  {
    id: 'forms',
    price: 422,
    name: { nl: 'Slimme formulieren', en: 'Smart forms' },
    short: { nl: 'Formu\u00adlieren', en: 'Forms' },
    desc: {
      nl: 'Zet een contactformulier, enquête of bestelformulier op je site en verzamel gegevens zonder gedoe.',
      en: 'Add a contact form, survey or order form to your site and collect details without the hassle.',
    },
  },
  {
    id: 'reviews',
    price: 422,
    name: { nl: '5-sterrenmagneet', en: '5-star magnet' },
    short: { nl: 'Reviews', en: 'Reviews' },
    desc: {
      nl: 'Na een aankoop of afspraak vraagt het systeem je klant automatisch om een Google-review.',
      en: 'After a purchase or appointment, the system automatically asks your client for a Google review.',
    },
  },
  {
    id: 'crm',
    price: 844,
    name: { nl: 'Klantenoverzicht (CRM)', en: 'Client overview (CRM)' },
    short: { nl: 'CRM', en: 'CRM' },
    desc: {
      nl: 'Een digitaal prikbord met al je (potentiële) klanten. Sleep ze naar de volgende fase en zie direct wie waar staat.',
      en: 'A digital board with all your (potential) clients. Drag them to the next stage and see at a glance where everyone stands.',
    },
  },
  {
    id: 'social',
    price: 844,
    name: { nl: 'Social media planner', en: 'Social media planner' },
    short: { nl: 'Socials', en: 'Socials' },
    desc: {
      nl: 'Zet in één middag je posts voor de hele maand klaar. Ze verschijnen automatisch op Facebook, Instagram, LinkedIn en TikTok.',
      en: 'Prepare a whole month of posts in one afternoon. They go out automatically on Facebook, Instagram, LinkedIn and TikTok.',
    },
  },
  {
    id: 'widgets-basis',
    price: 844,
    name: { nl: 'Website-widgets (basis)', en: 'Website widgets (basic)' },
    short: { nl: 'Widgets', en: 'Widgets' },
    desc: {
      nl: 'Kies 4 widgets: Google-reviews, Instagram-feed, fotogalerij of slideshow, afteltimer, FAQ en social-iconen.',
      en: 'Choose 4 widgets: Google reviews, Instagram feed, photo gallery or slideshow, countdown timer, FAQ and social icons.',
    },
  },
  {
    id: 'sales-pages',
    price: 844,
    name: { nl: "Verkooppagina's", en: 'Sales pages' },
    short: { nl: 'Funnels', en: 'Funnels' },
    desc: {
      nl: "Pagina's met één doel: bezoekers stap voor stap naar een aankoop of aanvraag leiden.",
      en: 'Pages with a single goal: guiding visitors step by step to a purchase or enquiry.',
    },
  },
  {
    id: 'inbox',
    price: 1266,
    name: { nl: 'Alle berichten op één plek', en: 'All messages in one place' },
    short: { nl: 'Inbox', en: 'Inbox' },
    desc: {
      nl: 'Berichten uit Instagram, Facebook, e-mail, Google-reviews en sms komen binnen in één centrale inbox.',
      en: 'Messages from Instagram, Facebook, email, Google reviews and SMS arrive in one central inbox.',
    },
  },
  {
    id: 'learning',
    price: 1266,
    name: { nl: 'Online leeromgeving', en: 'Online learning platform' },
    short: { nl: 'Cur\u00adsussen', en: 'Courses' },
    desc: {
      nl: 'Verkoop je eigen videocursussen of bouw een besloten community waar je klanten op inloggen.',
      en: 'Sell your own video courses or build a private community your clients log in to.',
    },
  },
  {
    id: 'widgets-plus',
    price: 1266,
    name: { nl: 'Website-widgets (plus)', en: 'Website widgets (plus)' },
    short: { nl: 'Widgets plus', en: 'Widgets plus' },
    desc: {
      nl: 'Kies 8 widgets, waaronder een AI-chatbot, testimonial-slider, gecombineerde reviews (Google, Trustpilot, Airbnb) en pop-ups.',
      en: 'Choose 8 widgets, including an AI chatbot, testimonial slider, combined reviews (Google, Trustpilot, Airbnb) and pop-ups.',
    },
  },
  {
    id: 'builder',
    price: 1266,
    name: { nl: 'Websitemaker', en: 'Website builder' },
    short: { nl: 'Site\u00adbouwer', en: 'Site builder' },
    desc: {
      nl: "Pas zelf pagina's aan of voeg ze toe met slepen en klikken, zonder technische kennis.",
      en: 'Edit or add pages yourself with drag and drop, no technical knowledge needed.',
    },
  },
  {
    id: 'whatsapp',
    price: 1688,
    name: { nl: 'WhatsApp-automatisering', en: 'WhatsApp automation' },
    short: { nl: 'WhatsApp', en: 'WhatsApp' },
    desc: {
      nl: 'Stuur automatisch bevestigingen, antwoorden en acties via WhatsApp naar je klanten.',
      en: 'Automatically send confirmations, replies and promotions to your clients via WhatsApp.',
    },
  },
  {
    id: 'widgets-pro',
    price: 1688,
    name: { nl: 'Website-widgets (pro)', en: 'Website widgets (pro)' },
    short: { nl: 'Widgets pro', en: 'Widgets pro' },
    desc: {
      nl: 'Kies 16 widgets: AI-chatbot, rad van fortuin, WhatsApp-knop, videogalerij, audiospeler, rekentools en alle reviewkanalen.',
      en: 'Choose 16 widgets: AI chatbot, prize wheel, WhatsApp button, video gallery, audio player, calculators and all review channels.',
    },
  },
];

/** Losse extra's vallen buiten het prijsplafond en buiten de inbegrepen modules. */
export const extras = [
  {
    id: 'wp-plugins',
    price: 140,
    name: { nl: 'Premium WordPress-plugins', en: 'Premium WordPress plugins' },
    short: { nl: 'WP-plugins', en: 'WP plugins' },
    desc: {
      nl: 'Proefversies van premium WordPress-plugins via Worldpressit. Gefactureerd als € 4,22 per kwartaal per plugin.',
      en: 'Trial versions of premium WordPress plugins via Worldpressit. Billed at € 4.22 per quarter per plugin.',
    },
  },
  {
    id: 'ai-agent',
    price: 2533,
    name: { nl: 'AI-telefoon- en chatassistent', en: 'AI phone and chat assistant' },
    short: { nl: 'AI-assis\u00adtent', en: 'AI assis\u00adtant' },
    desc: {
      nl: 'Neemt 24/7 de telefoon op, stuurt bij een gemiste oproep een sms, beantwoordt vragen in de chat en plant afspraken in.',
      en: 'Answers the phone 24/7, follows up missed calls by SMS, answers chat questions and books appointments.',
    },
  },
];

/** Startkeuze van de calculator (zelfde als op de vorige site). */
export const defaultSelection = {
  packageId: 'basis',
  moduleIds: ['agenda', 'crm'],
  extraIds: [],
};

export const catalog = { packages, modules, extras };
