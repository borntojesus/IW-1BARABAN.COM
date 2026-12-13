import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { apex, generate, www } from './pages-bundle.mjs';
import { account, project, subdomain, zone, run } from './pages-run.mjs';

const confirm = `--confirm=${apex}`;
const fakeMint = 'fake-personal-mint-not-a-real-token';
const fakePages = 'fake-pages-token-not-a-real-token';
const id = 'a'.repeat(32);
const rulesetId = 'b'.repeat(32);
const ruleId = 'c'.repeat(32);
const old = { [apex]: 'apex-loadbalancer.netlify.com', [www]: '1baraban.netlify.app' };

function fixture({ exists = false, failAfterSwitch = false, badToken = false } = {}) {
  const record = (type, name, content, number, extra = {}) => ({ id: `${number}`.repeat(32), type, name, content, ttl: 1, proxied: false, ...extra });
  const baseline = [record('CNAME', apex, old[apex], 1), record('CNAME', www, old[www], 2),
    record('MX', apex, 'aspmx1.migadu.com', 3, { priority: 10 }), record('MX', apex, 'aspmx2.migadu.com', 4, { priority: 20 }),
    record('TXT', apex, 'mock-mail-verification', 5)];
  let records = structuredClone(baseline), p = exists, token, bundle, snapshot, ruleset = null;
  const domains = new Set(), actions = [], logs = [];
  const accounts = `/accounts/${account}`;
  const pages = `${accounts}/pages/projects`;
  const routes = `${pages}/${project}`;
  const tokens = `${accounts}/tokens`;
  const dns = `/zones/${zone}/dns_records`;
  const rulesets = `/zones/${zone}/rulesets`;
  const action = (method, p) => actions.push(`${method} ${p}`);
  const json = (result, status = 200, code) => new Response(JSON.stringify({ success: status < 400, result, errors: code ? [{ code }] : [] }), { status });
  const fakeOP = (args) => {
    assert.deepEqual(args.slice(3, 7), ['--account', 'my.1password.eu', '--vault', 'Personal']);
    return { status: 0, stdout: JSON.stringify({ value: fakeMint }) };
  };
  const fakeFetch = async (raw, init) => {
    const u = new URL(raw);
    let path = u.pathname;
    if (u.hostname !== 'api.cloudflare.com') {
      assert(['preview.' + subdomain, subdomain, apex, www].includes(u.hostname), `Unexpected egress: ${u.hostname}`);
      assert.equal(init.redirect, 'manual');
      const preview = u.hostname.startsWith('preview.');
      const switched = records.find((r) => r.type === 'CNAME' && r.name === apex)?.content === subdomain;
      const headers = new Headers(u.hostname === apex || u.hostname === www ? switched ? { 'cf-ray': 'fake' } : { 'x-nf-request-id': 'fake' } : {});
      if (u.hostname === www) {
        assert(!switched || ruleset?.rules?.length === 1);
        headers.set('Location', `https://${apex}${path}${u.search}`);
        return new Response(null, { status: 301, headers });
      }
      if (u.hostname === apex && switched && failAfterSwitch) return new Response('bad', { status: 503 });
      if (u.hostname === apex && !switched) return new Response('netlify', { headers });
      if (preview || path === '/ask') headers.set('X-Robots-Tag', 'noindex, nofollow');
      if (bundle.redirects[path]) {
        headers.set('Location', bundle.redirects[path]);
        return new Response(null, { status: 302, headers });
      }
      if (bundle.permanent?.[path]) {
        headers.set('Location', bundle.permanent[path]);
        return new Response(null, { status: 301, headers });
      }
      const file = path === '/' ? 'index.html' : /\.[^/]+$/.test(path) ? path.slice(1) : `${path.slice(1)}.html`;
      let bytes;
      try { bytes = readFileSync(join(bundle.dir, file)); } catch { return new Response(readFileSync(join(bundle.dir, '404.html')), { status: 404, headers }); }
      if (file.endsWith('.css')) headers.set('Content-Type', 'text/css');
      return new Response(bytes, { headers });
    }

    path = path.replace(/^\/client\/v4/, '');
    const { method } = init;
    const body = init.body ? JSON.parse(init.body) : undefined;
    action(method, path);
    const mintRequired = path.startsWith(tokens) && !path.endsWith('/verify');
    assert.equal(init.headers.Authorization, `Bearer ${mintRequired ? fakeMint : fakePages}`);
    if (path === tokens && method === 'POST') {
      token = { ...body, id, status: 'active' };
      return json({ ...token, value: fakePages });
    }
    if (path === `${tokens}/${id}` && method === 'GET') return json(badToken ? { ...token, policies: [] } : token);
    if (path === `${tokens}/${id}` && method === 'DELETE') return json({ id });
    if (path === `${tokens}/verify`) return json({ id, status: 'active' });
    if (path === pages && method === 'POST') {
      assert(!p);
      assert.deepEqual(body, { name: project, production_branch: 'main' });
      p = true;
      return json({ name: project });
    }
    if (path === routes) return p ? json({ name: project, subdomain, production_branch: 'main', domains: [subdomain, ...domains] }) : json({}, 404, 8000007);
    if (path === `${routes}/domains`) {
      if (method === 'GET') return json([...domains].map((name) => ({ name })));
      assert(snapshot && method === 'POST' && Object.hasOwn(old, body.name));
      domains.add(body.name);
      return json({ name: body.name });
    }
    if (path.startsWith(`${routes}/domains/`)) {
      const host = path.split('/').at(-1);
      assert(domains.has(host));
      if (method === 'DELETE') {
        domains.delete(host);
        records = records.filter((r) => !(r.name === host && r.type === 'CNAME' && r.content === subdomain));
      }
      return json({ name: host, status: 'active' });
    }
    if (path === dns && method === 'GET') return json(records.filter((r) => r.name === u.searchParams.get('name.exact')));
    if (path === dns && method === 'POST') {
      assert.equal(body.type, 'CNAME');
      records.push({ ...body, id: baseline.find((r) => r.name === body.name && r.type === 'CNAME').id });
      return json(records.at(-1));
    }
    if (path.startsWith(`${dns}/`) && method === 'PATCH') {
      const r = records.find((r) => r.id === path.split('/').at(-1));
      assert(r?.type === 'CNAME');
      return json(Object.assign(r, body));
    }
    if (path.includes('/entrypoint')) return ruleset ? json(ruleset) : json({}, 404, 10003);
    if (path === rulesets && method === 'POST') {
      assert.equal(body.rules[0].action_parameters.from_value.preserve_query_string, true);
      assert.match(body.rules[0].expression, /not starts_with\(http\.request\.uri\.path, "\/\.well-known\/"\)/);
      ruleset = { ...body, id: rulesetId, rules: body.rules.map((r) => ({ ...r, id: ruleId })) };
      return json(ruleset);
    }
    if (path === `${rulesets}/${rulesetId}/rules/${ruleId}` && method === 'DELETE') {
      ruleset.rules = [];
      return json(ruleset);
    }
    assert.fail(`Unexpected mocked fetch: ${method} ${path}`);
  };
  const config = {
    op: fakeOP, fetcher: fakeFetch, sleep: async () => {},
    build: (preview) => bundle = generate(preview),
    deploy: (dir, branch, key) => {
      assert.equal(dir, bundle.dir);
      assert.equal(key, fakePages);
      assert.equal(branch, readdirSync(dir).includes('_worker.js') ? 'preview' : 'main');
      action('DEPLOY', branch);
    },
    save: (value) => { assert(!snapshot); snapshot = structuredClone(value); },
    load: () => structuredClone(snapshot), audit: (value) => logs.push(value),
  };
  return { config, actions, logs, state: () => ({ records: records.toSorted((a, b) => a.id.localeCompare(b.id)), baseline, domains, ruleset, token, snapshot }) };
}

test('preview creates direct-upload main project but deploys only preview with Pages Write', async () => {
  const f = fixture();
  await run('preview', f.config);
  assert(f.actions.includes('DEPLOY preview') && !f.actions.includes('DEPLOY main'));
  assert(!f.actions.some((a) => a.includes('/zones/') || a.includes('/domains')));
  assert.equal(f.state().token.policies.length, 1);
  assert.equal(f.state().token.policies[0].permission_groups.length, 1);
  assert(f.actions.at(-1).endsWith(id));
  assert(!JSON.stringify(f.logs).includes(fakePages));
});

test('existing project reused; wrong token scope aborts before deployment', async () => {
  const f = fixture({ exists: true });
  await run('preview', f.config);
  assert(!f.actions.includes(`POST /accounts/${account}/pages/projects`));
  const bad = fixture({ exists: true, badToken: true });
  await assert.rejects(run('preview', bad.config), /policy count/);
  assert(!bad.actions.some((a) => a.startsWith('DEPLOY')));
  assert(bad.actions.at(-1).endsWith(id));
});

test('prod gates on explicit confirmation; saves two old CNAMEs, redirects www, rollback restores Netlify and mail', async () => {
  const f = fixture({ exists: true });
  await assert.rejects(run('prod', f.config), /authorization/);
  assert.deepEqual(f.actions, []);
  await run('prod', { ...f.config, confirm });
  assert.equal(f.state().domains.size, 2);
  assert(f.actions.includes('DEPLOY main'));
  assert.equal(f.state().snapshot.previous[apex].web.content, old[apex]);
  assert.deepEqual(f.state().records.filter((r) => r.type === 'CNAME').map((r) => r.content), [subdomain, subdomain]);
  await run('rollback', { ...f.config, confirm });
  assert.deepEqual(f.state().records, f.state().baseline);
  assert.equal(f.state().domains.size, 0);
  assert.deepEqual(f.state().ruleset.rules, []);
});

test('deploy after cutover ships main with Pages Write only and touches no DNS or domains', async () => {
  const before = fixture({ exists: true });
  await assert.rejects(run('deploy', before.config), /authorization/);
  await assert.rejects(run('deploy', { ...before.config, confirm }), /completed cutover/);
  assert(!before.actions.some((a) => a.startsWith('DEPLOY')));
  const f = fixture({ exists: true });
  await run('prod', { ...f.config, confirm });
  const records = structuredClone(f.state().records);
  const from = f.actions.length;
  await run('deploy', { ...f.config, confirm });
  const actions = f.actions.slice(from);
  assert(actions.includes('DEPLOY main'));
  assert(!actions.some((a) => a.includes('/zones/') || (a.includes('/domains') && !a.startsWith('GET'))));
  assert.equal(f.state().token.policies.length, 1);
  assert.deepEqual(f.state().records, records);
  assert(f.logs.some((e) => e.step === 'live smoke passed'));
});

test('served production failure after DNS change waits, then stops without automatic rollback', async () => {
  const f = fixture({ exists: true, failAfterSwitch: true });
  await assert.rejects(run('prod', { ...f.config, confirm }), /expected 200/);
  assert.notDeepEqual(f.state().records, f.state().baseline);
  assert.equal(f.state().domains.size, 2);
  assert(f.logs.some((e) => e.step === 'production smoke not passing yet; no automatic rollback'));
  assert(!f.logs.some((e) => e.step === 'cutover aborted; restoring Netlify'));
  await run('rollback', { ...f.config, confirm });
  assert.deepEqual(f.state().records, f.state().baseline);
  assert.equal(f.state().domains.size, 0);
});