import { formatMoney } from '../../site/assets/js/money.js';
import { site } from './site.js';

/**
 * Veelgestelde vragen. Op de vorige site stonden deze als afbeelding; nu
 * zijn het echte teksten, dus vindbaar in Google en leesbaar met een
 * schermlezer.
 * @param {'nl'|'en'} lang
 */
export function faq(lang) {
  const cap = formatMoney(site.priceCap, lang, { trim: true });
  const lowest = formatMoney(422, lang);

  const items = {
    nl: [
      {
        q: 'Wat is een module en wat kost het?',
        a: `Een module is een extra functie op je website, zoals een online agenda of een nieuwsbrief. Losse modules kosten vanaf ${lowest} per maand. In elk pakket zitten 1 tot 4 modules inbegrepen.`,
      },
      {
        q: 'Zit ik vast aan een lang contract?',
        a: 'Nee. Elk pakket is per kwartaal (3 maanden) opzegbaar of aan te passen. Je zit nooit vast aan een jaarcontract.',
      },
      {
        q: 'Kan ik later upgraden of modules toevoegen?',
        a: `Ja. Begin met Start, Basis, Groei of Plus en breid uit wanneer je wilt. Voor je pakket en modules samen betaal je nooit meer dan ${cap} per maand.`,
      },
      {
        q: 'Hoe werken hulp en onderhoud?',
        a: 'Stuur een berichtje via WhatsApp of e-mail en wij lossen het op. Elke week houden we je systemen up-to-date, beveiligd en snel.',
      },
      {
        q: 'Hoe snel staat mijn website of module online?',
        a: "Zodra we je wensen, teksten en foto's hebben, staat je nieuwe website of module gemiddeld binnen 3 tot 5 werkdagen online.",
      },
      {
        q: 'Zijn mijn gegevens en die van mijn klanten veilig?',
        a: 'Ja. We werken met beveiligde SSL-verbindingen, dagelijkse automatische back-ups en moderne versleuteling. Alle formulieren en CRM-functies voldoen aan de AVG.',
      },
    ],
    en: [
      {
        q: 'What is a module and what does it cost?',
        a: `A module is an extra feature on your website, such as an online booking calendar or a newsletter. Individual modules start at ${lowest} a month. Every package includes 1 to 4 modules.`,
      },
      {
        q: 'Am I tied to a long contract?',
        a: 'No. Every package can be cancelled or changed per quarter (3 months). You are never locked into an annual contract.',
      },
      {
        q: 'Can I upgrade or add modules later?',
        a: `Yes. Start with Start, Basic, Growth or Plus and expand whenever you like. For your package and modules combined you never pay more than ${cap} a month.`,
      },
      {
        q: 'How do support and maintenance work?',
        a: 'Send a message via WhatsApp or email and we fix it. Every week we keep your systems up to date, secure and fast.',
      },
      {
        q: 'How soon will my website or module be online?',
        a: 'Once we have your wishes, texts and photos, your new website or module is online within 3 to 5 working days on average.',
      },
      {
        q: 'Is my data and my clients’ data safe?',
        a: 'Yes. We use secure SSL connections, daily automatic backups and modern encryption. All forms and CRM features comply with the GDPR.',
      },
    ],
  };

  return items[lang];
}
