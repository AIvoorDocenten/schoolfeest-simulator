/*
  Rekenkern van "Krijg het schoolfeest rond".
  Geen DOM, geen opslag: alleen het toestandsmodel.

  Kernidee: er zijn twee blikken op hetzelfde voorstel.
  - Ruud kijkt naar wat er op papier staat. Wat de speler niet heeft nagevraagd,
    neemt hij aan (bijvoorbeeld dat een begeleider blijft tot het einde).
  - De avond zelf kijkt naar de werkelijkheid: echte vertrektijden, echt budget.
  Een getekend akkoord is pas uitvoerbaar als de avond klopt.
*/
(function (root) {
  'use strict';

  const DATA = root.SF_DATA;
  const { BASIS, PERSONEN } = DATA;

  /* ---------- Tijd ---------- */

  function tijd(s) {
    const [h, m] = String(s).split(':').map(Number);
    return (h < 12 ? h + 24 : h) * 60 + m;
  }
  function fmt(min) {
    if (!isFinite(min)) return '?';
    const h = Math.floor(min / 60) % 24;
    const m = min % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  const ceil5 = (x) => Math.ceil(x / 5) * 5;

  /* ---------- Hulpjes ---------- */

  function scenario(id) {
    return DATA.SCENARIOS.find((s) => s.id === id) || DATA.SCENARIOS[0];
  }
  function persoon(scn, id) {
    if (id === 'beveiliger') return { id, naam: 'De beveiliger', kort: 'beveiliger', rol: 'beveiliger', school: false, tot: BASIS.beveiliger.tot };
    const p = scn.volwassenen.find((x) => x.id === id);
    return p ? Object.assign({ id }, PERSONEN[id], p) : null;
  }
  function klein(naam) {
    return naam.charAt(0).toLowerCase() + naam.slice(1);
  }
  function lijst(items) {
    if (items.length <= 1) return items.join('');
    return items.slice(0, -1).join(', ') + ' en ' + items[items.length - 1];
  }
  function vul(tekst, vars) {
    return tekst.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined ? vars[k] : '{' + k + '}'));
  }
  function eur(n) {
    return '€' + n.toLocaleString('nl-NL');
  }
  function telwoord(n) {
    return ['nul', 'één', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien'][n] || String(n);
  }

  /* ---------- Wat weet wie? ---------- */

  function zicht(kennis, wereld) {
    const k = kennis || {};
    return {
      wereld: !!wereld,
      volw: !!wereld || !!k['e-volw'],
      comm: !!wereld || !!k['e-comm'],
      ehbo: !!wereld || !!k['e-ehbo'],
    };
  }

  function totVan(scn, id, z) {
    if (id === 'beveiliger') return tijd(BASIS.beveiliger.tot);
    const p = persoon(scn, id);
    if (!p) return -Infinity;
    return z.volw ? tijd(p.tot) : Infinity;
  }

  /* ---------- Voorstel netjes maken ---------- */

  function schoon(scn, v) {
    const out = Object.assign({}, scn.concept, v || {});
    out.begeleiders = (out.begeleiders || []).filter((id) => persoon(scn, id));
    if (!scn.opruimOpties.some((o) => o.id === out.opruimen)) out.opruimen = scn.opruimOpties[0].id;
    out.ploeg = Math.max(BASIS.ploegMin, Math.min(BASIS.ploegMax, Number(out.ploeg) || BASIS.ploegMin));
    if (out.contact && !out.begeleiders.includes(out.contact)) out.contact = '';
    const buitenMag = out.buiten === 'beveiliger' ? out.beveiliger : out.begeleiders.includes(out.buiten);
    if (!buitenMag) out.buiten = '';
    if (!BASIS.eindtijden.includes(out.eind)) out.eind = BASIS.eindtijden[BASIS.eindtijden.length - 1];
    return out;
  }

  /* ---------- Doorrekenen ---------- */

  function opruimSimulatie(scn, start, n, z) {
    if (!z.comm) {
      return { klaar: start + ceil5(BASIS.manwerk / n), team: [], vertrekkers: [] };
    }
    const team = scn.commissie.map(tijd).sort((a, b) => b - a).slice(0, n);
    let rest = BASIS.manwerk;
    let t = start;
    let guard = 0;
    while (rest > 0 && guard++ < 1000) {
      const werkers = team.filter((x) => x > t).length;
      rest -= werkers > 0 ? werkers : 1; // als iedereen weg is, maakt Ruud het alleen af
      t += 1;
    }
    const klaar = ceil5(t);
    return { klaar, team, vertrekkers: team.filter((x) => x < klaar) };
  }

  function bereken(scn, voorstel, z) {
    const v = schoon(scn, voorstel);
    const eind = tijd(v.eind);
    const zaalLeeg = eind + BASIS.leegloop;
    const opt = scn.opruimOpties.find((o) => o.id === v.opruimen);
    let klaar = null;
    let team = [];
    let vertrekkers = [];
    if (opt.soort === 'ploeg') {
      const sim = opruimSimulatie(scn, zaalLeeg, v.ploeg, z);
      klaar = sim.klaar; team = sim.team; vertrekkers = sim.vertrekkers;
    } else if (opt.soort === 'beheerder') {
      klaar = zaalLeeg + BASIS.manwerk;
    }
    const afsluit = (klaar !== null ? klaar : zaalLeeg) + BASIS.ronde;

    const extraHalf = Math.max(0, (eind - tijd(BASIS.huurBasisTot)) / 30);
    const kosten = [{ label: 'Zaalhuur tot 22:00', bedrag: BASIS.huurBasis }];
    if (extraHalf > 0) kosten.push({ label: 'Extra tijd tot ' + v.eind, bedrag: extraHalf * BASIS.perHalfUur });
    if (opt.prijs) kosten.push({ label: opt.label, bedrag: opt.prijs });
    if (v.beveiliger) kosten.push({ label: 'Beveiliger', bedrag: BASIS.beveiliger.prijs });
    const totaal = kosten.reduce((s, k) => s + k.bedrag, 0);

    const binnen = v.begeleiders.filter((id) => id !== v.buiten);
    if (v.beveiliger && v.buiten !== 'beveiliger') binnen.push('beveiliger');
    const telling = binnen.filter((id) => totVan(scn, id, z) >= zaalLeeg).length;
    const norm = Math.ceil(scn.bezoekers / BASIS.perBegeleider);

    return {
      v, eind, zaalLeeg, opt, n: v.ploeg, klaar, afsluit, team, vertrekkers,
      duur: klaar !== null ? klaar - zaalLeeg : 0,
      kosten, totaal, budget: scn.budget, binnen, telling, norm,
    };
  }

  /* ---------- Voorwaarden ---------- */

  const OK = { ok: true };
  const mis = (key, vars) => ({ ok: false, key, vars: vars || {} });

  const REGELS = {
    eindtijdMax(scn, v, z, c) {
      if (!scn.eindMax) return OK;
      return c.eind <= tijd(scn.eindMax) ? OK : mis('eindtijdMax', { max: scn.eindMax });
    },
    opruimOptie(scn, v, z, c) {
      return c.opt.ruudWeigert ? mis('opruimOptie') : OK;
    },
    afsluitUiterlijk(scn, v, z, c) {
      if (c.afsluit <= tijd(BASIS.sluitUiterlijk)) return OK;
      if (c.opt.soort === 'beheerder') return mis('afsluitBeheerder', { klaar: fmt(c.klaar), afsluit: fmt(c.afsluit) });
      if (c.vertrekkers.length) {
        return mis('afsluitVertrekkers', { n: v.ploeg, weg: telwoord(c.vertrekkers.length), klaar: fmt(c.klaar), afsluit: fmt(c.afsluit) });
      }
      return mis('afsluitUiterlijk', { n: telwoord(v.ploeg), duur: c.duur, zaalLeeg: fmt(c.zaalLeeg), afsluit: fmt(c.afsluit) });
    },
    contactVanSchool(scn, v) {
      const p = v.contact ? persoon(scn, v.contact) : null;
      if (!p) return mis('contactVanSchool');
      if (!p.school) return mis('contactOuder', { contact: p.naam });
      return OK;
    },
    contactTotAfsluiting(scn, v, z, c) {
      const p = v.contact ? persoon(scn, v.contact) : null;
      if (!p) return mis('contactVanSchool');
      const t = totVan(scn, p.id, z);
      return t >= c.afsluit ? OK : mis('contactTotAfsluiting', { contact: p.naam, tot: fmt(t), afsluit: fmt(c.afsluit) });
    },
    toezichtNorm(scn, v, z, c) {
      if (c.telling >= c.norm) return OK;
      return mis(z.volw ? 'toezichtNormBekend' : 'toezichtNorm', {
        telling: telwoord(c.telling), bezoekers: scn.bezoekers, norm: telwoord(c.norm), zaalLeeg: fmt(c.zaalLeeg),
      });
    },
    ophalenVoorkant(scn, v) {
      return v.ophalen === 'voor' ? OK : mis('ophalenVoorkant');
    },
    buitenpost(scn, v, z, c) {
      if (!v.buiten) return mis('buitenpost');
      const t = totVan(scn, v.buiten, z);
      if (t < c.zaalLeeg) return mis('buitenpostWeg', { buiten: persoon(scn, v.buiten).naam, tot: fmt(t) });
      return OK;
    },
    geluidNa(scn, v, z, c) {
      if (!scn.geluidNa) return OK;
      if (c.eind > tijd(scn.geluidNa) && v.geluid !== 'zacht') return mis('geluidNa', { na: scn.geluidNa });
      return OK;
    },
    ehbo(scn, v, z, c) {
      const kandidaten = z.ehbo ? v.begeleiders.filter((id) => persoon(scn, id).ehbo) : [];
      if (!kandidaten.length) return mis('ehbo');
      const aanwezig = kandidaten.filter((id) => totVan(scn, id, z) >= c.zaalLeeg);
      if (!aanwezig.length) {
        const p = persoon(scn, kandidaten[0]);
        return mis('ehboWeg', { ehbo: p.naam, tot: fmt(totVan(scn, p.id, z)) });
      }
      return OK;
    },
  };

  /* Wereldregels: gelden voor jullie kant, niet voor Ruud */
  const WERELD = {
    budget(scn, v, z, c) {
      return c.totaal <= scn.budget ? OK : mis('budget');
    },
    mandaat(scn, v, z, c) {
      return c.eind >= tijd(scn.minEind) ? OK : mis('mandaat');
    },
    bus(scn, v, z, c) {
      if (!scn.bus) return OK;
      return tijd(scn.bus) - c.zaalLeeg <= 15 ? OK : mis('bus');
    },
  };

  /* ---------- Ruud reageert op een voorstel ---------- */

  function ruudReactie(scn, voorstel, kennis) {
    const z = zicht(kennis, false);
    const c = bereken(scn, voorstel, z);
    const v = c.v;
    for (const r of scn.regels) {
      const res = REGELS[r](scn, v, z, c);
      if (!res.ok) {
        const b = scn.bezwaren[res.key] || { tekst: '', onthult: [] };
        return {
          akkoord: false,
          regel: r,
          key: res.key,
          sectie: SECTIE[r],
          tekst: vul(b.tekst, res.vars),
          onthult: (b.onthult || []).filter((id) => scn.info[id]),
        };
      }
    }
    const aannames = [];
    if (!z.volw) {
      if (v.contact) aannames.push(klein(persoon(scn, v.contact).naam) + ' blijft tot we om ' + fmt(c.afsluit) + ' afsluiten');
      aannames.push('de begeleiders blijven tot de laatste leerling weg is');
    }
    if (c.opt.soort === 'ploeg' && !z.comm) aannames.push('die ' + telwoord(v.ploeg) + ' opruimers blijven tot het klaar is');
    let tekst = 'Goed. Zo kan het.';
    if (aannames.length) tekst += ' Ik ga ervan uit dat ' + lijst(aannames) + '.';
    const extra = scn.akkoordExtra && scn.akkoordExtra[v.opruimen];
    if (extra) tekst += ' ' + extra;
    return { akkoord: true, tekst, aannames, onthult: [] };
  }

  const SECTIE = {
    eindtijdMax: 'eindtijd', opruimOptie: 'opruimen', afsluitUiterlijk: 'opruimen',
    contactVanSchool: 'contact', contactTotAfsluiting: 'contact', toezichtNorm: 'begeleiders',
    ophalenVoorkant: 'buiten', buitenpost: 'buiten', geluidNa: 'buiten', ehbo: 'begeleiders',
  };

  /* ---------- De werkelijkheid ---------- */

  function toetsWereld(scn, voorstel) {
    const z = zicht({}, true);
    const c = bereken(scn, voorstel, z);
    const res = [];
    scn.regels.forEach((r) => res.push(Object.assign({ regel: r }, REGELS[r](scn, c.v, z, c))));
    Object.keys(WERELD).forEach((r) => res.push(Object.assign({ regel: r }, WERELD[r](scn, c.v, z, c))));
    return { c, res, ok: res.every((x) => x.ok) };
  }

  function aansluitLabel(scn, c, r) {
    const v = c.v;
    const p = (id) => (id ? persoon(scn, id) : null);
    switch (r.regel) {
      case 'eindtijdMax': return 'Eindtijd ' + v.eind + ', de vergunning staat tot ' + scn.eindMax;
      case 'opruimOptie':
        if (c.opt.soort === 'ploeg') return 'Opruimen: eigen ploeg van ' + telwoord(c.n);
        if (c.opt.soort === 'beheerder') return 'Opruimen: Ruud, tegen betaling';
        return 'Opruimen: ' + c.opt.label;
      case 'afsluitUiterlijk': return 'Deur op slot om ' + fmt(c.afsluit) + ' (uiterlijk 00:00)';
      case 'contactVanSchool': return p(v.contact) ? 'Contactpersoon: ' + klein(p(v.contact).naam) + (p(v.contact).school ? ', van school' : ', geen docent') : 'Geen contactpersoon gekozen';
      case 'contactTotAfsluiting': return p(v.contact) ? klein(p(v.contact).naam).replace(/^./, (x) => x.toUpperCase()) + ' is er tot ' + p(v.contact).tot + ', afsluiten om ' + fmt(c.afsluit) : 'Niemand van school bij de afsluiting';
      case 'toezichtNorm': return telwoord(c.telling).replace(/^./, (x) => x.toUpperCase()) + ' van de ' + c.norm + ' nodige begeleiders blijven tot de zaal leeg is';
      case 'ophalenVoorkant': return v.ophalen === 'voor' ? 'Vertrek en ophalen aan de Marktweg' : 'Vertrek en ophalen in de Lindelaan';
      case 'buitenpost': return v.buiten ? klein(p(v.buiten).naam).replace(/^./, (x) => x.toUpperCase()) + ' buiten bij de uitgang' : 'Niemand buiten bij de uitgang';
      case 'geluidNa': return v.geluid === 'zacht' ? 'Bas omlaag na ' + scn.geluidNa : 'Muziek op volle sterkte tot het einde';
      case 'ehbo': {
        const e = v.begeleiders.map(p).filter((x) => x.ehbo);
        return e.length ? 'EHBO: ' + lijst(e.map((x) => klein(x.naam))) : 'Niemand met EHBO';
      }
      case 'budget': return 'Kosten ' + eur(c.totaal) + ' van ' + eur(scn.budget);
      case 'mandaat': return 'Eindtijd ' + v.eind + ', de leerlingenraad wil minimaal ' + scn.minEind;
      case 'bus': return 'Zaal leeg om ' + fmt(c.zaalLeeg) + ', de bus rijdt om ' + scn.bus;
      default: return r.regel;
    }
  }

  /* ---------- De avond als tijdlijn ---------- */

  function avond(scn, voorstel) {
    const w = toetsWereld(scn, voorstel);
    const c = w.c;
    const v = c.v;
    const ev = [];
    const add = (t, tekst, status, label, regel) => ev.push({ t, label: label || fmt(t), tekst, status: status || 'info', regel: regel || null });
    const naam = (id) => persoon(scn, id).naam;
    const res = (r) => w.res.find((x) => x.regel === r) || OK;
    const SAT = tijd('07:00') + 24 * 60; // zaterdagochtend

    if (!res('mandaat').ok) {
      add(0, 'De leerlingenraad keurt de afspraken af. Stoppen om ' + v.eind + ' is voor hen geen feest: de examenklassen haken af.', 'mis', 'Vooraf', 'mandaat');
    }

    const binnenStart = c.binnen.length;
    add(tijd(BASIS.deurenOpen), 'Deuren open. ' + scn.bezoekers + ' leerlingen, ' + telwoord(binnenStart) + ' begeleiders in de zaal.', 'info');

    if (v.buiten) {
      add(tijd('22:00'), naam(v.buiten) + ' gaat buiten bij de uitgang staan.', 'info');
    }

    // Vertrek van begeleiders vóór de zaal leeg is
    let inZaal = c.binnen.slice();
    const vertrek = c.binnen.concat(v.buiten ? [v.buiten] : [])
      .map((id) => ({ id, t: tijd(persoon(scn, id).tot) }))
      .filter((x) => x.t < c.zaalLeeg)
      .sort((a, b) => a.t - b.t);
    vertrek.forEach((x) => {
      if (x.id === v.buiten) {
        add(x.t, naam(x.id) + ' gaat naar huis. Er staat niemand meer buiten bij de uitgang.', 'mis', null, 'buitenpost');
        return;
      }
      inZaal = inZaal.filter((id) => id !== x.id);
      const tekort = inZaal.length < c.norm;
      add(x.t, naam(x.id) + ' gaat naar huis.' + (tekort ? ' Nog ' + telwoord(inZaal.length) + ' begeleiders voor ' + scn.bezoekers + ' leerlingen.' : ''), tekort ? 'mis' : 'info', null, 'toezichtNorm');
    });

    if (scn.geluidNa && c.eind > tijd(scn.geluidNa)) {
      if (v.geluid === 'zacht') add(tijd(scn.geluidNa), 'De bas gaat omlaag.', 'ok');
      else add(tijd(scn.geluidNa), 'De bas dreunt door tot in de slaapkamers aan de Lindelaan.', 'mis', null, 'geluidNa');
    } else if (v.geluid === 'zacht' && c.eind > tijd('22:30')) {
      add(tijd('22:30'), 'De muziek gaat wat zachter.', 'info');
    }

    if (scn.incident) {
      const ti = c.zaalLeeg - 5;
      const e = v.begeleiders.filter((id) => persoon(scn, id).ehbo && tijd(persoon(scn, id).tot) >= c.zaalLeeg);
      const contactEr = v.contact && tijd(persoon(scn, v.contact).tot) >= ti && persoon(scn, v.contact).school;
      if (e.length && contactEr) add(ti, 'Bij de fietsen wordt een leerling niet goed. ' + naam(e[0]) + ' vangt haar op en ' + klein(naam(v.contact)) + ' belt haar ouders.', 'ok');
      else if (e.length) add(ti, 'Bij de fietsen wordt een leerling niet goed. ' + naam(e[0]) + ' vangt haar op, maar niemand van school kan haar ouders bellen. Ruud zoekt het nummer.', 'mis', null, 'contactTotAfsluiting');
      else add(ti, 'Bij de fietsen wordt een leerling niet goed. Er is niemand met EHBO meer. Ruud blijft bij haar en belt haar ouders zelf.', 'mis', null, 'ehbo');
    }

    add(c.eind, 'Muziek uit.', 'info');

    if (v.ophalen === 'voor') {
      if (scn.regels.includes('buitenpost')) {
        if (res('buitenpost').ok) add(c.eind + 5, 'Leerlingen vertrekken via de Marktweg. ' + naam(v.buiten) + ' stuurt groepjes door. De Lindelaan blijft rustig.', 'ok');
        else add(c.eind + 5, 'Leerlingen vertrekken via de Marktweg, maar niemand stuurt ze door. Op de hoek van de Lindelaan blijven groepjes hangen.', 'mis', null, 'buitenpost');
      } else {
        add(c.eind + 5, 'Leerlingen vertrekken via de Marktweg. Ouders halen op bij de parkeerplaats.', 'ok');
      }
    } else {
      add(c.eind + 5, 'Leerlingen vertrekken via de zij-uitgang. In de Lindelaan wachten groepjes op hun ouders, met brommers en draaiende motoren.', 'mis', null, 'ophalenVoorkant');
    }

    if (scn.bus) {
      if (res('bus').ok) add(c.zaalLeeg, 'Zaal leeg. De feestbus staat klaar.', 'ok');
      else add(c.zaalLeeg, 'Zaal leeg. Ruim honderd leerlingen wachten op de stoep op de bus van ' + scn.bus + '.', 'mis', null, 'bus');
    } else {
      add(c.zaalLeeg, 'Zaal leeg.', 'info');
    }

    // Opruimen
    const afsluitOk = c.afsluit <= tijd(BASIS.sluitUiterlijk);
    if (c.opt.soort === 'ploeg') {
      const vroeg = c.team.filter((x) => x <= c.zaalLeeg).length;
      const begin = c.n - vroeg;
      if (vroeg) add(Math.min.apply(null, c.team), telwoord(vroeg).replace(/^./, (x) => x.toUpperCase()) + ' opruimers worden opgehaald voordat het opruimen begint.', 'info');
      add(c.zaalLeeg + 0.5, begin > 0 ? telwoord(begin).replace(/^./, (x) => x.toUpperCase()) + ' opruimers beginnen.' : 'Er is geen opruimer meer. Ruud begint alleen.', begin > 0 ? 'info' : 'mis', fmt(c.zaalLeeg), begin > 0 ? null : 'afsluitUiterlijk');
      const later = {};
      c.team.filter((x) => x > c.zaalLeeg && x < c.klaar).forEach((x) => { later[x] = (later[x] || 0) + 1; });
      Object.keys(later).map(Number).sort((a, b) => a - b).forEach((t) => add(t, telwoord(later[t]).replace(/^./, (x) => x.toUpperCase()) + ' opruimers worden opgehaald. De rest werkt door.', 'info'));
      add(c.klaar, afsluitOk ? 'Zaal bezemschoon.' : 'Pas nu is de zaal bezemschoon.', afsluitOk ? 'ok' : 'mis', null, 'afsluitUiterlijk');
    } else if (c.opt.soort === 'beheerder') {
      add(c.zaalLeeg + 0.5, 'Ruud begint alleen met opruimen.', 'mis', fmt(c.zaalLeeg), 'afsluitUiterlijk');
      add(c.klaar, 'Ruud is klaar met opruimen.', 'mis', null, 'afsluitUiterlijk');
    } else {
      add(c.zaalLeeg + 0.5, 'Stoelen op stapels. Het schoonmaken gebeurt zaterdag.', 'info', fmt(c.zaalLeeg));
    }

    // Afsluiten
    const cp = v.contact ? persoon(scn, v.contact) : null;
    const contactEr = cp && cp.school && tijd(cp.tot) >= c.afsluit;
    if (cp && !contactEr && tijd(cp.tot) < c.afsluit && tijd(cp.tot) >= c.zaalLeeg) {
      add(tijd(cp.tot), naam(cp.id) + (cp.naam.startsWith('Meneer') ? ' gaat naar huis. Hij' : ' gaat naar huis. Ze') + ' was de contactpersoon tot de afsluiting.', 'mis', null, 'contactTotAfsluiting');
    }
    if (contactEr && afsluitOk) add(c.afsluit, klein(cp.naam).replace(/^./, (x) => x.toUpperCase()) + ' loopt met Ruud de ronde. Deur op slot.', 'ok');
    else if (contactEr) add(c.afsluit, klein(cp.naam).replace(/^./, (x) => x.toUpperCase()) + ' loopt met Ruud de ronde. De deur gaat pas om ' + fmt(c.afsluit) + ' op slot, later dan afgesproken.', 'mis', null, 'afsluitUiterlijk');
    else add(c.afsluit, 'Ruud loopt de ronde alleen en sluit af' + (afsluitOk ? '.' : ', later dan afgesproken.'), 'mis', null, 'contactTotAfsluiting');

    if (c.opt.soort === 'extern' && c.opt.avond) add(SAT, c.opt.avond.replace(/^Zaterdag( \d\d:\d\d)?\. /, ''), 'ok', 'Zaterdag');

    if (res('budget').ok) add(99999, 'De rekening is ' + eur(c.totaal) + '. Dat past in het budget van ' + eur(scn.budget) + '.', 'ok', 'Maandag');
    else add(99999, 'De rekening is ' + eur(c.totaal) + '. Het budget is ' + eur(scn.budget) + '. De school betaalt het verschil niet.', 'mis', 'Maandag', 'budget');

    ev.sort((a, b) => a.t - b.t);
    return { events: ev, ok: w.ok, wereld: w };
  }

  /* ---------- Uitkomst en terugblik ---------- */

  const UITKOMSTEN = {
    akkoord: { soort: 'goed', titel: 'Uitvoerbaar akkoord', tekst: 'De afspraken hielden stand, van de eerste tot de laatste minuut.' },
    vast: { soort: 'beter', titel: 'Nog niet rond', tekst: 'Het akkoord is getekend, maar de avond liep vast.' },
    terecht: { soort: 'goed', titel: 'Terecht geen akkoord', tekst: 'Wat jullie nodig hebben en wat deze zaal mag, past niet samen. Een akkoord dat op de avond vastloopt, is geen winst.' },
    zwak: { soort: 'beter', titel: 'Geen akkoord', tekst: 'Stoppen was terecht, maar de reden die je koos was niet de echte.' },
    onnodig: { soort: 'beter', titel: 'Nog niet rond', tekst: 'Je stopte zonder akkoord, terwijl er een uitvoerbaar akkoord mogelijk was.' },
  };

  const REDENEN = [
    { id: 'botsing', tekst: 'Wat de zaal toestaat en wat wij minimaal nodig hebben, past niet samen.' },
    { id: 'duur', tekst: 'Het wordt te duur.' },
    { id: 'mensen', tekst: 'We hebben niet genoeg mensen om het goed te regelen.' },
    { id: 'ruud', tekst: 'Ruud wil gewoon niet meewerken.' },
  ];

  function uitkomst(scn, spel) {
    if (spel.getekend) return avond(scn, spel.getekend).ok ? 'akkoord' : 'vast';
    if (spel.geenAkkoord) {
      if (scn.haalbaar === false) {
        return spel.geenAkkoord.reden === 'botsing' && spel.kennis['k-vergunning'] ? 'terecht' : 'zwak';
      }
      return 'onnodig';
    }
    return 'onnodig';
  }

  const KERNPROBLEEM = {
    opruimen: 'wat er na de muziek gebeurt: opruimen en afsluiten',
    buiten: 'het vertrek langs de Lindelaan',
    ehbo: 'wie er is als er iets misgaat',
    vergunning: 'de vergunning van de gemeente',
  };

  const AANNAME_REGELS = {
    'e-volw': ['toezichtNorm', 'contactTotAfsluiting', 'buitenpost', 'ehbo'],
    'e-comm': ['afsluitUiterlijk'],
    'e-bus-hard': ['bus'],
  };

  function eersteVoorstelStap(spel) {
    const v = spel.log.find((x) => x.soort === 'voorstel');
    return v ? v.stap : Infinity;
  }

  function terugblik(scn, spel) {
    const type = uitkomst(scn, spel);
    const u = UITKOMSTEN[type];
    const eerste = eersteVoorstelStap(spel);
    const kennis = spel.kennis;

    const belangen = scn.belangen.map((b) => {
      const k = kennis[b.id];
      let status = 'niet';
      if (k) status = k.via === 'bezwaar' ? 'bezwaar' : k.stap < eerste ? 'vooraf' : 'later';
      return { label: b.label, status };
    });

    const v = spel.getekend ? schoon(scn, spel.getekend) : schoon(scn, spel.voorstel);
    const opt = scn.opruimOpties.find((o) => o.id === v.opruimen);
    let wereld = null;
    let av = null;
    if (spel.getekend) { av = avond(scn, spel.getekend); wereld = av.wereld; }

    const relevant = (a) => {
      if (a.relevant === 'altijd') return true;
      if (!spel.getekend) return false;
      if (a.relevant === 'akkoord') return true;
      if (a.relevant === 'ploeg') return opt.soort === 'ploeg';
      if (a.relevant === 'glans') return v.opruimen === 'glans';
      if (a.relevant === 'beveiliger') return !!v.beveiliger;
      return false;
    };
    const aannames = scn.aannames.filter(relevant).map((a) => {
      const gecontroleerd = !!kennis[a.id];
      let gevolg = null;
      if (!gecontroleerd && wereld) {
        const regels = AANNAME_REGELS[a.id] || [];
        const fout = wereld.res.some((r) => !r.ok && regels.includes(r.regel));
        gevolg = fout ? 'Dit ging mis op de avond.' : 'Het liep goed, maar dat wist je vooraf niet.';
      }
      return { label: a.label, gecontroleerd, gevolg };
    });

    const aansluiting = wereld ? wereld.res
      .filter((r) => !(r.regel === 'bus' && !scn.bus) && !(r.regel === 'eindtijdMax' && !scn.eindMax))
      .map((r) => ({ label: aansluitLabel(scn, wereld.c, r), ok: r.ok })) : [];

    // De keuze die het verschil maakte
    let kern = '';
    if (type === 'vast') {
      const fout = av.events.find((e) => e.status === 'mis');
      if (fout.label === 'Vooraf') kern = 'De avond liep al vast voordat hij begon. ' + fout.tekst;
      else if (fout.label === 'Maandag') kern = 'De avond zelf liep goed, maar de rekening niet. ' + fout.tekst;
      else kern = 'De avond liep voor het eerst vast om ' + fout.label + '. ' + fout.tekst;
      const open = Object.keys(AANNAME_REGELS).find((id) => !kennis[id] && scn.info[id] && AANNAME_REGELS[id].includes(fout.regel));
      if (open) kern += ' Dat had je vooraf kunnen navragen.';
    } else if (type === 'akkoord') {
      const c = wereld.c;
      if (scn.focus === 'opruimen') {
        if (c.opt.soort === 'ploeg') kern = 'Een opruimploeg van ' + telwoord(c.n) + ' die echt kon blijven. Om ' + fmt(c.klaar) + ' was de zaal schoon en om ' + fmt(c.afsluit) + ' zat de deur op slot.';
        else kern = c.opt.label + ': Ruud hoefde niet na te blijven, en het paste in het budget (' + eur(c.totaal) + ' van ' + eur(scn.budget) + ').';
      } else if (scn.focus === 'buiten') {
        kern = 'Vertrek via de Marktweg, met ' + klein(persoon(scn, v.buiten).naam) + ' buiten bij de uitgang. De Lindelaan bleef rustig.';
      } else if (scn.focus === 'ehbo') {
        const e = v.begeleiders.map((id) => persoon(scn, id)).find((p) => p.ehbo && tijd(p.tot) >= c.zaalLeeg);
        kern = klein(e.naam).replace(/^./, (x) => x.toUpperCase()) + ' had EHBO en ' + klein(persoon(scn, v.contact).naam) + ' bleef tot de afsluiting. Toen er om ' + fmt(c.zaalLeeg - 5) + ' een leerling niet goed werd, was er iemand.';
      } else {
        kern = 'De afspraken sloten aan op wat Ruud nodig had en op wat jullie zelf konden waarmaken.';
      }
    } else if (type === 'terecht') {
      kern = 'Je zag dat de vergunning (uiterlijk ' + scn.eindMax + ') en jullie ondergrens van ' + scn.minEind + ' niet samengaan' + (kennis['e-bus-hard'] ? ', en dat de bus van ' + scn.bus + ' niet eerder kon' : '') + '. Daarom tekende je niet.';
      if (spel.geenAkkoord.vervolg === 'brug') kern += kennis['e-brug'] ? ' Met De Brug hebben jullie een alternatief dat wel past.' : ' De Brug is een mogelijk alternatief; of die vrij is, moet je nog navragen.';
    } else if (type === 'zwak') {
      kern = 'De echte botsing zat tussen de vergunning (uiterlijk ' + scn.eindMax + ') en wat jullie minimaal nodig hadden. ' + (kennis['k-vergunning'] ? 'Die vergunning kende je wel.' : 'Die vergunning had je nog niet ontdekt.');
    } else {
      const open = belangen.filter((b) => b.status === 'niet').map((b) => b.label.charAt(0).toLowerCase() + b.label.slice(1));
      kern = 'Ruuds voorwaarden en die van jullie waren wel te combineren.' + (open.length ? ' Wat je nog niet wist: ' + lijst(open) + '.' : '');
    }

    // Persoon en probleem
    const persoonLijnen = [];
    if (spel.log.some((x) => x.soort === 'vraag' && x.type === 'persoon')) {
      persoonLijnen.push('Je zei: "Andere zalen zijn een stuk soepeler." Dat leverde niets op. Het probleem was niet Ruud, maar ' + KERNPROBLEEM[scn.focus] + '.');
    }
    if (spel.log.some((x) => x.soort === 'vraag' && x.type === 'belofte')) {
      persoonLijnen.push('Je beloofde dat het dit jaar beter zou gaan. Een belofte zonder afspraak geeft Ruud niets om op te bouwen.');
    }
    if (spel.geenAkkoord && spel.geenAkkoord.reden === 'ruud') {
      persoonLijnen.push('Je reden om te stoppen was dat Ruud niet wilde meewerken. Achter zijn nee zat ' + KERNPROBLEEM[scn.focus] + '.');
    }

    // Volgende oefenstap
    let volgende;
    const ongecontroleerd = aannames.filter((a) => !a.gecontroleerd);
    if (belangen.some((b) => b.status === 'bezwaar' || b.status === 'niet')) {
      volgende = 'Vraag eerst naar het waarom achter "niet tot elf uur", voordat je een voorstel doet. Wat wil Ruud voorkomen?';
    } else if (ongecontroleerd.length) {
      volgende = 'Vraag na bij je eigen mensen voordat je tekent. Deze keer bleef open: ' + ongecontroleerd.map((a) => a.label.charAt(0).toLowerCase() + a.label.slice(1)).join('; ') + '.';
    } else if (type === 'zwak' || type === 'onnodig') {
      volgende = 'Zoek uit welke voorwaarden echt vastliggen, aan beide kanten, en welke nog te bespreken zijn.';
    } else if (type === 'vast') {
      volgende = 'Loop de avond in gedachten door voordat je tekent: wie is er om ' + fmt(wereld.c.zaalLeeg) + ' nog, en wie om ' + fmt(wereld.c.afsluit) + '?';
    } else {
      const nxt = volgendScenario(scn.id);
      volgende = 'Speel "' + nxt.titel + '". Daar speelt een andere zorg, en werkt je vorige aanpak niet vanzelf.';
    }

    const route = {
      vragen: spel.log.filter((x) => x.soort === 'vraag').length,
      navragen: spel.log.filter((x) => x.soort === 'navragen').length,
      documenten: spel.log.filter((x) => x.soort === 'document').length,
      voorstellen: spel.log.filter((x) => x.soort === 'voorstel').length,
      afgewezen: spel.log.filter((x) => x.soort === 'voorstel' && !x.akkoord).length,
    };

    return { type, uitkomst: u, belangen, aannames, aansluiting, kern, persoon: persoonLijnen, volgende, route };
  }

  function volgendScenario(id) {
    const lijstS = DATA.SCENARIOS;
    const i = lijstS.findIndex((s) => s.id === id);
    return lijstS[(i + 1) % lijstS.length];
  }

  /* ---------- Denkvragen (alleen in de stand Met hulp) ---------- */

  function denkvragen(scn, spel) {
    const k = spel.kennis;
    const z = zicht(k, false);
    const c = bereken(scn, spel.voorstel, z);
    const uit = [];
    const belangBekend = scn.belangen.some((b) => k[b.id]);
    if (!belangBekend) uit.push('Ruud zegt nee tegen elf uur. Wat zou hij willen voorkomen?');
    const regelsBekend = Object.keys(k).some((id) => id.startsWith('k-'));
    if (!regelsBekend) uit.push('Welke afspraken over deze zaal liggen al op papier?');
    if (!z.volw && c.v.begeleiders.length) uit.push('Op welke gegevens over je eigen mensen bouw je dit voorstel?');
    if (c.opt.soort === 'ploeg' && !z.comm) uit.push('Weet je zeker wie er na afloop nog is om op te ruimen?');
    if (c.totaal > scn.budget) uit.push('Klopt je kassabon met het budget?');
    uit.push('Loop de avond in gedachten door. Wie is er om ' + fmt(c.zaalLeeg) + ' nog, en wat doet die?');
    uit.push('Wat moet er voor Ruud waar zijn, en wat moet er voor jullie waar zijn?');
    return uit;
  }

  /* ---------- Acties ---------- */

  function antwoordOp(actie, kennis) {
    let tekst = actie.antwoord;
    (actie.varianten || []).forEach((vr) => {
      if (vr.als.every((id) => kennis[id])) tekst = vr.tekst;
    });
    return tekst;
  }

  function beschikbaar(actie, kennis) {
    return !actie.wanneer || actie.wanneer.every((id) => kennis[id]);
  }

  root.SF_ENGINE = {
    tijd, fmt, eur, telwoord, klein, lijst, scenario, persoon, schoon, zicht, totVan,
    bereken, ruudReactie, toetsWereld, avond, uitkomst, terugblik, denkvragen,
    antwoordOp, beschikbaar, volgendScenario, REDENEN, UITKOMSTEN, REGELS, WERELD,
  };
})(typeof window !== 'undefined' ? window : globalThis);
