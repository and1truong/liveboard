/* Node smoke test — exercises data.js + state.js without a DOM.
   Run: node test/smoke.js */
global.window = global;
require('../js/data.js');
require('../js/state.js');

const DCM = global.DCM;
const { sel, act, store } = DCM;
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }

console.log('smoke: seed & gate');
const S = store.state;
const pay = sel.camp('cmp-payv1'), auth = sel.camp('cmp-auth'), rep = sel.camp('cmp-reports'), lib = sel.camp('cmp-libhttp'), srch = sel.camp('cmp-search');

t('seed: 8 campaigns', () => eq(S.campaigns.length, 8));
t('seed: ~90 consumers', () => ok(S.consumers.length >= 85 && S.consumers.length <= 95, 'count ' + S.consumers.length));
t('payments gate closed (open consumers)', () => ok(!sel.gate(pay).open));
t('legacy-auth gate open', () => ok(sel.gate(auth).open, JSON.stringify(sel.gate(auth).conditions.map(c => [c.key, c.pass]))));
t('reports gate closed (failing signal + unowned)', () => {
  const g = sel.gate(rep);
  ok(!g.open);
  ok(g.conditions.find(c => c.key === 'signals' && !c.pass), 'signals should fail');
  ok(g.conditions.find(c => c.key === 'unowned' && !c.pass), 'unowned should fail');
});
t('usage condition shows Unknown when signal failing', () => {
  ok(sel.gate(rep).conditions.find(c => c.key === 'usage').unknown);
});

console.log('smoke: fail-closed rules');
t('fail signal closes an open gate', () => {
  act.simulateSignalFailure('cmp-auth', true);
  ok(!sel.gate(auth).open);
  eq(sel.camp('cmp-auth').status, 'Migrating', 'should demote Ready->Migrating');
  act.simulateSignalFailure('cmp-auth', false);
  ok(sel.gate(auth).open, 'gate should re-open after repair');
  eq(sel.camp('cmp-auth').status, 'Ready to retire');
});
t('unowned caller keeps gate closed', () => {
  const g = sel.gate(lib); ok(!g.open);
  ok(g.conditions.find(c => c.key === 'unowned' && !c.pass));
});
t('assign team removes unowned block', () => {
  const u = sel.unowned().find(x => x.c.campaignId === 'cmp-libhttp');
  act.assignTeam(u.c.id, 'data-eng');
  eq(sel.cons(u.c.id).status, 'Notified');
  ok(sel.cons(u.c.id).teamId === 'data-eng');
});

console.log('smoke: consumer lifecycle');
let testCons;
t('acknowledge -> ticket -> in progress -> done -> pending', () => {
  testCons = S.consumers.find(c => c.campaignId === 'cmp-libhttp' && c.status === 'Notified' && c.teamId);
  act.acknowledge(testCons.id, { owner: 'Priya Nair', expectedDate: lib.migrateDeadline, plan: 'bump lib' });
  eq(sel.cons(testCons.id).status, 'Acknowledged');
  act.linkTicket(testCons.id, 'CHK-999');
  eq(sel.cons(testCons.id).status, 'In progress');
});
t('acknowledge rejects date > deadline', () => {
  let threw = false;
  const c2 = S.consumers.find(c => c.campaignId === 'cmp-libhttp' && c.status === 'Notified');
  try { act.acknowledge(c2.id, { owner: 'X', expectedDate: '2099-01-01', plan: 'p' }); } catch (e) { threw = true; }
  ok(threw);
});
t('markDone never goes straight to Migrated', () => {
  act.markDone(testCons.id);
  eq(sel.cons(testCons.id).status, 'Pending verification');
});
t('pending verifies to Migrated only after full window of zeros', () => {
  act.setConsumerZero(testCons.id); // appends obsWindow zeros
  eq(sel.cons(testCons.id).status, 'Migrated');
  ok(sel.cons(testCons.id).verifiedAt);
});
t('extension request -> approve moves deadline', () => {
  const c = S.consumers.find(x => x.campaignId === 'cmp-libhttp' && x.status === 'Notified');
  act.acknowledge(c.id, { owner: 'A', expectedDate: lib.migrateDeadline, plan: 'p' });
  act.requestExtension(c.id, { newDate: store.addDays(lib.migrateDeadline, 10), reason: 'freeze' });
  eq(sel.cons(c.id).status, 'Extension requested');
  act.reviewExtension(c.id, true, 'ok');
  eq(sel.cons(c.id).status, 'Extension approved');
  eq(sel.effDeadline(sel.cons(c.id), lib), store.addDays(lib.migrateDeadline, 10));
});
t('dispute -> accept marks N/A', () => {
  const c = S.consumers.find(x => x.campaignId === 'cmp-libhttp' && x.status === 'Notified');
  act.dispute(c.id, { reason: 'LB probes' });
  eq(sel.cons(c.id).status, 'Disputed');
  act.resolveDispute(c.id, true, 'confirmed');
  eq(sel.cons(c.id).status, 'Not applicable');
});

console.log('smoke: retirement flow');
t('request retirement creates approvals', () => {
  ok(sel.gate(auth).open);
  act.requestRetirement('cmp-auth');
  eq(sel.camp('cmp-auth').approvals.length, 1, 'medium risk = owner approver only');
});
t('all approvals -> Retiring + cooldown', () => {
  const cp = sel.camp('cmp-auth');
  act.reviewRetirement(cp.id, cp.approvals[0].id, true, 'go');
  eq(sel.camp('cmp-auth').status, 'Retiring');
  ok(sel.camp('cmp-auth').cooldownStartedAt);
});
t('new usage during cooldown -> back to Migrating + alert', () => {
  const caller = act.simulateUsage('cmp-auth');
  eq(sel.camp('cmp-auth').status, 'Migrating');
  ok(!sel.camp('cmp-auth').cooldownStartedAt);
  ok(S.notifications.some(n => n.kind === 'alert' && /cooldown/i.test(n.title + n.body)), 'alert notification');
  // restore for next tests
  const c = S.consumers.find(x => x.campaignId === 'cmp-auth' && x.caller === caller);
  act.setConsumerZero(c.id);
  c.active = false;
});
t('re-request + approve + fast-forward past cooldown -> Retired', () => {
  act.requestRetirement('cmp-auth');
  const cp = sel.camp('cmp-auth');
  cp.approvals.forEach(a => act.reviewRetirement(cp.id, a.id, true, ''));
  eq(sel.camp('cmp-auth').status, 'Retiring');
  act.fastForward(cp.cooldown + 1);
  eq(sel.camp('cmp-auth').status, 'Retired');
});

console.log('smoke: campaign lifecycle');
let createdId;
t('create -> submit -> approve -> announced + notified', () => {
  createdId = act.createCampaign({
    name: 'test-svc deprecation', targetType: 'service', target: 'test-svc',
    reason: 'replaced', replacement: 'new-svc', guideUrl: '', risk: 'low',
    owners: { primary: 'hanh', secondary: 'samk' },
    contacts: { slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: ['test@corp'] },
    ackDeadline: store.addDays(store.today(), 10), migrateDeadline: store.addDays(store.today(), 40),
    retireDate: store.addDays(store.today(), 70), obsWindow: 14, cooldown: 7, reminders: 'weekly',
    signals: [{ source: 'datadog', env: 'production', query: 'q', callerColumn: 'caller', countColumn: 'req/day' }],
    consumers: [{ caller: 'svc-a', teamId: 'checkout', reqDay: 50 }, { caller: 'ghost', teamId: null, reqDay: 5 }],
  });
  const cp = sel.camp(createdId);
  eq(cp.status, 'Draft');
  act.submitCampaign(createdId); eq(sel.camp(createdId).status, 'In review');
  act.approveCampaign(createdId); eq(sel.camp(createdId).status, 'Announced');
  const cons = sel.consumersOf(createdId);
  eq(cons.length, 2);
  eq(cons.find(c => c.caller === 'svc-a').status, 'Notified');
  eq(cons.find(c => c.caller === 'ghost').status, 'Detected', 'unowned stays detected');
});

console.log('smoke: owners & contacts');
t('submit blocked without both owners / same owner / no channel', () => {
  const mk = o => act.createCampaign({
    name: 'x', targetType: 'service', target: 'x-svc', reason: 'r', replacement: '', guideUrl: '', risk: 'low',
    owners: o.owners, contacts: o.contacts,
    ackDeadline: store.addDays(store.today(), 10), migrateDeadline: store.addDays(store.today(), 40),
    retireDate: store.addDays(store.today(), 70), obsWindow: 14, cooldown: 7, reminders: 'weekly',
    signals: [{ source: 'datadog', env: 'production', query: 'q', callerColumn: 'caller', countColumn: 'req/day' }],
    consumers: [{ caller: 'svc-z', teamId: 'checkout', reqDay: 5 }],
  });
  const bads = [
    { owners: { primary: 'hanh', secondary: '' }, contacts: { slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: [] } },
    { owners: { primary: 'hanh', secondary: 'hanh' }, contacts: { slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: [] } },
    { owners: { primary: 'hanh', secondary: 'samk' }, contacts: { slackChannels: [], emails: [] } },
    { owners: { primary: 'hanh', secondary: 'samk' }, contacts: { slackChannels: [{ name: '#nope-ghost', isMain: true }], emails: [] } },
  ];
  bads.forEach((b, i) => {
    let threw = false; try { act.submitCampaign(mk(b)); } catch (e) { threw = true; }
    ok(threw, 'case ' + i + ' should be rejected');
  });
});
t('same-time-zone pair warns but submits', () => {
  const geo = sel.camp('cmp-geo');
  ok(sel.coverage(geo).sameZone, 'geo owners should share a zone');
  const id = act.createCampaign({
    name: 'same-tz', targetType: 'service', target: 'y-svc', reason: 'r', replacement: '', guideUrl: '', risk: 'low',
    owners: { primary: 'hanh', secondary: 'mei' },
    contacts: { slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: [] },
    ackDeadline: store.addDays(store.today(), 10), migrateDeadline: store.addDays(store.today(), 40),
    retireDate: store.addDays(store.today(), 70), obsWindow: 14, cooldown: 7, reminders: 'weekly',
    signals: [{ source: 'datadog', env: 'production', query: 'q', callerColumn: 'caller', countColumn: 'req/day' }],
    consumers: [{ caller: 'svc-tz', teamId: 'checkout', reqDay: 1 }],
  });
  act.submitCampaign(id); eq(sel.camp(id).status, 'In review');
});
t('coverage Hanoi+Sydney > 9h/day across 2 zones', () => {
  const cov = sel.coverage(sel.camp('cmp-payv1'));
  eq(cov.zones.length, 2); ok(cov.hours > 9 && cov.hours <= 18, 'hours ' + cov.hours);
});
t('handover to the other owner is blocked; to a third works', () => {
  const cp = sel.camp('cmp-payv1');
  const before = cp.owners.primary;
  let threw = false;
  try { act.handoverOwner(cp.id, { role: 'primary', newId: cp.owners.secondary, reason: 'x' }); } catch (e) { threw = true; }
  ok(threw, 'cannot hand to the other owner');
  act.handoverOwner(cp.id, { role: 'primary', newId: 'mei', reason: 'rotation' });
  eq(sel.camp('cmp-payv1').owners.primary, 'mei');
  eq(sel.camp('cmp-payv1').owners.secondary, 'samk');
  ok(sel.camp('cmp-payv1').ownerHistory.length >= 2, 'history kept');
  ok(S.audit.some(a => a.action === 'campaign.owner_handover'));
  // the outgoing owner loses owner rights — restore must come from the new primary
  let threw2 = false;
  try { act.handoverOwner(cp.id, { role: 'primary', newId: before, reason: 'restore' }); } catch (e) { threw2 = true; }
  ok(threw2, 'outgoing owner can no longer act');
  act.setUser('mei');
  act.handoverOwner(cp.id, { role: 'primary', newId: before, reason: 'restore' });
  act.setUser('hanh');
});
t('swap owners swaps seats + audits + feed', () => {
  const cp = sel.camp('cmp-search');
  const p = cp.owners.primary, s = cp.owners.secondary;
  act.swapOwners(cp.id);
  eq(sel.camp('cmp-search').owners.primary, s);
  ok(S.audit.some(a => a.action === 'campaign.owners_swapped'));
  ok(sel.camp('cmp-search').feed.some(f => f.kind === 'owner'));
  act.swapOwners(cp.id); // restore
});
t('clearing a secondary owner is blocked', () => {
  const cp = sel.camp('cmp-payv1');
  let threw = false;
  try { act.setSecondaryOwner(cp.id, null, 'x'); } catch (e) { threw = true; }
  ok(threw); ok(cp.owners.secondary, 'secondary intact');
});
t('contact validation: bad channel name, unknown channel, no main', () => {
  const errs = sel.contactsOk({ slackChannels: [{ name: '#Chan!', isMain: true }], emails: [] });
  ok(errs.length, 'bad name rejected');
  ok(sel.contactsOk({ slackChannels: [{ name: '#ghost-x', isMain: true }], emails: [] }).length, 'unknown channel rejected');
  ok(sel.contactsOk({ slackChannels: [{ name: '#deprecations-announce', isMain: false }], emails: [] }).length, 'needs exactly one main');
  ok(!sel.contactsOk({ slackChannels: [{ name: '#deprecations-announce', isMain: true }], emails: ['a@b'] }).length, 'valid passes');
});
t('updateContacts saves valid contacts + audits; invalid throws', () => {
  const cp = sel.camp('cmp-payv1'), before = JSON.stringify(cp.contacts);
  const next = { slackChannels: [{ name: '#deprecations-announce', isMain: true }, { name: '#team-platform', isMain: false }], emails: ['payments-depr@corp'] };
  act.updateContacts(cp.id, next);
  ok(cp.contacts.slackChannels.length === 2 && cp.contacts.emails.length === 1, 'contacts saved');
  ok(S.audit.some(a => a.action === 'campaign.contacts_updated' && a.campaignId === cp.id), 'audited');
  let threw = false;
  try { act.updateContacts(cp.id, { slackChannels: [], emails: [] }); } catch (e) { threw = true; }
  ok(threw, 'empty channel list rejected');
  act.updateContacts(cp.id, JSON.parse(before)); // restore
});

console.log('smoke: team reassignment');
let raC, raFrom;
t('team member can request; direct reassign blocked for them', () => {
  raC = S.consumers.find(c => c.campaignId === 'cmp-payv1' && c.teamId && !sel.isClosed(c));
  raFrom = raC.teamId;
  act.setUser('priya'); // checkout team member, not an owner
  let threw = false;
  try { act.reassignConsumer(raC.id, { toTeamId: 'infra', reason: 'not ours' }); } catch (e) { threw = true; }
  ok(threw, 'member cannot reassign directly');
  act.requestReassign(raC.id, { suggestedTeam: 'infra', reason: 'wrong team' });
  eq(sel.cons(raC.id).teamId, raFrom, 'stays with old team until approved');
  eq(sel.cons(raC.id).reassignmentRequest.status, 'pending');
  ok(S.audit.some(a => a.action === 'consumer.reassign_requested'));
});
t('owner approves -> Notified, grace deadline, history kept', () => {
  act.setUser('hanh'); // payv1 primary owner
  const cp = sel.camp('cmp-payv1');
  const origDl = sel.ackDeadline(raC, cp);
  act.reassignConsumer(raC.id, { toTeamId: 'infra', reason: 'approving request' });
  const c = sel.cons(raC.id);
  eq(c.teamId, 'infra'); eq(c.status, 'Notified');
  eq(c.reassignmentRequest.status, 'approved');
  const graceDl = store.addDays(store.today(), S.policies.reassignmentGraceDays);
  eq(c.ackDeadline, origDl > graceDl ? origDl : graceDl, 'deadline = max(orig, today+grace)');
  const h = c.assignmentHistory[c.assignmentHistory.length - 1];
  eq(h.fromTeam, raFrom); eq(h.toTeam, 'infra');
  ok(h.snapshot && h.snapshot.status, 'old commitment snapshot kept');
  ok(S.audit.some(a => a.action === 'consumer.reassigned'));
  ok(cp.feed.some(f => f.kind === 'reassign'), 'feed got a reassign post');
});
t('movedAway lists it for the old team, myTeamConsumers for the new', () => {
  ok(sel.movedAway(raFrom).some(x => x.c.id === raC.id));
  ok(sel.myTeamConsumers('infra').some(x => x.c.id === raC.id));
  ok(!sel.myTeamConsumers(raFrom).some(x => x.c.id === raC.id));
});
t('new team + old team got notifications; owner copy marked handled', () => {
  const ns = S.notifications;
  ok(ns.some(n => n.audience === 'team:infra' && n.consumerId === raC.id), 'new team notified');
  ok(ns.some(n => n.audience === 'team:' + raFrom && n.consumerId === raC.id), 'old team notified');
  const ownerN = ns.find(n => n.audience === 'owner:cmp-payv1' && n.consumerId === raC.id && n.kind === 'reassign');
  ok(!ownerN || ownerN.handledBy === 'hanh', 'owner notif handled by actor');
});
t('reject needs a reason and notifies requester', () => {
  const c = S.consumers.find(x => x.campaignId === 'cmp-libhttp' && x.reassignmentRequest && x.reassignmentRequest.status === 'pending');
  ok(c, 'seeded pending request exists');
  act.setUser('samk'); // libhttp secondary owner
  let threw = false; try { act.rejectReassign(c.id, ''); } catch (e) { threw = true; }
  ok(threw, 'reject without reason blocked');
  act.rejectReassign(c.id, 'it really is yours');
  eq(sel.cons(c.id).reassignmentRequest.status, 'rejected');
  eq(sel.cons(c.id).teamId, c.teamId, 'stays put');
  ok(S.audit.some(a => a.action === 'consumer.reassign_rejected'));
});
t('bulk reassign moves several + single audit entry', () => {
  act.setUser('hanh');
  const ids = S.consumers.filter(c => c.campaignId === 'cmp-payv1' && c.teamId === 'checkout' && !sel.isClosed(c)).slice(0, 2).map(c => c.id);
  if (!ids.length) return; // all moved already
  const n = act.bulkReassign(ids, { toTeamId: 'search-eng', reason: 'bulk move' });
  ok(n >= 1);
  ok(S.audit.some(a => a.action === 'consumer.reassigned_bulk'));
});

console.log('smoke: audit + pause/cancel');
t('audit recorded everything', () => {
  const acts = S.audit.map(a => a.action);
  ['campaign.created', 'consumer.acknowledged', 'consumer.verified', 'retirement.requested',
   'retirement.approved', 'campaign.cooldown_started', 'campaign.cooldown_regression',
   'campaign.retired', 'consumer.extension_approved', 'consumer.dispute_accepted',
   'demo.fast_forward'].forEach(a => ok(acts.indexOf(a) >= 0, 'missing audit ' + a));
});
t('break-glass needs two distinct approvers + reason', () => {
  let threw = false;
  try { act.breakGlass('cmp-libhttp', { a1: 'david', a2: 'david', reason: 'x' }); } catch (e) { threw = true; }
  ok(threw);
  act.breakGlass('cmp-libhttp', { a1: 'david', a2: 'jordan', reason: 'urgent' });
  eq(sel.camp('cmp-libhttp').status, 'Retiring');
  ok(sel.camp('cmp-libhttp').breakGlass);
  ok(S.audit.some(a => a.action === 'campaign.break_glass'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
