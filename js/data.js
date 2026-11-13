/* Deprecation Campaign Manager — mock data.
   Exposes window.DCM.seed() which returns a fresh, internally-consistent
   state object. All dates are computed relative to "today" so the demo
   always looks current. */
(function () {
  const DCM = (window.DCM = window.DCM || {});

  // deterministic pseudo-random for stable usage series
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function day(iso) { // local yyyy-mm-dd
    const d = iso ? new Date(iso) : new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function D(offset) { // date string, `offset` days from today
    const d = new Date(); d.setDate(d.getDate() + offset); return day(d);
  }
  function DT(offsetDays, h, m) { // ISO datetime
    const d = new Date(); d.setDate(d.getDate() + offsetDays);
    d.setHours(h == null ? 10 : h, m == null ? 0 : m, 0, 0);
    return d.toISOString();
  }

  // usage series: 30 days, index 29 = today. `zeroTail` = how many trailing days are 0.
  let useed = 0;
  function mkUsage(baseline, zeroTail) {
    const rng = mulberry32(1000 + (useed += 97));
    const u = [];
    for (let i = 0; i < 30; i++) {
      u.push(i >= 30 - zeroTail ? 0 : Math.max(1, Math.round(baseline * (0.72 + rng() * 0.56))));
    }
    return u;
  }

  DCM.seed = function seed() {
    useed = 0;
    const teams = [
      { id: 'checkout',   name: 'Checkout',       manager: 'Marcus Lee',    managerEmail: 'marcus.lee@corp',    slack: '#team-checkout' },
      { id: 'payments',   name: 'Payments',       manager: 'Sofia Ortiz',   managerEmail: 'sofia.ortiz@corp',   slack: '#team-payments' },
      { id: 'search',     name: 'Search',         manager: 'Dan Wu',        managerEmail: 'dan.wu@corp',        slack: '#team-search' },
      { id: 'platform',   name: 'Platform',       manager: 'Rita Singh',    managerEmail: 'rita.singh@corp',    slack: '#team-platform' },
      { id: 'growth',     name: 'Growth',         manager: 'Alex Moreau',   managerEmail: 'alex.moreau@corp',   slack: '#team-growth' },
      { id: 'data-eng',   name: 'Data Eng',       manager: 'Linh Tran',     managerEmail: 'linh.tran@corp',     slack: '#team-data-eng' },
      { id: 'mobile',     name: 'Mobile',         manager: 'Kate Byrne',    managerEmail: 'kate.byrne@corp',    slack: '#team-mobile' },
      { id: 'security',   name: 'Security',       manager: 'Omar Haddad',   managerEmail: 'omar.haddad@corp',   slack: '#team-security' },
      { id: 'infra',      name: 'Infrastructure', manager: 'Grace Park',    managerEmail: 'grace.park@corp',    slack: '#team-infra' },
      { id: 'billing',    name: 'Billing',        manager: 'Victor Zhao',   managerEmail: 'victor.zhao@corp',   slack: '#team-billing' },
      { id: 'notify',     name: 'Notifications',  manager: 'Emma Rossi',    managerEmail: 'emma.rossi@corp',    slack: '#team-notify' },
      { id: 'frontend',   name: 'Frontend',       manager: 'Noah Petit',    managerEmail: 'noah.petit@corp',    slack: '#team-frontend' },
    ];

    const users = [
      { id: 'hanh',   name: 'Hanh Pham',    role: 'owner',    teamId: 'platform', title: 'Primary owner',   timezone: 'Asia/Ho_Chi_Minh',   location: 'Hanoi, VN' },
      { id: 'samk',   name: 'Sam Katz',     role: 'owner',    teamId: 'platform', title: 'Secondary owner', timezone: 'Australia/Sydney',   location: 'Sydney, AU' },
      { id: 'mei',    name: 'Mei Truong',   role: 'owner',    teamId: 'infra',    title: 'Campaign Owner',  timezone: 'Asia/Ho_Chi_Minh',   location: 'Hanoi, VN' },
      { id: 'david',  name: 'David Kim',    role: 'approver', teamId: 'platform', title: 'Owner Approver',  timezone: 'America/Los_Angeles', location: 'San Francisco, US' },
      { id: 'priya',  name: 'Priya Nair',   role: 'member',   teamId: 'checkout', title: 'Consumer team member', timezone: 'Asia/Kolkata',     location: 'Bengaluru, IN' },
      { id: 'marcus', name: 'Marcus Lee',   role: 'manager',  teamId: 'checkout', title: 'Consumer manager', timezone: 'America/New_York',   location: 'New York, US' },
      { id: 'jordan', name: 'Jordan Fox',   role: 'sre',      teamId: 'infra',    title: 'SRE reviewer',    timezone: 'Europe/London',      location: 'London, UK' },
      { id: 'sam',    name: 'Sam Chen',     role: 'admin',    teamId: 'infra',    title: 'Admin',           timezone: 'America/Los_Angeles', location: 'San Francisco, US' },
      { id: 'taylor', name: 'Taylor Quinn', role: 'viewer',   teamId: null,       title: 'Viewer',          timezone: 'Europe/Berlin',      location: 'Berlin, DE' },
    ];

    // Slack channels that "exist" in the mock workspace — the contacts editor
    // validates against this list and flags unknown channels inline.
    const knownChannels = teams.map(t => t.slack).concat([
      '#deprec-payments-v1', '#deprec-auth-removal', '#deprec-lib-http-2x', '#deprec-search-v2',
      '#deprec-kv-cache', '#deprec-billing-exp', '#deprec-geo-fold', '#deprec-reports-bi',
      '#deprecations-announce', '#sre-oncall',
    ]);

    const catalog = [
      { type: 'service', name: 'payments-svc',       teamId: 'payments' },
      { type: 'service', name: 'legacy-auth-svc',    teamId: 'security' },
      { type: 'service', name: 'geo-lookup-svc',     teamId: 'infra' },
      { type: 'service', name: 'kv-cache-svc',       teamId: 'platform' },
      { type: 'service', name: 'reports-export-svc', teamId: 'data-eng' },
      { type: 'service', name: 'checkout-svc',       teamId: 'checkout' },
      { type: 'service', name: 'search-svc',         teamId: 'search' },
      { type: 'service', name: 'billing-exporter',   teamId: 'billing' },
      { type: 'service', name: 'notify-svc',         teamId: 'notify' },
      { type: 'service', name: 'media-encoder',      teamId: 'growth' },
      { type: 'service', name: 'pricing-svc',        teamId: 'payments' },
      { type: 'service', name: 'inventory-svc',      teamId: 'checkout' },
      { type: 'api',     name: '/v1/payments',       teamId: 'payments' },
      { type: 'api',     name: '/v2/query',          teamId: 'search' },
      { type: 'api',     name: '/v1/users',          teamId: 'security' },
      { type: 'api',     name: '/v2/orders',         teamId: 'checkout' },
      { type: 'api',     name: '/v1/search',         teamId: 'search' },
      { type: 'api',     name: '/v1/invoices',       teamId: 'billing' },
      { type: 'library', name: 'lib-http-client',    teamId: 'platform' },
      { type: 'library', name: 'lib-retry',          teamId: 'platform' },
      { type: 'library', name: 'lib-metrics',        teamId: 'infra' },
      { type: 'library', name: 'lib-proto-schemas',  teamId: 'data-eng' },
    ];

    const dataSources = [
      { id: 'datadog',      name: 'Datadog',            status: 'ok',       lastSync: DT(0, 6) },
      { id: 'prometheus',   name: 'Prometheus',         status: 'ok',       lastSync: DT(0, 6) },
      { id: 'gateway-logs', name: 'Gateway access logs', status: 'degraded', lastSync: DT(-1, 22) },
      { id: 'catalog',      name: 'Service catalog',    status: 'ok',       lastSync: DT(0, 5) },
    ];

    const policies = {
      minNoticeLow: 30, minNoticeHigh: 90,
      obsWindow: 14, cooldown: 7,
      reminders: 'weekly', // weekly | twice-weekly
      escalation: 'consumer team → team manager → campaign owner → owner approver',
      reassignmentGraceDays: 7, // new ack deadline = max(original, today + grace)
      warnSameTZ: true, // non-blocking warning when both owners share a time zone
    };

    // helpers: two-owner block + starting owner history + contacts for a campaign
    function own(p, s) { return { primary: p, secondary: s }; }
    function ohist(p, s, createdAt, extra) {
      return [
        { who: p, role: 'primary', from: createdAt, to: null, changedBy: 'Hanh Pham', reason: 'campaign created' },
        { who: s, role: 'secondary', from: createdAt, to: null, changedBy: 'Hanh Pham', reason: 'campaign created' },
      ].concat(extra || []);
    }
    function ct(main, others, emails) {
      return {
        slackChannels: [{ name: main, isMain: true }].concat((others || []).map(n => ({ name: n, isMain: false }))),
        emails: emails || [],
      };
    }

    /* ---------------- campaigns ---------------- */
    const campaigns = [
      {
        id: 'cmp-payv1', name: 'Payments API v1', targetType: 'api', target: '/v1/payments',
        reason: 'v1 schema cannot express partial refunds; all new features ship on v2 only. v1 fleet is costing on-call time on weekends.',
        replacement: '/v2/payments', guideUrl: 'https://wiki.corp/payments-v2-migration',
        risk: 'high', status: 'Migrating',
        owners: { primary: 'hanh', secondary: 'samk' },
        ownerHistory: ohist('hanh', 'samk', D(-62)),
        contacts: ct('#deprec-payments-v1', ['#team-payments'], ['payments-depr@corp']),
        feed: [
          { at: DT(-45, 10), kind: 'announce', text: 'Campaign announced to 20 teams — posted by Hanh Pham.' },
          { at: DT(-30, 8), kind: 'deadline', text: 'Acknowledge deadline passed — campaign moved to Migrating.' },
        ],
        createdAt: D(-62), announcedAt: D(-45),
        ackDeadline: D(-30), migrateDeadline: D(10), retireDate: D(25),
        obsWindow: 14, cooldown: 7, reminders: 'twice-weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      },
      {
        id: 'cmp-auth', name: 'legacy-auth-svc', targetType: 'service', target: 'legacy-auth-svc',
        reason: 'Replaced by authz-svc (OIDC). legacy-auth-svc runs on an EOL runtime and cannot be patched.',
        replacement: 'authz-svc', guideUrl: 'https://wiki.corp/authz-cutover',
        risk: 'medium', status: 'Ready to retire',
        owners: { primary: 'hanh', secondary: 'samk' },
        ownerHistory: ohist('hanh', 'samk', D(-75)),
        contacts: ct('#deprec-auth-removal', [], ['auth-depr@corp']),
        feed: [
          { at: DT(-60, 10), kind: 'announce', text: 'Campaign announced to 8 teams — posted by Hanh Pham.' },
          { at: DT(-20, 7), kind: 'gate', text: 'Retire gate opened — all production consumers closed, usage 0 for 14d.' },
        ],
        createdAt: D(-75), announcedAt: D(-60),
        ackDeadline: D(-45), migrateDeadline: D(-15), retireDate: D(2),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      },
      {
        id: 'cmp-libhttp', name: 'lib-http-client 2.x', targetType: 'library', target: 'lib-http-client@2.x',
        reason: '2.x does not support HTTP/2 keep-alive and has a CVE with no backport. 3.x is a drop-in for 95% of call sites.',
        replacement: 'lib-http-client@3.4', guideUrl: 'https://wiki.corp/lib-http-3',
        risk: 'low', status: 'Announced',
        owners: { primary: 'hanh', secondary: 'samk' },
        ownerHistory: ohist('hanh', 'samk', D(-10)),
        contacts: ct('#deprec-lib-http-2x', ['#team-platform'], ['platform-eng@corp']),
        feed: [
          { at: DT(-3, 9), kind: 'announce', text: 'Campaign announced to 12 teams — posted by Hanh Pham. 39 consumers notified, 2 unowned.' },
        ],
        createdAt: D(-10), announcedAt: D(-3),
        ackDeadline: D(11), migrateDeadline: D(45), retireDate: D(75),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      },
      {
        id: 'cmp-search', name: 'Search API /v2/query', targetType: 'api', target: '/v2/query',
        reason: 'Consolidating on /v3/search (unified ranking). /v2/query has been read-only for two quarters.',
        replacement: '/v3/search', guideUrl: 'https://wiki.corp/search-v3',
        risk: 'medium', status: 'Retiring',
        owners: { primary: 'samk', secondary: 'hanh' },
        ownerHistory: ohist('samk', 'hanh', D(-95)),
        contacts: ct('#deprec-search-v2', ['#team-search'], []),
        feed: [
          { at: DT(-80, 10), kind: 'announce', text: 'Campaign announced to 6 teams — posted by Sam Katz.' },
          { at: DT(-6, 11), kind: 'retire', text: 'Retirement requested by Sam Katz — gate open, approvals pending.' },
          { at: DT(-4, 30), kind: 'gate', text: 'All approvals in — 7-day cooldown started.' },
        ],
        createdAt: D(-95), announcedAt: D(-80),
        ackDeadline: D(-65), migrateDeadline: D(-25), retireDate: D(3),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [
          { id: 'ap-s1', approverId: 'david', role: 'Owner Approver', status: 'approved', at: DT(-5), comment: 'All consumers verified. Proceed.' },
          { id: 'ap-s2', approverId: 'jordan', role: 'SRE reviewer', status: 'approved', at: DT(-4), comment: 'Runbook looks fine.' },
        ],
        breakGlass: false, cooldownStartedAt: D(-4), retiredAt: null, pauseReason: null,
      },
      {
        id: 'cmp-kv', name: 'kv-cache-svc', targetType: 'service', target: 'kv-cache-svc',
        reason: 'Replaced by the shared redis-fleet. kv-cache-svc has a single maintainer and no HA.',
        replacement: 'redis-fleet', guideUrl: '',
        risk: 'medium', status: 'Draft',
        owners: { primary: 'hanh', secondary: 'samk' },
        ownerHistory: ohist('hanh', 'samk', D(-2)),
        contacts: ct('#deprec-kv-cache', [], []),
        feed: [],
        createdAt: D(-2), announcedAt: null,
        ackDeadline: D(14), migrateDeadline: D(40), retireDate: D(70),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      },
      {
        id: 'cmp-billing', name: 'billing-exporter v1', targetType: 'service', target: 'billing-exporter',
        reason: 'Finance moved to warehouse-native billing export. v1 exporter shut down after a clean cutover.',
        replacement: 'warehouse billing export', guideUrl: 'https://wiki.corp/billing-export',
        risk: 'low', status: 'Retired',
        owners: { primary: 'hanh', secondary: 'samk' },
        ownerHistory: ohist('hanh', 'samk', D(-140)),
        contacts: ct('#deprec-billing-exp', [], ['billing-depr@corp']),
        feed: [
          { at: DT(-120, 10), kind: 'announce', text: 'Campaign announced to 3 teams — posted by Hanh Pham.' },
          { at: DT(-18, 9), kind: 'gate', text: 'Retired after 7-day cooldown with zero usage.' },
        ],
        createdAt: D(-140), announcedAt: D(-120),
        ackDeadline: D(-100), migrateDeadline: D(-45), retireDate: D(-20),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [
          { id: 'ap-b1', approverId: 'david', role: 'Owner Approver', status: 'approved', at: DT(-27), comment: '' },
        ],
        breakGlass: false, cooldownStartedAt: D(-27), retiredAt: D(-18), pauseReason: null,
      },
      {
        id: 'cmp-geo', name: 'geo-lookup-svc', targetType: 'service', target: 'geo-lookup-svc',
        reason: 'Folding geo lookups into location-svc. Paused while ownership moves from Infra to Search.',
        replacement: 'location-svc /geo', guideUrl: '',
        risk: 'low', status: 'Paused',
        // both owners in Asia/Ho_Chi_Minh — seeded on purpose so the
        // same-time-zone coverage warning shows on this campaign
        owners: { primary: 'hanh', secondary: 'mei' },
        ownerHistory: [
          { who: 'hanh', role: 'primary', from: D(-40), to: null, changedBy: 'Hanh Pham', reason: 'campaign created' },
          { who: 'samk', role: 'secondary', from: D(-40), to: D(-6), changedBy: 'Hanh Pham', reason: 'campaign created' },
          { who: 'mei', role: 'secondary', from: D(-6), to: null, changedBy: 'Hanh Pham', reason: 'Sam moved to the auth program — Mei takes over' },
        ],
        contacts: ct('#deprec-geo-fold', ['#team-infra'], []),
        feed: [
          { at: DT(-30, 10), kind: 'announce', text: 'Campaign announced to 4 teams — posted by Hanh Pham.' },
          { at: DT(-6, 14), kind: 'owner', text: 'Secondary owner changed: Sam Katz → Mei Truong (handover).' },
        ],
        createdAt: D(-40), announcedAt: D(-30),
        ackDeadline: D(-16), migrateDeadline: D(20), retireDate: D(50),
        obsWindow: 14, cooldown: 7, reminders: 'weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null,
        pauseReason: 'Ownership transfer Infra → Search in progress; deadlines will be re-baselined.',
      },
      {
        id: 'cmp-reports', name: 'reports-export-svc', targetType: 'service', target: 'reports-export-svc',
        reason: 'Reports now served by the BI platform. Old exporter has silent data-skew bugs.',
        replacement: 'BI platform scheduled exports', guideUrl: 'https://wiki.corp/bi-export',
        risk: 'medium', status: 'Migrating',
        owners: { primary: 'samk', secondary: 'hanh' },
        ownerHistory: ohist('samk', 'hanh', D(-55)),
        contacts: ct('#deprec-reports-bi', ['#team-data-eng'], []),
        feed: [
          { at: DT(-40, 10), kind: 'announce', text: 'Campaign announced to 3 teams — posted by Sam Katz.' },
          { at: DT(-1, 3), kind: 'signal', text: 'Production signal failing — retire gate closed (fail-closed).' },
        ],
        createdAt: D(-55), announcedAt: D(-40),
        ackDeadline: D(-25), migrateDeadline: D(-2), retireDate: D(14),
        obsWindow: 14, cooldown: 7, reminders: 'twice-weekly',
        approvals: [], breakGlass: false, cooldownStartedAt: null, retiredAt: null, pauseReason: null,
      },
    ];

    /* ---------------- signals ---------------- */
    const signals = [
      { id: 'sig-p1', campaignId: 'cmp-payv1', source: 'datadog', env: 'production',
        query: "sum:payments.req{endpoint:/v1/payments} by {caller}.as_count()",
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
      { id: 'sig-p2', campaignId: 'cmp-payv1', source: 'prometheus', env: 'staging',
        query: 'sum by (caller) (rate(payments_requests_total{path="/v1/payments"}[1d]))',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
      { id: 'sig-a1', campaignId: 'cmp-auth', source: 'prometheus', env: 'production',
        query: 'sum by (caller) (increase(auth_requests_total{svc="legacy-auth-svc"}[1d]))',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
      { id: 'sig-l1', campaignId: 'cmp-libhttp', source: 'datadog', env: 'production',
        query: 'sum:lib.http_client.requests{version:2.*} by {service}.as_count()',
        callerColumn: 'service', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
      { id: 'sig-s1', campaignId: 'cmp-search', source: 'datadog', env: 'production',
        query: 'sum:search.req{endpoint:/v2/query} by {caller}.as_count()',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
      { id: 'sig-k1', campaignId: 'cmp-kv', source: 'prometheus', env: 'production',
        query: 'sum by (caller) (increase(kvcache_ops_total[1d]))',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 9), error: null },
      { id: 'sig-b1', campaignId: 'cmp-billing', source: 'gateway-logs', env: 'production',
        query: 'GET /export/* | stats count by caller_service',
        callerColumn: 'caller_service', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(-18, 7), error: null },
      { id: 'sig-g1', campaignId: 'cmp-geo', source: 'prometheus', env: 'production',
        query: 'sum by (caller) (increase(geo_lookup_total[1d]))',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(-6, 7), error: null },
      { id: 'sig-r1', campaignId: 'cmp-reports', source: 'gateway-logs', env: 'production',
        query: 'GET /reports/export | stats count by caller_service',
        callerColumn: 'caller_service', countColumn: 'req/day', health: 'failing', lastRunAt: DT(-1, 3),
        error: 'Query timeout after 30s — gateway-logs source is degraded' },
      { id: 'sig-r2', campaignId: 'cmp-reports', source: 'datadog', env: 'staging',
        query: 'sum:reports.export.req{env:staging} by {caller}.as_count()',
        callerColumn: 'caller', countColumn: 'req/day', health: 'healthy', lastRunAt: DT(0, 7), error: null },
    ];

    /* ---------------- consumers ---------------- */
    let cid = 0;
    function cons(campaignId, caller, teamId, status, env, baseline, zeroTail, extra) {
      cid += 1;
      return Object.assign({
        id: 'con-' + cid, campaignId, caller, teamId, status,
        env: env || 'production',
        baseline: baseline, active: zeroTail === 0 && baseline > 0,
        usage: mkUsage(baseline, zeroTail),
        prevStatus: null, extension: null, dispute: null, naReason: null,
        ackedBy: null, expectedDate: null, plan: '', planChecklist: [],
        tickets: [], signalId: null, verifiedAt: null,
        ackDeadline: null, // per-consumer override set on reassignment
        assignmentHistory: [], reassignmentRequest: null,
      }, extra || {});
    }

    const consumers = [];
    const T = {}; teams.forEach(t => { T[t.id] = t.id; });

    // Payments API v1 — 20 consumers, 14 migrated
    const payTeams = ['checkout','billing','search','growth','mobile','data-eng','notify','frontend','infra','payments','security','platform','growth','mobile'];
    const payNames = ['svc-web-01','svc-orders-fe','svc-search-fe','svc-promo','svc-app-ios','svc-reco','svc-push','svc-web-02','svc-edge-cache','svc-pay-dash','svc-fraud-fe','svc-cfg-svc','svc-trial-fe','svc-app-and'];
    payNames.forEach((n, i) => consumers.push(cons('cmp-payv1', n, payTeams[i], 'Migrated', 'production', 120 + (i % 5) * 60, 20 + (i % 10), { verifiedAt: D(-14 - (i % 6)), signalId: 'sig-p1' })));
    // svc-edge-cache was reassigned Growth → Infra mid-campaign (demo of assignment history)
    consumers[8].assignmentHistory.push({
      fromTeam: 'growth', toTeam: 'infra', by: 'Hanh Pham', at: D(-25),
      reason: 'Edge services moved to Infra in the Q3 reorg — reassigned rather than re-detected.',
      snapshot: { status: 'In progress', ackedBy: 'Alex Moreau', expectedDate: D(-20), plan: 'Repoint edge cache to /v2/payments client.', planChecklist: ['code-paths'], tickets: [{ key: 'GRO-118', title: 'Edge cache payments v2', status: 'Done', url: '#' }] },
    });
    consumers.push(cons('cmp-payv1', 'svc-web-04', 'checkout', 'Pending verification', 'production', 210, 9,
      { signalId: 'sig-p1', ackedBy: 'Priya Nair', expectedDate: D(-4), plan: 'Switch to /v2/payments client, shadow-read first.', tickets: [{ key: 'CHK-412', title: 'Migrate svc-web-04 to Payments v2', status: 'Done', url: '#' }] }));
    consumers.push(cons('cmp-payv1', 'svc-orders', 'billing', 'In progress', 'production', 340, 0,
      { signalId: 'sig-p1', ackedBy: 'Victor Zhao', expectedDate: D(8), plan: 'Dual-write to v2, then cut reads.', planChecklist: ['code-paths', 'config'], tickets: [{ key: 'BIL-118', title: 'Dual-write payments v2', status: 'In progress', url: '#' }] }));
    consumers.push(cons('cmp-payv1', 'svc-mobile-gw', 'mobile', 'In progress', 'production', 140, 0,
      { signalId: 'sig-p1', ackedBy: 'Kate Byrne', expectedDate: D(9), plan: 'Bump gateway client lib, canary 5%.', tickets: [{ key: 'MOB-77', title: 'Payments v2 client bump', status: 'Open', url: '#' }] }));
    consumers.push(cons('cmp-payv1', 'svc-reporting', 'data-eng', 'Acknowledged', 'production', 85, 0,
      { signalId: 'sig-p1', ackedBy: 'Linh Tran', expectedDate: D(10), plan: 'Repoint nightly job to /v2/payments.' }));
    consumers.push(cons('cmp-payv1', 'svc-promo-ext', 'growth', 'Extension approved', 'production', 60, 0,
      { signalId: 'sig-p1', ackedBy: 'Alex Moreau', expectedDate: D(24), plan: 'Blocked on promo-engine rewrite.',
        extension: { requested: D(-3), newDate: D(24), reason: 'Promo engine rewrite lands Nov 30; cannot safely touch payments path before that.', status: 'approved', approvedUntil: D(24), reviewedBy: 'Sam Katz' } }));
    consumers.push(cons('cmp-payv1', 'svc-legacy-pos', 'billing', 'Notified', 'production', 30, 0, { signalId: 'sig-p1' }));

    // legacy-auth-svc — 8, all closed
    const authCons = [
      ['svc-gateway', 'infra', 'Migrated'], ['svc-web-sso', 'frontend', 'Migrated'],
      ['svc-admin', 'platform', 'Migrated'], ['svc-mobile-bff', 'mobile', 'Migrated'],
      ['svc-partner', 'growth', 'Migrated'], ['svc-audit', 'security', 'Migrated'],
      ['svc-batch-sec', 'security', 'Migrated'],
      ['svc-metrics-ro', 'infra', 'Not applicable'],
    ];
    authCons.forEach(([n, t, s], i) => consumers.push(cons('cmp-auth', n, t, s, 'production', 90 + i * 20, 30,
      { signalId: 'sig-a1', verifiedAt: s === 'Migrated' ? D(-20 - i) : null,
        naReason: s === 'Not applicable' ? 'Read-only scrape from monitoring, not a real auth dependency. Endpoint already allow-listed.' : null })));

    // lib-http-client 2.x — 41 consumers
    const libTeams = ['checkout','payments','search','platform','growth','data-eng','mobile','security','infra','billing','notify','frontend'];
    const libNames = ['svc-web-fe','svc-cart','svc-pay-orc','svc-search-api','svc-cfg','svc-growth-m',
      'svc-etl-n','svc-app-gw','svc-sec-scan','svc-k8s-ctrl','svc-bill-run','svc-mail','svc-web-cdn',
      'svc-shop','svc-refund','svc-indexer','svc-plat-bff','svc-ads','svc-warehouse','svc-chat',
      'svc-antifraud','svc-deploy','svc-ledger','svc-sms','svc-storefront','svc-basket','svc-auth-gw',
      'svc-suggests','svc-feature','svc-lifecycle','svc-ml-gw','svc-vuln','svc-edge','svc-notify-gw'];
    libNames.forEach((n, i) => consumers.push(cons('cmp-libhttp', n, libTeams[i % libTeams.length], 'Notified', 'production', 40 + (i % 7) * 35, 0,
      Object.assign({ signalId: 'sig-l1' }, n === 'svc-mail' ? {
        reassignmentRequest: { requestedBy: 'Emma Rossi', suggestedTeam: 'platform',
          reason: 'The mail pipeline moved to Platform last quarter — Notifications only runs the scheduler front-end now.', status: 'pending' },
      } : {}))));
    consumers.push(cons('cmp-libhttp', 'svc-checkout-web', 'checkout', 'Acknowledged', 'production', 220, 0,
      { signalId: 'sig-l1', ackedBy: 'Priya Nair', expectedDate: D(40), plan: 'Bump to 3.4, run contract tests.' }));
    consumers.push(cons('cmp-libhttp', 'svc-pay-hooks', 'payments', 'Acknowledged', 'production', 190, 0,
      { signalId: 'sig-l1', ackedBy: 'Sofia Ortiz', expectedDate: D(38), plan: 'Bump + regression pack.' }));
    consumers.push(cons('cmp-libhttp', 'svc-search-crawl', 'search', 'Acknowledged', 'production', 310, 0,
      { signalId: 'sig-l1', ackedBy: 'Dan Wu', expectedDate: D(42), plan: 'Bump major, check retry semantics.' }));
    consumers.push(cons('cmp-libhttp', 'svc-web-11', 'growth', 'Extension requested', 'production', 95, 0,
      { signalId: 'sig-l1', ackedBy: 'Alex Moreau', expectedDate: D(44), prevStatus: 'Acknowledged',
        extension: { requested: D(-1), newDate: D(60), reason: 'Team is at 110% capacity with the Black Friday freeze; need until after code thaw.', status: 'pending' } }));
    consumers.push(cons('cmp-libhttp', 'svc-batch-ml', 'data-eng', 'Disputed', 'production', 12, 0,
      { signalId: 'sig-l1', prevStatus: 'Notified',
        dispute: { at: D(-1), reason: 'These are health-check probes from the shared LB pool, not real application calls. The job itself does not import lib-http-client.', status: 'pending' } }));
    consumers.push(cons('cmp-libhttp', 'report-cron', null, 'Detected', 'production', 26, 0, { signalId: 'sig-l1', suggestedTeamId: 'data-eng', suggestReason: 'CODEOWNERS: `report-*` → data-eng' }));
    consumers.push(cons('cmp-libhttp', '10.2.14.7', null, 'Detected', 'production', 400, 0, { signalId: 'sig-l1', suggestedTeamId: 'infra', suggestReason: 'Subnet 10.2.14.0/24 registered to infra bastion pool' }));

    // Search API — 6, all closed, in cooldown
    [['svc-search-fe','search'],['svc-web-home','frontend'],['svc-mobile-search','mobile'],
     ['svc-reco-fe','growth'],['svc-admin-search','platform'],['svc-cms','growth']]
      .forEach(([n, t], i) => consumers.push(cons('cmp-search', n, t, 'Migrated', 'production', 200 - i * 25, 30,
        { signalId: 'sig-s1', verifiedAt: D(-30 - i) })));

    // kv-cache Draft — 4 detected from preview
    [['svc-session','platform'],['svc-profile','growth'],['svc-cart-cache','checkout'],['svc-featureflag','platform']]
      .forEach(([n, t], i) => consumers.push(cons('cmp-kv', n, t, 'Detected', 'production', 500 - i * 90, 0, { signalId: 'sig-k1' })));

    // billing-exporter — 5 migrated (retired campaign)
    [['svc-fin-dash','billing'],['svc-ledger','billing'],['svc-tax-rpt','data-eng'],['svc-audit-exp','security'],['svc-bi-feed','data-eng']]
      .forEach(([n, t], i) => consumers.push(cons('cmp-billing', n, t, 'Migrated', 'production', 70 + i * 20, 30,
        { signalId: 'sig-b1', verifiedAt: D(-40 - i) })));

    // geo-lookup — 4, paused
    consumers.push(cons('cmp-geo', 'svc-store-locator', 'frontend', 'Acknowledged', 'production', 150, 0,
      { signalId: 'sig-g1', ackedBy: 'Noah Petit', expectedDate: D(18), plan: 'Move to location-svc /geo.' }));
    consumers.push(cons('cmp-geo', 'svc-shipping-est', 'checkout', 'Notified', 'production', 260, 0, { signalId: 'sig-g1' }));
    consumers.push(cons('cmp-geo', 'svc-weather-wid', 'growth', 'Notified', 'production', 90, 0, { signalId: 'sig-g1' }));
    consumers.push(cons('cmp-geo', 'svc-map-tiles', 'infra', 'Acknowledged', 'production', 310, 0,
      { signalId: 'sig-g1', ackedBy: 'Grace Park', expectedDate: D(19), plan: 'Depends on Search taking ownership.' }));

    // reports-export — 4 (2 closed, 1 in progress, 1 unowned); prod signal failing
    consumers.push(cons('cmp-reports', 'svc-fin-reports', 'billing', 'Migrated', 'production', 60, 30, { signalId: 'sig-r1', verifiedAt: D(-12) }));
    consumers.push(cons('cmp-reports', 'svc-exec-dash', 'growth', 'Migrated', 'production', 45, 30, { signalId: 'sig-r1', verifiedAt: D(-10) }));
    consumers.push(cons('cmp-reports', 'svc-daily-digest', 'notify', 'In progress', 'production', 120, 0,
      { signalId: 'sig-r1', ackedBy: 'Emma Rossi', expectedDate: D(6),
        plan: 'Recreate digest in BI scheduler.', tickets: [{ key: 'NOT-210', title: 'Port daily digest to BI', status: 'In progress', url: '#' }] }));
    consumers.push(cons('cmp-reports', 'etl-legacy', null, 'Detected', 'production', 55, 0,
      { signalId: 'sig-r1', suggestedTeamId: 'data-eng', suggestReason: 'CODEOWNERS: `etl-*` → data-eng' }));

    /* ---------------- comments ---------------- */
    const byCaller = n => (consumers.find(c => c.caller === n) || {}).id || null;
    let cmid = 0;
    const comments = [
      { id: 'cm-' + (++cmid), campaignId: 'cmp-payv1', consumerId: null, author: 'Hanh Pham', at: DT(-44, 9),
        text: 'Announced to 20 teams. Please acknowledge by the deadline — managers are CC\'d on every notice.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-payv1', consumerId: null, author: 'Rita Singh', at: DT(-20, 15),
        text: 'Reminder: high-risk campaign — the 90-day notice policy applies. No extensions past retire date without approver sign-off.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-payv1', consumerId: byCaller('svc-reporting'), author: 'Linh Tran', at: DT(-6, 11),
        text: 'Nightly job is the only caller. @Hanh Pham is a 2-day extension acceptable if we hit snags?' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-payv1', consumerId: byCaller('svc-reporting'), author: 'Hanh Pham', at: DT(-6, 14),
        text: 'File an extension request with a new date and I\'ll review — don\'t sit on it.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-libhttp', consumerId: byCaller('svc-batch-ml'), author: 'Dan Wu', at: DT(-1, 10),
        text: 'We dispute this one — the LB probes hit every service. Checking with net-eng for a caller exclusion filter.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-libhttp', consumerId: null, author: 'Hanh Pham', at: DT(-3, 12),
        text: 'Announced. 41 consumers is a lot — please acknowledge early so we can plan the rollout waves.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-search', consumerId: null, author: 'Jordan Fox', at: DT(-4, 16),
        text: 'Cooldown day 4/7. Watch for traffic regression — last deprecation bounced back at day 6.' },
      { id: 'cm-' + (++cmid), campaignId: 'cmp-reports', consumerId: null, author: 'Hanh Pham', at: DT(-1, 8),
        text: 'Heads up: gateway-logs is degraded so the production signal is failing. Gate stays closed until it recovers — that is working as intended.' },
    ];

    /* ---------------- audit ---------------- */
    let aid = 0;
    function au(at, actor, action, campaignId, before, after, note, consumerId) {
      return { id: 'au-' + (++aid), at, actor, action, campaignId, consumerId: consumerId || null,
        before: before || '', after: after || '', note: note || '' };
    }
    const audit = [
      au(DT(-62), 'Hanh Pham', 'campaign.created', 'cmp-payv1', '', 'Draft'),
      au(DT(-45, 9), 'Hanh Pham', 'campaign.submitted', 'cmp-payv1', 'Draft', 'In review'),
      au(DT(-45, 10), 'David Kim', 'campaign.approved_announced', 'cmp-payv1', 'In review', 'Announced', '20 consumers notified'),
      au(DT(-44), 'system', 'signal.run', 'cmp-payv1', '', '', 'sig-p1 healthy — 20 callers detected', null),
      au(DT(-30), 'Sofia Ortiz', 'consumer.acknowledged', 'cmp-payv1', 'Notified', 'Acknowledged', '', byCaller('svc-pay-dash')),
      au(DT(-14), 'system', 'consumer.verified', 'cmp-payv1', 'Pending verification', 'Migrated', 'usage = 0 for 14d window', byCaller('svc-web-01')),
      au(DT(-3), 'Alex Moreau', 'consumer.extension_requested', 'cmp-payv1', 'Acknowledged', 'Extension requested', 'new date ' + D(24), byCaller('svc-promo-ext')),
      au(DT(-2), 'Hanh Pham', 'consumer.extension_approved', 'cmp-payv1', 'Extension requested', 'Extension approved', 'until ' + D(24), byCaller('svc-promo-ext')),
      au(DT(-10), 'Hanh Pham', 'campaign.created', 'cmp-libhttp', '', 'Draft'),
      au(DT(-3, 9), 'David Kim', 'campaign.approved_announced', 'cmp-libhttp', 'In review', 'Announced', '39 consumers notified, 2 unowned'),
      au(DT(-1), 'Alex Moreau', 'consumer.extension_requested', 'cmp-libhttp', 'Acknowledged', 'Extension requested', 'new date ' + D(60), byCaller('svc-web-11')),
      au(DT(-1), 'Dan Wu', 'consumer.disputed', 'cmp-libhttp', 'Notified', 'Disputed', 'false match — LB probes', byCaller('svc-batch-ml')),
      au(DT(-80), 'David Kim', 'campaign.approved_announced', 'cmp-search', 'In review', 'Announced', '6 consumers notified'),
      au(DT(-6), 'Sam Katz', 'retirement.requested', 'cmp-search', '', '', 'gate open — all conditions met'),
      au(DT(-5), 'David Kim', 'retirement.approved', 'cmp-search', 'pending', 'approved', 'Owner Approver'),
      au(DT(-4), 'Jordan Fox', 'retirement.approved', 'cmp-search', 'pending', 'approved', 'SRE reviewer'),
      au(DT(-4, 30), 'system', 'campaign.cooldown_started', 'cmp-search', 'Ready to retire', 'Retiring', '7-day cooldown'),
      au(DT(-20), 'system', 'campaign.gate_opened', 'cmp-auth', 'Migrating', 'Ready to retire', 'all conditions green'),
      au(DT(-27), 'David Kim', 'retirement.approved', 'cmp-billing', 'pending', 'approved'),
      au(DT(-18), 'system', 'campaign.retired', 'cmp-billing', 'Retiring', 'Retired', 'cooldown elapsed, usage still 0'),
      au(DT(-6), 'Hanh Pham', 'campaign.paused', 'cmp-geo', 'Migrating', 'Paused', 'ownership transfer'),
      au(DT(-1, 3), 'system', 'signal.failed', 'cmp-reports', 'healthy', 'failing', 'query timeout — source degraded'),
    ];

    /* ---------------- notifications ---------------- */
    let nid = 0;
    function notif(at, kind, audience, title, body, campaignId, consumerId, handledBy) {
      return { id: 'nt-' + (++nid), at, kind, audience, title, body,
        campaignId: campaignId || null, consumerId: consumerId || null, read: false,
        handledBy: handledBy || null };
    }
    const notifications = [
      notif(DT(-3, 10), 'announce', 'all', 'New deprecation: lib-http-client 2.x',
        'lib-http-client@2.x is deprecated. Your services appear in the caller list — acknowledge by ' + D(11) + '.', 'cmp-libhttp'),
      notif(DT(-1, 9), 'reassign', 'owner:cmp-libhttp', 'Reassignment requested: svc-mail',
        'Notifications asks to move this caller to Platform — mail pipeline moved last quarter.', 'cmp-libhttp', byCaller('svc-mail')),
      notif(DT(-1, 9), 'extension', 'owner:cmp-libhttp', 'Extension requested: svc-web-11',
        'Growth requests until ' + D(60) + ' (Black Friday freeze).', 'cmp-libhttp', byCaller('svc-web-11')),
      notif(DT(-1, 9), 'dispute', 'owner:cmp-libhttp', 'Dispute filed: svc-batch-ml',
        'Data Eng claims the traffic is LB health probes, not real calls.', 'cmp-libhttp', byCaller('svc-batch-ml')),
      notif(DT(-1, 3), 'signal', 'owner:cmp-reports', 'Signal failing: reports-export-svc',
        'gateway-logs query timed out. The retire gate is closed (fail-closed) until the signal recovers.', 'cmp-reports'),
      notif(DT(0, 8), 'reminder', 'team:data-eng', 'Reminder: Payments API v1',
        'svc-reporting still calls /v1/payments (~85 req/day). Migrate by ' + D(10) + '.', 'cmp-payv1'),
      notif(DT(0, 8), 'escalation', 'manager:data-eng', 'Overdue: reports-export-svc',
        'etl-legacy is unowned and past the migration deadline. The campaign gate stays closed.', 'cmp-reports'),
      notif(DT(-4, 30), 'gate', 'owner:cmp-search', 'Cooldown started: Search API /v2/query',
        'Both approvers signed off. Day 4/7 — retires ' + D(3) + ' if usage stays at 0.', 'cmp-search', null, 'samk'),
      notif(DT(-20), 'gate', 'owner:cmp-auth', 'Ready to retire: legacy-auth-svc',
        'All 8 consumers closed and usage is 0 for 14 days. The gate is open.', 'cmp-auth', null, 'hanh'),
    ];

    return {
      v: 3,
      clockOffset: 0,
      userId: 'hanh',
      theme: 'light',
      teams, users, catalog, dataSources, policies, knownChannels,
      campaigns, signals, consumers, comments, audit, notifications,
    };
  };

  // export date helpers for other files
  DCM.dateutil = { day, D, DT };
})();
