// Prints the server errors GhostSlot recorded in the last 7 days (redacted: no keys, no emails).
// Usage: node scripts/recent-errors.mjs [--database-name ghostslot-db] [--local]
import { execFileSync } from 'node:child_process';
const args = process.argv.slice(2);
const name = args.includes('--database-name') ? args[args.indexOf('--database-name') + 1] : 'ghostslot-db';
const where = args.includes('--local') ? '--local' : '--remote';
const out = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', name, where, '--json', '--command',
  "SELECT value, at FROM worker_state WHERE key LIKE 'err:%' ORDER BY at DESC LIMIT 50"], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const rows = JSON.parse(out)[0]?.results || [];
if (!rows.length) console.log('No server errors recorded in the last 7 days.');
for (const r of rows) { const e = JSON.parse(r.value); console.log(new Date(r.at).toISOString(), e.method, e.path, '-', e.message); }
