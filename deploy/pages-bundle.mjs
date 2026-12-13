import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const apex = '1baraban.com';
export const www = `www.${apex}`;
const root = fileURLToPath(new URL('../', import.meta.url));
export const scratch = join(root, '.context');
const product = join(root, 'web/dist');
const exclude = /(?:^|\/)(?:200\.html|nitro\.json|\.DS_Store)$|\.(?:br|gz)$/;
const robotsMeta = /<meta\b[^>]*\bname=["']robots["'][^>]*>/gi;
const askMeta = '<meta name="robots" content="noindex, nofollow">';
const siteNoindex = 'noindex, nofollow';

function files(dir, path = '') {
  return readdirSync(join(dir, path), { withFileTypes: true }).flatMap((entry) => {
    const name = join(path, entry.name);
    if (entry.isDirectory()) return files(dir, name);
    assert(entry.isFile(), `Not a regular file: ${name}`);
    return [name];
  });
}

export function urls(xml) {
  return [...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(([, value]) => {
    const u = new URL(value.trim().replaceAll('&amp;', '&'));
    assert.equal(u.origin, `https://${apex}`);
    assert(!u.search && !u.hash);
    return u.pathname;
  });
}

export function generate(preview = false) {
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, preview ? '1b-preview-' : '1b-production-'));
  const paths = new Set();
  // Two kinds of rules: /go/<slug> 302s to partners, and internal 301s for removed pages
  // (web/public/_redirects), e.g. /reviews/stake -> /online-casinos.
  const rules = [];
  const moved = [];
  for (const line of readFileSync(join(product, '_redirects'), 'utf8').trim().split('\n')) {
    if (!line.trim()) continue;
    const [from, target, status, ...extra] = line.trim().split(/\s+/);
    assert(!extra.length && line.length <= 1000, line);
    if (status === '301') {
      assert(/^\/[a-z0-9/-]+$/.test(from) && /^\/[a-z0-9/-]*$/.test(target), line);
      moved.push([from, target]);
      continue;
    }
    assert(/^\/go\/[a-z0-9-]+$/.test(from) && status === '302', line);
    const url = new URL(target);
    assert(url.protocol === 'https:' && url.hostname !== apex && !url.username && !url.password);
    rules.push([from, target]);
  }
  const all = [...rules, ...moved];
  assert(rules.length > 0 && all.length <= 2000 && new Set(all.map(([p]) => p)).size === all.length);
  const redirects = Object.fromEntries(rules);
  const permanent = Object.fromEntries(moved);
  const write = (path, data) => {
    assert(!paths.has(path), `Duplicate asset: ${path}`);
    paths.add(path);
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), data, { flag: 'wx' });
  };

  for (const path of files(product).sort()) {
    if (exclude.test(path)) continue;
    assert(!/(^|\/)(?:\.|_worker\.js$|_routes\.json$|functions\/|api\/)/.test(path), `Unexpected runtime/internal asset: ${path}`);
    if (preview && path === '_redirects') continue;
    let content = readFileSync(join(product, path));
    if (path.endsWith('.html')) {
      content = content.toString();
      for (const target of Object.values(redirects)) assert(!content.includes(`href="${target}"`), `Direct affiliate link in ${path}`);
      if (path === 'ask/index.html' || preview) {
        content = content.replace(robotsMeta, '').replace('</head>', `${askMeta}</head>`);
      }
      if (preview) {
        content = content
          .replace(/<script\b[^>]*data-hid="gtm"[^>]*>[\s\S]*?<\/script>/g, '')
          .replace(/<noscript\b[^>]*data-hid="gtm-noscript"[^>]*>[\s\S]*?<\/noscript>/g, '')
          .replace(/<link\b[^>]*rel="preconnect"[^>]*href="https:\/\/1baraban\.com"[^>]*>/g, '');
        assert(!/googletagmanager\.com/.test(content), `GTM still in ${path}`);
      } else if (path !== 'ask/index.html') {
        for (const tag of content.match(robotsMeta) ?? []) assert(!/\bnoindex\b/i.test(tag), `Unintended noindex in ${path}`);
      }
    } else if (path === 'sitemap.xml') {
      content = content.toString().replace(/<url>\s*<loc>https:\/\/1baraban\.com\/ask\/?<\/loc>[^]*?<\/url>/, '');
      assert(!urls(content).includes('/ask'));
    } else if (path === '_headers') {
      content = content.toString();
      assert(!/^\s*x-robots-tag:/mi.test(content));
      content += `\n/ask\n  X-Robots-Tag: ${siteNoindex}\n`;
    } else if (path === 'robots.txt' && preview) {
      // Let crawlers see the noindex header; don't point them to any sitemap.
      content = 'User-agent: *\nAllow: /\n';
    }
    // Pages prefers /about/ for about/index.html. A flat HTML asset preserves the
    // live /about URL while still leaving about/_payload.json where Nuxt wants it.
    write(path.replace(/\/index\.html$/, '.html'), content);
  }

  if (preview) {
    // Pages evaluates _redirects before _headers. Catch those responses in a
    // preview-only Worker so the same 302 also carries the noindex header.
    write('_worker.js', `const redirects = ${JSON.stringify(redirects)};
export default { async fetch(request, env) {
  const path = new URL(request.url).pathname;
  const target = Object.hasOwn(redirects, path) && redirects[path];
  const response = target ? Response.redirect(target, 302) : await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', '${siteNoindex}');
  headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'none'; form-action 'none'; base-uri 'none'");
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
} };
`);
  }
  for (const required of ['index.html', '404.html', 'ask.html', '_headers', 'sitemap.xml', 'robots.txt']) assert(paths.has(required), required);
  const sitemap = urls(readFileSync(join(dir, 'sitemap.xml'), 'utf8'));
  assert(sitemap.length && sitemap.includes('/') && !sitemap.includes('/ask'));
  for (const path of sitemap) assert(paths.has(path === '/' ? 'index.html' : `${path.slice(1)}.html`), path);
  const digest = createHash('sha256');
  let maxBytes = 0;
  for (const path of [...paths].sort()) {
    const bytes = readFileSync(join(dir, path));
    maxBytes = Math.max(maxBytes, bytes.length);
    digest.update(`${path}\0${bytes.length}\0`).update(bytes);
  }
  assert(paths.size < 20_000 && maxBytes <= 25 * 1024 * 1024);
  return { dir, sitemap, redirects, permanent, files: paths.size, maxBytes, dynamic: 0, digest: digest.digest('hex') };
}

export async function smoke(base, bundle, { preview = false, live = false, fetcher = fetch } = {}) {
  const get = async (path, status) => {
    const r = await fetcher(base + path, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    assert.equal(r.status, status, `${base}${path}: expected ${status}`);
    const x = r.headers.get('x-robots-tag');
    if (preview || path === '/ask') assert.match(x ?? '', /\bnoindex\b/i, `${path}: X-Robots-Tag`);
    else assert(!/\bnoindex\b/i.test(x ?? ''), `${path}: unexpected X-Robots-Tag`);
    if (live) assert(r.headers.has('cf-ray') && !r.headers.has('x-nf-request-id'), `${path}: not served by Cloudflare`);
    return r;
  };
  const checked = await Promise.all(bundle.sitemap.map(async (path) => {
    const content = await (await get(path, 200)).text();
    assert(content.includes(`<link rel="canonical" href="https://${apex}${path}">`), `${path}: canonical`);
    if (preview) assert(!content.includes('googletagmanager.com'), `${path}: GTM`);
    // "Visit …" buttons must go through /go/*, never straight to a partner.
    for (const target of Object.values(bundle.redirects)) assert(!content.includes(`href="${target}"`), `${path}: direct affiliate link`);
    const review = path.match(/^\/reviews\/([a-z0-9-]+)$/)?.[1];
    if (review && bundle.redirects[`/go/${review}`]) assert(content.includes(`href="/go/${review}"`), `${path}: /go/ button`);
    return content;
  }));
  const ask = await (await get('/ask', 200)).text();
  assert(ask.includes(askMeta) && ask.includes('responses come from the local mock dataset'));
  const css = checked[0].match(/href="(\/_nuxt\/[^" ]+\.css)"/)?.[1];
  assert(css);
  assert.match((await get(css, 200)).headers.get('content-type') ?? '', /text\/css/);
  const robots = await (await get('/robots.txt', 200)).text();
  if (preview) assert(!/sitemap:/i.test(robots));
  else assert(robots.includes('Disallow: /go/') && robots.includes(`Sitemap: https://${apex}/sitemap.xml`));
  assert.deepEqual(urls(await (await get('/sitemap.xml', 200)).text()), bundle.sitemap);
  for (const [path, target] of Object.entries(bundle.redirects)) {
    const r = await get(path, 302); // Never follow partners.
    assert.equal(r.headers.get('location'), target, path);
    await r.body?.cancel();
  }
  for (const [path, target] of Object.entries(bundle.permanent ?? {})) {
    const r = await get(path, 301);
    assert.equal(new URL(r.headers.get('location') ?? '', base).pathname, target, path);
    await r.body?.cancel();
  }
  for (const path of ['/__pages_missing__', '/reviews/__pages_missing__', '/go/__pages_missing__']) {
    assert.equal(await (await get(path, 404)).text(), readFileSync(join(bundle.dir, '404.html'), 'utf8'), path);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(generate(process.argv[2] === 'preview')));
}