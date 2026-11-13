/* Audit log — immutable, filterable, read-only. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};
  let f = { camp: '', act: '', q: '' };

  DCM.views.audit = function (el) {
    const ui = DCM.ui, sel = DCM.sel, S = DCM.store.state;
    const acts = Array.from(new Set(S.audit.map(a => a.action.split('.')[0]))).sort();
    let rows = S.audit.slice().reverse();
    if (f.camp) rows = rows.filter(a => a.campaignId === f.camp);
    if (f.act) rows = rows.filter(a => a.action.indexOf(f.act) === 0);
    if (f.q) { const q = f.q.toLowerCase(); rows = rows.filter(a => (a.actor + a.action + (a.note || '')).toLowerCase().indexOf(q) >= 0); }

    el.innerHTML =
      '<div class="pagehead"><div><h1>Audit log</h1><p class="muted">Immutable record of every state change — actor, before → after, and context.</p></div></div>' +
      '<div class="bar">' +
      '<select id="f-camp" class="input"><option value="">All campaigns</option>' +
      S.campaigns.map(c => '<option value="' + c.id + '" ' + (f.camp === c.id ? 'selected' : '') + '>' + ui.esc(c.name) + '</option>').join('') + '</select>' +
      '<select id="f-act" class="input"><option value="">All actions</option>' +
      acts.map(a => '<option value="' + a + '" ' + (f.act === a ? 'selected' : '') + '>' + a + '.*</option>').join('') + '</select>' +
      '<input id="f-q" class="input" placeholder="Search actor / action / note…" value="' + ui.esc(f.q) + '">' +
      '<span class="muted">' + rows.length + ' entries</span></div>' +
      (rows.length ? '<div class="tablewrap"><table class="table"><thead><tr>' +
        '<th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Before → After</th><th>Note</th></tr></thead><tbody>' +
        rows.slice(0, 200).map(a => {
          const cp = a.campaignId ? sel.camp(a.campaignId) : null;
          const c = a.consumerId ? sel.cons(a.consumerId) : null;
          return '<tr>' +
            '<td class="muted mono nowrap" title="' + ui.esc(a.at) + '">' + ui.fmtDT(a.at) + '</td>' +
            '<td>' + (a.actor === 'system' ? '<span class="chip">system</span>' : ui.esc(a.actor) + ' <span class="muted">' + ui.esc(a.role || '') + '</span>') + '</td>' +
            '<td><code class="actcode">' + ui.esc(a.action) + '</code></td>' +
            '<td>' + (cp ? '<a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a>' : '') +
              (c ? ' <a href="#/consumers/' + c.id + '" class="mono">' + ui.esc(c.caller) + '</a>' : '') + '</td>' +
            '<td class="mono">' + (a.before || a.after ? ui.esc(a.before) + ' → <b>' + ui.esc(a.after) + '</b>' : '—') + '</td>' +
            '<td class="muted">' + ui.esc(a.note || '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (rows.length > 200 ? '<p class="muted">Showing latest 200 of ' + rows.length + ' — narrow the filters.</p>' : '')
        : ui.empty('Nothing matches', 'Actions like announcements, acknowledgements and gate transitions are recorded here.'));

    el.querySelector('#f-camp').onchange = e => { f.camp = e.target.value; DCM.app.renderView(); };
    el.querySelector('#f-act').onchange = e => { f.act = e.target.value; DCM.app.renderView(); };
    // filter rows in place — re-rendering here would drop input focus
    el.querySelector('#f-q').oninput = e => {
      f.q = e.target.value;
      const q = f.q.toLowerCase();
      el.querySelectorAll('tbody tr').forEach(r => {
        r.style.display = !q || r.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
      });
    };
  };
})();
