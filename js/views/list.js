/* Campaign list — tabs, KPI tiles, sortable table. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};
  let sort = { key: 'retire', dir: 1 };

  function rows(tab) {
    const u = DCM.sel.user();
    const S = DCM.store.state;
    const ACTIVE = ['Announced', 'Migrating', 'Ready to retire', 'Retiring', 'Paused'];
    let list = S.campaigns.slice();
    if (tab === 'active') list = list.filter(c => ACTIVE.indexOf(c.status) >= 0 && c.status !== 'Paused');
    else if (tab === 'soon') list = list.filter(c => ['Ready to retire', 'Retiring'].indexOf(c.status) >= 0 || (ACTIVE.indexOf(c.status) >= 0 && DCM.store.daysUntil(c.retireDate) <= 30));
    else if (tab === 'mine') list = list.filter(c => (u.teamId && S.consumers.some(x => x.campaignId === c.id && x.teamId === u.teamId)) || DCM.sel.isOwner(c, u));
    else if (tab === 'retired') list = list.filter(c => c.status === 'Retired' || c.status === 'Cancelled');
    else if (tab === 'drafts') list = list.filter(c => c.status === 'Draft' || c.status === 'In review');
    else list = list.filter(c => c.status !== 'Retired' && c.status !== 'Cancelled');
    return list;
  }

  DCM.views.campaigns = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel, S = DCM.store.state;
    const tab = p.query.tab || 'all';
    const q = (p.query.q || '').toLowerCase();
    const g = sel.globalKpis();
    let list = rows(tab).filter(c => !q || (c.name + ' ' + c.target).toLowerCase().indexOf(q) >= 0);

    const key = sort.key, dir = sort.dir;
    list.sort((a, b) => {
      const k = sel.kpis(a), k2 = sel.kpis(b);
      let va = key === 'name' ? a.name : key === 'retire' ? a.retireDate : key === 'progress' ? k.pct : key === 'status' ? a.status : a.name;
      let vb = key === 'name' ? b.name : key === 'retire' ? b.retireDate : key === 'progress' ? k2.pct : key === 'status' ? b.status : b.name;
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
    });

    const tabs = [
      { id: 'all', label: 'All', count: rows('all').length },
      { id: 'active', label: 'Active', count: rows('active').length },
      { id: 'soon', label: 'Retiring soon', count: rows('soon').length },
      { id: 'mine', label: "My team's", count: rows('mine').length },
      { id: 'retired', label: 'Retired', count: rows('retired').length },
      { id: 'drafts', label: 'Drafts', count: rows('drafts').length },
    ];
    const th = (label, k) =>
      '<th data-sort="' + k + '" class="' + (key === k ? 'th--on' : '') + '">' + label +
      (key === k ? (dir === 1 ? ' ↑' : ' ↓') : '') + '</th>';

    el.innerHTML =
      '<div class="pagehead"><div><h1>Campaigns</h1><p class="muted">Deprecate services, APIs and libraries — with evidence, deadlines and a fail-closed retire gate.</p></div>' +
      '<a class="btn btn--primary" href="#/campaigns/new">+ New campaign</a></div>' +
      '<div class="kpis">' +
      ui.kpi('Active campaigns', g.active, '', 'blue') +
      ui.kpi('Overdue consumers', g.overdue, g.overdue ? 'need attention' : '', g.overdue ? 'red' : 'grey') +
      ui.kpi('Ready to retire', g.ready, 'gate open', g.ready ? 'green' : 'grey') +
      ui.kpi('Unowned callers', g.unowned, g.unowned ? 'gate stays closed' : '', g.unowned ? 'amber' : 'grey') +
      '</div>' +
      ui.tabs(tabs, tab, id => '#/campaigns?tab=' + id + (q ? '&q=' + encodeURIComponent(q) : '')) +
      '<div class="bar"><input id="cq" class="input input--search" type="search" placeholder="Search campaigns or targets…" value="' + ui.esc(p.query.q || '') + '" aria-label="Search campaigns"></div>' +
      (list.length ?
        '<div class="tablewrap"><table class="table"><thead><tr>' +
        th('Campaign', 'name') + th('Status', 'status') + '<th>Target</th><th>Risk</th>' + th('Progress', 'progress') + th('Retire date', 'retire') + '<th>Owner team</th>' +
        '</tr></thead><tbody>' +
        list.map(c => {
          const k = sel.kpis(c), owners = sel.ownersOf(c), ot = owners.length && owners[0].user.teamId ? sel.team(owners[0].user.teamId) : null;
          return '<tr class="rowlink" data-href="#/campaigns/' + c.id + '" tabindex="0">' +
            '<td><div class="cname">' + ui.esc(c.name) + '</div><div class="csub muted">' + (c.announcedAt ? 'announced ' + ui.fmtDate(c.announcedAt) : 'created ' + ui.fmtDate(c.createdAt)) + '</div></td>' +
            '<td>' + ui.pill(c.status) + (k.overdue ? ' <span class="pill pill--red">' + k.overdue + ' overdue</span>' : '') + '</td>' +
            '<td>' + ui.targetChip(c.targetType, c.target) + '</td>' +
            '<td>' + ui.pill(c.risk) + '</td>' +
            '<td class="tdprog">' + ui.progress(k.closed, k.total) + '</td>' +
            '<td>' + ui.fmtDate(c.retireDate) + ' ' + (['Retired', 'Cancelled'].indexOf(c.status) >= 0 ? '' : ui.daysChip(c.retireDate)) + '</td>' +
            '<td class="muted">' + (ot ? ui.esc(ot.name) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
        : ui.empty('No campaigns here', 'Try a different tab, or start a new deprecation campaign.', '<a class="btn btn--primary" href="#/campaigns/new">+ New campaign</a>'));

    el.querySelectorAll('[data-sort]').forEach(thEl => thEl.onclick = () => {
      const k = thEl.dataset.sort;
      if (sort.key === k) sort.dir *= -1; else sort = { key: k, dir: 1 };
      DCM.app.renderView();
    });
    el.querySelectorAll('.rowlink').forEach(r => {
      r.onclick = () => location.hash = r.dataset.href.slice(1);
      r.onkeydown = e => { if (e.key === 'Enter') location.hash = r.dataset.href.slice(1); };
    });
    const cq = el.querySelector('#cq');
    cq.oninput = () => {
      const url = '#/campaigns?tab=' + tab + (cq.value ? '&q=' + encodeURIComponent(cq.value) : '');
      history.replaceState(null, '', url);
      // lightweight re-filter without losing focus
      const v = cq.value.toLowerCase();
      el.querySelectorAll('tbody .rowlink').forEach(r => {
        const name = r.querySelector('.cname').textContent + ' ' + (r.querySelector('.tgtchip') || {}).textContent;
        r.style.display = name.toLowerCase().indexOf(v) >= 0 ? '' : 'none';
      });
    };
  };
})();
