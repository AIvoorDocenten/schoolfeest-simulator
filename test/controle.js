/*
  Controle van de spellogica, zonder browser.
  Draai met:  node test/controle.js

  Rekent per situatie alle mogelijke voorstellen door en controleert:
  - haalbare situaties hebben meerdere, inhoudelijk verschillende uitvoerbare akkoorden
  - de onhaalbare situatie heeft er geen enkele
  - met volledige kennis oordeelt Ruud hetzelfde als de avond (op zijn eigen voorwaarden)
  - zonder navragen tekent Ruud soms een akkoord dat op de avond vastloopt (de aannamevalkuil)
  - het plan van vorig jaar wordt in elke situatie afgewezen
  - alleen de duurste keuzes of alleen 22:00 leveren geen akkoord op
*/
'use strict';
require('../data/scenarios.js');
require('../js/engine.js');
const { SF_DATA: D, SF_ENGINE: E } = globalThis;

let fouten = 0;
const check = (ok, msg) => { if (!ok) { fouten++; console.log('  FOUT: ' + msg); } else console.log('  ok: ' + msg); };

function deelverzamelingen(arr) {
  const out = [];
  for (let m = 0; m < 1 << arr.length; m++) out.push(arr.filter((_, i) => m & (1 << i)));
  return out;
}

function* alleVoorstellen(scn) {
  const mensen = scn.volwassenen.map((p) => p.id);
  const subsets = deelverzamelingen(mensen);
  for (const eind of D.BASIS.eindtijden)
    for (const opt of scn.opruimOpties)
      for (const ploeg of opt.soort === 'ploeg' ? [2, 3, 4, 5, 6, 7, 8] : [4])
        for (const begeleiders of subsets)
          for (const contact of [''].concat(begeleiders))
            for (const beveiliger of [false, true])
              for (const buiten of [''].concat(begeleiders, beveiliger ? ['beveiliger'] : []))
                for (const ophalen of ['voor', 'achter'])
                  for (const geluid of ['normaal', 'zacht'])
                    yield { eind, opruimen: opt.id, ploeg, begeleiders, contact, beveiliger, buiten, ophalen, geluid };
}

const ALLES = { 'e-volw': { via: 'test' }, 'e-comm': { via: 'test' }, 'e-ehbo': { via: 'test' } };

for (const scn of D.SCENARIOS) {
  console.log('\n== ' + scn.titel + ' (' + scn.id + ')');
  let totaal = 0;
  let oplossingen = 0;
  const varianten = new Set();
  let inconsistent = 0;
  let valkuilen = 0;
  const valkuilVoorbeeld = [];
  const eindtijden = new Set();

  for (const v of alleVoorstellen(scn)) {
    totaal++;
    const r = E.ruudReactie(scn, v, ALLES);
    const w = E.toetsWereld(scn, v);
    const ruudRegelsWereld = w.res.filter((x) => scn.regels.includes(x.regel)).every((x) => x.ok);
    if (r.akkoord !== ruudRegelsWereld) inconsistent++;
    if (r.akkoord && w.ok) {
      oplossingen++;
      varianten.add([v.eind, v.opruimen, v.opruimen === 'eigen' ? v.ploeg : '-', v.beveiliger ? 'bev' : '', v.contact].join(' '));
      eindtijden.add(v.eind);
    }
    // Valkuil: de speler weet wie EHBO heeft, maar vroeg niet na tot hoe laat mensen kunnen blijven.
    // Ruud tekent dan op aannames. Telt alleen als de avond vastloopt op iets wat Ruud aannam
    // (in de onhaalbare situatie: op de bus of de eigen ondergrens).
    const blind = E.ruudReactie(scn, v, { 'e-ehbo': { via: 'test' } });
    const relevanteFout = scn.haalbaar === false
      ? w.res.some((x) => !x.ok && (x.regel === 'bus' || x.regel === 'mandaat'))
      : w.res.some((x) => !x.ok && scn.regels.includes(x.regel)) && w.res.filter((x) => !scn.regels.includes(x.regel)).every((x) => x.ok);
    if (blind.akkoord && relevanteFout) {
      valkuilen++;
      if (valkuilVoorbeeld.length < 2 && (v.eind !== '22:00' || scn.haalbaar === false)) valkuilVoorbeeld.push(v);
    }
  }

  console.log('  voorstellen doorgerekend: ' + totaal);
  console.log('  uitvoerbare akkoorden: ' + oplossingen + ' (' + varianten.size + ' verschillende kernkeuzes, eindtijden: ' + [...eindtijden].join(', ') + ')');
  if (scn.haalbaar === false) {
    check(oplossingen === 0, 'onhaalbare situatie heeft geen uitvoerbaar akkoord');
  } else {
    check(varianten.size >= 3, 'meerdere verschillende uitvoerbare routes');
  }
  check(inconsistent === 0, 'Ruud met volledige kennis = de avond op zijn voorwaarden (' + inconsistent + ' afwijkingen)');
  check(valkuilen > 0, 'aannamevalkuil bestaat: Ruud tekent blind, avond loopt vast (' + valkuilen + 'x)');

  const concept = E.ruudReactie(scn, scn.concept, {});
  check(!concept.akkoord, 'plan van vorig jaar wordt afgewezen: "' + concept.tekst.slice(0, 70) + '..."');

  // Alleen de duurste keuzes
  const duur = {
    eind: '23:00', opruimen: scn.opruimOpties.slice().sort((a, b) => b.prijs - a.prijs)[0].id, ploeg: 8,
    begeleiders: scn.volwassenen.map((p) => p.id), contact: scn.volwassenen.find((p) => D.PERSONEN[p.id].school).id,
    beveiliger: true, buiten: 'beveiliger', ophalen: 'voor', geluid: 'zacht',
  };
  const duurW = E.toetsWereld(scn, duur);
  const duurR = E.ruudReactie(scn, duur, ALLES);
  check(!(duurR.akkoord && duurW.ok), 'alleen de duurste keuzes leveren geen uitvoerbaar akkoord op');

  // Toegeven op de eindtijd (22:00) is nooit genoeg
  let tienOk = 0;
  for (const v of alleVoorstellen(scn)) {
    if (v.eind !== '22:00') continue;
    if (E.ruudReactie(scn, v, ALLES).akkoord && E.toetsWereld(scn, v).ok) tienOk++;
  }
  check(tienOk === 0, 'toegeven tot 22:00 levert geen uitvoerbaar akkoord op (eigen ondergrens)');

  // Kosten rekenen consistent
  const c = E.bereken(scn, { eind: '23:00', opruimen: 'glans', beveiliger: true, begeleiders: [] }, E.zicht({}, true));
  const verwacht = 450 + 120 + (scn.opruimOpties.find((o) => o.id === 'glans') ? 220 : 0) + 140;
  check(c.totaal === verwacht, 'kassabon telt op tot ' + c.totaal + ' (verwacht ' + verwacht + ')');

  // Concrete routes uit de demonstratie
  if (scn.id === 'vorigjaar') {
    const snel = { eind: '23:00', opruimen: 'eigen', ploeg: 8, begeleiders: ['yilmaz', 'visser', 'amrani', 'peeters'], contact: 'yilmaz', ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false };
    const r1 = E.ruudReactie(scn, snel, {});
    check(r1.akkoord && !E.toetsWereld(scn, snel).ok, '23:00 met acht opruimers: Ruud tekent blind, avond loopt vast');
    const r2 = E.ruudReactie(scn, snel, { 'e-comm': {} });
    check(!r2.akkoord, 'na navragen in de commissie wijst Ruud datzelfde voorstel af: "' + r2.tekst.slice(0, 60) + '..."');
    const conceptAangepast = Object.assign({}, scn.concept, { opruimen: 'glans', ophalen: 'voor' });
    check(E.ruudReactie(scn, conceptAangepast, {}).akkoord && !E.toetsWereld(scn, conceptAangepast).ok, 'plan van vorig jaar met Glans en voorkant: getekend, maar De Boer en Kok vertrekken te vroeg');
    const demo = { eind: '22:30', opruimen: 'eigen', ploeg: 4, begeleiders: ['yilmaz', 'visser', 'amrani', 'peeters'], contact: 'yilmaz', ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false };
    check(E.ruudReactie(scn, demo, ALLES).akkoord && E.toetsWereld(scn, demo).ok, 'demonstratieroute 22:30, vier opruimers, Yilmaz: uitvoerbaar');
    const glans = Object.assign({}, demo, { eind: '23:00', opruimen: 'glans' });
    check(E.ruudReactie(scn, glans, ALLES).akkoord && E.toetsWereld(scn, glans).ok, 'andere route 23:00 met Glans: uitvoerbaar (€790 van €800)');
  }
  if (scn.id === 'groter') {
    const a = { eind: '23:00', opruimen: 'schoonmaker', begeleiders: ['yilmaz', 'visser', 'deboer', 'peeters', 'jansen'], contact: 'visser', beveiliger: true, buiten: 'beveiliger', ophalen: 'voor', geluid: 'zacht' };
    check(E.ruudReactie(scn, a, ALLES).akkoord && E.toetsWereld(scn, a).ok, 'route 23:00 met beveiliger buiten en bas omlaag: uitvoerbaar');
    const b = { eind: '22:30', opruimen: 'schoonmaker', begeleiders: ['yilmaz', 'visser', 'deboer', 'peeters', 'jansen', 'amrani'], contact: 'yilmaz', beveiliger: false, buiten: 'amrani', ophalen: 'voor', geluid: 'normaal' };
    check(E.ruudReactie(scn, b, ALLES).akkoord && E.toetsWereld(scn, b).ok, 'route 22:30 met eigen buitenpost, zonder beveiliger: uitvoerbaar');
    const kopie = { eind: '22:30', opruimen: 'eigen', ploeg: 4, begeleiders: ['yilmaz', 'visser', 'amrani', 'peeters'], contact: 'yilmaz', ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false };
    check(!E.ruudReactie(scn, kopie, ALLES).akkoord, 'de geslaagde route uit "Vorig jaar" werkt hier niet vanzelf');
  }
  if (scn.id === 'krap') {
    const a = { eind: '22:30', opruimen: 'eigen', ploeg: 4, begeleiders: ['visser', 'kok', 'peeters', 'jansen'], contact: 'kok', ophalen: 'voor', buiten: '', geluid: 'normaal', beveiliger: false };
    check(E.ruudReactie(scn, a, ALLES).akkoord && E.toetsWereld(scn, a).ok, 'route 22:30, vier opruimers, Kok, EHBO Peeters: uitvoerbaar');
    const smit = Object.assign({}, a, { begeleiders: ['visser', 'kok', 'smit', 'jansen', 'bakker'] });
    check(E.ruudReactie(scn, smit, { 'e-ehbo': {} }).akkoord && !E.toetsWereld(scn, smit).ok, 'EHBO Smit zonder navragen van tijden: getekend, maar Smit is om 22:30 weg');
  }

  if (valkuilVoorbeeld[0]) {
    const av = E.avond(scn, valkuilVoorbeeld[0]);
    const eerste = av.events.find((e) => e.status === 'mis');
    console.log('  voorbeeld valkuil: ' + JSON.stringify(valkuilVoorbeeld[0]));
    console.log('    avond loopt vast: ' + eerste.label + ' ' + eerste.tekst);
  }
}

console.log('\n' + (fouten ? fouten + ' fout(en)' : 'Alles klopt.'));
process.exit(fouten ? 1 : 0);
