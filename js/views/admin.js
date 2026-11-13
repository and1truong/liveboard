/* Admin — data sources, service catalog sync, default policies. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  DCM.views.admin = function (el) {
    const ui = DCM.ui, S = DCM.store.state, u = DCM.sel.user();
    const canEdit = ['admin', 'owner'].indexOf(u.role) >= 0;
    const p = S.policies;

    el.innerHTML =
      '<div class="pagehead"><div><h1>Admin</h1><p class="muted">Data sources, service catalog and the default policies campaigns are validated against.</p></div></div>' +
      (canEdit ? '' : '<div class="banner banner--blue">Read-only — switch to the <b>Admin</b> role to change settings.</div>') +

      '<h3 class="sechead">Data sources</h3><div class="dsgrid">' +
      S.dataSources.map(d =>
        '<div class="card ds"><div class="ds__h"><b>' + ui.esc(d.name) + '</b>' + ui.pill(d.status) + '</div>' +
        '<div class="muted">last sync ' + ui.fmtDT(d.lastSync) + '</div>' +
        (d.id === 'catalog'
          ? '<div class="btnrow"><button class="btn btn--sm" id="sync-cat">Sync now</button><button class="btn btn--sm" id="cat-out">' + (d.status === 'ok' ? 'Simulate outage' : 'Restore') + '</button></div>'
          : '<div class="btnrow"><button class="btn btn--sm" data-test="' + d.id + '">Test connection</button>' +
            (canEdit ? '<button class="btn btn--sm" data-tog="' + d.id + '">' + (d.status === 'ok' ? 'Degrade (demo)' : 'Restore') + '</button>' : '') + '</div>') +
        (d.status !== 'ok' && d.id !== 'catalog' ? '<div class="banner banner--amber">Signals on this source are failing — affected gates are closed.</div>' : '') +
        '</div>').join('') + '</div>' +

      '<h3 class="sechead">Service catalog</h3><div class="card">' +
      '<div class="ds__h"><b>' + S.catalog.length + ' entries</b>' + ui.pill((S.dataSources.find(d => d.id === 'catalog') || {}).status || 'ok') + '</div>' +
      '<p class="muted">Maps caller → team → manager. When the catalog is unreachable, new signal previews fail and unmapped callers go to the Unowned queue.</p>' +
      '<div class="catlist">' + S.catalog.slice(0, 12).map(c => '<span class="chip">' + ui.esc(c.name) + ' <span class="muted">' + ui.esc(c.type) + '</span></span>').join('') + '<span class="chip">+' + (S.catalog.length - 12) + ' more</span></div></div>' +

      '<h3 class="sechead">Default policies</h3><div class="card">' +
      '<div class="grid3">' +
      ui.field('Min notice — low/medium (days)', '<input id="p-low" type="number" class="input" value="' + p.minNoticeLow + '" ' + (canEdit ? '' : 'disabled') + '>') +
      ui.field('Min notice — high risk (days)', '<input id="p-high" type="number" class="input" value="' + p.minNoticeHigh + '" ' + (canEdit ? '' : 'disabled') + '>') +
      ui.field('Observation window (days)', '<input id="p-obs" type="number" class="input" value="' + p.obsWindow + '" ' + (canEdit ? '' : 'disabled') + '>') +
      '</div><div class="grid3">' +
      ui.field('Cooldown (days)', '<input id="p-cd" type="number" class="input" value="' + p.cooldown + '" ' + (canEdit ? '' : 'disabled') + '>') +
      ui.field('Grace period after reassignment (days)', '<input id="p-grace" type="number" class="input" value="' + p.reassignmentGraceDays + '" ' + (canEdit ? '' : 'disabled') + '>',
        { hint: 'New ack deadline = max(original, today + grace)' }) +
      ui.field('Reminder schedule', '<select id="p-rem" class="input" ' + (canEdit ? '' : 'disabled') + '><option ' + (p.reminders === 'weekly' ? 'selected' : '') + '>weekly</option><option ' + (p.reminders === 'twice-weekly' ? 'selected' : '') + '>twice-weekly</option></select>') +
      '</div><div class="grid3">' +
      ui.field('Escalation chain', '<input id="p-esc" class="input" value="' + ui.esc(p.escalation) + '" ' + (canEdit ? '' : 'disabled') + '>') +
      '<label class="check" style="align-self:end;padding-bottom:4px"><input type="checkbox" id="p-sametz" ' + (p.warnSameTZ ? 'checked' : '') + ' ' + (canEdit ? '' : 'disabled') + '> Warn when owners share a time zone</label>' +
      '<span></span>' +
      '</div>' +
      (canEdit ? '<button class="btn btn--primary" id="p-save">Save policies</button>' : '') +
      '<p class="muted">Campaigns may request overrides — recorded in the audit log.</p></div>';

    el.querySelectorAll('[data-test]').forEach(b => b.onclick = () => {
      b.innerHTML = ui.spinner() + ' testing…'; b.disabled = true;
      setTimeout(() => { b.innerHTML = 'Test connection'; b.disabled = false; ui.toast('Connection OK'); }, 700);
    });
    el.querySelectorAll('[data-tog]').forEach(b => b.onclick = () => {
      const d = S.dataSources.find(x => x.id === b.dataset.tog);
      DCM.act.setSourceStatus(d.id, d.status === 'ok' ? 'degraded' : 'ok');
      ui.toast(d.name + ' → ' + (d.status === 'ok' ? 'degraded' : 'ok'), 'warn');
    });
    const sc = el.querySelector('#sync-cat');
    if (sc) sc.onclick = () => {
      sc.innerHTML = ui.spinner() + ' syncing…'; sc.disabled = true;
      setTimeout(() => {
        const cat = S.dataSources.find(d => d.id === 'catalog');
        if (cat.status !== 'ok') { sc.innerHTML = 'Sync now'; sc.disabled = false; ui.toast('Sync failed — catalog unreachable', 'err'); return; }
        DCM.act.syncCatalog(); ui.toast('Catalog synced');
      }, 900);
    };
    const co = el.querySelector('#cat-out');
    if (co) co.onclick = () => {
      const cat = S.dataSources.find(d => d.id === 'catalog');
      DCM.act.setSourceStatus('catalog', cat.status === 'ok' ? 'outage' : 'ok');
      ui.toast('Catalog ' + (cat.status === 'ok' ? 'restored' : 'outage simulated'), 'warn');
    };
    const ps = el.querySelector('#p-save');
    if (ps) ps.onclick = () => {
      const v = s => el.querySelector(s).value;
      DCM.act.savePolicies({
        minNoticeLow: +v('#p-low') || p.minNoticeLow, minNoticeHigh: +v('#p-high') || p.minNoticeHigh,
        obsWindow: +v('#p-obs') || p.obsWindow, cooldown: +v('#p-cd') || p.cooldown,
        reassignmentGraceDays: +v('#p-grace') || p.reassignmentGraceDays,
        reminders: v('#p-rem'), escalation: v('#p-esc'),
        warnSameTZ: el.querySelector('#p-sametz').checked,
      });
      ui.toast('Policies saved');
    };
  };
})();
