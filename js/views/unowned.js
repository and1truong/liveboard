/* Unowned queue — callers the catalog can't map. Keeps the gate closed. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  DCM.views.unowned = function (el) {
    const ui = DCM.ui, sel = DCM.sel;
    const rows = sel.unowned();

    el.innerHTML =
      '<div class="pagehead"><div><h1>Unowned queue</h1>' +
      '<p class="muted">Callers the service catalog can\'t map to a team. Each one keeps its campaign\'s retire gate closed.</p></div></div>' +
      (rows.length ? '<div class="banner banner--amber"><b>' + rows.length + ' unowned caller(s).</b> Assign a team (they get notified) or mark the caller Not applicable with a reason.</div>' : '') +
      (rows.length ? '<div class="tablewrap"><table class="table"><thead><tr>' +
        '<th>Caller</th><th>Campaign</th><th class="num">req/day</th><th>Suggestion</th><th></th></tr></thead><tbody>' +
        rows.map(({ c, cp }) => '<tr>' +
          '<td class="mono"><a href="#/consumers/' + c.id + '">' + ui.esc(c.caller) + '</a>' + (c.env !== 'production' ? ' <span class="pill">staging</span>' : '') + '</td>' +
          '<td><a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a> ' + ui.pill(cp.status) + '</td>' +
          '<td class="num mono">' + sel.lastUsage(c) + '</td>' +
          '<td>' + (c.suggestedTeamId ? '<span class="chip chip--link" data-sug="' + c.id + '">' + ui.esc(sel.team(c.suggestedTeamId).name) + '</span> <span class="muted">' + ui.esc(c.suggestReason || '') + '</span>' : '<span class="muted">no suggestion</span>') + '</td>' +
          '<td class="rowact"><button class="btn btn--sm btn--primary" data-assign="' + c.id + '">Assign team</button> ' +
          '<button class="btn btn--sm" data-na="' + c.id + '">Not applicable</button></td></tr>').join('') +
        '</tbody></table></div>'
        : ui.empty('Queue is empty', 'Every caller is mapped to an owning team.')) +

      '<div class="card"><h4>How callers get here</h4><p class="muted">Signals return raw caller names (service names, IPs, cron jobs). The service catalog maps them to teams and managers. IPs, shared cron boxes and unlabeled jobs land here until someone claims or clears them.</p></div>';

    // "Assign team" uses the same reassign flow/component as everywhere else
    el.querySelectorAll('[data-assign]').forEach(b => b.onclick = () => {
      const c = sel.cons(b.dataset.assign);
      DCM.reassign.open(c.campaignId, [c.id]);
    });
    el.querySelectorAll('[data-na]').forEach(b => b.onclick = () => {
      const c = sel.cons(b.dataset.na);
      const m = ui.modal({
        title: 'Mark ' + c.caller + ' Not applicable',
        body: ui.field('Reason <i>*</i>', '<textarea id="na-r" class="input" rows="2" placeholder="e.g. decommissioned host, test traffic, shared LB probes"></textarea>'),
        footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Mark N/A</button>',
      });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('[data-ok]').onclick = () => {
        const r = m.el.querySelector('#na-r').value.trim();
        if (!r) { ui.toast('A reason is required', 'err'); return; }
        DCM.act.markNA(c.id, r); m.close(); ui.toast('Marked N/A — no longer blocks the gate');
      };
    });
    el.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => {
      const c = sel.cons(b.dataset.sug);
      el.querySelector('[data-assign="' + c.id + '"]').click();
    });
  };
})();
