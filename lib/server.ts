import Stripe from 'stripe';
import { sampleSlots, tomorrow, categories, areas, matches, fee, type Slot, type Want } from './model';

type Env={DB?:D1Database;STRIPE_SECRET_KEY?:string;STRIPE_WEBHOOK_SECRET?:string;STRIPE_CONNECTED_ACCOUNT_ID?:string;APP_URL?:string};
const json=(data:unknown,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const id=()=>crypto.randomUUID();
const ready=(env:Env)=>Boolean(env.STRIPE_SECRET_KEY&&/^(sk_test_|rk_test_|rkcs_test_)/.test(env.STRIPE_SECRET_KEY));
function stripe(env:Env){if(!ready(env))throw new Error('Stripe test mode is not configured. Use simulation or add STRIPE_SECRET_KEY.');return new Stripe(env.STRIPE_SECRET_KEY!,{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:2});}
function db(env:Env){if(!env.DB)throw new Error('Database not configured. Apply the included database migration.');return env.DB;}
async function log(env:Env,demo:string,label:string,slot:string|null=null,eventId=id()){await db(env).prepare('INSERT OR IGNORE INTO events (id,demo,slot,label,at) VALUES (?,?,?,?,?)').bind(eventId,demo,slot,label,Date.now()).run();}
async function seed(env:Env){const demo=id(),date=tomorrow(),database=db(env);const statements=[database.prepare('INSERT INTO demos (id,created) VALUES (?,?)').bind(demo,Date.now())];
 for(const sample of sampleSlots){const slot=id();statements.push(database.prepare('INSERT INTO slots (id,demo,business,service,category,area,date,time,duration,price,original,status,connected) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)').bind(slot,demo,sample.business,sample.service,sample.category,sample.area,date,sample.time,sample.duration,sample.price,sample.price,sample.category==='Nails'?'cancelled':'released'));}
 const people=[['Jamie','Nails','Tanjong Pagar','17:00','20:00',9000],['Maya','Nails','Tanjong Pagar','17:30','20:00',7500],['Alex','Hair','Tanjong Pagar','17:00','20:00',7500],['Daniel','Hair','Tanjong Pagar','17:00','19:00',6500],['Priya','Massage','Orchard','18:00','21:00',11000],['Nora','Massage','Orchard','18:00','21:00',9000],['Chloe','Fitness','Bugis','18:00','20:00',5000],['Aaron','Fitness','Bugis','18:00','20:00',4000]];
 for(const [name,category,area,start,end,budget] of people)statements.push(database.prepare('INSERT INTO requests (id,demo,name,category,area,date,start,end,budget) VALUES (?,?,?,?,?,?,?,?,?)').bind(id(),demo,name,category,area,date,start,end,budget));
 await database.batch(statements);await log(env,demo,'Fresh demo created · 4 fictional businesses, 8 sample requests');return demo;
}
function cookie(request:Request){const token=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('ghostslot_demo='))?.split('=')[1];return token&&/^[a-f0-9-]{36}$/.test(token)?token:null;}
async function session(request:Request,env:Env){let demo=cookie(request);if(demo&&!await db(env).prepare('SELECT id FROM demos WHERE id=?').bind(demo).first())demo=null;return demo;}
async function slotFor(env:Env,demo:string,slotId:string){return await db(env).prepare('SELECT * FROM slots WHERE id=? AND demo=?').bind(slotId,demo).first<Slot>();}
async function fulfill(env:Env,cs:Stripe.Checkout.Session,eventId?:string){if(cs.livemode||cs.payment_status!=='paid')return false;const meta=cs.metadata||{};const row=await slotFor(env,meta.ghostslot_demo||'',meta.slot_id||'');if(!row||row.checkout!==cs.id||row.hold!==meta.hold_id||cs.currency!=='sgd'||cs.amount_total!==row.price)return false;
 const payment=typeof cs.payment_intent==='string'?cs.payment_intent:cs.payment_intent?.id||null;
 const updated=await db(env).prepare("UPDATE slots SET status='paid', payment=?, hold_until=NULL WHERE id=? AND status='holding' AND hold=?").bind(payment,row.id,row.hold).run();
 if(updated.meta.changes)await log(env,row.demo,'Stripe confirmed payment · booking secured',row.id,eventId);
 return ['paid','completed','refund_pending','refunded'].includes(row.status)||Boolean(updated.meta.changes);
}
async function refreshHold(env:Env,row:Slot){if(row.status!=='holding'||!row.hold_until||row.hold_until>Date.now())return;
 if(row.mode==='stripe_test'&&row.checkout){const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);if(cs.payment_status==='paid'){await fulfill(env,cs);return;}if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);}
 await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=?").bind(row.id,row.hold).run();await log(env,row.demo,'Checkout expired · slot available again',row.id);
}
async function applyRefund(env:Env,row:Slot,refund:Stripe.Refund){
 const status=refund.status==='succeeded'?'refunded':['failed','canceled'].includes(refund.status||'')?'paid':null;
 if(status)await db(env).prepare("UPDATE slots SET status=? WHERE id=? AND status='refund_pending' AND refund=?").bind(status,row.id,refund.id).run();
}
async function refreshRefund(env:Env,row:Slot){
 if(row.status==='refund_pending'&&row.mode==='stripe_test'&&row.refund)await applyRefund(env,row,await stripe(env).refunds.retrieve(row.refund));
}
async function snapshot(env:Env,demo:string){let rows=(await db(env).prepare('SELECT * FROM slots WHERE demo=? ORDER BY rowid').bind(demo).all<Slot>()).results;for(const row of rows){await refreshHold(env,row);await refreshRefund(env,row);}rows=(await db(env).prepare('SELECT * FROM slots WHERE demo=? ORDER BY rowid').bind(demo).all<Slot>()).results;
 const requests=(await db(env).prepare('SELECT * FROM requests WHERE demo=? ORDER BY rowid').bind(demo).all<Want>()).results;
 const events=(await db(env).prepare('SELECT id,label,at,slot FROM events WHERE demo=? ORDER BY at DESC, rowid DESC LIMIT 25').bind(demo).all()).results;
 const links=(await db(env).prepare('SELECT slot,token FROM slot_links WHERE slot IN (SELECT id FROM slots WHERE demo=?)').bind(demo).all<{slot:string;token:string}>()).results;
 return {slots:rows.map(({hold,checkout,payment,refund,...row})=>({...row,checkoutPending:Boolean(checkout),share_token:links.find(x=>x.slot===row.id)?.token||null})),requests,events,stripeReady:ready(env),connectReady:Boolean(env.STRIPE_CONNECTED_ACCOUNT_ID),webhookReady:Boolean(env.STRIPE_WEBHOOK_SECRET)};
}
async function webhook(request:Request,env:Env){if(!ready(env)||!env.STRIPE_WEBHOOK_SECRET)return json({error:'Webhook not configured'},503);let event:Stripe.Event;try{event=await stripe(env).webhooks.constructEventAsync(await request.text(),request.headers.get('stripe-signature')||'',env.STRIPE_WEBHOOK_SECRET,undefined,Stripe.createSubtleCryptoProvider());}catch{return json({error:'Invalid Stripe signature'},400);}if(event.livemode)return json({error:'Live events are not accepted by this demo'},400);
 if(await db(env).prepare('SELECT id FROM events WHERE id=?').bind(event.id).first())return json({received:true,duplicate:true});
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){await fulfill(env,event.data.object as Stripe.Checkout.Session,event.id);}
 if(event.type==='checkout.session.expired'){const cs=event.data.object as Stripe.Checkout.Session;const meta=cs.metadata||{};const row=await slotFor(env,meta.ghostslot_demo||'',meta.slot_id||'');if(row&&row.checkout===cs.id&&row.status==='holding'){const changed=await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=? AND checkout=?").bind(row.id,row.hold,cs.id).run();if(changed.meta.changes)await log(env,row.demo,'Stripe checkout expired · slot released',row.id,event.id);}}
 if(['refund.updated','refund.failed','refund.created'].includes(event.type)){const refund=event.data.object as Stripe.Refund;const row=await db(env).prepare('SELECT * FROM slots WHERE refund=?').bind(refund.id).first<Slot>();if(row){await applyRefund(env,row,refund);await log(env,row.demo,'Stripe refund status: '+refund.status,row.id,event.id);}}
 return json({received:true});
}
async function ensureLink(env:Env,slot:string){await db(env).prepare('INSERT OR IGNORE INTO slot_links (token,slot,created) VALUES (?,?,?)').bind(id(),slot,Date.now()).run();}
function claimCookie(request:Request){return request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('ghostslot_claim='))?.split('=')[1]||'';}
async function publicClaim(request:Request,env:Env){
 const url=new URL(request.url),token=url.searchParams.get('token')||'';
 if(!/^[a-f0-9-]{36}$/.test(token))return json({error:'This slot link is invalid.'},404);
 let row=await db(env).prepare('SELECT slots.* FROM slots JOIN slot_links ON slot_links.slot=slots.id WHERE slot_links.token=?').bind(token).first<Slot>();
 if(!row)return json({error:'This slot link could not be found.'},404);
 await refreshHold(env,row);await refreshRefund(env,row);row=(await slotFor(env,row.demo,row.id))!;
 const reply=(slot:Slot,extra:Record<string,unknown>={},headers:Record<string,string>={})=>json({slot:{business:slot.business,service:slot.service,category:slot.category,area:slot.area,date:slot.date,time:slot.time,duration:slot.duration,price:slot.price,status:slot.status},expired:new Date(slot.date+'T'+slot.time+':00+08:00').getTime()<=Date.now(),ownBooking:Boolean(slot.hold&&slot.hold===claimCookie(request)),stripeReady:ready(env),mode:slot.hold===claimCookie(request)?slot.mode:null,...extra},200,headers);
 if(request.method==='GET')return reply(row);
 if(request.method!=='POST')return json({error:'Not found'},404);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON is required'},415);
 const raw=await request.text();if(raw.length>2000)return json({error:'Request too large'},413);
 let body:any;try{body=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(body.action==='verify'||body.action==='cancel'){
  if(!row.hold||row.hold!==claimCookie(request))return json({error:'This checkout belongs to another visitor.'},403);
  if(!row.checkout||!ready(env))return json({error:'No Stripe checkout to check.'},409);
  if(body.action==='verify'&&body.sessionId!==row.checkout)return json({error:'Checkout does not match this booking.'},403);
  const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);
  if(cs.payment_status==='paid')await fulfill(env,cs);
  else if(body.action==='cancel'&&row.status==='holding'){
   if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);
   await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=?").bind(row.id,row.hold).run();
   await log(env,row.demo,'Customer cancelled slot-link Checkout · available again',row.id);
  }
  return reply((await slotFor(env,row.demo,row.id))!,{notice:cs.payment_status==='paid'?'Test payment verified.':body.action==='cancel'?'Checkout cancelled. No payment confirmed.':'Payment has not been confirmed yet.'});
 }
 if(!['simulate','checkout','decline'].includes(body.action))return json({error:'Unsupported action'},400);
 if(new Date(row.date+'T'+row.time+':00+08:00').getTime()<=Date.now())return json({error:'This appointment has passed.'},409);
 if(row.status!=='released')return json({error:'This slot is no longer available. Refresh to see its status.'},409);
 if(body.expectedPrice!==row.price)return json({error:'The offer price changed. Review the updated price before claiming.'},409);
 if(row.source==='booking_feed'&&(!row.checked_at||Date.now()-row.checked_at>15*60000))return json({error:'The business must refresh this opening before it can be booked.'},409);
 if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>40||body.accepted!==true)return json({error:'Enter a name or alias and confirm the appointment details.'},400);
 if(body.action==='checkout'&&!ready(env))return json({error:'Stripe test Checkout needs an account key. Use simulation.'},503);
 if(body.action==='decline')return reply(row,{notice:'Simulated card declined. The slot is still available; no booking or fee was created.'});
 const hold=id(),mode=body.action==='checkout'?'stripe_test':'simulation';
 const locked=await db(env).prepare("UPDATE slots SET status='holding',hold=?,hold_until=?,customer=?,mode=? WHERE id=? AND status='released'").bind(hold,Date.now()+31*60000,body.name.trim(),mode,row.id).run();
 if(!locked.meta.changes)return json({error:'Another customer just claimed this slot.'},409);
 const headers={'Set-Cookie':`ghostslot_claim=${hold}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${url.protocol==='https:'?'; Secure':''}`};
 if(body.action==='simulate'){
  await db(env).prepare("UPDATE slots SET status='paid',hold_until=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();
  await log(env,row.demo,'Simulation: shared slot link claimed · payment confirmed',row.id);
  return reply((await slotFor(env,row.demo,row.id))!,{ownBooking:true,mode:'simulation',notice:'Simulated payment successful. Your demo booking is confirmed.'},headers);
 }
 try{
  const origin=env.APP_URL||url.origin,base=`${origin}/claim?token=${token}`,destination=env.STRIPE_CONNECTED_ACCOUNT_ID;
  const cs=await stripe(env).checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card'],line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:row.price,product_data:{name:`${row.service} at ${row.business}`,description:`${row.date} · ${row.time} SGT · shared slot link · test booking`}}}],client_reference_id:row.id,metadata:{ghostslot_demo:row.demo,slot_id:row.id,hold_id:hold},payment_intent_data:{metadata:{ghostslot_demo:row.demo,slot_id:row.id},...(destination?{transfer_data:{destination}}:{})},expires_at:Math.floor(Date.now()/1000)+30*60,success_url:`${base}&checkout=success&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${base}&checkout=cancel`},{idempotencyKey:hold});
  await db(env).prepare('UPDATE slots SET checkout=?,connected=? WHERE id=? AND hold=?').bind(cs.id,destination?1:0,row.id,hold).run();
  await log(env,row.demo,'Shared slot link opened Stripe Checkout · payment pending',row.id);
  return json({url:cs.url},200,headers);
 }catch(error){await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,customer=NULL,mode=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();throw error;}
}

export async function handle(request:Request,env:Env){try{const url=new URL(request.url),path=url.pathname.replace('/api/','');
 if(path==='webhook'&&request.method==='POST')return await webhook(request,env);
 if(request.method==='POST'&&request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return json({error:'Origin not allowed'},403);
 if(path==='claim')return await publicClaim(request,env);
 let demo=await session(request,env);
 if(path==='state'&&request.method==='GET'){const fresh=!demo;demo=demo||await seed(env);return json(await snapshot(env,demo),200,fresh?{'Set-Cookie':`ghostslot_demo=${demo}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${url.protocol==='https:'?'; Secure':''}`}:{ });}
 if(!demo)return json({error:'Open GhostSlot to start your demo.'},401);
 if(request.method!=='POST')return json({error:'Not found'},404);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON is required'},415);
 const raw=await request.text();if(raw.length>8000)return json({error:'Request too large'},413);let body:Record<string,any>;try{body=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(path==='reset'){const rows=(await db(env).prepare("SELECT * FROM slots WHERE demo=? AND status='holding'").bind(demo).all<Slot>()).results;for(const row of rows){if(row.checkout&&ready(env)){const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);}}demo=await seed(env);return json(await snapshot(env,demo),200,{'Set-Cookie':`ghostslot_demo=${demo}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${url.protocol==='https:'?'; Secure':''}`});}
 if(path==='request'){const {name,category,area,date,start,end,budget}=body;const max=Number(budget);if(typeof name!=='string'||!name.trim()||name.length>40||!categories.includes(category)||!areas.includes(area)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end||!Number.isInteger(max)||max<1000||max>50000)return json({error:'Enter a name, valid service window, and budget between S$10 and S$500.'},400);
 const count=await db(env).prepare('SELECT COUNT(*) as n FROM requests WHERE demo=?').bind(demo).first<{n:number}>();if((count?.n||0)>=30)return json({error:'Demo limit reached. Reset to start again.'},400);const wantId=id();await db(env).prepare('INSERT INTO requests (id,demo,name,category,area,date,start,end,budget) VALUES (?,?,?,?,?,?,?,?,?)').bind(wantId,demo,name.trim(),category,area,date,start,end,max).run();await log(env,demo,'New customer request · '+category);return json({...await snapshot(env,demo),newRequest:wantId});}
 if(path==='import-feed'){
 const entries=body.slots;
 if(!Array.isArray(entries)||entries.length<1||entries.length>10)return json({error:'Import between 1 and 10 openings.'},400);
 const current=await db(env).prepare('SELECT COUNT(*) as n FROM slots WHERE demo=?').bind(demo).first<{n:number}>();
 if((current?.n||0)+entries.length>60)return json({error:'Demo inventory limit reached. Reset to start again.'},400);
 const statements=[];
 for(const entry of entries){
 const {key,business,service,category,area,date,time,duration,price}=entry||{};
 if(typeof key!=='string'||key.length<1||key.length>80||typeof business!=='string'||!business.trim()||business.length>80||typeof service!=='string'||!service.trim()||service.length>100||!categories.includes(category)||!areas.includes(area)||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(duration)||duration<15||duration>240||!Number.isInteger(price)||price<1000||price>50000||!Number.isFinite(new Date(date+'T'+time+':00+08:00').getTime())||new Date(date+'T'+time+':00+08:00').getTime()<=Date.now())return json({error:'Every opening needs a valid identifier, business, supported service and area, future date/time, duration (15–240 min), and price in cents (1000–50000).'},400);
 statements.push(db(env).prepare("INSERT INTO slots (id,demo,business,service,category,area,date,time,duration,price,original,status,source,source_key,checked_at,connected) VALUES (?,?,?,?,?,?,?,?,?,?,?,'released','booking_feed',?,?,0) ON CONFLICT(demo,source,source_key) DO UPDATE SET business=excluded.business,service=excluded.service,category=excluded.category,area=excluded.area,date=excluded.date,time=excluded.time,duration=excluded.duration,price=excluded.price,checked_at=excluded.checked_at WHERE slots.status='released'").bind(id(),demo,business.trim(),service.trim(),category,area,date,time,duration,price,price,key,Date.now()));
 }
 await db(env).batch(statements);await log(env,demo,'Booking feed imported · '+entries.length+' sample openings');
 return json({...await snapshot(env,demo),notice:'Feed imported. Openings are now searchable; held and booked slots were preserved.'});
 }
 const row=path==='verify'?await db(env).prepare('SELECT * FROM slots WHERE checkout=? AND demo=?').bind(String(body.sessionId||''),demo).first<Slot>():await slotFor(env,demo,String(body.slotId||''));if(!row)return json({error:'Slot not found in this demo.'},404);
 if(['release','checkout','simulate'].includes(path)&&new Date(row.date+'T'+row.time+':00+08:00').getTime()<=Date.now())return json({error:'This appointment has passed. Reset the demo for fresh slots.'},409);
 if(path==='release'){if(row.status!=='cancelled')return json({error:'This slot has already been released.'},409);const price=Number(body.price);if(!Number.isInteger(price)||price<1000||price>50000)return json({error:'Set a price between S$10 and S$500.'},400);await db(env).prepare("UPDATE slots SET status='released',price=? WHERE id=? AND status='cancelled'").bind(price,row.id).run();await ensureLink(env,row.id);await log(env,demo,'Slot link created · ready to share on WhatsApp · '+row.business,row.id);}
 else if(path==='share'){if(row.status!=='released')return json({error:'Release this slot before creating a link.'},409);await ensureLink(env,row.id);await log(env,demo,'Slot link ready · no WhatsApp message sent',row.id);}
 else if(path==='withdraw'){if(row.status!=='released')return json({error:'Only an unbooked slot can be withdrawn.'},409);await db(env).prepare("UPDATE slots SET status='cancelled' WHERE id=? AND status='released'").bind(row.id).run();await log(env,demo,'Offer withdrawn · no fee',row.id);}
 else if(path==='checkout'||path==='simulate'){if(row.source==='booking_feed'&&(!row.checked_at||Date.now()-row.checked_at>15*60000))return json({error:'This imported opening needs a fresh availability check. Refresh the sample feed before booking.'},409);if(row.status!=='released')return json({error:'This slot is no longer available. Refresh your matches.'},409);const want=await db(env).prepare('SELECT * FROM requests WHERE id=? AND demo=?').bind(String(body.requestId||''),demo).first<Want>();if(!want||!matches(row,want))return json({error:'This slot does not match the selected request.'},400);
 if(path==='checkout'&&!ready(env))return json({error:'Add your Stripe test secret key to activate hosted Checkout. Simulation remains available.'},503);
 if(path==='simulate'&&body.outcome==='decline'){await log(env,demo,'Simulation: card declined · slot remains available',row.id);return json({...await snapshot(env,demo),notice:'Payment declined. No booking or fee was created.'});}
 const hold=id(),mode=path==='checkout'?'stripe_test':'simulation';const locked=await db(env).prepare("UPDATE slots SET status='holding',hold=?,hold_until=?,customer=?,mode=? WHERE id=? AND status='released'").bind(hold,Date.now()+31*60000,want.name,mode,row.id).run();if(!locked.meta.changes)return json({error:'Someone else just claimed this slot.'},409);
 if(path==='simulate'){await db(env).prepare("UPDATE slots SET status='paid',hold_until=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();await log(env,demo,'Simulation: payment confirmed · '+want.name,row.id);}
 else {let cs:Stripe.Checkout.Session;try{const origin=env.APP_URL||url.origin;const destination=env.STRIPE_CONNECTED_ACCOUNT_ID;cs=await stripe(env).checkout.sessions.create({mode:'payment',allowed_payment_method_types:['card'],line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:row.price,product_data:{name:`${row.service} at ${row.business}`,description:`${row.date} · ${row.time} SGT · ${row.duration} minutes · Hackathon test booking`}}}],client_reference_id:row.id,metadata:{ghostslot_demo:demo,slot_id:row.id,hold_id:hold},payment_intent_data:{metadata:{ghostslot_demo:demo,slot_id:row.id},...(destination?{transfer_data:{destination}}:{})},expires_at:Math.floor(Date.now()/1000)+30*60,success_url:`${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${origin}/?checkout=cancel&slot=${row.id}`},{idempotencyKey:hold});}catch(error){await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,customer=NULL,mode=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();throw error;}
 await db(env).prepare('UPDATE slots SET checkout=?,connected=? WHERE id=? AND hold=?').bind(cs.id,env.STRIPE_CONNECTED_ACCOUNT_ID?1:0,row.id,hold).run();await log(env,demo,'Stripe Checkout created · slot reserved for 30 minutes',row.id);return json({url:cs.url});}}
 else if(path==='verify'){if(!row.checkout||row.checkout!==body.sessionId)return json({error:'Checkout does not belong to this booking.'},400);const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);const paid=await fulfill(env,cs);return json({...await snapshot(env,demo),notice:paid?'Stripe payment verified. Your booking is confirmed.':'Payment is not confirmed yet. Please refresh shortly.'});}
 else if(path==='cancel-checkout'){if(row.status==='holding'&&row.checkout){const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);if(cs.payment_status==='paid')await fulfill(env,cs);else{if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);const changed=await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=? AND checkout=?").bind(row.id,row.hold,row.checkout).run();if(changed.meta.changes)await log(env,demo,'Checkout cancelled · slot available again',row.id);}}}
 else if(path==='complete'){const changed=await db(env).prepare("UPDATE slots SET status='completed' WHERE id=? AND status='paid'").bind(row.id).run();if(!changed.meta.changes)return json({error:'Only a paid upcoming booking can be completed.'},409);await log(env,demo,'Appointment completed · recovered revenue recorded',row.id);}
 else if(path==='refund'){if(row.status!=='paid')return json({error:'This demo refunds upcoming paid bookings only.'},409);const changed=await db(env).prepare("UPDATE slots SET status='refund_pending',refund=NULL WHERE id=? AND status='paid'").bind(row.id).run();if(!changed.meta.changes)return json({error:'Refund already started.'},409);
 if(row.mode==='simulation'){await db(env).prepare("UPDATE slots SET status='refunded' WHERE id=?").bind(row.id).run();await log(env,demo,'Simulation: full refund · no fee earned',row.id);}
 else {try{if(!row.payment)throw new Error('Payment record missing. Contact the demo owner.');const refund=await stripe(env).refunds.create({payment_intent:row.payment,...(row.connected?{reverse_transfer:true}:{})},{idempotencyKey:`refund-${row.payment}-${row.refund||'initial'}`});await db(env).prepare("UPDATE slots SET refund=? WHERE id=? AND status='refund_pending' AND refund IS NULL").bind(refund.id,row.id).run();await applyRefund(env,row,refund);await refreshRefund(env,(await slotFor(env,demo,row.id))!);await log(env,demo,'Stripe refund '+refund.status,row.id);}catch(error){await db(env).prepare("UPDATE slots SET status='paid',refund=? WHERE id=? AND status='refund_pending' AND refund IS NULL").bind(row.refund,row.id).run();throw error;}}}
 else if(path==='duplicate'){if(!['paid','completed'].includes(row.status))return json({error:'Complete a test payment first.'},400);await log(env,demo,'Duplicate event ignored · no second booking',row.id,`duplicate-${row.id}`);}
 else return json({error:'Not found'},404);
 return json(await snapshot(env,demo));
 }catch(error){const message=error instanceof Error?error.message:'Unexpected error';return json({error:message.replace(/(?:sk|rk|rkcs)_(?:test|live)_[A-Za-z0-9]+/g,'[redacted]')},500);}}
