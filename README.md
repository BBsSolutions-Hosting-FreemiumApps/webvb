# Evenementenkalender

Een volledige agenda-applicatie in de browser: maand-, week- en agendaweergave,
herhalende afspraken, categorieën met kleur, zoeken en filteren, een licht/donker
thema en import en export van `.ics`-bestanden.

De app draait volledig aan de clientzijde. Er is geen server, geen account en
geen netwerkverkeer: alles staat in de `localStorage` van de browser waarin je
werkt. Bij de allereerste start wordt een kleine demo-agenda geladen zodat er
meteen iets te zien is.

Gebouwd met React 18, TypeScript (strict), Vite 6 en Vitest 2. Geen UI-bibliotheek,
geen datumbibliotheek en geen CSS-framework — de datumlogica en de stijl zitten in
het project zelf.

## Functies

**Weergaven**

- **Maand** — raster van 6 × 7 dagen met weeknummers, maximaal drie afspraken per
  dag en een "+N meer"-knop. Volledig met het toetsenbord te bedienen: pijltjes
  per dag, `Home`/`End` per week, `PageUp`/`PageDown` per maand.
- **Week** — tijdraster van 00:00 tot 24:00 met een aparte strook voor
  hele-dag-afspraken, een lijn op het huidige tijdstip en kolommen naast elkaar
  wanneer afspraken overlappen. Klikken in het raster maakt een afspraak op het
  aangeklikte kwartier.
- **Agenda** — chronologische lijst van 60 dagen vanaf de getoonde datum,
  gegroepeerd per dag met een meelopende dagkop.

**Evenementen**

- Titel (verplicht), omschrijving, locatie, categorie en een hele-dag-schakelaar.
- Start- en einddatum met tijd; het einde schuift mee met de start en mag er nooit
  vóór liggen.
- Herhalingen: dagelijks, wekelijks (met keuze van weekdagen), maandelijks of
  jaarlijks, met een interval en een einde dat nooit komt, op een datum valt of na
  N keer stopt. Onder het formulier staat een live samenvatting
  ("Om de 2 weken op ma, wo — tot 31 december 2026").
- Eén losse afspraak uit een reeks verwijderen zonder de rest aan te tasten.
- `Ctrl+Z` (`Cmd+Z` op macOS) maakt de laatste wijziging ongedaan, tot 25 stappen terug.

**Overzicht en filteren**

- Zoeken op titel, omschrijving en locatie; het aantal gevonden afspraken wordt
  voorgelezen in een `aria-live`-regio.
- Categorieën aan- en uitzetten, hernoemen, van kleur veranderen, toevoegen en
  verwijderen. Er blijft altijd minstens één categorie over; afspraken van een
  verwijderde categorie verhuizen naar de eerste overgebleven categorie.
- Een zijbalk met een mini-maandkalender, de categorielijst en "Binnenkort": de
  eerstvolgende acht afspraken uit de komende 30 dagen.

**Thema en toegankelijkheid**

- Licht, donker of "volg het systeem"; de keuze wordt onthouden.
- Alle kleurcombinaties halen WCAG 2.1 AA (gewone tekst ≥ 4,5:1, hoofdtekst ≥ 7:1);
  randen van bedienbare elementen halen ≥ 3:1.
- Kleur is nergens de enige drager van betekenis — een categorie toont altijd ook
  haar naam.
- Elke bedienbare control heeft een zichtbare focusring en een toegankelijke naam;
  de dialogen zijn echte modals met focus-trap en focusherstel.
- Alle animaties vervallen onder `prefers-reduced-motion: reduce`.

## Schermformaten

De app is bruikbaar vanaf 360px breed en getest tot en met grote schermen.

| Breedte | Gedrag |
| --- | --- |
| ≥ 900px | Vaste zijbalk van 280px links, kopbalk op één rij, volledige knoplabels |
| 560 – 899px | Zijbalk wordt een uitschuifbaar paneel achter de hamburgerknop; kopbalk op twee rijen met icoonknoppen; het maandraster laat de weeknummerkolom vallen (vanaf < 700px) |
| < 560px | De app-titel wordt visueel verborgen, het zoekveld krijgt een eigen rij, de weekweergave scrollt horizontaal en het evenementformulier wordt een schermvullend blad |
| < 480px | Afspraken in het maandraster worden gekleurde stippen; de volledige omschrijving blijft beschikbaar via de toegankelijke naam |

De pagina zelf scrollt nooit: de kopbalk en de zijbalk staan vast en alleen het
hoofdvenster schuift.

Ondersteund zijn de actuele versies van Chrome, Edge, Firefox en Safari. De app
gebruikt `dvh`-eenheden, `:focus-visible` en `color-mix()`; voor dat laatste staat
overal een platte kleur als terugval, dus zonder `color-mix()` blijft alles
leesbaar.

## Draaien

Node 18 of nieuwer.

```bash
npm install      # afhankelijkheden installeren
npm run dev      # ontwikkelserver met hot reload
npm run build    # typecontrole + productiebundel in dist/
npm run preview  # de gebouwde bundel lokaal serveren
npm test         # de volledige testsuite één keer draaien
```

Verder beschikbaar:

```bash
npm run typecheck   # alleen tsc --noEmit
npm run lint        # eslint over het hele project
npm run test:watch  # vitest in watchmodus
```

## Projectstructuur

```
index.html              HTML-schil; laadt src/main.tsx
src/
  main.tsx              entrypoint: createRoot + StrictMode, mount op #root
  App.tsx               applicatieschil: staat, venster, sneltoetsen, wiring
  App.css               layout van kopbalk, zijbalk en hoofdvenster
  types.ts              domeinmodel — leidend voor alle andere modules
  lib/                  pure logica, zonder React en zonder DOM
    date.ts             datumrekenkunde en Nederlandse opmaak, maandag-eerst
    recurrence.ts       herhalingsreeksen uitvouwen en omschrijven
    occurrences.ts      verschijningen zoeken, groeperen en in kolommen leggen
    ics.ts              .ics lezen en schrijven (RFC 5545)
    storage.ts          localStorage, validatie/normalisatie en de demo-agenda
  hooks/
    useEvents.ts        de volledige agendastaat met undo-stapel en persistentie
    useTheme.ts         licht/donker/systeem, zet data-theme op <html>
  components/           React-componenten, elk met een eigen CSS-bestand
    CalendarHeader      titel, navigatie, zoeken, weergavekeuze, thema, import/export
    Sidebar             mini-kalender, categoriefilter en "Binnenkort"
    MonthView           maandraster
    WeekView            weekraster met tijdlijn
    AgendaView          agendalijst
    EventDialog         formulier voor aanmaken en bewerken
    EventChip           één afspraak in compacte, blok- of rijvorm
    Modal               dialoogprimitief met focus-trap
    ConfirmDialog       bevestiging voor verwijderacties
    Toast               aria-live-meldingen
  styles/
    index.css           enige stijl-entrypoint
    tokens.css          design tokens (kleur, ruimte, radius, schaduw, typografie)
    base.css            reset, globale defaults en utility-klassen
  test/setup.ts         Testing Library-setup voor Vitest
```

Elke map heeft één taak: `lib/` bevat pure functies die je zonder DOM kunt testen,
`hooks/` verbindt die logica met React-staat, `components/` rendert en `styles/`
levert de gedeelde visuele taal. `App.tsx` is de enige plek waar die lagen elkaar
raken.

De testbestanden staan naast de code die ze testen (`date.test.ts` naast `date.ts`).

## Tijd- en opslagconventies

- **Tijdstippen zijn lokale wandkloktijd zonder tijdzone**, opgeslagen als
  `YYYY-MM-DDTHH:mm`. Een afspraak van 09:00 blijft 09:00, ook als het bestand in
  een andere tijdzone wordt geopend. Alleen bij `.ics`-uitwisseling wordt er
  geconverteerd.
- Strings worden nooit met `new Date(string)` gelezen — dat zou ze als UTC
  interpreteren — maar altijd met `parseLocal()` uit `lib/date.ts`. Die functie
  gooit niet: ongeldige invoer levert een ongeldige `Date` op, te herkennen met
  `Number.isNaN(d.getTime())`.
- **De week begint op maandag** en de locale is `nl-NL`. Weeknummers volgen
  ISO-8601. Maand- en dagnamen komen uit handgeschreven tabellen in `lib/date.ts`,
  niet uit `Intl`, zodat de uitvoer niet afhangt van de ICU-data van de omgeving.
- Een **hele-dag-afspraak** loopt van `T00:00` op de startdag tot `T23:59` op de
  einddag.
- Een verwijderde losse afspraak uit een reeks wordt bewaard als **exception**: een
  `YYYY-MM-DD`-datum in `event.exceptions`. De reeks zelf blijft intact.
- De staat staat onder de sleutel **`evenementenkalender.v1`** in `localStorage`,
  de themakeuze apart onder `evenementenkalender.theme`. Alles wat wordt ingelezen
  gaat langs `sanitizeState()`: titels worden getrimd, tijden genormaliseerd, een
  eind vóór de start wordt gecorrigeerd en een verwijzing naar een onbekende
  categorie wordt rechtgezet. Corrupte of ontbrekende data levert de demo-agenda
  op; een bewust leeggemaakte agenda blijft leeg.
- Is `localStorage` niet beschikbaar (privénavigatie, geblokkeerde opslag, vol
  quotum), dan werkt de app gewoon door — er wordt dan alleen niets bewaard.

## Sneltoetsen

Deze toetsen werken zolang de focus niet in een invoerveld staat en er geen venster
openstaat.

| Toets | Actie |
| --- | --- |
| `M` | Maandweergave |
| `W` | Weekweergave |
| `A` | Agendaweergave |
| `T` | Ga naar vandaag |
| `N` | Nieuw evenement |
| `/` | Zoekveld focussen |
| `Ctrl+Z` / `Cmd+Z` | Laatste wijziging ongedaan maken |
| `?` | Overzicht van de sneltoetsen |
| `Esc` | Open venster sluiten |

In het maandraster, en in de mini-kalender van de zijbalk:

| Toets | Actie |
| --- | --- |
| `←` `→` `↑` `↓` | Per dag verplaatsen |
| `Home` / `End` | Naar het begin of het eind van de week |
| `PageUp` / `PageDown` | Een maand terug of vooruit |
| `Enter` / `Spatie` | De dag kiezen, of op een lege dag een afspraak aanmaken |

De weergaveschakelaar in de kopbalk volgt het ARIA-tabspatroon: `←` en `→` (plus
`Home` en `End`) wisselen van weergave zodra een van de drie knoppen focus heeft.

## .ics-interoperabiliteit

**Exporteren** levert via de knop in de kopbalk een bestand `evenementenkalender.ics`
op: een complete `VCALENDAR` met CRLF-regeleindes en regels gevouwen op 75 octetten,
zoals RFC 5545 voorschrijft. Per afspraak worden `UID`, `SUMMARY`, `DESCRIPTION`,
`LOCATION`, `DTSTART`, `DTEND`, `DTSTAMP`, `CATEGORIES` en waar van toepassing
`RRULE` en `EXDATE` geschreven.

- Getimede afspraken gaan als *floating time* de deur uit (`20260920T090000`, zonder
  `Z` en zonder `TZID`). Dat past bij de opslagconventie hierboven: de kloktijd
  blijft staan, ongeacht de tijdzone van de ontvanger.
- Hele-dag-afspraken gaan als `VALUE=DATE` met een **exclusieve** `DTEND` (de dag na
  de laatste dag), zoals de standaard vereist.
- Herhalingen worden vertaald naar `RRULE` met `FREQ`, `INTERVAL`, `BYDAY`, `UNTIL`
  of `COUNT`; verwijderde losse afspraken worden `EXDATE`.

**Importeren** gebeurt met de importknop; het gekozen bestand wordt aan de bestaande
agenda toegevoegd, niet eroverheen geschreven. Categorieën uit het bestand worden
gekoppeld op naam (hoofdletterongevoelig) en anders als nieuwe categorie aangemaakt
met een kleur uit het palet.

De import is bewust tolerant: onbekende onderdelen leveren een waarschuwing op in
plaats van een foutmelding, `VALARM`- en `VTIMEZONE`-blokken worden overgeslagen,
`DURATION` wordt gelezen als `DTEND` ontbreekt, en een afspraak zonder `SUMMARY`
heet `(naamloos)`. Het aantal geïmporteerde afspraken en de eerste waarschuwing
verschijnen na afloop in een melding.

Eén beperking is het vermelden waard: een `DTSTART` met een `TZID`-parameter wordt
overgenomen als lokale wandkloktijd, zonder omrekening. Er is geen
tijdzonedatabase in het project, en de opslagconventie is toch al floating tijd.
Bij zo'n bestand verschijnt er een waarschuwing per aangetroffen tijdzone.
Een heen-en-weer-rondje (exporteren, weer importeren) levert veld voor veld
dezelfde afspraken op.
