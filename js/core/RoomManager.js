/* RoomManager – pokój klasowy (dodatek): uczniowie głosują z telefonów, klasa widzi wynik i rozmawia.
   Zasady: głosy są anonimowe, uczniowie wybierają tylko gotowe odpowiedzi (nic nie piszą), wynik pokazuje
   prowadzący, a decyzję w grze nadal podejmuje klasa po rozmowie. Bez pokoju aplikacja działa jak dotąd.
   Połączeniem zajmuje się js/kapi-room.js – nie zmieniaj tego pliku tutaj, tylko w repozytorium CappyRoom. */
(function (PH8) {
  'use strict';
  const { esc } = PH8.util;
  const C = PH8.core;
  const t = (k, p) => PH8.t(k, p);
  const L = (v) => PH8.L(v);
  const icon = (n) => PH8.icon(n);
  const KR = window.CappyRoom;
  const MIN_VOTES = 5;  // mniej głosów = brak wyniku
  const FEW = 3;        // w pytaniach o postawy nie pokazujemy grup mniejszych niż 3 osoby

  function cfg() {
    const q = new URLSearchParams(location.search), c = { app: 'pokonajh8', lang: C.SettingsManager.get('lang'), nicks: 'generated', minResults: MIN_VOTES };
    if (!/^https?:$/.test(location.protocol)) c.joinUrl = 'https://app.cappysoft.pl/Pokonaj-H8/';
    if (/^\d+$/.test(q.get('broker') || '')) { c.brokers = ['ws://127.0.0.1:' + q.get('broker')]; c.rtc = false; } // testy: node tools/broker.js
    if (q.has('local')) c.local = true;                                                                  // pokaz między kartami bez internetu
    return c;
  }

  /* --- Co w danej chwili można oddać pod głosowanie. Zwraca null, gdy nic. ---
     soft: pytanie o postawę, więc wynik jest zaokrąglony, a małe grupy ukryte. */
  const opts = (list) => list.map((x) => ({ id: x.id, text: L(x.label) }));
  const ADAPTERS = {
    'hejt-detector': (s) => {
      const q = s.phase === 'question' && s.queue[s.index];
      return q && { key: q.id, question: L(q.prompt), context: [q.context, q.relation].filter(Boolean).map(L).join(' '), options: opts(PH8.data.hejtDetector.categories) };
    },
    'social-media-challenge': (s) => {
      const q = s.phase === 'decide' && PH8.data.socialMedia.scenarios[0].turns[s.turn];
      return q && { key: q.id, soft: true, question: t('smc.whatDo'), context: L(q.situation), options: opts(q.actions) };
    },
    'twoja-decyzja': (s) => {
      const q = s.phase === 'scene' && PH8.data.decisionStories.stories[0].scenes[s.sceneId];
      return q && { key: s.sceneId + ':' + s.path.length, soft: true, question: t('td.what'), context: L(q.text), options: opts(q.choices) };
    },
    'bitwa-na-argumenty': (s) => {
      const after = s.phase === 'summary', q = (after || s.phase === 'round') && PH8.data.debate.topics.find((x) => x.id === s.topicId);
      return q && { key: q.id + (after ? ':2' : ':1'), soft: true, stance: q.id, after: after, question: L(q.statement), context: t('room.stanceNote'),
        options: ['yes', 'unsure', 'no'].map((k) => ({ id: k, text: t('room.stance.' + k) })) };
    }
  };

  let host = null, guest = null, bar = null, observer = null, attached = null, seen = '', shown = false;
  const stance = {};   // Bitwa na Argumenty: wynik sprzed debaty, do porównania
  const people = () => host.people.filter((p) => p.online && !p.pilot).length;

  /* ================= prowadzący ================= */
  function useHost(room) {
    host = room;
    room.on('people round vote closed status', () => { drawBar(); drawChip(); });
    room.on('end', () => { host = null; drawBar(); drawChip(); if (C.AppController.state.view === 'room') C.AppController.render(); });
    drawChip(); syncState(); sync();
  }
  function syncState() { if (host) host.setState({ lang: C.SettingsManager.get('lang'), help: String(C.SettingsManager.get('helpContacts') || '').slice(0, 600) }); }

  async function open(btn) {
    if (btn) btn.disabled = true;
    try { useHost(await KR.create(cfg())); C.AppController.render(); }
    catch (e) { if (btn) btn.disabled = false; C.UIManager.toast(KR.errorText(e, C.SettingsManager.get('lang')), 'error', 8000); }
  }

  function current() {
    if (!attached || !attached.module || attached.finished || !ADAPTERS[attached.def.id]) return null;
    const s = attached.module.getState();
    return s ? ADAPTERS[attached.def.id](s) || null : null;
  }

  /** Gra się przerysowała: jeśli pytanie jest już inne, stare głosowanie się kończy. */
  function sync() {
    const q = current(), key = q ? attached.def.id + '/' + q.key : '';
    if (key !== seen) { seen = key; shown = false; if (host && host.round) host.clearRound(); }
    drawBar();
  }

  function ask() {
    const q = current(); if (!host || !q) return;
    shown = false; C.GameManager.holdTimers();   // 30 sekund w grze nie ucieka w czasie głosowania
    host.openRound({ question: q.question, options: PH8.util.clone(q.options), anonymous: true, meta: { context: q.context } });
  }
  function reveal() {
    const q = current(); if (!host || !host.round || !q) return;
    host.showResults({ tally: false }); shown = true;
    if (q.stance && !q.after && host.round.tally) stance[q.stance] = host.round.tally;
    drawBar();
    bar.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }

  /** Etykieta słupka. W pytaniach o postawy: bez dokładnych liczb i bez wskazywania małych grup. */
  function label(n, total, soft) {
    if (!soft) return { w: total ? n / total * 100 : 0, text: n + ' · ' + Math.round(n / total * 100) + '%' };
    if (n < FEW) return { w: 0, text: t('room.few') };
    const p = Math.round(n / total * 20) * 5; return { w: p, text: t('room.about', { p: p }) };
  }

  function results(q, r) {
    if (r.tooFew || !r.tally) return '<p class="note">' + icon('shield') + '<span>' + esc(t('room.tooFew', { n: MIN_VOTES })) + '</span></p>';
    const before = q.after && stance[q.stance], sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const row = (o, tally, cls) => { const x = label(tally[o.id] || 0, sum(tally), q.soft); return '<span class="room-bar__track ' + cls + '"><span style="width:' + x.w + '%"></span></span><strong>' + esc(x.text) + '</strong>'; };
    return '<ul class="room-bar__results">' + q.options.map((o) => '<li><span class="room-bar__opt">' + esc(o.text) + '</span>' +
      (before ? '<span class="room-bar__row"><small>' + esc(t('room.before')) + '</small>' + row(o, before, 'is-before') + '</span><span class="room-bar__row"><small>' + esc(t('room.after')) + '</small>' + row(o, r.tally, '') + '</span>'
        : '<span class="room-bar__row">' + row(o, r.tally, '') + '</span>') + '</li>').join('') + '</ul>' +
      '<p class="note">' + icon('messages') + '<span>' + esc(t(q.stance ? 'room.talkStance' : q.soft ? 'room.talkSoft' : 'room.talk')) + '</span></p>';
  }

  function drawBar() {
    if (!bar) return;
    const q = current(), r = host && host.round; bar.hidden = !host || !q; if (bar.hidden) { bar.innerHTML = ''; return; }
    const n = people(), b = (a, ic, k, cls) => '<button type="button" class="btn ' + cls + '" data-room="' + a + '"' + (a === 'ask' && !n ? ' disabled' : '') + '>' + icon(ic) + esc(t(k)) + '</button>';
    const focus = bar.contains(document.activeElement) && document.activeElement.dataset.room;
    let html;
    if (!r) html = '<div class="row row--between"><span class="room-bar__info">' + icon('phone') + esc(q.stance ? t(q.after ? 'room.askAfter' : 'room.askBefore') : t('room.askLead')) + '</span>' + b('ask', 'hand', 'room.ask', 'btn--primary') + '</div>';
    else if (!shown) html = '<div class="row row--between"><span class="room-bar__info" role="status">' + icon('hourglass') + '<strong class="room-bar__count">' + r.count + ' / ' + Math.max(n, r.count) + '</strong> ' + esc(t('room.votes')) + '</span><span class="row">' + b('again', 'x', 'room.cancel', 'btn--ghost') + b('show', 'eye', 'room.show', 'btn--primary') + '</span></div>';
    else html = '<h2 class="h-sm">' + icon('users') + esc(t('room.result')) + '</h2>' + results(q, r) + '<div class="row row--end">' + b('ask', 'restart', 'room.askAgain', 'btn--ghost') + '</div>';
    bar.innerHTML = '<div class="room-bar__in">' + html + '</div>';
    if (focus) { const f = bar.querySelector('[data-room="' + focus + '"]') || bar.querySelector('button'); if (f) f.focus(); }
  }

  /** Kod pokoju w nagłówku: dla osób, które dołączają później. */
  function drawChip() {
    let c = document.getElementById('room-chip'); const box = document.querySelector('.app-toggles');
    if (!host || !box) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('button'); c.type = 'button'; c.id = 'room-chip'; c.className = 'btn btn--ghost room-chip'; c.addEventListener('click', showCode); box.prepend(c); }
    c.innerHTML = icon('phone') + '<span>' + esc(host.displayCode) + '</span><strong>' + people() + '</strong>'; c.setAttribute('aria-label', t('room.chip', { code: host.displayCode, n: people() }));
    c.classList.toggle('is-off', host.status !== 'connected');
  }
  function showCode() {
    if (!host) return; const el = document.createElement('div'); let ui;
    C.UIManager.modal({ title: t('room.joinTitle'), icon: 'phone', wide: true, body: el, onClose: () => { if (ui) ui.destroy(); } });
    ui = KR.ui.host(el, host, { lang: C.SettingsManager.get('lang'), end: false });
  }

  /* ================= telefon ucznia ================= */
  function useGuest(room) {
    guest = room; document.body.classList.add('is-guest');
    const el = document.createElement('div'); el.id = 'guest'; el.className = 'guest'; document.body.appendChild(el);
    let msg = '';
    const draw = () => {
      const s = room.state || {}, r = room.round; if (s.lang && s.lang !== C.I18n.lang) C.I18n.set(s.lang);
      const status = room.status, over = ['ended', 'kicked', 'left', 'replaced'].includes(status);
      let body;
      if (over) body = '<h1>' + esc(t('room.over')) + '</h1><p>' + esc(status === 'replaced' ? KR.errorText('replaced', C.I18n.lang) : t('room.overBody')) + '</p>';
      else if (r && r.open && !r.voted) body = '<p class="guest__ctx">' + esc((r.meta || {}).context || '') + '</p><h1>' + esc(r.question) + '</h1><div class="stack">' +
        r.options.map((o) => '<button type="button" class="choice" data-vote="' + esc(o.id) + '"><span class="choice__label">' + esc(o.text) + '</span></button>').join('') + '</div><p class="note">' + icon('shield') + '<span>' + esc(t('room.anon')) + '</span></p>';
      else if (r && r.open) body = '<h1>' + esc(t('room.voted')) + '</h1><p>' + esc(t('room.votedBody')) + '</p>';
      else if (r && r.result) body = '<h1>' + esc(t('room.look')) + '</h1><p>' + esc(t('room.lookBody')) + '</p>';
      else body = '<h1>' + esc(t('room.in')) + '</h1><p>' + esc(t('room.wait')) + '</p>';
      el.innerHTML = '<div class="guest__top">' + PH8.logo() + '<strong>Pokonaj H8</strong></div><main class="guest__main">' + (status === 'reconnecting' ? '<p class="note" role="status">' + icon('wifi') + '<span>' + esc(t('room.lost')) + '</span></p>' : '') + (msg ? '<p class="note" role="alert">' + icon('alert') + '<span>' + esc(msg) + '</span></p>' : '') + body + '</main>' +
        '<details class="guest__help"><summary>' + icon('lifebuoy') + esc(t('help.title')) + '</summary><p>' + esc(t('help.lead')) + '</p><ul>' + PH8.tl('help.who').map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' + (s.help ? '<p class="guest__contacts">' + esc(s.help) + '</p>' : '') + '<p>' + esc(t('help.urgent')) + '</p></details>' +
        '<p class="guest__foot"><button type="button" class="btn btn--ghost" data-leave>' + esc(t(over ? 'room.back' : 'room.leave')) + '</button><a href="https://cappysoft.pl" target="_blank" rel="noopener">© 2026 CappySoft.pl</a></p>';
    };
    let sig = ''; const maybe = () => { const s = JSON.stringify([room.state, room.round, room.status, msg]); if (s === sig) return; sig = s; const o = el.querySelector('details'), was = o && o.open; draw(); if (was) el.querySelector('details').open = true; };
    el.addEventListener('click', async (e) => {
      const v = e.target.closest('[data-vote]');
      if (v) { el.querySelectorAll('[data-vote]').forEach((x) => { x.disabled = true; }); try { msg = ''; await room.vote(v.dataset.vote); } catch (err) { msg = KR.errorText(err, C.I18n.lang); sig = ''; } maybe(); return; }
      if (e.target.closest('[data-leave]')) { try { room.leave(); } catch (err) { /* pokój już zamknięty */ } guest = null; el.remove(); document.body.classList.remove('is-guest'); history.replaceState(null, '', location.pathname + location.search); C.I18n.set(C.SettingsManager.get('lang')); C.AppController.go('splash', null, { force: true }); }
    });
    room.on('state round status end', maybe); maybe();
  }

  /* ================= ekran „Klasa z telefonami” ================= */
  function view(el) {
    const lang = C.SettingsManager.get('lang'), why = KR ? KR.support() : 'unsupported', games = C.GameManager.list();
    const on = games.filter((g) => ADAPTERS[g.id]), off = games.filter((g) => !ADAPTERS[g.id]);
    el.innerHTML = '<header class="view-head"><p class="kicker">' + icon('phone') + esc(t('room.kicker')) + '</p><h1 tabindex="-1">' + esc(t('room.title')) + '</h1><p class="lead">' + esc(t('room.lead')) + '</p></header>' +
      (why ? '<div class="callout callout--warn">' + icon('alert') + '<div><p>' + esc(KR ? KR.errorText(why, lang) : why) + '</p></div></div>' : '') +
      '<div class="grid-2 mt"><section class="panel"><h2>' + icon('presentation') + esc(t('room.teach')) + '</h2>' + (host ? '<div data-host></div><p class="mt">' + esc(t('room.opened')) + '</p>' : '<ol class="list-num">' + PH8.tl('room.steps').map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol><div class="row mt"><button type="button" class="btn btn--primary btn--lg" data-open' + (why ? ' disabled' : '') + '>' + icon('play') + esc(t('room.open')) + '</button></div>') +
        '<h3 class="h-sm mt">' + icon('hand') + esc(t('room.games')) + '</h3><div class="quick-list mt">' + on.map((g) => '<button type="button" class="quick-item" data-nav="instructions" data-nav-id="' + g.id + '">' + icon(g.icon) + '<span>' + esc(L(C.GameManager.meta(g.id).name)) + '</span></button>').join('') + '</div>' +
        '<p class="note mt">' + icon('messages') + '<span>' + esc(t('room.noGames', { games: off.map((g) => L(C.GameManager.meta(g.id).name)).join(', ') })) + '</span></p></section>' +
      '<div class="stack"><section class="panel"><h2>' + icon('key') + esc(t('room.code')) + '</h2>' + (host ? '<p>' + esc(t('room.codeHost')) + '</p>' : '<div data-join></div>') + '</section>' +
      '<section class="panel"><h2>' + icon('shieldCheck') + esc(t('room.safe')) + '</h2><ul class="list-check">' + PH8.tl('room.rules').map((x) => '<li>' + icon('check') + '<span>' + esc(x) + '</span></li>').join('') + '</ul></section></div></div>';
    if (why || !KR) return;
    const h = el.querySelector('[data-host]'), j = el.querySelector('[data-join]');
    if (h) KR.ui.host(h, host, { lang: lang });
    if (j) KR.ui.join(j, cfg(), { lang: lang, onJoin: useGuest });
    const b = el.querySelector('[data-open]'); if (b) b.addEventListener('click', () => open(b));
  }

  C.Views.room = view;
  C.RoomManager = {
    adapters: ADAPTERS, label: label,
    get host() { return host; }, get guest() { return guest; },
    /** Wywołuje GameManager po starcie gry. */
    attach(cur) {
      this.detach(); attached = cur; if (!ADAPTERS[cur.def.id]) return;
      bar = document.createElement('section'); bar.className = 'room-bar'; bar.hidden = true; bar.setAttribute('aria-label', t('room.kicker')); cur.root.after(bar);
      bar.addEventListener('click', (e) => { const a = (e.target.closest('[data-room]') || { dataset: {} }).dataset.room; if (a === 'ask') ask(); else if (a === 'show') reveal(); else if (a === 'again') { host.clearRound(); C.GameManager.releaseTimers(); drawBar(); } });
      observer = new MutationObserver(sync); observer.observe(cur.root, { childList: true }); sync();
    },
    detach() { if (observer) observer.disconnect(); observer = null; bar = null; attached = null; seen = ''; shown = false; if (host && host.round) host.clearRound(); },
    header() { drawChip(); syncState(); },
    /** Start strony: powrót do pokoju po odświeżeniu albo wejście z linku i kodu QR. */
    async boot() {
      if (!KR || KR.support()) return;
      try {
        const h = await KR.resumeHost(cfg()); if (h) return useHost(h);
        const g = await KR.resumeJoin(cfg()); if (g) return useGuest(g);
      } catch (e) { C.UIManager.toast(KR.errorText(e, C.SettingsManager.get('lang')), 'warn', 6000); }
      if (KR.parseJoin(location.hash)) C.AppController.go('room', null, { force: true });
    }
  };
})(window.PH8);
