# Krijg het schoolfeest rond

Een simulator voor bovenbouw vo en mbo, gemaakt voor webinar 4 van AI voor Docenten over leerverrijking: de simulatorrol.

De speler zit in de feestcommissie en moet met Ruud, de beheerder van wijkcentrum De Schakel, afspraken maken die op de avond zelf ook werken. De vaardigheid die je oefent: **achterhalen wat betrokkenen nodig hebben, voordat je met een oplossing komt.**

Er zit geen chatbot, taalmodel, database of tracker in. Alle reacties, situaties en spelregels zijn vooraf ontworpen. Voortgang blijft alleen in de browser van de speler en is te wissen via "Opnieuw" of het docentenpaneel.

## Hoe het spel werkt

1. **Start.** De speler kiest "Met hulp" of "Zelfstandig" en een situatie.
2. **Onderzoeken.** Vragen aan Ruud, navragen bij de eigen mensen (docentengroep, commissie-app, busbedrijf) en documenten in het dossier. Wat je ontdekt, verandert wat je op het werkblad ziet en wat Ruud antwoordt.
3. **Voorstel.** Op het werkblad stel je de eindtijd, het opruimen, de begeleiders, de contactpersoon, het vertrek en het geluid in. Tijden en kosten rekenen direct door.
4. **Gevolgen.** Ruud reageert in zijn rol. Tekent hij, dan zegt hij wat hij aanneemt. Daarna speelt de avond zich af als tijdlijn, met de echte vertrektijden en het echte budget.
5. **Terugblik.** Eerst twee open vragen die niet worden beoordeeld, daarna een terugblik op de echte acties: welke belangen je ontdekte en hoe, wat je niet had nagevraagd, hoe je afspraken aansloten en wat een zinvolle volgende stap is.
6. **Nieuwe ronde.** Een andere situatie, waarin dezelfde aanpak niet vanzelf werkt.

### Twee blikken op hetzelfde voorstel

- **Ruud** beoordeelt wat er op papier staat. Wat de speler niet heeft nagevraagd, neemt hij aan, en dat zegt hij hardop.
- **De avond** rekent met de werkelijkheid: wie wanneer weggaat, hoe lang opruimen duurt, wat het kost.

Een getekend akkoord is alleen geslaagd als de avond klopt. Er is geen vertrouwensmeter, geen geheime knopvolgorde, en geen beloning voor vriendelijk formuleren.

### De vier situaties

| Situatie | Wat er speelt | Uitvoerbaar? |
|---|---|---|
| Vorig jaar | Ruud stond tot half twee alleen op te ruimen en had niemand van school bij de afsluiting | Ja, op meerdere manieren |
| Groter feest | 200 leerlingen; de overlast zat in het vertrek langs de Lindelaan, niet in de muziek | Ja, op meerdere manieren |
| Krappe bezetting | Docenten op studiereis, kleiner budget, Ruud wil iemand met EHBO | Ja, alleen om 22:30 |
| Nieuwe regels | Vergunning tot 22:00 botst met de bus van 23:15 en de ondergrens van de leerlingenraad | Nee: de goede uitkomst is beargumenteerd niet tekenen |

## Het model

De spelregels zijn geïnspireerd op principieel onderhandelen van Fisher, Ury en Patton:

| Principe | In het spel |
|---|---|
| Onderscheid de persoon van het probleem | Opmerkingen over Ruud of beloftes leveren niets op; vragen over de avond wel |
| Belangen achter standpunten | Achter "niet tot elf uur" zitten zorgen die je kunt ontdekken; toegeven op de tijd lost ze niet op |
| Opties die meerdere partijen helpen | Per situatie zijn er meerdere uitvoerbare akkoorden |
| Objectieve criteria | Huurvoorwaarden, manuren, vertrektijden en budget zijn toetsbaar |

Bron: [Program on Negotiation, Harvard](https://www.pon.harvard.edu/tag/principled-negotiation/). Dit is een vereenvoudigde oefenomgeving. Het is niet wetenschappelijk gevalideerd en garandeert geen succes in het echt. Huurvoorwaarden, vergunning en bedragen zijn fictief.

## Voor de docent

In de app zit een knop **Voor de docent** met het leerdoel, het model, de vereenvoudigingen, vragen voor een nabespreking en een demonstratieroute voor het webinar.

## Techniek

Statische site zonder build-stap.

```
index.html            pagina
styles.css            vormgeving
data/scenarios.js     alle inhoud: situaties, vragen, documenten, teksten van Ruud
js/engine.js          spelregels en rekenwerk, zonder DOM
js/app.js             interface en toestand
assets/               logo, favicon en lettertypen (lokaal, geen externe verzoeken)
test/controle.js      rekent per situatie alle mogelijke voorstellen door
```

Controle draaien:

```
node test/controle.js
```

De controle checkt onder meer dat haalbare situaties meerdere verschillende uitvoerbare routes hebben, dat de onhaalbare situatie er geen heeft, dat Ruud met volledige kennis hetzelfde oordeelt als de avond, en dat alleen de duurste keuzes of alleen toegeven tot 22:00 nooit genoeg zijn.

### Een situatie toevoegen

Kopieer in `data/scenarios.js` een bestaande situatie, pas de inhoud aan en voeg hem toe aan `SCENARIOS`. De regels van Ruud kies je uit de bestaande regeltypes in `js/engine.js` (bijvoorbeeld `toezichtNorm`, `buitenpost`, `ehbo`). Draai daarna `node test/controle.js`.

Gemaakt door AI voor Docenten.
