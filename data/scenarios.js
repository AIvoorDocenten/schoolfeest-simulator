/*
  Speldata voor "Krijg het schoolfeest rond".
  Alleen inhoud: geen logica. De regels zelf staan in js/engine.js.

  Een situatie (scenario) bestaat uit:
  - feiten: bezoekers, budget, ondergrens van de leerlingenraad, eventuele vergunning of bus
  - opruimOpties: wat er op het werkblad te kiezen valt
  - volwassenen en commissie: wie er is en tot hoe laat (pas zichtbaar na navragen)
  - concept: het plan van vorig jaar, waarmee het werkblad begint
  - regels: de voorwaarden van Ruud, in volgorde van wat hij het belangrijkst vindt
  - bezwaren: wat Ruud zegt als een regel niet klopt
  - info: alles wat de speler kan ontdekken (notities)
  - vragen, navragen, documenten: de acties
  - belangen en aannames: waar de terugblik naar kijkt

  Tijden schrijf je als "HH:MM". Tijden na middernacht ("00:30") tellen als na 24:00.
  Een nieuwe situatie toevoegen: kopieer een bestaande, pas de inhoud aan en zet hem in SCENARIOS.
*/
(function (root) {
  'use strict';

  const BASIS = {
    deurenOpen: '19:30',
    leegloop: 15,          // minuten tussen muziek uit en lege zaal
    ronde: 10,             // afsluitronde van Ruud met de contactpersoon
    manwerk: 180,          // opruimen: drie manuur werk
    sluitUiterlijk: '00:00',
    huurBasis: 450,
    huurBasisTot: '22:00',
    perHalfUur: 60,
    perBegeleider: 40,
    beveiliger: { prijs: 140, tot: '23:30' },
    eindtijden: ['22:00', '22:30', '23:00'],
    ploegMin: 2,
    ploegMax: 8,
  };

  const PERSONEN = {
    yilmaz: { naam: 'Mevrouw Yilmaz', kort: 'Yilmaz', rol: 'mentor', school: true },
    deboer: { naam: 'Meneer De Boer', kort: 'De Boer', rol: 'docent', school: true },
    visser: { naam: 'Mevrouw Visser', kort: 'Visser', rol: 'docent', school: true },
    amrani: { naam: 'Meneer Amrani', kort: 'Amrani', rol: 'docent', school: true },
    kok: { naam: 'Meneer Kok', kort: 'Kok', rol: 'teamleider', school: true },
    peeters: { naam: 'Mevrouw Peeters', kort: 'Peeters', rol: 'ouder', school: false },
    smit: { naam: 'Meneer Smit', kort: 'Smit', rol: 'ouder', school: false },
    jansen: { naam: 'Mevrouw Jansen', kort: 'Jansen', rol: 'ouder', school: false },
    bakker: { naam: 'Meneer Bakker', kort: 'Bakker', rol: 'ouder', school: false },
  };

  /* Gedeelde teksten die in meerdere situaties terugkomen */
  const GEDEELD = {
    info: {
      'k-kosten': { cat: 'regel', tekst: 'Zaalhuur tot 22:00 is €450. Elk half uur daarna kost €60.' },
      'k-norm': { cat: 'regel', tekst: 'Eén begeleider per 40 bezoekers, tot de laatste leerling weg is. Een beveiliger telt mee.' },
      'k-contact': { cat: 'regel', tekst: 'Eén contactpersoon van school blijft tot de afsluiting en loopt de ronde mee.' },
      'k-sluit': { cat: 'regel', tekst: 'De deur gaat uiterlijk om 00:00 op slot.' },
      'k-voorkant': { cat: 'regel', tekst: 'Na 22:00 vertrekt iedereen via de voorkant, aan de Marktweg.' },
      'k-manwerk': { cat: 'regel', tekst: 'Opruimen is drie manuur werk. Met zes mensen duurt het een half uur.' },
      'f-lindelaan': { cat: 'feit', tekst: 'Achter de zaal, aan de Lindelaan, wonen mensen. De zij-uitgang komt daar uit.' },
      'e-volw': { cat: 'eigen', tekst: 'Je weet tot hoe laat de begeleiders kunnen blijven. De tijden staan op je werkblad.' },
      'e-raad': { cat: 'eigen', tekst: 'Bij een eindtijd van 22:00 haken de examenklassen af. Half elf is echt de ondergrens.' },
    },
    vragen: {
      hoelaat: {
        id: 'hoelaat', groep: 'praktisch', tekst: 'Hoe laat moet de deur op slot?',
        antwoord: 'Om twaalf uur gaat de deur op slot. Dat staat ook in de voorwaarden. Daarna loop ik nog mijn ronde en ga ik naar huis.',
        onthult: ['k-sluit'],
      },
      opruimwerk: {
        id: 'opruimwerk', groep: 'praktisch', tekst: 'Hoeveel werk is het opruimen eigenlijk?',
        antwoord: 'Stoelen stapelen, vloer vegen, vuilniszakken naar de container. Reken op drie manuur. Met zes man ben je in een half uur klaar.',
        onthult: ['k-manwerk'],
      },
      afsluiten: {
        id: 'afsluiten', groep: 'praktisch', tekst: 'Wat moet er gebeuren bij het afsluiten?',
        antwoord: 'Ik loop alle ruimtes na: toiletten, kleedkamers, nooduitgangen. Iemand van school loopt mee, zodat we samen zien dat er niemand meer binnen is. Dat staat in de voorwaarden.',
        onthult: ['k-contact'],
      },
    },
    navragen: {
      raad: {
        id: 'raad', tekst: 'Leerlingenraad: is half elf echt de ondergrens?',
        wie: 'Leerlingenraad',
        antwoord: 'Ja. Bij tien uur haken de examenklassen af en verkopen we te weinig kaartjes.',
        onthult: ['e-raad'],
      },
    },
  };

  /* ---------- Documenten ---------- */

  function voorwaarden(extra) {
    const regels = [
      { t: 'Zaalhuur avond tot 22:00: €450. Elk half uur daarna: €60.', onthult: ['k-kosten'] },
      { t: 'Per 40 bezoekers is er één begeleider van 18 jaar of ouder, aanwezig tot alle bezoekers vertrokken zijn. Een ingehuurde beveiliger telt mee.', onthult: ['k-norm'] },
      { t: 'Eén contactpersoon van de school blijft tot de afsluiting en loopt de afsluitronde mee.', onthult: ['k-contact'] },
      extra.opruimen || { t: 'De huurder levert de zaal bezemschoon op. Ruimt de beheerder op, dan volgt een rekening van €250.' },
      { t: 'De deur gaat uiterlijk om 00:00 op slot.', onthult: ['k-sluit'] },
      { t: 'Na 22:00 vertrekken bezoekers via de voorkant (Marktweg). Dit is afgesproken met de bewoners van de Lindelaan.', onthult: ['k-voorkant'] },
    ];
    if (extra.vergunning) regels.splice(1, 0, extra.vergunning);
    return {
      id: 'voorwaarden', titel: 'Huurvoorwaarden De Schakel', soort: 'voorwaarden',
      sub: 'Avondverhuur aan scholen en verenigingen',
      regels,
      voet: 'Fictieve voorwaarden, gemaakt voor dit spel.',
      onthult: regels.flatMap((r) => r.onthult || []),
    };
  }

  const PLATTEGROND = {
    id: 'plattegrond', titel: 'Plattegrond De Schakel', soort: 'plattegrond',
    sub: 'Zaal, uitgangen en straten',
    onthult: ['f-lindelaan'],
  };

  function draaiboek(regels, extra) {
    return {
      id: 'draaiboek', titel: 'Draaiboek van vorig jaar', soort: 'lijst',
      sub: 'Door de vorige feestcommissie gemaakt',
      regels: regels.map((t) => ({ t })),
      voet: extra || 'Jullie werkblad begint met dit plan.',
      onthult: [],
    };
  }

  /* ---------- Situatie 1: Vorig jaar (opruimen en alleen staan) ---------- */

  const VORIGJAAR = {
    id: 'vorigjaar',
    titel: 'Vorig jaar',
    teaser: 'Ruud wil niet tekenen. Waarom eigenlijk?',
    focus: 'opruimen',
    bezoekers: 160,
    budget: 800,
    minEind: '22:30',
    opening: 'Een feest tot elf uur? Dat gaan we niet doen. Vorig jaar gaf het alleen maar gedoe.',
    briefing: [],
    opruimOpties: [
      { id: 'eigen', label: 'Eigen opruimploeg na afloop', prijs: 0, soort: 'ploeg' },
      { id: 'glans', label: 'Glans Schoonmaak, zaterdag 07:00', prijs: 220, soort: 'extern', avond: 'Zaterdag 07:00. Glans maakt de zaal schoon. Om 08:30 kan de tafeltennisclub erin.' },
      { id: 'ruud', label: 'Ruud ruimt op, wij betalen', prijs: 250, soort: 'beheerder', ruudWeigert: true },
    ],
    volwassenen: [
      { id: 'yilmaz', tot: '00:30' },
      { id: 'deboer', tot: '22:00' },
      { id: 'visser', tot: '23:30' },
      { id: 'amrani', tot: '23:30' },
      { id: 'kok', tot: '22:30' },
      { id: 'peeters', tot: '23:15' },
    ],
    commissie: ['00:00', '00:00', '00:00', '23:30', '23:30', '23:30', '23:00', '23:00'],
    concept: {
      eind: '23:00', opruimen: 'ruud', ploeg: 4,
      begeleiders: ['kok', 'deboer', 'visser', 'peeters'], contact: 'kok',
      ophalen: 'achter', buiten: '', geluid: 'normaal', beveiliger: false,
    },
    regels: ['opruimOptie', 'afsluitUiterlijk', 'contactVanSchool', 'contactTotAfsluiting', 'toezichtNorm', 'ophalenVoorkant'],
    bezwaren: {
      opruimOptie: {
        tekst: 'Ik ga niet weer tot half twee in mijn eentje stoelen stapelen. Ook niet voor tweehonderdvijftig euro. Dat heb ik vorig jaar gedaan, en om half acht stond ik hier alweer.',
        onthult: ['b-opruimen'],
      },
      contactVanSchool: {
        tekst: 'En wie van school blijft er tot ik afsluit? Vorig jaar was om elf uur iedereen weg. Ik stond hier alleen met een meisje dat niet lekker was.',
        onthult: ['b-alleen', 'k-contact'],
      },
    },
    akkoordExtra: { glans: 'Ik bel Glans dat ik er om zeven uur ben.' },
    info: {
      'b-opruimen': { cat: 'belang', tekst: 'Ruud stond vorig jaar tot half twee alleen op te ruimen. Dat doet hij niet nog eens, ook niet voor geld.' },
      'b-alleen': { cat: 'belang', tekst: 'Na afloop was niemand van school er meer. Ruud stond alleen met een leerling die niet lekker werd.' },
      'f-tafeltennis': { cat: 'feit', tekst: 'Zaterdag om 08:30 komt de tafeltennisclub. Dan moet de zaal schoon zijn.' },
      'f-niet-tijd': { cat: 'feit', tekst: 'Het bezwaar gaat niet over de klok, maar over wat er na de muziek gebeurt.' },
      'f-niet-geld': { cat: 'feit', tekst: 'Meer betalen lost Ruuds bezwaar niet op.' },
      'f-glans-ok': { cat: 'feit', tekst: 'Glans op zaterdagochtend vindt Ruud goed, als hij zelf op tijd naar huis kan.' },
      'e-comm': { cat: 'eigen', tekst: 'Drie commissieleden kunnen tot 00:00 blijven, drie tot 23:30 en twee tot 23:00.' },
      'e-glans': { cat: 'eigen', tekst: 'Glans kan zaterdag om 07:00 en is om 08:30 klaar. Kosten €220.' },
    },
    vragen: [
      {
        id: 'waarom', groep: 'waarom', tekst: 'Waarom niet tot elf uur?',
        antwoord: 'Omdat ik vorig jaar tot half twee alleen heb staan opruimen. Daar heb ik geen zin meer in.',
        onthult: ['b-opruimen'],
      },
      {
        id: 'vorigjaar', groep: 'waarom', tekst: 'Wat ging er vorig jaar precies mis?',
        antwoord: 'Om elf uur ging de muziek uit. Om kwart over elf was iedereen weg, de commissie ook. Ik heb tot half twee flessen geraapt en geveegd. En om half acht stond ik hier weer, want om half negen komt de tafeltennisclub.',
        onthult: ['b-opruimen', 'f-tafeltennis'],
      },
      {
        id: 'nanafloop', groep: 'waarom', tekst: 'Was er na afloop nog iemand van school?', wanneer: ['b-opruimen'],
        antwoord: 'Nee. Om elf uur was iedereen van school weg. Ik stond hier alleen met een meisje dat niet lekker werd, tot haar vader haar kwam halen. Dat wil ik niet nog eens.',
        onthult: ['b-alleen', 'k-contact'],
      },
      {
        id: 'tienuur', groep: 'voorstel', tekst: 'Als we om tien uur stoppen, is het dan geregeld?',
        antwoord: 'Tien uur scheelt een uur. Maar opgeruimd is het daarmee nog niet.',
        varianten: [{ als: ['b-opruimen'], tekst: 'Dan sta ik om tien uur in dezelfde troep. Het gaat mij niet om de klok, het gaat om wat er daarna gebeurt.' }],
        onthult: ['f-niet-tijd'],
      },
      {
        id: 'betalen', groep: 'voorstel', tekst: 'We kunnen extra betalen voor het laatste uur.',
        antwoord: 'Een extra half uur kost zestig euro. Dat staat gewoon in de voorwaarden. Maar daar is de troep niet mee weg.',
        onthult: ['k-kosten', 'f-niet-geld'],
      },
      {
        id: 'glansvraag', groep: 'voorstel', tekst: 'Mag een schoonmaakbedrijf het opruimen doen?', wanneer: ['b-opruimen'],
        antwoord: 'Glans komt op zaterdagochtend, als je ze betaalt. Dan moet ik om zeven uur open. Dat is te doen, als ik maar op tijd naar huis kan.',
        onthult: ['f-glans-ok'],
      },
      Object.assign({}, GEDEELD.vragen.opruimwerk, { wanneer: ['b-opruimen'] }),
      GEDEELD.vragen.hoelaat,
      {
        id: 'buren', groep: 'praktisch', tekst: 'Hebben de buren ook geklaagd?',
        antwoord: 'Een paar keer, over leerlingen die achter bij de zij-uitgang bleven hangen. Na tienen gaat iedereen via de voorkant weg. Dat is de afspraak met de bewoners.',
        onthult: ['k-voorkant', 'f-lindelaan'],
      },
      {
        id: 'belofte', groep: 'persoon', soort: 'belofte', tekst: 'Dit jaar is een andere commissie. Wij letten echt beter op.',
        antwoord: 'Dat zei de commissie van vorig jaar ook. Op papier was het prima geregeld.',
        onthult: [],
      },
      {
        id: 'streng', groep: 'persoon', soort: 'persoon', tekst: 'Andere zalen zijn een stuk soepeler.',
        antwoord: 'Dan moet je het daar vragen.',
        onthult: [],
      },
    ],
    navragen: [
      {
        id: 'docenten', wie: 'Docentengroep', tekst: 'Docentengroep: tot hoe laat kan iedereen blijven?',
        antwoord: 'Yilmaz: tot half een. Visser en Amrani: tot half twaalf. Mevrouw Peeters: tot kwart over elf. Kok: tot half elf. De Boer: tot tien uur, hij moet zaterdag vroeg fluiten.',
        onthult: ['e-volw'],
      },
      {
        id: 'commissie', wie: 'Commissie-app', tekst: 'Commissie-app: wie kan na afloop blijven opruimen?',
        antwoord: 'Drie van ons mogen tot twaalf uur blijven. Drie tot half twaalf. Twee worden om elf uur opgehaald.',
        onthult: ['e-comm'],
      },
      {
        id: 'glans', wie: 'Glans Schoonmaak', tekst: 'Glans Schoonmaak: kunnen jullie zaterdagochtend?',
        antwoord: 'Zaterdag om zeven uur kan. Om half negen zijn we klaar. Dat kost €220.',
        onthult: ['e-glans'],
      },
      GEDEELD.navragen.raad,
    ],
    documenten: [
      voorwaarden({}),
      {
        id: 'mail', titel: 'Mail van Ruud, vorig jaar', soort: 'mail',
        sub: 'Zaterdag 01:52, aan de schoolleiding',
        regels: [
          { t: 'Beste schoolleiding,' },
          { t: 'Het is nu bijna twee uur en ik ben net klaar met opruimen. Om elf uur was iedereen van school vertrokken. Ik heb hier ook nog een uur alleen gestaan met een leerling die niet lekker was, tot haar vader kwam.' },
          { t: 'Zo wil ik het volgend jaar niet nog eens.' },
          { t: 'Groet, Ruud Hermsen' },
        ],
        onthult: ['b-opruimen', 'b-alleen'],
      },
      draaiboek([
        'Feest van 19:30 tot 23:00.',
        'Opruimen: beheerder, rekening van €250 achteraf.',
        'Begeleiders: Kok, De Boer, Visser en mevrouw Peeters.',
        'Contactpersoon: meneer Kok.',
        'Ophalen: bij de zij-uitgang, Lindelaan.',
      ]),
      PLATTEGROND,
    ],
    belangen: [
      { id: 'b-opruimen', label: 'Niet weer tot diep in de nacht alleen opruimen' },
      { id: 'b-alleen', label: 'Niet de enige volwassene zijn als de zaal leegloopt' },
    ],
    aannames: [
      { id: 'e-volw', label: 'Tot hoe laat de begeleiders konden blijven', relevant: 'altijd' },
      { id: 'e-comm', label: 'Welke commissieleden konden blijven opruimen', relevant: 'ploeg' },
      { id: 'e-glans', label: 'Of Glans op zaterdagochtend kon', relevant: 'glans' },
    ],
  };

  /* ---------- Situatie 2: Groter feest (de buren) ---------- */

  const GROTER = {
    id: 'groter',
    titel: 'Groter feest',
    teaser: 'Dit jaar komen er tweehonderd leerlingen.',
    focus: 'buiten',
    bezoekers: 200,
    budget: 800,
    minEind: '22:30',
    opening: 'Een feest tot elf uur? Dat gaan we niet doen. Vorig jaar gaf het alleen maar gedoe.',
    briefing: ['Nieuw: dit jaar komen er tweehonderd leerlingen.'],
    geluidNa: '22:30',
    opruimOpties: [
      { id: 'schoonmaker', label: 'Schoonmaker wijkcentrum, zaterdag', prijs: 0, soort: 'extern', avond: 'Zaterdag. De schoonmaker van het wijkcentrum doet de vloer. Dat zit in de huur.' },
      { id: 'eigen', label: 'Eigen opruimploeg na afloop', prijs: 0, soort: 'ploeg' },
      { id: 'glans', label: 'Glans Schoonmaak, zaterdag 07:00', prijs: 220, soort: 'extern', avond: 'Zaterdag 07:00. Glans maakt de zaal schoon.' },
    ],
    volwassenen: [
      { id: 'yilmaz', tot: '00:30' },
      { id: 'visser', tot: '23:30' },
      { id: 'amrani', tot: '23:00' },
      { id: 'deboer', tot: '23:30' },
      { id: 'kok', tot: '22:30' },
      { id: 'peeters', tot: '23:30' },
      { id: 'jansen', tot: '23:15' },
    ],
    commissie: ['00:00', '00:00', '00:00', '00:00', '23:30', '23:30', '23:00', '23:00'],
    concept: {
      eind: '23:00', opruimen: 'glans', ploeg: 4,
      begeleiders: ['yilmaz', 'visser', 'kok', 'peeters', 'jansen'], contact: 'kok',
      ophalen: 'achter', buiten: '', geluid: 'normaal', beveiliger: false,
    },
    regels: ['ophalenVoorkant', 'buitenpost', 'geluidNa', 'toezichtNorm', 'contactVanSchool', 'contactTotAfsluiting', 'opruimOptie', 'afsluitUiterlijk'],
    bezwaren: {
      ophalenVoorkant: {
        tekst: 'Ophalen in de Lindelaan? Daar ging het vorig jaar nou net mis. Zestig leerlingen op de stoep, brommers, ouders met draaiende motor. Nog één klacht en we verhuren hier \'s avonds niet meer aan scholen.',
        onthult: ['b-buren', 'f-ophalen', 'k-voorkant'],
      },
      buitenpost: {
        tekst: 'Als er straks tweehonderd leerlingen tegelijk naar buiten gaan, staan ze binnen vijf minuten in groepjes op de hoek. Wie staat er buiten om ze door te sturen?',
        onthult: ['k-buitenpost'],
      },
      buitenpostWeg: {
        tekst: '{buiten} gaat om {tot} weg. Wie staat er daarna buiten?',
        onthult: ['k-buitenpost'],
      },
      geluidNa: {
        tekst: 'Tot half elf mag het dreunen. Daarna moet de bas omlaag. Die hoor je tot in de slaapkamers aan de Lindelaan.',
        onthult: ['k-bas'],
      },
      toezichtNorm: {
        tekst: 'Binnen tel ik {telling} begeleiders voor {bezoekers} leerlingen. Dat moeten er {norm} zijn. Wie buiten staat, telt binnen niet mee.',
        onthult: ['k-norm'],
      },
    },
    info: {
      'b-buren': { cat: 'belang', tekst: 'Nog één klacht van de buren en het wijkcentrum verhuurt \'s avonds niet meer aan scholen. Ruud heeft vorig jaar nog voor jullie gepleit.' },
      'f-ophalen': { cat: 'belang', tekst: 'De klachten gingen vooral over het vertrek: wachten en ophalen in de Lindelaan, brommers, auto\'s met draaiende motor.' },
      'k-bas': { cat: 'regel', tekst: 'Na 22:30 moet de bas omlaag.' },
      'k-buitenpost': { cat: 'regel', tekst: 'Vanaf 22:00 staat er iemand buiten bij de uitgang. Die telt binnen niet mee.' },
      'f-schoonmaker': { cat: 'feit', tekst: 'De schoonmaker van het wijkcentrum komt zaterdag. Dat zit in de huur.' },
      'f-niet-tijd': { cat: 'feit', tekst: 'Het gaat Ruud om wat er buiten gebeurt, niet om de klok.' },
      'f-niet-geld': { cat: 'feit', tekst: 'Met geld los je de klachten van de buren niet op.' },
      'e-comm': { cat: 'eigen', tekst: 'Vier commissieleden kunnen tot 00:00 blijven, twee tot 23:30 en twee tot 23:00.' },
      'e-bev': { cat: 'eigen', tekst: 'Een beveiliger kan binnen of buiten staan, tot 23:30, voor €140. Hij spreekt geen ouders aan namens school.' },
    },
    vragen: [
      {
        id: 'waarom', groep: 'waarom', tekst: 'Waarom niet tot elf uur?',
        antwoord: 'Omdat we nog één klacht van de buren verwijderd zijn van geen avondverhuur meer. Voor niemand.',
        onthult: ['b-buren'],
      },
      {
        id: 'vorigjaar', groep: 'waarom', tekst: 'Wat ging er vorig jaar precies mis?',
        antwoord: 'Binnen ging het prima. Maar om elf uur stonden er zestig leerlingen in de Lindelaan op hun ouders te wachten. Brommers, auto\'s met draaiende motor, gegil. De bewoners hebben een brief naar het bestuur gestuurd.',
        onthult: ['b-buren', 'f-ophalen', 'f-lindelaan'],
      },
      {
        id: 'buiten', groep: 'waarom', tekst: 'Hoe voorkom je dat ze buiten blijven hangen?', wanneer: ['f-ophalen'],
        antwoord: 'Ophalen aan de voorkant, op de parkeerplaats aan de Marktweg. En vanaf tien uur staat er iemand buiten die groepjes doorstuurt. Die telt binnen niet mee.',
        onthult: ['k-voorkant', 'k-buitenpost'],
      },
      {
        id: 'tienuur', groep: 'voorstel', tekst: 'Als we om tien uur stoppen, is het dan geregeld?',
        antwoord: 'Om tien uur staan ze net zo goed buiten.',
        varianten: [{ als: ['f-ophalen'], tekst: 'Om tien uur staan ze net zo goed in de Lindelaan. Het gaat om wat er buiten gebeurt, niet om de klok.' }],
        onthult: ['f-niet-tijd'],
      },
      {
        id: 'muziek', groep: 'voorstel', tekst: 'Als we de muziek zachter zetten, is het dan opgelost?',
        antwoord: 'Na half elf moet de bas omlaag, die hoor je tot in de slaapkamers. Maar de muziek was het grootste probleem niet.',
        onthult: ['k-bas'],
      },
      {
        id: 'betalen', groep: 'voorstel', tekst: 'We kunnen extra betalen voor het laatste uur.',
        antwoord: 'Een extra half uur is zestig euro, dat staat in de voorwaarden. Maar met geld koop je de buren niet om.',
        onthult: ['k-kosten', 'f-niet-geld'],
      },
      {
        id: 'opruimen', groep: 'praktisch', tekst: 'Wie ruimt er dit jaar op?',
        antwoord: 'Sinds dit jaar komt onze eigen schoonmaker op zaterdag. Dat zit in de huur. Jullie zetten na afloop alleen de stoelen op stapels.',
        onthult: ['f-schoonmaker'],
      },
      GEDEELD.vragen.hoelaat,
      GEDEELD.vragen.afsluiten,
      {
        id: 'belofte', groep: 'persoon', soort: 'belofte', tekst: 'Dit jaar is een andere commissie. Wij letten echt beter op.',
        antwoord: 'Dat geloof ik best. Maar de buren geloven pas iets als het stil blijft.',
        onthult: [],
      },
      {
        id: 'streng', groep: 'persoon', soort: 'persoon', tekst: 'Andere zalen zijn een stuk soepeler.',
        antwoord: 'Dan moet je het daar vragen.',
        onthult: [],
      },
    ],
    navragen: [
      {
        id: 'docenten', wie: 'Docentengroep', tekst: 'Docentengroep: tot hoe laat kan iedereen blijven?',
        antwoord: 'Yilmaz: tot half een. Visser, De Boer en mevrouw Peeters: tot half twaalf. Mevrouw Jansen: tot kwart over elf. Amrani: tot elf uur. Kok: tot half elf.',
        onthult: ['e-volw'],
      },
      {
        id: 'commissie', wie: 'Commissie-app', tekst: 'Commissie-app: wie kan na afloop blijven opruimen?',
        antwoord: 'Vier van ons mogen tot twaalf uur blijven. Twee tot half twaalf. Twee worden om elf uur opgehaald.',
        onthult: ['e-comm'],
      },
      {
        id: 'beveiliger', wie: 'Beveiligingsbureau', tekst: 'Beveiligingsbureau: wat kan een beveiliger doen?',
        antwoord: 'Een beveiliger kan binnen of buiten staan, van half acht tot half twaalf. Dat kost €140. Hij spreekt geen ouders aan namens de school.',
        onthult: ['e-bev'],
      },
      GEDEELD.navragen.raad,
    ],
    documenten: [
      voorwaarden({ opruimen: { t: 'Op zaterdag maakt de schoonmaker van het wijkcentrum schoon. Dat zit in de huur. De huurder stapelt na afloop stoelen en tafels.', onthult: ['f-schoonmaker'] } }),
      {
        id: 'brief', titel: 'Brief van de bewoners', soort: 'mail',
        sub: 'Bewonersvereniging Lindelaan, aan het bestuur van De Schakel',
        regels: [
          { t: 'Geacht bestuur,' },
          { t: 'Na het schoolfeest van vorig jaar stonden tot na half twaalf groepen jongeren in onze straat. Brommers, auto\'s die met draaiende motor wachtten, geschreeuw onder de ramen.' },
          { t: 'Ook dreunde de bas na half elf door tot in onze slaapkamers.' },
          { t: 'Bij een volgende klacht vragen wij u de avondverhuur aan scholen te stoppen.' },
        ],
        onthult: ['b-buren', 'f-ophalen', 'k-bas', 'f-lindelaan'],
      },
      draaiboek([
        'Feest van 19:30 tot 23:00.',
        'Opruimen: Glans Schoonmaak op zaterdag, €220.',
        'Begeleiders: Yilmaz, Visser, Kok, mevrouw Peeters en mevrouw Jansen.',
        'Contactpersoon: meneer Kok.',
        'Ophalen: bij de zij-uitgang, Lindelaan.',
      ]),
      PLATTEGROND,
    ],
    belangen: [
      { id: 'b-buren', label: 'Geen nieuwe klacht van de buren' },
      { id: 'f-ophalen', label: 'Het vertrek gaf de overlast, niet de muziek' },
    ],
    aannames: [
      { id: 'e-volw', label: 'Tot hoe laat de begeleiders konden blijven', relevant: 'altijd' },
      { id: 'e-comm', label: 'Welke commissieleden konden blijven opruimen', relevant: 'ploeg' },
      { id: 'e-bev', label: 'Wat een beveiliger wel en niet kan doen', relevant: 'beveiliger' },
    ],
  };

  /* ---------- Situatie 3: Krappe bezetting (toezicht en EHBO) ---------- */

  const KRAP = {
    id: 'krap',
    titel: 'Krappe bezetting',
    teaser: 'De helft van de docenten is op studiereis.',
    focus: 'ehbo',
    bezoekers: 160,
    budget: 650,
    minEind: '22:30',
    opening: 'Een feest tot elf uur? Dat gaan we niet doen. Vorig jaar gaf het alleen maar gedoe.',
    briefing: ['Nieuw: die week is de helft van de docenten op studiereis.', 'Het budget is lager dan vorig jaar.'],
    incident: true,
    opruimOpties: [
      { id: 'eigen', label: 'Eigen opruimploeg na afloop', prijs: 0, soort: 'ploeg' },
      { id: 'glans', label: 'Glans Schoonmaak, zaterdag 07:00', prijs: 220, soort: 'extern', avond: 'Zaterdag 07:00. Glans maakt de zaal schoon.' },
      { id: 'ruud', label: 'Ruud ruimt op, wij betalen', prijs: 250, soort: 'beheerder' },
    ],
    volwassenen: [
      { id: 'visser', tot: '00:00' },
      { id: 'kok', tot: '00:30' },
      { id: 'deboer', tot: '22:00' },
      { id: 'peeters', tot: '23:30', ehbo: true },
      { id: 'smit', tot: '22:30', ehbo: true },
      { id: 'jansen', tot: '23:15' },
      { id: 'bakker', tot: '23:30' },
    ],
    commissie: ['00:00', '00:00', '00:00', '00:00', '23:00', '23:00', '23:00', '23:00'],
    concept: {
      eind: '23:00', opruimen: 'eigen', ploeg: 6,
      begeleiders: ['visser', 'deboer', 'smit', 'jansen'], contact: 'visser',
      ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false,
    },
    regels: ['contactVanSchool', 'ehbo', 'contactTotAfsluiting', 'toezichtNorm', 'opruimOptie', 'afsluitUiterlijk', 'ophalenVoorkant'],
    bezwaren: {
      contactVanSchool: {
        tekst: 'Wie van school blijft er tot de laatste leerling weg is? Vorig jaar werd er om half twaalf een meisje niet goed, en niemand van school nam de telefoon op.',
        onthult: ['b-incident', 'k-contact'],
      },
      ehbo: {
        tekst: 'En wie heeft er EHBO? Vorig jaar werd er om half twaalf een meisje niet goed. Ik heb tot half een met haar gewacht tot haar vader kwam. Ik ben beheerder, geen hulpverlener.',
        onthult: ['b-incident', 'k-ehbo'],
      },
      ehboWeg: {
        tekst: '{ehbo} heeft EHBO, maar gaat om {tot} weg. Wie heeft er daarna EHBO?',
        onthult: ['k-ehbo'],
      },
    },
    info: {
      'b-incident': { cat: 'belang', tekst: 'Vorig jaar werd om half twaalf een leerling onwel. Niemand van school was er nog. Ruud wachtte tot half een met haar.' },
      'k-ehbo': { cat: 'regel', tekst: 'Ruud wil iemand met EHBO in de zaal, tot de laatste leerling weg is.' },
      'f-bev-geen-contact': { cat: 'feit', tekst: 'Een beveiliger telt mee voor het toezicht, maar is geen contactpersoon van school.' },
      'f-niet-tijd': { cat: 'feit', tekst: 'Ook om tien uur kan er iets gebeuren. Het gaat Ruud om wie er dan is.' },
      'f-niet-geld': { cat: 'feit', tekst: 'Met geld koop je geen docent, zegt Ruud.' },
      'e-volw': { cat: 'eigen', tekst: 'Je weet tot hoe laat de begeleiders kunnen blijven. Yilmaz en Amrani zijn op studiereis.' },
      'e-comm': { cat: 'eigen', tekst: 'Vier commissieleden kunnen tot 00:00 blijven, vier tot 23:00.' },
      'e-ehbo': { cat: 'eigen', tekst: 'Mevrouw Peeters en meneer Smit hebben een EHBO-diploma.' },
    },
    vragen: [
      {
        id: 'waarom', groep: 'waarom', tekst: 'Waarom niet tot elf uur?',
        antwoord: 'Omdat ik vorig jaar om half twaalf alleen stond met een leerling die niet goed werd.',
        onthult: ['b-incident'],
      },
      {
        id: 'vorigjaar', groep: 'waarom', tekst: 'Wat ging er vorig jaar precies mis?',
        antwoord: 'Om half twaalf werd er een meisje niet goed, buiten bij de fietsen. Niemand van school was er nog. Ik had geen telefoonnummers en wist niet wat ik moest doen. Ik heb tot half een met haar gewacht tot haar vader kwam.',
        onthult: ['b-incident'],
      },
      {
        id: 'nodig', groep: 'waarom', tekst: 'Wat had u op dat moment nodig gehad?', wanneer: ['b-incident'],
        antwoord: 'Iemand van school, met de telefoonnummers van de ouders. En iemand die EHBO kan. Ik ben beheerder, geen hulpverlener.',
        onthult: ['k-contact', 'k-ehbo'],
      },
      {
        id: 'tienuur', groep: 'voorstel', tekst: 'Als we om tien uur stoppen, is het dan geregeld?',
        antwoord: 'Om tien uur kan er net zo goed iemand onwel worden. Het gaat erom wie er dan is.',
        onthult: ['f-niet-tijd'],
      },
      {
        id: 'betalen', groep: 'voorstel', tekst: 'We kunnen extra betalen voor het laatste uur.',
        antwoord: 'Een extra half uur is zestig euro, dat staat in de voorwaarden. Maar met geld koop je geen docent.',
        onthult: ['k-kosten', 'f-niet-geld'],
      },
      {
        id: 'beveiliger', groep: 'voorstel', tekst: 'Telt een beveiliger mee als begeleider?',
        antwoord: 'Voor het toezicht wel, dat staat in de voorwaarden. Maar een beveiliger is niet van school en kent de leerlingen niet.',
        onthult: ['k-norm', 'f-bev-geen-contact'],
      },
      GEDEELD.vragen.opruimwerk,
      GEDEELD.vragen.hoelaat,
      {
        id: 'belofte', groep: 'persoon', soort: 'belofte', tekst: 'Dit jaar is een andere commissie. Wij letten echt beter op.',
        antwoord: 'Opletten is mooi. Maar als er iemand onwel wordt, wil ik weten wie er dan is.',
        onthult: [],
      },
      {
        id: 'streng', groep: 'persoon', soort: 'persoon', tekst: 'Andere zalen zijn een stuk soepeler.',
        antwoord: 'Dan moet je het daar vragen.',
        onthult: [],
      },
    ],
    navragen: [
      {
        id: 'docenten', wie: 'Docentengroep', tekst: 'Docentengroep: tot hoe laat kan iedereen blijven?',
        antwoord: 'Yilmaz en Amrani zijn mee op studiereis. Kok: tot half een. Visser: tot twaalf uur. Mevrouw Peeters en meneer Bakker: tot half twaalf. Mevrouw Jansen: tot kwart over elf. Meneer Smit: tot half elf. De Boer: tot tien uur, hij vertrekt zaterdag vroeg naar de studiereis.',
        onthult: ['e-volw'],
      },
      {
        id: 'ehbo', wie: 'Docentengroep', tekst: 'Docentengroep: wie heeft er een EHBO-diploma?',
        antwoord: 'Mevrouw Peeters en meneer Smit.',
        onthult: ['e-ehbo'],
      },
      {
        id: 'commissie', wie: 'Commissie-app', tekst: 'Commissie-app: wie kan na afloop blijven opruimen?',
        antwoord: 'Vier van ons mogen tot twaalf uur blijven, hun ouders halen ze op. De andere vier worden om elf uur opgehaald.',
        onthult: ['e-comm'],
      },
      GEDEELD.navragen.raad,
    ],
    documenten: [
      voorwaarden({}),
      {
        id: 'melding', titel: 'Melding van vorig jaar', soort: 'mail',
        sub: 'Logboek van de beheerder',
        regels: [
          { t: '23:35. Leerling onwel bij de fietsenstalling.' },
          { t: 'Geen begeleiding van school meer aanwezig. School telefonisch niet bereikbaar.' },
          { t: '00:30. Leerling opgehaald door vader.' },
          { t: 'Afspraak voor volgend jaar: iemand van school tot het einde, en iemand met EHBO.' },
        ],
        onthult: ['b-incident', 'k-ehbo', 'k-contact'],
      },
      draaiboek([
        'Feest van 19:30 tot 23:00.',
        'Opruimen: zes commissieleden na afloop.',
        'Begeleiders: Visser, De Boer, meneer Smit en mevrouw Jansen.',
        'Contactpersoon: mevrouw Visser.',
        'Ophalen: aan de voorkant, Marktweg.',
      ]),
      PLATTEGROND,
    ],
    belangen: [
      { id: 'b-incident', label: 'Niet alleen staan als er iets misgaat' },
      { id: 'k-ehbo', label: 'Iemand met EHBO tot de laatste leerling weg is' },
    ],
    aannames: [
      { id: 'e-volw', label: 'Tot hoe laat de begeleiders konden blijven', relevant: 'altijd' },
      { id: 'e-comm', label: 'Welke commissieleden konden blijven opruimen', relevant: 'ploeg' },
    ],
  };

  /* ---------- Situatie 4: Nieuwe regels (geen uitvoerbaar akkoord) ---------- */

  const REGELS = {
    id: 'regels',
    titel: 'Nieuwe regels',
    teaser: 'Sinds de zomer is er iets veranderd.',
    focus: 'vergunning',
    haalbaar: false,       // deze situatie draait om het herkennen van een onhaalbaar akkoord
    bezoekers: 160,
    budget: 800,
    minEind: '22:30',
    eindMax: '22:00',
    bus: '23:15',
    opening: 'Een feest tot elf uur? Dat gaan we niet doen. Vorig jaar gaf het alleen maar gedoe.',
    briefing: ['Ruim honderd leerlingen gaan met de feestbus naar de dorpen.'],
    opruimOpties: [
      { id: 'eigen', label: 'Eigen opruimploeg na afloop', prijs: 0, soort: 'ploeg' },
      { id: 'glans', label: 'Glans Schoonmaak, zaterdag 07:00', prijs: 220, soort: 'extern', avond: 'Zaterdag 07:00. Glans maakt de zaal schoon.' },
      { id: 'ruud', label: 'Ruud ruimt op, wij betalen', prijs: 250, soort: 'beheerder' },
    ],
    volwassenen: [
      { id: 'yilmaz', tot: '00:30' },
      { id: 'visser', tot: '23:30' },
      { id: 'amrani', tot: '23:30' },
      { id: 'kok', tot: '23:00' },
      { id: 'peeters', tot: '23:15' },
      { id: 'deboer', tot: '22:30' },
    ],
    commissie: ['00:00', '00:00', '00:00', '23:30', '23:30', '23:30', '23:00', '23:00'],
    concept: {
      eind: '23:00', opruimen: 'eigen', ploeg: 6,
      begeleiders: ['yilmaz', 'visser', 'amrani', 'peeters'], contact: 'yilmaz',
      ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false,
    },
    regels: ['eindtijdMax', 'opruimOptie', 'afsluitUiterlijk', 'contactVanSchool', 'contactTotAfsluiting', 'toezichtNorm', 'ophalenVoorkant'],
    bezwaren: {
      eindtijdMax: {
        tekst: 'Na tienen mag hier niets meer. Sinds deze zomer heeft de gemeente onze avondvergunning ingekort, na de klachten van vorig jaar. Daar kan ik niks aan veranderen, ook al zou ik willen.',
        onthult: ['k-vergunning'],
      },
    },
    info: {
      'k-vergunning': { cat: 'belang', tekst: 'Sinds de zomer mogen er in De Schakel na 22:00 geen feesten meer zijn. Zo staat het in de vergunning van de gemeente.' },
      'f-tien-ok': { cat: 'feit', tekst: 'Bij een eindtijd van 22:00 wil Ruud wel tekenen.' },
      'f-geen-ontheffing': { cat: 'feit', tekst: 'Een uitzondering aanvragen duurt acht weken. Het feest is over drie weken.' },
      'f-alternatief': { cat: 'feit', tekst: 'In Sporthal De Brug mag het tot 23:30. Daar wonen geen buren naast.' },
      'f-niet-geld': { cat: 'feit', tekst: 'Dit gaat niet om geld. Om tien uur is het afgelopen.' },
      'e-bus': { cat: 'eigen', tekst: 'Ruim honderd leerlingen gaan met de feestbus van 23:15 naar huis.' },
      'e-bus-hard': { cat: 'eigen', tekst: 'De feestbus kan niet eerder: vóór 23:15 is er geen chauffeur.' },
      'e-brug': { cat: 'eigen', tekst: 'De Brug is vrijdag vrij, tot 23:30, voor €690 inclusief schoonmaak.' },
      'e-raad': { cat: 'eigen', tekst: 'De leerlingenraad vindt 22:00 alleen goed als iedereen dan ook thuiskomt.' },
      'e-comm': { cat: 'eigen', tekst: 'Drie commissieleden kunnen tot 00:00 blijven, drie tot 23:30 en twee tot 23:00.' },
    },
    vragen: [
      {
        id: 'waarom', groep: 'waarom', tekst: 'Waarom niet tot elf uur?',
        antwoord: 'Omdat het niet mag. Sinds deze zomer heeft de gemeente onze avondvergunning ingekort: om tien uur is het afgelopen. Daar kan ik niks aan doen, ook als ik zou willen.',
        onthult: ['k-vergunning'],
      },
      {
        id: 'vorigjaar', groep: 'waarom', tekst: 'Wat ging er vorig jaar precies mis?',
        antwoord: 'Te veel klachten uit de buurt, bij meer zalen dan alleen de onze. De gemeente heeft het voor de hele straat geregeld: na tienen geen feesten meer.',
        onthult: ['k-vergunning'],
      },
      {
        id: 'ontheffing', groep: 'waarom', tekst: 'Kunnen we een uitzondering aanvragen?', wanneer: ['k-vergunning'],
        antwoord: 'Bij de gemeente? Dat duurt acht weken. Jullie feest is over drie weken.',
        onthult: ['f-geen-ontheffing'],
      },
      {
        id: 'tienuur', groep: 'voorstel', tekst: 'Als we om tien uur stoppen, is het dan geregeld?',
        antwoord: 'Dan kunnen we zaken doen. Opruimen en afsluiten regelen we gewoon zoals in de voorwaarden.',
        onthult: ['f-tien-ok'],
      },
      {
        id: 'betalen', groep: 'voorstel', tekst: 'We kunnen extra betalen voor het laatste uur.',
        antwoord: 'Dit gaat niet om geld. Om tien uur is het afgelopen, wat je ook betaalt.',
        onthult: ['f-niet-geld', 'k-vergunning'],
      },
      {
        id: 'andere', groep: 'voorstel', tekst: 'Weet u een zaal waar het wel later mag?', wanneer: ['k-vergunning'],
        antwoord: 'Sporthal De Brug, aan de rand van het dorp. Daar mag het tot half twaalf, er wonen geen buren naast. Duurder, maar dan heb je wel je feest.',
        onthult: ['f-alternatief'],
      },
      GEDEELD.vragen.hoelaat,
      GEDEELD.vragen.afsluiten,
      {
        id: 'belofte', groep: 'persoon', soort: 'belofte', tekst: 'Dit jaar is een andere commissie. Wij letten echt beter op.',
        antwoord: 'Het ligt niet aan jullie. Ik mag het gewoon niet doen.',
        onthult: [],
      },
      {
        id: 'streng', groep: 'persoon', soort: 'persoon', tekst: 'Andere zalen zijn een stuk soepeler.',
        antwoord: 'Dan moet je het daar vragen. Als het aan mij lag, was het ook anders.',
        onthult: [],
      },
    ],
    navragen: [
      {
        id: 'raad', wie: 'Leerlingenraad', tekst: 'Leerlingenraad: kan het feest ook om tien uur stoppen?',
        antwoord: 'Alleen als iedereen dan ook thuiskomt. Ruim honderd leerlingen gaan met de feestbus van kwart over elf naar de dorpen.',
        onthult: ['e-raad', 'e-bus'],
      },
      {
        id: 'bus', wie: 'Busbedrijf', tekst: 'Busbedrijf: kan de feestbus eerder rijden?',
        antwoord: 'Nee. Onze bussen rijden eerst de avondlijn. Vóór kwart over elf hebben we geen chauffeur vrij.',
        onthult: ['e-bus', 'e-bus-hard'],
      },
      {
        id: 'brug', wie: 'Sporthal De Brug', tekst: 'Sporthal De Brug: is vrijdag nog vrij?', wanneer: ['f-alternatief'],
        antwoord: 'Ja, vrijdag is nog vrij. Tot half twaalf, voor €690 inclusief schoonmaak.',
        onthult: ['e-brug'],
      },
      {
        id: 'docenten', wie: 'Docentengroep', tekst: 'Docentengroep: tot hoe laat kan iedereen blijven?',
        antwoord: 'Yilmaz: tot half een. Visser en Amrani: tot half twaalf. Mevrouw Peeters: tot kwart over elf. Kok: tot elf uur. De Boer: tot half elf.',
        onthult: ['e-volw'],
      },
    ],
    documenten: [
      voorwaarden({ vergunning: { t: 'Sinds 1 juli eindigen activiteiten uiterlijk om 22:00. Dit volgt uit de avondvergunning van de gemeente.', onthult: ['k-vergunning'] } }),
      draaiboek([
        'Feest van 19:30 tot 23:00.',
        'Feestbus naar de dorpen: vertrek 23:15 bij De Schakel.',
        'Opruimen: zes commissieleden na afloop.',
        'Begeleiders: Yilmaz, Visser, Amrani en mevrouw Peeters.',
        'Contactpersoon: mevrouw Yilmaz.',
      ]),
      {
        id: 'folder', titel: 'Folder Sporthal De Brug', soort: 'lijst',
        sub: 'Lag nog in de map van de commissie',
        regels: [
          { t: 'Feesten en partijen tot 23:30.' },
          { t: 'Huur inclusief schoonmaak.' },
          { t: 'Aan de rand van het dorp, met eigen parkeerplaats.' },
        ],
        voet: 'Geen prijs vermeld.',
        onthult: ['f-alternatief'],
      },
      PLATTEGROND,
    ],
    belangen: [
      { id: 'k-vergunning', label: 'De vergunning: om 22:00 is het afgelopen' },
      { id: 'e-bus', label: 'Jullie kant: de feestbus van 23:15' },
    ],
    aannames: [
      { id: 'e-bus-hard', label: 'Of de feestbus eerder kon', relevant: 'altijd' },
      { id: 'e-volw', label: 'Tot hoe laat de begeleiders konden blijven', relevant: 'akkoord' },
    ],
  };

  /* Standaard bezwaren: gelden in elke situatie, tenzij de situatie zelf een tekst geeft */
  const STANDAARD_BEZWAREN = {
    eindtijdMax: { tekst: 'Na {max} mag hier niets meer.', onthult: [] },
    opruimOptie: { tekst: 'Zo is het opruimen niet geregeld.', onthult: [] },
    afsluitUiterlijk: {
      tekst: 'Met {n} man is het opruimen {duur} minuten werk na {zaalLeeg}. Dan sluit ik om {afsluit} af. Om twaalf uur gaat hier de deur op slot.',
      onthult: ['k-sluit', 'k-manwerk'],
    },
    afsluitVertrekkers: {
      tekst: 'Je zet {n} opruimers op papier, maar {weg} van hen gaan eerder weg. Dan ben je pas om {klaar} klaar en sluit ik om {afsluit} af. Om twaalf uur gaat hier de deur op slot.',
      onthult: ['k-sluit'],
    },
    afsluitBeheerder: {
      tekst: 'Als ik alleen opruim, ben ik tot {klaar} bezig. Om twaalf uur gaat hier de deur op slot.',
      onthult: ['k-sluit'],
    },
    contactVanSchool: {
      tekst: 'En wie van school blijft er tot ik afsluit? Iemand van school loopt aan het eind met mij de ronde. Dat staat in de voorwaarden.',
      onthult: ['k-contact'],
    },
    contactOuder: {
      tekst: '{contact} is een ouder. Ik wil iemand van school die leerlingen kan aanspreken en ouders kan bellen. Dat staat ook in de voorwaarden.',
      onthult: ['k-contact'],
    },
    contactTotAfsluiting: {
      tekst: '{contact} gaat om {tot} naar huis. Wie loopt er om {afsluit} met mij de ronde?',
      onthult: ['k-contact'],
    },
    toezichtNorm: {
      tekst: 'Ik tel {telling} begeleiders voor {bezoekers} leerlingen. Volgens de voorwaarden moeten het er {norm} zijn, tot de laatste leerling weg is.',
      onthult: ['k-norm'],
    },
    toezichtNormBekend: {
      tekst: 'Om {zaalLeeg} zijn er nog {telling} begeleiders over voor {bezoekers} leerlingen. Volgens de voorwaarden moeten het er {norm} zijn.',
      onthult: ['k-norm'],
    },
    ophalenVoorkant: {
      tekst: 'Na tienen gaat niemand via de Lindelaan naar buiten. Dat is de afspraak met de bewoners.',
      onthult: ['k-voorkant', 'f-lindelaan'],
    },
    buitenpost: { tekst: 'Wie staat er buiten bij de uitgang?', onthult: [] },
    buitenpostWeg: { tekst: '{buiten} gaat om {tot} weg. Wie staat er daarna buiten?', onthult: [] },
    geluidNa: { tekst: 'Na {na} moet de bas omlaag.', onthult: [] },
    ehbo: { tekst: 'Wie heeft er EHBO?', onthult: [] },
    ehboWeg: { tekst: '{ehbo} gaat om {tot} weg. Wie heeft er daarna EHBO?', onthult: [] },
  };

  const SCENARIOS = [VORIGJAAR, GROTER, KRAP, REGELS];

  /* Gedeelde informatie samenvoegen: een situatie mag een tekst overschrijven */
  SCENARIOS.forEach((s) => {
    s.info = Object.assign({}, GEDEELD.info, s.info);
    s.bezwaren = Object.assign({}, STANDAARD_BEZWAREN, s.bezwaren);
  });

  root.SF_DATA = { BASIS, PERSONEN, SCENARIOS };
})(typeof window !== 'undefined' ? window : globalThis);
