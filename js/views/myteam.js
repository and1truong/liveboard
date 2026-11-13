/* My team's work — every consumer owned by the current user's team. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  DCM.views.myteam = function (el) {
    const ui = DCM.ui, sel = DCM.sel, u = sel.user();
    if (!u.teamId) {
      el.innerHTML = '<div class="pagehead"><h1>My team\'s work</h1></div>' +
        ui.empty('No team', 'This role is not attached to a consumer team. Switch to <b>Priya Nair</b> or <b>Marcus Lee</b> (Checkout) in the role switcher.');
      return;
    }
    const t = sel.team(u.teamId);
    const rows = sel.myTeamConsumers(u.teamId);
    const moved = sel.movedAway(u.teamId);
    const ackable = rows.filter(x => ['Notified', 'Detected'].indexOf(x.c.status) >= 0);
    const earliest = rows.length ? sel.effDeadline(rows[0].c, rows[0].cp) : null;
    const dueOf = (c, cp) => ['Notified', 'Detected'].indexOf(c.status) >= 0 ? sel.ackDeadline(c, cp) : sel.effDeadline(c, cp);

    el.innerHTML =
      '<div class="pagehead"><div><h1>' + ui.esc(t.name) + ' — team work</h1>' +
      '<p class="muted">' + ui.esc(t.manager) + ' (manager) · ' + rows.length + ' open consumer(s) across ' + new Set(rows.map(r => r.cp.id)).size + ' campaign(s)' +
      (earliest ? ' · earliest due ' + ui.fmtDate(earliest) + ' ' + ui.daysChip(earliest) : '') + '</p></div>' +
      '<button class="btn btn--primary" id="bulk" ' + (ackable.length ? '' : 'disabled') + '>Bulk acknowledge</button></div>' +
      (rows.length ? '<div class="tablewrap"><table class="table"><thead><tr>' +
        '<th><input type="checkbox" id="all" aria-label="select all"></th><th>Caller</th><th>Campaign</th><th>Status</th><th>Due</th><th class="num">req/day</th></tr></thead><tbody>' +
        rows.map(({ c, cp }) => {
          const od = sel.overdue(c, cp);
          const can = ['Notified', 'Detected'].indexOf(c.status) >= 0;
          const pend = c.reassignmentRequest && c.reassignmentRequest.status === 'pending';
          const due = dueOf(c, cp);
          return '<tr class="rowlink" data-href="#/consumers/' + c.id + '">' +
            '<td><input type="checkbox" class="pick" data-id="' + c.id + '" ' + (can ? '' : 'disabled') + ' aria-label="select ' + ui.esc(c.caller) + '"></td>' +
            '<td class="mono">' + ui.esc(c.caller) + (pend ? ' <span class="pill pill--amber" title="' + ui.esc(c.reassignmentRequest.reason) + '">move requested</span>' : '') + '</td>' +
            '<td><a href="#/campaigns/' + cp.id + '" onclick="event.stopPropagation()">' + ui.esc(cp.name) + '</a></td>' +
            '<td>' + ui.pill(od ? 'Overdue' : c.status) + '</td>' +
            '<td>' + ui.fmtDate(due) + ' ' + ui.daysChip(due) + (c.ackDeadline && c.ackDeadline !== cp.ackDeadline ? ' <span class="pill" title="per-caller deadline set by reassignment">grace</span>' : '') + '</td>' +
            '<td class="num mono">' + sel.lastUsage(c) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : ui.empty('All clear', 'Your team has no open consumers. Nice.')) +

      (moved.length ? '<details class="card" id="moved"><summary><b>Moved to another team</b> <span class="pill">' + moved.length + '</span> <span class="muted">— kept here read-only</span></summary>' +
        '<div class="tablewrap"><table class="table"><thead><tr><th>Caller</th><th>Campaign</th><th>Moved to</th><th>By</th><th>When</th></tr></thead><tbody>' +
        moved.map(({ c, cp, entry }) =>
          '<tr class="rowlink" data-href="#/consumers/' + c.id + '">' +
          '<td class="mono">' + ui.esc(c.caller) + '</td>' +
          '<td><a href="#/campaigns/' + cp.id + '" onclick="event.stopPropagation()">' + ui.esc(cp.name) + '</a></td>' +
          '<td><b>' + ui.esc(sel.team(entry.toTeam).name) + '</b></td>' +
          '<td class="muted">' + ui.esc(entry.by) + '</td>' +
          '<td class="muted">' + ui.fmtDT(entry.at) + '</td></tr>').join('') +
        '</tbody></table></div></details>' : '') +

      '<div class="card"><h4>Weekly digest preview <span class="muted">(what ' + ui.esc(t.slack) + ' gets every Monday)</span></h4>' +
      '<div class="slack"><div class="slack__ch"><b># ' + t.slack.slice(1) + '</b><span class="muted">Mon 9:00 AM</span></div>' +
      '<div class="slack__msg"><div class="slack__av">D</div><div class="slack__body">' +
      '<div class="slack__who"><b>deprecation-bot</b><span class="slack__app">APP</span><span class="muted">9:00 AM</span></div>' +
      '<div class="slack__text">:spiral_calendar_pad: <b>Weekly deprecation digest — ' + ui.esc(t.name) + '</b><br>' +
      (rows.length ? rows.slice(0, 4).map(({ c, cp }) => '• <b>' + ui.esc(c.caller) + '</b> — ' + ui.esc(cp.name) + ' — ' + c.status + ', due ' + ui.fmtDate(sel.effDeadline(c, cp))).join('<br>')
                  : 'No open items — nothing to migrate.') +
      (rows.length > 4 ? '<br>…and ' + (rows.length - 4) + ' more.' : '') +
      '</div><div class="slack__actions"><a class="sbtn" href="#/my-team">Open my team\'s work</a></div></div></div></div></div>';

    el.querySelectorAll('.rowlink').forEach(r => r.onclick = e => {
      if (e.target.closest('a,input')) return;
      location.hash = r.dataset.href.slice(1);
    });
    const all = el.querySelector('#all');
    if (all) all.onchange = () => el.querySelectorAll('.pick:not(:disabled)').forEach(x => x.checked = all.checked);
    const bulk = el.querySelector('#bulk');
    if (bulk) bulk.onclick = () => {
      const ids = Array.from(el.querySelectorAll('.pick:checked')).map(x => x.dataset.id);
      if (!ids.length) { ui.toast('Select at least one caller that has not acknowledged yet', 'err'); return; }
      const m = ui.modal({
        title: 'Bulk acknowledge ' + ids.length + ' caller(s)', size: 'lg',
        body:
          '<div class="grid2">' +
          ui.field('Migration owner', '<input id="b-owner" class="input" value="' + ui.esc(u.name) + '">') +
          ui.field('Expected done by', '<input id="b-date" type="date" class="input">') + '</div>' +
          ui.field('Plan (applied to all)', '<textarea id="b-plan" class="input" rows="3" placeholder="e.g. bump client lib, canary, cut over"></textarea>'),
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Acknowledge all</button>',
      });
      // default each expected date to its own campaign deadline
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        const owner = m.el.querySelector('#b-owner').value.trim();
        const date = m.el.querySelector('#b-date').value;
        const plan = m.el.querySelector('#b-plan').value.trim();
        let ok = 0, fail = [];
        ids.forEach(id => {
          const c = DCM.sel.cons(id), cp2 = DCM.sel.camp(c.campaignId);
          try { DCM.act.acknowledge(id, { owner, expectedDate: date || DCM.sel.effDeadline(c, cp2), plan }); ok++; }
          catch (e) { fail.push(DCM.sel.cons(id).caller + ': ' + e.message); }
        });
        m.close();
        if (ok) ui.toast(ok + ' caller(s) acknowledged');
        if (fail.length) ui.toast(fail.join(' · '), 'err');
      };
    };
  };
})();
