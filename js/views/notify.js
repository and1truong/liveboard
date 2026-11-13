/* Slack-style notification previews — announcement, reminder, escalation,
   reassignment pair. Every card ends with the owners/contacts footer. */
(function () {
  const DCM = (window.DCM = window.DCM || {});
  DCM.views = DCM.views || {};

  function slackCard(o) {
    const ui = DCM.ui;
    return '<div class="slack">' +
      '<div class="slack__ch"><b># ' + ui.esc(o.channel) + '</b><span class="muted">' + ui.esc(o.time || 'Today 9:14 AM') + '</span></div>' +
      '<div class="slack__msg"><div class="slack__av">D</div><div class="slack__body">' +
      '<div class="slack__who"><b>deprecation-bot</b><span class="slack__app">APP</span><span class="muted">' + (o.time || '9:14 AM') + '</span></div>' +
      '<div class="slack__text">' + o.text + '</div>' +
      (o.fields ? '<div class="slack__fields">' + o.fields.map(f => '<div><b>' + ui.esc(f[0]) + '</b>' + f[1] + '</div>').join('') + '</div>' : '') +
      (o.actions ? '<div class="slack__actions">' + o.actions + '</div>' : '') +
      '</div></div></div>';
  }

  // owners + contacts footer — on every message so teams always know who to ping
  function footer(cp) {
    const ui = DCM.ui, sel = DCM.sel;
    const owners = sel.ownersOf(cp).map(o => ui.esc(o.user.name) + ' (' + o.role + ')').join(' · ');
    const chans = (cp.contacts && cp.contacts.slackChannels || []).map(c => c.name + (c.isMain ? '★' : '')).join(' ');
    const mails = (cp.contacts && cp.contacts.emails || []).join(' ');
    return '<div class="slack__foot">owners ' + owners + ' · ' + ui.esc(chans) + (mails ? ' · ' + ui.esc(mails) : '') + '</div>';
  }

  DCM.views.notify = function (el, p) {
    const ui = DCM.ui, sel = DCM.sel;
    const cp = sel.camp(p.id) || DCM.store.state.campaigns.find(c => c.status === 'Migrating') || DCM.store.state.campaigns[0];
    const cons = sel.consumersOf(cp.id).filter(c => c.teamId);
    const sample = cons.find(c => c.status !== 'Migrated') || cons[0];
    const t = sample && sample.teamId ? sel.team(sample.teamId) : sel.team('checkout');
    const last = sample ? sel.lastUsage(sample) : 0;
    const owners = sel.ownersOf(cp).map(o => ui.esc(o.user.name)).join(' & ');

    const announce = slackCard({
      channel: t.slack.slice(1),
      text: ':mega: <b>Deprecation notice — ' + ui.esc(cp.target) + '</b><br>' +
        ui.esc(cp.name) + ' is deprecated. <b>' + ui.esc(sample ? sample.caller : 'your service') + '</b> still calls it (~' + last + ' req/day in production).',
      fields: [
        ['Reason', ui.esc(cp.reason)],
        ['Replacement', '<b>' + ui.esc(cp.replacement || '—') + '</b>'],
        ['Guide', cp.guideUrl ? '<a href="' + ui.esc(cp.guideUrl) + '">migration guide</a>' : '—'],
        ['Acknowledge by', ui.fmtDate(cp.ackDeadline) + ' (' + ui.rel(cp.ackDeadline) + ')'],
        ['Migrate by', ui.fmtDate(cp.migrateDeadline) + ' (' + ui.rel(cp.migrateDeadline) + ')'],
        ['Manager notified', t.manager],
      ],
      actions: '<a class="sbtn" href="#/campaigns/' + cp.id + '">Open campaign</a>' +
        '<a class="sbtn sbtn--primary" href="#/consumers/' + (sample ? sample.id : '') + '">Acknowledge now</a>' +
        '<a class="sbtn" href="#/consumers/' + (sample ? sample.id : '') + '?mode=dispute">Report false match</a>',
    }) + footer(cp);

    const reminder = slackCard({
      channel: t.slack.slice(1), time: 'Today 8:02 AM',
      text: ':hourglass_flowing_sand: <b>Reminder — ' + ui.esc(cp.name) + '</b><br>' +
        (sample ? '<b>' + ui.esc(sample.caller) + '</b>' : 'A service') + ' still has open migration work. Deadlines are approaching — update the plan or request an extension in the campaign.',
      fields: [['Migrate by', ui.fmtDate(cp.migrateDeadline) + ' (' + ui.rel(cp.migrateDeadline) + ')'], ['Current usage', last + ' req/day']],
      actions: '<a class="sbtn" href="#/campaigns/' + cp.id + '">Open campaign</a><a class="sbtn sbtn--primary" href="#/consumers/' + (sample ? sample.id : '') + '">Update plan</a>',
    }) + footer(cp);

    const escalation = slackCard({
      channel: 'dm-' + t.manager.toLowerCase().replace(/\s/g, '-'), time: 'Today 8:15 AM',
      text: ':rotating_light: <b>Escalation — ' + ui.esc(cp.name) + '</b><br>' +
        (sample ? '<b>' + ui.esc(sample.caller) + '</b>' : 'A caller') + ' on your team has not met the deadline. You are receiving this because reminders to the team went unanswered. The retire gate stays closed until this is resolved.',
      fields: [['Deadline was', ui.fmtDate(cp.migrateDeadline)], ['Usage', last + ' req/day'],
               ['Owner escalation', 'sent to <b>both</b> owners — ' + owners]],
      actions: '<a class="sbtn" href="#/campaigns/' + cp.id + '">Open campaign</a><a class="sbtn" href="#/my-team">My team\'s work</a>',
    }) + footer(cp);

    // reassignment pair — the new team gets announce-style notice, old team a move notice
    const other = sel.team((sample && sample.teamId === 'checkout') ? 'infra' : 'checkout');
    const graceDl = sample ? sel.ackDeadline(sample, cp) : cp.ackDeadline;
    const assigned = slackCard({
      channel: t.slack.slice(1), time: 'Today 10:31 AM',
      text: ':inbox_tray: <b>Assigned to your team — ' + ui.esc(sample ? sample.caller : 'a caller') + '</b><br>' +
        'Reassigned in <b>' + ui.esc(cp.name) + '</b>. Same as an announcement: acknowledge with an owner + expected date.',
      fields: [['Acknowledge by', ui.fmtDate(graceDl) + ' (' + ui.rel(graceDl) + ')'],
               ['Previous team', ui.esc(other.name)],
               ['Reason', 'catalog mapping corrected after reorg']],
      actions: '<a class="sbtn sbtn--primary" href="#/consumers/' + (sample ? sample.id : '') + '">Acknowledge now</a><a class="sbtn" href="#/campaigns/' + cp.id + '">Open campaign</a>',
    }) + footer(cp);

    const moved = slackCard({
      channel: other.slack.slice(1), time: 'Today 10:31 AM',
      text: ':arrow_right: <b>Moved to ' + ui.esc(t.name) + ' — ' + ui.esc(sample ? sample.caller : 'a caller') + '</b><br>' +
        'This caller is no longer your team\'s work in <b>' + ui.esc(cp.name) + '</b>. Your commitment, plan and tickets stay on the record as read-only history.',
      fields: [['New team', ui.esc(t.name) + ' (mgr ' + ui.esc(t.manager) + ')']],
      actions: '<a class="sbtn" href="#/campaigns/' + cp.id + '">Open campaign</a>',
    }) + footer(cp);

    el.innerHTML =
      '<div class="crumbs"><a href="#/campaigns">Campaigns</a> / <a href="#/campaigns/' + cp.id + '">' + ui.esc(cp.name) + '</a> / notifications</div>' +
      '<div class="pagehead"><div><h1>Notification preview</h1><p class="muted">What teams and managers actually receive — announcement, scheduled reminder, manager escalation, and the reassignment pair. Owners + contacts footer on every card.</p></div></div>' +
      '<div class="slackstack">' + announce + reminder + escalation + assigned + moved + '</div>';
  };
})();
