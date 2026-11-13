/* Consumer detail — evidence, Acknowledge / Request extension / Dispute,
   plan checklist, tickets, pending-verification, comments. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  const CHECKS = [
    ['code-paths', 'Code paths updated'],
    ['config', 'Config / flags switched'],
    ['deployed', 'Deployed to production'],
    ['docs', 'Runbook & docs updated'],
  ];

  function evCard(c, cp) {
    const ui = DCM.ui, sel = DCM.sel;
    const last = sel.lastUsage(c);
    const avg7 = Math.round(c.usage.slice(-7).reduce((a, b) => a + b, 0) / 7);
    const sig = cp ? sel.signalsOf(cp.id).find(s => s.env === c.env) || sel.signalsOf(cp.id)[0] : null;
    const fresh = sig ? sel.sigFresh(sig) && sig.health === 'healthy' : false;
    return '<div class="kpis kpis--4">' +
      ui.kpi('req/day (last)', last, '', last ? 'blue' : 'green') +
      ui.kpi('7d average', avg7, '', 'grey') +
      ui.kpi('zero-usage streak', sel.zeroRun(c) + 'd', 'of ' + cp.obsWindow + 'd needed', sel.zeroRun(c) >= cp.obsWindow ? 'green' : 'grey') +
      ui.kpi('signal freshness', sig ? (sig.health === 'healthy' ? (fresh ? 'fresh' : 'stale') : 'failing') : 'none', sig ? ui.fmtDT(sig.lastRunAt) : '', fresh ? 'green' : 'red') +
      '</div>';
  }

  function ticketSection(c, cp) {
    const ui = DCM.ui;
    return '<div class="card"><h4>Tickets</h4>' +
      (c.tickets.length ? '<ul class="ticklist">' + c.tickets.map(t =>
        '<li><a class="chip chip--mono" href="' + t.url + '" onclick="event.preventDefault()">' + ui.esc(t.key) + '</a> ' + ui.esc(t.title) + ' ' + ui.pill(t.status) + '</li>').join('') + '</ul>'
        : '<p class="muted">No tickets yet — link an existing one or create a pre-filled ticket.</p>') +
      '<div class="btnrow"><button class="btn btn--sm" id="t-link">Link existing</button><button class="btn btn--sm" id="t-new">Create ticket</button></div></div>';
  }

  function planSection(c) {
    const ui = DCM.ui;
    return '<div class="card"><h4>Migration plan</h4>' +
      (c.plan ? '<p>' + ui.esc(c.plan) + '</p>' : '<p class="muted">No plan yet.</p>') +
      '<div class="checks">' + CHECKS.map(([k, label]) =>
        '<label class="check"><input type="checkbox" data-chk="' + k + '" ' + ((c.planChecklist || []).indexOf(k) >= 0 ? 'checked' : '') + '> ' + label + '</label>').join('') + '</div></div>';
  }

  function decision(c, cp, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const mode = p.query.mode || 'ack';
    if (['Draft', 'Cancelled', 'Retired'].indexOf(cp.status) >= 0) return '';
    if (DCM.sel.isClosed(c) || c.status === 'Pending verification' || c.status === 'Disputed' || c.status === 'Extension requested') return '';
    if (!c.teamId) {
      return '<div class="card card--flag"><h4>Unowned caller</h4>' +
        '<p>The service catalog could not map <b>' + ui.esc(c.caller) + '</b> to a team' +
        (c.suggestReason ? ' — suggestion: <b>' + ui.esc(sel.team(c.suggestedTeamId).name) + '</b> (' + ui.esc(c.suggestReason) + ')' : '') + '.</p>' +
        '<p class="muted">Until it is assigned or marked N/A it keeps the campaign gate closed.</p>' +
        '<a class="btn btn--primary" href="#/unowned">Open Unowned queue</a></div>';
    }
    const seg = (id, label) => '<a class="seg__o' + (mode === id ? ' seg__o--on' : '') + '" href="#/consumers/' + c.id + '?mode=' + id + '">' + label + '</a>';
    let form = '';
    if (mode === 'ack') {
      form =
        '<div class="grid2">' +
        ui.field('Migration owner <i>*</i>', '<input id="a-owner" class="input" value="' + ui.esc(c.ackedBy || DCM.sel.user().name) + '">') +
        ui.field('Expected done by <i>*</i>', '<input id="a-date" type="date" class="input" value="' + (c.expectedDate || sel.effDeadline(c, cp)) + '">',
          { hint: 'Must be ≤ deadline ' + ui.fmtDate(sel.effDeadline(c, cp)) }) + '</div>' +
        ui.field('Short plan <i>*</i>', '<textarea id="a-plan" class="input" rows="3" placeholder="How will you migrate off ' + ui.esc(cp.target) + '?">' + ui.esc(c.plan) + '</textarea>') +
        '<div class="field__e" id="a-err" hidden></div>' +
        '<button class="btn btn--primary" id="a-save">' + (c.status === 'Acknowledged' || c.status === 'In progress' ? 'Update plan' : 'Acknowledge') + '</button>';
    } else if (mode === 'ext') {
      form =
        '<div class="banner banner--blue">Current deadline: <b>' + ui.fmtDate(sel.effDeadline(c, cp)) + '</b> — the campaign owner reviews requests.</div>' +
        '<div class="grid2">' +
        ui.field('New date <i>*</i>', '<input id="x-date" type="date" class="input" value="' + DCM.store.addDays(sel.effDeadline(c, cp), 14) + '">') +
        ui.field('Reason <i>*</i>', '<input id="x-why" class="input" placeholder="why do you need more time?">') + '</div>' +
        '<button class="btn btn--primary" id="x-save">Request extension</button>';
    } else {
      form =
        '<div class="banner banner--amber">Dispute says this caller is a <b>false match</b>. The owner reviews evidence and either releases the consumer (N/A) or keeps it.</div>' +
        ui.field('Why is this a false match? <i>*</i>', '<textarea id="d-why" class="input" rows="3" placeholder="e.g. these are LB health probes, not application calls"></textarea>') +
        '<button class="btn btn--danger" id="d-save">File dispute</button>';
    }
    return '<div class="card"><h4>Your response</h4>' +
      '<div class="seg" role="tablist">' + seg('ack', 'Acknowledge') + seg('ext', 'Request extension') + seg('dispute', 'Dispute') + '</div>' + form + '</div>';
  }

  function reassignCard(c, cp) {
    const ui = DCM.ui, sel = DCM.sel, u = sel.user();
    const canAct = sel.isOwner(cp, u) || u.role === 'admin';
    const req = c.reassignmentRequest;
    let banner = '';
    if (req && req.status === 'pending')
      banner = '<div class="banner banner--amber"><b>Reassignment requested</b> by ' + ui.esc(req.requestedBy) +
        (req.suggestedTeam ? ' → ' + ui.esc(sel.team(req.suggestedTeam).name) : '') + ': “' + ui.esc(req.reason) + '”' +
        (canAct ? ' — <button class="btn btn--sm" data-ra-open>Review</button>' : ' — waiting on the campaign owners.') + '</div>';
    else if (req && req.status === 'rejected')
      banner = '<div class="banner banner--grey"><b>Reassignment rejected</b> by ' + ui.esc(req.reviewedBy) + ': ' + ui.esc(req.reviewNote || '') + '</div>';
    if (!c.teamId || ['Cancelled', 'Retired'].indexOf(cp.status) >= 0 || sel.isClosed(c)) return banner;
    return banner + '<div class="card"><div class="btnrow">' +
      (canAct
        ? '<button class="btn btn--sm" data-ra-open>Reassign team…</button>'
        : '<button class="btn btn--sm" data-ra-open>Not our team? Request reassignment</button>') +
      '<span class="muted">' + (canAct ? 'Direct reassignment needs a reason.' : 'An owner reviews the request — your team keeps this caller until approved.') + '</span></div></div>';
  }

  function historyCard(c) {
    const ui = DCM.ui, sel = DCM.sel;
    const h = c.assignmentHistory || [];
    if (!h.length) return '';
    const tn = id => id ? sel.team(id).name : 'Unowned';
    return '<div class="card"><h4>Assignment history</h4>' +
      '<ul class="feed">' + h.slice().reverse().map(x =>
        '<li><span class="feed__t">' + ui.fmtDT(x.at) + '</span><span class="feed__act">' + ui.esc(tn(x.fromTeam)) + ' → ' + ui.esc(tn(x.toTeam)) + '</span>' +
        '<span><span class="muted">by ' + ui.esc(x.by) + ' — ' + ui.esc(x.reason || '') + '</span>' +
        (x.snapshot ? '<div class="ra-snap muted">then: ' + ui.esc(x.snapshot.status) +
          (x.snapshot.ackedBy ? ' · committed ' + ui.fmtDate(x.snapshot.expectedDate) + ' by ' + ui.esc(x.snapshot.ackedBy) : '') +
          (x.snapshot.tickets && x.snapshot.tickets.length ? ' · tickets ' + x.snapshot.tickets.map(t => ui.esc(t.key)).join(', ') : '') +
          (x.snapshot.plan ? ' · plan: “' + ui.esc(x.snapshot.plan.slice(0, 90)) + (x.snapshot.plan.length > 90 ? '…' : '') + '”' : '') +
          ' <span class="pill">read-only</span></div>' : '') + '</span></li>').join('') + '</ul></div>';
  }

  function questionsCard(cp) {
    const ui = DCM.ui;
    return '<div class="card"><h4>Questions?</h4>' +
      '<div class="qowners">' + DCM.sel.ownersOf(cp).map(o =>
        '<div>' + ui.avatar(o.user.name, true) + ' <b>' + ui.esc(o.user.name) + '</b> <span class="muted">' + o.role + ' · ' + ui.esc(o.user.location || '') + ' ' + DCM.sel.localTime(o.user) + '</span></div>').join('') + '</div>' +
      '<div style="margin-top:8px">' + ui.contactPills(cp) + '</div>' +
      '<p class="muted" style="margin-top:6px">Owner notifications go to both — whoever is awake answers.</p></div>';
  }

  function ownerInbox(c, cp) {
    const ui = DCM.ui, sel = DCM.sel, u = sel.user();
    const isOwner = sel.isOwner(cp, u) || u.role === 'admin' || u.role === 'approver';
    if (!isOwner) return '';
    let out = '';
    if (c.status === 'Extension requested' && c.extension) {
      out += '<div class="card card--flag"><h4>Extension request — owner review</h4>' +
        '<p>Requested <b>' + ui.fmtDate(c.extension.newDate) + '</b> (current ' + ui.fmtDate(sel.effDeadline(c, cp)) + ')</p>' +
        '<p>' + ui.esc(c.extension.reason) + '</p>' +
        '<div class="btnrow"><button class="btn btn--sm btn--primary" id="ext-ok">Approve</button><button class="btn btn--sm" id="ext-no">Reject</button></div></div>';
    }
    if (c.status === 'Disputed' && c.dispute) {
      out += '<div class="card card--flag"><h4>Dispute — owner review</h4><p>' + ui.esc(c.dispute.reason) + '</p>' +
        '<div class="btnrow"><button class="btn btn--sm btn--primary" id="dsp-ok">Accept — mark N/A</button><button class="btn btn--sm" id="dsp-no">Reject — keep consumer</button></div></div>';
    }
    return out;
  }

  function statusCard(c, cp) {
    const ui = DCM.ui, sel = DCM.sel;
    if (c.status === 'Pending verification') {
      const z = sel.zeroRun(c), need = cp.obsWindow;
      return '<div class="card card--flag"><h4>Pending verification</h4>' +
        '<p>Marked done — the <b>system</b> verifies. "Mark as done" never jumps straight to Migrated.</p>' +
        '<p>Zero-usage streak: <b>' + Math.min(z, need) + ' / ' + need + ' days</b> of the observation window.</p>' +
        ui.progress(Math.min(z, need), need) +
        '<p class="muted">' + (z >= need ? 'Signals are fresh — verification runs on the next signal pass.' : 'Keep usage at 0. Fast-forward days in Demo controls to simulate.') + '</p></div>';
    }
    if (c.status === 'Migrated') return '<div class="card card--ok"><b>Migrated ' + ui.fmtDate(c.verifiedAt) + '.</b> Verified by ' + cp.obsWindow + 'd of zero usage — not by a button.</div>';
    if (c.status === 'Not applicable') return '<div class="card"><b>Not applicable.</b><p class="muted">' + ui.esc(c.naReason || '') + '</p></div>';
    if (c.status === 'Extension approved' && c.extension) return '<div class="card"><b>Extension approved</b><p class="muted">until ' + ui.fmtDate(c.extension.approvedUntil) + ' by ' + ui.esc(c.extension.reviewedBy) + '</p></div>';
    return '';
  }

  function commentsBlock(c, cp) {
    const ui = DCM.ui;
    const rows = DCM.store.state.comments.filter(x => x.consumerId === c.id);
    return '<div class="card"><h4>Discussion</h4>' +
      (rows.length ? '<ul class="comments">' + rows.map(cm =>
        '<li class="comment">' + ui.avatar(cm.author, true) + '<div><div class="comment__h"><b>' + ui.esc(cm.author) + '</b><span class="muted">' + ui.fmtDT(cm.at) + '</span></div><div class="comment__b">' + ui.esc(cm.text) + '</div></div></li>').join('') + '</ul>'
        : '<p class="muted">No comments — discussion happens here, not in email.</p>') +
      '<div class="composer"><textarea id="ccbox" class="input" rows="2" placeholder="Comment — @mention with @Name…"></textarea>' +
      '<button class="btn btn--primary" id="ccpost">Post</button></div></div>';
  }

  DCM.views.consumer = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const c = sel.cons(p.id);
    if (!c) { el.innerHTML = ui.empty('Consumer not found'); return; }
    const cp = sel.camp(c.campaignId);
    const t = c.teamId ? sel.team(c.teamId) : null;
    const od = sel.overdue(c, cp);

    el.innerHTML =
      '<div class="crumbs"><a href="#/campaigns">Campaigns</a> / <a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a> / <b>' + ui.esc(c.caller) + '</b></div>' +
      '<div class="pagehead"><div><h1 class="mono">' + ui.esc(c.caller) + ' ' + ui.pill(od ? 'Overdue' : c.status) + '</h1>' +
      '<div class="camphead__meta">' + ui.targetChip(cp.targetType, cp.target) +
      '<span class="pill">' + c.env + '</span>' +
      (t ? '<span>team <b>' + ui.esc(t.name) + '</b></span><span>manager ' + ui.esc(t.manager) + '</span>' : '<span class="pill pill--red">unowned</span>') +
      (c.expectedDate ? '<span>expected ' + ui.fmtDate(c.expectedDate) + '</span>' : '') +
      '<span>due ' + ui.fmtDate(sel.effDeadline(c, cp)) + ' ' + ui.daysChip(sel.effDeadline(c, cp)) + '</span></div></div>' +
      '<div class="btnrow">' +
      (['Acknowledged', 'In progress', 'Extension approved'].indexOf(c.status) >= 0 ? '<button class="btn btn--primary" id="mdone">Mark as done</button>' : '') +
      '</div></div>' +
      '<div class="congrid"><div>' + evCard(c, cp) + reassignCard(c, cp) + decision(c, cp, p) + planSection(c) + ticketSection(c, cp) + historyCard(c) + commentsBlock(c, cp) + '</div>' +
      '<div>' + statusCard(c, cp) + ownerInbox(c, cp) + questionsCard(cp) +
      '<div class="card"><h4>30-day usage</h4>' + ui.chart(c.usage.slice(-30), c.usage.slice(-30).map((_, i) => ui.fmtDate(DCM.store.addDays(DCM.store.today(), i - 29))), { w: 380, h: 120 }) + '</div></div></div>';

    const on = (s, fn) => { const b = el.querySelector(s); if (b) b.onclick = fn; };
    el.querySelectorAll('[data-ra-open]').forEach(b => b.onclick = () => DCM.reassign.open(cp.id, [c.id]));
    el.querySelectorAll('[data-chk]').forEach(ch => ch.onchange = () => {
      DCM.act.saveChecklist(c.id, CHECKS.map(([k]) => k).filter(k => el.querySelector('[data-chk="' + k + '"]').checked));
    });
    on('#a-save', () => {
      const owner = el.querySelector('#a-owner').value.trim();
      const date = el.querySelector('#a-date').value;
      const plan = el.querySelector('#a-plan').value.trim();
      const err = el.querySelector('#a-err');
      err.hidden = true;
      if (!owner || !date || !plan) { err.textContent = 'Owner, expected date and a short plan are all required.'; err.hidden = false; return; }
      if (date > sel.effDeadline(c, cp)) { err.textContent = 'Expected date must be on or before the deadline (' + sel.effDeadline(c, cp) + '). Request an extension instead.'; err.hidden = false; return; }
      try { DCM.act.acknowledge(c.id, { owner, expectedDate: date, plan }); ui.toast('Acknowledged'); }
      catch (e) { err.textContent = e.message; err.hidden = false; }
    });
    on('#x-save', () => {
      const date = el.querySelector('#x-date').value, why = el.querySelector('#x-why').value.trim();
      try { DCM.act.requestExtension(c.id, { newDate: date, reason: why }); ui.toast('Extension requested — owner notified'); }
      catch (e) { ui.toast(e.message, 'err'); }
    });
    on('#d-save', () => {
      const why = el.querySelector('#d-why').value.trim();
      if (!why) { ui.toast('A reason is required', 'err'); return; }
      DCM.act.dispute(c.id, { reason: why }); ui.toast('Dispute filed — owner notified');
    });
    on('#mdone', () => {
      const m = ui.modal({
        title: 'Mark as done?',
        body: '<p>This moves <b>' + ui.esc(c.caller) + '</b> to <b>Pending verification</b> — it does <b>not</b> mark it Migrated.</p>' +
          '<p class="muted">The system only marks Migrated after usage is 0 for the full ' + cp.obsWindow + '-day observation window and the production signal is healthy.</p>',
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Mark as done</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => { try { DCM.act.markDone(c.id); m.close(); ui.toast('Pending verification — system is watching usage'); } catch (e) { m.close(); ui.toast(e.message, 'err'); } };
    });
    on('#t-link', () => {
      const m = ui.modal({
        title: 'Link existing ticket',
        body: ui.field('Ticket key', '<input id="tk" class="input" placeholder="e.g. CHK-421">'),
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Link</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        const k = m.el.querySelector('#tk').value.trim();
        if (!k) return;
        DCM.act.linkTicket(c.id, k.toUpperCase()); m.close(); ui.toast('Ticket linked');
      };
    });
    on('#t-new', () => {
      const m = ui.modal({
        title: 'Create ticket',
        body: ui.field('Title', '<input id="nt-t" class="input" value="Migrate ' + ui.esc(c.caller) + ' off ' + ui.esc(cp.target) + '">') +
          ui.field('Description', '<textarea id="nt-d" class="input" rows="4">Part of campaign "' + ui.esc(cp.name) + '" — ' + ui.esc(cp.target) + ' is deprecated.\n\nReplacement: ' + ui.esc(cp.replacement || 'see campaign') + '\nDeadline: ' + sel.effDeadline(c, cp) + '\nCampaign: #/campaigns/' + cp.id + '\nConsumer: #/consumers/' + c.id + '</textarea>'),
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Create</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        const key = DCM.act.createTicket(c.id, { title: m.el.querySelector('#nt-t').value, desc: m.el.querySelector('#nt-d').value });
        m.close(); ui.toast('Created ' + key + ' — status moved to In progress');
      };
    });
    on('#ext-ok', () => DCM.act.reviewExtension(c.id, true, 'approved'));
    on('#ext-no', () => DCM.act.reviewExtension(c.id, false, 'no capacity for this either'));
    on('#dsp-ok', () => DCM.act.resolveDispute(c.id, true, 'confirmed with net-eng — probes excluded'));
    on('#dsp-no', () => DCM.act.resolveDispute(c.id, false, 'traffic is real — please plan migration'));
    on('#ccpost', () => {
      const box = el.querySelector('#ccbox');
      if (!box.value.trim()) return;
      DCM.act.postComment({ campaignId: cp.id, consumerId: c.id, text: box.value.trim() });
      ui.toast('Posted');
    });
  };
})();
