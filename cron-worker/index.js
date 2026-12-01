// GhostSlot background timer: Cloudflare Pages cannot run scheduled jobs, so this tiny Worker
// pings the site's throttled /api/internal/tick endpoint every minute. That advances offers whose
// time ran out and sends already-consented alerts, even when nobody has a GhostSlot page open.
export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(tick(env));
  },
  // No public URL (workers_dev is off); this only answers if a route is added later. It never triggers work.
  async fetch() {
    return new Response('GhostSlot background timer. Runs every minute.', { headers: { 'content-type': 'text/plain' } });
  },
};

async function tick(env) {
  const target = (env.GHOSTSLOT_URL || 'https://getghostslot.pages.dev').replace(/\/$/, '') + '/api/internal/tick';
  const response = await fetch(target, { method: 'POST', headers: { 'content-type': 'application/json', ...(env.TICK_SECRET ? { 'x-ghostslot-tick': env.TICK_SECRET } : {}) }, body: '{}' });
  if (!response.ok) throw new Error('GhostSlot tick failed: ' + response.status);
}
