/*
  Interface van "Krijg het schoolfeest rond".
  Toestand in S, één render() per wijziging, events via data-actie en data-veld.
  De spelregels zelf staan in js/engine.js, de inhoud in data/scenarios.js.
*/
(function () {
  'use strict';

  const D = window.SF_DATA;
  const E = window.SF_ENGINE;
  const OPSLAG = 'sf-schoolfeest-v1';
  const $app = document.getElementById('app');
  const $dlg = document.getElementById('dlg');
  const $melding = document.getElementById('melding');
  const minderBeweging = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Toestand en opslag ---------- */

  function nieuweStaat() {
    return { scherm: 'start', modus: 'hulp', keuze: null, spel: null, rondes: [], coachGezien: false };
  }

  function laad() {
    try {
      const raw = window.localStorage.getItem(OPSLAG);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return null;
      return Object.assign(nieuweStaat(), s);
    } catch (e) {
      return null;
    }
  }

  function bewaar() {
    try {
      window.localStorage.setItem(OPSLAG, JSON.stringify(S));
    } catch (e) { /* opslag is een gemak, geen voorwaarde */ }
  }

  function wis() {
    try { window.localStorage.removeItem(OPSLAG); } catch (e) { /* niets */ }
  }

  let S = laad() || nieuweStaat();
  let ui = { animeerRuud: false, animeerAvond: false, aandacht: null, denk: null, dlg: null, open: {} };

  /* ---------- Hulpjes ---------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  const scn = () => E.scenario(S.spel.scenario);
  const P = (id) => E.persoon(scn(), id);
  const hulp = () => S.spel && S.spel.modus === 'hulp';
  const kennis = () => S.spel.kennis;
  const weet = (id) => !!S.spel.kennis[id];
  const hoofd = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function meld(tekst) {
    $melding.textContent = '';
    window.setTimeout(() => { $melding.textContent = tekst; }, 30);
  }

  function initialen(naam) {
    return naam.replace(/^(Mevrouw|Meneer)\s+/, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  }

  /* ---------- Spel starten ---------- */

  function nieuwSpel(scenarioId, modus) {
    const s = E.scenario(scenarioId);
    const spel = {
      scenario: s.id,
      modus,
      stap: 0,
      kennis: {},
      log: [],
      voorstel: JSON.parse(JSON.stringify(s.concept)),
      gevraagd: {},
      navraag: {},
      gelezen: {},
      nieuw: [],
      ruud: { tekst: s.opening, bij: 'opening', expr: 'nee' },
      eerder: [],
      getekend: null,
      geenAkkoord: null,
      reactie: null,
      reflectie: { r1: '', r2: '' },
      pane: 'gesprek',
      tab: 'vraag',
      denk: 0,
      vastgelegd: false,
    };
    spel.zichtbaar = beschikbareVragen(s, spel).map((a) => a.id).concat(beschikbareNavragen(s, spel).map((a) => 'n-' + a.id));
    return spel;
  }

  function beschikbareVragen(s, spel) {
    return s.vragen.filter((a) => E.beschikbaar(a, spel.kennis));
  }
  function beschikbareNavragen(s, spel) {
    return s.navragen.filter((a) => E.beschikbaar(a, spel.kennis));
  }

  /* Leg vast wat de speler ontdekt, en via welke weg */
  function ontdek(ids, via) {
    const s = scn();
    const nu = [];
    (ids || []).forEach((id) => {
      if (!s.info[id] || S.spel.kennis[id]) return;
      S.spel.kennis[id] = { via, stap: S.spel.stap };
      nu.push(id);
    });
    // nieuwe vragen die hierdoor beschikbaar komen
    const voor = S.spel.zichtbaar || [];
    const na = beschikbareVragen(s, S.spel).map((a) => a.id).concat(beschikbareNavragen(s, S.spel).map((a) => 'n-' + a.id));
    na.forEach((id) => { if (!voor.includes(id) && !S.spel.nieuw.includes(id)) S.spel.nieuw.push(id); });
    S.spel.zichtbaar = na;
    return nu;
  }

  function zetRuud(tekst, bij, expr) {
    const sp = S.spel;
    if (sp.ruud && sp.ruud.tekst) sp.eerder.unshift({ bij: sp.ruud.bij, tekst: sp.ruud.tekst });
    sp.ruud = { tekst, bij, expr };
    ui.animeerRuud = true;
  }

  /* ---------- Acties ---------- */

  const ACTIES = {
    begin() {
      const id = S.keuze || eersteOngespeeld();
      S.spel = nieuwSpel(id, S.modus);
      S.scherm = 'spel';
      window.scrollTo(0, 0);
    },
    verder() {
      if (S.spel) S.scherm = S.spel.getekend || S.spel.geenAkkoord ? 'gevolgen' : 'spel';
    },
    kies(el) { S.keuze = el.dataset.id; },
    modus(el) { S.modus = el.dataset.id; },

    vraag(el) {
      const s = scn();
      const a = s.vragen.find((x) => x.id === el.dataset.id);
      if (!a) return;
      const sp = S.spel;
      sp.nieuw = sp.nieuw.filter((x) => x !== a.id);
      const tekst = E.antwoordOp(a, sp.kennis);
      if (!sp.gevraagd[a.id]) {
        sp.stap++;
        sp.gevraagd[a.id] = true;
        sp.log.push({ soort: 'vraag', id: a.id, type: a.soort || a.groep, stap: sp.stap });
        ontdek(a.onthult, 'vraag');
      }
      zetRuud(tekst, a.tekst, a.soort === 'persoon' || a.soort === 'belofte' ? 'nee' : 'denkt');
      meld('Ruud: ' + tekst);
      ui.scrollRuud = true;
    },

    navraag(el) {
      const s = scn();
      const a = s.navragen.find((x) => x.id === el.dataset.id);
      if (!a) return;
      const sp = S.spel;
      sp.nieuw = sp.nieuw.filter((x) => x !== 'n-' + a.id);
      if (!sp.navraag[a.id]) {
        sp.stap++;
        sp.navraag[a.id] = E.antwoordOp(a, sp.kennis);
        sp.log.push({ soort: 'navragen', id: a.id, stap: sp.stap });
        ontdek(a.onthult, 'navragen');
        meld(a.wie + ': ' + sp.navraag[a.id]);
      }
    },

    tab(el) { S.spel.tab = el.dataset.id; },
    pane(el) {
      S.spel.pane = el.dataset.id;
      window.scrollTo(0, 0);
    },

    doc(el) {
      const s = scn();
      const d = s.documenten.find((x) => x.id === el.dataset.id);
      if (!d) return;
      const sp = S.spel;
      if (!sp.gelezen[d.id]) {
        sp.stap++;
        sp.gelezen[d.id] = true;
        sp.log.push({ soort: 'document', id: d.id, stap: sp.stap });
        ontdek(d.onthult, 'document');
      }
      openDialoog({ type: 'doc', id: d.id });
    },

    ploeg(el) {
      const v = S.spel.voorstel;
      v.ploeg = Math.max(D.BASIS.ploegMin, Math.min(D.BASIS.ploegMax, v.ploeg + Number(el.dataset.d)));
      werkbladGewijzigd();
    },

    voorstel() {
      const sp = S.spel;
      const s = scn();
      sp.voorstel = E.schoon(s, sp.voorstel);
      sp.stap++;
      const r = E.ruudReactie(s, sp.voorstel, sp.kennis);
      const vorige = sp.log.filter((x) => x.soort === 'voorstel').pop();
      const zelfde = vorige && JSON.stringify(vorige.voorstel) === JSON.stringify(sp.voorstel);
      const afgewezen = sp.log.filter((x) => x.soort === 'voorstel' && !x.akkoord).length;
      let tekst = r.tekst;
      if (!r.akkoord) {
        ontdek(r.onthult, 'bezwaar');
        if (zelfde) tekst = 'Dit is hetzelfde voorstel als net. ' + tekst;
        else if (afgewezen >= 2) tekst += ' Zullen we eerst eens doornemen wat er die avond allemaal moet gebeuren?';
        ui.aandacht = r.sectie;
      } else {
        ui.aandacht = null;
      }
      sp.log.push({ soort: 'voorstel', akkoord: r.akkoord, key: r.key || null, stap: sp.stap, voorstel: JSON.parse(JSON.stringify(sp.voorstel)) });
      sp.reactie = { akkoord: r.akkoord, tekst, sectie: r.sectie || null };
      zetRuud(tekst, 'voorstel', r.akkoord ? 'ja' : 'nee');
      openDialoog({ type: 'reactie' });
    },

    teken() {
      const sp = S.spel;
      sp.stap++;
      sp.getekend = JSON.parse(JSON.stringify(E.schoon(scn(), sp.voorstel)));
      sp.log.push({ soort: 'teken', stap: sp.stap });
      registreerRonde();
      sluitDialoog();
      S.scherm = 'gevolgen';
      ui.animeerAvond = true;
      window.scrollTo(0, 0);
    },

    nakijken() {
      sluitDialoog();
      if (window.innerWidth < 1000) S.spel.pane = 'werkblad';
      ui.scrollWerkblad = true;
    },

    'geen-akkoord'() { openDialoog({ type: 'geen' }); },

    'bevestig-geen'() {
      const form = $dlg.querySelector('form');
      const reden = form && form.querySelector('input[name="reden"]:checked');
      if (!reden) {
        const fout = $dlg.querySelector('.fout');
        if (fout) fout.textContent = 'Kies eerst een reden.';
        const eerste = $dlg.querySelector('input[name="reden"]');
        if (eerste) eerste.focus();
        return;
      }
      const vervolg = form.querySelector('input[name="vervolg"]:checked');
      const toelichting = form.querySelector('textarea');
      const sp = S.spel;
      sp.stap++;
      sp.geenAkkoord = { reden: reden.value, vervolg: vervolg ? vervolg.value : '', toelichting: toelichting ? toelichting.value.trim() : '' };
      sp.log.push({ soort: 'geenakkoord', stap: sp.stap, reden: reden.value });
      registreerRonde();
      sluitDialoog();
      S.scherm = 'gevolgen';
      ui.animeerAvond = true;
      window.scrollTo(0, 0);
    },

    'naar-reflectie'() { S.scherm = 'reflectie'; window.scrollTo(0, 0); },
    'naar-terugblik'() { S.scherm = 'terugblik'; window.scrollTo(0, 0); },

    'nieuwe-ronde'() {
      const nxt = E.volgendScenario(S.spel.scenario);
      S.spel = nieuwSpel(nxt.id, S.spel.modus);
      S.scherm = 'spel';
      sluitDialoog();
      window.scrollTo(0, 0);
    },
    'zelfde-opnieuw'() {
      S.spel = nieuwSpel(S.spel.scenario, S.spel.modus);
      S.scherm = 'spel';
      sluitDialoog();
      window.scrollTo(0, 0);
    },
    'andere-situatie'() {
      S.keuze = S.spel ? E.volgendScenario(S.spel.scenario).id : null;
      S.spel = null;
      S.scherm = 'start';
      sluitDialoog();
      window.scrollTo(0, 0);
    },
    'wis-alles'() {
      wis();
      S = nieuweStaat();
      sluitDialoog();
      window.scrollTo(0, 0);
      meld('Voortgang gewist.');
    },

    denk() {
      const lijst = E.denkvragen(scn(), S.spel);
      ui.denk = lijst[S.spel.denk % lijst.length];
      S.spel.denk++;
    },
    'coach-weg'() { S.coachGezien = true; },

    docent() { openDialoog({ type: 'docent' }); },
    opnieuw() { openDialoog({ type: 'opnieuw' }); },
    sluit() { sluitDialoog(); },
  };

  function eersteOngespeeld() {
    const gespeeld = new Set(S.rondes.map((r) => r.scenario));
    const s = D.SCENARIOS.find((x) => !gespeeld.has(x.id));
    return (s || D.SCENARIOS[0]).id;
  }

  function registreerRonde() {
    const sp = S.spel;
    if (sp.vastgelegd) return;
    sp.vastgelegd = true;
    S.rondes.push({ scenario: sp.scenario, type: E.uitkomst(scn(), sp) });
  }

  function werkbladGewijzigd() {
    S.spel.voorstel = E.schoon(scn(), S.spel.voorstel);
    ui.aandacht = null;
  }

  /* ---------- Werkblad-invoer ---------- */

  function veldGewijzigd(el) {
    if (!S.spel) return;
    const v = S.spel.voorstel;
    const veld = el.dataset.veld;
    switch (veld) {
      case 'eind': v.eind = el.value; break;
      case 'opruimen': v.opruimen = el.value; break;
      case 'persoon': {
        const id = el.value;
        if (el.checked && !v.begeleiders.includes(id)) v.begeleiders.push(id);
        if (!el.checked) v.begeleiders = v.begeleiders.filter((x) => x !== id);
        break;
      }
      case 'beveiliger': v.beveiliger = el.checked; break;
      case 'contact': v.contact = el.value; break;
      case 'ophalen': v.ophalen = el.value; break;
      case 'buiten': v.buiten = el.value; break;
      case 'geluid': v.geluid = el.value; break;
      default: return;
    }
    werkbladGewijzigd();
    render();
  }

  /* ---------- Ruud ---------- */

  function ruudSVG(expr, klas) {
    const wenk = {
      nee: { l: 'M43 46 L56 50', r: 'M64 50 L77 46', m: 'M53 75 Q60 71 67 75' },
      denkt: { l: 'M43 47 L56 46', r: 'M64 44 L77 47', m: 'M54 74 L66 73' },
      ja: { l: 'M43 45 Q50 41 56 45', r: 'M64 45 Q70 41 77 45', m: 'M52 72 Q60 79 68 72' },
    }[expr || 'denkt'];
    return `<svg class="${klas || ''}" viewBox="0 0 120 120" role="img" aria-label="Ruud Hermsen, beheerder" focusable="false">
      <defs><clipPath id="rc-${klas || 'x'}"><circle cx="60" cy="60" r="60"/></clipPath></defs>
      <g clip-path="url(#rc-${klas || 'x'})">
        <rect width="120" height="120" fill="var(--lila)"/>
        <path d="M10 124 C12 97 33 86 60 86 C87 86 108 97 110 124 Z" fill="#3B2560"/>
        <path d="M47 87 L60 101 L73 87 Z" fill="#F6F0FF"/>
        <path d="M47 88 C50 101 55 109 60 113 M73 88 C70 101 65 109 60 113" stroke="var(--geel)" stroke-width="3" fill="none" stroke-linecap="round"/>
        <circle cx="60" cy="114" r="3.5" fill="none" stroke="#C9C3D6" stroke-width="2"/>
        <rect x="52" y="70" width="16" height="18" rx="4" fill="#D79F7C"/>
        <ellipse cx="38" cy="57" rx="4.5" ry="6.5" fill="#E2AE8A"/>
        <ellipse cx="82" cy="57" rx="4.5" ry="6.5" fill="#E2AE8A"/>
        <ellipse cx="60" cy="54" rx="22" ry="25" fill="#E8B793"/>
        <path d="M38.5 54 C37 39 44 31 53 30 L52 35 C46 37 42.5 43 42.5 54 Z M81.5 54 C83 39 76 31 67 30 L68 35 C74 37 77.5 43 77.5 54 Z" fill="#A9A3B5"/>
        <path d="M46 34 C52 29 68 29 74 34" stroke="#A9A3B5" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path class="ruud-wenk" d="${wenk.l}" stroke="#7F7890" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <path class="ruud-wenk" d="${wenk.r}" stroke="#7F7890" stroke-width="3.2" fill="none" stroke-linecap="round"/>
        <rect x="43.5" y="50" width="13.5" height="10.5" rx="3.5" stroke="#24123F" stroke-width="2" fill="rgba(255,255,255,.25)"/>
        <rect x="63" y="50" width="13.5" height="10.5" rx="3.5" stroke="#24123F" stroke-width="2" fill="rgba(255,255,255,.25)"/>
        <path d="M57 54.5 L63 54.5" stroke="#24123F" stroke-width="2"/>
        <circle cx="50.3" cy="55.4" r="1.7" fill="#24123F"/>
        <circle cx="69.7" cy="55.4" r="1.7" fill="#24123F"/>
        <path d="M60.5 57 Q64 63.5 59.5 64.5" stroke="#C98A66" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M49.5 68.5 Q55 64.5 60 67.5 Q65 64.5 70.5 68.5 Q65 71.5 60 69.8 Q55 71.5 49.5 68.5 Z" fill="#9C96AA"/>
        <path d="${wenk.m}" stroke="#24123F" stroke-width="2" fill="none" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  /* ---------- Iconen ---------- */

  const ICOON = {
    ok: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 10.5 L8.5 14 L15 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    mis: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M6 6 L14 14 M14 6 L6 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="3.2" fill="currentColor"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 3v4h4M9.5 12h6M9.5 15.5h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    kaart: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    tel: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    min: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 10h10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 10h10M10 5v10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    poppetje: '<svg viewBox="0 0 16 24" aria-hidden="true" focusable="false"><circle cx="8" cy="5" r="4" fill="currentColor"/><path d="M1.5 23 C1.5 14 4 11 8 11 C12 11 14.5 14 14.5 23 Z" fill="currentColor"/></svg>',
    lamp: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  };

  /* ---------- Kop ---------- */

  function kop(metSpel) {
    const s = metSpel && S.spel ? scn() : null;
    return `<header class="kop">
      <a class="kop__logo" href="https://aivoordocenten.nl" target="_blank" rel="noopener"><img src="assets/logo-ai-voor-docenten.png" alt="AI voor Docenten" width="655" height="295"></a>
      ${s ? `<p class="kop__titel"><span class="kop__spel">Krijg het schoolfeest rond</span><span class="kop__situatie">${esc(s.titel)}</span></p>` : '<span class="kop__ruimte"></span>'}
      <div class="kop__knoppen">
        <button class="knop knop--stil" data-actie="docent" data-key="docent">Voor de docent</button>
        ${metSpel && S.spel ? '<button class="knop knop--stil" data-actie="opnieuw" data-key="opnieuw">Opnieuw</button>' : ''}
      </div>
    </header>`;
  }

  /* ---------- Startscherm ---------- */

  function renderStart() {
    const keuze = S.keuze || eersteOngespeeld();
    const rondes = {};
    S.rondes.forEach((r) => { rondes[r.scenario] = r.type; });
    const lopend = S.spel && !S.spel.getekend && !S.spel.geenAkkoord;
    return `${kop(false)}
    <main class="start" id="inhoud">
      <div class="start__beeld">
        <div class="poster" aria-hidden="true">
          <p class="poster__boven">De feestcommissie nodigt uit</p>
          <p class="poster__titel">Winter<wbr>feest</p>
          <p class="poster__wanneer">vrijdag<br>19:30 tot <span class="poster__elf">23:00</span></p>
          <p class="poster__waar">Wijkcentrum De Schakel</p>
        </div>
        <figure class="briefje">
          ${ruudSVG('nee', 'briefje__ruud')}
          <blockquote>${esc(D.SCENARIOS[0].opening)}</blockquote>
          <figcaption>Ruud Hermsen, beheerder van De Schakel</figcaption>
        </figure>
      </div>
      <section class="start__tekst" aria-labelledby="start-titel">
        <h1 id="start-titel">Krijg het schoolfeest rond</h1>
        <p class="start__lead">Jij zit in de feestcommissie. De zaal is gereserveerd, maar de beheerder wil niet tekenen.</p>
        <p class="start__doel">Maak met Ruud afspraken die op de avond zelf ook echt werken.</p>
        ${lopend ? `<p class="start__verder"><button class="knop knop--zacht" data-actie="verder" data-key="verder">Ga verder met je ronde: ${esc(E.scenario(S.spel.scenario).titel)}</button></p>` : ''}
        <fieldset class="keuzes">
          <legend>Hoe wil je spelen?</legend>
          <div class="keuzes__rij">
            ${[['hulp', 'Met hulp', 'Je krijgt notities van wat je ontdekt, en denkvragen als je vastzit.'], ['zelf', 'Zelfstandig', 'Geen notities of denkvragen. Je houdt zelf bij wat je weet.']].map(([id, t, u]) => `
              <label class="optiekaart">
                <input type="radio" name="modus" value="${id}" data-actie-change="modus" data-id="${id}" ${S.modus === id ? 'checked' : ''} data-key="modus-${id}">
                <span class="optiekaart__titel">${t}</span>
                <span class="optiekaart__tekst">${u}</span>
              </label>`).join('')}
          </div>
        </fieldset>
        <fieldset class="keuzes">
          <legend>Situatie</legend>
          <div class="situaties">
            ${D.SCENARIOS.map((s, i) => `
              <label class="situatie">
                <input type="radio" name="situatie" value="${s.id}" data-actie-change="kies" data-id="${s.id}" ${keuze === s.id ? 'checked' : ''} data-key="sit-${s.id}">
                <span class="situatie__nr" aria-hidden="true">${i + 1}</span>
                <span class="situatie__tekst"><span class="situatie__titel">${esc(s.titel)}</span><span class="situatie__teaser">${esc(s.teaser)}</span></span>
                ${rondes[s.id] ? `<span class="situatie__status situatie__status--${E.UITKOMSTEN[rondes[s.id]].soort}">${esc(E.UITKOMSTEN[rondes[s.id]].titel)}</span>` : ''}
              </label>`).join('')}
          </div>
        </fieldset>
        <button class="knop knop--groot" data-actie="begin" data-key="begin">Begin het gesprek</button>
        <p class="start__klein">Een oefensimulatie, geïnspireerd op principieel onderhandelen. Alles in deze app is fictief. Er wordt niets verstuurd; je voortgang blijft in deze browser.</p>
      </section>
    </main>`;
  }

  /* ---------- Spelscherm ---------- */

  function renderSpel() {
    const sp = S.spel;
    const toonCoach = hulp() && !S.coachGezien;
    return `${kop(true)}
    <main class="spel" id="inhoud" data-pane="${sp.pane}" data-modus="${sp.modus}">
      <section class="kolom kolom--gesprek" aria-label="Gesprek met Ruud">
        ${ruudKaart()}
        ${toonCoach ? coach() : ''}
        ${tabs()}
      </section>
      ${hulp() ? `<section class="kolom kolom--notities" aria-labelledby="notities-titel">${notities()}</section>` : ''}
      <section class="kolom kolom--werkblad" aria-labelledby="werkblad-titel">${werkblad()}</section>
      <nav class="onderbalk" aria-label="Onderdelen">
        ${[['gesprek', 'Gesprek'], ['werkblad', 'Werkblad']].concat(hulp() ? [['notities', 'Notities']] : []).map(([id, t]) => `
          <button class="onderbalk__knop" data-actie="pane" data-id="${id}" aria-pressed="${sp.pane === id}" data-key="pane-${id}">${t}${id === 'notities' ? ` <span class="teller">${Object.keys(sp.kennis).length}</span>` : ''}</button>`).join('')}
      </nav>
    </main>`;
  }

  function ruudKaart() {
    const sp = S.spel;
    const r = sp.ruud;
    let bij = '';
    if (r.bij === 'opening') bij = 'Ruud opent het gesprek';
    else if (r.bij === 'voorstel') bij = 'Over je voorstel';
    else bij = 'Jij vroeg: ' + r.bij;
    return `<article class="ruud${ui.animeerRuud ? ' ruud--nieuw' : ''}" aria-labelledby="ruud-naam">
      <div class="ruud__portret">${ruudSVG(r.expr, 'ruud__svg')}</div>
      <div class="ruud__tekst">
        <p class="ruud__naam" id="ruud-naam">Ruud Hermsen <span>beheerder van De Schakel</span></p>
        <p class="ruud__bij">${esc(bij)}</p>
        <blockquote class="ruud__quote">${esc(r.tekst)}</blockquote>
        ${sp.eerder.length ? `<details class="ruud__eerder" data-open="eerder" ${ui.open.eerder ? 'open' : ''}><summary>Eerder gezegd (${sp.eerder.length})</summary><ol>${sp.eerder.map((e) => `<li><span class="ruud__eerder-bij">${esc(e.bij === 'opening' ? 'Opening' : e.bij === 'voorstel' ? 'Over je voorstel' : e.bij)}</span>${esc(e.tekst)}</li>`).join('')}</ol></details>` : ''}
      </div>
    </article>`;
  }

  function coach() {
    return `<aside class="coach" aria-label="Zo werkt het">
      <ol>
        <li><strong>Ruud zegt nee.</strong> Stel vragen om te ontdekken waarom.</li>
        <li><strong>Zoek uit wat vastligt.</strong> Lees het dossier en vraag na bij je eigen mensen.</li>
        <li><strong>Pas je werkblad aan</strong> en leg het voorstel aan Ruud voor. Hij reageert op wat er staat.</li>
      </ol>
      <button class="knop knop--stil" data-actie="coach-weg" data-key="coach">Begrepen</button>
    </aside>`;
  }

  function tabs() {
    const sp = S.spel;
    const s = scn();
    const nieuwN = beschikbareNavragen(s, sp).filter((a) => sp.nieuw.includes('n-' + a.id)).length;
    const nieuwV = beschikbareVragen(s, sp).filter((a) => sp.nieuw.includes(a.id)).length;
    const t = [['vraag', 'Vraag Ruud', nieuwV], ['navragen', 'Vraag na', nieuwN], ['dossier', 'Dossier', 0]];
    return `<div class="tabs" role="tablist" aria-label="Wat wil je doen?">
      ${t.map(([id, label, n]) => `<button role="tab" id="tab-${id}" class="tabs__tab" aria-selected="${sp.tab === id}" aria-controls="paneel" data-actie="tab" data-id="${id}" data-key="tab-${id}" tabindex="${sp.tab === id ? 0 : -1}">${label}${n ? `<span class="tabs__nieuw" aria-label="${n} nieuw">${n}</span>` : ''}</button>`).join('')}
    </div>
    <div class="paneel" role="tabpanel" id="paneel" aria-labelledby="tab-${sp.tab}">
      ${sp.tab === 'vraag' ? vragenPaneel() : sp.tab === 'navragen' ? navragenPaneel() : dossierPaneel()}
    </div>`;
  }

  function vragenPaneel() {
    const sp = S.spel;
    const s = scn();
    const lijst = beschikbareVragen(s, sp);
    const groepen = [
      ['waarom', 'Waarom zegt hij nee?', (a) => a.groep === 'waarom'],
      ['zeggen', 'Wat je kunt voorleggen', (a) => a.groep === 'voorstel' || a.groep === 'persoon'],
      ['praktisch', 'Praktische zaken', (a) => a.groep === 'praktisch'],
    ];
    return groepen.map(([id, titel, f]) => {
      const items = lijst.filter(f);
      if (!items.length) return '';
      return `<div class="vraaggroep"><h3 class="vraaggroep__titel">${titel}</h3><div class="vraaggroep__lijst">
        ${items.map((a) => {
          const gedaan = !!sp.gevraagd[a.id];
          const nieuw = sp.nieuw.includes(a.id);
          return `<button class="vraag${gedaan ? ' vraag--gedaan' : ''}${nieuw ? ' vraag--nieuw' : ''}" data-actie="vraag" data-id="${a.id}" data-key="vraag-${a.id}">
            <span class="vraag__tekst">${esc(a.tekst)}</span>
            ${gedaan ? '<span class="vraag__status">Gevraagd, tik om terug te lezen</span>' : nieuw ? '<span class="vraag__status vraag__status--nieuw">Nieuw</span>' : ''}
          </button>`;
        }).join('')}
      </div></div>`;
    }).join('');
  }

  function navragenPaneel() {
    const sp = S.spel;
    const s = scn();
    return `<p class="paneel__intro">Berichten aan je eigen mensen. Wat zij zeggen, weet Ruud niet vanzelf.</p>
    <div class="berichten">${beschikbareNavragen(s, sp).map((a) => {
      const antw = sp.navraag[a.id];
      const vraag = a.tekst.indexOf(':') > -1 ? hoofd(a.tekst.slice(a.tekst.indexOf(':') + 1).trim()) : a.tekst;
      const nieuw = sp.nieuw.includes('n-' + a.id);
      return `<div class="bericht${antw ? ' bericht--beantwoord' : ''}">
        <button class="bericht__vraag" data-actie="navraag" data-id="${a.id}" data-key="nav-${a.id}" ${antw ? 'aria-disabled="true"' : ''}>
          <span class="bericht__icoon">${ICOON.tel}</span>
          <span class="bericht__inhoud"><span class="bericht__wie">${esc(a.wie)}${nieuw && !antw ? ' <span class="label-nieuw">Nieuw</span>' : ''}</span><span class="bericht__tekst">${esc(vraag)}</span></span>
          <span class="bericht__actie">${antw ? 'Verstuurd' : 'Stuur'}</span>
        </button>
        ${antw ? `<p class="bericht__antwoord">${esc(antw)}</p>` : ''}
      </div>`;
    }).join('')}</div>`;
  }

  function dossierPaneel() {
    const sp = S.spel;
    const s = scn();
    const ic = { voorwaarden: ICOON.doc, mail: ICOON.mail, lijst: ICOON.doc, plattegrond: ICOON.kaart };
    return `<div class="dossier">${s.documenten.map((d) => `
      <button class="docknop${sp.gelezen[d.id] ? ' docknop--gelezen' : ''}" data-actie="doc" data-id="${d.id}" data-key="doc-${d.id}">
        <span class="docknop__icoon">${ic[d.soort] || ICOON.doc}</span>
        <span class="docknop__tekst"><span class="docknop__titel">${esc(d.titel)}</span><span class="docknop__sub">${esc(d.sub || '')}</span></span>
        ${sp.gelezen[d.id] ? '<span class="docknop__status">Gelezen</span>' : ''}
      </button>`).join('')}</div>`;
  }

  /* ---------- Notities (alleen met hulp) ---------- */

  function notities() {
    const sp = S.spel;
    const s = scn();
    const cats = [
      ['belang', 'Wat Ruud belangrijk vindt'],
      ['regel', 'Afspraken en regels'],
      ['eigen', 'Jullie kant'],
      ['feit', 'Goed om te weten'],
    ];
    const ids = Object.keys(sp.kennis).sort((a, b) => sp.kennis[a].stap - sp.kennis[b].stap);
    const leeg = !ids.length;
    return `<div class="notities">
      <div class="notities__kop">
        <h2 id="notities-titel">Wat je weet</h2>
        <button class="knop knop--zacht knop--klein" data-actie="denk" data-key="denk">${ICOON.lamp} Denkvraag</button>
      </div>
      ${ui.denk ? `<p class="denkvraag" role="status">${esc(ui.denk)}</p>` : ''}
      ${leeg ? '<p class="notities__leeg">Nog niets. Wat je ontdekt door te vragen, te lezen en na te vragen, verschijnt hier.</p>' : cats.map(([c, titel]) => {
        const items = ids.filter((id) => s.info[id] && s.info[id].cat === c);
        if (!items.length) return '';
        return `<div class="notitiegroep notitiegroep--${c}"><h3>${titel}</h3><ul>${items.map((id) => `<li>${esc(s.info[id].tekst)}</li>`).join('')}</ul></div>`;
      }).join('')}
    </div>`;
  }

  /* ---------- Werkblad ---------- */

  function werkblad() {
    const sp = S.spel;
    const s = scn();
    const z = E.zicht(sp.kennis, false);
    const c = E.bereken(s, sp.voorstel, z);
    const v = c.v;
    const aandacht = (id) => (hulp() && ui.aandacht === id ? ' blok--aandacht' : '');
    const kleur = hulp();

    const eindtijden = D.BASIS.eindtijden.map((t) => `
      <label class="seg">
        <input type="radio" name="eind" value="${t}" data-veld="eind" ${v.eind === t ? 'checked' : ''} data-key="eind-${t}">
        <span>${t}</span>
      </label>`).join('');

    const opruim = s.opruimOpties.map((o) => `
      <label class="keuze">
        <input type="radio" name="opruimen" value="${o.id}" data-veld="opruimen" ${v.opruimen === o.id ? 'checked' : ''} data-key="opr-${o.id}">
        <span class="keuze__label">${esc(o.label)}</span>
        <span class="keuze__prijs">${o.prijs ? E.eur(o.prijs) : 'geen kosten'}</span>
      </label>`).join('');

    let ploeg = '';
    if (c.opt.soort === 'ploeg') {
      const blijven = z.comm ? s.commissie.filter((t) => E.tijd(t) >= c.klaar).length : null;
      ploeg = `<div class="ploeg">
        <span class="ploeg__label" id="ploeg-label">Opruimers uit de commissie</span>
        <div class="stepper" role="group" aria-labelledby="ploeg-label">
          <button class="stepper__knop" data-actie="ploeg" data-d="-1" aria-label="Eén opruimer minder" ${v.ploeg <= D.BASIS.ploegMin ? 'disabled' : ''} data-key="ploeg-min">${ICOON.min}</button>
          <output class="stepper__waarde" aria-live="polite">${v.ploeg}</output>
          <button class="stepper__knop" data-actie="ploeg" data-d="1" aria-label="Eén opruimer meer" ${v.ploeg >= D.BASIS.ploegMax ? 'disabled' : ''} data-key="ploeg-plus">${ICOON.plus}</button>
        </div>
        <span class="ploeg__poppen" aria-hidden="true">${Array.from({ length: D.BASIS.ploegMax }, (_, i) => `<span class="pop${i < v.ploeg ? ' pop--aan' : ''}">${ICOON.poppetje}</span>`).join('')}</span>
        <p class="ploeg__info">Klaar rond ${E.fmt(c.klaar)}.${z.comm ? ` ${blijven >= v.ploeg ? 'Genoeg commissieleden kunnen tot dan blijven.' : `Tot dan kunnen er ${E.telwoord(blijven)} blijven.`}` : (hulp() ? ' Wie kan blijven, weet je nog niet.' : '')}</p>
      </div>`;
    }

    const mensen = s.volwassenen.map((p0) => {
      const p = P(p0.id);
      const aan = v.begeleiders.includes(p.id);
      const tot = z.volw ? p.tot : '?';
      const vroeg = z.volw && kleur && aan && E.tijd(p.tot) < c.zaalLeeg;
      return `<label class="mens${aan ? ' mens--aan' : ''}">
        <input type="checkbox" value="${p.id}" data-veld="persoon" ${aan ? 'checked' : ''} data-key="mens-${p.id}">
        <span class="mens__avatar" aria-hidden="true">${initialen(p.naam)}</span>
        <span class="mens__tekst">
          <span class="mens__naam">${esc(p.naam)}</span>
          <span class="mens__meta">${esc(p.rol)}${z.ehbo && p.ehbo ? ' <span class="badge">EHBO</span>' : ''} <span class="mens__tot${vroeg ? ' mens__tot--vroeg' : ''}">tot ${tot}</span></span>
        </span>
      </label>`;
    }).join('');

    const bev = `<label class="mens mens--bev${v.beveiliger ? ' mens--aan' : ''}">
        <input type="checkbox" data-veld="beveiliger" ${v.beveiliger ? 'checked' : ''} data-key="bev">
        <span class="mens__avatar mens__avatar--bev" aria-hidden="true">B</span>
        <span class="mens__tekst"><span class="mens__naam">Beveiliger</span><span class="mens__meta">inhuren, ${E.eur(D.BASIS.beveiliger.prijs)} <span class="mens__tot">tot ${D.BASIS.beveiliger.tot}</span></span></span>
      </label>`;

    const normBekend = weet('k-norm');
    const telTekst = `${hoofd(E.telwoord(c.binnen.length))} in de zaal${v.buiten ? ', één buiten' : ''}`;

    const contactOpties = v.begeleiders.map((id) => P(id)).map((p) => `<option value="${p.id}" ${v.contact === p.id ? 'selected' : ''}>${esc(p.naam)} (${esc(p.rol)}${z.volw ? ', tot ' + p.tot : ''})</option>`).join('');
    const buitenOpties = v.begeleiders.map((id) => P(id)).concat(v.beveiliger ? [E.persoon(s, 'beveiliger')] : []).map((p) => `<option value="${p.id}" ${v.buiten === p.id ? 'selected' : ''}>${esc(p.naam)}</option>`).join('');

    return `<div class="werkblad">
      <header class="werkblad__kop">
        <h2 id="werkblad-titel">Jullie voorstel</h2>
        <p>Het begint als het plan van vorig jaar. Pas aan wat nodig is.</p>
      </header>

      <div class="opdracht">
        <p><strong>Opdracht van de leerlingenraad:</strong> feest tot 23:00, en in elk geval niet eerder dan ${s.minEind}.</p>
        <ul class="opdracht__feiten">
          <li>${s.bezoekers} leerlingen</li>
          <li>Budget ${E.eur(s.budget)}</li>
          ${s.briefing.map((b) => `<li class="opdracht__nieuw">${esc(b)}</li>`).join('')}
        </ul>
      </div>

      ${avondbalk(c, z)}

      <fieldset class="blok${aandacht('eindtijd')}" id="sec-eindtijd">
        <legend>Eindtijd van de muziek</legend>
        <div class="segment">${eindtijden}</div>
      </fieldset>

      <fieldset class="blok${aandacht('opruimen')}" id="sec-opruimen">
        <legend>Opruimen</legend>
        <div class="keuzelijst">${opruim}</div>
        ${ploeg}
      </fieldset>

      <fieldset class="blok${aandacht('begeleiders')}" id="sec-begeleiders">
        <legend>Begeleiders</legend>
        <div class="mensen">${mensen}${bev}</div>
        <p class="blok__voet">${telTekst}${normBekend ? `. Nodig volgens de voorwaarden: ${E.telwoord(c.norm)} tot de zaal leeg is` : ''}.</p>
      </fieldset>

      <div class="blok${aandacht('contact')}" id="sec-contact">
        <label class="blok__titel" for="veld-contact">Contactpersoon tot de afsluiting</label>
        <select id="veld-contact" data-veld="contact" data-key="contact">
          <option value="">Nog niemand</option>
          ${contactOpties}
        </select>
        <p class="blok__voet">Kies uit de begeleiders die je hebt aangevinkt.</p>
      </div>

      <fieldset class="blok${aandacht('buiten')}" id="sec-buiten">
        <legend>Vertrek en geluid</legend>
        <p class="blok__sub" id="ophalen-label">Vertrek en ophalen</p>
        <div class="segment segment--breed" role="radiogroup" aria-labelledby="ophalen-label">
          <label class="seg"><input type="radio" name="ophalen" value="achter" data-veld="ophalen" ${v.ophalen === 'achter' ? 'checked' : ''} data-key="oph-achter"><span>Zij-uitgang, Lindelaan</span></label>
          <label class="seg"><input type="radio" name="ophalen" value="voor" data-veld="ophalen" ${v.ophalen === 'voor' ? 'checked' : ''} data-key="oph-voor"><span>Voorkant, Marktweg</span></label>
        </div>
        <label class="blok__sub" for="veld-buiten">Buiten bij de uitgang, vanaf 22:00</label>
        <select id="veld-buiten" data-veld="buiten" data-key="buiten">
          <option value="">Niemand</option>
          ${buitenOpties}
        </select>
        <p class="blok__sub" id="geluid-label">Geluid</p>
        <div class="segment segment--breed" role="radiogroup" aria-labelledby="geluid-label">
          <label class="seg"><input type="radio" name="geluid" value="normaal" data-veld="geluid" ${v.geluid !== 'zacht' ? 'checked' : ''} data-key="gel-normaal"><span>Zoals altijd</span></label>
          <label class="seg"><input type="radio" name="geluid" value="zacht" data-veld="geluid" ${v.geluid === 'zacht' ? 'checked' : ''} data-key="gel-zacht"><span>Bas omlaag na 22:30</span></label>
        </div>
      </fieldset>

      ${kassabon(c, s)}

      <div class="werkblad__acties">
        <button class="knop knop--groot" data-actie="voorstel" data-key="voorstel">Leg voorstel voor aan Ruud</button>
        <button class="knop knop--link" data-actie="geen-akkoord" data-key="geen">Geen akkoord sluiten</button>
      </div>
    </div>`;
  }

  function avondbalk(c, z) {
    const start = E.tijd('19:30');
    const eind = E.tijd('00:30');
    const pct = (t) => Math.max(0, Math.min(100, ((t - start) / (eind - start)) * 100));
    const seg = (a, b, klas, label) => `<span class="balk__seg balk__seg--${klas}" style="left:${pct(a)}%;width:${Math.max(0.8, pct(b) - pct(a))}%" title="${label}"></span>`;
    const opruim = c.klaar !== null;
    const teLaat = c.afsluit > E.tijd('00:00');
    const tikken = ['20:00', '21:00', '22:00', '23:00', '00:00'];
    const toonSlot = weet('k-sluit');
    const samenvatting = `Muziek uit om ${E.fmt(c.eind)}, zaal leeg om ${E.fmt(c.zaalLeeg)}${opruim ? `, opgeruimd om ${E.fmt(c.klaar)}` : ''}, deur op slot om ${E.fmt(c.afsluit)}.`;
    return `<figure class="balk" aria-label="De avond volgens dit voorstel">
      <div class="balk__baan">
        ${seg(start, c.eind, 'feest', 'Feest')}
        ${seg(c.eind, c.zaalLeeg, 'leeg', 'Leegloop')}
        ${opruim ? seg(c.zaalLeeg, c.klaar, 'opruim', 'Opruimen') : ''}
        ${seg(opruim ? c.klaar : c.zaalLeeg, Math.min(c.afsluit, eind), 'ronde', 'Afsluitronde')}
        ${toonSlot ? `<span class="balk__slot" style="left:${pct(E.tijd('00:00'))}%"></span>` : ''}
        ${c.afsluit > eind ? '<span class="balk__over" aria-hidden="true">verder</span>' : ''}
      </div>
      <div class="balk__as" aria-hidden="true">${tikken.map((t) => `<span style="left:${pct(E.tijd(t))}%">${t}</span>`).join('')}</div>
      <figcaption class="balk__tekst">
        <span class="balk__sleutel"><i class="k k--feest"></i>Feest tot ${E.fmt(c.eind)}</span>
        ${opruim ? `<span class="balk__sleutel"><i class="k k--opruim"></i>${c.opt.soort === 'beheerder' ? 'Ruud ruimt op' : 'Opruimen'} tot ${E.fmt(c.klaar)}</span>` : ''}
        <span class="balk__sleutel${toonSlot && teLaat && hulp() ? ' balk__sleutel--mis' : ''}"><i class="k k--ronde"></i>Deur op slot ${E.fmt(c.afsluit)}</span>
        <span class="sr-only">${samenvatting}</span>
      </figcaption>
    </figure>`;
  }

  function kassabon(c, s) {
    const over = c.totaal - s.budget;
    return `<section class="bon" aria-labelledby="bon-titel">
      <h3 id="bon-titel">Kosten</h3>
      <dl>${c.kosten.map((k) => `<div class="bon__regel"><dt>${esc(k.label)}</dt><dd>${E.eur(k.bedrag)}</dd></div>`).join('')}</dl>
      <p class="bon__totaal${over > 0 ? ' bon__totaal--over' : ''}"><span>Totaal</span><strong>${E.eur(c.totaal)}</strong></p>
      <p class="bon__budget">${over > 0 ? `${E.eur(over)} meer dan het budget van ${E.eur(s.budget)}` : `Binnen het budget van ${E.eur(s.budget)}, nog ${E.eur(-over)} over`}</p>
    </section>`;
  }

  /* ---------- Gevolgen ---------- */

  function renderGevolgen() {
    const sp = S.spel;
    const s = scn();
    const type = E.uitkomst(s, sp);
    const u = E.UITKOMSTEN[type];
    const anim = ui.animeerAvond && !minderBeweging();

    let midden = '';
    if (sp.getekend) {
      const av = E.avond(s, sp.getekend);
      midden = `<header class="avond__kop">
          <p class="avond__dag">Vrijdagavond</p>
          <h1 id="avond-titel">De avond in De Schakel</h1>
          <p>Zo loopt het feest met de afspraken die jullie tekenden.</p>
        </header>
        <ol class="tijdlijn${anim ? ' tijdlijn--anim' : ''}">
          ${av.events.map((e, i) => `<li class="tl tl--${e.status}" style="--i:${i}">
            <span class="tl__tijd">${esc(e.label)}</span>
            <span class="tl__punt">${ICOON[e.status] || ICOON.info}</span>
            <p class="tl__tekst">${esc(e.tekst)}<span class="sr-only">${e.status === 'mis' ? ' Dit gaat mis.' : e.status === 'ok' ? ' Dit gaat goed.' : ''}</span></p>
          </li>`).join('')}
        </ol>`;
    } else {
      const ga = sp.geenAkkoord;
      const reden = E.REDENEN.find((r) => r.id === ga.reden);
      let nu = 'Jullie hebben nog geen afspraken met De Schakel. Ruud: "Kom maar terug als je het rond hebt."';
      if (s.haalbaar === false && ga.vervolg === 'brug' && weet('e-brug')) nu = 'Jullie bellen Sporthal De Brug. Daar mag het feest tot 23:30, voor €690. De feestbus van 23:15 past daar wel bij.';
      else if (s.haalbaar === false && ga.vervolg === 'brug') nu = 'Jullie gaan Sporthal De Brug bellen. Of die vrijdag nog vrij is en wat het kost, weten jullie nog niet.';
      else if (s.haalbaar !== false) nu = 'Ruud haalt zijn schouders op. "Jammer. Ik had het graag geregeld." De commissie heeft nog geen zaal.';
      midden = `<header class="avond__kop">
          <p class="avond__dag">Na het gesprek</p>
          <h1 id="avond-titel">Geen handtekening</h1>
          <p>Je reden: ${esc(reden ? reden.tekst : '')}</p>
          ${ga.toelichting ? `<p class="avond__toelichting">Je toelichting: "${esc(ga.toelichting)}"</p>` : ''}
        </header>
        <p class="avond__nu">${esc(nu)}</p>`;
    }

    return `${kop(true)}
    <main class="avond" id="inhoud" aria-labelledby="avond-titel">
      ${midden}
      <section class="uitkomst uitkomst--${u.soort}${anim ? ' uitkomst--anim' : ''}" aria-live="polite">
        <p class="uitkomst__klein">Uitkomst</p>
        <h2>${esc(u.titel)}</h2>
        <p>${esc(u.tekst)}</p>
      </section>
      <div class="avond__acties">
        <button class="knop knop--groot" data-actie="naar-reflectie" data-key="naar-reflectie">Kijk terug op deze ronde</button>
      </div>
    </main>`;
  }

  /* ---------- Reflectie ---------- */

  function renderReflectie() {
    const r = S.spel.reflectie;
    return `${kop(true)}
    <main class="smal" id="inhoud" aria-labelledby="refl-titel">
      <h1 id="refl-titel">Eerst even zelf</h1>
      <p class="smal__lead">Twee korte vragen, voordat je de terugblik ziet. Je antwoorden worden niet beoordeeld. Ze komen terug in je terugblik.</p>
      <div class="veld">
        <label for="r1">Welke informatie veranderde jouw aanpak?</label>
        <textarea id="r1" rows="3" data-tekst="r1" data-key="r1">${esc(r.r1)}</textarea>
      </div>
      <div class="veld">
        <label for="r2">Wat zou je bij een volgende poging anders doen?</label>
        <textarea id="r2" rows="3" data-tekst="r2" data-key="r2">${esc(r.r2)}</textarea>
      </div>
      <button class="knop knop--groot" data-actie="naar-terugblik" data-key="naar-terugblik">Naar de terugblik</button>
    </main>`;
  }

  /* ---------- Terugblik ---------- */

  function renderTerugblik() {
    const sp = S.spel;
    const s = scn();
    const t = E.terugblik(s, sp);
    const nxt = E.volgendScenario(s.id);
    const statusTekst = {
      vooraf: 'Ontdekt door te vragen of te lezen, vóór je eerste voorstel.',
      later: 'Ontdekt door te vragen, na een eerste voorstel.',
      bezwaar: 'Pas duidelijk toen Ruud je voorstel afwees.',
      niet: 'Niet ontdekt.',
    };
    const statusSoort = { vooraf: 'ok', later: 'ok', bezwaar: 'half', niet: 'mis' };
    const r = sp.reflectie;
    const route = t.route;

    return `${kop(true)}
    <main class="terugblik" id="inhoud" aria-labelledby="tb-titel">
      <header class="terugblik__kop">
        <p class="terugblik__situatie">Terugblik op "${esc(s.titel)}"</p>
        <h1 id="tb-titel">${esc(t.uitkomst.titel)}</h1>
        <p class="terugblik__lead">${esc(t.kern)}</p>
        <p class="terugblik__route">${esc(routeZin(route))}</p>
      </header>

      <div class="terugblik__raster">
        <section class="tb tb--belangen">
          <h2>Wat er achter het nee zat</h2>
          <p class="tb__model">Principe: belangen achter standpunten</p>
          <ul class="tb__lijst">${t.belangen.map((b) => `<li class="tb__item tb__item--${statusSoort[b.status]}"><span class="tb__icoon">${ICOON[statusSoort[b.status] === 'half' ? 'info' : statusSoort[b.status]]}</span><span><strong>${esc(b.label)}</strong><br>${statusTekst[b.status]}</span></li>`).join('')}</ul>
        </section>

        <section class="tb tb--aannames">
          <h2>Wat je wel en niet had nagevraagd</h2>
          <p class="tb__model">Principe: toets aan feiten en criteria, niet aan hoop</p>
          ${t.aannames.length ? `<ul class="tb__lijst">${t.aannames.map((a) => `<li class="tb__item tb__item--${a.gecontroleerd ? 'ok' : a.gevolg && a.gevolg.startsWith('Dit ging') ? 'mis' : 'half'}"><span class="tb__icoon">${ICOON[a.gecontroleerd ? 'ok' : a.gevolg && a.gevolg.startsWith('Dit ging') ? 'mis' : 'info']}</span><span><strong>${esc(a.label)}</strong><br>${a.gecontroleerd ? 'Nagevraagd.' : 'Niet nagevraagd. ' + esc(a.gevolg || '')}</span></li>`).join('')}</ul>` : '<p>Er was niets na te vragen voor dit voorstel.</p>'}
        </section>

        ${t.aansluiting.length ? `<section class="tb tb--aansluiting">
          <h2>Hoe je afspraken aansloten</h2>
          <p class="tb__model">Principe: opties die voor beide kanten werken</p>
          <ul class="tb__lijst tb__lijst--compact">${t.aansluiting.map((a) => `<li class="tb__item tb__item--${a.ok ? 'ok' : 'mis'}"><span class="tb__icoon">${ICOON[a.ok ? 'ok' : 'mis']}</span><span>${esc(a.label)}<span class="sr-only">${a.ok ? ', klopt' : ', klopt niet'}</span></span></li>`).join('')}</ul>
        </section>` : ''}

        ${t.persoon.length ? `<section class="tb tb--persoon">
          <h2>Persoon en probleem</h2>
          <p class="tb__model">Principe: onderscheid de persoon van het probleem</p>
          ${t.persoon.map((p) => `<p>${esc(p)}</p>`).join('')}
        </section>` : ''}

        ${r.r1 || r.r2 ? `<section class="tb tb--eigen">
          <h2>Jouw antwoorden</h2>
          ${r.r1 ? `<p class="tb__vraag">Welke informatie veranderde jouw aanpak?</p><p class="tb__citaat">${esc(r.r1)}</p>` : ''}
          ${r.r2 ? `<p class="tb__vraag">Wat zou je bij een volgende poging anders doen?</p><p class="tb__citaat">${esc(r.r2)}</p>` : ''}
        </section>` : ''}

        <section class="tb tb--volgende">
          <h2>Volgende oefenstap</h2>
          <p>${esc(t.volgende)}</p>
        </section>
      </div>

      <details class="model">
        <summary>Waar komen deze principes vandaan?</summary>
        <p>De spelregels zijn geïnspireerd op principieel onderhandelen van Fisher, Ury en Patton: onderscheid de persoon van het probleem, kijk naar belangen in plaats van standpunten, bedenk opties waar beide kanten iets aan hebben en beoordeel voorstellen aan de hand van objectieve criteria. Dit spel is een vereenvoudigde oefenomgeving. Het is niet wetenschappelijk gevalideerd en garandeert geen succes in het echt.</p>
        <p><a href="https://www.pon.harvard.edu/tag/principled-negotiation/" target="_blank" rel="noopener">Meer over principled negotiation (Harvard, Engelstalig)</a></p>
      </details>

      <div class="terugblik__acties">
        <button class="knop knop--groot" data-actie="nieuwe-ronde" data-key="nieuwe-ronde">Nieuwe ronde: ${esc(nxt.titel)}</button>
        <button class="knop knop--zacht" data-actie="zelfde-opnieuw" data-key="zelfde">Deze situatie opnieuw</button>
        <button class="knop knop--link" data-actie="andere-situatie" data-key="andere">Andere situatie kiezen</button>
      </div>
    </main>`;
  }

  function routeZin(r) {
    const n = (x, een, meer) => (x === 0 ? 'geen ' + meer : x + ' ' + (x === 1 ? een : meer));
    const delen = [
      'stelde je ' + n(r.vragen, 'vraag', 'vragen') + ' aan Ruud',
      r.navragen ? 'vroeg je ' + r.navragen + ' keer iets na bij je eigen mensen' : 'vroeg je niets na bij je eigen mensen',
      'las je ' + n(r.documenten, 'document', 'documenten'),
    ];
    if (r.voorstellen) delen.push('deed je ' + n(r.voorstellen, 'voorstel', 'voorstellen') + (r.afgewezen ? ', waarvan ' + r.afgewezen + ' afgewezen' : ''));
    else delen.push('deed je geen voorstel');
    return 'In deze ronde ' + delen.slice(0, -1).join(', ') + ' en ' + delen[delen.length - 1] + '.';
  }

  /* ---------- Dialogen ---------- */

  function openDialoog(d) {
    ui.dlg = d;
    ui.dlgTerug = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    tekenDialoog();
    if (!$dlg.open) {
      if (typeof $dlg.showModal === 'function') $dlg.showModal();
      else $dlg.setAttribute('open', '');
    }
    const eerste = $dlg.querySelector('[data-autofocus]') || $dlg.querySelector('button, [href], input, select, textarea');
    if (eerste) eerste.focus();
  }

  function sluitDialoog() {
    if (!ui.dlg) return;
    ui.dlg = null;
    if ($dlg.open) {
      if (typeof $dlg.close === 'function') $dlg.close();
      else $dlg.removeAttribute('open');
    }
  }

  $dlg.addEventListener('close', () => {
    const terug = ui.dlgTerug;
    ui.dlg = null;
    $dlg.innerHTML = '';
    window.setTimeout(() => {
      if (ui.scrollWerkblad) {
        ui.scrollWerkblad = false;
        const doel = $app.querySelector('.blok--aandacht') || $app.querySelector('.kolom--werkblad');
        if (doel) doel.scrollIntoView({ block: 'start', behavior: minderBeweging() ? 'auto' : 'smooth' });
        const veld = doel && doel.querySelector('input, select');
        if (veld) { veld.focus({ preventScroll: true }); return; }
      }
      const el = terug ? $app.querySelector(`[data-key="${terug}"]`) : null;
      if (el) el.focus({ preventScroll: true });
      else { const h = $app.querySelector('h1, h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
    }, 0);
  });
  $dlg.addEventListener('click', (e) => {
    if (e.target === $dlg) sluitDialoog(); // klik op de achtergrond
  });

  function tekenDialoog() {
    const d = ui.dlg;
    if (!d) return;
    let html = '';
    if (d.type === 'doc') html = dlgDocument(d.id);
    else if (d.type === 'reactie') html = dlgReactie();
    else if (d.type === 'geen') html = dlgGeen();
    else if (d.type === 'docent') html = dlgDocent();
    else if (d.type === 'opnieuw') html = dlgOpnieuw();
    $dlg.className = 'dlg dlg--' + d.type;
    $dlg.innerHTML = '<div class="dlg__binnen">' + html + '</div>';
  }

  const sluitKnop = '<button class="dlg__sluit" data-actie="sluit" aria-label="Sluiten"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>';

  function dlgDocument(id) {
    const s = scn();
    const d = s.documenten.find((x) => x.id === id);
    let inhoud = '';
    if (d.soort === 'plattegrond') inhoud = plattegrond();
    else if (d.soort === 'voorwaarden') inhoud = `<ol class="papier__artikelen">${d.regels.map((r) => `<li>${esc(r.t)}</li>`).join('')}</ol>`;
    else if (d.soort === 'mail') inhoud = d.regels.map((r) => `<p>${esc(r.t)}</p>`).join('');
    else inhoud = `<ul class="papier__lijst">${d.regels.map((r) => `<li>${esc(r.t)}</li>`).join('')}</ul>`;
    return `${sluitKnop}
      <article class="papier papier--${d.soort}">
        <h2 id="dlg-titel">${esc(d.titel)}</h2>
        ${d.sub ? `<p class="papier__sub">${esc(d.sub)}</p>` : ''}
        ${inhoud}
        ${d.voet ? `<p class="papier__voet">${esc(d.voet)}</p>` : ''}
      </article>
      <div class="dlg__acties"><button class="knop" data-actie="sluit" data-autofocus>Terug naar het gesprek</button></div>`;
  }

  function plattegrond() {
    return `<figure class="kaart">
      <svg viewBox="0 0 420 300" role="img" aria-labelledby="kaart-tekst" focusable="false">
        <rect width="420" height="300" fill="#FBF9FF"/>
        ${[30, 92, 154, 216, 278, 340].map((x) => `<g transform="translate(${x} 10)"><path d="M0 22 L22 6 L44 22 L44 46 L0 46 Z" fill="#E7DDF7" stroke="#B9A7DA"/><rect x="17" y="30" width="10" height="16" fill="#B9A7DA"/></g>`).join('')}
        <text x="210" y="74" text-anchor="middle" class="kaart__klein">woningen</text>
        <rect x="0" y="80" width="420" height="30" fill="#D9D3E3"/>
        <text x="16" y="100" class="kaart__straat">Lindelaan</text>
        <rect x="70" y="128" width="280" height="112" rx="6" fill="#FFFFFF" stroke="#7947BA" stroke-width="2.5"/>
        <text x="210" y="178" text-anchor="middle" class="kaart__titel">Grote zaal</text>
        <text x="210" y="198" text-anchor="middle" class="kaart__klein">De Schakel</text>
        <rect x="282" y="122" width="40" height="10" rx="3" fill="#B8361F"/>
        <text x="302" y="146" text-anchor="middle" class="kaart__klein">zij-uitgang</text>
        <rect x="360" y="124" width="44" height="40" rx="4" fill="#EFEAF6" stroke="#B9A7DA"/>
        <text x="382" y="148" text-anchor="middle" class="kaart__mini">fietsen</text>
        <rect x="186" y="236" width="48" height="10" rx="3" fill="#1C7A4E"/>
        <text x="210" y="228" text-anchor="middle" class="kaart__klein">hoofdingang</text>
        <rect x="0" y="252" width="420" height="20" fill="#D9D3E3"/>
        <text x="16" y="267" class="kaart__straat">Marktweg</text>
        ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<rect x="${24 + i * 44}" y="278" width="34" height="18" rx="3" fill="none" stroke="#B9A7DA" stroke-dasharray="3 3"/>`).join('')}
        <text x="400" y="292" text-anchor="end" class="kaart__mini">parkeerplaats</text>
      </svg>
      <figcaption id="kaart-tekst">De zaal ligt tussen twee straten. De zij-uitgang komt uit op de Lindelaan, waar mensen wonen. De hoofdingang ligt aan de Marktweg, met de parkeerplaats ervoor.</figcaption>
    </figure>`;
  }

  function dlgReactie() {
    const sp = S.spel;
    const r = sp.reactie;
    if (!r) return '';
    if (!r.akkoord) {
      return `${sluitKnop}
        <div class="reactie">
          <div class="reactie__ruud">${ruudSVG('nee', 'reactie__svg')}</div>
          <div>
            <h2 id="dlg-titel" class="reactie__titel">Ruud over je voorstel</h2>
            <blockquote class="reactie__quote">${esc(r.tekst)}</blockquote>
          </div>
        </div>
        <div class="dlg__acties"><button class="knop" data-actie="nakijken" data-autofocus>Terug naar het werkblad</button></div>`;
    }
    const s = scn();
    const z = E.zicht(sp.kennis, false);
    const c = E.bereken(s, sp.voorstel, z);
    const v = c.v;
    const naam = (id) => E.persoon(s, id).naam;
    const namen = (ids) => ids.map((id, i) => (i === 0 ? naam(id) : E.klein(naam(id))));
    const regels = [
      ['Eindtijd muziek', v.eind],
      ['Opruimen', c.opt.soort === 'ploeg' ? `${E.telwoord(v.ploeg)} commissieleden na afloop` : c.opt.label],
      ['Begeleiders', E.lijst(namen(v.begeleiders).concat(v.beveiliger ? [v.begeleiders.length ? 'een beveiliger' : 'Een beveiliger'] : [])) || 'geen'],
      ['Contactpersoon', v.contact ? naam(v.contact) : 'geen'],
      ['Vertrek', v.ophalen === 'voor' ? 'via de Marktweg' : 'via de Lindelaan'],
    ];
    if (v.buiten) regels.push(['Buiten bij de uitgang', naam(v.buiten)]);
    if (v.geluid === 'zacht') regels.push(['Geluid', 'bas omlaag na 22:30']);
    regels.push(['Kosten', E.eur(c.totaal)]);
    return `${sluitKnop}
      <div class="reactie">
        <div class="reactie__ruud">${ruudSVG('ja', 'reactie__svg')}</div>
        <div>
          <h2 id="dlg-titel" class="reactie__titel">Ruud wil tekenen</h2>
          <blockquote class="reactie__quote">${esc(r.tekst)}</blockquote>
        </div>
      </div>
      <section class="formulier" aria-label="Afsprakenformulier">
        <h3>Afspraken winterfeest</h3>
        <dl>${regels.map(([k, w]) => `<div><dt>${esc(k)}</dt><dd>${esc(w)}</dd></div>`).join('')}</dl>
        <div class="formulier__handtekeningen"><span>Ruud Hermsen</span><span>Feestcommissie</span></div>
      </section>
      <div class="dlg__acties">
        <button class="knop" data-actie="teken" data-autofocus>Tekenen</button>
        <button class="knop knop--zacht" data-actie="nakijken">Nog iets nakijken</button>
      </div>`;
  }

  function dlgGeen() {
    const s = scn();
    const sp = S.spel;
    const alt = weet('f-alternatief');
    return `${sluitKnop}
      <h2 id="dlg-titel">Geen akkoord sluiten</h2>
      <p>Je stopt het gesprek zonder handtekening. Waarom?</p>
      <form class="geenform" onsubmit="return false">
        <fieldset>
          <legend class="sr-only">Reden</legend>
          ${E.REDENEN.map((r) => `<label class="keuze keuze--blok"><input type="radio" name="reden" value="${r.id}"><span class="keuze__label">${esc(r.tekst)}</span></label>`).join('')}
        </fieldset>
        ${alt ? `<fieldset><legend>Wat doen jullie nu?</legend>
          <label class="keuze keuze--blok"><input type="radio" name="vervolg" value="brug"><span class="keuze__label">Sporthal De Brug proberen</span></label>
          <label class="keuze keuze--blok"><input type="radio" name="vervolg" value="later" checked><span class="keuze__label">Later opnieuw met Ruud praten</span></label>
        </fieldset>` : ''}
        <div class="veld"><label for="geen-toel">Toelichting (mag leeg blijven)</label><textarea id="geen-toel" rows="2"></textarea></div>
        <p class="fout" role="alert"></p>
      </form>
      <div class="dlg__acties">
        <button class="knop" data-actie="bevestig-geen">Stop zonder akkoord</button>
        <button class="knop knop--zacht" data-actie="sluit">Toch verder praten</button>
      </div>`;
  }

  function dlgOpnieuw() {
    return `${sluitKnop}
      <h2 id="dlg-titel">Opnieuw</h2>
      <div class="dlg__lijst">
        <button class="knop knop--zacht knop--vol" data-actie="zelfde-opnieuw" data-autofocus>Deze situatie opnieuw beginnen</button>
        <button class="knop knop--zacht knop--vol" data-actie="andere-situatie">Naar het begin, andere situatie kiezen</button>
        <button class="knop knop--link" data-actie="wis-alles">Voortgang in deze browser wissen</button>
      </div>`;
  }

  function dlgDocent() {
    return `${sluitKnop}
      <div class="docent">
        <h2 id="dlg-titel">Voor de docent</h2>
        <p class="docent__lead">Dit paneel staat los van het spel. Leerlingen hebben het niet nodig.</p>

        <h3>Leerdoel</h3>
        <p>Leerlingen oefenen één vaardigheid: <strong>achterhalen wat de ander nodig heeft, voordat je met een oplossing komt.</strong></p>

        <h3>Waarom een simulator?</h3>
        <p>De leerling handelt in een situatie die terugpraat. Keuzes hebben gevolgen die pas op de avond zelf zichtbaar worden. Zo ervaar je het verschil tussen een voorstel dat goed klinkt en een voorstel dat werkt, zonder echte risico's. Tijdens het spel blijft de beheerder in zijn rol; de uitleg komt pas na afloop. Er zit geen chatbot of taalmodel in: alle reacties en spelregels zijn vooraf ontworpen en elke uitkomst is te verklaren.</p>

        <h3>Het model achter de spelregels</h3>
        <p>Principieel onderhandelen van Fisher, Ury en Patton, vertaald naar spelmechanismen:</p>
        <dl class="docent__model">
          <div><dt>Persoon en probleem</dt><dd>Ruud is niet het probleem. Opmerkingen over hem of beloftes leveren niets op; vragen over de avond wel.</dd></div>
          <div><dt>Belangen, niet standpunten</dt><dd>Achter "niet tot elf uur" zitten zorgen die je kunt ontdekken. Toegeven op de eindtijd lost ze niet op.</dd></div>
          <div><dt>Opties voor beide kanten</dt><dd>Het werkblad laat veel combinaties toe. Per situatie zijn er meerdere uitvoerbare akkoorden, niet één goed antwoord.</dd></div>
          <div><dt>Objectieve criteria</dt><dd>Huurvoorwaarden, manuren, vertrektijden en budget zijn toetsbaar. De avond rekent alles door.</dd></div>
        </dl>
        <p><a href="https://www.pon.harvard.edu/tag/principled-negotiation/" target="_blank" rel="noopener">Bron: Program on Negotiation, Harvard (Engelstalig)</a></p>

        <h3>Vereenvoudigingen</h3>
        <ul>
          <li>Eén gesprekspartner met vaste reacties. Toon en formulering tellen niet mee, alleen keuzes en afspraken.</li>
          <li>Tijden rekenen in blokken van vijf minuten. Mensen houden zich precies aan hun opgegeven tijd.</li>
          <li>Huurvoorwaarden, vergunning en bedragen zijn fictief en geen echte regelgeving.</li>
          <li>Het spel is geïnspireerd op het model, maar niet wetenschappelijk gevalideerd. Het garandeert geen succes in het echt.</li>
        </ul>

        <h3>Korte nabespreking</h3>
        <ul>
          <li>Wanneer wist je genoeg om een voorstel te doen? Hoe merkte je dat?</li>
          <li>Welk nee van Ruud bleek over iets anders te gaan dan je eerst dacht?</li>
          <li>Welke aanname over je eigen mensen klopte niet?</li>
          <li>Wanneer is geen akkoord beter dan een slecht akkoord?</li>
        </ul>

        <details class="docent__details">
          <summary>Demonstratieroute voor het webinar (bevat een oplossing)</summary>
          <ol>
            <li>Kies "Vorig jaar" en "Met hulp". Klik direct op <em>Leg voorstel voor aan Ruud</em>: het plan van vorig jaar. Ruud weigert vanwege het opruimen.</li>
            <li>Laat zien wat een snelle reparatie doet: kies Glans en de voorkant, en leg opnieuw voor. Ruud tekent, maar zegt wat hij aanneemt. Teken en laat de avond zien: begeleiders vertrekken te vroeg.</li>
            <li>Kies <em>Deze situatie opnieuw</em>. Vraag nu eerst: "Waarom niet tot elf uur?", "Was er na afloop nog iemand van school?" en "Hoeveel werk is het opruimen?". De notities vullen zich.</li>
            <li>Open de huurvoorwaarden en vraag na in de docentengroep en de commissie-app. De tijden verschijnen op het werkblad.</li>
            <li>Bouw het voorstel: 22:30, vier opruimers, mevrouw Yilmaz als contactpersoon, Yilmaz, Visser, Amrani en Peeters als begeleiders, vertrek via de Marktweg. Ruud tekent zonder aannames; de avond klopt.</li>
          </ol>
        </details>

        <details class="docent__details">
          <summary>Wat er per situatie speelt (spoiler)</summary>
          <ul>
            <li><strong>Vorig jaar.</strong> Ruud stond tot half twee alleen op te ruimen en had niemand van school bij de afsluiting. Uitvoerbaar om 22:30 met een eigen ploeg of om 23:00 met Glans.</li>
            <li><strong>Groter feest.</strong> De overlast zat in het vertrek langs de Lindelaan, niet in de muziek. Nodig: vertrek via de Marktweg en iemand buiten bij de uitgang. Een beveiliger kan die rol nemen, maar is geen contactpersoon.</li>
            <li><strong>Krappe bezetting.</strong> Na een incident wil Ruud iemand van school en iemand met EHBO tot het einde. Met minder mensen en een kleiner budget is 22:30 haalbaar, 23:00 niet.</li>
            <li><strong>Nieuwe regels.</strong> Een vergunning tot 22:00 botst met de ondergrens van de leerlingenraad en de bus van 23:15. Er is geen uitvoerbaar akkoord: de goede uitkomst is beargumenteerd niet tekenen, eventueel met De Brug als alternatief.</li>
          </ul>
        </details>

        <h3>Voortgang</h3>
        <p>Voortgang blijft alleen in deze browser. Er gaat niets naar een server.</p>
        <button class="knop knop--link" data-actie="wis-alles">Voortgang wissen</button>
      </div>`;
  }

  /* ---------- Renderen ---------- */

  function render() {
    const actief = document.activeElement;
    const sleutel = actief && actief.dataset ? actief.dataset.key : null;
    const inDialoog = actief && $dlg.contains(actief);

    let html = '';
    if (S.scherm === 'start' || !S.spel) {
      S.scherm = 'start';
      html = renderStart();
    } else if (S.scherm === 'spel') html = renderSpel();
    else if (S.scherm === 'gevolgen') html = renderGevolgen();
    else if (S.scherm === 'reflectie') html = renderReflectie();
    else if (S.scherm === 'terugblik') html = renderTerugblik();
    $app.innerHTML = html;
    document.body.dataset.scherm = S.scherm;

    if (sleutel && !inDialoog) {
      const el = $app.querySelector(`[data-key="${sleutel}"]`);
      if (el) el.focus({ preventScroll: true });
    }
    if (ui.scrollRuud) {
      ui.scrollRuud = false;
      const kaart = $app.querySelector('.ruud');
      if (kaart) {
        const r = kaart.getBoundingClientRect();
        if (r.top < 0 || r.top > window.innerHeight * 0.6) kaart.scrollIntoView({ block: 'start', behavior: minderBeweging() ? 'auto' : 'smooth' });
      }
    }
    ui.animeerRuud = false;
    ui.animeerAvond = false;
    bewaar();
  }

  /* ---------- Events ---------- */

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-actie]');
    if (!el) return;
    if (el.getAttribute('aria-disabled') === 'true' && el.dataset.actie === 'navraag') return;
    const f = ACTIES[el.dataset.actie];
    if (!f) return;
    e.preventDefault();
    f(el);
    render();
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.veld) { veldGewijzigd(el); return; }
    if (el.dataset.actieChange) {
      const f = ACTIES[el.dataset.actieChange];
      if (f) { f(el); render(); }
    }
  });

  document.addEventListener('toggle', (e) => {
    const el = e.target;
    if (el && el.dataset && el.dataset.open) ui.open[el.dataset.open] = el.open;
  }, true);

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.tekst && S.spel) {
      S.spel.reflectie[el.dataset.tekst] = el.value;
      bewaar();
    }
  });

  // Pijltjestoetsen in de tabs
  document.addEventListener('keydown', (e) => {
    const tab = e.target.closest && e.target.closest('[role="tab"]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const tabsEl = [...tab.parentElement.querySelectorAll('[role="tab"]')];
    let i = tabsEl.indexOf(tab);
    if (e.key === 'ArrowLeft') i = (i - 1 + tabsEl.length) % tabsEl.length;
    if (e.key === 'ArrowRight') i = (i + 1) % tabsEl.length;
    if (e.key === 'Home') i = 0;
    if (e.key === 'End') i = tabsEl.length - 1;
    e.preventDefault();
    S.spel.tab = tabsEl[i].dataset.id;
    render();
    const nieuw = $app.querySelector(`[data-key="tab-${S.spel.tab}"]`);
    if (nieuw) nieuw.focus();
  });

  /* Opgeslagen spel: altijd beginnen op het startscherm of waar je was, maar nooit in een dialoog */
  if (S.scherm !== 'start' && !S.spel) S.scherm = 'start';
  render();
})();
