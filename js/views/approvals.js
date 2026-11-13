/* Approvals inbox — campaign reviews, retirement approvals, extensions, disputes. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  function commentModal(title, okLabel, danger) {
    const ui = DCM.ui;
    return new Promise(res => {
      const m = ui.modal({
        title,
        body: ui.field('Comment', '<textarea id="rc" class="input" rows="2" placeholder="optional — goes to the audit log"></textarea>'),
        footer: '<button class="btn" data-x>Cancel</button><button class="btn ' + (danger ? 'btn--danger' : 'btn--primary') + '" data-ok>' + okLabel + '</button>',
      });
      m.el.querySelector('[data-x]').onclick = () => { m.close(); res(null); };
      m.el.querySelector('[data-ok]').onclick = () => { const v = m.el.querySelector('#rc').value; m.close(); res(v); };
    });
  }

  DCM.views.approvals = function (el) {
    const ui = DCM.ui, sel = DCM.sel, u = sel.user();
    const items = sel.pendingApprovals();
    const reviews = items.filter(i => i.kind === 'review');
    const rets = items.filter(i => i.kind === 'retirement');
    const exts = items.filter(i => i.kind === 'extension');
    const disps = items.filter(i => i.kind === 'dispute');
    const reass = items.filter(i => i.kind === 'reassign');

    const canReview = ['approver', 'admin'].indexOf(u.role) >= 0;

    function itemHTML(it) {
      if (it.kind === 'review') return {
        title: 'Campaign review: <a href="#/campaigns/' + it.cp.id + '">' + ui.esc(it.cp.name) + '</a>',
        sub: ui.targetChip(it.cp.targetType, it.cp.target) + ' ' + ui.pill(it.cp.risk) + ' · ' + sel.consumersOf(it.cp.id).length + ' consumers · wants Announced',
        need: 'Owner Approver', id: it.cp.id,
      };
      if (it.kind === 'retirement') {
        const ap = DCM.store.state.users.find(x => x.id === it.approval.approverId);
        return {
          title: 'Retirement: <a href="#/campaigns/' + it.cp.id + '/retire">' + ui.esc(it.cp.name) + '</a>',
          sub: 'waiting on ' + ui.esc(ap ? ap.name : it.approval.approverId) + ' (' + ui.esc(it.approval.role) + ') · gate is open · ' + it.cp.cooldown + 'd cooldown follows',
          need: it.approval.role, id: it.cp.id, ap: it.approval.id,
        };
      }
      if (it.kind === 'extension') return {
        title: 'Extension: <a href="#/consumers/' + it.c.id + '">' + ui.esc(it.c.caller) + '</a> — ' + ui.esc(it.cp.name),
        sub: 'wants ' + ui.fmtDate(it.c.extension.newDate) + ' (deadline ' + ui.fmtDate(sel.effDeadline(it.c, it.cp)) + ') — ' + ui.esc(it.c.extension.reason),
        need: 'Campaign Owner', id: it.cp.id, cid: it.c.id,
      };
      if (it.kind === 'reassign') {
        const r = it.c.reassignmentRequest;
        return {
          title: 'Reassignment: <a href="#/consumers/' + it.c.id + '">' + ui.esc(it.c.caller) + '</a> — ' + ui.esc(it.cp.name),
          sub: ui.esc(r.requestedBy) + ' asks to move it off <b>' + ui.esc(sel.team(it.c.teamId).name) + '</b>' +
            (r.suggestedTeam ? ' → suggested ' + ui.esc(sel.team(r.suggestedTeam).name) : '') + ' — “' + ui.esc(r.reason) + '”',
          need: 'Campaign Owner', id: it.cp.id, cid: it.c.id, reassign: true,
        };
      }
      return {
        title: 'Dispute: <a href="#/consumers/' + it.c.id + '">' + ui.esc(it.c.caller) + '</a> — ' + ui.esc(it.cp.name),
        sub: 'claims false match — ' + ui.esc(it.c.dispute.reason),
        need: 'Campaign Owner', id: it.cp.id, cid: it.c.id,
      };
    }

    function section(label, arr) {
      if (!arr.length) return '';
      return '<h3 class="sechead">' + label + ' <span class="muted">(' + arr.length + ')</span></h3>' +
        arr.map((it, ix) => {
          const h = itemHTML(it);
          const canAct = h.need === 'Owner Approver' ? ['approver', 'admin'].indexOf(u.role) >= 0
            : h.need === 'SRE reviewer' ? ['sre', 'admin'].indexOf(u.role) >= 0
            : sel.isOwner(it.cp, u) || ['admin', 'approver'].indexOf(u.role) >= 0;
          const okLabel = h.reassign ? 'Review…' : 'Approve';
          return '<div class="card appitem"><div><div class="appitem__t">' + h.title + '</div><div class="appitem__s muted">' + h.sub + '</div></div>' +
            '<div class="appitem__r"><span class="pill">needs ' + ui.esc(h.need) + '</span>' +
            (canAct ? '<button class="btn btn--sm btn--primary" data-ok-i="' + label + ix + '">' + okLabel + '</button><button class="btn btn--sm" data-no-i="' + label + ix + '">Reject</button>' : '') +
            '</div></div>';
        }).join('');
    }

    el.innerHTML =
      '<div class="pagehead"><div><h1>Approvals</h1><p class="muted">Signed-off decisions — every one lands in the audit log with a comment.</p></div></div>' +
      (canReview || u.role === 'owner' || u.role === 'admin' ? '' : '<div class="banner banner--blue">You are viewing as <b>' + ui.esc(u.title) + '</b> — approvals are read-only for this role. Switch to Owner Approver or Campaign Owner.</div>') +
      (items.length
        ? section('Campaign reviews', reviews) + section('Retirement approvals', rets) + section('Reassignment requests', reass) + section('Extension requests', exts) + section('Disputes', disps)
        : ui.empty('Inbox zero', 'No pending reviews, retirements, reassignments, extensions or disputes.'));

    // wire decisions by reconstructing item list in render order
    const flat = [];
    [['Campaign reviews', reviews], ['Retirement approvals', rets], ['Reassignment requests', reass], ['Extension requests', exts], ['Disputes', disps]].forEach(([label, arr]) => arr.forEach((it, ix) => flat.push([label + ix, it])));
    flat.forEach(([key, it]) => {
      const okB = el.querySelector('[data-ok-i="' + key + '"]'), noB = el.querySelector('[data-no-i="' + key + '"]');
      if (okB) okB.onclick = async () => {
        if (it.kind === 'reassign') { DCM.reassign.open(it.cp.id, [it.c.id]); return; }
        const comment = await commentModal('Approve', 'Approve'); if (comment === null) return;
        try {
          if (it.kind === 'review') { DCM.act.approveCampaign(it.cp.id); ui.toast('Announced'); }
          else if (it.kind === 'retirement') { DCM.act.reviewRetirement(it.cp.id, it.approval.id, true, comment); ui.toast('Approved'); }
          else if (it.kind === 'extension') { DCM.act.reviewExtension(it.c.id, true, comment); ui.toast('Extension approved'); }
          else { DCM.act.resolveDispute(it.c.id, true, comment); ui.toast('Dispute accepted — consumer marked N/A'); }
        } catch (e) { ui.toast(e.message, 'err'); }
      };
      if (noB) noB.onclick = async () => {
        const comment = await commentModal(it.kind === 'reassign' ? 'Reject request — reason required' : 'Reject', 'Reject', true);
        if (comment === null) return;
        if (it.kind === 'reassign' && !comment.trim()) { ui.toast('Reject needs a reason — it goes back to the requester.', 'err'); return; }
        try {
          if (it.kind === 'review') { DCM.act.rejectCampaign(it.cp.id, comment); ui.toast('Sent back to Draft', 'warn'); }
          else if (it.kind === 'retirement') { DCM.act.reviewRetirement(it.cp.id, it.approval.id, false, comment); ui.toast('Rejected', 'warn'); }
          else if (it.kind === 'reassign') { DCM.act.rejectReassign(it.c.id, comment); ui.toast('Request rejected — requester notified', 'warn'); }
          else if (it.kind === 'extension') { DCM.act.reviewExtension(it.c.id, false, comment); ui.toast('Extension rejected', 'warn'); }
          else { DCM.act.resolveDispute(it.c.id, false, comment); ui.toast('Dispute rejected', 'warn'); }
        } catch (e) { ui.toast(e.message, 'err'); }
      };
    });
  };
})();
