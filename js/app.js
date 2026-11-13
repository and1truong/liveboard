/* App shell — sidebar, topbar (search, bell, role switcher, theme),
   view outlet, demo-controls panel. Boot + render loop. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  const ui = () => DCM.ui;
  let lastRoute = null;

  const NAV = [
    { id: 'campaigns', label: 'Campaigns', href: '#/campaigns' },
    { id: 'myteam', label: 'My team', href: '#/my-team' },
    { id: 'unowned', label: 'Unowned', href: '#/unowned', badge: () => DCM.sel.unowned().length, tone: 'amber' },
    { id: 'approvals', label: 'Approvals', href: '#/approvals', badge: () => DCM.sel.pendingApprovals().length, tone: 'blue' },
    { id: 'audit', label: 'Audit log', href: '#/audit' },
    { id: 'admin', label: 'Admin', href: '#/admin' },
  ];

  function shell() {
    document.getElementById('app').innerHTML =
      '<aside class="side"><div class="side__logo"><span class="side__mark">◨</span> Deprecation<b>CM</b></div>' +
      '<nav id="sidenav">' + NAV.map(n => '<a class="nav__i" data-nav="' + n.id + '" href="' + n.href + '"><span>' + n.label + '</span><span class="nav__badge" data-badge="' + n.id + '"></span></a>').join('') + '</nav>' +
      '<div class="side__foot muted">mockup · no backend · <a href="#" id="reset2">reset data</a></div></aside>' +
      '<div class="main"><header class="top">' +
      '<div class="top__search"><input id="gsearch" class="input input--search" type="search" placeholder="Search services, APIs, libraries, callers…  ( / )" aria-label="Global search"><div id="searchdrop" class="searchdrop" hidden></div></div>' +
      '<button class="iconbtn" id="themebtn" title="Toggle theme">◐</button>' +
      '<div class="bellwrap"><button class="iconbtn" id="bell" aria-label="Notifications">◔<span class="bell__n" id="belln" hidden></span></button><div id="belldrop" class="belldrop" hidden></div></div>' +
      '<select id="rolesel" class="input rolesel" aria-label="Switch role"></select>' +
      '<div class="top__user" id="userchip"></div>' +
      '</header><main id="view" class="view" tabindex="-1"></main></div>' +
      '<details class="demo" id="demopanel"><summary>Demo controls</summary><div id="demobody"></div></details>';
  }

  function chrome() {
    const u = DCM.sel.user();
    const r = DCM.router.match();
    const nav = DCM.router.navFor(r.name);
    document.querySelectorAll('.nav__i').forEach(a => a.classList.toggle('nav__i--on', a.dataset.nav === nav));
    NAV.forEach(n => {
      const b = document.querySelector('[data-badge="' + n.id + '"]');
      if (!b) return;
      const v = n.badge ? n.badge() : 0;
      b.textContent = v || ''; b.className = 'nav__badge nav__badge--' + (n.tone || 'grey'); b.hidden = !v;
    });
    // role select — owner seats labelled by role so the hand-off is visible
    const rs = document.getElementById('rolesel');
    rs.innerHTML = DCM.store.state.users.map(x =>
      '<option value="' + x.id + '" ' + (x.id === u.id ? 'selected' : '') + '>' +
      (x.role === 'owner'
        ? DCM.ui.esc(x.title) + ' (' + DCM.ui.esc(x.name) + ', ' + DCM.ui.esc((x.location || '').split(',')[0]) + ')'
        : DCM.ui.esc(x.title) + ' — ' + DCM.ui.esc(x.name)) + '</option>').join('');
    document.getElementById('userchip').innerHTML = DCM.ui.avatar(u.name) + '<div><b>' + DCM.ui.esc(u.name) + '</b><span class="muted">' + DCM.ui.esc(u.title) + (u.teamId ? ' · ' + DCM.ui.esc(DCM.sel.team(u.teamId).name) : '') + (u.location ? ' · ' + DCM.ui.esc(u.location) : '') + '</span></div>';
    // bell count — a handled owner notification stops being unread for everyone
    const unread = DCM.store.state.notifications.filter(n => !n.read && !n.handledBy && DCM.sel.notifMatch(u, n)).length;
    const bn = document.getElementById('belln');
    bn.hidden = !unread; bn.textContent = unread;
    // theme
    document.documentElement.dataset.theme = DCM.store.state.theme;
    demoPanel();
  }

  /* ---------------- topbar search ---------------- */
  function searchWire() {
    const inp = document.getElementById('gsearch'), drop = document.getElementById('searchdrop');
    function results(q) {
      q = q.toLowerCase();
      const S = DCM.store.state, out = [];
      S.campaigns.forEach(c => { if ((c.name + ' ' + c.target).toLowerCase().indexOf(q) >= 0) out.push({ t: c.targetType, label: c.name + ' — ' + c.target, sub: c.status, href: '#/campaigns/' + c.id }); });
      S.consumers.forEach(c => { if (c.caller.toLowerCase().indexOf(q) >= 0) out.push({ t: 'caller', label: c.caller, sub: (DCM.sel.camp(c.campaignId) || {}).name, href: '#/consumers/' + c.id }); });
      S.catalog.forEach(c => { if (c.name.toLowerCase().indexOf(q) >= 0) out.push({ t: c.type, label: c.name, sub: 'catalog', href: '#/campaigns/new' }); });
      return out.slice(0, 12);
    }
    inp.addEventListener('input', () => {
      const q = inp.value.trim();
      if (!q) { drop.hidden = true; return; }
      const rs = results(q);
      drop.innerHTML = rs.length ? rs.map((r, i) => '<a class="searchdrop__i" data-i="' + i + '" href="' + r.href + '"><span class="pill">' + r.t + '</span><div><b>' + DCM.ui.esc(r.label) + '</b><span class="muted">' + DCM.ui.esc(r.sub || '') + '</span></div></a>').join('')
        : '<div class="searchdrop__e muted">No matches for “' + DCM.ui.esc(q) + '”</div>';
      drop.hidden = false;
      drop.querySelectorAll('a').forEach(a => a.onclick = () => { drop.hidden = true; inp.value = ''; });
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Escape') drop.hidden = true; });
    document.addEventListener('click', e => { if (!e.target.closest('.top__search')) drop.hidden = true; });
    document.addEventListener('keydown', e => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); }
    });
  }

  /* ---------------- bell ---------------- */
  function bellWire() {
    const btn = document.getElementById('bell'), drop = document.getElementById('belldrop');
    btn.onclick = e => {
      e.stopPropagation();
      if (!drop.hidden) { drop.hidden = true; return; }
      const u = DCM.sel.user();
      const list = DCM.store.state.notifications.filter(n => DCM.sel.notifMatch(u, n)).slice().reverse().slice(0, 15);
      drop.innerHTML = '<div class="belldrop__h"><b>Notifications</b><button class="btn btn--ghost btn--sm" id="markread">Mark all read</button></div>' +
        (list.length ? list.map(n =>
          '<a class="belldrop__i' + (n.read || n.handledBy ? '' : ' belldrop__i--un') + '" href="' + (n.consumerId ? '#/consumers/' + n.consumerId : '#/campaigns/' + n.campaignId) + '">' +
          '<span class="belldrop__k belldrop__k--' + n.kind + '"></span><div><b>' + DCM.ui.esc(n.title) + '</b><div class="muted">' + DCM.ui.esc(n.body) + '</div>' +
          (n.handledBy ? '<div class="belldrop__hnd">✓ Handled by ' + (n.handledBy === u.id ? 'you' : DCM.ui.esc(DCM.sel.uname(n.handledBy))) + '</div>' : '') +
          '<div class="muted belldrop__t">' + DCM.ui.fmtDT(n.at) + '</div></div></a>').join('')
          : '<div class="belldrop__e muted">Nothing for ' + DCM.ui.esc(u.title) + ' yet</div>') +
        '<div class="belldrop__f muted"><a href="#/campaigns/' + (DCM.store.state.campaigns.find(c => ['Announced', 'Migrating', 'Ready to retire', 'Retiring'].indexOf(c.status) >= 0) || DCM.store.state.campaigns[0]).id + '/notifications">Preview Slack messages</a> — announcement, reminder, escalation.</div>';
      drop.hidden = false;
      drop.querySelectorAll('a').forEach(a => a.onclick = () => drop.hidden = true);
      const mr = drop.querySelector('#markread');
      if (mr) mr.onclick = () => { DCM.act.markNotifsRead(); drop.hidden = true; };
    };
    document.addEventListener('click', e => { if (!e.target.closest('.bellwrap')) drop.hidden = true; });
  }

  /* ---------------- demo controls ---------------- */
  function demoPanel() {
    const U = DCM.ui, S = DCM.store.state, sel = DCM.sel;
    const activeCons = S.consumers.filter(c => { const cp = sel.camp(c.campaignId); return ['Announced', 'Migrating', 'Ready to retire', 'Retiring'].indexOf(cp.status) >= 0; });
    const retiring = S.campaigns.find(c => c.status === 'Retiring');
    document.getElementById('demobody').innerHTML =
      '<label class="demo__l">Role<select id="d-role" class="input">' +
      S.users.map(x => '<option value="' + x.id + '" ' + (x.id === S.userId ? 'selected' : '') + '>' + U.esc(x.title) + '</option>').join('') + '</select></label>' +
      '<label class="demo__l">Fast-forward days<input id="d-ff" type="number" min="1" max="90" value="5" class="input"></label>' +
      '<button class="btn btn--sm" id="d-ffgo">Fast-forward →</button>' +
      '<label class="demo__l">Consumer<select id="d-cons" class="input">' +
      activeCons.map(c => { const cp = sel.camp(c.campaignId); return '<option value="' + c.id + '">' + U.esc(c.caller) + ' · ' + U.esc(cp.name) + ' · ' + sel.lastUsage(c) + '/d</option>'; }).join('') + '</select></label>' +
      '<div class="demo__row"><button class="btn btn--sm" id="d-zero">usage → 0</button><button class="btn btn--sm" id="d-spike">spike usage</button></div>' +
      '<label class="demo__l">Signal<select id="d-sig" class="input">' +
      S.campaigns.filter(c => sel.signalsOf(c.id).length).map(c => '<option value="' + c.id + '">' + U.esc(c.name) + '</option>').join('') + '</select></label>' +
      '<div class="demo__row"><button class="btn btn--sm" id="d-sigfail">fail signal</button><button class="btn btn--sm" id="d-sigok">repair signal</button></div>' +
      (retiring ? '<button class="btn btn--sm btn--danger-ghost" id="d-cd">⚡ new usage in cooldown (' + U.esc(retiring.name) + ')</button>' : '') +
      '<div class="demo__l">Owners & reassignment</div>' +
      '<div class="demo__row"><button class="btn btn--sm" id="d-rareq">simulate reassign request</button>' +
      '<button class="btn btn--sm" id="d-handover">hand over primary</button></div>' +
      '<button class="btn btn--sm" id="d-clearsec">clear secondary (blocked)</button>' +
      '<button class="btn btn--sm" id="d-reset">Reset demo data</button>' +
      '<div class="muted demo__note">Simulated today: <b>' + U.esc(DCM.store.today()) + '</b>' + (S.clockOffset ? ' (+' + S.clockOffset + 'd)' : '') + '</div>';
    const on = (s, fn) => { const b = document.getElementById(s); if (b) b.onclick = fn; };
    document.getElementById('d-role').onchange = e => DCM.act.setUser(e.target.value);
    on('d-ffgo', () => { const n = +document.getElementById('d-ff').value || 1; DCM.act.fastForward(Math.min(90, n)); DCM.ui.toast('Fast-forwarded ' + n + 'd — signals auto-ran, gates re-evaluated'); });
    on('d-zero', () => { const id = document.getElementById('d-cons').value; DCM.act.setConsumerZero(id); DCM.ui.toast('Usage → 0 for ' + sel.cons(id).caller); });
    on('d-spike', () => { const id = document.getElementById('d-cons').value; DCM.act.spikeConsumer(id); DCM.ui.toast('Spiked ' + sel.cons(id).caller, 'warn'); });
    on('d-sigfail', () => { DCM.act.simulateSignalFailure(document.getElementById('d-sig').value, true); DCM.ui.toast('Signal failed — gate re-evaluated', 'warn'); });
    on('d-sigok', () => { DCM.act.simulateSignalFailure(document.getElementById('d-sig').value, false); DCM.ui.toast('Signal repaired'); });
    on('d-cd', () => { const caller = DCM.act.simulateUsage(retiring.id); DCM.ui.toast('New usage from ' + caller + ' — cooldown aborted', 'warn'); });
    on('d-rareq', () => {
      const id = document.getElementById('d-cons').value;
      try { const tn = DCM.act.simulateReassignRequest(id); DCM.ui.toast('Reassignment request filed by ' + tn + ' — see Approvals', 'warn'); }
      catch (e) { DCM.ui.toast(e.message, 'err'); }
    });
    on('d-handover', () => {
      const id = document.getElementById('d-cons').value;
      const cp = sel.camp(sel.cons(id).campaignId);
      const prev = S.userId;
      if (!sel.isOwner(cp, S.users.find(x => x.id === prev)) && S.users.find(x => x.id === prev).role !== 'admin')
        DCM.act.setUser(cp.owners.primary); // act as the primary owner for the demo
      try { const nm = DCM.act.handoverPrimaryDemo(cp.id); DCM.ui.toast('Primary seat handed to ' + nm); }
      catch (e) { DCM.act.setUser(prev); DCM.ui.toast(e.message, 'err'); }
    });
    on('d-clearsec', () => {
      const id = document.getElementById('d-cons').value;
      const cp = sel.camp(sel.cons(id).campaignId);
      try { DCM.act.setSecondaryOwner(cp.id, null, 'demo clear'); DCM.ui.toast('cleared?!', 'warn'); }
      catch (e) { DCM.ui.toast('Blocked: ' + e.message, 'err'); }
    });
    on('d-reset', () => { DCM.act.resetData(); DCM.ui.toast('Demo data reset'); });
  }

  /* ---------------- render loop ---------------- */
  function renderView() {
    const r = DCM.router.match();
    if (r.name === 'wizard' && lastRoute !== 'wizard' && DCM.views.wizardReset) DCM.views.wizardReset();
    if (r.name === 'wizard' && lastRoute === 'wizard' && DCM.views.wizardCollect) DCM.views.wizardCollect();
    lastRoute = r.name;
    const view = document.getElementById('view');
    view.scrollTop = 0;
    const fn = DCM.views[r.name] || DCM.views.campaigns;
    fn(view, r.params);
    chrome(); // refresh badges/bell after view actions too
  }

  function boot() {
    if (!DCM.router) { window.addEventListener('load', boot, { once: true }); return; }
    shell();
    searchWire();
    bellWire();
    document.getElementById('rolesel').onchange = e => DCM.act.setUser(e.target.value);
    document.getElementById('themebtn').onclick = () => DCM.act.setTheme(DCM.store.state.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('reset2').onclick = e => { e.preventDefault(); DCM.act.resetData(); };
    DCM.store.subscribe(renderView);
    window.addEventListener('hashchange', renderView);
    renderView();
  }

  DCM.app = { renderView, chrome };
  document.addEventListener('DOMContentLoaded', boot);
})();
