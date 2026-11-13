/* Store, derived selectors and state transitions.
   Every mutation goes through a DCM.act.* function which validates the
   state machine, appends an audit entry, runs the system evaluator and
   persists. DOM-free on purpose (node-testable). */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const DCM = (root.DCM = root.DCM || {});
  const LS_KEY = 'dcm-state-v1';
  const FRESH_MS = 36 * 3600 * 1000; // signals are fresh for 36h

  let state = null;
  const listeners = [];

  function pad(n) { return String(n).padStart(2, '0'); }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  function now() { return new Date(Date.now() + state.clockOffset * 864e5); }
  function nowISO() { return now().toISOString(); }
  function today() { return isoDay(now()); }
  function parseDay(s) { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function daysUntil(iso) { return Math.round((parseDay(iso) - parseDay(today())) / 864e5); }
  function relDay(iso) {
    const d = daysUntil(iso);
    return d === 0 ? 'today' : d > 0 ? 'in ' + d + 'd' : Math.abs(d) + 'd ago';
  }
  function uid(p) { return p + '-' + Math.random().toString(36).slice(2, 8); }

  /* ---------------- persistence ---------------- */
  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return s && s.v === 3 ? s : null;
    } catch (e) { return null; }
  }
  function save() {
    try { root.localStorage && root.localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function emit() { listeners.forEach(f => f()); }
  function commit() { evaluate(); save(); emit(); }

  /* ---------------- audit + notifications ---------------- */
  function audit(action, opts) {
    opts = opts || {};
    state.audit.push({
      id: uid('au'), at: nowISO(), actor: opts.actor || user().name,
      role: opts.actor === 'system' ? 'system' : (opts.role || user().title),
      action, campaignId: opts.campaignId || null, consumerId: opts.consumerId || null,
      before: opts.before || '', after: opts.after || '', note: opts.note || '',
    });
  }
  function notify(kind, audience, title, body, campaignId, consumerId) {
    state.notifications.push({
      id: uid('nt'), at: nowISO(), kind, audience, title, body,
      campaignId: campaignId || null, consumerId: consumerId || null, read: false,
    });
  }

  /* ---------------- lookups ---------------- */
  const camp = id => state.campaigns.find(c => c.id === id);
  const cons = id => state.consumers.find(c => c.id === id);
  const user = () => state.users.find(u => u.id === state.userId) || state.users[0];
  const team = id => state.teams.find(t => t.id === id);
  const consumersOf = cid => state.consumers.filter(c => c.campaignId === cid);
  const signalsOf = cid => state.signals.filter(s => s.campaignId === cid);
  const prodConsumers = cid => consumersOf(cid).filter(c => c.env === 'production');
  const prodSignals = cid => signalsOf(cid).filter(s => s.env === 'production');

  const CLOSED = ['Migrated', 'Not applicable'];
  const isClosed = c => CLOSED.indexOf(c.status) >= 0;
  const lastUsage = c => c.usage[c.usage.length - 1] || 0;
  function tailZeros(c, n) {
    if (c.usage.length < n) return false; // fail closed on thin history
    return c.usage.slice(-n).every(v => v === 0);
  }
  function zeroRun(c) { // trailing consecutive zero days
    let n = 0; for (let i = c.usage.length - 1; i >= 0 && c.usage[i] === 0; i--) n++;
    return n;
  }
  function effDeadline(c, cp) {
    if (c.extension && c.extension.status === 'approved' && c.extension.approvedUntil) return c.extension.approvedUntil;
    return cp.migrateDeadline;
  }
  function overdue(c, cp) { return !isClosed(c) && daysUntil(effDeadline(c, cp)) < 0; }
  function ackOverdue(c, cp) {
    return !isClosed(c) && ['Detected', 'Notified'].indexOf(c.status) >= 0 && ackDeadline(c, cp) && daysUntil(ackDeadline(c, cp)) < 0;
  }
  function sigFresh(s) { return now() - new Date(s.lastRunAt) < FRESH_MS; }
  function sigOk(s) { return s.health === 'healthy' && sigFresh(s); }

  /* ---------------- owners / contacts ---------------- */
  const uname = id => { const u = state.users.find(x => x.id === id); return u ? u.name : (id || '—'); };
  function ownersOf(cp) {
    if (!cp || !cp.owners) return [];
    return ['primary', 'secondary']
      .map(r => ({ role: r, user: state.users.find(u => u.id === cp.owners[r]) || null }))
      .filter(o => o.user);
  }
  function isOwner(cp, u) {
    u = u || user();
    if (!u) return false;
    if (u.role === 'admin') return true;
    return !!(cp && cp.owners && (u.id === cp.owners.primary || u.id === cp.owners.secondary));
  }
  function ownersOk(cp) {
    const errs = [], o = (cp && cp.owners) || {};
    if (!o.primary) errs.push('A primary owner is required.');
    if (!o.secondary) errs.push('A secondary owner is required — campaigns need two people for coverage.');
    if (o.primary && o.secondary && o.primary === o.secondary) errs.push('Primary and secondary owners must be different people.');
    return errs;
  }
  // UTC offset (minutes) of an IANA zone at the simulated "now" — offline via Intl
  function tzOffsetMin(tz) {
    try {
      const parts = {};
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(now()).forEach(p => { parts[p.type] = p.value; });
      const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, (+parts.hour) % 24, +parts.minute);
      return Math.round((asUTC - now().getTime()) / 60000);
    } catch (e) { return 0; }
  }
  function localTime(u) {
    if (!u || !u.timezone) return '—';
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: u.timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(now());
    } catch (e) { return '—'; }
  }
  // union of both owners' 09:00–18:00 local windows, in hours per day
  function coverage(cp) {
    const us = ownersOf(cp).map(o => o.user);
    const segs = [];
    us.forEach(u => {
      const off = tzOffsetMin(u.timezone) / 60;
      const s = ((9 - off) % 24 + 24) % 24, e = s + 9;
      segs.push([s, Math.min(e, 24)]);
      if (e > 24) segs.push([0, e - 24]);
    });
    segs.sort((a, b) => a[0] - b[0]);
    let total = 0, cur = null;
    segs.forEach(([s, e]) => {
      if (!cur || s > cur[1]) { if (cur) total += cur[1] - cur[0]; cur = [s, e]; }
      else cur[1] = Math.max(cur[1], e);
    });
    if (cur) total += cur[1] - cur[0];
    const zones = [];
    us.forEach(u => { if (u.timezone && zones.indexOf(u.timezone) < 0) zones.push(u.timezone); });
    return { hours: Math.round(total * 10) / 10, zones, sameZone: us.length === 2 && zones.length === 1, owners: us };
  }
  const CHAN_RE = /^#[a-z0-9-]+$/;
  const MAIL_RE = /^[^\s@]+@[^\s@]+$/; // basic check — internal aliases like x@corp allowed
  function contactsOk(ct) {
    const errs = [], chans = (ct && ct.slackChannels) || [];
    if (!chans.length) errs.push('At least one Slack channel is required.');
    if (chans.filter(c => c.isMain).length !== 1) errs.push('Exactly one channel must be marked main.');
    chans.forEach(c => {
      if (!CHAN_RE.test(c.name || '')) errs.push('Channel "' + (c.name || '') + '" must start with # and use lowercase letters, digits and dashes.');
      else if (state.knownChannels.indexOf(c.name) < 0) errs.push('Channel ' + c.name + ' does not exist in the workspace.');
    });
    ((ct && ct.emails) || []).forEach(e => { if (!MAIL_RE.test(e)) errs.push('Invalid email address: ' + e); });
    return errs;
  }
  function mainChannel(cp) {
    const ch = ((cp && cp.contacts && cp.contacts.slackChannels) || []).find(c => c.isMain);
    return ch ? ch.name : null;
  }
  function ackDeadline(c, cp) { return c.ackDeadline || cp.ackDeadline; }
  function postFeed(cp, kind, text) {
    cp.feed = cp.feed || [];
    cp.feed.push({ at: nowISO(), kind, text });
  }
  // when one owner acts on an owner notification, the co-owner's copy is
  // marked "Handled by <name>" instead of staying pending
  function markHandled(campaignId, consumerId) {
    state.notifications.forEach(n => {
      if (n.handledBy || n.campaignId !== campaignId || String(n.audience).indexOf('owner:') !== 0) return;
      if (consumerId && n.consumerId !== consumerId) return;
      n.handledBy = user().id;
    });
  }

  /* ---------------- gate (derived, fail-closed) ---------------- */
  function gate(cp) {
    const cons = prodConsumers(cp.id);
    const sigs = prodSignals(cp.id);
    const unowned = cons.filter(c => !c.teamId);
    const open = cons.filter(c => !isClosed(c) && c.teamId);
    const sigsOk = sigs.length > 0 && sigs.every(sigOk);
    const failing = sigs.filter(s => s.health !== 'healthy');
    const stale = sigs.filter(s => s.health === 'healthy' && !sigFresh(s));
    const checkable = cons.filter(c => c.status !== 'Not applicable');
    const zeroCount = checkable.filter(c => tailZeros(c, cp.obsWindow)).length;
    const usagePass = sigsOk && checkable.every(c => tailZeros(c, cp.obsWindow));

    const conds = [
      { key: 'closed', label: 'All production consumers closed',
        pass: open.length === 0 && unowned.length === 0,
        detail: (cons.length - open.length - unowned.length) + ' / ' + cons.length + ' closed (Migrated or N/A)' },
      { key: 'unowned', label: 'No unowned callers',
        pass: unowned.length === 0,
        detail: unowned.length === 0 ? 'every caller mapped to a team' : unowned.map(c => c.caller).join(', ') + ' unmapped' },
      { key: 'signals', label: 'All production signals healthy & fresh',
        pass: sigsOk,
        detail: !sigs.length ? 'no production signal declared'
          : failing.length ? failing.length + ' failing: ' + failing.map(s => s.source).join(', ')
          : stale.length ? stale.length + ' stale (last run > 36h)' : sigs.length + '/' + sigs.length + ' healthy' },
      { key: 'usage', label: 'Production usage = 0 for ' + cp.obsWindow + 'd window',
        pass: usagePass, unknown: !sigsOk,
        detail: !sigsOk ? 'Unknown — cannot verify while a signal is failing or stale'
          : zeroCount + ' / ' + checkable.length + ' consumers at 0 for the full window' },
    ];
    return { open: conds.every(c => c.pass), conditions: conds };
  }

  /* ---------------- KPIs / stats (derived) ---------------- */
  function kpis(cp) {
    const all = consumersOf(cp.id), prod = all.filter(c => c.env === 'production');
    const closed = all.filter(isClosed).length;
    const ACKED = ['Acknowledged', 'In progress', 'Pending verification', 'Migrated', 'Extension approved'];
    return {
      total: all.length, closed,
      migrated: all.filter(c => c.status === 'Migrated').length,
      pending: all.filter(c => c.status === 'Pending verification').length,
      acked: all.filter(c => ACKED.indexOf(c.status) >= 0).length,
      overdue: all.filter(c => overdue(c, cp)).length,
      unowned: all.filter(c => !c.teamId).length,
      pct: all.length ? Math.round((closed / all.length) * 100) : 0,
    };
  }
  function usageSeries(cp, days) {
    const prod = prodConsumers(cp.id);
    const n = days || 30;
    const out = new Array(n).fill(0);
    prod.forEach(c => { const u = c.usage.slice(-n); for (let i = 0; i < n; i++) out[i] += u[i] || 0; });
    return out;
  }
  function globalKpis() {
    const ACTIVE = ['Announced', 'Migrating', 'Ready to retire', 'Retiring'];
    let overdueN = 0;
    state.campaigns.forEach(c => { if (ACTIVE.indexOf(c.status) >= 0) consumersOf(c.id).forEach(x => { if (overdue(x, c)) overdueN++; }); });
    return {
      active: state.campaigns.filter(c => ACTIVE.indexOf(c.status) >= 0).length,
      overdue: overdueN,
      ready: state.campaigns.filter(c => c.status === 'Ready to retire').length,
      unowned: state.consumers.filter(c => !c.teamId && ['Draft','Announced','Migrating','Ready to retire','Retiring'].indexOf(camp(c.campaignId).status) >= 0).length,
    };
  }
  function myTeamConsumers(teamId) {
    const out = [];
    state.consumers.filter(c => c.teamId === teamId && !isClosed(c)).forEach(c => {
      const cp = camp(c.campaignId);
      if (['Announced', 'Migrating', 'Ready to retire', 'Retiring'].indexOf(cp.status) >= 0) out.push({ c, cp });
    });
    return out.sort((a, b) => (effDeadline(a.c, a.cp) < effDeadline(b.c, b.cp) ? -1 : 1));
  }
  function unowned() {
    return state.consumers.filter(c => !c.teamId)
      .map(c => ({ c, cp: camp(c.campaignId) }))
      .filter(x => ['Announced', 'Migrating', 'Ready to retire', 'Draft'].indexOf(x.cp.status) >= 0);
  }
  function pendingApprovals() {
    const items = [];
    state.campaigns.forEach(cp => {
      if (cp.status === 'In review') items.push({ kind: 'review', cp });
      (cp.approvals || []).filter(a => a.status === 'pending').forEach(a => items.push({ kind: 'retirement', cp, approval: a }));
    });
    state.consumers.forEach(c => {
      const cp = camp(c.campaignId);
      if (c.status === 'Extension requested') items.push({ kind: 'extension', cp, c });
      if (c.status === 'Disputed') items.push({ kind: 'dispute', cp, c });
      if (c.reassignmentRequest && c.reassignmentRequest.status === 'pending') items.push({ kind: 'reassign', cp, c });
    });
    return items;
  }
  // consumers moved away from a team — the latest history entry leaves teamId
  function movedAway(teamId) {
    return state.consumers.filter(c => {
      const h = c.assignmentHistory || [];
      return h.length && h[h.length - 1].fromTeam === teamId && c.teamId !== teamId;
    }).map(c => ({ c, cp: camp(c.campaignId), entry: c.assignmentHistory[c.assignmentHistory.length - 1] }));
  }
  function notifMatch(u, n) {
    if (n.audience === 'all') return true;
    if (n.audience === 'owner') return u.role === 'owner' || u.role === 'admin';
    if (n.audience.indexOf('owner:') === 0) return isOwner(camp(n.audience.slice(6)), u);
    if (n.audience === 'sre') return u.role === 'sre' || u.role === 'admin';
    if (n.audience === 'approver') return u.role === 'approver' || u.role === 'admin';
    if (n.audience.indexOf('team:') === 0) return u.teamId === n.audience.slice(5);
    if (n.audience.indexOf('manager:') === 0) return u.teamId === n.audience.slice(8) && (u.role === 'manager' || u.role === 'admin');
    return false;
  }

  /* ---------------- system evaluator ---------------- */
  function evaluate() {
    state.campaigns.forEach(cp => {
      if (cp.status === 'Announced' && cp.ackDeadline && daysUntil(cp.ackDeadline) < 0) {
        cp.status = 'Migrating';
        audit('campaign.migration_phase', { campaignId: cp.id, actor: 'system', before: 'Announced', after: 'Migrating', note: 'ack deadline passed' });
      }
      if (cp.status === 'Announced' || cp.status === 'Migrating') {
        if (gate(cp).open) {
          cp.status = 'Ready to retire'; cp.regression = null;
          audit('campaign.gate_opened', { campaignId: cp.id, actor: 'system', before: 'Migrating', after: 'Ready to retire', note: 'all gate conditions pass' });
          notify('gate', 'owner:' + cp.id, 'Ready to retire: ' + cp.name, 'Every production consumer is closed and usage is 0 for the full window.', cp.id);
          postFeed(cp, 'gate', 'Retire gate opened — all conditions pass. Campaign is Ready to retire.');
        }
      } else if (cp.status === 'Ready to retire') {
        if (!gate(cp).open) {
          cp.status = 'Migrating'; cp.approvals = [];
          audit('campaign.gate_closed', { campaignId: cp.id, actor: 'system', before: 'Ready to retire', after: 'Migrating', note: 'a gate condition regressed' });
          notify('gate', 'owner:' + cp.id, 'Gate closed again: ' + cp.name, 'A condition regressed — campaign moved back to Migrating.', cp.id);
          postFeed(cp, 'gate', 'A gate condition regressed — campaign moved back to Migrating.');
        } else if ((cp.approvals || []).length && cp.approvals.every(a => a.status === 'approved')) {
          cp.status = 'Retiring'; cp.cooldownStartedAt = today();
          audit('campaign.cooldown_started', { campaignId: cp.id, actor: 'system', before: 'Ready to retire', after: 'Retiring', note: 'approvals complete — ' + cp.cooldown + 'd cooldown' });
          notify('gate', 'owner:' + cp.id, 'Cooldown started: ' + cp.name, 'Retirement approved. ' + cp.cooldown + '-day cooldown began.', cp.id);
          postFeed(cp, 'gate', 'Retirement approved — ' + cp.cooldown + '-day cooldown started. New production usage aborts it.');
        }
      } else if (cp.status === 'Retiring') {
        const spike = prodConsumers(cp.id).find(c => lastUsage(c) > 0);
        // break-glass campaigns knowingly retire over live traffic — the
        // usage-regression tripwire is bypassed; cooldown still applies.
        if (spike && !cp.breakGlass) {
          cp.status = 'Migrating'; cp.cooldownStartedAt = null;
          cp.regression = { caller: spike.caller, at: today() };
          audit('campaign.cooldown_regression', { campaignId: cp.id, actor: 'system', before: 'Retiring', after: 'Migrating', note: 'new production usage from ' + spike.caller + ' during cooldown' });
          notify('alert', 'owner:' + cp.id, 'ALERT: new usage during cooldown — ' + cp.name,
            spike.caller + ' called ' + cp.target + ' again. Cooldown aborted; the campaign is back to Migrating.', cp.id, spike.id);
          postFeed(cp, 'regression', 'New production usage from ' + spike.caller + ' — cooldown aborted, campaign back to Migrating.');
        } else if (daysUntil(addDays(cp.cooldownStartedAt, cp.cooldown)) <= 0) {
          cp.status = 'Retired'; cp.retiredAt = today();
          audit('campaign.retired', { campaignId: cp.id, actor: 'system', before: 'Retiring', after: 'Retired', note: (cp.breakGlass ? 'BREAK-GLASS — ' : '') + 'cooldown elapsed' + (cp.breakGlass ? ' (gate bypassed)' : ' with zero usage') });
          notify('gate', 'owner:' + cp.id, 'Retired: ' + cp.name, cp.target + ' was retired after cooldown.', cp.id);
          postFeed(cp, 'gate', 'Retired after ' + cp.cooldown + '-day cooldown.');
        }
      }
      // verify pending consumers
      const sigsOk = prodSignals(cp.id).length > 0 && prodSignals(cp.id).every(sigOk);
      consumersOf(cp.id).forEach(c => {
        if (c.status === 'Pending verification' && sigsOk && tailZeros(c, cp.obsWindow)) {
          c.status = 'Migrated'; c.verifiedAt = today();
          audit('consumer.verified', { campaignId: cp.id, consumerId: c.id, actor: 'system', before: 'Pending verification', after: 'Migrated', note: 'usage = 0 for ' + cp.obsWindow + 'd window' });
          notify('gate', 'team:' + c.teamId, 'Verified migrated: ' + c.caller, 'Usage has been 0 for the full observation window.', cp.id, c.id);
        }
        if (!c.overdueFlagged && overdue(c, cp)) {
          c.overdueFlagged = true;
          audit('consumer.overdue', { campaignId: cp.id, consumerId: c.id, actor: 'system', before: '', after: 'Overdue', note: 'past ' + effDeadline(c, cp) });
          if (c.teamId) notify('escalation', 'manager:' + c.teamId, 'Overdue: ' + c.caller + ' (' + cp.name + ')',
            'Past the migration deadline. Please update the plan in the campaign.', cp.id, c.id);
        }
      });
    });
  }
  function addDays(iso, n) { const d = parseDay(iso); d.setDate(d.getDate() + n); return isoDay(d); }

  /* ---------------- actions ---------------- */
  function need(cond, msg) { if (!cond) throw new Error(msg); }
  const CAN_ACK = ['Notified', 'Detected'];
  const CAN_DONE = ['Acknowledged', 'In progress', 'Extension approved'];

  const act = {
    setUser(id) { state.userId = id; save(); emit(); },
    setTheme(t) { state.theme = t; save(); emit(); },

    createCampaign(d) {
      const cp = {
        id: uid('cmp'), name: d.name, targetType: d.targetType, target: d.target,
        reason: d.reason, replacement: d.replacement, guideUrl: d.guideUrl, risk: d.risk,
        status: 'Draft', createdAt: today(), announcedAt: null,
        owners: { primary: d.owners.primary, secondary: d.owners.secondary },
        ownerHistory: ['primary', 'secondary']
          .filter(r => d.owners[r])
          .map(r => ({ who: d.owners[r], role: r, from: today(), to: null, changedBy: user().name, reason: 'campaign created' })),
        contacts: d.contacts,
        feed: [{ at: nowISO(), kind: 'created', text: 'Campaign created as Draft by ' + user().name + '.' }],
        ackDeadline: d.ackDeadline, migrateDeadline: d.migrateDeadline, retireDate: d.retireDate,
        obsWindow: d.obsWindow, cooldown: d.cooldown, reminders: d.reminders,
        overrideReason: d.overrideReason || null,
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      };
      state.campaigns.push(cp);
      (d.signals || []).forEach(s => state.signals.push({
        id: uid('sig'), campaignId: cp.id, source: s.source, env: s.env, query: s.query,
        callerColumn: s.callerColumn, countColumn: s.countColumn,
        health: 'healthy', lastRunAt: nowISO(), error: null,
      }));
      (d.consumers || []).forEach(row => state.consumers.push({
        id: uid('con'), campaignId: cp.id, caller: row.caller, teamId: row.teamId || null,
        status: 'Detected', env: row.env || 'production', baseline: row.reqDay || 10,
        active: (row.reqDay || 0) > 0, usage: (function () { const u = new Array(30).fill(0); for (let i = 0; i < 30; i++) u[i] = Math.max(1, Math.round((row.reqDay || 10) * (0.7 + ((i * 37 + row.caller.length * 13) % 17) / 28))); return u; })(),
        prevStatus: null, extension: null, dispute: null, naReason: null,
        ackedBy: null, expectedDate: null, plan: '', planChecklist: [], tickets: [],
        signalId: null, verifiedAt: null,
        ackDeadline: null, assignmentHistory: [], reassignmentRequest: null,
      }));
      audit('campaign.created', { campaignId: cp.id, after: 'Draft', note: d.targetType + ' ' + d.target });
      commit(); return cp.id;
    },
    submitCampaign(id) {
      const cp = camp(id); need(cp.status === 'Draft', 'only Draft can be submitted');
      const errs = ownersOk(cp).concat(contactsOk(cp.contacts));
      need(!errs.length, errs.join(' '));
      cp.status = 'In review';
      audit('campaign.submitted', { campaignId: id, before: 'Draft', after: 'In review' });
      notify('review', 'approver', 'Review requested: ' + cp.name, 'Campaign submitted for review.', id);
      commit();
    },
    approveCampaign(id) {
      const cp = camp(id); need(cp.status === 'In review', 'campaign is not In review');
      const errs = ownersOk(cp).concat(contactsOk(cp.contacts));
      need(!errs.length, errs.join(' '));
      cp.status = 'Announced'; cp.announcedAt = today();
      let notified = 0, unownedN = 0;
      consumersOf(id).forEach(c => { if (c.status === 'Detected' && c.teamId) { c.status = 'Notified'; notified++; } if (!c.teamId) unownedN++; });
      audit('campaign.approved_announced', { campaignId: id, before: 'In review', after: 'Announced', note: notified + ' consumers notified' + (unownedN ? ', ' + unownedN + ' unowned' : '') });
      state.teams.forEach(t => { if (consumersOf(id).some(c => c.teamId === t.id)) notify('announce', 'team:' + t.id, 'Deprecation: ' + cp.name, cp.target + ' is deprecated — acknowledge by ' + cp.ackDeadline + '.', id); });
      postFeed(cp, 'announce', 'Campaign announced to ' + notified + ' consumers' + (unownedN ? ' (+' + unownedN + ' unowned)' : '') + ' — posted by ' + user().name + '.');
      commit();
    },
    rejectCampaign(id, comment) {
      const cp = camp(id); need(cp.status === 'In review', 'campaign is not In review');
      cp.status = 'Draft';
      audit('campaign.rejected', { campaignId: id, before: 'In review', after: 'Draft', note: comment });
      commit();
    },
    editCampaign(id, patch) {
      const cp = camp(id);
      const dk = ['ackDeadline', 'migrateDeadline', 'retireDate'];
      const before = {}; dk.forEach(k => { before[k] = cp[k]; });
      Object.assign(cp, patch);
      const changed = dk.filter(k => before[k] !== cp[k]);
      audit('campaign.edited', { campaignId: id, note: Object.keys(patch).join(', ') });
      if (changed.length) postFeed(cp, 'deadline', 'Timeline updated by ' + user().name + ': ' + changed.map(k => k + ' → ' + cp[k]).join(', ') + '.');
      commit();
    },
    pauseCampaign(id, reason) {
      const cp = camp(id);
      cp.pausePrev = cp.status; cp.status = 'Paused'; cp.pauseReason = reason;
      audit('campaign.paused', { campaignId: id, before: cp.pausePrev, after: 'Paused', note: reason });
      commit();
    },
    resumeCampaign(id) {
      const cp = camp(id); need(cp.status === 'Paused', 'not paused');
      cp.status = cp.pausePrev || 'Migrating'; cp.pauseReason = null;
      audit('campaign.resumed', { campaignId: id, before: 'Paused', after: cp.status });
      commit();
    },
    cancelCampaign(id, reason) {
      const cp = camp(id);
      audit('campaign.cancelled', { campaignId: id, before: cp.status, after: 'Cancelled', note: reason });
      cp.status = 'Cancelled';
      commit();
    },
    runSignals(id) {
      const cp = camp(id);
      signalsOf(id).forEach(s => {
        const src = state.dataSources.find(d => d.id === s.source);
        if (src && src.status === 'ok') { s.health = 'healthy'; s.error = null; }
        else { s.health = 'failing'; s.error = 'Source "' + (src ? src.name : s.source) + '" is ' + (src ? src.status : 'unreachable'); }
        s.lastRunAt = nowISO();
      });
      const total = prodConsumers(id).reduce((a, c) => a + lastUsage(c), 0);
      audit('signal.run', { campaignId: id, actor: 'system', note: signalsOf(id).length + ' signals run — prod usage ' + total + ' req/day' });
      commit();
    },
    acknowledge(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(CAN_ACK.indexOf(c.status) >= 0 || ['Acknowledged', 'In progress'].indexOf(c.status) >= 0,
        'cannot acknowledge from ' + c.status);
      need(c.teamId, 'unowned callers must be assigned first');
      need(o.owner && o.expectedDate && o.plan, 'owner, expected date and plan are required');
      need(o.expectedDate <= effDeadline(c, cp), 'expected date must be on or before ' + effDeadline(c, cp));
      const before = c.status;
      if (CAN_ACK.indexOf(c.status) >= 0) c.status = 'Acknowledged'; // Acknowledged/In progress = plan update
      c.ackedBy = o.owner; c.expectedDate = o.expectedDate; c.plan = o.plan;
      audit('consumer.acknowledged', { campaignId: cp.id, consumerId: cid, before, after: c.status, note: 'expected ' + o.expectedDate });
      commit();
    },
    linkTicket(cid, key) {
      const c = cons(cid), cp = camp(c.campaignId);
      c.tickets.push({ key, title: 'Linked ticket ' + key, status: 'Open', url: '#' });
      const before = c.status;
      if (c.status === 'Acknowledged') c.status = 'In progress';
      audit('consumer.ticket_linked', { campaignId: cp.id, consumerId: cid, before, after: c.status, note: key });
      commit();
    },
    createTicket(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      const t = team(c.teamId);
      const prefix = (t ? t.name : 'GEN').slice(0, 3).toUpperCase();
      const key = prefix + '-' + (100 + Math.floor(Math.random() * 900));
      c.tickets.push({ key, title: o.title, status: 'Open', url: '#', desc: o.desc });
      const before = c.status;
      if (c.status === 'Acknowledged') c.status = 'In progress';
      audit('consumer.ticket_created', { campaignId: cp.id, consumerId: cid, before, after: c.status, note: key });
      commit(); return key;
    },
    requestExtension(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(o.newDate && o.reason, 'new date and reason are required');
      need(o.newDate > effDeadline(c, cp), 'new date must be after the current deadline');
      c.prevStatus = c.status; c.status = 'Extension requested';
      c.extension = { requested: today(), newDate: o.newDate, reason: o.reason, status: 'pending' };
      audit('consumer.extension_requested', { campaignId: cp.id, consumerId: cid, before: c.prevStatus, after: 'Extension requested', note: 'new date ' + o.newDate });
      notify('extension', 'owner:' + cp.id, 'Extension requested: ' + c.caller, o.reason, cp.id, cid);
      commit();
    },
    reviewExtension(cid, approve, comment) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(c.status === 'Extension requested', 'no pending extension');
      if (approve) {
        c.status = 'Extension approved'; c.extension.status = 'approved';
        c.extension.approvedUntil = c.extension.newDate; c.extension.reviewedBy = user().name;
      } else { c.status = c.prevStatus || 'Acknowledged'; c.extension.status = 'rejected'; c.extension.reviewedBy = user().name; }
      audit(approve ? 'consumer.extension_approved' : 'consumer.extension_rejected',
        { campaignId: cp.id, consumerId: cid, before: 'Extension requested', after: c.status, note: comment || '' });
      if (c.teamId) notify('review', 'team:' + c.teamId, 'Extension ' + (approve ? 'approved' : 'rejected') + ': ' + c.caller, comment || '', cp.id, cid);
      markHandled(cp.id, cid);
      commit();
    },
    dispute(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(o.reason, 'a reason is required');
      c.prevStatus = c.status; c.status = 'Disputed';
      c.dispute = { at: today(), reason: o.reason, status: 'pending' };
      audit('consumer.disputed', { campaignId: cp.id, consumerId: cid, before: c.prevStatus, after: 'Disputed', note: o.reason });
      notify('dispute', 'owner:' + cp.id, 'Dispute filed: ' + c.caller, o.reason, cp.id, cid);
      commit();
    },
    resolveDispute(cid, accept, comment) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(c.status === 'Disputed', 'no pending dispute');
      if (accept) { c.status = 'Not applicable'; c.naReason = 'Dispute accepted: ' + c.dispute.reason + (comment ? ' — ' + comment : ''); }
      else c.status = c.prevStatus || 'Notified';
      c.dispute.status = accept ? 'accepted' : 'rejected'; c.dispute.reviewedBy = user().name;
      audit(accept ? 'consumer.dispute_accepted' : 'consumer.dispute_rejected',
        { campaignId: cp.id, consumerId: cid, before: 'Disputed', after: c.status, note: comment || '' });
      if (c.teamId) notify('review', 'team:' + c.teamId, 'Dispute ' + (accept ? 'accepted' : 'rejected') + ': ' + c.caller, comment || '', cp.id, cid);
      markHandled(cp.id, cid);
      commit();
    },
    markDone(cid) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(CAN_DONE.indexOf(c.status) >= 0, 'cannot mark done from ' + c.status);
      const before = c.status; c.status = 'Pending verification';
      audit('consumer.marked_done', { campaignId: cp.id, consumerId: cid, before, after: 'Pending verification',
        note: 'system verifies ' + cp.obsWindow + 'd of zero usage before Migrated' });
      commit();
    },
    /* -------- reassignment (shared by Unowned assign, direct, request, bulk) -------- */
    // core mutation: snapshot the old commitment to read-only history, move the
    // consumer to the new team as Notified, and push the ack deadline out by
    // the policy grace period. Returns {fromTeam, newAck}. No audit/commit here.
    applyReassign(c, cp, o) {
      const fromTeam = c.teamId;
      const t = team(o.toTeamId);
      const grace = state.policies.reassignmentGraceDays || 7;
      const base = ackDeadline(c, cp);
      const graceDate = addDays(today(), grace);
      const newAck = base && base > graceDate ? base : graceDate;
      c.assignmentHistory = c.assignmentHistory || [];
      c.assignmentHistory.push({
        fromTeam, toTeam: o.toTeamId, by: o.by || user().name, at: nowISO(), reason: o.reason,
        snapshot: {
          status: c.status, ackedBy: c.ackedBy, expectedDate: c.expectedDate,
          plan: c.plan, planChecklist: c.planChecklist || [], tickets: c.tickets || [],
          extension: c.extension, dispute: c.dispute,
        },
      });
      c.teamId = o.toTeamId; c.status = 'Notified';
      c.prevStatus = null; c.ackedBy = null; c.expectedDate = null;
      c.plan = ''; c.planChecklist = []; c.tickets = [];
      c.extension = null; c.dispute = null; c.overdueFlagged = false;
      c.ackDeadline = newAck;
      if (c.reassignmentRequest && c.reassignmentRequest.status === 'pending') {
        c.reassignmentRequest.status = 'approved';
        c.reassignmentRequest.reviewedBy = user().name;
      }
      return { fromTeam, newAck };
    },
    reassignNotifs(c, cp, fromTeam, toTeamId, bulk) {
      const t = team(toTeamId);
      notify('reassign', 'team:' + toTeamId, 'Assigned to your team: ' + c.caller + ' (' + cp.name + ')',
        'This caller was ' + (fromTeam ? 'reassigned' : 'assigned') + ' to your team. Acknowledge by ' + c.ackDeadline + '.', cp.id, c.id);
      notify('reassign', 'manager:' + toTeamId, 'Assigned to your team: ' + c.caller + ' (' + cp.name + ')',
        'A consumer was reassigned to a team you manage. Ack deadline ' + c.ackDeadline + '.', cp.id, c.id);
      if (fromTeam) notify('reassign', 'team:' + fromTeam, 'Moved to ' + t.name + ': ' + c.caller,
        'This caller is no longer your team\'s work in "' + cp.name + '". Your commitment history is kept read-only.', cp.id, c.id);
      postFeed(cp, 'reassign', c.caller + ' ' + (fromTeam ? 'reassigned ' + team(fromTeam).name + ' → ' : 'assigned to ') + t.name + ' by ' + user().name + (bulk ? ' (bulk)' : '') + '.');
    },
    reassignConsumer(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(isOwner(cp), 'only campaign owners or admins can reassign a consumer directly');
      need(o.toTeamId && o.toTeamId !== c.teamId, 'pick a different team');
      need(o.reason && o.reason.trim(), 'a reason is required');
      const r = act.applyReassign(c, cp, o);
      audit('consumer.reassigned', { campaignId: cp.id, consumerId: cid,
        before: (r.fromTeam ? team(r.fromTeam).name : 'Unowned'), after: 'Notified → ' + team(o.toTeamId).name, note: o.reason });
      act.reassignNotifs(c, cp, r.fromTeam, o.toTeamId, false);
      markHandled(cp.id, cid);
      commit();
    },
    // Unowned queue "Assign team" — same flow and component as reassignment
    assignTeam(cid, teamId, reason) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(!c.teamId, 'already owned — use reassign instead');
      need(isOwner(cp), 'only campaign owners or admins can assign a team');
      need(teamId && state.teams.some(t => t.id === teamId), 'pick a team');
      const r = act.applyReassign(c, cp, { toTeamId: teamId, reason: reason || 'assigned from the Unowned queue' });
      audit('consumer.assigned', { campaignId: cp.id, consumerId: cid, before: 'Unowned', after: 'Notified → ' + team(teamId).name, note: reason || 'assigned from the Unowned queue' });
      act.reassignNotifs(c, cp, null, teamId, false);
      commit();
    },
    requestReassign(cid, o) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(c.teamId, 'unowned callers go through the Unowned queue, not a request');
      need(!c.reassignmentRequest || c.reassignmentRequest.status !== 'pending', 'a request is already pending');
      need(o.reason && o.reason.trim(), 'a reason is required');
      c.reassignmentRequest = { requestedBy: o.by || user().name, suggestedTeam: o.suggestedTeam || null,
        reason: o.reason, status: 'pending', at: nowISO() };
      audit('consumer.reassign_requested', { campaignId: cp.id, consumerId: cid,
        before: team(c.teamId).name, after: o.suggestedTeam ? team(o.suggestedTeam).name : '—', note: o.reason });
      notify('reassign', 'owner:' + cp.id, 'Reassignment requested: ' + c.caller,
        team(c.teamId).name + ' asks to move this caller' + (o.suggestedTeam ? ' to ' + team(o.suggestedTeam).name : '') + ' — ' + o.reason, cp.id, cid);
      commit();
    },
    rejectReassign(cid, reason) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(isOwner(cp), 'only campaign owners or admins can review requests');
      need(c.reassignmentRequest && c.reassignmentRequest.status === 'pending', 'no pending request');
      need(reason && reason.trim(), 'a reason is required — it goes back to the requester');
      c.reassignmentRequest.status = 'rejected';
      c.reassignmentRequest.reviewedBy = user().name;
      c.reassignmentRequest.reviewNote = reason;
      audit('consumer.reassign_rejected', { campaignId: cp.id, consumerId: cid, before: 'pending', after: 'rejected', note: reason });
      notify('reassign', 'team:' + c.teamId, 'Reassignment rejected: ' + c.caller,
        reason + ' — the caller stays with your team.', cp.id, cid);
      markHandled(cp.id, cid);
      commit();
    },
    bulkReassign(cids, o) {
      need(cids && cids.length, 'nothing selected');
      need(o.toTeamId, 'pick a target team');
      need(o.reason && o.reason.trim(), 'a reason is required');
      cids.forEach(id => { const c = cons(id); need(isOwner(camp(c.campaignId)), 'only campaign owners or admins can reassign'); });
      let done = 0;
      cids.forEach(id => {
        const c = cons(id), cp = camp(c.campaignId);
        if (c.teamId === o.toTeamId || isClosed(c)) return;
        const r = act.applyReassign(c, cp, o);
        audit('consumer.reassigned', { campaignId: cp.id, consumerId: id,
          before: (r.fromTeam ? team(r.fromTeam).name : 'Unowned'), after: 'Notified → ' + team(o.toTeamId).name, note: o.reason });
        act.reassignNotifs(c, cp, r.fromTeam, o.toTeamId, true);
        markHandled(cp.id, id);
        done++;
      });
      need(done, 'nothing to reassign — selection is already on that team or closed');
      audit('consumer.reassigned_bulk', { after: team(o.toTeamId).name, note: done + ' consumers moved — ' + o.reason });
      commit(); return done;
    },
    /* -------- owners -------- */
    swapOwners(id) {
      const cp = camp(id);
      need(isOwner(cp), 'only campaign owners or admins can change owners');
      const p = cp.owners.primary, s = cp.owners.secondary;
      cp.owners.primary = s; cp.owners.secondary = p;
      (cp.ownerHistory || []).forEach(h => { if (!h.to) h.role = h.role === 'primary' ? 'secondary' : 'primary'; });
      audit('campaign.owners_swapped', { campaignId: id,
        before: uname(p) + ' (P) / ' + uname(s) + ' (S)', after: uname(s) + ' (P) / ' + uname(p) + ' (S)' });
      postFeed(cp, 'owner', 'Owner seats swapped: ' + uname(s) + ' is now primary, ' + uname(p) + ' is secondary.');
      notify('owner', 'owner:' + cp.id, 'Owner seats swapped: ' + cp.name, uname(s) + ' is now primary, ' + uname(p) + ' secondary.', id);
      commit();
    },
    handoverOwner(id, o) {
      const cp = camp(id);
      need(isOwner(cp), 'only campaign owners or admins can change owners');
      need(o.role === 'primary' || o.role === 'secondary', 'pick the seat to hand over');
      const other = o.role === 'primary' ? cp.owners.secondary : cp.owners.primary;
      need(o.newId && o.newId !== other, 'the new owner cannot be the other current owner');
      need(state.users.some(u => u.id === o.newId), 'unknown person');
      need(o.reason && o.reason.trim(), 'a reason is required');
      const oldId = cp.owners[o.role];
      cp.ownerHistory = cp.ownerHistory || [];
      cp.ownerHistory.forEach(h => { if (!h.to && h.role === o.role) h.to = today(); });
      cp.ownerHistory.push({ who: o.newId, role: o.role, from: today(), to: null, changedBy: user().name, reason: o.reason });
      cp.owners[o.role] = o.newId;
      audit('campaign.owner_handover', { campaignId: id,
        before: o.role + ' ' + uname(oldId), after: o.role + ' ' + uname(o.newId), note: o.reason });
      postFeed(cp, 'owner', 'Owner handover: ' + uname(oldId) + ' → ' + uname(o.newId) + ' (' + o.role + ') — ' + o.reason);
      notify('owner', 'owner:' + cp.id, 'Owner change on ' + cp.name,
        uname(oldId) + ' handed the ' + o.role + ' seat to ' + uname(o.newId) + ' — ' + o.reason, id);
      commit();
    },
    // guard used by the demo "Clear secondary owner" — always needs a different
    // person, removing outright is not allowed
    setSecondaryOwner(id, newId, reason) {
      const cp = camp(id);
      need(newId, 'A campaign always needs two owners — hand the seat over instead of clearing it.');
      act.handoverOwner(id, { role: 'secondary', newId, reason: reason || 'manual update' });
    },
    updateContacts(id, contacts) {
      const cp = camp(id);
      need(isOwner(cp), 'only campaign owners or admins can edit contacts');
      const errs = contactsOk(contacts);
      need(!errs.length, errs.join(' '));
      const fmt = c => (c.slackChannels || []).map(x => x.name + (x.isMain ? ' (main)' : '')).join(', ') +
        ((c.emails || []).length ? ' | ' + c.emails.join(', ') : '');
      const before = fmt(cp.contacts || {});
      cp.contacts = contacts;
      audit('campaign.contacts_updated', { campaignId: id, before, after: fmt(contacts) });
      postFeed(cp, 'owner', 'Contact points updated — main channel ' + (mainChannel(cp) || '—') + '.');
      commit();
    },
    markNA(cid, reason) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(reason, 'reason required');
      const before = c.status; c.status = 'Not applicable'; c.naReason = reason;
      audit('consumer.not_applicable', { campaignId: cp.id, consumerId: cid, before, after: 'Not applicable', note: reason });
      commit();
    },
    requestRetirement(id) {
      const cp = camp(id); need(cp.status === 'Ready to retire', 'campaign is not Ready to retire');
      need(gate(cp).open, 'gate is closed');
      cp.approvals = [{ id: uid('ap'), approverId: 'david', role: 'Owner Approver', status: 'pending', at: null, comment: '' }];
      if (cp.risk === 'high') cp.approvals.push({ id: uid('ap'), approverId: 'jordan', role: 'SRE reviewer', status: 'pending', at: null, comment: '' });
      audit('retirement.requested', { campaignId: id, note: cp.approvals.length + ' approver(s) required' });
      notify('review', 'approver', 'Retirement requested: ' + cp.name, 'The retire gate is open. Approval needed to start cooldown.', id);
      postFeed(cp, 'retire', 'Retirement requested by ' + user().name + ' — waiting on ' + cp.approvals.length + ' approver(s).');
      markHandled(id);
      commit();
    },
    reviewRetirement(id, approvalId, approve, comment) {
      const cp = camp(id);
      const a = (cp.approvals || []).find(x => x.id === approvalId);
      need(a && a.status === 'pending', 'no pending approval');
      a.status = approve ? 'approved' : 'rejected'; a.at = nowISO(); a.comment = comment || '';
      a.reviewedBy = user().name;
      audit(approve ? 'retirement.approved' : 'retirement.rejected',
        { campaignId: id, before: 'pending', after: a.status, note: a.role + (comment ? ' — ' + comment : '') });
      if (!approve) {
        cp.status = 'Migrating'; cp.approvals = [];
        audit('campaign.gate_closed', { campaignId: id, actor: 'system', before: 'Ready to retire', after: 'Migrating', note: 'retirement rejected — must re-request' });
      }
      commit();
    },
    breakGlass(id, o) {
      const cp = camp(id);
      need(o.a1 && o.a2 && o.a1 !== o.a2 && o.reason, 'two distinct approvers and a reason are required');
      const before = cp.status;
      cp.status = 'Retiring'; cp.cooldownStartedAt = today(); cp.breakGlass = true;
      cp.approvals = [{ id: uid('ap'), approverId: o.a1, role: 'Break-glass approver', status: 'approved', at: nowISO(), comment: 'break-glass' },
                      { id: uid('ap'), approverId: o.a2, role: 'Break-glass approver', status: 'approved', at: nowISO(), comment: 'break-glass' }];
      audit('campaign.break_glass', { campaignId: id, before, after: 'Retiring',
        note: 'BREAK GLASS by ' + o.a1 + ' + ' + o.a2 + ' — ' + o.reason });
      notify('alert', 'owner:' + cp.id, 'Break-glass retirement: ' + cp.name, 'Used by ' + o.a1 + ' / ' + o.a2 + '. Cooldown still applies.', id);
      commit();
    },
    postComment(o) {
      state.comments.push({ id: uid('cm'), campaignId: o.campaignId, consumerId: o.consumerId || null,
        author: user().name, at: nowISO(), text: o.text });
      audit('comment.posted', { campaignId: o.campaignId, consumerId: o.consumerId || null, note: o.text.slice(0, 60) });
      commit();
    },
    /* -------- demo controls -------- */
    fastForward(n) {
      n = Math.max(1, Math.min(90, Math.round(n) || 1));
      state.clockOffset += n;
      state.consumers.forEach(c => {
        for (let i = 0; i < n; i++) {
          c.usage.push(c.active ? Math.max(1, Math.round(c.baseline * (0.72 + ((c.usage.length * 31) % 17) / 30))) : 0);
        }
        if (c.usage.length > 120) c.usage = c.usage.slice(-120);
      });
      // scheduled re-run only for live campaigns — paused/draft signals go stale
      const LIVE = ['Announced', 'Migrating', 'Ready to retire', 'Retiring'];
      state.signals.forEach(s => {
        if (s.health === 'healthy' && LIVE.indexOf(camp(s.campaignId).status) >= 0) s.lastRunAt = nowISO();
      });
      audit('demo.fast_forward', { actor: 'system', note: '+' + n + ' day(s)' });
      commit();
    },
    setConsumerZero(cid) {
      const c = cons(cid), cp = camp(c.campaignId);
      c.active = false;
      for (let i = 0; i < cp.obsWindow; i++) c.usage.push(0);
      audit('demo.usage_zeroed', { campaignId: cp.id, consumerId: cid, note: 'usage set to 0 (demo)' });
      commit();
    },
    spikeConsumer(cid) {
      const c = cons(cid), cp = camp(c.campaignId);
      c.active = true;
      c.usage[c.usage.length - 1] = c.baseline;
      audit('demo.usage_spike', { campaignId: cp.id, consumerId: cid, actor: 'system', note: c.caller + ' +' + c.baseline + ' req/day (demo)' });
      commit();
    },
    saveChecklist(cid, list) {
      const c = cons(cid);
      c.planChecklist = list;
      audit('consumer.plan_updated', { campaignId: c.campaignId, consumerId: cid, note: 'checklist: ' + list.join(', ') });
      commit();
    },
    simulateUsage(id) {
      const cp = camp(id);
      const c = prodConsumers(id)[0] || consumersOf(id)[0];
      need(c, 'no consumers');
      c.active = true; c.usage[c.usage.length - 1] = c.baseline;
      audit('demo.usage_spike', { campaignId: id, consumerId: c.id, actor: 'system', note: c.caller + ' +'+ c.baseline + ' req/day (demo)' });
      commit(); return c.caller;
    },
    simulateSignalFailure(id, on) {
      const s = prodSignals(id)[0] || signalsOf(id)[0];
      need(s, 'no signal');
      s.health = on ? 'failing' : 'healthy';
      s.error = on ? 'Simulated failure (demo control)' : null;
      s.lastRunAt = nowISO();
      audit('demo.signal_' + (on ? 'failed' : 'repaired'), { campaignId: id, actor: 'system', note: s.source });
      commit();
    },
    savePolicies(p) { Object.assign(state.policies, p); audit('admin.policies_saved', { note: JSON.stringify(p) }); commit(); },
    setSourceStatus(id, status) {
      const s = state.dataSources.find(d => d.id === id); s.status = status;
      audit('admin.source_status', { note: s.name + ' → ' + status });
      commit();
    },
    syncCatalog() {
      const s = state.dataSources.find(d => d.id === 'catalog');
      s.lastSync = nowISO();
      audit('admin.catalog_sync', { actor: 'system', note: state.catalog.length + ' entries' });
      commit();
    },
    /* -------- demo: owners & reassignment -------- */
    simulateReassignRequest(cid) {
      const c = cons(cid), cp = camp(c.campaignId);
      need(c.teamId, 'pick a consumer that already has a team');
      const t = team(c.teamId);
      const sug = c.suggestedTeamId && c.suggestedTeamId !== c.teamId ? c.suggestedTeamId
        : (state.teams.find(x => x.id !== c.teamId) || {}).id;
      act.requestReassign(cid, { suggestedTeam: sug,
        reason: 'Demo: ' + t.name + ' thinks this caller belongs to ' + team(sug).name + ' — checking with them.', by: t.manager });
      return t.name;
    },
    handoverPrimaryDemo(id) {
      const cp = camp(id);
      const cand = state.users.find(u => u.id !== cp.owners.primary && u.id !== cp.owners.secondary && u.role === 'owner')
        || state.users.find(u => u.id !== cp.owners.primary && u.id !== cp.owners.secondary);
      need(cand, 'no candidate available for handover');
      act.handoverOwner(id, { role: 'primary', newId: cand.id, reason: 'Demo handover — rotating the primary seat.' });
      return cand.name;
    },
    markNotifsRead() { state.notifications.forEach(n => { n.read = true; }); save(); emit(); },
    resetData() {
      try { root.localStorage && root.localStorage.removeItem(LS_KEY); } catch (e) {}
      state = DCM.seed(); audit('demo.reset', { actor: 'system', note: 'demo data reset' });
      save(); emit();
    },
  };

  /* ---------------- init ---------------- */
  state = load() || DCM.seed();
  save();

  DCM.store = {
    get state() { return state; },
    subscribe(fn) { listeners.push(fn); },
    emit,
    now, nowISO, today, daysUntil, relDay, addDays, isoDay, parseDay,
  };
  DCM.sel = {
    camp, cons, user, team, consumersOf, signalsOf, prodConsumers, prodSignals,
    isClosed, lastUsage, tailZeros, zeroRun, effDeadline, overdue, ackOverdue,
    sigFresh, sigOk, gate, kpis, usageSeries, globalKpis, myTeamConsumers,
    unowned, pendingApprovals, notifMatch, movedAway,
    uname, ownersOf, isOwner, ownersOk, coverage, localTime, contactsOk,
    mainChannel, ackDeadline, postFeed,
  };
  DCM.act = act;
})();
