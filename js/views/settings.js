// Campaign settings — owners (swap / hand over / history) + supporting contacts.
// Route: #/campaigns/:id/settings
(function () {
  const DCM = window.DCM;

  function handoverModal(cp, role) {
    const ui = DCM.ui, sel = DCM.sel;
    const otherId = role === 'primary' ? cp.owners.secondary : cp.owners.primary;
    const m = ui.modal({
      title: 'Hand over ' + role + ' seat',
      body:
        '<p class="muted">The <b>' + role + '</b> seat currently held by <b>' + ui.esc(sel.uname(cp.owners[role])) + '</b> goes to someone else. ' +
        'The campaign always keeps two different owners — there is no “remove”.</p>' +
        ui.field('New ' + role + ' owner <i>*</i>', ui.personSearch('ho-pick', [otherId], {}),
          { hint: 'Cannot be the other current owner (' + ui.esc(sel.uname(otherId)) + ').' }) +
        ui.field('Reason <i>*</i>', '<textarea id="ho-why" class="input" rows="2" placeholder="e.g. going on leave; team reorg"></textarea>'),
      footer: '<button class="btn" data-x>Cancel</button><button class="btn btn--primary" data-ok>Hand over</button>',
    });
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('[data-ok]').onclick = () => {
      const u = ui.findPerson(m.el.querySelector('#ho-pick').value);
      const why = m.el.querySelector('#ho-why').value.trim();
      try { DCM.act.handoverOwner(cp.id, { role, newId: u && u.id, reason: why }); }
      catch (e) { ui.toast(e.message, 'err'); return; }
      m.close(); ui.toast('Handed over — both owners notified');
    };
  }

  DCM.views.settings = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const cp = sel.camp(p.id);
    if (!cp) { el.innerHTML = ui.empty('Campaign not found', '', '<a class="btn" href="#/campaigns">Back</a>'); return; }
    const u = sel.user();
    const canEdit = sel.isOwner(cp, u) || u.role === 'admin';
    const cov = sel.coverage(cp);
    const ct = JSON.parse(JSON.stringify(cp.contacts || { slackChannels: [], emails: [] }));
    const hist = (cp.ownerHistory || []).slice().reverse();

    el.innerHTML =
      '<div class="crumbs"><a href="#/campaigns">Campaigns</a> / <a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a> / Settings</div>' +
      '<div class="pagehead"><div><h1>Campaign settings</h1>' +
      '<p class="muted">A campaign always needs <b>two different owners</b>. Both have equal rights and get every owner notification.</p></div></div>' +
      '<div class="detailgrid"><div>' +

      // owners table
      '<div class="card"><h3>Owners</h3>' +
      '<div class="tablewrap"><table class="table"><thead><tr><th>Seat</th><th>Person</th><th>Location / local time</th><th>Since</th>' + (canEdit ? '<th></th>' : '') + '</tr></thead><tbody>' +
      sel.ownersOf(cp).map(o => {
        const since = (cp.ownerHistory || []).filter(h => !h.to && h.role === o.role).pop();
        return '<tr><td><span class="pill pill--blue">' + o.role + '</span></td>' +
          '<td>' + ui.avatar(o.user.name, true) + ' <b>' + ui.esc(o.user.name) + '</b> <span class="muted">' + ui.esc(o.user.title) + '</span></td>' +
          '<td>' + ui.esc(o.user.location || '—') + ' · <b>' + sel.localTime(o.user) + '</b></td>' +
          '<td class="muted">' + (since ? ui.fmtDate(since.from) : '—') + '</td>' +
          (canEdit ? '<td class="rowact"><button class="btn btn--sm" data-ho="' + o.role + '">Hand over…</button></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="card__foot">' + ui.coverageLine(cp) +
      (canEdit ? ' <button class="btn btn--sm" id="swap">Swap primary ↔ secondary</button>' : '') + '</div>' +
      '<div class="note">A campaign always needs two different owners — clearing a seat is blocked; hand it over instead.</div></div>' +

      // owner history
      '<div class="card"><h3>Owner history</h3>' +
      (hist.length
        ? '<ul class="feed">' + hist.map(h =>
            '<li><span class="feed__t">' + ui.fmtDate(h.from) + ' → ' + (h.to ? ui.fmtDate(h.to) : 'now') + '</span>' +
            '<span class="feed__act">' + ui.esc(h.role) + '</span>' +
            '<span><b>' + ui.esc(sel.uname(h.who)) + '</b> <span class="muted">by ' + ui.esc(h.changedBy || '—') +
            (h.reason ? ' — ' + ui.esc(h.reason) : '') + '</span></span></li>').join('') + '</ul>'
        : ui.empty('No changes yet', 'Owner handovers and swaps are recorded here.')) + '</div></div>' +

      // contacts editor
      '<div><div class="card"><h3>Supporting contacts</h3>' +
      '<p class="muted">Where campaign updates go. Exactly one Slack channel is the <b>main</b> one — key events post there and on the Channel feed tab.</p>' +
      '<div id="ce-root">' + ui.contactsEditor.html(ct) + '</div>' +
      (canEdit ? '<div class="card__foot"><button class="btn btn--primary" id="ct-save">Save contacts</button><span id="ct-err" class="field__e" style="margin-left:8px"></span></div>' :
                 '<div class="note">Only campaign owners or admins can change contacts.</div>') + '</div>' +
      '<div class="card"><h3>Notification behaviour</h3>' +
      '<p class="muted">Owner-facing notifications and escalations go to <b>both</b> owners. When one acts, the other\'s copy is marked “Handled by &lt;name&gt;” automatically.</p></div></div></div>';

    const on = (s, fn) => { const b = el.querySelector(s); if (b) b.onclick = fn; };
    on('#swap', () => {
      try { DCM.act.swapOwners(cp.id); ui.toast('Seats swapped — both owners notified'); }
      catch (e) { ui.toast(e.message, 'err'); }
    });
    el.querySelectorAll('[data-ho]').forEach(b => b.onclick = () => handoverModal(cp, b.dataset.ho));
    if (canEdit) {
      const rerender = () => { el.querySelector('#ce-root').innerHTML = ui.contactsEditor.html(ct); ui.contactsEditor.wire(el.querySelector('#ce-root'), ct, rerender); };
      ui.contactsEditor.wire(el.querySelector('#ce-root'), ct, rerender);
      on('#ct-save', () => {
        try { DCM.act.updateContacts(cp.id, ct); ui.toast('Contacts saved'); }
        catch (e) { el.querySelector('#ct-err').textContent = e.message; }
      });
    }
  };
})();
