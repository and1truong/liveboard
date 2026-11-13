/* Propose retirement — gate checklist, approvers, cooldown, break-glass. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  function breakGlassModal(cp) {
    const ui = DCM.ui;
    const people = DCM.store.state.users.filter(u => ['approver', 'sre', 'admin'].indexOf(u.role) >= 0);
    const opts = sel => people.map(u => '<option value="' + u.id + '" ' + (sel === u.id ? 'selected' : '') + '>' + ui.esc(u.name) + ' (' + ui.esc(u.title) + ')</option>').join('');
    const m = ui.modal({
      title: 'Break-glass retirement', size: 'lg',
      body:
        '<div class="banner banner--red"><b>This is the discouraged path.</b> It skips the retire gate — usage is not re-verified, so a live caller can be taken down. It requires two named approvers, is logged prominently, and still goes through the ' + cp.cooldown + '-day cooldown.</div>' +
        '<div class="grid2">' +
        ui.field('Approver 1 <i>*</i>', '<select id="bg-a1" class="input">' + opts('david') + '</select>') +
        ui.field('Approver 2 <i>*</i>', '<select id="bg-a2" class="input">' + opts('jordan') + '</select>') +
        '</div>' +
        ui.field('Reason <i>*</i>', '<textarea id="bg-why" class="input" rows="3" placeholder="Why is the normal gate not usable? What is the risk of waiting?"></textarea>'),
      footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--danger" data-ok>Execute break-glass</button>',
    });
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('[data-ok]').onclick = () => {
      const a1 = m.el.querySelector('#bg-a1').value, a2 = m.el.querySelector('#bg-a2').value, why = m.el.querySelector('#bg-why').value.trim();
      if (!why) { ui.toast('A reason is required', 'err'); return; }
      if (a1 === a2) { ui.toast('Pick two distinct approvers', 'err'); return; }
      try {
        DCM.act.breakGlass(cp.id, { a1, a2, reason: why });
        m.close(); ui.toast('Break-glass executed — cooldown started', 'warn');
      } catch (e) { ui.toast(e.message, 'err'); }
    };
  }

  DCM.views.retire = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const cp = sel.camp(p.id);
    if (!cp) { el.innerHTML = ui.empty('Campaign not found'); return; }
    const g = sel.gate(cp);
    const u = sel.user();

    let body = '';
    if (cp.status === 'Retiring') {
      const elapsed = Math.min(cp.cooldown, Math.max(1, -DCM.store.daysUntil(cp.cooldownStartedAt)));
      const end = DCM.store.addDays(cp.cooldownStartedAt, cp.cooldown);
      body =
        '<div class="card card--center"><h2>Cooldown in progress — day ' + elapsed + ' of ' + cp.cooldown + '</h2>' +
        '<div class="coolring"><svg viewBox="0 0 80 80"><circle class="coolring__bg" cx="40" cy="40" r="34"/><circle class="coolring__fg" cx="40" cy="40" r="34" stroke-dasharray="' + (2 * Math.PI * 34 * (elapsed / cp.cooldown)).toFixed(1) + ' 999"/></svg><div class="coolring__n">' + Math.max(0, DCM.store.daysUntil(end)) + '</div></div>' +
        '<p class="muted">Retires ' + ui.fmtDate(end) + ' (' + ui.rel(end) + ') if production usage stays at 0.<br>Any new usage aborts the cooldown and returns the campaign to <b>Migrating</b>.</p>' +
        (cp.breakGlass ? '<div class="banner banner--red">Entered via <b>break-glass</b> — the gate was bypassed. See audit log.</div>' : '') +
        '<div class="btnrow"><button class="btn btn--danger-ghost" id="simuse">⚡ Simulate new usage (demo)</button>' +
        '<a class="btn" href="#/campaigns/' + cp.id + '">Back to campaign</a></div></div>';
    } else if (cp.status === 'Retired') {
      body = '<div class="card card--center"><div class="bigcheck">✓</div><h2>Retired ' + ui.fmtDate(cp.retiredAt) + '</h2><p class="muted">' + ui.esc(cp.target) + ' was shut down after a clean cooldown.</p><a class="btn" href="#/campaigns/' + cp.id + '">Back to campaign</a></div>';
    } else {
      const reqd = (cp.approvals || []).length > 0;
      body =
        '<div class="card"><h2>Retire ' + ui.esc(cp.target) + '</h2>' +
        '<p class="muted">The gate is open — every condition below is green. Retirement needs approval, then a ' + cp.cooldown + '-day cooldown before shutdown.</p>' +
        '<ul class="gate__list">' + g.conditions.map(c => '<li>' + ui.check(c.pass) + '<div><b>' + ui.esc(c.label) + '</b><span class="muted">' + ui.esc(c.detail) + '</span></div></li>').join('') + '</ul>' +
        '<h4>Approvers' + (cp.risk === 'high' ? ' <span class="muted">(high risk: owner approver + SRE)</span>' : ' <span class="muted">(owner approver)</span>') + '</h4>' +
        (reqd
          ? '<ul class="applist">' + cp.approvals.map(a => {
              const ap = DCM.store.state.users.find(x => x.id === a.approverId);
              return '<li>' + ui.avatar(ap ? ap.name : '?', true) + '<div><b>' + ui.esc(ap ? ap.name : a.approverId) + '</b> <span class="muted">' + ui.esc(a.role) + '</span>' +
                (a.comment ? '<div class="muted">' + ui.esc(a.comment) + '</div>' : '') + '</div>' + ui.pill(a.status) +
                (a.status === 'pending' && (
                  (a.role === 'Owner Approver' && ['approver', 'admin'].indexOf(u.role) >= 0) ||
                  (a.role === 'SRE reviewer' && ['sre', 'admin'].indexOf(u.role) >= 0))
                  ? '<span class="applist__act"><button class="btn btn--sm btn--primary" data-ap="' + a.id + '">Approve</button><button class="btn btn--sm" data-rj="' + a.id + '">Reject</button></span>' : '') + '</li>';
            }).join('') + '</ul>'
          : '<p class="muted">No request yet.</p>') +
        '<div class="banner banner--blue"><b>Cooldown:</b> after all approvals, a ' + cp.cooldown + '-day watch period runs. New production usage during cooldown returns the campaign to Migrating automatically.</div>' +
        '<div class="btnrow">' +
        (g.open && !reqd && sel.isOwner(cp, u)
          ? '<button class="btn btn--primary" id="reqret">Request retirement</button>'
          : g.open && reqd ? '<span class="pill pill--amber">waiting on approvals</span>'
          : g.open ? '<span class="muted">Only the campaign owner (or admin) can request retirement.</span>'
          : '') +
        '<a class="btn" href="#/campaigns/' + cp.id + '">Back to campaign</a></div>' +
        '<div class="breakglass"><span class="muted">Something on fire and the gate is wrong?</span> <a href="#" id="bglink">Break-glass retire (2 approvers)</a></div>' +
        '</div>';
    }

    el.innerHTML =
      '<div class="crumbs"><a href="#/campaigns">Campaigns</a> / <a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a> / retire</div>' +
      '<div class="pagehead"><div><h1>Retirement</h1><p class="muted">' + ui.targetChip(cp.targetType, cp.target) + ' ' + ui.pill(cp.status) + '</p></div></div>' +
      (!g.open && cp.status !== 'Retiring' && cp.status !== 'Retired'
        ? '<div class="banner banner--red"><b>The gate is closed.</b> Retirement is not possible — there is no force-retire. Fix the conditions below, or use the break-glass path.</div>' +
          '<div class="card"><ul class="gate__list">' + g.conditions.map(c => '<li>' + ui.check(c.pass) + '<div><b>' + ui.esc(c.label) + '</b><span class="muted">' + ui.esc(c.detail) + '</span></div></li>').join('') + '</ul>' +
          '<div class="breakglass"><a href="#" id="bglink">Break-glass retire (2 approvers)</a></div></div>'
        : body);

    const on = (s, fn) => { const b = el.querySelector(s); if (b) b.onclick = fn; };
    on('#reqret', () => { try { DCM.act.requestRetirement(cp.id); ui.toast('Retirement requested — approvers notified'); } catch (e) { ui.toast(e.message, 'err'); } });
    on('#simuse', () => {
      try { const caller = DCM.act.simulateUsage(cp.id); ui.toast('New usage from ' + caller + ' — cooldown aborted, back to Migrating', 'warn'); }
      catch (e) { ui.toast(e.message, 'err'); }
    });
    el.querySelectorAll('#bglink').forEach(b => b.onclick = e => { e.preventDefault(); breakGlassModal(cp); });
    el.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => reviewModal(cp, b.dataset.ap, true));
    el.querySelectorAll('[data-rj]').forEach(b => b.onclick = () => reviewModal(cp, b.dataset.rj, false));
  };

  function reviewModal(cp, apId, approve) {
    const ui = DCM.ui;
    const m = ui.modal({
      title: approve ? 'Approve retirement' : 'Reject retirement',
      body: ui.field('Comment', '<textarea id="rc" class="input" rows="2" placeholder="optional"></textarea>'),
      footer: '<button class="btn" data-x>Cancel</button><button class="btn ' + (approve ? 'btn--primary' : 'btn--danger') + '" data-ok>' + (approve ? 'Approve' : 'Reject') + '</button>',
    });
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('[data-ok]').onclick = () => {
      try { DCM.act.reviewRetirement(cp.id, apId, approve, m.el.querySelector('#rc').value); m.close(); ui.toast(approve ? 'Approved' : 'Rejected'); }
      catch (e) { m.close(); ui.toast(e.message, 'err'); }
    };
  }
})();
