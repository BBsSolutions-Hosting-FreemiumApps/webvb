# Website BenBuilds Solutions

Nieuwe versie van [bbss.to](https://bbss.to): dezelfde inhoud, pakketten en
prijsregels, maar als snelle statische site die overal te hosten is. Met een
Nederlandse en Engelse pagina, de pakketcalculator en het aanvraagformulier.

![Preview](preview.png)


Alle inhoud staat in `inhoud.json` en is te bewerken in de editor op
`/bewerk/`. GitHub bouwt en publiceert de site automatisch; er is geen server,
database of WordPress nodig.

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
   staat overal **€ 66**. Aan te passen in de editor: tabblad Bedrijf.
2. **Belknop.** Die wees naar het voorbeeldnummer 06 12345678. Nu belt hij
   het WhatsApp-nummer 06 34 00 19 04. Aan te passen in de editor: tabblad Bedrijf.
3. **"T.w.v." op de pakketkaarten.** De kaarten zeiden bijvoorbeeld "Incl. 2
   modules (t.w.v. € 8,44)", terwijl de calculator altijd de duurste modules
   gratis maakt (dat kan meer waard zijn). Nu staat er "2 modules naar keuze
   inbegrepen".
4. **Btw.** Nergens staat of de prijzen inclusief of exclusief btw zijn.
   Verkoop je ook aan particulieren, dan moeten prijzen inclusief btw zijn.
5. **Logo.** Het oude logo was een afbeelding die ik niet kon downloaden. De
   naam staat nu als tekst met een nieuw beeldmerk (een fundering met blokken).
   Je eigen logo upload je in de editor: tabblad Stijl.
6. **Teksten.** Ik heb de teksten herschreven in gewone taal. De feiten komen
   van de huidige site: prijzen, opzegbaar per kwartaal, contact binnen 24 uur,
   online in 3 tot 5 werkdagen, SSL, back-ups en AVG.

## Twee versies: publiek en bewerken

Net als bij de vcard zijn er twee versies van dezelfde site:

- **Publiek:** de site zelf, voor bezoekers.
- **Bewerken:** `/bewerk/`, of `?edit=true` achter het adres van de site. Links
  pas je alles aan, rechts zie je meteen de echte pagina. Er staat geen link
  naar deze pagina op de site, en zoekmachines slaan hem over.

In de editor pas je alles aan: bedrijfs- en contactgegevens, kleurthema en
weergave, logo, alle teksten (Nederlands en Engels), diensten, pakketten,
modules en prijzen, werkwijze, de bevestigingsmail en de veelgestelde vragen.
Onder **Overige teksten** staan de rest: menu, knoppen, foutmeldingen en meer.

Wat je verandert, blijft als concept in je eigen browser. Iedereen die de
editor opent, kan dus bewerken, maar alleen de eigenaar zet het online:

1. Je klikt op **Exporteer**. Je krijgt het bestand `inhoud.json`. Bewerkt
   iemand anders de site, dan kiest die **Stuur naar de eigenaar**: op een
   telefoon gaat het bestand via WhatsApp of mail, op een computer opent een
   mail aan het e-mailadres van de site.
2. Krijg je een bestand van iemand anders, open het dan met **Importeer** en
   bekijk het voorbeeld. Wijzigt het bestand het e-mailadres, telefoonnummer
   of formulieradres, dan meldt de editor dat.
3. Upload `inhoud.json` op GitHub in de hoofdmap van deze repository:
   **Add file → Upload files**, sleep het bestand erin en klik op
   **Commit changes**.
4. GitHub controleert de inhoud, bouwt de site en publiceert hem. Na een paar
   minuten staat de nieuwe versie online. Klopt er iets niet, dan stopt de
   publicatie en blijft de oude site staan; onder **Actions** zie je wat er
   mis is.

## Inhoud zonder editor aanpassen

Alle inhoud staat in één bestand: `inhoud.json`. Dat kun je ook direct op
GitHub bewerken (potloodje). Prijzen staan in centen: `422` is € 4,22. Woorden
tussen accolades, zoals `{name}`, worden automatisch ingevuld.

Zelf bouwen en testen (Node 20 of nieuwer, verder niets nodig):

```bash
npm run build
```

```bash
npm test
```

De build controleert eerst de inhoud en stopt met een duidelijke melding als
er iets ontbreekt of niet klopt. De tests rekenen de prijsregels na, controleren
de bouwtekening en de pagina's (links, labels, gegevens) en testen de controle
op de inhoud zelf.

## Bekijken op je computer

```bash
npm run build
```

```bash
npm run serve
```

Open daarna http://localhost:4173 voor de site of http://localhost:4173/bewerk/
voor de editor.

## Online zetten

Dit gaat automatisch. Bij elke wijziging op de hoofdbranch bouwt en test GitHub
Actions de site uit `inhoud.json` (`.github/workflows/publish.yml`) en zet de
map `site/` op GitHub Pages.

Eenmalig instellen: **Settings → Pages → Source: GitHub Actions**.

Komt de site op een eigen domein zoals bbss.to? Vul dat in onder Settings →
Pages → Custom domain, en zet hetzelfde adres bij "Adres van de website" in de
editor (tabblad Bedrijf, Geavanceerd).

## Hoe het in elkaar zit

```
webvb/
├── inhoud.json            alle inhoud: teksten, prijzen, contact, stijl
├── build.mjs              controleert inhoud.json en bouwt de pagina's in site/
├── .github/workflows/     publiceert site/ automatisch op GitHub Pages
├── site/                  de website (dit wordt gepubliceerd)
│   ├── bewerk/            de editor
│   ├── assets/css/        vormgeving van site en editor
│   ├── assets/js/         calculator, formulier, instellingen
│   │   ├── render/        bouwt de pagina (bij het bouwen én in de editor)
│   │   ├── editor/        de editor
│   │   └── content.js     controle op inhoud.json
│   ├── assets/fonts/      lettertype Archivo
│   └── assets/img/        deel-afbeeldingen
└── test/                  tests
```

De pagina's `site/index.html` en `site/en/index.html` staan niet in de
repository: ze worden bij elke publicatie opnieuw gebouwd uit `inhoud.json`.
De editor gebruikt dezelfde code om het voorbeeld te maken, dus wat je in de
editor ziet, is precies wat er online komt.

## Bronnen

- Lettertype [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font
  License (`site/assets/fonts/OFL.txt`)
- Iconen van [Lucide](https://lucide.dev) (ISC-licentie) en het WhatsApp-icoon
  van [Simple Icons](https://simpleicons.org) (CC0)
