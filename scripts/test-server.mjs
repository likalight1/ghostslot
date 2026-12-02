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
const whatsappUrl=moduleUrl(compile(await readFile(new URL('lib/whatsapp.ts',root),'utf8')));
const emailUrl=moduleUrl(compile(await readFile(new URL('lib/email.ts',root),'utf8')));
const notificationUrl=moduleUrl(compile(await readFile(new URL('lib/notifications.ts',root),'utf8')).replace("from './whatsapp'",`from '${whatsappUrl}'`));
const schedulerUrl=moduleUrl(compile(await readFile(new URL('lib/scheduler-auth.ts',root),'utf8')));
const code = compile(await readFile(new URL('lib/server.ts', root), 'utf8'))
  .replace("from './model'", `from '${modelUrl}'`)
  .replace("from './notifications'", `from '${notificationUrl}'`)
  .replace("from './email'", `from '${emailUrl}'`)
  .replace("from './scheduler-auth'", `from '${schedulerUrl}'`)
  .replace("from 'stripe'", `from '${pathToFileURL(require.resolve('stripe')).href}'`);
const { handle } = await import(moduleUrl(code));
const { summary } = await import(modelUrl);
const searchUrl = moduleUrl(compile(await readFile(new URL('lib/search.ts', root), 'utf8')).replace("from './model'", `from '${modelUrl}'`));
const { interpretSearch, sampleFeed } = await import(searchUrl);
const sqlite = new DatabaseSync(':memory:');
for (const file of (await readdir(new URL('drizzle/', root))).filter(x => x.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('drizzle/' + file, root), 'utf8'));
}
let beforeRun;
function statement(sql, args = []) {
  const stmt = sqlite.prepare(sql);
  return {
    bind: (...values) => statement(sql, values),
    first: async () => stmt.get(...args) ?? null,
    all: async () => ({ results: stmt.all(...args) }),
    run: async () => { if (beforeRun) await beforeRun(sql, args); return { meta: { changes: Number(stmt.run(...args).changes) } }; },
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
const refunds = new Map();
const refundResponses = new Map(), originalIntents = new Map();
const intentForms = [], intentKeys = [];
let failIntentResponse = false, failRefundResponse = false;
let checkoutForm, refundForm, failCreate = false, refundStatus = 'succeeded', refundLatestStatus, beforeRefundReturn;
const refundKeys = [];
const payoutForms = [];
const accounts = new Map(), accountForms = [], accountKeys = [], linkForms = [];
const accountObject = (id, extra = {}) => ({ id, object: 'account', livemode: false, details_submitted: false, charges_enabled: false, payouts_enabled: false, requirements: { currently_due: ['external_account'] }, metadata: {}, ...extra });
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const path = new URL(String(url)).pathname;
  const form = new URLSearchParams(options.body);
  const idempotencyKey = new Headers(options.headers).get('idempotency-key');
  if (path === '/v1/payment_intents' && options.method === 'POST') {
    intentKeys.push(idempotencyKey); intentForms.push(form);
    if (!originalIntents.has(idempotencyKey)) originalIntents.set(idempotencyKey, {
      id: 'pi_original_' + (originalIntents.size + 1), object: 'payment_intent', livemode: false,
      status: 'succeeded', currency: form.get('currency'), amount_received: Number(form.get('amount')),
    });
    if (failIntentResponse) return Response.json({error:{message:'Fixture interrupted original deposit response',type:'api_error'}},{status:500});
    return Response.json(originalIntents.get(idempotencyKey));
  }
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
  if (path === '/v1/balance') return Response.json({ object: 'balance', livemode: false, available: [{ amount: 7678, currency: 'sgd' }], instant_available: [{ amount: 7678, currency: 'sgd' }], pending: [] });
  if (path === '/v1/payouts') { payoutForms.push(form); return Response.json({ id: 'po_fixture', object: 'payout', amount: Number(form.get('amount')), currency: 'sgd', status: 'pending', method: form.get('method') }); }
  if (path === '/v1/refunds') {
    refundForm = form;
    refundKeys.push(idempotencyKey);
    if (refundResponses.has(idempotencyKey)) {
      if (failRefundResponse) return Response.json({error:{message:'Fixture interrupted refund response',type:'api_error'}},{status:500});
      return Response.json(refundResponses.get(idempotencyKey));
    }
    const refund = { id: 're_fixture_' + (refunds.size + 1), object: 'refund', status: refundStatus, payment_intent: form.get('payment_intent'), amount:Number(form.get('amount')||8000),currency:'sgd' };
    refunds.set(refund.id, { ...refund, status: refundLatestStatus || refundStatus }); refundResponses.set(idempotencyKey,refund);
    if (beforeRefundReturn) await beforeRefundReturn(refund);
    if (failRefundResponse) return Response.json({error:{message:'Fixture interrupted refund response',type:'api_error'}},{status:500});
    return Response.json(refund);
  }
  if (path.startsWith('/v1/refunds/')) return Response.json(refunds.get(path.split('/')[3]));
  if (path === '/v1/accounts' && options.method === 'POST') {
    accountForms.push(form); accountKeys.push(idempotencyKey);
    const account = accountObject('acct_business_' + (accounts.size + 1), { metadata: { ghostslot_demo: form.get('metadata[ghostslot_demo]') } });
    accounts.set(account.id, account); return Response.json(account);
  }
  if (path === '/v1/account_links' && options.method === 'POST') { linkForms.push(form); return Response.json({ object: 'account_link', url: 'https://connect.stripe.com/setup/fixture', expires_at: 0 }); }
  if (/^\/v1\/accounts\/[^/]+\/login_links$/.test(path)) return Response.json({ object: 'login_link', url: 'https://connect.stripe.com/express/fixture' });
  if (path.startsWith('/v1/accounts/')) { const account = accounts.get(path.split('/')[3]); assert.ok(account, 'request uses known account ID'); return Response.json(account); }
  if (path === '/v1/subscriptions') return Response.json({ object: 'list', data: [{ id: 'sub_fixture', object: 'subscription', status: 'active', livemode: false, created: 1, metadata: { ghostslot_plan: 'fixture' }, latest_invoice: { object: 'invoice', status: 'paid', amount_paid: 2000 }, items: { object: 'list', data: [{ price: { unit_amount: 2000 } }], has_more: false } }], has_more: false, url: '/v1/subscriptions' });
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
// D1 rejects LIKE patterns over 50 bytes, and local SQLite does not, so bound (variable-length) LIKE patterns are banned outright.
for (const f of ["lib/server.ts", "lib/live.ts", "lib/whatsapp.ts", "lib/email.ts"]) { let src = ""; try { src = await readFile(new URL(f, root), "utf8"); } catch {} assert.ok(!/LIKE \?/.test(src), f + " binds a LIKE pattern; D1 caps those at 50 bytes"); }
try {
  assert.equal((await api('state')).status, 401, 'signed-out visitors are not given a silent sample salon');
  const initial = (await api('demo-start', {})).data;
  const slot = initial.slots[0], request = initial.requests[0];
  assert.equal((await api('release', { slotId: slot.id, price: 8000 })).status, 200);
  const booking = { slotId: slot.id, requestId: request.id };
  assert.equal((await api('checkout', booking, { STRIPE_SECRET_KEY: 'sk_live_rejected' })).status, 503);
  assert.equal((await api('checkout', booking)).status, 200);
  assert.equal(checkoutForm.get('allowed_payment_method_types[0]'), 'card');
  assert.equal(checkoutForm.get('allowed_payment_method_types[1]'), 'paynow', 'Checkout offers PayNow next to cards');
  assert.equal(checkoutForm.get('payment_intent_data[application_fee_amount]'), null);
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
  assert.equal(refundForm.get('refund_application_fee'), null);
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
  assert.equal(summary(completed.data.slots).fees, 0);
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
  assert.equal(checkoutForm.get('payment_intent_data[application_fee_amount]'),null);
  assert.equal((await publicCall(token,{action:'cancel'})).status,403);
  const latest=[...sessions.values()].at(-1);latest.payment_status='paid';latest.status='complete';latest.amount_total=1;
  assert.equal((await publicCall(token,{action:'verify',sessionId:latest.id},checkout.cookie)).data.slot.status,'holding');
  latest.amount_total=8000;
  assert.equal((await publicCall(token,{action:'verify',sessionId:latest.id},checkout.cookie)).data.slot.status,'paid');
  await api('refund',{slotId:opening.id});assert.equal((await publicCall(token)).data.slot.status,'refunded');
  console.log('PASS: public slot-link isolation, privacy, independent visitors, atomic claim race, fixed server price, decline, Stripe return ownership, verification, failure rollback and refund.');
  }
  // A stale expiration/cancellation must not release a newer Checkout hold.
  for (const action of ['expired-webhook', 'merchant-cancel']) {
    const fresh = (await api('reset', {})).data;
    const slot = fresh.slots[0];
    await api('release', { slotId: slot.id, price: 8000 });
    await api('checkout', { slotId: slot.id, requestId: fresh.requests[0].id });
    const previous = [...sessions.values()].at(-1);
    beforeRun = async (sql, args) => {
      if (!sql.startsWith("UPDATE slots SET status='released'") || args[0] !== slot.id) return;
      beforeRun = undefined;
      // Another request already released the old hold and a new visitor reserved it.
      sqlite.prepare("UPDATE slots SET hold='new-visitor',checkout='cs_test_new_visitor',hold_until=? WHERE id=?").run(Date.now() + 31 * 60000, slot.id);
    };
    const result = action === 'expired-webhook'
      ? await sendEvent({ id: 'evt_expired_race', object: 'event', livemode: false, type: 'checkout.session.expired', data: { object: { ...previous, status: 'expired' } } })
      : await api('cancel-checkout', { slotId: slot.id });
    assert.equal(result.status, 200);
    assert.equal(beforeRun, undefined, 'race occurred between reading and releasing the hold');
    const current = sqlite.prepare('SELECT * FROM slots WHERE id=?').get(slot.id);
    assert.equal(current.status, 'holding'); assert.equal(current.hold, 'new-visitor'); assert.equal(current.checkout, 'cs_test_new_visitor');
    // Clear the synthetic hold before reset attempts to retrieve it from Stripe.
    sqlite.prepare("UPDATE slots SET status='released',checkout=NULL,hold=NULL WHERE id=?").run(slot.id);
  }
  // The local 31-minute timeout reconciles Stripe first: paid is fulfilled, open is expired.
  for (const paid of [false, true]) {
    const fresh = (await api('reset', {})).data, slot = fresh.slots[0];
    await api('release', { slotId: slot.id, price: 8000 });
    await api('checkout', { slotId: slot.id, requestId: fresh.requests[0].id });
    const session = [...sessions.values()].at(-1);
    if (paid) { session.payment_status = 'paid'; session.status = 'complete'; }
    sqlite.prepare('UPDATE slots SET hold_until=? WHERE id=?').run(Date.now() - 1, slot.id);
    assert.equal((await api('state')).data.slots[0].status, paid ? 'paid' : 'released');
    assert.equal(session.status, paid ? 'complete' : 'expired');
  }
  // A refund event can beat the create response; reconcile after storing its ID.
  let refundSlot = (await api('state')).data.slots[0];
  refundStatus = 'pending'; refundLatestStatus = 'succeeded';
  beforeRefundReturn = async refund => {
    assert.equal(sqlite.prepare('SELECT refund FROM slots WHERE id=?').get(refundSlot.id).refund, null);
    await sendEvent({ id: 'evt_early_refund', object: 'event', livemode: false, type: 'refund.updated', data: { object: refunds.get(refund.id) } });
  };
  assert.equal((await api('refund', { slotId: refundSlot.id })).data.slots[0].status, 'refunded');
  beforeRefundReturn = undefined; refundLatestStatus = undefined;
  // A failed refund is retryable with a different key, while transport retries keep one key.
  let freshRefund = (await api('reset', {})).data; refundSlot = freshRefund.slots[0];
  await api('release', { slotId: refundSlot.id, price: 8000 });
  await api('checkout', { slotId: refundSlot.id, requestId: freshRefund.requests[0].id });
  let refundSession = [...sessions.values()].at(-1); refundSession.payment_status = 'paid'; refundSession.status = 'complete';
  await api('verify', { sessionId: refundSession.id });
  refundStatus = 'failed';
  assert.equal((await api('refund', { slotId: refundSlot.id })).data.slots[0].status, 'paid');
  const failedKey = refundKeys.at(-1), failedId = sqlite.prepare('SELECT refund FROM slots WHERE id=?').get(refundSlot.id).refund;
  assert.ok(failedId, 'preserve terminal failed attempt for a new idempotency key');
  refundStatus = 'pending';
  assert.equal((await api('refund', { slotId: refundSlot.id })).data.slots[0].status, 'refund_pending');
  assert.notEqual(refundKeys.at(-1), failedKey);
  assert.ok(refundKeys.at(-1).endsWith(failedId));
  // Recover a missed completion webhook during the next normal dashboard refresh.
  const pendingId = sqlite.prepare('SELECT refund FROM slots WHERE id=?').get(refundSlot.id).refund;
  refunds.get(pendingId).status = 'succeeded';
  assert.equal((await api('state')).data.slots[0].status, 'refunded');
  console.log('PASS: stale expiration/cancellation races, expired-hold Stripe reconciliation, early/missed refund webhooks, terminal refund failure and safe retry keys.');
  {
  const platform = { STRIPE_CONNECTED_ACCOUNT_ID: undefined };
  const publicRescue = async (token,method='GET') => {
    const response = await handle(new Request('https://ghostslot.example/api/rescue?token='+token,{method}),{...env,...platform});
    return {status:response.status,data:await response.json()};
  };
  const publicClaim = async (token,action) => {
    const response=await handle(new Request('https://ghostslot.example/api/claim?token='+token,{method:action?'POST':'GET',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example'},body:action?JSON.stringify({action,name:'Jamie',accepted:true,expectedPrice:8000}):undefined}),{...env,...platform});
    return {status:response.status,data:await response.json()};
  };
  const prepare = async mode => {
    const fresh=(await api('reset',{},platform)).data;
    const started=await api('rescue-start',{slotId:fresh.slots[0].id,mode},platform);
    assert.equal(started.status,200,JSON.stringify(started.data));
    return {slot:started.data.slots[0],request:fresh.requests[0]};
  };
  const payReplacement = async ({slot,request}) => {
    assert.equal((await api('checkout',{slotId:slot.id,requestId:request.id},platform)).status,200);
    const replacement=[...sessions.values()].at(-1);replacement.status='complete';replacement.payment_status='paid';
    assert.equal((await api('verify',{sessionId:replacement.id},platform)).status,200);
    return replacement;
  };
  refundStatus='succeeded';refundLatestStatus=undefined;
  let fresh=(await api('reset',{},platform)).data, opening=fresh.slots[0];
  assert.equal((await api('rescue-start',{slotId:opening.id,mode:'live'},platform)).status,400);
  assert.equal((await api('rescue-start',{slotId:opening.id,mode:'stripe_test'})).status,409,'Connect routing unsupported');
  assert.equal((await api('rescue-start',{slotId:opening.id,mode:'stripe_test'},{...platform,STRIPE_SECRET_KEY:'sk_live_rejected'})).status,409);
  assert.equal((await api('rescue-start',{slotId:fresh.slots[1].id,mode:'simulation'},platform)).status,409,'only cancelled appointments');
  const originalCount=originalIntents.size;
  const starts=await Promise.all([1,2].map(()=>api('rescue-start',{slotId:opening.id,mode:'stripe_test',deposit:1,payment_method:'pm_attacker'},platform)));
  assert.deepEqual(starts.map(x=>x.status),[200,200]);assert.equal(originalIntents.size,originalCount+1,'concurrent start has one original payment');
  let slot=starts[0].data.slots[0];
  assert.equal(slot.rescue.deposit,2000);assert.equal(slot.rescue.status,'held');assert.equal(slot.status,'released');
  assert.equal(intentForms.at(-1).get('amount'),'2000');assert.equal(intentForms.at(-1).get('currency'),'sgd');assert.equal(intentForms.at(-1).get('payment_method'),'pm_card_visa');assert.equal(intentForms.at(-1).get('confirm'),'true');assert.equal(intentForms.at(-1).get('allowed_payment_method_types[0]'),'card');
  assert.notEqual(slot.rescue.customerToken,slot.share_token);
  assert.equal((await api('rescue-start',{slotId:slot.id,mode:'simulation'},platform)).status,409,'mode is immutable');
  const ownerCookie=cookie;
  await api('reset',{},platform);assert.equal((await api('rescue-retry',{slotId:slot.id},platform)).status,404);assert.equal((await api('rescue-start',{slotId:slot.id,mode:'stripe_test'},platform)).status,404);cookie=ownerCookie;
  let portal=await publicRescue(slot.rescue.customerToken);assert.equal(portal.status,200);assert.equal(portal.data.claimToken,slot.share_token);assert.equal(portal.data.refundStatus,'not_requested');
  for(const field of ['payment','refund','customer','customerToken','customer_token','demo','slot_id','refund_attempt'])assert.equal(portal.data[field],undefined);
  for(const field of ['id','demo','customer','hold','payment','refund','checkout'])assert.equal(portal.data.slot[field],undefined);
  assert.equal((await publicRescue(slot.share_token)).status,404);assert.equal((await publicRescue(slot.rescue.customerToken,'POST')).status,405);
  assert.equal((await publicClaim(slot.share_token)).data.rescueRequiresStripe,true);
  assert.equal((await publicClaim(slot.share_token,'simulate')).status,409);
  assert.equal((await api('simulate',{slotId:slot.id,requestId:fresh.requests[0].id},platform)).status,409);
  const beforePaymentRefunds=refunds.size;
  assert.equal((await api('complete',{slotId:slot.id},platform)).status,409);assert.equal(refunds.size,beforePaymentRefunds);
  const replacement=await payReplacement({slot,request:fresh.requests[0]});
  assert.equal((await publicRescue(slot.rescue.customerToken)).data.status,'held');assert.equal(refunds.size,beforePaymentRefunds,'payment alone cannot refund original deposit');
  const originalPayment=sqlite.prepare('SELECT payment FROM deposit_rescues WHERE slot=?').get(slot.id).payment;
  assert.notEqual(originalPayment,replacement.payment_intent);
  const completeResults=await Promise.all([1,2].map(()=>api('complete',{slotId:slot.id},platform)));
  assert.deepEqual(completeResults.map(x=>x.status),[200,200]);assert.equal(refunds.size,beforePaymentRefunds+1);
  const rescuedRefund=[...refunds.values()].at(-1);assert.equal(rescuedRefund.payment_intent,originalPayment);assert.equal(rescuedRefund.amount,2000);
  assert.equal(refundForm.get('reverse_transfer'),null);assert.equal((await publicRescue(slot.rescue.customerToken)).data.status,'refunded');
  assert.equal((await api('complete',{slotId:slot.id},platform)).status,200);assert.equal(refunds.size,beforePaymentRefunds+1,'completion replay does not refund twice');

  // Refunding the replacement before the appointment completes never refunds the original.
  let prepared=await prepare('stripe_test');await payReplacement(prepared);
  const oldDeposit=sqlite.prepare('SELECT payment FROM deposit_rescues WHERE slot=?').get(prepared.slot.id).payment;
  await api('refund',{slotId:prepared.slot.id},platform);
  assert.equal((await publicRescue(prepared.slot.rescue.customerToken)).data.status,'held');
  assert.equal([...refunds.values()].filter(x=>x.payment_intent===oldDeposit).length,0);
  assert.equal((await api('complete',{slotId:prepared.slot.id},platform)).status,409);

  // Original setup can recover an ambiguous provider response with its durable key.
  fresh=(await api('reset',{},platform)).data;opening=fresh.slots[0];const beforeOriginals=originalIntents.size;
  failIntentResponse=true;
  assert.equal((await api('rescue-start',{slotId:opening.id,mode:'stripe_test'},platform)).status,502);
  assert.equal((await api('state',undefined,platform)).data.slots[0].rescue.status,'setup_failed');
  assert.equal((await api('release',{slotId:opening.id,price:8000},platform)).status,409);
  const interruptedKey=intentKeys.at(-1);failIntentResponse=false;
  const resumed=await api('rescue-start',{slotId:opening.id,mode:'stripe_test'},platform);assert.equal(resumed.status,200);
  assert.equal(intentKeys.at(-1),interruptedKey);assert.equal(originalIntents.size,beforeOriginals+1);
  prepared={slot:resumed.data.slots[0],request:fresh.requests[0]};await payReplacement(prepared);

  // A failed original refund never undoes completion. Known failure gets a new attempt.
  refundStatus='failed';
  let completed=await api('complete',{slotId:prepared.slot.id},platform);
  assert.equal(completed.data.slots[0].status,'completed');assert.equal(completed.data.slots[0].rescue.status,'refund_failed');
  const firstAttemptKey=refundKeys.at(-1);refundStatus='pending';
  let retried=await api('rescue-retry',{slotId:prepared.slot.id},platform);assert.equal(retried.status,200);assert.equal(retried.data.slots[0].rescue.status,'refund_pending');assert.notEqual(refundKeys.at(-1),firstAttemptKey);
  let pendingRescue=sqlite.prepare('SELECT * FROM deposit_rescues WHERE slot=?').get(prepared.slot.id);
  const successRefund={...refunds.get(pendingRescue.refund),status:'succeeded'};refunds.set(successRefund.id,successRefund);
  const rescueEvent={id:'evt_rescue_refund_success',object:'event',livemode:false,type:'refund.updated',data:{object:successRefund}};
  assert.equal((await sendEvent(rescueEvent,false)).status,400);assert.equal((await sendEvent(rescueEvent)).status,200);assert.equal((await sendEvent(rescueEvent)).data.duplicate,true);
  assert.equal((await publicRescue(prepared.slot.rescue.customerToken)).data.status,'refunded');

  // An early refund webhook is reconciled after its ID is persisted.
  prepared=await prepare('stripe_test');await payReplacement(prepared);refundStatus='pending';refundLatestStatus='succeeded';
  beforeRefundReturn=async refund=>{await sendEvent({id:'evt_rescue_early',object:'event',livemode:false,type:'refund.updated',data:{object:refunds.get(refund.id)}});};
  assert.equal((await api('complete',{slotId:prepared.slot.id},platform)).data.slots[0].rescue.status,'refunded');beforeRefundReturn=undefined;refundLatestStatus=undefined;

  // Unknown create outcome retries the same refund key, not a second monetary operation.
  prepared=await prepare('stripe_test');await payReplacement(prepared);refundStatus='succeeded';failRefundResponse=true;
  const beforeUnknownRefunds=refunds.size;
  completed=await api('complete',{slotId:prepared.slot.id},platform);assert.equal(completed.data.slots[0].status,'completed');assert.equal(completed.data.slots[0].rescue.status,'refund_failed');
  const uncertainKey=refundKeys.at(-1);failRefundResponse=false;
  retried=await api('rescue-retry',{slotId:prepared.slot.id},platform);assert.equal(retried.data.slots[0].rescue.status,'refunded');assert.equal(refundKeys.at(-1),uncertainKey);assert.equal(refunds.size,beforeUnknownRefunds+1);

  // The simulation path is labeled and does not create any Stripe original payment/refund.
  const beforeSim={payments:originalIntents.size,refunds:refunds.size};prepared=await prepare('simulation');
  assert.equal((await publicClaim(prepared.slot.share_token)).data.rescueRequiresStripe,false);
  assert.equal((await publicClaim(prepared.slot.share_token,'simulate')).status,200);
  assert.equal((await publicRescue(prepared.slot.rescue.customerToken)).data.status,'held');
  completed=await api('complete',{slotId:prepared.slot.id},platform);assert.equal(completed.data.slots[0].rescue.status,'refunded');assert.equal(completed.data.slots[0].rescue.mode,'simulation');assert.equal(originalIntents.size,beforeSim.payments);assert.equal(refunds.size,beforeSim.refunds);
  console.log('PASS: Deposit Rescue fixed test deposit, concurrent/idempotent setup, mode/isolation/privacy guards, completion-only original refund, signed webhook reconciliation, failed/ambiguous retry, and simulation separation.');
  }
  {
  const platform={STRIPE_CONNECTED_ACCOUNT_ID:undefined};
  const offerCall=async(token,decline=false,visitorCookie='')=>{
    const response=await handle(new Request('https://ghostslot.example/api/offer?token='+token,{method:decline?'POST':'GET',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example',cookie:visitorCookie},body:decline?JSON.stringify({action:'decline'}):undefined}),{...env,...platform});
    return {status:response.status,data:await response.json()};
  };
  const claimCall=async(slot,offerToken,action,visitorCookie='',extra={})=>{
    const response=await handle(new Request('https://ghostslot.example/api/claim?token='+slot.share_token+(offerToken?'&offer='+offerToken:''),{method:action?'POST':'GET',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example',cookie:visitorCookie},body:action?JSON.stringify({action,name:'Jamie',accepted:true,expectedPrice:8000,...extra}):undefined}),{...env,...platform});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
  };
  const begin=async()=>{const fresh=(await api('reset',{},platform)).data;const started=await api('auto-start',{slotId:fresh.slots[0].id,windowSeconds:20},platform);assert.equal(started.status,200);return started.data.slots[0];};
  let fresh=(await api('reset',{},platform)).data,opening=fresh.slots[0];
  for(const patch of [{name:'Wrong area',area:'Bugis'},{name:'Wrong date',date:'2040-01-01'},{name:'Wrong time',start:'18:30'},{name:'Too low',budget:7000}]){
    const want={...fresh.requests[0],...patch};assert.equal((await api('request',want,platform)).status,200);
  }
  assert.equal((await api('auto-start',{slotId:opening.id,windowSeconds:5},platform)).status,400);
  const starts=await Promise.all([1,2].map(()=>api('auto-start',{slotId:opening.id,windowSeconds:20},platform)));
  assert.deepEqual(starts.map(x=>x.status),[200,200]);let slot=starts[0].data.slots[0];
  assert.equal(slot.automation.eligibleCount,2);assert.deepEqual(slot.automation.offers.map(x=>x.name),['Jamie','Maya']);
  assert.deepEqual(slot.automation.offers.map(x=>x.status),['offered','queued']);
  const tokens=slot.automation.offers.map(x=>x.token);
  assert.equal((await api('rescue-start',{slotId:slot.id,mode:'simulation'},platform)).status,409);
  assert.equal((await api('auto-start',{slotId:slot.id,windowSeconds:60},platform)).data.slots[0].automation.windowSeconds,20);
  assert.deepEqual((await api('state',undefined,platform)).data.slots[0].automation.offers.map(x=>x.token),tokens,'restart preserves offers and active deadline');
  assert.equal((await offerCall(tokens[0])).data.claimToken,slot.share_token);
  assert.equal((await offerCall(tokens[1])).data.claimToken,null);
  assert.equal((await claimCall(slot,'')).data.offerEligible,false);
  assert.equal((await claimCall(slot,'','simulate')).status,409);
  assert.equal((await api('simulate',{slotId:slot.id,requestId:fresh.requests[0].id},platform)).status,409);
  assert.equal((await offerCall(tokens[0],true)).status,200);
  assert.equal((await claimCall(slot,tokens[0],'simulate')).status,409);assert.equal((await claimCall(slot,tokens[0])).data.offerEligible,false);
  assert.equal((await offerCall(tokens[1])).data.claimToken,slot.share_token);
  await api('auto-pause',{slotId:slot.id},platform);
  assert.equal((await offerCall(tokens[1])).data.claimToken,null);assert.equal((await claimCall(slot,tokens[1],'simulate')).status,409);
  const beforeExpiry=sqlite.prepare('SELECT expires_at FROM auto_offers WHERE token=?').get(tokens[1]).expires_at;
  sqlite.prepare('UPDATE auto_campaigns SET paused_at=? WHERE slot=?').run(Date.now()-10000,slot.id);
  await api('auto-resume',{slotId:slot.id},platform);
  assert.ok(sqlite.prepare('SELECT expires_at FROM auto_offers WHERE token=?').get(tokens[1]).expires_at>=beforeExpiry+9900);
  sqlite.prepare('UPDATE auto_offers SET expires_at=? WHERE token=?').run(Date.now()-1,tokens[1]);
  assert.equal((await offerCall(tokens[1])).data.claimToken,null);
  assert.equal((await api('state',undefined,platform)).data.slots[0].automation.status,'exhausted');
  assert.equal((await claimCall(slot,'','simulate')).status,409,'omitting expired offer cannot bypass exhausted campaign');
  await api('auto-stop',{slotId:slot.id},platform);assert.equal((await claimCall(slot,'')).data.offerEligible,true);

  slot=await begin();let active=slot.automation.offers[0],next=slot.automation.offers[1];
  const race=await Promise.all([1,2].map(()=>claimCall(slot,active.token,'simulate')));
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  let current=(await api('state',undefined,platform)).data.slots[0];assert.equal(current.automation.status,'filled');assert.deepEqual(current.automation.offers.map(x=>x.status),['claimed','closed']);
  assert.equal((await offerCall(next.token)).data.claimToken,null);assert.equal((await claimCall(slot,next.token,'simulate')).status,409);
  const winner=race.find(x=>x.status===200);assert.equal((await offerCall(active.token,false,winner.cookie)).data.claimToken,slot.share_token);

  // An in-progress Stripe Checkout pauses offer expiry; declining cannot steal its hold.
  slot=await begin();active=slot.automation.offers[0];next=slot.automation.offers[1];
  let checkout=await claimCall(slot,active.token,'checkout');assert.equal(checkout.status,200);
  assert.match(checkoutForm.get('success_url'),new RegExp('offer='+active.token));assert.match(checkoutForm.get('cancel_url'),new RegExp('offer='+active.token));
  sqlite.prepare('UPDATE auto_offers SET expires_at=? WHERE token=?').run(Date.now()-1,active.token);
  current=(await api('state',undefined,platform)).data.slots[0];assert.equal(current.status,'holding');assert.deepEqual(current.automation.offers.map(x=>x.status),['offered','queued']);
  assert.equal((await offerCall(active.token,true,checkout.cookie)).status,409);assert.equal((await offerCall(next.token)).data.claimToken,null);
  assert.equal((await claimCall(slot,active.token,'cancel',checkout.cookie)).status,200);
  current=(await api('state',undefined,platform)).data.slots[0];assert.deepEqual(current.automation.offers.map(x=>x.status),['expired','offered']);
  checkout=await claimCall(slot,next.token,'checkout');assert.equal(checkout.status,200);
  await api('auto-pause',{slotId:slot.id},platform);
  const session=[...sessions.values()].at(-1);session.payment_status='paid';session.status='complete';
  await sendEvent({id:'evt_auto_paid',object:'event',livemode:false,type:'checkout.session.completed',data:{object:session}});
  current=(await api('state',undefined,platform)).data.slots[0];assert.equal(current.automation.status,'filled');assert.equal(current.automation.offers[1].status,'claimed');
  assert.equal((await claimCall(slot,next.token,'verify',checkout.cookie,{sessionId:session.id})).status,200,'own return verifies despite expired/paused offer');

  // Stopping never frees an active payment session, but closes queued offers immediately.
  slot=await begin();active=slot.automation.offers[0];next=slot.automation.offers[1];checkout=await claimCall(slot,active.token,'checkout');
  current=(await api('auto-stop',{slotId:slot.id},platform)).data.slots[0];assert.equal(current.status,'holding');assert.equal(current.automation.status,'stopped');assert.equal(current.automation.offers[1].status,'closed');
  assert.equal((await claimCall(slot,'','simulate')).status,409);assert.equal((await offerCall(active.token,true,checkout.cookie)).status,409);
  await claimCall(slot,active.token,'cancel',checkout.cookie);current=(await api('state',undefined,platform)).data.slots[0];assert.equal(current.automation.offers[0].status,'closed');assert.equal(current.status,'released');

  fresh=(await api('reset',{},platform)).data;opening=fresh.slots[0];
  const mixed=await Promise.all([api('auto-start',{slotId:opening.id,windowSeconds:20},platform),api('rescue-start',{slotId:opening.id,mode:'simulation'},platform)]);
  const hasAuto=sqlite.prepare('SELECT slot FROM auto_campaigns WHERE slot=?').get(opening.id),hasRescue=sqlite.prepare('SELECT slot FROM deposit_rescues WHERE slot=?').get(opening.id);
  assert.notEqual(Boolean(hasAuto),Boolean(hasRescue),'concurrent start cannot create mixed flows');assert.ok(mixed.some(x=>x.status===409));
  fresh=(await api('reset',{},platform)).data;opening=fresh.slots[0];await api('release',{slotId:opening.id,price:8000},platform);
  beforeRun=async(sql,args)=>{
    if(!sql.startsWith("UPDATE slots SET status='holding'")||args[4]!==opening.id)return;
    beforeRun=undefined;
    assert.equal((await api('auto-start',{slotId:opening.id,windowSeconds:20},platform)).status,200);
  };
  assert.equal((await api('simulate',{slotId:opening.id,requestId:fresh.requests[0].id},platform)).status,409,'a campaign started after legacy validation still blocks its atomic claim');
  assert.equal(beforeRun,undefined);assert.equal((await api('state',undefined,platform)).data.slots[0].status,'released');
  console.log('PASS: automatic matching, sequential expiry/decline, pause/resume/stop, stale and omitted-offer protection, atomic claims, Checkout hold ownership, paid stop, durable restart and rescue exclusion.');
  }
  {
  const platform={STRIPE_CONNECTED_ACCOUNT_ID:undefined};
  const publicCall=async(path,token,body,visitorCookie='')=>{
    // Joining now requires an email; give each test customer their own unless the test sets one.
    if(path==='waitlist'&&body&&body.email===undefined)body={...body,email:String(body.name||'guest').toLowerCase().replace(/[^a-z0-9]+/g,'.')+'@example.com'};
    const response=await handle(new Request('https://ghostslot.example/api/'+path+'?token='+token,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example',cookie:visitorCookie},body:body?JSON.stringify(body):undefined}),{...env,...platform});
    return {status:response.status,data:await response.json(),setCookie:response.headers.get('set-cookie')};
  };
  const claim=async(slot,offer,action,visitorCookie='',extra={},envExtra={})=>{
    const response=await handle(new Request('https://ghostslot.example/api/claim?token='+slot.share_token+'&offer='+offer.token,{method:action?'POST':'GET',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example',cookie:visitorCookie},body:action?JSON.stringify({action,name:offer.name,accepted:true,expectedPrice:slot.price,...extra}):undefined}),{...env,...platform,...envExtra});
    return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
  };
  assert.equal((await api('business-create',{name:' ',area:'Marsiling'},platform)).status,400);
  const createdA=await api('business-create',{name:'Linden Lessons',area:'Marsiling'},platform);
  assert.equal(createdA.status,200);assert.deepEqual(createdA.data.slots,[]);assert.deepEqual(createdA.data.requests,[]);assert.deepEqual(createdA.data.services,[]);
  assert.equal(createdA.data.business.name,'Linden Lessons');assert.match(createdA.data.recoveryKey,/^gsr_[a-f0-9]{64}$/);
  const cookieA=cookie,keyA=createdA.data.recoveryKey,tokenA=createdA.data.business.waitlistToken;
  let serviceResult=await api('business-service',{name:'Maths coaching',category:'Tutoring',duration:60,price:8000},platform);assert.equal(serviceResult.status,200);
  const serviceA=serviceResult.data.newService;
  const serviceOther=(await api('business-service',{name:'Science coaching',category:'Tutoring',duration:60,price:8000},platform)).data.newService;
  assert.equal((await api('business-service',{name:'Invalid',category:'Tutoring',duration:10,price:8000},platform)).status,400);
  assert.equal((await api('reset',{},platform)).status,409);assert.equal(cookie,cookieA);
  assert.equal((await api('request',{name:'Injected'},platform)).status,409);assert.equal((await api('import-feed',sampleFeed(),platform)).status,409);
  const createdB=await api('business-create',{name:'Other Business',area:'Marsiling'},platform);const cookieB=cookie,tokenB=createdB.data.business.waitlistToken;
  const serviceB=(await api('business-service',{name:'Maths coaching',category:'Tutoring',duration:60,price:8000},platform)).data.newService;
  const date=new Date(Date.now()+48*3600000).toISOString().slice(0,10);
  assert.equal((await api('business-cancellation',{serviceId:serviceA,date,time:'18:00'},platform)).status,404);
  assert.equal((await api('service-archive',{serviceId:serviceA},platform)).status,404);
  assert.equal((await api('business-resume',{key:'bad'},platform)).status,401);assert.equal(cookie,cookieB);
  assert.equal((await api('business-resume',{key:keyA},platform)).data.business.name,'Linden Lessons');assert.equal(cookie,cookieA);
  const rotated=await api('business-recovery',{},platform),newKey=rotated.data.recoveryKey;
  assert.notEqual(newKey,keyA);assert.equal((await api('business-resume',{key:keyA},platform)).status,401);
  assert.equal((await api('business-resume',{key:newKey},platform)).status,200);
  const state=(await api('state',undefined,platform)).data;
  assert.equal(JSON.stringify(state).includes('recovery_hash'),false);assert.equal(JSON.stringify(state).includes(newKey),false);
  const storedHash=sqlite.prepare('SELECT recovery_hash FROM business_profiles WHERE public_token=?').get(tokenA).recovery_hash;assert.match(storedHash,/^[a-f0-9]{64}$/);assert.notEqual(storedHash,newKey);
  const listing=await publicCall('waitlist',tokenA);assert.equal(listing.status,200);assert.equal(listing.setCookie,null);assert.equal(listing.data.services.length,2);
  for(const field of ['demo','requests','recovery_hash','recoveryKey','customer_token'])assert.equal(listing.data[field],undefined);
  assert.equal(listing.data.business.demo,undefined);assert.equal(listing.data.services.some(x=>x.id===serviceB),false);
  const joinBody={serviceId:serviceA,name:'Taylor',date,start:'17:00',end:'20:00',budget:9000,consent:true};
  assert.equal((await publicCall('waitlist',tokenB,joinBody)).status,404,'service belongs to another business');
  for(const patch of [{consent:false},{consent:'true'},{date:'2027-02-30'},{date:'2020-01-01'},{date:'2099-01-01'},{start:'25:00'},{end:'17:30'},{budget:1}])assert.equal((await publicCall('waitlist',tokenA,{...joinBody,...patch})).status,400,JSON.stringify(patch));
  const joined=await publicCall('waitlist',tokenA,joinBody,cookieA);assert.equal(joined.status,200);assert.equal(joined.setCookie,null);assert.equal(cookie,cookieA);
  const privateA=joined.data.customerToken;assert.notEqual(privateA,tokenA);
  await publicCall('waitlist',tokenA,{...joinBody,serviceId:serviceOther,name:'Different service'});
  await publicCall('waitlist',tokenA,{...joinBody,name:'Lower budget',budget:7000});
  await publicCall('waitlist',tokenA,{...joinBody,name:'Later only',start:'19:00',end:'21:00'});
  await publicCall('waitlist',tokenB,{...joinBody,serviceId:serviceB,name:'Other tenant'});
  assert.equal((await publicCall('waitlist-status',tokenA)).status,404);assert.equal((await publicCall('waitlist',privateA)).status,404);
  for(const patch of [{date:'2027-02-30'},{date:'2099-01-01'},{time:'24:00'},{time:'23:30'},{date:'2020-01-01'}])assert.equal((await api('business-cancellation',{serviceId:serviceA,date,time:'18:00',...patch},platform)).status,400);
  const cancellations=await Promise.all([1,2].map(()=>api('business-cancellation',{serviceId:serviceA,date,time:'18:00',price:1,name:'Injected'},platform)));
  assert.equal(cancellations[0].status,200);assert.equal(cancellations[1].status,200);assert.equal(cancellations[0].data.newSlot,cancellations[1].data.newSlot);
  let slot=cancellations[0].data.slots[0];assert.equal(slot.price,8000);assert.equal(slot.duration,60);assert.equal(slot.service,'Maths coaching');assert.equal(slot.source,'business');assert.equal(slot.service_id,serviceA);
  assert.equal((await api('rescue-start',{slotId:slot.id,mode:'simulation'},platform)).status,409,'fixture rescue is never attached to entered business data');
  slot=(await api('auto-start',{slotId:slot.id,windowSeconds:300},platform)).data.slots[0];assert.equal(slot.automation.eligibleCount,1);assert.equal(slot.automation.offers[0].name,'Taylor');
  const offer=slot.automation.offers[0],offerPage=await publicCall('offer',offer.token);assert.equal(offerPage.data.slot.isSample,false);assert.equal(offerPage.data.slot.demo,undefined);
  let privateState=await publicCall('waitlist-status',privateA);assert.equal(privateState.data.request.active,true);assert.equal(privateState.data.offers.length,1);assert.equal(privateState.data.offers[0].bookingStatus,undefined);
  assert.equal(privateState.data.request.service.name,'Maths coaching');for(const field of ['demo','id','customer_token','recovery_hash']){assert.equal(privateState.data[field],undefined);assert.equal(privateState.data.request[field],undefined);}
  const merchant=(await api('state',undefined,platform)).data;assert.equal(merchant.requests.every(x=>!('customer_token' in x)),true);
  privateState=await publicCall('waitlist-status',privateA,{action:'leave'});assert.equal(privateState.data.request.active,false);assert.equal(privateState.data.offers[0].status,'closed');
  assert.equal((await claim(slot,offer,'simulate')).status,409);
  assert.equal((await api('state',undefined,platform)).data.slots[0].automation.status,'exhausted');
  const late=await publicCall('waitlist',tokenA,{...joinBody,name:'Morgan'});privateState=await publicCall('waitlist-status',late.data.customerToken);
  assert.equal(privateState.data.offers.length,1);assert.equal(privateState.data.offers[0].status,'offered');
  slot=(await api('state',undefined,platform)).data.slots[0];assert.equal(slot.automation.status,'running');assert.deepEqual(slot.automation.offers.map(x=>x.status),['closed','offered']);
  await publicCall('offer',privateState.data.offers[0].token,{action:'decline'});
  assert.equal((await publicCall('waitlist-status',late.data.customerToken)).data.offers.length,1,'declined requests are not reoffered for the same cancellation');
  assert.equal((await api('state',undefined,platform)).data.slots[0].automation.status,'exhausted');
  const late2=await publicCall('waitlist',tokenA,{...joinBody,name:'Casey'});await publicCall('waitlist-status',late2.data.customerToken);
  await api('auto-pause',{slotId:slot.id},platform);
  assert.equal((await publicCall('waitlist-status',late2.data.customerToken)).data.offers[0].campaignStatus,'paused');
  const duringPause=await publicCall('waitlist',tokenA,{...joinBody,name:'Riley'});assert.equal((await publicCall('waitlist-status',duringPause.data.customerToken)).data.offers.length,0);
  await api('auto-stop',{slotId:slot.id},platform);
  const afterStop=await publicCall('waitlist',tokenA,{...joinBody,name:'Jordan'});assert.equal((await publicCall('waitlist-status',afterStop.data.customerToken)).data.offers.length,0);
  assert.equal((await api('state',undefined,platform)).data.slots[0].automation.status,'stopped');
  // One-step owner flow: saving a cancellation with offerNow starts sequential offers immediately.
  const oneStep=await api('business-cancellation',{serviceId:serviceA,date,time:'17:00',offerNow:true,windowSeconds:600},platform);assert.equal(oneStep.status,200);
  const oneSlot=oneStep.data.slots.find(x=>x.id===oneStep.data.newSlot);assert.equal(oneSlot.automation.windowSeconds,600);assert.match(oneStep.data.notice,/one person at a time/);
  const badWindow=await api('business-cancellation',{serviceId:serviceA,date,time:'16:00',offerNow:true,windowSeconds:5},platform);assert.equal(badWindow.status,200);assert.match(badWindow.data.notice,/did not start/);
  assert.equal(badWindow.data.slots.find(x=>x.id===badWindow.data.newSlot).automation,null);
  await api('auto-stop',{slotId:oneSlot.id},platform);


  // Flexible dates: a request for a range of days matches an opening on any day inside it, and only those days.
  {const later=new Date(Date.parse(date+'T12:00:00Z')+3*86400000).toISOString().slice(0,10),beyond=new Date(Date.parse(date+'T12:00:00Z')+5*86400000).toISOString().slice(0,10),tooFar=new Date(Date.parse(date+'T12:00:00Z')+14*86400000).toISOString().slice(0,10);
   assert.equal((await publicCall('waitlist',tokenA,{...joinBody,name:'Range',dateTo:tooFar})).status,400,'range capped at 14 days');
   assert.equal((await publicCall('waitlist',tokenA,{...joinBody,name:'Range',dateTo:'2000-01-01'})).status,400,'range cannot end before it starts');
   const ranged=await publicCall('waitlist',tokenA,{...joinBody,name:'Range',dateTo:new Date(Date.parse(date+'T12:00:00Z')+4*86400000).toISOString().slice(0,10)});assert.equal(ranged.status,200);
   const rangeStatus=await publicCall('waitlist-status',ranged.data.customerToken);assert.ok(rangeStatus.data.request.dateTo);
   const inRange=await api('business-cancellation',{serviceId:serviceA,date:later,time:'18:00'},platform);const inSlot=(await api('auto-start',{slotId:inRange.data.newSlot,windowSeconds:300},platform)).data.slots.find(x=>x.id===inRange.data.newSlot);
   assert.ok(inSlot.automation.offers.some(x=>x.name==='Range'),'range request offered a slot inside its days');assert.ok(!inSlot.automation.offers.some(x=>x.name==='Taylor'),'single-day request not offered another day');await api('auto-stop',{slotId:inSlot.id},platform);
   const outRange=await api('business-cancellation',{serviceId:serviceA,date:beyond,time:'18:00'},platform);const outSlot=(await api('auto-start',{slotId:outRange.data.newSlot,windowSeconds:300},platform)).data.slots.find(x=>x.id===outRange.data.newSlot);
   assert.ok(!(outSlot.automation?.offers||[]).some(x=>x.name==='Range'),'range request not offered outside its days');if(outSlot.automation)await api('auto-stop',{slotId:outSlot.id},platform);
   await publicCall('waitlist-status',ranged.data.customerToken,{action:'leave'});}
  // VIP regulars are offered first; a last-minute price drop re-matches customers whose budget now fits.
  {await publicCall('waitlist',tokenA,{...joinBody,name:'Early bird'});await publicCall('waitlist',tokenA,{...joinBody,name:'Regular'});
   const reqs=(await api('state',undefined,platform)).data.requests,regular=reqs.find(x=>x.name==='Regular');
   assert.equal((await api('business-vip',{requestId:'missing',vip:true},platform)).status,404);
   const starred=await api('business-vip',{requestId:regular.id,vip:true},platform);assert.equal(starred.status,200);assert.equal(starred.data.requests.find(x=>x.id===regular.id).vip,1);
   const vipSlot=await api('business-cancellation',{serviceId:serviceA,date,time:'18:30',offerNow:true,windowSeconds:600},platform);
   let s=vipSlot.data.slots.find(x=>x.id===vipSlot.data.newSlot);assert.equal(s.automation.offers.find(x=>x.status==='offered').name,'Regular','VIP offered first');
   assert.ok(!s.automation.offers.some(x=>x.name==='Lower budget'),'S$70 budget does not match S$80');
   assert.equal((await api('slot-price-drop',{slotId:s.id,percent:15},platform)).status,400);
   const dropped=await api('slot-price-drop',{slotId:s.id,percent:20},platform);assert.equal(dropped.status,200);
   s=dropped.data.slots.find(x=>x.id===s.id);assert.equal(s.price,6400);assert.equal(s.original,8000);assert.ok(s.automation.offers.some(x=>x.name==='Lower budget'),'price drop re-matches lower budgets');
   assert.equal((await api('slot-price-drop',{slotId:s.id,percent:10},platform)).status,409,'cannot raise the price back up');
   await api('auto-stop',{slotId:s.id},platform);await api('business-vip',{requestId:regular.id,vip:false},platform);
   const tracker=await api('first-100',undefined,platform);assert.equal(tracker.status,200);assert.equal(tracker.data.goal,10000);assert.equal(tracker.data.mrr,2000);assert.equal(tracker.data.paying,1);assert.equal(tracker.data.stripeOk,true);}
  // Background tick for the cron Worker: public, throttled, runs the same bounded refill.
  {sqlite.prepare("DELETE FROM worker_state WHERE key='refill_last_run'").run();const first=await api('internal/tick',{},platform);assert.equal(first.status,200);assert.equal(first.data.skipped,undefined);
   assert.equal((await api('internal/tick',{},platform)).data.skipped,true,'second tick within 45s is skipped');assert.equal((await api('internal/tick',undefined,platform)).status,405);
   assert.equal((await api('state',undefined,platform)).data.business.scheduler.enabled,true,'recent tick shows the background timer as on');}
  // Stripe Connect: the business onboards its own Express account; its customers' payments are destination charges to it.
  {// Tier 1 hardening: contact email + dedupe, honeypot, private budgets, second staff opening, hold cap, one-tap claim, 14-day gate.
   assert.equal((await publicCall('waitlist',tokenA,{...joinBody,name:'No email',email:'not-an-email'})).status,400,'email required');
   assert.equal((await publicCall('waitlist',tokenA,{...joinBody,name:'Bot',website:'http://spam.example'})).status,400,'honeypot');
   const first=await publicCall('waitlist',tokenA,{...joinBody,name:'Dup',email:'dup@example.com'});
   const again=await publicCall('waitlist',tokenA,{...joinBody,name:'Dup again',email:'DUP@example.com',budget:9500});
   assert.equal(again.data.customerToken,first.data.customerToken,'same person and service joins once');assert.equal(again.data.updated,true);
   const owner=(await api('state',undefined,platform)).data,dups=owner.requests.filter(r=>r.name.startsWith('Dup'));
   assert.equal(dups.length,1);assert.equal(dups[0].budget,null,'owner never sees budgets');assert.equal('contact_email' in dups[0],false);assert.equal(dups[0].budgetFits,true);
   const a=await api('business-cancellation',{serviceId:serviceA,date,time:'17:15'},platform),b=await api('business-cancellation',{serviceId:serviceA,date,time:'17:15'},platform);
   assert.equal(b.data.duplicate,true);assert.equal(b.data.newSlot,a.data.newSlot,'repeat save is idempotent and says so');
   const c=await api('business-cancellation',{serviceId:serviceA,date,time:'17:15',another:true},platform);assert.equal(c.status,200);assert.notEqual(c.data.newSlot,a.data.newSlot,'second staff member gets its own opening');
   let extra=(await api('auto-start',{slotId:c.data.newSlot,windowSeconds:600},platform)).data.slots.find(x=>x.id===c.data.newSlot);
   const live=extra.automation.offers.find(x=>x.status==='offered');assert.ok(live,'an offer is live');
   const tap=await claim(extra,live,'checkout','',{name:'',oneTap:true});assert.equal(tap.status,200,JSON.stringify(tap.data));
   const held=sqlite.prepare('SELECT hold_until,customer FROM slots WHERE id=?').get(extra.id);
   assert.ok(held.hold_until<=live.expiresAt+8*60000+1000,'abandoned Checkout cannot outlast the offer window by more than 8 minutes');assert.equal(held.customer,live.name,'one-tap uses the waitlist name');
   const demoId=sqlite.prepare('SELECT demo FROM business_profiles WHERE public_token=?').get(tokenA).demo,created=sqlite.prepare('SELECT created FROM demos WHERE id=?').get(demoId).created;
   sqlite.prepare('UPDATE demos SET created=? WHERE id=?').run(Date.now()-15*86400000,demoId);
   const gated=await api('business-cancellation',{serviceId:serviceA,date,time:'16:45'},platform);
   assert.equal((await api('auto-start',{slotId:gated.data.newSlot,windowSeconds:600},platform)).status,402,'offers need a plan after the free 14 days');
   assert.equal((await api('state',undefined,platform)).data.business.access.ok,false);
   sqlite.prepare('UPDATE demos SET created=? WHERE id=?').run(created,demoId);
   assert.equal((await api('state')).status,200);assert.equal((await handle(new Request('https://ghostslot.example/api/state'),{...env,...platform})).status,401,'signed-out owner gets a sign-in prompt');
   // Tier 3: lead time, real offer windows, closing-time windows, stray payment refunds, tick secret.
   const sgt=ms=>{const d=new Date(ms+8*3600000).toISOString();return {date:d.slice(0,10),time:d.slice(11,16)};};
   const soon=sgt(Date.now()+10*60000);if(soon.time<'23:00'){assert.equal((await api('business-cancellation',{serviceId:serviceA,...soon},platform)).status,400,'openings need 30 minutes notice');}
   const shortWin=await api('business-cancellation',{serviceId:serviceA,date,time:'15:15'},platform);assert.equal((await api('auto-start',{slotId:shortWin.data.newSlot,windowSeconds:20},platform)).status,400,'20-second windows are demo-only');
   const near=sgt(Date.now()+40*60000);if(near.time>'00:45'&&near.time<'22:00'){const n=await api('business-cancellation',{serviceId:serviceA,...near},platform);assert.equal(n.status,200,JSON.stringify(n.data));
    const ns=(await api('auto-start',{slotId:n.data.newSlot,windowSeconds:900},platform)).data.slots.find(x=>x.id===n.data.newSlot);assert.equal(ns.automation.windowSeconds,180,'40 minutes out, each person gets 3 minutes');await api('auto-stop',{slotId:ns.id},platform);}
   {// Automatic price drop: nothing changes far out; inside 45 minutes the price reaches the owner's floor, never below.
    const o=await api('business-cancellation',{serviceId:serviceA,date,time:'14:15'},platform);const id=o.data.newSlot;await api('auto-start',{slotId:id,windowSeconds:300},platform);
    let r=await api('slot-auto-drop',{slotId:id,floorPercent:20},platform);assert.equal(r.status,200,JSON.stringify(r.data));let row=r.data.slots.find(x=>x.id===id);assert.equal(row.price,row.original,'no drop while the appointment is far away');assert.equal(row.autoFloor,6400);
    const soonish=sgt(Date.now()+40*60000);sqlite.prepare('UPDATE slots SET date=?,time=? WHERE id=?').run(soonish.date,soonish.time,id);
    row=(await api('state',undefined,platform)).data.slots.find(x=>x.id===id);assert.equal(row.price,6400,'40 minutes out, the price is at the floor');
    sqlite.prepare('UPDATE slots SET date=?,time=? WHERE id=?').run(sgt(Date.now()+20*60000).date,sgt(Date.now()+20*60000).time,id);assert.equal((await api('state',undefined,platform)).data.slots.find(x=>x.id===id).price,6400,'never below the floor');
    assert.equal((await api('slot-auto-drop',{slotId:id,floorPercent:15},platform)).status,400);r=await api('slot-auto-drop',{slotId:id,floorPercent:0},platform);assert.equal(r.data.slots.find(x=>x.id===id).autoFloor,null);await api('auto-stop',{slotId:id},platform);}
   {// Optional Turnstile: off without keys; with keys, sign-up needs a token Cloudflare accepts.
    const realFetch=globalThis.fetch;let checks=0;globalThis.fetch=async(u,init)=>{if(String(u).startsWith('https://challenges.cloudflare.com/')){checks++;return Response.json({success:init.body.get('response')==='good-token'});}return realFetch(u,init);};
    try{const tenv={...env,...platform,TURNSTILE_SITE_KEY:'site_fixture',TURNSTILE_SECRET_KEY:'secret_fixture'};
     const join=t=>handle(new Request('https://ghostslot.example/api/waitlist?token='+tokenA,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example'},body:JSON.stringify({...joinBody,name:'Human check',email:'human@example.com',...(t?{turnstileToken:t}:{})})}),tenv);
     assert.equal((await join()).status,400,'token required when Turnstile is on');assert.equal((await join('bad-token')).status,400);assert.equal((await join('good-token')).status,200);assert.equal(checks,2);
     assert.equal((await (await handle(new Request('https://ghostslot.example/api/config'),tenv)).json()).turnstileSiteKey,'site_fixture');
     assert.equal((await (await handle(new Request('https://ghostslot.example/api/config'),{...env,...platform})).json()).turnstileSiteKey,null);}
    finally{globalThis.fetch=realFetch;}}
   {// Unexpected failures land in a redacted 7-day error log; user input errors do not.
    const before=sqlite.prepare("SELECT COUNT(*) AS n FROM worker_state WHERE key LIKE 'err:%'").get().n;
    assert.equal((await api('business-service',{name:'',category:'x'},platform)).status,400);assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM worker_state WHERE key LIKE 'err:%'").get().n,before,'input errors are not logged');
    const logged=sqlite.prepare("SELECT value FROM worker_state WHERE key LIKE 'err:%'").all().map(r=>r.value).join(' ');assert.ok(logged.includes('"path"'),'earlier server failures were recorded');assert.ok(!/sk_test_|@example\.com/.test(logged),'error log is redacted');}
   {// Salon-to-salon referral link: a business created from it is counted for the inviter; bad codes are ignored.
    const ref=(await api('state',undefined,platform)).data.business.referral;assert.match(ref.code,/^[a-f0-9]{10}$/);
    const create=r=>handle(new Request('https://ghostslot.example/api/business-create',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://ghostslot.example'},body:JSON.stringify({name:'Referred Studio',area:'Bishan',ref:r})}),{...env,...platform});
    assert.equal((await create(ref.code)).status,200);assert.equal((await create('not-a-code')).status,200);
    assert.equal((await api('state',undefined,platform)).data.business.referral.joined,ref.joined+1);}
   const strayKeys=refundKeys.length;
   assert.equal((await sendEvent({id:'evt_orphan',object:'event',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_orphan',object:'checkout.session',mode:'payment',livemode:false,payment_status:'paid',status:'complete',currency:'sgd',amount_total:8000,payment_intent:'pi_orphan',metadata:{ghostslot_demo:demoId,slot_id:extra.id,hold_id:'hold_long_gone',connected:'1'}}}})).status,200);
   assert.equal(refundKeys.length,strayKeys+1);assert.equal(refundKeys.at(-1),'orphan-pi_orphan','a payment for a lost hold is refunded once');assert.equal(refundForm.get('reverse_transfer'),'true');
   await sendEvent({id:'evt_orphan_again',object:'event',type:'checkout.session.completed',livemode:false,data:{object:{id:'cs_orphan',object:'checkout.session',mode:'payment',livemode:false,payment_status:'paid',status:'complete',currency:'sgd',amount_total:8000,payment_intent:'pi_orphan',metadata:{ghostslot_demo:demoId,slot_id:extra.id,hold_id:'hold_long_gone',connected:'1'}}}});
   assert.equal(refundKeys.at(-1),'orphan-pi_orphan');assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM events WHERE id='orphan-pi_orphan'").get().n,1);
   sqlite.prepare("DELETE FROM worker_state WHERE key='refill_last_run'").run();
   const tick=h=>handle(new Request('https://ghostslot.example/api/internal/tick',{method:'POST',body:'{}',headers:h}),{...env,...platform,TICK_SECRET:'tick_fixture_secret'});
   assert.equal((await tick({})).status,401,'tick needs the shared secret when one is set');assert.equal((await tick({'x-ghostslot-tick':'wrong'})).status,401);assert.equal((await tick({'x-ghostslot-tick':'tick_fixture_secret'})).status,200);
  }
  assert.equal((await api('state',undefined,platform)).data.business.connect.status,'none');
  const connectStart=await api('connect-start',{},platform);assert.equal(connectStart.status,200);assert.equal(connectStart.data.url,'https://connect.stripe.com/setup/fixture');
  const accountForm=accountForms.at(-1);assert.equal(accountForm.get('controller[stripe_dashboard][type]'),'express');assert.equal(accountForm.get('controller[requirement_collection]'),'stripe');
  assert.equal(accountForm.get('capabilities[card_payments][requested]'),'true');assert.equal(accountForm.get('capabilities[transfers][requested]'),'true');assert.equal(accountForm.get('type'),null,'deprecated type parameter not sent');
  assert.equal(linkForms.at(-1).get('type'),'account_onboarding');assert.equal(linkForms.at(-1).get('return_url'),'https://ghostslot.example/dashboard?connect=return');assert.equal(linkForms.at(-1).get('refresh_url'),'https://ghostslot.example/dashboard?connect=refresh');
  const businessAccount=[...accounts.values()].at(-1);
  await api('connect-start',{},platform);assert.equal(accountForms.length,1,'resuming onboarding reuses the same account');
  let connectState=await api('connect-check',{},platform);assert.equal(connectState.data.business.connect.status,'incomplete');assert.match(connectState.data.notice,/still needs/);
  // Before charges are enabled, payments are not routed to the unfinished account.
  {const pending=await api('business-cancellation',{serviceId:serviceA,date,time:'20:00'},platform);const s=(await api('auto-start',{slotId:pending.data.newSlot,windowSeconds:300},platform)).data.slots.find(x=>x.id===pending.data.newSlot);
   const offer=s.automation.offers.find(x=>x.status==='offered');assert.equal((await claim(s,offer,'checkout','',{},{STRIPE_CONNECTED_ACCOUNT_ID:'acct_fixture'})).status,200);assert.equal(checkoutForm.get('payment_intent_data[transfer_data][destination]'),null,'never the shared sample account');
   assert.equal(sqlite.prepare('SELECT connected FROM slots WHERE id=?').get(s.id).connected,0);}
  // account.updated from the Connect webhook endpoint marks it ready; an unknown account is ignored.
  Object.assign(businessAccount,{details_submitted:true,charges_enabled:true,payouts_enabled:true,requirements:{currently_due:[]}});
  assert.equal((await sendEvent({id:'evt_acct_other',object:'event',type:'account.updated',livemode:false,account:'acct_other',data:{object:accountObject('acct_other',{charges_enabled:true,metadata:{ghostslot_demo:'someone-else'}})}})).status,200);
  {const body=JSON.stringify({id:'evt_acct_connect',object:'event',type:'account.updated',livemode:false,account:'acct_other',data:{object:accountObject('acct_other')}});const t=Math.floor(Date.now()/1000);const sig=createHmac('sha256','whsec_connect_fixture').update(`${t}.${body}`).digest('hex');
   const signed=s=>handle(new Request('https://ghostslot.example/api/webhook',{method:'POST',body,headers:{'stripe-signature':`t=${t},v1=${sig}`}}),{...env,...platform,...s});
   assert.equal((await signed({})).status,400,'Connect endpoint secret not configured');assert.equal((await signed({STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_connect_fixture'})).status,200,'Connect endpoint secret accepted');}
  assert.equal((await sendEvent({id:'evt_acct_ready',object:'event',type:'account.updated',livemode:false,account:businessAccount.id,data:{object:businessAccount}})).status,200);
  connectState=(await api('state',undefined,platform)).data;assert.equal(connectState.business.connect.status,'ready');assert.equal(connectState.connectReady,true);assert.equal(connectState.business.connect.account,'…'+businessAccount.id.slice(-4));
  assert.equal((await api('connect-dashboard',{},platform)).data.url,'https://connect.stripe.com/express/fixture');

  // Leaving the waitlist preserves a payment already in progress and its receipt.
  const nextCancellation=await api('business-cancellation',{serviceId:serviceA,date,time:'19:00'},platform);
  slot=(await api('auto-start',{slotId:nextCancellation.data.newSlot,windowSeconds:300},platform)).data.slots.find(x=>x.id===nextCancellation.data.newSlot);
  let active=slot.automation.offers.find(x=>x.status==='offered');const ownRequest=sqlite.prepare('SELECT requests.customer_token FROM requests JOIN auto_offers ON auto_offers.request=requests.id WHERE auto_offers.id=?').get(active.id);
  const checkout=await claim(slot,active,'checkout');assert.equal(checkout.status,200);
  assert.equal(checkoutForm.get('payment_intent_data[transfer_data][destination]'),businessAccount.id,'customer payment goes to the business account');assert.equal(checkoutForm.get('payment_intent_data[application_fee_amount]'),'322','Stripe card fee (3.4% + S$0.50) passed through to the business; no GhostSlot commission');
  assert.equal(sqlite.prepare('SELECT connected FROM slots WHERE id=?').get(slot.id).connected,1,'refunds of this payment reverse the transfer');
  privateState=await publicCall('waitlist-status',ownRequest.customer_token,{action:'leave'});assert.equal(privateState.data.request.active,false);assert.equal(privateState.data.offers.find(x=>x.token===active.token).bookingStatus,'holding');
  assert.equal((await publicCall('offer',active.token)).data.offer.status,'offered');
  const paid=[...sessions.values()].at(-1);paid.status='complete';paid.payment_status='paid';
  assert.equal((await claim(slot,active,'verify',checkout.cookie,{sessionId:paid.id})).status,200);
  privateState=await publicCall('waitlist-status',ownRequest.customer_token);assert.equal(privateState.data.offers.find(x=>x.token===active.token).status,'claimed');assert.equal(privateState.data.offers.find(x=>x.token===active.token).bookingStatus,'paid');
  // Customer can't make it: one request, flagged to the owner; refund stays the owner's decision.
  privateState=await publicCall('waitlist-status',ownRequest.customer_token,{action:'cancel-request'});assert.equal(privateState.status,200,JSON.stringify(privateState.data));assert.equal(privateState.data.request.cancelRequested,true);
  await publicCall('waitlist-status',ownRequest.customer_token,{action:'cancel-request'});assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM events WHERE id=?").get('cxl-'+slot.id).n,1);
  assert.equal((await api('state',undefined,platform)).data.slots.find(x=>x.id===slot.id).cancelRequested,true);assert.equal((await api('state',undefined,platform)).data.slots.find(x=>x.id===slot.id).status,'paid','asking does not refund by itself');
  // Private calendar feed of paid bookings; rotating the address turns the old one off.
  {const first=(await api('calendar-link',{},platform)).data.calendarUrl;assert.match(first,/\/api\/calendar\?token=[a-f0-9]{48}$/);
   const feed=await handle(new Request(first),{...env,...platform});assert.equal(feed.status,200);assert.match(feed.headers.get('content-type'),/text\/calendar/);const ics=await feed.text();assert.match(ics,new RegExp('UID:'+slot.id+'@ghostslot'));assert.match(ics,/BEGIN:VCALENDAR[\s\S]*END:VCALENDAR/);
   const second=(await api('calendar-link',{},platform)).data.calendarUrl;assert.equal((await handle(new Request(first),{...env,...platform})).status,404,'old calendar address stops working');assert.equal((await handle(new Request(second),{...env,...platform})).status,200);}
  // Instant Payouts on the business's own account.
  {const instant=await api('connect-instant-payout',{},platform);assert.equal(instant.status,200);assert.match(instant.data.notice,/S\$76\.78/);assert.equal(payoutForms.at(-1).get('method'),'instant');assert.equal(payoutForms.at(-1).get('amount'),'7678');}

  await api('service-archive',{serviceId:serviceOther},platform);assert.equal((await publicCall('waitlist',tokenA)).data.services.some(x=>x.id===serviceOther),false);
  assert.equal((await publicCall('waitlist',tokenA,{...joinBody,serviceId:serviceOther})).status,404);
  assert.equal((await api('business-cancellation',{serviceId:serviceOther,date,time:'18:00'},platform)).status,409);
  const preservedCount=(await api('state',undefined,platform)).data.slots.length;
  assert.equal((await api('demo-start',{},platform)).data.business,null);assert.equal((await api('state',undefined,platform)).data.slots.length,4);
  assert.equal((await api('business-resume',{key:newKey},platform)).data.slots.length,preservedCount);
  const proofBusiness=(await api('business-create',{name:'Receipt attribution',area:'Marsiling'},platform)).data;
  const proofService=(await api('business-service',{name:'Maths',category:'Tutoring',duration:60,price:8000},platform)).data.newService;
  const proofBody={...joinBody,serviceId:proofService};
  const firstCustomer=(await publicCall('waitlist',proofBusiness.business.waitlistToken,{...proofBody,name:'Jamie'})).data.customerToken;
  const secondCustomer=(await publicCall('waitlist',proofBusiness.business.waitlistToken,{...proofBody,name:'Maya'})).data.customerToken;
  const proofSlot=(await api('business-cancellation',{serviceId:proofService,date,time:'18:00'},platform)).data.newSlot;
  slot=(await api('auto-start',{slotId:proofSlot,windowSeconds:300},platform)).data.slots[0];
  await publicCall('offer',slot.automation.offers[0].token,{action:'decline'});
  assert.equal((await claim(slot,slot.automation.offers[1],'simulate')).status,200);
  assert.equal((await publicCall('waitlist-status',firstCustomer)).data.offers[0].bookingStatus,undefined,'Jamie cannot see Maya payment as own');
  assert.equal((await publicCall('waitlist-status',firstCustomer)).data.offers[0].status,'declined');
  assert.equal((await publicCall('waitlist-status',secondCustomer)).data.offers[0].bookingStatus,'paid');
  assert.equal((await publicCall('waitlist-status',secondCustomer)).data.request.active,false);
  assert.equal((await publicCall('waitlist-status',secondCustomer)).data.request.fulfilled,true);
  const secondRequest=sqlite.prepare('SELECT * FROM requests WHERE customer_token=?').get(secondCustomer);assert.ok(secondRequest.consent_at,'fulfillment retains consent history');
  const laterSlot=(await api('business-cancellation',{serviceId:proofService,date,time:'19:00'},platform)).data.newSlot;
  const laterCampaign=(await api('auto-start',{slotId:laterSlot,windowSeconds:300},platform)).data.slots.find(x=>x.id===laterSlot).automation;
  assert.equal(laterCampaign.offers.some(x=>x.name==='Maya'),false,'fulfilled request receives no later cancellation offers');
  await api('refund',{slotId:proofSlot},platform);
  assert.equal((await publicCall('waitlist-status',secondCustomer)).data.request.active,false,'refund does not reactivate request');
  assert.equal((await publicCall('waitlist-status',secondCustomer)).data.request.fulfilled,false);
  // A separate completed booking remains attributed only to its customer.
  slot=(await api('state',undefined,platform)).data.slots.find(x=>x.id===laterSlot);
  const laterOffer=slot.automation.offers.find(x=>x.status==='offered');
  assert.equal(laterOffer.name,'Jamie');assert.equal((await claim(slot,laterOffer,'simulate')).status,200);
  await api('complete',{slotId:laterSlot},platform);
  assert.equal((await publicCall('waitlist-status',firstCustomer)).data.offers.find(x=>x.token===laterOffer.token).bookingStatus,'completed');
  assert.equal((await publicCall('waitlist-status',firstCustomer)).data.offers.find(x=>x.token!==laterOffer.token).bookingStatus,undefined);
  console.log('PASS: referral link, error log, optional Turnstile, automatic price drop to a floor, 30-minute lead time, real offer windows that shorten near start time, stray-payment auto-refunds, tick secret, no shared-account payouts, customer cancel requests, private calendar feed, Instant Payouts, required contact + dedupe, honeypot, private budgets, multi-staff openings, Checkout hold cap, one-tap claim, 14-day plan gate, signed-out state, VIP-first offers, last-minute price drop re-matching, first-S$100 tracker, empty business onboarding, hashed recovery/rotation, tenant and service isolation, real date/consent checks, private/public separation, idempotent cancellations, late waitlist joins, leave/hold safety, archival and explicit demo switching.');
  }
  console.log('PASS: Stripe transport fixtures, atomic holds, amount verification, signed webhook replay, Connect fee/refund parameters, failure rollback, cancellation, completion accounting. Real Stripe credentials still required for an end-to-end Checkout test.');
} finally {
  globalThis.fetch = originalFetch;
  sqlite.close();
}
