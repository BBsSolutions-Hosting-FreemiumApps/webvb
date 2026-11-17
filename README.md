# Website BenBuilds Solutions

Nieuwe versie van [bbss.to](https://bbss.to): dezelfde inhoud, pakketten en
prijsregels, maar als snelle statische site die overal te hosten is. Met een
Nederlandse en Engelse pagina, de pakketcalculator en het aanvraagformulier.

De map `site/` is de complete website. Die kun je zo uploaden naar elke
hosting; er is geen server, database of WordPress nodig.

## Wat is er beter dan op de huidige site

**Direct zichtbaar en vindbaar.** Alle tekst staat in de HTML. De huidige site
is een JavaScript-app binnen WordPress: tot het script geladen is, zien
bezoekers en Google een lege pagina. Ook klopten de titel (`bbss.to |`) en de
taal (`en-US`) niet. Nu: juiste titel en beschrijving, `lang="nl"`, een
deel-afbeelding voor WhatsApp en LinkedIn, gestructureerde gegevens voor
Google, een sitemap en een echte Engelse pagina op `/en/`.

**Sneller.** 25 kB JavaScript in plaats van een bundel van 636 kB, en geen
trackingscript. Het lettertype staat op je eigen server, dus er gaat geen
bezoekersdata naar Google Fonts.

**Toegankelijker.** Inzoomen werkt weer (de oude site blokkeerde dat). De
veelgestelde vragen zijn echte tekst in plaats van een afbeelding. Alles is met
het toetsenbord te bedienen. Een automatische toegankelijkheidstest (axe)
geeft 0 meldingen, in alle 8 combinaties van licht/donker en de vier kleuren.

**Een formulier dat klopt.**
- Elke aanvraag wordt één keer verstuurd; de oude code stuurde hem drie keer
  naar FormSubmit.
- De bezoeker ziet alleen "verstuurd" als het echt gelukt is. Mislukt het, dan
  blijven de gegevens staan en kan de aanvraag met één tik via WhatsApp.
- Een verborgen spamval houdt bots tegen, en het formulier stuurt geen kopie
  (`_cc`) meer naar een adres dat de bezoeker zelf invult.
- Het pakket uit de calculator gaat mee in de aanvraag.

**Een duidelijkere calculator.** Dezelfde rekenregels, nu met een prijsopbouw
per regel, een "bouwtekening" van je pakket en bedragen in Nederlandse notatie
(€ 4,22 in plaats van €4.22). Op de telefoon blijft het totaal onderin in beeld.

**Eén plek voor alle prijzen.** Pakketkaarten, calculator, FAQ en tests lezen
dezelfde gegevens, dus ze kunnen elkaar niet meer tegenspreken.

## Graag even controleren

Hier heb ik een keuze gemaakt die jij moet bevestigen:

1. **Prijsplafond.** Op de oude site stond in de Nederlandse tekst "maximaal
   € 59", maar de berekening, de FAQ en de Engelse tekst gebruikten € 66. Nu
   staat overal **€ 66** (`priceCap` in `src/content/site.js`, in centen).
2. **Belknop.** Die wees naar het voorbeeldnummer 06 12345678. Nu belt hij
   het WhatsApp-nummer 06 34 00 19 04 (`phone` in `src/content/site.js`).
3. **"T.w.v." op de pakketkaarten.** De kaarten zeiden bijvoorbeeld "Incl. 2
   modules (t.w.v. € 8,44)", terwijl de calculator altijd de duurste modules
   gratis maakt (dat kan meer waard zijn). Nu staat er "2 modules naar keuze
   inbegrepen".
4. **Btw.** Nergens staat of de prijzen inclusief of exclusief btw zijn.
   Verkoop je ook aan particulieren, dan moeten prijzen inclusief btw zijn.
5. **Logo.** Het oude logo was een afbeelding die ik niet kon downloaden. De
   naam staat nu als tekst met een nieuw beeldmerk (een fundering met blokken).
   Je eigen logo kan in `src/render/icons.js` (`brandMark`).
6. **Teksten.** Ik heb de teksten herschreven in gewone taal. De feiten komen
   van de huidige site: prijzen, opzegbaar per kwartaal, contact binnen 24 uur,
   online in 3 tot 5 werkdagen, SSL, back-ups en AVG.

## Inhoud aanpassen

Alle inhoud staat in `src/content/`:

| Bestand | Wat staat erin |
| --- | --- |
| `site.js` | Contactgegevens, FormSubmit-adres, prijsplafond, beoordeling |
| `catalog.js` | Pakketten, modules en losse extra's met prijzen (in centen) |
| `faq.js` | Veelgestelde vragen |
| `copy.js` | Alle overige teksten, Nederlands en Engels |

Na een wijziging bouw je de site opnieuw (Node 20 of nieuwer, verder niets
nodig):

```bash
npm run build
```

Controleren:

```bash
npm test
```

De tests rekenen de prijsregels na (inbegrepen modules, plafond, extra's),
controleren de bouwtekening en kijken of de gebouwde pagina's kloppen: geen
kapotte links, elk veld een label, geldige gegevens en `site/` bijgewerkt.

## Bekijken op je computer

```bash
npm run serve
```

Open daarna http://localhost:4173 (of http://localhost:4173/en/).

## Online zetten

Dit gaat automatisch. Bij elke wijziging op de hoofdbranch test en bouwt
GitHub Actions de site (`.github/workflows/publish.yml`) en zet de map `site/`
op GitHub Pages.

Eenmalig instellen: **Settings → Pages → Source: GitHub Actions**.

Komt de site op een eigen domein zoals bbss.to? Vul dat in onder Settings →
Pages → Custom domain. Komt hij op een ander adres dan https://bbss.to, pas dan
`url` aan in `src/content/site.js` en draai `npm run build`.

Verstuur na de eerste publicatie één keer een test-aanvraag. Het formulier
gebruikt hetzelfde FormSubmit-adres als de huidige site.

## Hoe het in elkaar zit

```
webvb/
├── .github/workflows/   publiceert site/ automatisch op GitHub Pages
├── build.mjs              bouwt site/index.html, site/en/index.html, sitemap en robots.txt
├── src/
│   ├── content/           alle teksten, prijzen en gegevens
│   └── render/            HTML-sjablonen en iconen
├── site/                  de website zelf (dit wordt gepubliceerd)
│   ├── assets/css/        vormgeving
│   ├── assets/js/         calculator, formulier en instellingen
│   ├── assets/fonts/      lettertype Archivo
│   └── assets/img/        deel-afbeeldingen
└── test/                  tests voor prijzen en gebouwde pagina's
```

De prijsberekening (`site/assets/js/quote.js`) en de bouwtekening
(`site/assets/js/drawing.js`) worden zowel bij het bouwen als in de browser
gebruikt, zodat de pagina vóór en na het laden van JavaScript hetzelfde laat
zien. Zonder JavaScript blijft alles leesbaar en valt het formulier terug op
een gewone verzending naar FormSubmit.

## Bronnen

- Lettertype [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font
  License (`site/assets/fonts/OFL.txt`)
- Iconen van [Lucide](https://lucide.dev) (ISC-licentie) en het WhatsApp-icoon
  van [Simple Icons](https://simpleicons.org) (CC0)
