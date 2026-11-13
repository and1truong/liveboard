// Shared reassign modal — used by campaign detail, unowned queue, approvals and
// consumer detail. Handles single + bulk reassign and pending-request review.
(function () {
  const DCM = window.DCM;

  // suggestion from the mock CODEOWNERS catalog: seeded `suggestedTeamId` first,
  // else the most common owning team among the caller's siblings.
  function suggest(c) {
    const st = DCM.store.state;
    if (c.suggestedTeamId && c.suggestedTeamId !== c.teamId) return c.suggestedTeamId;
    const others = st.consumers.filter(x => x.campaignId === c.campaignId && x.teamId && x.teamId !== c.teamId);
    if (others.length) {
      const freq = {};
      others.forEach(x => freq[x.teamId] = (freq[x.teamId] || 0) + 1);
      return Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0];
    }
    return null;
  }

  function rowHtml(c) {
    const ui = DCM.ui, sel = DCM.sel;
    const t = c.teamId ? sel.team(c.teamId) : null;
    const req = c.reassignmentRequest && c.reassignmentRequest.status === 'pending' ? c.reassignmentRequest : null;
    return '<div class="ra-row">' +
      '<div class="ra-row__h"><span class="mono">' + ui.esc(c.caller) + '</span> ' + ui.pill(c.status) + '</div>' +
      '<div class="ra-row__m muted">' +
      (t ? 'current: <b>' + ui.esc(t.name) + '</b> (mgr ' + ui.esc(t.manager) + ')' +
           (c.ackOwner ? ' · committed ' + ui.fmtDate(c.ackDate) + ' by ' + ui.esc(c.ackOwner) : '') +
           (c.tickets.length ? ' · ' + c.tickets.map(tk => ui.esc(tk.key)).join(', ') : '')
        : '<b>unowned</b> — goes to a team or stays in the queue') +
      '</div>' +
      (req ? '<div class="ra-row__req"><b>Pending request</b> by ' + ui.esc(req.requestedBy) + (req.suggestedTeam ? ' → suggested <b>' + ui.esc(sel.team(req.suggestedTeam).name) + '</b>' : '') +
        '<div class="quote">“' + ui.esc(req.reason) + '”</div></div>' : '') +
      '</div>';
  }

  DCM.reassign = {
    // mode: 'single' | 'bulk' derived from ids length; caller must ensure rights
    open(campaignId, consumerIds) {
      const ui = DCM.ui, sel = DCM.sel, st = DCM.store.state;
      const cp = sel.camp(campaignId);
      const me = sel.user();
      const canAct = sel.isOwner(cp, me) || me.role === 'admin';
      const list = st.consumers.filter(c => consumerIds.indexOf(c.id) >= 0);
      if (!list.length) return;
      const teams = st.teams;
      const grace = st.policies.reassignmentGraceDays || 7;
      const newDl = c => {
        const orig = sel.ackDeadline(c, cp);
        const g = DCM.store.addDays(DCM.store.today(), grace);
        return orig > g ? orig : g;
      };
      const pending = list.map(c => c.reassignmentRequest).filter(r => r && r.status === 'pending');
      const sugId = list.length === 1 ? suggest(list[0]) : null;

      const teamOpts = sel => teams.map(t =>
        '<option value="' + t.id + '"' + (sel === t.id ? ' selected' : '') + '>' + ui.esc(t.name) + ' — ' + ui.esc(t.manager) + '</option>').join('');

      const body =
        '<p class="muted">' + (list.length > 1 ? '<b>' + list.length + ' consumers</b>' : 'Consumer <b class="mono">' + ui.esc(list[0].caller) + '</b>') +
        ' in <a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a>' +
        (canAct ? '' : ' — <span class="pill pill--amber">you can only request reassignment</span>') + '</p>' +
        list.map(rowHtml).join('') +
        (canAct
          ? ui.field('New team', '<select id="ra-team" class="input"><option value="">— pick team —</option>' + teamOpts(sugId) + '</select>',
              { hint: sugId ? 'Suggested from CODEOWNERS: ' + ui.esc(sel.team(sugId).name) : 'Required for a direct reassignment.' }) +
            ui.field('Reason <i>*</i>', '<textarea id="ra-why" class="input" rows="2" placeholder="why does this caller move?"></textarea>') +
            '<div class="banner banner--grey"><b>What happens</b>: consumer resets to <b>Notified</b>; new ack deadline = <b>max(original, today + ' + grace + 'd)' +
              (list.length === 1 ? ' → ' + ui.fmtDate(newDl(list[0])) : '') + '</b>; old commitment, plan &amp; tickets stay in history; ' +
              'new team + manager are notified, old team is told; change posts to ' + ui.esc(sel.mainChannel(cp) || 'the main channel') + ' and the audit log.</div>'
          : list[0].teamId
            ? ui.field('Reason <i>*</i>', '<textarea id="ra-why" class="input" rows="2" placeholder="why is this not your team\'s caller?"></textarea>') +
              ui.field('Suggest a team (optional)', '<select id="ra-team" class="input"><option value="">— not sure —</option>' + teamOpts() + '</select>') +
              '<div class="banner banner--grey">An owner reviews the request — your team keeps the consumer until it\'s approved.</div>'
            : '<div class="banner banner--grey">Unowned caller — a campaign owner or admin assigns the team from here.</div>');

      let footer = '';
      if (canAct) {
        footer += '<button class="btn btn--primary" data-ra="go">' +
          (list.length > 1 ? 'Reassign ' + list.length + ' & notify' : (pending.length ? 'Approve / Reassign & notify' : 'Reassign & notify')) + '</button>' +
          (pending.length ? '<button class="btn btn--danger" data-ra="reject">Reject request</button>' : '');
      } else if (!list[0].teamId) {
        footer += '<span class="muted">Only campaign owners or admins can assign a team — switch role to act.</span>';
      } else {
        footer += '<button class="btn btn--primary" data-ra="request">Request reassignment</button>';
      }
      footer += '<button class="btn" data-ra="x">Cancel</button>';

      const m = ui.modal({
        title: list.length > 1 ? 'Reassign consumers' : (canAct ? 'Reassign consumer team' : 'Not our team?'),
        size: 'lg', body, footer,
      });
      const q = s => m.el.querySelector(s);
      m.el.querySelector('[data-ra=x]').onclick = m.close;
      const go = m.el.querySelector('[data-ra=go]');
      if (go) go.onclick = () => {
        const to = q('#ra-team').value;
        const why = q('#ra-why').value.trim();
        try {
          if (list.length === 1) {
            if (list[0].teamId) DCM.act.reassignConsumer(list[0].id, { toTeamId: to, reason: why });
            else DCM.act.assignTeam(list[0].id, to, why);
          } else DCM.act.bulkReassign(list.map(c => c.id), { toTeamId: to, reason: why });
        } catch (e) { ui.toast(e.message, 'err'); return; }
        ui.toast('Reassigned — teams notified');
        if (to) list.forEach(c => ui.suggestCatalog(c.caller, sel.team(to).name));
        m.close();
      };
      const rej = m.el.querySelector('[data-ra=reject]');
      if (rej) rej.onclick = () => {
        const why = q('#ra-why').value.trim();
        if (!why) { ui.toast('Reject needs a reason — it goes back to the requester.', 'err'); return; }
        try { list.forEach(c => { if (c.reassignmentRequest && c.reassignmentRequest.status === 'pending') DCM.act.rejectReassign(c.id, why); }); }
        catch (e) { ui.toast(e.message, 'err'); return; }
        ui.toast('Request rejected — requester notified'); m.close();
      };
      const rq = m.el.querySelector('[data-ra=request]');
      if (rq) rq.onclick = () => {
        const sug = q('#ra-team').value || null;
        const why = q('#ra-why').value.trim();
        try { DCM.act.requestReassign(list[0].id, { suggestedTeam: sug, reason: why }); }
        catch (e) { ui.toast(e.message, 'err'); return; }
        ui.toast('Request sent to the campaign owners'); m.close();
      };
    },
  };
})();
