import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHmac } from 'node:crypto';
import ts from 'typescript';

// Execute the actual handler against SQLite and a fake Stripe HTTP transport.
// No Stripe account, credentials, or network traffic is used by these tests.
const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const compile = (source) => ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const moduleUrl = (code) => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
const modelUrl = moduleUrl(compile(await readFile(new URL('lib/model.ts', root), 'utf8')));
const code = compile(await readFile(new URL('lib/server.ts', root), 'utf8'))
  .replace("from './model'", `from '${modelUrl}'`)
  .replace("from 'stripe'", `from '${pathToFileURL(require.resolve('stripe')).href}'`);
const { handle } = await import(moduleUrl(code));
const { summary } = await import(modelUrl);
const searchUrl = moduleUrl(compile(await readFile(new URL('lib/search.ts', root), 'utf8')).replace("from './model'", `from '${modelUrl}'`));
const { interpretSearch, sampleFeed } = await import(searchUrl);
const sqlite = new DatabaseSync(':memory:');
for (const file of (await readdir(new URL('drizzle/', root))).filter(x => x.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('drizzle/' + file, root), 'utf8'));
}
function statement(sql, args = []) {
  const stmt = sqlite.prepare(sql);
  return {
    bind: (...values) => statement(sql, values),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({ results: stmt.all(...args) }),
    run: async () => ({ meta: { changes: Number(stmt.run(...args).changes) } }),
  };
}
const env = {
  DB: { prepare: statement, batch: async statements => Promise.all(statements.map(x => x.run())) },
  STRIPE_SECRET_KEY: 'sk_test_fixture_only',
  STRIPE_WEBHOOK_SECRET: 'whsec_fixture_only',
  STRIPE_CONNECTED_ACCOUNT_ID: 'acct_fixture',
};
let cookie = '';
async function api(path, body, overrides = {}) {
  const response = await handle(new Request('https://ghostslot.example/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', cookie, Origin: 'https://ghostslot.example' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { ...env, ...overrides });
  if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
  return { status: response.status, data: await response.json() };
}
const sessions = new Map();
let checkoutForm, refundForm, failCreate = false;
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const path = new URL(String(url)).pathname;
  const form = new URLSearchParams(options.body);
  if (path === '/v1/checkout/sessions' && options.method === 'POST') {
    if (failCreate) return Response.json({ error: { message: 'Fixture invalid request', type: 'invalid_request_error' } }, { status: 400 });
    checkoutForm = form;
    const session = {
      id: 'cs_test_' + (sessions.size + 1), object: 'checkout.session', livemode: false,
      status: 'open', payment_status: 'unpaid', currency: 'sgd',
      amount_total: Number(form.get('line_items[0][price_data][unit_amount]')),
      metadata: Object.fromEntries(['ghostslot_demo', 'slot_id', 'hold_id'].map(k => [k, form.get(`metadata[${k}]`)])),
      url: 'https://checkout.stripe.com/fixture', payment_intent: 'pi_fixture_' + (sessions.size + 1),
    };
    sessions.set(session.id, session);
    return Response.json(session);
  }
  if (path.startsWith('/v1/checkout/sessions/')) {
    const parts = path.split('/');
    const session = sessions.get(parts[4]);
    assert.ok(session, 'request uses known Checkout ID');
    if (parts[5] === 'expire') session.status = 'expired';
    return Response.json(session);
  }
  if (path === '/v1/refunds') {
    refundForm = form;
    return Response.json({ id: 're_fixture', object: 'refund', status: 'succeeded' });
  }
  throw new Error('Unexpected network request: ' + path);
};
async function sendEvent(event, valid = true) {
  const body = JSON.stringify(event);
  const timestamp = Math.floor(Date.now() / 1000);
  const hash = createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
  const response = await handle(new Request('https://ghostslot.example/api/webhook', {
    method: 'POST', body, headers: { 'stripe-signature': `t=${timestamp},v1=${valid ? hash : 'invalid'}` },
  }), env);
  return { status: response.status, data: await response.json() };
}
try {
  const initial = (await api('state')).data;
  const slot = initial.slots[0], request = initial.requests[0];
  assert.equal((await api('release', { slotId: slot.id, price: 8000 })).status, 200);
  const booking = { slotId: slot.id, requestId: request.id };
  assert.equal((await api('checkout', booking, { STRIPE_SECRET_KEY: 'sk_live_rejected' })).status, 503);
  assert.equal((await api('checkout', booking)).status, 200);
  assert.equal(checkoutForm.get('allowed_payment_method_types[0]'), 'card');
  assert.equal(checkoutForm.get('payment_intent_data[application_fee_amount]'), '800');
  assert.equal(checkoutForm.get('payment_intent_data[transfer_data][destination]'), 'acct_fixture');
  assert.equal((await api('checkout', booking)).status, 409);
  const session = sessions.get('cs_test_1');
  session.payment_status = 'paid'; session.status = 'complete';
  session.amount_total = 1;
  assert.equal((await api('verify', { sessionId: session.id })).data.slots[0].status, 'holding');
  session.amount_total = 8000;
  const event = { id: 'evt_fixture', object: 'event', livemode: false, type: 'checkout.session.completed', data: { object: session } };
  assert.equal((await sendEvent(event, false)).status, 400);
  assert.equal((await sendEvent(event)).status, 200);
  assert.equal((await sendEvent(event)).data.duplicate, true);
  assert.equal((await api('verify', { sessionId: session.id })).data.slots[0].status, 'paid');
  assert.equal(summary((await api('state')).data.slots).fees, 0);
  assert.equal((await api('refund', { slotId: slot.id })).data.slots[0].status, 'refunded');
  assert.equal(refundForm.get('reverse_transfer'), 'true');
  assert.equal(refundForm.get('refund_application_fee'), 'true');
  assert.equal((await api('refund', { slotId: slot.id })).status, 409);

  const fresh = (await api('reset', {})).data;
  const second = { slotId: fresh.slots[0].id, requestId: fresh.requests[0].id };
  await api('release', { slotId: second.slotId, price: 8000 });
  failCreate = true;
  assert.equal((await api('checkout', second)).status, 500);
  assert.equal((await api('state')).data.slots[0].status, 'released');
  failCreate = false;
  await api('checkout', second);
  assert.equal((await api('cancel-checkout', { slotId: second.slotId })).data.slots[0].status, 'released');
  await api('checkout', second);
  const finalSession = [...sessions.values()].at(-1);
  finalSession.payment_status = 'paid'; finalSession.status = 'complete';
  await api('verify', { sessionId: finalSession.id });
  const completed = await api('complete', { slotId: second.slotId });
  assert.equal(summary(completed.data.slots).fees, 800);
  assert.equal(summary(completed.data.slots).recovered, 8000);
  assert.equal((await api('complete', { slotId: second.slotId })).status, 409);
  const parsed=interpretSearch('Massage in Orchard tomorrow after 6pm under $100');
  assert.equal(parsed.filters.category,'Massage');assert.equal(parsed.filters.start,'18:00');assert.equal(parsed.filters.budget,10000);
  const imported=await api('import-feed',sampleFeed());
  assert.equal(imported.status,200);assert.equal(imported.data.slots.length,8);
  const importedAgain=await api('import-feed',sampleFeed());
  assert.equal(importedAgain.data.slots.length,8);
  const importedMassage=importedAgain.data.slots.find(x=>x.source==='booking_feed'&&x.category==='Massage');
  const matchingRequest=importedAgain.data.requests.find(x=>x.category==='Massage');
  sqlite.prepare('UPDATE slots SET checked_at=? WHERE id=?').run(Date.now()-16*60000,importedMassage.id);
  assert.equal((await api('simulate',{slotId:importedMassage.id,requestId:matchingRequest.id,outcome:'success'})).status,409);
  await api('import-feed',sampleFeed());
  assert.equal((await api('simulate',{slotId:importedMassage.id,requestId:matchingRequest.id,outcome:'success'})).status,200);
  const preserved=await api('import-feed',sampleFeed());
  assert.equal(preserved.data.slots.find(x=>x.id===importedMassage.id).status,'paid');
  assert.equal((await api('import-feed',{slots:[{key:'bad'}]})).status,400);
  // Public slot links grant booking access only, never merchant workspace access.
  {
  const publicCall=async(token,body,visitorCookie='',overrides={})=>{
    const response=await handle(new Request('https://ghostslot.example/api/claim?token='+token,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example',cookie:visitorCookie},body:body===undefined?undefined:JSON.stringify(body)}),{...env,...overrides});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
  };
  let fresh=await api('reset',{}),opening=fresh.data.slots[0];
  let shared=await api('release',{slotId:opening.id,price:8000});
  let token=shared.data.slots[0].share_token;
  assert.ok(token);assert.notEqual(token,opening.id);assert.equal((await publicCall('bad')).status,404);
  const publicState=await publicCall(token);assert.equal(publicState.status,200);
  for(const field of ['demo','customer','hold','payment','checkout','id'])assert.equal(publicState.data.slot[field],undefined);
  assert.equal((await publicCall(token,{action:'complete'})).status,400);
  assert.equal((await publicCall(token,{action:'simulate',name:'Jamie',accepted:false,expectedPrice:8000})).status,400);
  assert.match((await publicCall(token,{action:'decline',name:'Jamie',accepted:true,expectedPrice:8000})).data.notice,/declined/);
  assert.equal((await publicCall(token,{action:'simulate',name:'Jamie',accepted:true,expectedPrice:1})).status,409);
  const race=await Promise.all(['Jamie','Alex'].map(name=>publicCall(token,{action:'simulate',name,accepted:true,expectedPrice:8000,price:1})));
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  const winner=race.find(x=>x.status===200);assert.equal(winner.data.slot.price,8000);assert.equal(winner.data.ownBooking,true);
  assert.equal((await publicCall(token)).data.ownBooking,false);assert.equal((await publicCall(token,undefined,winner.cookie)).data.ownBooking,true);
  assert.equal((await api('state')).data.slots[0].status,'paid');await api('complete',{slotId:opening.id});
  assert.equal((await publicCall(token)).data.slot.status,'completed');
  assert.equal((await publicCall(token,{action:'simulate',name:'Late',accepted:true,expectedPrice:8000})).status,409);
  fresh=await api('reset',{});opening=fresh.data.slots[0];shared=await api('release',{slotId:opening.id,price:8000});token=shared.data.slots[0].share_token;
  failCreate=true;assert.equal((await publicCall(token,{action:'checkout',name:'Jamie',accepted:true,expectedPrice:8000})).status,500);failCreate=false;
  assert.equal((await publicCall(token)).data.slot.status,'released');
  const checkout=await publicCall(token,{action:'checkout',name:'Jamie',accepted:true,expectedPrice:8000});assert.equal(checkout.status,200);
  assert.match(checkoutForm.get('success_url'),/\/claim\?token=/);assert.equal(checkoutForm.get('line_items[0][price_data][unit_amount]'),'8000');
  assert.equal(checkoutForm.get('payment_intent_data[application_fee_amount]'),'800');
  assert.equal((await publicCall(token,{action:'cancel'})).status,403);
  const latest=[...sessions.values()].at(-1);latest.payment_status='paid';latest.status='complete';latest.amount_total=1;
  assert.equal((await publicCall(token,{action:'verify',sessionId:latest.id},checkout.cookie)).data.slot.status,'holding');
  latest.amount_total=8000;
  assert.equal((await publicCall(token,{action:'verify',sessionId:latest.id},checkout.cookie)).data.slot.status,'paid');
  await api('refund',{slotId:opening.id});assert.equal((await publicCall(token)).data.slot.status,'refunded');
  console.log('PASS: public slot-link isolation, privacy, independent visitors, atomic claim race, fixed server price, decline, Stripe return ownership, verification, failure rollback and refund.');
  }
  console.log('PASS: Stripe transport fixtures, atomic holds, amount verification, signed webhook replay, Connect fee/refund parameters, failure rollback, cancellation, completion accounting. Real Stripe credentials still required for an end-to-end Checkout test.');
} finally {
  globalThis.fetch = originalFetch;
  sqlite.close();
}
