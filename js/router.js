/* Hash router — parses '#/path?query' and matches view functions. */
(function () {
  const DCM = (window.DCM = window.DCM || {});

  function parse() {
    const raw = (location.hash || '#/campaigns').replace(/^#/, '');
    const [path, qs] = raw.split('?');
    const query = {};
    (qs || '').split('&').forEach(kv => {
      if (!kv) return;
      const [k, v] = kv.split('=');
      query[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return { path, parts: path.split('/').filter(Boolean), query };
  }

  function match() {
    const p = parse();
    const [a, b, c] = p.parts;
    if (!a) return { name: 'campaigns', params: { query: p.query } };
    if (a === 'campaigns' && !b) return { name: 'campaigns', params: { query: p.query } };
    if (a === 'campaigns' && b === 'new') return { name: 'wizard', params: { query: p.query } };
    if (a === 'campaigns' && b && c === 'retire') return { name: 'retire', params: { id: b, query: p.query } };
    if (a === 'campaigns' && b && c === 'notifications') return { name: 'notify', params: { id: b, query: p.query } };
    if (a === 'campaigns' && b && c === 'settings') return { name: 'settings', params: { id: b, query: p.query } };
    if (a === 'campaigns' && b) return { name: 'campaign', params: { id: b, query: p.query } };
    if (a === 'consumers' && b) return { name: 'consumer', params: { id: b, query: p.query } };
    if (a === 'my-team') return { name: 'myteam', params: { query: p.query } };
    if (a === 'unowned') return { name: 'unowned', params: { query: p.query } };
    if (a === 'approvals') return { name: 'approvals', params: { query: p.query } };
    if (a === 'audit') return { name: 'audit', params: { query: p.query } };
    if (a === 'admin') return { name: 'admin', params: { query: p.query } };
    return { name: 'campaigns', params: { query: {} } };
  }

  DCM.router = {
    parse, match,
    go(h) { location.hash = h; },
    navFor(name) {
      if (name === 'campaign' || name === 'wizard' || name === 'retire' || name === 'notify' || name === 'settings' || name === 'campaigns') return 'campaigns';
      if (name === 'consumer') return 'campaigns';
      if (name === 'myteam') return 'myteam';
      return name;
    },
  };
})();
