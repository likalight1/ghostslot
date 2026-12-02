// Read-only checks against a deployed GhostSlot. Changes no data; safe to run any time.
// Usage: node scripts/smoke-live.mjs [https://getghostslot.pages.dev]
import assert from 'node:assert/strict';
const base = (process.argv[2] || 'https://getghostslot.pages.dev').replace(/\/$/, '');
const get = (path, init) => fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(20000), ...init });
const checks = [
  ['home page', async () => assert.equal((await get('/')).status, 200)],
  ['privacy notice', async () => assert.equal((await get('/privacy')).status, 200)],
  ['robots.txt keeps private pages out', async () => assert.match(await (await get('/robots.txt')).text(), /Disallow: \/offer/)],
  ['demo video', async () => { const r = await get('/GhostSlot-demo.mp4', { method: 'HEAD' }); assert.equal(r.status, 200); assert.match(r.headers.get('content-type') || '', /video/); }],
  ['config endpoint', async () => { const c = await (await get('/api/config')).json(); assert.equal(typeof c.stripe, 'boolean'); }],
  ['signed-out dashboard state is refused', async () => assert.equal((await get('/api/state')).status, 401)],
  ['background tick needs its secret', async () => assert.equal((await get('/api/internal/tick', { method: 'POST', body: '{}' })).status, 401)],
  ['local secrets are not served', async () => assert.equal((await get('/.dev.vars')).status, 404)],
  ['security headers', async () => { const h = (await get('/dashboard')).headers; assert.equal(h.get('x-frame-options'), 'DENY'); assert.equal(h.get('x-content-type-options'), 'nosniff'); assert.match(h.get('x-robots-tag') || '', /noindex/); }],
  ['unknown calendar address is 404', async () => assert.equal((await get('/api/calendar?token=' + 'a'.repeat(48))).status, 404)],
];
let failed = 0;
for (const [name, run] of checks) { try { await run(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.split('\n')[0]); } }
console.log(failed ? `${failed} check(s) failed on ${base}` : `All ${checks.length} live checks passed on ${base}`);
process.exit(failed ? 1 : 0);
