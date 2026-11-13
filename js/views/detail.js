/* Campaign detail — header, KPIs, usage chart, gate panel, tabs
   (consumers / signals / activity / comments), owner actions. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  function gatePanel(cp) {
    const ui = DCM.ui, g = DCM.sel.gate(cp);
    const show = ['Announced', 'Migrating', 'Ready to retire', 'Retiring'].indexOf(cp.status) >= 0;
    if (!show) return '';
    return '<div class="card gate ' + (g.open ? 'gate--open' : 'gate--closed') + '">' +
      '<div class="gate__h"><h3>Retire gate</h3>' +
      (g.open ? '<span class="pill pill--green">OPEN — all conditions pass</span>'
              : '<span class="pill pill--red">CLOSED — fail-closed</span>') + '</div>' +
      '<ul class="gate__list">' + g.conditions.map(c =>
        '<li>' + ui.check(c.pass) + '<div><b>' + ui.esc(c.label) + '</b><span class="muted">' + ui.esc(c.detail) + '</span></div></li>').join('') + '</ul>' +
      (g.open
        ? '<a class="btn btn--primary" href="#/campaigns/' + cp.id + '/retire">Propose retirement →</a>'
        : '<span class="btn btn--primary is-disabled" title="The gate must be open to retire — there is no force-retire.">Propose retirement</span>') +
      '<div class="gate__foot muted">No force-retire. Break-glass (2 approvers) lives on the retire page as a last resort.</div>' +
      '</div>';
  }

  function consumersTab(cp, p, canReassign) {
    const ui = DCM.ui, sel = DCM.sel;
    const f = p.query.filter || 'all';
    let list = sel.consumersOf(cp.id);
    const FILTERS = [
      { id: 'all', label: 'All' },
      { id: 'overdue', label: 'Overdue' },
      { id: 'pending', label: 'Pending verification' },
      { id: 'disputed', label: 'Disputed' },
      { id: 'unowned', label: 'Unowned' },
    ];
    if (f === 'overdue') list = list.filter(c => sel.overdue(c, cp));
    else if (f === 'pending') list = list.filter(c => c.status === 'Pending verification');
    else if (f === 'disputed') list = list.filter(c => c.status === 'Disputed');
    else if (f === 'unowned') list = list.filter(c => !c.teamId);
    return '<div class="chiprow">' + FILTERS.map(x =>
        '<a class="chip chip--link' + (f === x.id ? ' chip--on' : '') + '" href="#/campaigns/' + cp.id + '?tab=consumers&filter=' + x.id + '">' + x.label + '</a>').join('') +
        (canReassign ? '<span style="flex:1"></span><button class="btn btn--sm" id="bulk-re">Bulk reassign…</button>' : '') + '</div>' +
      (list.length ? '<div class="tablewrap"><table class="table"><thead><tr>' +
        (canReassign ? '<th><input type="checkbox" id="ra-all" aria-label="select all"></th>' : '') +
        '<th>Caller</th><th>Team</th><th>Manager</th><th>Status</th><th>Due</th><th>Tickets</th><th class="num">req/day</th>' +
        (canReassign ? '<th></th>' : '') + '</tr></thead><tbody>' +
        list.map(c => {
          const t = c.teamId ? sel.team(c.teamId) : null;
          const od = sel.overdue(c, cp), ackOd = sel.ackOverdue(c, cp);
          const req = c.reassignmentRequest && c.reassignmentRequest.status === 'pending';
          return '<tr class="rowlink" data-href="#/consumers/' + c.id + '" tabindex="0">' +
            (canReassign ? '<td><input type="checkbox" class="ra-pick" data-id="' + c.id + '" ' + (sel.isClosed(c) ? 'disabled' : '') + ' aria-label="select ' + ui.esc(c.caller) + '"></td>' : '') +
            '<td class="mono">' + ui.esc(c.caller) + (c.env === 'staging' ? ' <span class="pill">staging</span>' : '') +
              (req ? ' <span class="pill pill--amber" title="reassignment requested by ' + ui.esc(c.reassignmentRequest.requestedBy) + '">reassign ⇄</span>' : '') + '</td>' +
            '<td>' + (t ? ui.esc(t.name) : '<span class="pill pill--red">unowned</span>') + '</td>' +
            '<td class="muted">' + (t ? ui.esc(t.manager) : '—') + '</td>' +
            '<td>' + ui.pill(od ? 'Overdue' : c.status) + (ackOd ? ' <span class="pill pill--amber" title="acknowledge deadline passed">ack overdue</span>' : '') + '</td>' +
            '<td>' + (t ? ui.fmtDate(['Notified', 'Detected'].indexOf(c.status) >= 0 ? sel.ackDeadline(c, cp) : sel.effDeadline(c, cp)) +
              ' ' + ui.daysChip(['Notified', 'Detected'].indexOf(c.status) >= 0 ? sel.ackDeadline(c, cp) : sel.effDeadline(c, cp)) +
              (c.ackDeadline && c.ackDeadline !== cp.ackDeadline ? ' <span class="pill" title="per-caller deadline set by reassignment">grace</span>' : '') : '—') + '</td>' +
            '<td>' + c.tickets.map(tk => '<a class="chip chip--mono" href="' + tk.url + '" onclick="event.stopPropagation();return false" title="' + ui.esc(tk.title) + '">' + ui.esc(tk.key) + '</a>').join(' ') + '</td>' +
            '<td class="num mono">' + sel.lastUsage(c) + '</td>' +
            (canReassign ? '<td class="rowact"><button class="btn btn--sm" data-re="' + c.id + '">' + (c.teamId ? 'Reassign' : 'Assign') + '</button></td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div>'
        : ui.empty('Nothing matches this filter', 'Consumers appear here once usage signals detect them.'));
  }

  function signalsTab(cp) {
    const ui = DCM.ui, sel = DCM.sel;
    const sigs = sel.signalsOf(cp.id);
    if (!sigs.length) return ui.empty('No signals', 'A campaign needs at least one usage signal.');
    return sigs.map(s => {
      const fresh = sel.sigFresh(s);
      const src = DCM.store.state.dataSources.find(d => d.id === s.source);
      return '<div class="card sig ' + (s.health !== 'healthy' ? 'sig--bad' : '') + '">' +
        '<div class="sig__h">' + ui.pill(s.health === 'healthy' ? (fresh ? 'healthy' : 'stale') : s.health) +
        '<b>' + ui.esc((src || { name: s.source }).name) + '</b><span class="pill">' + s.env + '</span>' +
        '<span class="muted">last run ' + ui.fmtDT(s.lastRunAt) + (fresh ? ' (fresh)' : ' — stale') + '</span></div>' +
        '<pre class="mono sig__q">' + ui.esc(s.query) + '</pre>' +
        (s.error ? '<div class="banner banner--red">' + ui.esc(s.error) + '</div>' : '') +
        '<div class="muted sig__meta">caller column <code>' + ui.esc(s.callerColumn) + '</code> · count column <code>' + ui.esc(s.countColumn) + '</code></div>' +
        '</div>';
    }).join('') +
    '<div class="banner banner--blue">Signals re-run hourly. A failing or stale signal keeps the gate closed even at zero usage (fail-closed).</div>';
  }

  function activityTab(cp) {
    const ui = DCM.ui;
    const rows = DCM.store.state.audit.filter(a => a.campaignId === cp.id).slice().reverse();
    if (!rows.length) return ui.empty('No activity yet');
    return '<ul class="feed">' + rows.map(a =>
      '<li><span class="feed__t">' + ui.fmtDT(a.at) + '</span><span class="feed__a">' + ui.esc(a.actor) + '</span>' +
      '<span class="mono feed__act">' + ui.esc(a.action) + '</span>' +
      (a.consumerId ? '<a href="#/consumers/' + a.consumerId + '">' + ui.esc((DCM.sel.cons(a.consumerId) || {}).caller || a.consumerId) + '</a>' : '') +
      (a.before || a.after ? '<span class="feed__ba">' + ui.esc(a.before) + ' → <b>' + ui.esc(a.after) + '</b></span>' : '') +
      (a.note ? '<span class="muted feed__n">' + ui.esc(a.note) + '</span>' : '') + '</li>').join('') + '</ul>';
  }

  function feedTab(cp) {
    const ui = DCM.ui;
    const rows = (cp.feed || []).slice().reverse();
    if (!rows.length) return ui.empty('Nothing posted yet', 'Key campaign events post to the main channel.');
    const ch = DCM.sel.mainChannel(cp) || '#—';
    return '<div class="banner banner--grey">Mirrored to <b class="mono">' + ui.esc(ch) + '</b> — the campaign\'s main channel.</div>' +
      '<ul class="feed">' + rows.map(f =>
        '<li><span class="feed__t">' + ui.fmtDT(f.at) + '</span><span class="feed__act">' + ui.esc(f.kind) + '</span>' +
        '<span class="feed__n">' + ui.esc(f.text) + '</span></li>').join('') + '</ul>';
  }

  function commentsTab(cp) {
    const ui = DCM.ui;
    const rows = DCM.store.state.comments.filter(c => c.campaignId === cp.id && !c.consumerId);
    return (rows.length ? '<ul class="comments">' + rows.map(c =>
      '<li class="comment">' + ui.avatar(c.author, true) + '<div><div class="comment__h"><b>' + ui.esc(c.author) + '</b><span class="muted">' + ui.fmtDT(c.at) + '</span></div>' +
      '<div class="comment__b">' + ui.esc(c.text) + '</div></div></li>').join('') + '</ul>'
      : ui.empty('No comments', 'Discussion happens here — not in email.')) +
      '<div class="composer"><textarea id="cbox" class="input" rows="2" placeholder="Write a comment — @mention people by name…"></textarea>' +
      '<button class="btn btn--primary" id="cpost">Comment</button></div>';
  }

  DCM.views.campaign = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const cp = sel.camp(p.id);
    if (!cp) { el.innerHTML = ui.empty('Campaign not found', '', '<a class="btn" href="#/campaigns">Back</a>'); return; }
    const u = sel.user(), k = sel.kpis(cp), g = sel.gate(cp);
    const isOwner = sel.isOwner(cp, u);
    const canReassign = isOwner && ['Announced', 'Migrating', 'Ready to retire'].indexOf(cp.status) >= 0;
    const tab = p.query.tab || 'consumers';
    const labels = sel.usageSeries(cp, 30).map((_, i) => ui.fmtDate(DCM.store.addDays(DCM.store.today(), i - 29)));

    const editBtn = isOwner && ['Draft', 'Announced', 'Migrating', 'Paused'].indexOf(cp.status) >= 0;
    const pauseBtn = isOwner && ['Announced', 'Migrating', 'Ready to retire'].indexOf(cp.status) >= 0;
    const resumeBtn = isOwner && cp.status === 'Paused';
    const cancelBtn = isOwner && ['Draft', 'In review', 'Announced', 'Migrating', 'Paused'].indexOf(cp.status) >= 0;
    const reviewUI = cp.status === 'In review' && ['approver', 'admin'].indexOf(u.role) >= 0;
    const submitBtn = isOwner && cp.status === 'Draft';

    el.innerHTML =
      '<div class="crumbs"><a href="#/campaigns">Campaigns</a> / ' + ui.esc(cp.name) + '</div>' +
      '<div class="camphead"><div>' +
      '<h1>' + ui.esc(cp.name) + ' ' + ui.pill(cp.status) + ' ' + ui.pill(cp.risk) + (cp.breakGlass ? ' <span class="pill pill--red">break-glass</span>' : '') + '</h1>' +
      '<div class="camphead__meta">' + ui.targetChip(cp.targetType, cp.target) +
      '<span class="ownersline">Owners: ' + ui.ownersLine(cp) + '</span>' +
      (sel.mainChannel(cp) ? '<span class="pill pill--blue" title="main channel">' + ui.esc(sel.mainChannel(cp)) + '</span>' : '') +
      ui.coverageLine(cp) +
      '<span>announced ' + (cp.announcedAt ? ui.fmtDate(cp.announcedAt) : '—') + '</span>' +
      '<span>migrate by ' + ui.fmtDate(cp.migrateDeadline) + ' ' + ui.daysChip(cp.migrateDeadline) + '</span>' +
      '<span>retire ' + ui.fmtDate(cp.retireDate) + ' ' + ui.daysChip(cp.retireDate) + '</span></div></div>' +
      '<div class="camphead__actions">' +
      '<a class="btn" href="#/campaigns/' + cp.id + '/notifications">Preview notifications</a>' +
      '<a class="btn" href="#/campaigns/' + cp.id + '/settings">Settings</a>' +
      (isOwner ? '<button class="btn" id="runsig">Run signals now</button>' : '') +
      (submitBtn ? '<button class="btn btn--primary" id="csubmit">Submit for review</button>' : '') +
      (editBtn ? '<button class="btn" id="cedit">Edit</button>' : '') +
      (pauseBtn ? '<button class="btn" id="cpause">Pause</button>' : '') +
      (resumeBtn ? '<button class="btn" id="cresume">Resume</button>' : '') +
      (cancelBtn ? '<button class="btn btn--danger-ghost" id="ccancel">Cancel</button>' : '') +
      '</div></div>' +
      (cp.regression && cp.status === 'Migrating' ? '<div class="banner banner--red"><b>⚠ Cooldown aborted — new production usage from <code>' + ui.esc(cp.regression.caller) + '</code> on ' + ui.fmtDate(cp.regression.at) + '.</b> Campaign returned to Migrating and the owner was alerted.</div>' : '') +
      (cp.status === 'Paused' ? '<div class="banner banner--grey"><b>Paused.</b> ' + ui.esc(cp.pauseReason || '') + '</div>' : '') +
      (cp.status === 'Cancelled' ? '<div class="banner banner--grey"><b>Cancelled.</b> This campaign is closed; the target stays live.</div>' : '') +
      (cp.status === 'Retired' ? '<div class="banner banner--green"><b>Retired ' + ui.fmtDate(cp.retiredAt) + '.</b> ' + ui.esc(cp.target) + ' is shut down.</div>' : '') +
      (cp.status === 'Retiring' ? '<div class="banner banner--amber"><b>Cooldown day ' + Math.min(cp.cooldown, Math.max(1, -DCM.store.daysUntil(cp.cooldownStartedAt))) + '/' + cp.cooldown + '.</b> Any new production usage sends the campaign back to Migrating and alerts the owner. <a href="#/campaigns/' + cp.id + '/retire">View retirement</a></div>' : '') +
      (reviewUI ? '<div class="banner banner--blue"><b>This campaign is awaiting review.</b> <button class="btn btn--primary btn--sm" id="capprove">Approve & announce</button> <button class="btn btn--sm" id="creject">Reject</button></div>' : '') +
      (cp.overrideReason ? '<div class="banner banner--amber">Policy override on record: ' + ui.esc(cp.overrideReason) + '</div>' : '') +

      '<div class="kpis">' +
      ui.kpi('Consumers', k.total, k.unowned ? k.unowned + ' unowned' : '', 'blue') +
      ui.kpi('Acknowledged', k.acked + '/' + k.total, '', k.acked === k.total ? 'green' : 'blue') +
      ui.kpi('Migrated / closed', k.closed + '/' + k.total, k.pending + ' pending verification', k.closed === k.total ? 'green' : 'blue') +
      ui.kpi('Overdue', k.overdue, '', k.overdue ? 'red' : 'grey') +
      '</div>' +

      '<div class="detailgrid"><div>' +
      '<div class="card"><h3>Production usage — last 30 days</h3>' +
      ui.chart(sel.usageSeries(cp, 30), labels) +
      '<div class="chart__foot muted">Aggregate req/day across ' + sel.prodConsumers(cp.id).length + ' production consumers · observation window ' + cp.obsWindow + 'd</div></div>' +
      ui.tabs([
        { id: 'consumers', label: 'Consumers', count: k.total },
        { id: 'signals', label: 'Signals', count: sel.signalsOf(cp.id).length },
        { id: 'feed', label: 'Channel feed', count: (cp.feed || []).length },
        { id: 'activity', label: 'Activity' },
        { id: 'comments', label: 'Comments', count: DCM.store.state.comments.filter(c => c.campaignId === cp.id && !c.consumerId).length },
      ], tab, id => '#/campaigns/' + cp.id + '?tab=' + id) +
      '<div id="tabbody">' +
      (tab === 'signals' ? signalsTab(cp) : tab === 'feed' ? feedTab(cp) : tab === 'activity' ? activityTab(cp) : tab === 'comments' ? commentsTab(cp) : consumersTab(cp, p, canReassign)) +
      '</div></div>' + gatePanel(cp) + '</div>' +
      '<div class="card"><h4>Why</h4><p>' + ui.esc(cp.reason) + '</p>' +
      '<dl class="dl"><dt>Replacement</dt><dd>' + ui.esc(cp.replacement || '—') + '</dd>' +
      '<dt>Migration guide</dt><dd>' + (cp.guideUrl ? '<a href="' + ui.esc(cp.guideUrl) + '">' + ui.esc(cp.guideUrl) + '</a>' : '—') + '</dd>' +
      '<dt>Reminders</dt><dd>' + cp.reminders + ', then escalate to manager</dd></dl></div>';

    // ---- wiring ----
    el.querySelectorAll('.rowlink').forEach(r => {
      r.onclick = () => location.hash = r.dataset.href.slice(1);
      r.onkeydown = e => { if (e.key === 'Enter') location.hash = r.dataset.href.slice(1); };
    });
    const on = (s, fn) => { const b = el.querySelector(s); if (b) b.onclick = fn; };
    on('#runsig', () => {
      const b = el.querySelector('#runsig'); b.innerHTML = ui.spinner() + ' Running…'; b.disabled = true;
      setTimeout(() => { DCM.act.runSignals(cp.id); ui.toast('Signals re-ran — audit updated'); }, 800);
    });
    on('#cedit', () => {
      const m = ui.modal({
        title: 'Edit campaign', size: 'lg',
        body:
          '<div class="grid2">' +
          ui.field('Name', '<input id="e-name" class="input" value="' + ui.esc(cp.name) + '">') +
          ui.field('Risk', '<select id="e-risk" class="input">' + ['low', 'medium', 'high'].map(r => '<option ' + (cp.risk === r ? 'selected' : '') + '>' + r + '</option>').join('') + '</select>') +
          '</div>' +
          ui.field('Reason', '<textarea id="e-reason" class="input" rows="3">' + ui.esc(cp.reason) + '</textarea>') +
          '<div class="grid2">' +
          ui.field('Replacement', '<input id="e-repl" class="input" value="' + ui.esc(cp.replacement) + '">') +
          ui.field('Guide URL', '<input id="e-guide" class="input" value="' + ui.esc(cp.guideUrl) + '">') +
          '</div><div class="grid3">' +
          ui.field('Ack deadline', '<input id="e-ack" type="date" class="input" value="' + cp.ackDeadline + '">') +
          ui.field('Migrate deadline', '<input id="e-mig" type="date" class="input" value="' + cp.migrateDeadline + '">') +
          ui.field('Retire date', '<input id="e-ret" type="date" class="input" value="' + cp.retireDate + '">') +
          '</div>',
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Save</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        const v = s => m.el.querySelector(s).value;
        try {
          DCM.act.editCampaign(cp.id, {
            name: v('#e-name'), risk: v('#e-risk'), reason: v('#e-reason'), replacement: v('#e-repl'),
            guideUrl: v('#e-guide'), ackDeadline: v('#e-ack'), migrateDeadline: v('#e-mig'), retireDate: v('#e-ret'),
          });
        } catch (e) { ui.toast(e.message, 'err'); return; }
        m.close(); ui.toast('Campaign updated');
      };
    });
    on('#cpause', async () => {
      const m = ui.modal({ title: 'Pause campaign', body: ui.field('Reason', '<textarea id="pz" class="input" rows="2" placeholder="e.g. ownership transfer in progress"></textarea>'), footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Pause</button>' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        try { DCM.act.pauseCampaign(cp.id, m.el.querySelector('#pz').value || 'paused'); m.close(); }
        catch (e) { ui.toast(e.message, 'err'); }
      };
    });
    on('#cresume', () => { try { DCM.act.resumeCampaign(cp.id); } catch (e) { ui.toast(e.message, 'err'); } });
    on('#ccancel', () => {
      const m = ui.modal({
        title: 'Cancel campaign?',
        body: '<p>This closes the campaign — <b>' + ui.esc(cp.target) + '</b> stays live and consumers are released. Recorded in the audit log.</p>' +
          ui.field('Reason', '<input id="ccwhy" class="input" placeholder="why?">'),
        footer: '<button class="btn" data-x>Keep it</button><button class="btn btn--danger" data-ok>Cancel campaign</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        try { DCM.act.cancelCampaign(cp.id, m.el.querySelector('#ccwhy').value || ''); m.close(); }
        catch (e) { ui.toast(e.message, 'err'); }
      };
    });
    on('#csubmit', () => {
      try { DCM.act.submitCampaign(cp.id); ui.toast('Submitted — waiting on Owner Approver'); }
      catch (e) { ui.toast(e.message, 'err'); }
    });
    on('#capprove', () => {
      try { DCM.act.approveCampaign(cp.id); ui.toast('Campaign announced'); }
      catch (e) { ui.toast(e.message, 'err'); }
    });
    on('#creject', async () => { if (await ui.confirm('Reject campaign?', '<p>It goes back to Draft for the owner to revise.</p>', { danger: true, okLabel: 'Reject' })) DCM.act.rejectCampaign(cp.id, 'sent back by approver'); });
    on('#cpost', () => {
      const box = el.querySelector('#cbox');
      if (!box.value.trim()) return;
      DCM.act.postComment({ campaignId: cp.id, text: box.value.trim() });
      ui.toast('Comment posted');
    });
    // reassign: per-row + bulk picker (stop row navigation)
    el.querySelectorAll('.ra-pick').forEach(x => { x.onclick = ev => ev.stopPropagation(); });
    el.querySelectorAll('[data-re]').forEach(b => b.onclick = ev => {
      ev.stopPropagation();
      DCM.reassign.open(cp.id, [b.dataset.re]);
    });
    on('#bulk-re', () => {
      const ids = Array.from(el.querySelectorAll('.ra-pick:checked')).map(x => x.dataset.id);
      if (!ids.length) { ui.toast('Select at least one consumer.', 'err'); return; }
      DCM.reassign.open(cp.id, ids);
    });
    const allBox = el.querySelector('#ra-all');
    if (allBox) allBox.onchange = () => el.querySelectorAll('.ra-pick:not(:disabled)').forEach(x => x.checked = allBox.checked);
  };
})();
