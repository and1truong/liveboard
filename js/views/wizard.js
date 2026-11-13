/* New campaign wizard — 4 steps. Draft kept in module state; steps
   re-render on navigation, inputs are collected before each render. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};
  let draft = null;

  const CALLER_POOL = [
    { caller: 'svc-web-fe', teamId: 'frontend', reqDay: 210 },
    { caller: 'svc-batch-daily', teamId: 'data-eng', reqDay: 480 },
    { caller: 'svc-partner-gw', teamId: 'growth', reqDay: 75 },
    { caller: 'svc-internal-tool', teamId: 'platform', reqDay: 32 },
    { caller: '10.3.9.21', teamId: null, reqDay: 120 },
    { caller: 'nightly-cron', teamId: null, reqDay: 18 },
  ];

  function newDraft() {
    const D = n => DCM.store.addDays(DCM.store.today(), n);
    const me = DCM.sel.user();
    return {
      step: 0, submittedId: null,
      targetType: 'service', catalogPick: '', manual: '', useManual: false,
      reason: '', replacement: '', guideUrl: '', risk: 'medium',
      owners: { primary: me.role === 'owner' ? me.id : 'hanh', secondary: '' },
      contacts: { slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: [] },
      signals: [{ source: 'datadog', env: 'production', query: '', callerColumn: 'caller', countColumn: 'req/day', preview: null, error: null, running: false }],
      ackDeadline: D(14), migrateDeadline: D(45), retireDate: D(75),
      obsWindow: DCM.store.state.policies.obsWindow, cooldown: DCM.store.state.policies.cooldown,
      reminders: DCM.store.state.policies.reminders,
      override: false, overrideReason: '',
    };
  }
  function blankSignal() {
    return { source: 'datadog', env: 'production', query: '', callerColumn: 'caller', countColumn: 'req/day', preview: null, error: null, running: false };
  }

  function collect() {
    const el = document.getElementById('view'), q = s => el.querySelector(s), d = draft;
    if (d.step === 0) {
      d.targetType = (q('[name=ttype]:checked') || {}).value || d.targetType;
      d.useManual = q('#usemanual') && q('#usemanual').checked;
      d.catalogPick = q('#catpick') ? q('#catpick').value : d.catalogPick;
      d.manual = q('#tmanual') ? q('#tmanual').value : d.manual;
      d.reason = q('#reason') ? q('#reason').value : d.reason;
      d.replacement = q('#repl') ? q('#repl').value : d.replacement;
      d.guideUrl = q('#guide') ? q('#guide').value : d.guideUrl;
      d.risk = q('#risk') ? q('#risk').value : d.risk;
    } else if (d.step === 1) {
      // owners are already mutated live by the pickers; just re-resolve inputs
      ['primary', 'secondary'].forEach(r => {
        const inp = q('#own-' + r);
        if (inp) { const u = DCM.ui.findPerson(inp.value); d.owners[r] = u ? u.id : ''; }
      });
    } else if (d.step === 2) {
      d.signals.forEach((s, i) => {
        const b = q('#sig-' + i); if (!b) return;
        s.source = b.querySelector('.sig-src').value; s.env = b.querySelector('.sig-env').value;
        s.query = b.querySelector('.sig-q').value;
        s.callerColumn = b.querySelector('.sig-cc').value; s.countColumn = b.querySelector('.sig-nc').value;
      });
    } else if (d.step === 3) {
      ['ackDeadline', 'migrateDeadline', 'retireDate'].forEach(k => { if (q('#' + k)) d[k] = q('#' + k).value; });
      if (q('#obs')) d.obsWindow = +q('#obs').value || d.obsWindow;
      if (q('#cd')) d.cooldown = +q('#cd').value || d.cooldown;
      if (q('#rem')) d.reminders = q('#rem').value;
      d.override = q('#ovr') && q('#ovr').checked;
      if (q('#ovrwhy')) d.overrideReason = q('#ovrwhy').value;
    }
  }

  function targetName() { return draft.useManual ? draft.manual : draft.catalogPick; }

  function stepErrors() {
    const d = draft, errs = [];
    if (d.step === 0) {
      if (!targetName()) errs.push('Pick a target from the catalog or enter one manually.');
      if (!d.reason.trim()) errs.push('A reason is required — teams need to know why this is going away.');
    } else if (d.step === 1) {
      errs.push(...DCM.sel.ownersOk({ owners: d.owners }));
      errs.push(...DCM.sel.contactsOk(d.contacts));
    } else if (d.step === 2) {
      if (!d.signals.length) errs.push('Declare at least one usage signal.');
      if (d.signals.some(s => !s.query.trim())) errs.push('Every signal needs a query.');
      if (!d.signals.some(s => s.preview && s.preview.length)) errs.push('Run a preview on at least one signal so consumers can be detected.');
    } else if (d.step === 3) {
      errs.push(...hardErrors().map(e => e.msg));
      if (!(d.override && d.overrideReason.trim())) errs.push(...policyErrors().map(e => e.msg));
      else if (d.override && !d.overrideReason.trim()) errs.push('Policy override requires a reason.');
    }
    return errs;
  }

  function timelineErrors() {
    const d = draft, p = DCM.store.state.policies, errs = [];
    const notice = DCM.store.daysUntil(d.migrateDeadline);
    const min = d.risk === 'high' ? p.minNoticeHigh : p.minNoticeLow;
    if (!(d.ackDeadline < d.migrateDeadline)) errs.push({ f: 'migrateDeadline', msg: 'Ack deadline must be before the migration deadline.', hard: true });
    if (!(d.migrateDeadline < d.retireDate)) errs.push({ f: 'retireDate', msg: 'Migration deadline must be before the retire date.', hard: true });
    if (notice < min) errs.push({ f: 'migrateDeadline', msg: 'Notice of ' + notice + 'd is below the policy minimum of ' + min + 'd' + (d.risk === 'high' ? ' (high risk)' : '') + '.', policy: true });
    if (d.obsWindow < p.obsWindow) errs.push({ f: 'obs', msg: 'Observation window below policy minimum of ' + p.obsWindow + 'd.', policy: true });
    if (d.cooldown < p.cooldown) errs.push({ f: 'cd', msg: 'Cooldown below policy minimum of ' + p.cooldown + 'd.', policy: true });
    return errs;
  }
  function hardErrors() { return timelineErrors().filter(e => e.hard); }
  function policyErrors() { return timelineErrors().filter(e => e.policy); }

  function previewRows(sig) {
    const out = [];
    const rng = i => ((sig.query.length * 13 + i * 41) % 17) / 17;
    CALLER_POOL.forEach((r, i) => {
      const jitter = 0.7 + rng(i) * 0.6;
      out.push({ caller: r.caller, teamId: r.teamId, reqDay: Math.max(1, Math.round(r.reqDay * jitter)), env: sig.env });
    });
    return out;
  }

  /* ---------------- steps ---------------- */
  function step0() {
    const ui = DCM.ui, d = draft, cat = DCM.store.state.catalog;
    const opts = cat.filter(c => c.type === d.targetType)
      .map(c => { const t = DCM.sel.team(c.teamId); return '<option value="' + ui.esc(c.name) + '" ' + (d.catalogPick === c.name ? 'selected' : '') + '>' + ui.esc(c.name) + ' — ' + ui.esc(t ? t.name : '?') + '</option>'; }).join('');
    return '<div class="wiz__body">' +
      '<h2>What is being deprecated?</h2>' +
      '<div class="typerow" role="radiogroup" aria-label="Target type">' +
      ['service', 'api', 'library'].map(t =>
        '<label class="typecard' + (d.targetType === t ? ' typecard--on' : '') + '"><input type="radio" name="ttype" value="' + t + '" ' + (d.targetType === t ? 'checked' : '') + '>' +
        '<b>' + t[0].toUpperCase() + t.slice(1) + '</b><span>' + { service: 'A deployed service', api: 'An endpoint or version', library: 'A library / package' }[t] + '</span></label>').join('') + '</div>' +
      '<label class="check"><input type="checkbox" id="usemanual" ' + (d.useManual ? 'checked' : '') + '> Target is not in the catalog — enter it manually</label>' +
      (d.useManual
        ? ui.field('Target name <i>*</i>', '<input id="tmanual" class="input" placeholder="e.g. legacy-foo-svc or /v1/bar" value="' + ui.esc(d.manual) + '">')
        : ui.field('Target <i>*</i>', '<select id="catpick" class="input"><option value="">— pick from service catalog —</option>' + opts + '</select>',
            { hint: 'Catalog: ' + cat.length + ' entries, synced hourly.' })) +
      ui.field('Why is it being deprecated? <i>*</i>', '<textarea id="reason" class="input" rows="3" placeholder="What replaces it and why now — this goes into every notification.">' + ui.esc(d.reason) + '</textarea>') +
      '<div class="grid2">' +
      ui.field('Replacement', '<input id="repl" class="input" placeholder="e.g. /v2/payments or authz-svc" value="' + ui.esc(d.replacement) + '">') +
      ui.field('Migration guide URL', '<input id="guide" class="input" type="url" placeholder="https://wiki.corp/…" value="' + ui.esc(d.guideUrl) + '">') +
      '</div>' +
      ui.field('Risk level', '<select id="risk" class="input">' + ['low', 'medium', 'high'].map(r => '<option ' + (d.risk === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select>',
        { hint: 'High risk = SRE approval for retirement + 90-day minimum notice.' }) +
      '</div>';
  }

  // owner picker: person search + resolved card with location & local time
  function ownerPick(role) {
    const ui = DCM.ui, sel = DCM.sel, d = draft;
    const uid = d.owners[role];
    const u = uid ? DCM.store.state.users.find(x => x.id === uid) : null;
    const other = role === 'primary' ? d.owners.secondary : d.owners.primary;
    return '<div class="ownpick" id="pick-' + role + '">' +
      '<div class="field__l">' + (role === 'primary' ? 'Primary owner' : 'Secondary owner') + ' <i>*</i></div>' +
      (u
        ? '<div class="ownpick__card">' + ui.avatar(u.name) + '<div><b>' + ui.esc(u.name) + '</b>' +
          '<div class="muted">' + ui.esc(u.location || '') + ' — local ' + sel.localTime(u) + ' · ' + ui.esc(u.title) + '</div></div>' +
          '<button class="btn btn--ghost btn--sm" data-own-clear="' + role + '">Change</button></div>'
        : ui.personSearch('own-' + role, other ? [other] : [], {})) +
      '</div>';
  }

  function step1() {
    const ui = DCM.ui, sel = DCM.sel, d = draft;
    const cov = sel.coverage({ owners: d.owners });
    const both = d.owners.primary && d.owners.secondary;
    const sameTz = both && cov.sameZone && DCM.store.state.policies.warnSameTZ;
    return '<div class="wiz__body"><h2>Owners &amp; contacts</h2>' +
      '<p class="muted">Campaigns run for months — two owners in different time zones keep coverage. ' +
      'Both have equal rights and get every owner notification; when one acts, the other is marked handled.</p>' +
      '<div class="grid2">' + ownerPick('primary') + ownerPick('secondary') + '</div>' +
      '<div class="banner ' + (sameTz ? 'banner--amber' : 'banner--grey') + '">' +
        (both
          ? 'Coverage: <b>~' + cov.hours + 'h/day</b> across ' + cov.zones.length + ' time zone' + (cov.zones.length > 1 ? 's' : '') +
            ' (09:00–18:00 local).' + (sameTz ? ' <b>Both owners share ' + ui.esc(cov.zones[0]) + '</b> — consider a second zone. Non-blocking.' : '')
          : 'Pick two owners to see working-hours coverage.') + '</div>' +
      '<h3 style="margin-top:14px">Supporting contacts</h3>' +
      '<div id="ce-root">' + ui.contactsEditor.html(d.contacts) + '</div>' +
      '</div>';
  }

  function sigBlock(s, i) {
    const ui = DCM.ui;
    const sources = DCM.store.state.dataSources.filter(x => x.id !== 'catalog');
    let prev = '';
    if (s.running) prev = '<div class="sigprev sigprev--run">' + ui.spinner() + ' Running query…</div>';
    else if (s.error) prev = '<div class="sigprev sigprev--err"><b>Query failed</b><div class="mono">' + ui.esc(s.error) + '</div><span class="muted">Fix the query or pick a healthy source, then run preview again.</span></div>';
    else if (s.preview) {
      const unm = s.preview.filter(r => !r.teamId);
      prev = '<div class="sigprev"><table class="table table--sm"><thead><tr><th>' + ui.esc(s.callerColumn) + '</th><th>Team</th><th>Manager</th><th class="num">' + ui.esc(s.countColumn) + '</th></tr></thead><tbody>' +
        s.preview.map(r => {
          const t = r.teamId ? DCM.sel.team(r.teamId) : null;
          return '<tr' + (t ? '' : ' class="tr--unmapped"') + '><td class="mono">' + ui.esc(r.caller) + '</td><td>' + (t ? ui.esc(t.name) : '<span class="pill pill--red">unmapped</span>') + '</td><td>' + (t ? ui.esc(t.manager) : '—') + '</td><td class="num">' + r.reqDay + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (unm.length ? '<div class="banner banner--amber">' + unm.length + ' caller(s) have no owner — they will land in the <a href="#/unowned">Unowned queue</a> and keep the retire gate closed.</div>' : '<div class="banner banner--green">All callers mapped to owning teams via the service catalog.</div>') +
        '</div>';
    }
    return '<div class="sigblock" id="sig-' + i + '">' +
      '<div class="sigblock__h"><b>Signal ' + (i + 1) + '</b>' + (draft.signals.length > 1 ? '<button class="btn btn--ghost btn--sm sig-del" data-i="' + i + '">Remove</button>' : '') + '</div>' +
      '<div class="grid3">' +
      ui.field('Source', '<select class="input sig-src">' + sources.map(x => '<option value="' + x.id + '" ' + (s.source === x.id ? 'selected' : '') + '>' + ui.esc(x.name) + (x.status !== 'ok' ? ' (' + x.status + ')' : '') + '</option>').join('') + '</select>') +
      ui.field('Environment', '<select class="input sig-env"><option ' + (s.env === 'production' ? 'selected' : '') + '>production</option><option ' + (s.env === 'staging' ? 'selected' : '') + '>staging</option></select>') +
      '<div class="grid2">' +
      ui.field('Caller column', '<input class="input sig-cc" value="' + ui.esc(s.callerColumn) + '">') +
      ui.field('Count column', '<input class="input sig-nc" value="' + ui.esc(s.countColumn) + '">') +
      '</div></div>' +
      ui.field('Query <i>*</i>', '<textarea class="input mono sig-q" rows="2" placeholder="sum:service.req{…} by {caller}.as_count()">' + ui.esc(s.query) + '</textarea>',
        { hint: 'Must return caller → count rows. Tip: a query containing "fail" errors out (demo).' }) +
      '<div class="sigblock__f"><button class="btn sig-run" data-i="' + i + '">▶ Run preview</button><span class="muted">Preview returns the last day of caller → count.</span></div>' +
      prev + '</div>';
  }

  function step2() {
    return '<div class="wiz__body"><h2>Usage signals</h2>' +
      '<p class="muted">Signals query an observability source and return <b>caller → count</b>. They detect consumers, feed the evidence panels, and keep the retire gate honest — a failing signal closes the gate even at zero usage.</p>' +
      draft.signals.map(sigBlock).join('') +
      '<button class="btn" id="sig-add">+ Add another signal</button></div>';
  }

  function step3() {
    const ui = DCM.ui, d = draft, errs = timelineErrors();
    const errFor = f => { const e = errs.find(x => x.f === f); return e ? e.msg : null; };
    return '<div class="wiz__body"><h2>Timeline</h2>' +
      '<div class="grid3">' +
      ui.field('Acknowledge deadline', '<input id="ackDeadline" type="date" class="input" value="' + d.ackDeadline + '">', { hint: 'Teams commit to an owner + date by then.' }) +
      ui.field('Migration deadline', '<input id="migrateDeadline" type="date" class="input" value="' + d.migrateDeadline + '">', { err: errFor('migrateDeadline'), hint: 'Policy notice: ≥' + (d.risk === 'high' ? DCM.store.state.policies.minNoticeHigh : DCM.store.state.policies.minNoticeLow) + 'd for ' + d.risk + ' risk.' }) +
      ui.field('Target retire date', '<input id="retireDate" type="date" class="input" value="' + d.retireDate + '">', { err: errFor('retireDate') }) +
      '</div><div class="grid3">' +
      ui.field('Observation window (days)', '<input id="obs" type="number" min="7" class="input" value="' + d.obsWindow + '">', { err: errFor('obs'), hint: 'Usage must be 0 for this whole window.' }) +
      ui.field('Cooldown (days)', '<input id="cd" type="number" min="1" class="input" value="' + d.cooldown + '">', { err: errFor('cd'), hint: 'Post-approval watch period before shutdown.' }) +
      ui.field('Reminders', '<select id="rem" class="input"><option value="weekly" ' + (d.reminders === 'weekly' ? 'selected' : '') + '>weekly</option><option value="twice-weekly" ' + (d.reminders === 'twice-weekly' ? 'selected' : '') + '>twice-weekly</option></select>', { hint: 'Then escalate to the team manager.' }) +
      '</div>' +
      (function () {
        const visible = errs.filter(e => !d.override || e.hard);
        if (d.override && !visible.length)
          return '<div class="banner banner--amber"><b>Policy violations overridden</b><ul>' + errs.map(e => '<li>' + ui.esc(e.msg) + '</li>').join('') + '</ul></div>';
        if (!visible.length) return '';
        return '<div class="banner banner--red"><b>' + (hardErrors().length ? 'Fix these before continuing' : 'Policy violations') + '</b><ul>' +
          visible.map(e => '<li>' + ui.esc(e.msg) + '</li>').join('') + '</ul>' +
          (policyErrors().length ? '<label class="check"><input type="checkbox" id="ovr" ' + (d.override ? 'checked' : '') + '> Request a policy override (requires a reason, recorded in the audit log)</label>' : '') + '</div>';
      })() +
      (d.override ? '<div class="banner banner--amber">' + ui.field('Override reason <i>*</i>', '<textarea id="ovrwhy" class="input" rows="2" placeholder="Why does this campaign need to skip the policy minimums?">' + ui.esc(d.overrideReason) + '</textarea>') + '</div>' : '') +
      '</div>';
  }

  function step4() {
    const ui = DCM.ui, d = draft;
    const rows = {};
    d.signals.forEach(s => (s.preview || []).forEach(r => { if (!rows[r.caller] || rows[r.caller].reqDay < r.reqDay) rows[r.caller] = r; }));
    const all = Object.values(rows);
    const teams = {}; all.forEach(r => { if (r.teamId) teams[r.teamId] = true; });
    const unm = all.filter(r => !r.teamId);
    const sum = all.reduce((a, r) => a + r.reqDay, 0);
    return '<div class="wiz__body"><h2>Review & submit</h2>' +
      '<div class="revgrid">' +
      '<div class="card"><h4>Target</h4>' + ui.targetChip(d.targetType, targetName() || '—') +
      '<dl class="dl"><dt>Risk</dt><dd>' + ui.pill(d.risk) + '</dd><dt>Replacement</dt><dd>' + ui.esc(d.replacement || '—') + '</dd><dt>Guide</dt><dd>' + (d.guideUrl ? '<a href="' + ui.esc(d.guideUrl) + '">' + ui.esc(d.guideUrl) + '</a>' : '—') + '</dd><dt>Reason</dt><dd>' + ui.esc(d.reason || '—') + '</dd></dl></div>' +
      '<div class="card"><h4>Owners & contacts</h4>' +
      ['primary', 'secondary'].map(r => {
        const u = DCM.store.state.users.find(x => x.id === d.owners[r]);
        return '<div class="ownpick__card" style="margin-bottom:6px">' + (u ? ui.avatar(u.name, true) + ' <b>' + ui.esc(u.name) + '</b> <span class="muted">' + r + ' · ' + ui.esc(u.location || '') + ' ' + DCM.sel.localTime(u) + '</span>' : '<span class="pill pill--red">' + r + ' missing</span>') + '</div>';
      }).join('') +
      '<div class="muted">' + ui.coverageLine({ owners: d.owners }) + '</div>' +
      '<div style="margin-top:6px">' + ui.contactPills(d.contacts) + '</div></div>' +
      '<div class="card"><h4>Timeline</h4><dl class="dl"><dt>Ack by</dt><dd>' + ui.fmtDate(d.ackDeadline) + '</dd><dt>Migrate by</dt><dd>' + ui.fmtDate(d.migrateDeadline) + '</dd><dt>Retire</dt><dd>' + ui.fmtDate(d.retireDate) + '</dd><dt>Window / cooldown</dt><dd>' + d.obsWindow + 'd / ' + d.cooldown + 'd</dd><dt>Reminders</dt><dd>' + d.reminders + '</dd></dl>' + (d.override ? '<div class="banner banner--amber">Policy override: ' + ui.esc(d.overrideReason) + '</div>' : '') + '</div>' +
      '<div class="card"><h4>Signals & consumers</h4><dl class="dl"><dt>Signals</dt><dd>' + d.signals.length + ' (' + d.signals.map(s => s.source + '/' + s.env).join(', ') + ')</dd>' +
      '<dt>Consumers detected</dt><dd><b>' + all.length + '</b> (~' + sum + ' req/day)</dd>' +
      '<dt>Teams affected</dt><dd><b>' + Object.keys(teams).length + '</b> teams + their managers</dd>' +
      '<dt>Unowned</dt><dd>' + (unm.length ? '<span class="pill pill--red">' + unm.length + '</span>' : '0') + '</dd></dl>' +
      (all.length ? '<div class="revcallers">' + all.map(r => '<span class="chip">' + ui.esc(r.caller) + (r.teamId ? '' : ' ⚠') + '</span>').join('') + '</div>' : '') + '</div>' +
      '</div>' +
      '<div class="banner banner--blue">On <b>Approve & announce</b>, every affected team and its manager gets a Slack-style notice with evidence and deadlines.</div>' +
      '</div>';
  }

  function render(el) {
    const ui = DCM.ui, d = draft;
    if (d.submittedId) { renderSubmitted(el); return; }
    const errs = stepErrors();
    const canNext = errs.length === 0 || (d.step === 3 && d.override && d.overrideReason.trim());
    el.innerHTML =
      '<div class="pagehead"><div><h1>New campaign</h1><p class="muted">Target → owners & contacts → signals → timeline → review. Saved as a draft until announced.</p></div>' +
      '<a class="btn" href="#/campaigns">Cancel</a></div>' +
      ui.stepper(['Target', 'Owners & contacts', 'Usage signals', 'Timeline', 'Review'], d.step) +
      '<div id="wiz-errs">' + (d._showErrs && errs.length ? '<div class="banner banner--red"><ul>' + errs.map(e => '<li>' + ui.esc(e) + '</li>').join('') + '</ul></div>' : '') + '</div>' +
      [step0, step1, step2, step3, step4][d.step]() +
      '<div class="wiz__nav">' +
      (d.step > 0 ? '<button class="btn" id="wz-back">← Back</button>' : '<span></span>') +
      (d.step < 4 ? '<button class="btn btn--primary" id="wz-next">Next →</button>'
                  : '<button class="btn btn--primary" id="wz-submit" ' + (canNext ? '' : 'disabled') + '>Submit for review</button>') +
      '</div>';

    const on = (s, fn) => { const n = el.querySelector(s); if (n) n.onclick = fn; };
    on('#wz-back', () => { collect(); draft.step--; draft._showErrs = false; render(el); });
    on('#wz-next', () => { collect(); draft._showErrs = true; if (stepErrors().length) { render(el); return; } draft.step++; draft._showErrs = false; render(el); });
    on('#wz-submit', () => {
      collect();
      const d = draft;
      const rows = {};
      d.signals.forEach(s => (s.preview || []).forEach(r => { if (!rows[r.caller] || rows[r.caller].reqDay < r.reqDay) rows[r.caller] = r; }));
      let id;
      try {
        id = DCM.act.createCampaign({
          name: (d.useManual ? d.manual : d.catalogPick) + ' deprecation',
          targetType: d.targetType, target: targetName(), reason: d.reason, replacement: d.replacement,
          guideUrl: d.guideUrl, risk: d.risk,
          owners: { primary: d.owners.primary, secondary: d.owners.secondary },
          contacts: { slackChannels: d.contacts.slackChannels.map(c => ({ name: c.name, isMain: c.isMain })), emails: d.contacts.emails.slice() },
          ackDeadline: d.ackDeadline, migrateDeadline: d.migrateDeadline, retireDate: d.retireDate,
          obsWindow: d.obsWindow, cooldown: d.cooldown, reminders: d.reminders,
          overrideReason: d.override ? d.overrideReason : null,
          signals: d.signals, consumers: Object.values(rows),
        });
        DCM.act.submitCampaign(id);
      } catch (e) { ui.toast(e.message, 'err'); return; }
      d.submittedId = id;
      render(el);
    });

    // step-specific wiring
    if (d.step === 0) {
      el.querySelectorAll('[name=ttype]').forEach(r => r.onchange = () => { collect(); draft.catalogPick = ''; render(el); });
      const um = el.querySelector('#usemanual'); if (um) um.onchange = () => { collect(); render(el); };
    }
    if (d.step === 1) {
      ['primary', 'secondary'].forEach(r => {
        const inp = el.querySelector('#own-' + r);
        if (inp) inp.onchange = () => {
          const u = DCM.ui.findPerson(inp.value);
          draft.owners[r] = u ? u.id : '';
          if (u && u.id === draft.owners[r === 'primary' ? 'secondary' : 'primary']) draft.owners[r] = '';
          render(el);
        };
      });
      el.querySelectorAll('[data-own-clear]').forEach(b => b.onclick = () => { draft.owners[b.dataset.ownClear] = ''; render(el); });
      ui.contactsEditor.wire(el.querySelector('#ce-root'), d.contacts, () => render(el));
    }
    if (d.step === 2) {
      on('#sig-add', () => { collect(); draft.signals.push(blankSignal()); render(el); });
      el.querySelectorAll('.sig-del').forEach(b => b.onclick = () => { collect(); draft.signals.splice(+b.dataset.i, 1); render(el); });
      el.querySelectorAll('.sig-run').forEach(b => b.onclick = () => {
        collect();
        const s = draft.signals[+b.dataset.i];
        if (!s.query.trim()) { s.error = 'empty query'; render(el); return; }
        s.running = true; s.error = null; s.preview = null; render(el);
        setTimeout(() => {
          s.running = false;
          const src = DCM.store.state.dataSources.find(x => x.id === s.source);
          const catDown = (DCM.store.state.dataSources.find(x => x.id === 'catalog') || {}).status !== 'ok';
          if (/fail/i.test(s.query)) s.error = 'syntax error near "' + (s.query.match(/fail\w*/i) || ['fail'])[0] + '" — check the metric name';
          else if (src && src.status !== 'ok') s.error = 'source "' + src.name + '" is ' + src.status + ' — request timed out after 30s';
          else if (catDown) s.error = 'service catalog unreachable — caller→team mapping unavailable';
          else s.preview = previewRows(s);
          render(el);
        }, 700);
      });
    }
    if (d.step === 3) {
      const o = el.querySelector('#ovr'); if (o) o.onchange = () => { collect(); render(el); };
    }
  }

  function renderSubmitted(el) {
    const ui = DCM.ui, cp = DCM.sel.camp(draft.submittedId);
    const u = DCM.sel.user();
    const canApprove = ['approver', 'admin'].indexOf(u.role) >= 0;
    el.innerHTML =
      '<div class="pagehead"><div><h1>New campaign</h1></div></div>' +
      '<div class="card card--center"><div class="bigcheck">✓</div>' +
      '<h2>' + ui.esc(cp.name) + ' submitted for review</h2>' +
      '<p class="muted">Status ' + ui.pill(cp.status) + ' — waiting on an Owner Approver. Nothing is announced yet; consumers are not notified.</p>' +
      '<div class="btnrow">' +
      (canApprove ? '<button class="btn btn--primary" id="wz-announce">Approve & announce</button>' : '<span class="muted">Switch to the <b>Owner Approver</b> role to approve & announce.</span>') +
      '<a class="btn" href="#/approvals">Go to approvals</a>' +
      '<a class="btn btn--ghost" href="#/campaigns/' + cp.id + '">View campaign</a>' +
      '</div></div>';
    const b = el.querySelector('#wz-announce');
    if (b) b.onclick = () => {
      try { DCM.act.approveCampaign(cp.id); ui.toast('Campaign announced — teams and managers notified'); location.hash = '/campaigns/' + cp.id; }
      catch (e) { ui.toast(e.message, 'err'); }
    };
  }

  DCM.views.wizard = function (el) {
    if (!draft || draft.submittedId && !DCM.sel.camp(draft.submittedId)) draft = newDraft();
    if (!draft) draft = newDraft();
    if (draft.submittedId) { renderSubmitted(el); return; }
    render(el);
  };
  DCM.views.wizardReset = () => { draft = null; };
  DCM.views.wizardCollect = () => { if (draft) collect(); };
})();
