/* Reusable UI primitives. Everything returns HTML strings; event wiring
   happens in the views via querySelector. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  const ui = {};

  ui.esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /* ---------- status pills ---------- */
  const TONE = {
    'Draft': 'grey', 'In review': 'amber', 'Announced': 'blue', 'Migrating': 'blue',
    'Ready to retire': 'green', 'Retiring': 'amber', 'Retired': 'grey', 'Paused': 'grey', 'Cancelled': 'grey',
    'Detected': 'grey', 'Notified': 'blue', 'Acknowledged': 'blue', 'In progress': 'blue',
    'Pending verification': 'amber', 'Migrated': 'green', 'Overdue': 'red',
    'Extension requested': 'amber', 'Extension approved': 'amber', 'Disputed': 'red',
    'Not applicable': 'grey', 'Unowned': 'red',
    'healthy': 'green', 'failing': 'red', 'stale': 'amber', 'ok': 'green', 'degraded': 'amber', 'outage': 'red', 'down': 'red',
    'low': 'green', 'medium': 'amber', 'high': 'red',
    'pending': 'amber', 'approved': 'green', 'rejected': 'red',
    'production': 'grey', 'staging': 'grey',
  };
  ui.pill = (label, tone) => '<span class="pill pill--' + (tone || TONE[label] || 'grey') + '">' + ui.esc(label) + '</span>';

  ui.avatar = (name, sm) => {
    const init = name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const hue = (name.charCodeAt(0) * 7 + name.length * 31) % 360;
    return '<span class="avatar' + (sm ? ' avatar--sm' : '') + '" style="--h:' + hue + '" title="' + ui.esc(name) + '">' + init + '</span>';
  };

  ui.progress = (done, total) => {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return '<div class="prog" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
      '<div class="prog__bar' + (pct === 100 ? ' prog__bar--done' : '') + '" style="width:' + pct + '%"></div>' +
      '<span class="prog__txt">' + done + '/' + total + '</span></div>';
  };

  ui.kpi = (label, value, sub, tone) =>
    '<div class="kpi kpi--' + (tone || 'grey') + '"><div class="kpi__v">' + value + '</div>' +
    '<div class="kpi__l">' + ui.esc(label) + '</div>' + (sub ? '<div class="kpi__s">' + sub + '</div>' : '') + '</div>';

  ui.empty = (title, body, action) =>
    '<div class="empty"><div class="empty__icon">◌</div><div class="empty__t">' + ui.esc(title) + '</div>' +
    (body ? '<div class="empty__b">' + body + '</div>' : '') + (action || '') + '</div>';

  ui.tabs = (items, current, mk) =>
    '<div class="tabs" role="tablist">' + items.map(i =>
      '<a role="tab" aria-selected="' + (i.id === current) + '" class="tab' + (i.id === current ? ' tab--on' : '') + '" href="' + mk(i.id) + '">' +
      ui.esc(i.label) + (i.count != null ? ' <span class="tab__n">' + i.count + '</span>' : '') + '</a>').join('') + '</div>';

  ui.stepper = (steps, cur) =>
    '<ol class="stepper">' + steps.map((s, i) =>
      '<li class="stepper__s' + (i < cur ? ' stepper__s--done' : i === cur ? ' stepper__s--on' : '') + '">' +
      '<span class="stepper__dot">' + (i < cur ? '✓' : i + 1) + '</span><span>' + ui.esc(s) + '</span></li>').join('') + '</ol>';

  /* ---------- SVG line chart (no libs) ---------- */
  ui.chart = (values, labels, opts) => {
    opts = opts || {};
    const w = opts.w || 640, h = opts.h || 150, pl = 34, pr = 8, pt = 10, pb = 22;
    const iw = w - pl - pr, ih = h - pt - pb;
    const max = Math.max(1, Math.max.apply(null, values));
    const x = i => pl + (i / Math.max(1, values.length - 1)) * iw;
    const y = v => pt + ih - (v / max) * ih;
    let line = '', area = '';
    values.forEach((v, i) => { line += (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1) + ' '; });
    area = line + 'L' + x(values.length - 1).toFixed(1) + ',' + (pt + ih) + ' L' + pl + ',' + (pt + ih) + ' Z';
    const grid = [0, 0.5, 1].map(f => {
      const gy = pt + ih - f * ih;
      return '<line class="chart__grid" x1="' + pl + '" y1="' + gy + '" x2="' + (w - pr) + '" y2="' + gy + '"/>' +
        '<text class="chart__yl" x="' + (pl - 5) + '" y="' + (gy + 3) + '">' + Math.round(max * f) + '</text>';
    }).join('');
    const ticks = [0, 7, 14, 21, 29].filter(i => i < values.length).map(i =>
      '<text class="chart__xl" x="' + x(i) + '" y="' + (h - 6) + '" text-anchor="middle">' + ui.esc(labels[i] || '') + '</text>').join('');
    const lastV = values[values.length - 1];
    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="30-day production usage">' +
      grid + '<path class="chart__area" d="' + area + '"/><path class="chart__line" d="' + line + '"/>' +
      '<circle class="chart__dot" cx="' + x(values.length - 1) + '" cy="' + y(lastV) + '" r="3"><title>today: ' + lastV + '</title></circle>' +
      ticks + '</svg>';
  };

  /* ---------- modal ---------- */
  ui.modal = (o) => {
    const wrap = document.createElement('div');
    wrap.className = 'modalwrap';
    wrap.innerHTML =
      '<div class="modal modal--' + (o.size || 'md') + '" role="dialog" aria-modal="true" aria-label="' + ui.esc(o.title) + '">' +
      '<div class="modal__h"><h3>' + o.title + '</h3><button class="iconbtn modal__x" aria-label="Close">✕</button></div>' +
      '<div class="modal__b">' + o.body + '</div>' +
      (o.footer ? '<div class="modal__f">' + o.footer + '</div>' : '') + '</div>';
    document.body.appendChild(wrap);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
    wrap.querySelector('.modal__x').onclick = close;
    const f = wrap.querySelector('input,textarea,select,button:not(.modal__x)');
    if (f) f.focus();
    return { el: wrap, close };
  };

  ui.confirm = (title, bodyHTML, opts) => new Promise(res => {
    opts = opts || {};
    const m = ui.modal({
      title, body: bodyHTML,
      footer: '<button class="btn" data-a="no">Cancel</button>' +
        '<button class="btn ' + (opts.danger ? 'btn--danger' : 'btn--primary') + '" data-a="yes">' + ui.esc(opts.okLabel || 'Confirm') + '</button>',
    });
    m.el.querySelector('[data-a=no]').onclick = () => { m.close(); res(false); };
    m.el.querySelector('[data-a=yes]').onclick = () => { m.close(); res(true); };
  });

  /* ---------- toast ---------- */
  ui.toast = (msg, tone) => {
    let host = document.getElementById('toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast toast--' + (tone || 'info');
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(() => t.classList.add('toast--out'), 3400);
    setTimeout(() => t.remove(), 3900);
  };

  /* ---------- misc ---------- */
  ui.fmtDate = iso => {
    if (!iso) return '—';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  ui.fmtDT = iso => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' +
      d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };
  ui.rel = iso => DCM.store.relDay(iso);
  ui.daysChip = iso => {
    const d = DCM.store.daysUntil(iso);
    const cls = d < 0 ? 'red' : d <= 7 ? 'amber' : 'grey';
    const txt = d === 0 ? 'today' : d > 0 ? 'in ' + d + 'd' : Math.abs(d) + 'd overdue';
    return '<span class="due due--' + cls + '">' + txt + '</span>';
  };
  ui.field = (label, input, opts) => {
    opts = opts || {};
    return '<label class="field' + (opts.err ? ' field--err' : '') + '"><span class="field__l">' + label +
      (opts.req ? ' <i>*</i>' : '') + '</span>' + input +
      (opts.hint ? '<span class="field__h">' + opts.hint + '</span>' : '') +
      (opts.err ? '<span class="field__e">' + opts.err + '</span>' : '') + '</label>';
  };
  ui.targetChip = (type, name) =>
    '<span class="tgtchip tgtchip--' + type + '"><b>' + ui.esc(type.toUpperCase()) + '</b>' + ui.esc(name) + '</span>';
  ui.spinner = () => '<span class="spinner" aria-label="loading"></span>';
  ui.check = on => '<span class="gateic gateic--' + (on ? 'pass' : 'fail') + '">' + (on ? '✓' : '✕') + '</span>';

  /* ---------- owners & contacts ---------- */
  // "Hanh Pham (P) · Sam Katz (S)" with local times — used in headers and
  // Slack footers. Compact variant just names.
  ui.ownersLine = (cp, compact) => {
    const sel = DCM.sel;
    return sel.ownersOf(cp).map(o =>
      ui.avatar(o.user.name, true) + ' <b>' + ui.esc(o.user.name) + '</b>' +
      (compact ? '' : ' <span class="muted">' + (o.role === 'primary' ? 'P' : 'S') + ' · ' + ui.esc(o.user.location || '') + ' ' + sel.localTime(o.user) + '</span>')
    ).join('<span class="muted"> · </span>');
  };
  ui.contactPills = cp => {
    const ct = (cp && cp.contacts) || { slackChannels: [], emails: [] };
    return (ct.slackChannels || []).map(c =>
      '<span class="pill' + (c.isMain ? ' pill--blue' : '') + '" title="' + (c.isMain ? 'main channel' : 'channel') + '">' + ui.esc(c.name) + (c.isMain ? ' ★' : '') + '</span>').join(' ') +
      (ct.emails || []).map(e => '<span class="pill" title="email">' + ui.esc(e) + '</span>').join(' ');
  };
  ui.coverageLine = cp => {
    const cov = DCM.sel.coverage(cp);
    if (!cov.owners.length) return '';
    const same = cov.sameZone && DCM.store.state.policies.warnSameTZ;
    return '<span class="muted">~' + cov.hours + 'h/day across ' + cov.zones.length + ' time zone' + (cov.zones.length > 1 ? 's' : '') + '</span>' +
      (same ? ' <span class="pill pill--amber" title="Both owners are in ' + ui.esc(cov.zones[0]) + '">⚠ same time zone</span>' : '');
  };

  // person search: <input list> + shared datalist. `ui.findPerson(str)` resolves
  // a typed value back to a user id ("Hanh Pham" or "hanh").
  let plistSeq = 0;
  ui.personSearch = (id, excludeIds, opts) => {
    opts = opts || {};
    const did = 'plist-' + (++plistSeq);
    const users = DCM.store.state.users.filter(u => (excludeIds || []).indexOf(u.id) < 0);
    return '<input id="' + id + '" class="input" list="' + did + '" placeholder="Search people…" value="' + ui.esc(opts.value || '') + '" autocomplete="off">' +
      '<datalist id="' + did + '">' + users.map(u =>
        '<option value="' + ui.esc(u.name) + '">' + ui.esc(u.title) + ' — ' + ui.esc(u.location || '') + '</option>').join('') + '</datalist>';
  };
  ui.findPerson = str => {
    str = (str || '').trim().toLowerCase();
    return DCM.store.state.users.find(u => u.id === str || u.name.toLowerCase() === str) || null;
  };

  /* ---------- contacts editor (wizard step 2 + campaign settings) ----------
     html() renders; wire() attaches behaviour and calls `changed()` after
     mutating the passed contacts object in place. */
  ui.contactsEditor = {
    html(contacts) {
      const chans = contacts.slackChannels || [], emails = contacts.emails || [];
      return '<div class="cedit">' +
        '<div class="cedit__l">Slack channels <i>*</i> <span class="muted">— key events post to the main one (★)</span></div>' +
        chans.map((c, i) =>
          '<div class="cedit__row"><label class="check" title="main channel"><input type="radio" name="ce-main" data-ce-main="' + i + '" ' + (c.isMain ? 'checked' : '') + '> ★</label>' +
          '<span class="chip chip--mono">' + ui.esc(c.name) + '</span>' +
          (chans.length > 1 ? '<button class="btn btn--ghost btn--sm" data-ce-del="' + i + '">✕</button>' : '') + '</div>').join('') +
        '<div class="cedit__add"><input id="ce-chan" class="input mono" placeholder="#channel-name"><button class="btn btn--sm" id="ce-add">Add channel</button></div>' +
        '<div class="field__e" id="ce-chan-err" hidden></div>' +
        '<div class="cedit__l" style="margin-top:10px">Emails <span class="muted">(optional)</span></div>' +
        emails.map((e, i) => '<div class="cedit__row"><span class="chip">' + ui.esc(e) + '</span><button class="btn btn--ghost btn--sm" data-em-del="' + i + '">✕</button></div>').join('') +
        '<div class="cedit__add"><input id="ce-mail" class="input" placeholder="team-alias@corp"><button class="btn btn--sm" id="ce-addm">Add email</button></div>' +
        '<div class="field__e" id="ce-mail-err" hidden></div></div>';
    },
    wire(root, contacts, changed) {
      contacts.slackChannels = contacts.slackChannels || [];
      contacts.emails = contacts.emails || [];
      const err = (id, msg) => { const e = root.querySelector(id); if (e) { e.textContent = msg || ''; e.hidden = !msg; } };
      root.querySelectorAll('[data-ce-main]').forEach(r => r.onchange = () => {
        contacts.slackChannels.forEach((c, i) => c.isMain = i === +r.dataset.ceMain); changed();
      });
      root.querySelectorAll('[data-ce-del]').forEach(b => b.onclick = () => {
        const wasMain = contacts.slackChannels[+b.dataset.ceDel].isMain;
        contacts.slackChannels.splice(+b.dataset.ceDel, 1);
        if (wasMain && contacts.slackChannels.length) contacts.slackChannels[0].isMain = true;
        changed();
      });
      const addChan = () => {
        let v = (root.querySelector('#ce-chan').value || '').trim().toLowerCase();
        if (v && v[0] !== '#') v = '#' + v;
        err('#ce-chan-err', null);
        if (!v || v === '#') { err('#ce-chan-err', 'Enter a channel name.'); return; }
        if (!/^#[a-z0-9-]+$/.test(v)) { err('#ce-chan-err', 'Channels use lowercase letters, digits and dashes only.'); return; }
        if (contacts.slackChannels.some(c => c.name === v)) { err('#ce-chan-err', 'Already added.'); return; }
        if (DCM.store.state.knownChannels.indexOf(v) < 0) { err('#ce-chan-err', v + ' does not exist in the workspace (mock check).'); return; }
        contacts.slackChannels.push({ name: v, isMain: !contacts.slackChannels.length });
        changed();
      };
      const ac = root.querySelector('#ce-add'); if (ac) ac.onclick = addChan;
      const ci = root.querySelector('#ce-chan'); if (ci) ci.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addChan(); } };
      const addMail = () => {
        const v = (root.querySelector('#ce-mail').value || '').trim();
        err('#ce-mail-err', null);
        if (!v) return;
        if (!/^[^\s@]+@[^\s@]+$/.test(v)) { err('#ce-mail-err', 'Invalid email address.'); return; }
        if (contacts.emails.indexOf(v) >= 0) { err('#ce-mail-err', 'Already added.'); return; }
        contacts.emails.push(v); changed();
      };
      const am = root.querySelector('#ce-addm'); if (am) am.onclick = addMail;
      const mi = root.querySelector('#ce-mail'); if (mi) mi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addMail(); } };
      root.querySelectorAll('[data-em-del]').forEach(b => b.onclick = () => { contacts.emails.splice(+b.dataset.emDel, 1); changed(); });
    },
  };

  // dismissible "update the catalog" suggestion shown after a reassignment
  ui.suggestCatalog = (caller, teamName) => {
    let host = document.getElementById('toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast toast--card';
    t.innerHTML = '<div><b>Keep the catalog honest</b><div class="toast__b">Update the service catalog so future campaigns map <b>' +
      ui.esc(caller) + '</b> to <b>' + ui.esc(teamName) + '</b>. <span class="muted">(mock action)</span></div></div>' +
      '<button class="iconbtn" aria-label="Dismiss">✕</button>';
    t.querySelector('button').onclick = () => t.remove();
    host.appendChild(t);
  };

  DCM.ui = ui;
})();
