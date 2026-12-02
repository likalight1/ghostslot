import Stripe from 'stripe';
import {emailConfig,emailPreference,emailStatus,emailView,syncEmailAlerts,dispatchEmailAlerts,emailUnsubscribe,validEmail,sendEmail,type EmailEnv} from './email';
import {publicWhatsApp,whatsappPreference,whatsappStatus,whatsappWebhook,syncNotifications,dispatchNotifications,notificationView} from './notifications';
import {schedulerIdentity,type SchedulerEnv} from './scheduler-auth';
import type {WhatsAppEnv} from './whatsapp';
import { sampleSlots, tomorrow, categories, serviceCategories, areas, matches, minutes, fee, type Slot, type Want, type DepositRescue, type RescueStatus, type Automation, type AutoOffer } from './model';

type Env=WhatsAppEnv&SchedulerEnv&EmailEnv&{WHATSAPP_TWILIO_SANDBOX_JOIN_CODE?:string;WHATSAPP_MAX_DAILY_MESSAGES?:string;DB?:D1Database;STRIPE_SECRET_KEY?:string;STRIPE_WEBHOOK_SECRET?:string;STRIPE_CONNECTED_ACCOUNT_ID?:string;STRIPE_CONNECT_WEBHOOK_SECRET?:string;APP_URL?:string;TICK_SECRET?:string;TURNSTILE_SITE_KEY?:string;TURNSTILE_SECRET_KEY?:string};
const json=(data:unknown,status=200,headers:Record<string,string>={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const id=()=>crypto.randomUUID();
// Stripe's Singapore card price (3.4% + S$0.50) is passed through to the business on customer payments,
// so GhostSlot never loses money on a booking. GhostSlot's own commission stays at S$0.
export const processingFee=(cents:number)=>Math.ceil(cents*0.034)+50;
const SESSION_SECONDS=30*86400;
const FREE_DAYS=14,LEAD_MINUTES=30;
// Per-IP fixed-window rate limit stored in D1. Cloudflare always sends CF-Connecting-IP; local tests do not.
async function limited(env:Env,request:Request,bucket:string,max:number,windowMs:number){
 const ip=request.headers.get('cf-connecting-ip');if(!ip)return false;
 const key=`rl:${bucket}:${ip}:${Math.floor(Date.now()/windowMs)}`;
 await db(env).prepare("INSERT INTO worker_state (key,value,at) VALUES (?,'1',?) ON CONFLICT(key) DO UPDATE SET value=CAST(CAST(value AS INTEGER)+1 AS TEXT)").bind(key,Date.now()).run();
 const row=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind(key).first<{value:string}>();
 return Number(row?.value||0)>max;
}
const tooMany=()=>json({error:'Too many attempts from this connection. Please wait a few minutes and try again.'},429);
// Checkout for one booking: cards plus PayNow (Stripe's Singapore QR method). If the Stripe account cannot
// offer PayNow, fall back to cards so a booking is never blocked.
async function bookingCheckout(env:Env,params:Stripe.Checkout.SessionCreateParams,idempotencyKey:string){
 if(params.payment_intent_data?.transfer_data)params={...params,metadata:{...params.metadata,connected:'1'}};
 try{return await stripe(env).checkout.sessions.create({...params,allowed_payment_method_types:['card','paynow']},{idempotencyKey});}
 catch(error){if(!/paynow|payment method/i.test(error instanceof Error?error.message:''))throw error;console.error('PayNow unavailable, using cards only',error);
  return await stripe(env).checkout.sessions.create({...params,allowed_payment_method_types:['card']},{idempotencyKey:idempotencyKey+'-card'});}
}
const ready=(env:Env)=>Boolean(env.STRIPE_SECRET_KEY&&/^(sk_test_|rk_test_|rkcs_test_)/.test(env.STRIPE_SECRET_KEY));
function stripe(env:Env){if(!ready(env))throw new Error('Stripe test mode is not configured. Use simulation or add STRIPE_SECRET_KEY.');return new Stripe(env.STRIPE_SECRET_KEY!,{httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:2,timeout:10000});}
function db(env:Env){if(!env.DB)throw new Error('Database not configured. Apply the included database migration.');return env.DB;}
async function log(env:Env,demo:string,label:string,slot:string|null=null,eventId=id()){await db(env).prepare('INSERT OR IGNORE INTO events (id,demo,slot,label,at) VALUES (?,?,?,?,?)').bind(eventId,demo,slot,label,Date.now()).run();}
async function seed(env:Env){const demo=id(),date=tomorrow(),database=db(env);const statements=[database.prepare('INSERT INTO demos (id,created) VALUES (?,?)').bind(demo,Date.now())];
 for(const sample of sampleSlots){const slot=id();statements.push(database.prepare('INSERT INTO slots (id,demo,business,service,category,area,date,time,duration,price,original,status,connected) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)').bind(slot,demo,sample.business,sample.service,sample.category,sample.area,date,sample.time,sample.duration,sample.price,sample.price,sample.category==='Nails'?'cancelled':'released'));}
 const people=[['Jamie','Nails','Tanjong Pagar','17:00','20:00',9000],['Maya','Nails','Tanjong Pagar','17:30','20:00',9000],['Wei Ling','Nails','Tanjong Pagar','18:30','20:00',9000],['Sarah','Nails','Tanjong Pagar','17:00','20:00',6000],['Ken','Nails','Bugis','17:00','20:00',9000],['Alex','Hair','Tanjong Pagar','17:00','20:00',7500],['Daniel','Hair','Tanjong Pagar','17:00','19:00',6500],['Priya','Massage','Orchard','18:00','21:00',11000],['Nora','Massage','Orchard','18:00','21:00',9000],['Chloe','Fitness','Bugis','18:00','20:00',5000],['Aaron','Fitness','Bugis','18:00','20:00',4000]];
 for(const [name,category,area,start,end,budget] of people)statements.push(database.prepare('INSERT INTO requests (id,demo,name,category,area,date,start,end,budget) VALUES (?,?,?,?,?,?,?,?,?)').bind(id(),demo,name,category,area,date,start,end,budget));
 await database.batch(statements);await log(env,demo,'Fresh demo created · 4 fictional businesses, 11 sample requests');return demo;
}
function cookie(request:Request){const token=request.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith('ghostslot_demo='))?.split('=')[1];return token&&/^[a-f0-9-]{36}$/.test(token)?token:null;}
async function session(request:Request,env:Env){let demo=cookie(request);if(demo&&!await db(env).prepare('SELECT id FROM demos WHERE id=?').bind(demo).first())demo=null;return demo;}
async function slotFor(env:Env,demo:string,slotId:string){return await db(env).prepare('SELECT * FROM slots WHERE id=? AND demo=?').bind(slotId,demo).first<Slot>();}
type BusinessRow={demo:string;name:string;area:string;public_token:string;recovery_hash:string;address:string|null;phone:string|null;owner_email:string|null};
type ServiceRow={id:string;demo:string;name:string;category:string;duration:number;price:number;active:number};
const businessFor=(env:Env,demo:string)=>db(env).prepare('SELECT * FROM business_profiles WHERE demo=?').bind(demo).first<BusinessRow>();
const businessView=(b:BusinessRow)=>({name:b.name,area:b.area,address:b.address||null,phone:b.phone||null});
const serviceView=(s:ServiceRow)=>({id:s.id,name:s.name,category:s.category,duration:s.duration,price:s.price});
const ownerCookie=(request:Request,demo:string)=>({'Set-Cookie':`ghostslot_demo=${demo}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${new URL(request.url).protocol==='https:'?'; Secure':''}`});
class InputError extends Error{constructor(message:string,public status=400){super(message);}}
async function readInput(request:Request){
 if(!request.headers.get('content-type')?.includes('application/json'))throw new InputError('JSON is required',415);
 const raw=await request.text();if(raw.length>8000)throw new InputError('Request too large',413);
 let body:any;try{body=JSON.parse(raw);}catch{throw new InputError('Invalid JSON');}
 if(!body||typeof body!=='object'||Array.isArray(body))throw new InputError('A JSON object is required');return body as Record<string,any>;
}
const boundedText=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max;
const optionalText=(v:unknown,max:number)=>v===undefined||v===null||(typeof v==='string'&&v.trim().length<=max);
const cleanOptional=(v:unknown)=>typeof v==='string'&&v.trim()?v.trim():null;
const validPhone=(v:unknown)=>v===undefined||v===null||v===''||(typeof v==='string'&&/^\+?[0-9 ()-]{6,20}$/.test(v.trim()));
function calendarTime(date:unknown,time:unknown):number|null{
 if(typeof date!=='string'||typeof time!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const day=new Date(date+'T00:00:00Z');if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==date)return null;
 return new Date(date+'T'+time+':00+08:00').getTime();
}
const futureWithinYear=(stamp:number|null)=>stamp!==null&&stamp>Date.now()&&stamp<=Date.now()+365*86400000;
const newRecovery=()=>`gsr_${Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,'0')).join('')}`;
const hashRecovery=async(key:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))).map(x=>x.toString(16).padStart(2,'0')).join('');
async function businessAuth(request:Request,env:Env,path:string){
 if(request.method!=='POST')return json({error:'POST is required'},405);const body=await readInput(request);
 if(path==='business-resume'){
  if(typeof body.key!=='string'||!/^gsr_[a-f0-9]{64}$/.test(body.key))return json({error:'This recovery key is invalid.'},401);
  const business=await db(env).prepare('SELECT * FROM business_profiles WHERE recovery_hash=?').bind(await hashRecovery(body.key)).first<BusinessRow>();
  if(!business)return json({error:'This recovery key is invalid or has been replaced.'},401);
  return json(await snapshot(env,business.demo),200,ownerCookie(request,business.demo));
 }
 if(path==='business-login-request'){
  // Always the same answer, so the endpoint cannot be used to discover which emails own a business.
  const generic=json({notice:'If that email belongs to a GhostSlot business, a login link is on its way. It works for 15 minutes.'});
  if(await limited(env,request,'login',5,3600000))return tooMany();
  if(!emailConfig(env).ready)return json({error:'Email login is not switched on for this site yet. Use your recovery key.'},503);
  if(!validEmail(body.email))return generic;
  const business=await db(env).prepare('SELECT * FROM business_profiles WHERE owner_email=?').bind(body.email.trim().toLowerCase()).first<BusinessRow>();
  if(!business)return generic;
  const token=newRecovery().slice(4),origin=env.APP_URL||new URL(request.url).origin;
  await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?)').bind('login:'+await hashRecovery(token),business.demo,Date.now()+15*60000).run();
  const link=`${origin}/dashboard?login=${token}`;
  await sendEmail(env,{to:business.owner_email!,subject:`Your GhostSlot login link for ${business.name}`,text:`Open this link within 15 minutes to sign in to ${business.name} on GhostSlot:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,html:`<p>Open this link within 15 minutes to sign in to <b>${escapeHtml(business.name)}</b> on GhostSlot:</p><p><a href="${link}">Sign in to GhostSlot</a></p><p>If you did not ask for this, you can ignore this email.</p>`,idempotencyKey:'login-'+token,unsubscribeUrl:origin+'/privacy'});
  return generic;
 }
 if(path==='business-login'){
  if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))return json({error:'This login link is invalid.'},401);
  const key='login:'+await hashRecovery(body.token);
  const row=await db(env).prepare('SELECT value,at FROM worker_state WHERE key=?').bind(key).first<{value:string;at:number}>();
  await db(env).prepare('DELETE FROM worker_state WHERE key=?').bind(key).run();
  if(!row||row.at<Date.now())return json({error:'This login link has expired or was already used. Ask for a new one.'},401);
  return json(await snapshot(env,row.value),200,ownerCookie(request,row.value));
 }
 if(await limited(env,request,'create',5,3600000))return tooMany();
 if(!boundedText(body.name,80)||!boundedText(body.area,80))return json({error:'Enter a business name and area, each between 1 and 80 characters.'},400);
 if(!optionalText(body.address,160)||!validPhone(body.phone)||(body.ownerEmail&&!validEmail(body.ownerEmail)))return json({error:'Check the address (up to 160 characters), phone number and email.'},400);
 const demo=id(),key=newRecovery();
 await db(env).batch([
  db(env).prepare('INSERT INTO demos (id,created) VALUES (?,?)').bind(demo,Date.now()),
  db(env).prepare('INSERT INTO business_profiles (demo,name,area,public_token,recovery_hash,address,phone,owner_email) VALUES (?,?,?,?,?,?,?,?)').bind(demo,body.name.trim(),body.area.trim(),id(),await hashRecovery(key),cleanOptional(body.address),cleanOptional(body.phone),validEmail(body.ownerEmail)?body.ownerEmail.trim().toLowerCase():null),
 ]);
 await log(env,demo,'Business workspace created · no sample services, customers or appointments');
 // Salon-to-salon referral: remember which business's link brought this one (only a short code, never the inviter's id).
 if(typeof body.ref==='string'&&/^[a-f0-9]{10}$/.test(body.ref))await db(env).prepare('INSERT OR IGNORE INTO worker_state (key,value,at) VALUES (?,?,?)').bind('ref:'+demo,body.ref,Date.now()).run();
 return json({...await snapshot(env,demo),recoveryKey:key},200,ownerCookie(request,demo));
}
async function ownerBusinessAction(request:Request,env:Env,demo:string,path:string,body:Record<string,any>,business:BusinessRow){
 if(path==='business-profile'){
  if(!boundedText(body.area,80)||!optionalText(body.address,160)||!validPhone(body.phone)||(body.ownerEmail&&!validEmail(body.ownerEmail)))return json({error:'Enter an area, and check the address (up to 160 characters), phone number and email.'},400);
  await db(env).prepare('UPDATE business_profiles SET area=?,address=?,phone=?,owner_email=? WHERE demo=?').bind(body.area.trim(),cleanOptional(body.address),cleanOptional(body.phone),validEmail(body.ownerEmail)?body.ownerEmail.trim().toLowerCase():null,demo).run();
  return json({...await snapshot(env,demo),notice:'Business details saved. Customers see your address and phone once they have booked.'});
 }
 if(path==='calendar-link'){
  // A private, revocable iCal address. Rotating it turns the old one off.
  const token=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
  await db(env).batch([db(env).prepare("DELETE FROM worker_state WHERE key LIKE 'cal:%' AND value=?").bind(demo),db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?)').bind('cal:'+await hashRecovery(token),demo,Date.now())]);
  return json({...await snapshot(env,demo),calendarUrl:`${env.APP_URL||new URL(request.url).origin}/api/calendar?token=${token}`,notice:'Calendar address ready. Add it to Google Calendar, Apple Calendar or Outlook as a subscription. Any older address stops working.'});
 }
 if(path==='business-recovery'){
  const key=newRecovery();await db(env).prepare('UPDATE business_profiles SET recovery_hash=? WHERE demo=?').bind(await hashRecovery(key),demo).run();
  return json({...await snapshot(env,demo),recoveryKey:key});
 }
 // Last-minute price drop: the owner lowers an unclaimed opening by 10–30% of its listed price. The next tick re-matches,
 // so customers whose budget only fits the new price join the queue behind anyone already waiting.
 if(path==='slot-auto-drop'){
  // Automatic price drop: the price steps down as the appointment nears, never below the owner's floor.
  const percent=Number(body.floorPercent);if(![0,10,20,30].includes(percent))return json({error:'Choose a lowest price of 10%, 20% or 30% off, or turn it off.'},400);
  const row=await db(env).prepare("SELECT * FROM slots WHERE id=? AND demo=? AND source='business'").bind(String(body.slotId||''),demo).first<Slot>();
  if(!row)return json({error:'That opening was not found.'},404);
  if(percent===0){await db(env).prepare('DELETE FROM worker_state WHERE key=?').bind('floor:'+row.id).run();return json({...await snapshot(env,demo),notice:'Automatic price drop turned off. The current price stays.'});}
  if(row.status!=='released')return json({error:'Automatic price drop works on open, unclaimed openings.'},409);
  const floor=dropPrice(row.original,percent);
  await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind('floor:'+row.id,String(floor),Date.now()).run();
  await autoDrop(env,row);
  return json({...await snapshot(env,demo),notice:`Automatic price drop on. The price steps down as the time nears: −10% inside 3 hours, −20% inside 90 minutes, and ${'S$'+(floor/100).toFixed(2)} inside 45 minutes.`});
 }
 if(path==='slot-price-drop'){
  const percent=Number(body.percent);if(![10,20,30].includes(percent))return json({error:'Choose a 10%, 20% or 30% price drop.'},400);
  const row=await db(env).prepare("SELECT * FROM slots WHERE id=? AND demo=? AND source='business'").bind(String(body.slotId||''),demo).first<Slot>();
  if(!row)return json({error:'That opening was not found.'},404);
  const price=dropPrice(row.original,percent);
  if(price>=row.price)return json({error:'The opening is already at or below that price.'},409);
  const result=await db(env).prepare("UPDATE slots SET price=? WHERE id=? AND status='released' AND checkout IS NULL").bind(price,row.id).run();
  if(!result.meta?.changes)return json({error:'This opening is being claimed or is no longer open, so its price cannot change.'},409);
  await log(env,demo,`Last-minute price drop · ${percent}% off · now ${'S$'+(price/100).toFixed(2)}`,row.id);
  const updated=(await slotFor(env,demo,row.id))!;await advanceAuto(env,updated);
  return json({...await snapshot(env,demo),notice:`Price dropped ${percent}%. Customers whose budget now fits are added to the queue.`});
 }
 // VIP regulars are offered openings before everyone else (queued in VIP-first, then join order).
 if(path==='business-vip'){
  const result=await db(env).prepare('UPDATE requests SET vip=? WHERE id=? AND demo=?').bind(body.vip?1:0,String(body.requestId||''),demo).run();
  if(!result.meta?.changes)return json({error:'That waitlist request was not found.'},404);
  return json({...await snapshot(env,demo),notice:body.vip?'Marked as VIP. They get future openings first.':'VIP removed.'});
 }
 if(path==='business-service'){
  if(!boundedText(body.name,100)||!serviceCategories.includes(body.category)||!Number.isInteger(body.duration)||body.duration<15||body.duration>240||!Number.isInteger(body.price)||body.price<1000||body.price>50000)return json({error:'Enter a service name, supported category, duration of 15–240 minutes and price of S$10–S$500 in cents.'},400);
  const serviceId=id();await db(env).prepare('INSERT INTO services (id,demo,name,category,duration,price,active) VALUES (?,?,?,?,?,?,1)').bind(serviceId,demo,body.name.trim(),body.category,body.duration,body.price).run();
  return json({...await snapshot(env,demo),newService:serviceId});
 }
 const service=await db(env).prepare('SELECT * FROM services WHERE id=? AND demo=?').bind(String(body.serviceId||''),demo).first<ServiceRow>();
 if(!service)return json({error:'Service not found in this business.'},404);
 if(path==='service-archive'){await db(env).prepare('UPDATE services SET active=0 WHERE id=? AND demo=?').bind(service.id,demo).run();return json(await snapshot(env,demo));}
 if(!service.active)return json({error:'Choose an active service.'},409);
 if(!futureWithinYear(calendarTime(body.date,body.time)))return json({error:'Choose a real calendar date and future Singapore time within 365 days.'},400);
 if(minutes(body.time)+service.duration>1440)return json({error:'The full service must finish on the same calendar day.'},400);
 if((calendarTime(body.date,body.time)||0)-Date.now()<LEAD_MINUTES*60000)return json({error:`Openings need at least ${LEAD_MINUTES} minutes' notice so a customer can pay and get there.`},400);
 // A repeated save of the same opening is idempotent (double clicks, retries). A second staff member free at the
 // same time is an explicit extra opening: the owner confirms it and the key gets a seat suffix.
 const base=`${service.id}:${body.date}:${body.time}`;
 // A range, not LIKE: D1 caps LIKE patterns at 50 bytes and this key is longer.
 const existing=(await db(env).prepare("SELECT COUNT(*) AS n FROM slots WHERE demo=? AND source='business' AND (source_key=? OR (source_key>? AND source_key<?))").bind(demo,base,base+':',base+';').first<{n:number}>())?.n||0;
 if(existing&&body.another!==true){const first=await db(env).prepare("SELECT id FROM slots WHERE demo=? AND source='business' AND source_key=?").bind(demo,base).first<{id:string}>();
  return json({...await snapshot(env,demo),newSlot:first?.id,duplicate:true,notice:`You already saved a ${service.name} opening at ${body.time} on that day. If another staff member is also free then, add it as a second opening.`});}
 const key=existing?`${base}:${existing+1}`:base,slot=id();
 await db(env).prepare("INSERT OR IGNORE INTO slots (id,demo,business,service,category,area,date,time,duration,price,original,status,source,source_key,service_id,connected) SELECT ?,?,?,?,?,?,?,?,?,?,?,'cancelled','business',?,?,0 WHERE EXISTS (SELECT 1 FROM services WHERE id=? AND demo=? AND active=1)").bind(slot,demo,business.name,service.name,service.category,business.area,body.date,body.time,service.duration,service.price,service.price,key,service.id,service.id,demo).run();
 const created=await db(env).prepare("SELECT id FROM slots WHERE demo=? AND source='business' AND source_key=?").bind(demo,key).first<{id:string}>();
 if(!created)return json({error:'This service was archived before the cancellation could be created.'},409);
 if(body.offerNow===true){
  // One step for the owner: saving the cancellation starts sequential offers straight away.
  const row=await db(env).prepare('SELECT * FROM slots WHERE id=? AND demo=?').bind(created.id,demo).first<Slot>();
  if(row){const started=await startAuto(env,row,body.windowSeconds);if(started.ok){const result=await started.json() as Record<string,unknown>;return json({...result,newSlot:created.id,notice:'Cancellation saved. Offers are going to your matching waitlist, one person at a time.'});}
   const problem=await started.json().catch(()=>({})) as {error?:string};return json({...await snapshot(env,demo),newSlot:created.id,notice:'Cancellation saved, but offers did not start: '+(problem.error||'please start them below.')});}
 }
 return json({...await snapshot(env,demo),newSlot:created.id});
}
// Cloudflare Turnstile, only when both keys are configured. Without them the honeypot and rate limits still apply.
async function humanCheck(env:Env,request:Request,token:unknown){
 if(!env.TURNSTILE_SECRET_KEY||!env.TURNSTILE_SITE_KEY)return true;
 if(typeof token!=='string'||!token||token.length>2048)return false;
 const form=new FormData();form.set('secret',env.TURNSTILE_SECRET_KEY);form.set('response',token);const ip=request.headers.get('cf-connecting-ip');if(ip)form.set('remoteip',ip);
 try{const res=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:form,signal:AbortSignal.timeout(8000)});const out=await res.json() as {success?:boolean};return out.success===true;}catch{return false;}
}
async function publicWaitlist(request:Request,env:Env){
 const token=new URL(request.url).searchParams.get('token')||'';
 if(!/^[a-f0-9-]{36}$/.test(token))return json({error:'This business waitlist link is invalid.'},404);
 const business=await db(env).prepare('SELECT * FROM business_profiles WHERE public_token=?').bind(token).first<BusinessRow>();
 if(!business)return json({error:'This business waitlist could not be found.'},404);
 if(request.method==='GET'){
  const services=(await db(env).prepare('SELECT * FROM services WHERE demo=? AND active=1 ORDER BY rowid').bind(business.demo).all<ServiceRow>()).results;
  return json({business:businessView(business),services:services.map(serviceView),whatsapp:publicWhatsApp(env),email:{available:emailConfig(env).ready}});
 }
 if(request.method!=='POST')return json({error:'Not found'},405);const body=await readInput(request);
 if(typeof body.website==='string'&&body.website.trim())return json({error:'Your request could not be saved.'},400); // honeypot field bots fill in
 if(!(await humanCheck(env,request,body.turnstileToken)))return json({error:'Please complete the quick “I’m human” check and try again.'},400);
 if(await limited(env,request,'join:'+business.demo,8,3600000))return tooMany();
 const service=await db(env).prepare('SELECT * FROM services WHERE id=? AND demo=? AND active=1').bind(String(body.serviceId||''),business.demo).first<ServiceRow>();
 if(!service)return json({error:'Choose an active service from this business.'},404);
 const start=calendarTime(body.date,body.start),end=calendarTime(body.date,body.end);
 // Optional flexible range: any day from date up to dateTo (at most 14 days in total).
 const dateTo=body.dateTo===undefined||body.dateTo===null||body.dateTo===''||body.dateTo===body.date?null:body.dateTo;
 if(dateTo!==null&&(calendarTime(dateTo,'12:00')===null||calendarTime(body.date,'12:00')===null||String(dateTo)<String(body.date)||calendarTime(dateTo,'12:00')!-calendarTime(body.date,'12:00')!>13*86400000))return json({error:'Choose an end date on or after your first date, at most 14 days in total.'},400);
 if(!boundedText(body.name,40)||body.consent!==true||!futureWithinYear(end)||start===null||start>=end!||end!-start<service.duration*60000||!Number.isInteger(body.budget)||body.budget<1000||body.budget>50000)return json({error:'Enter your name, a valid future date/window that fits the full service, a S$10–S$500 budget, and explicit waitlist consent.'},400);
 if(!validEmail(body.email))return json({error:'Enter your email so you can get your private link back if you lose it.'},400);
 const contact=body.email.trim().toLowerCase();
 // One active request per person and service: joining again updates the existing request instead of queueing twice.
 const prior=await db(env).prepare('SELECT id,customer_token FROM requests WHERE demo=? AND service_id=? AND contact_email=? AND active=1').bind(business.demo,service.id,contact).first<{id:string;customer_token:string}>();
 if(prior){
  await db(env).prepare('UPDATE requests SET name=?,date=?,start=?,end=?,budget=?,date_to=?,consent_at=? WHERE id=?').bind(body.name.trim(),body.date,body.start,body.end,body.budget,dateTo,Date.now(),prior.id).run();
  if(body.whatsappConsent===true)await whatsappPreference(env,prior.id,true);
  if(body.emailConsent===true&&emailConfig(env).ready)await emailPreference(env,prior.id,contact);
  return json({customerToken:prior.customer_token,updated:true});
 }
 const customerToken=id(),requestId=id();
 const created=await db(env).prepare('INSERT INTO requests (id,demo,name,category,area,date,start,end,budget,service_id,consent_at,active,customer_token,date_to,contact_email) SELECT ?,?,?,?,?,?,?,?,?,?,?,1,?,?,? WHERE EXISTS (SELECT 1 FROM services WHERE id=? AND demo=? AND active=1)').bind(requestId,business.demo,body.name.trim(),service.category,business.area,body.date,body.start,body.end,body.budget,service.id,Date.now(),customerToken,dateTo,contact,service.id,business.demo).run();
 if(!created.meta.changes)return json({error:'This service was archived before your request could be saved.'},409);
 if(body.whatsappConsent===true)await whatsappPreference(env,requestId,true);
 if(body.emailConsent===true&&emailConfig(env).ready)await emailPreference(env,requestId,contact);
 // Customer signup never replaces the merchant session cookie.
 return json({customerToken});
}
// "I lost my link": emails every active private link for that address on this business's waitlist.
async function waitlistLink(request:Request,env:Env){
 if(request.method!=='POST')return json({error:'POST required'},405);const body=await readInput(request);
 const business=await db(env).prepare('SELECT * FROM business_profiles WHERE public_token=?').bind(String(body.token||'')).first<BusinessRow>();
 if(!business)return json({error:'This business waitlist could not be found.'},404);
 if(await limited(env,request,'link',5,3600000))return tooMany();
 if(!emailConfig(env).ready)return json({error:`Email is not switched on for this site yet. Ask ${business.name} to look up your request.`},503);
 const generic=json({notice:'If that email is on this waitlist, your private link is on its way.'});
 if(!validEmail(body.email))return generic;
 const rows=(await db(env).prepare('SELECT requests.customer_token,services.name AS service,requests.date FROM requests JOIN services ON services.id=requests.service_id WHERE requests.demo=? AND requests.contact_email=? AND requests.active=1').bind(business.demo,body.email.trim().toLowerCase()).all<{customer_token:string;service:string;date:string}>()).results;
 if(!rows.length)return generic;
 const origin=env.APP_URL||new URL(request.url).origin,links=rows.map(r=>({label:`${r.service} from ${r.date}`,url:`${origin}/waitlist/status?token=${r.customer_token}`}));
 await sendEmail(env,{to:body.email.trim(),subject:`Your ${business.name} waitlist link`,text:links.map(l=>`${l.label}: ${l.url}`).join('\n'),html:links.map(l=>`<p>${escapeHtml(l.label)}: <a href="${l.url}">open your private page</a></p>`).join(''),idempotencyKey:'link-'+id(),unsubscribeUrl:origin+'/privacy'});
 return generic;
}
const escapeHtml=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as Record<string,string>)[c]);
async function publicWaitlistStatus(request:Request,env:Env){
 const token=new URL(request.url).searchParams.get('token')||'';
 if(!/^[a-f0-9-]{36}$/.test(token))return json({error:'This private waitlist link is invalid.'},404);
 let want=await db(env).prepare('SELECT * FROM requests WHERE customer_token=?').bind(token).first<Want>();if(!want)return json({error:'This private waitlist could not be found.'},404);
 const business=await businessFor(env,want.demo),service=await db(env).prepare('SELECT * FROM services WHERE id=? AND demo=?').bind(want.service_id,want.demo).first<ServiceRow>();
 if(!business||!service)return json({error:'This request is unavailable.'},404);
 if(request.method==='POST'){
  const body=await readInput(request);
  if(body.action==='leave'){await db(env).prepare("UPDATE requests SET active=0,consent_at=NULL,name='Former customer',contact_email=NULL WHERE id=?").bind(want.id).run();await whatsappPreference(env,want.id,false);await emailPreference(env,want.id,null);}
  else if(body.action==='email-enable'&&emailConfig(env).ready&&body.consent===true&&want.active&&want.consent_at){if(!validEmail(body.email))return json({error:'Enter a valid email address.'},400);await emailPreference(env,want.id,body.email);}
  else if(body.action==='email-disable'){await emailPreference(env,want.id,null);}
  else if(body.action==='whatsapp-enable'&&body.consent===true&&want.active&&want.consent_at){await whatsappPreference(env,want.id,true);}
  else if(body.action==='whatsapp-disable'){await whatsappPreference(env,want.id,false);}
  else if(body.action==='cancel-request'){
   // The customer can't make it. GhostSlot flags it for the owner, who refunds (and can re-offer) from the dashboard.
   const booked=await db(env).prepare("SELECT slots.* FROM auto_offers JOIN slots ON slots.id=auto_offers.slot WHERE auto_offers.request=? AND auto_offers.status='claimed' AND auto_offers.hold=slots.hold AND slots.status='paid' ORDER BY slots.date,slots.time LIMIT 1").bind(want.id).first<Slot>();
   if(!booked)return json({error:'There is no upcoming paid booking to cancel.'},409);
   const fresh=await db(env).prepare('INSERT OR IGNORE INTO events (id,demo,slot,label,at) VALUES (?,?,?,?,?)').bind('cxl-'+booked.id,booked.demo,booked.id,`${want.name} can't make ${booked.service} on ${booked.date} at ${booked.time} and asked to cancel · refund it, then re-offer the time`,Date.now()).run();
   if(fresh.meta.changes&&business.owner_email&&emailConfig(env).ready){const origin=env.APP_URL||new URL(request.url).origin;await sendEmail(env,{to:business.owner_email,subject:`${want.name} asked to cancel ${booked.service} on ${booked.date}`,text:`${want.name} can't make ${booked.service} on ${booked.date} at ${booked.time}. Open your dashboard to refund them and offer the time to your waitlist again:\n${origin}/dashboard`,html:`<p>${escapeHtml(want.name)} can't make ${escapeHtml(booked.service)} on ${booked.date} at ${booked.time}.</p><p><a href="${origin}/dashboard">Open your dashboard</a> to refund them and offer the time to your waitlist again.</p>`,idempotencyKey:'cxl-'+booked.id,unsubscribeUrl:origin+'/dashboard'}).catch(()=>{});}
  }
  else return json({error:'Choose leave, cancel-request, or explicitly enable/disable WhatsApp or email alerts for an active request.'},400);
 }else if(request.method!=='GET')return json({error:'Not found'},405);
 const slots=(await db(env).prepare("SELECT * FROM slots WHERE demo=? AND service_id=? AND source='business'").bind(want.demo,service.id).all<Slot>()).results;
 for(const row of slots){await refreshHold(env,row);await advanceAuto(env,(await slotFor(env,row.demo,row.id))!);}
 want=(await db(env).prepare('SELECT * FROM requests WHERE id=?').bind(want.id).first<Want>())!;
 const offers=(await db(env).prepare('SELECT auto_offers.id,auto_offers.token,auto_offers.status,auto_offers.expires_at,slots.service,slots.date,slots.time,slots.price,auto_campaigns.status AS campaign_status,CASE WHEN auto_offers.hold IS NOT NULL AND auto_offers.hold=slots.hold THEN slots.status ELSE NULL END AS booking_status FROM auto_offers JOIN slots ON slots.id=auto_offers.slot JOIN auto_campaigns ON auto_campaigns.slot=slots.id WHERE auto_offers.request=? AND slots.demo=? ORDER BY slots.date,slots.time').bind(want.id,want.demo).all<{id:string;token:string;status:string;expires_at:number|null;service:string;date:string;time:string;price:number;campaign_status:string;booking_status:string|null}>()).results;
 return json({business:businessView(business),whatsapp:await whatsappStatus(env,want.id,token),email:await emailStatus(env,want.id),request:{name:want.name,date:want.date,dateTo:want.date_to||null,start:want.start,end:want.end,budget:want.budget,active:Boolean(want.active),fulfilled:offers.some(x=>x.status==='claimed'&&['paid','completed'].includes(x.booking_status||'')),cancelRequested:Boolean(await db(env).prepare("SELECT 1 FROM events WHERE id IN (SELECT 'cxl-'||slot FROM auto_offers WHERE request=? AND status='claimed')").bind(want.id).first()),service:{name:service.name,category:service.category,duration:service.duration,price:service.price}},offers:await Promise.all(offers.map(async x=>({notification:await notificationView(env,x.id),email:await emailView(env,x.id),token:x.token,status:x.status,expiresAt:x.expires_at,service:x.service,date:x.date,time:x.time,price:x.price,campaignStatus:x.campaign_status,...(x.booking_status?{bookingStatus:x.booking_status}:{})})))});
}
type CampaignRow={slot:string;status:Automation['status'];window_seconds:number;paused_at:number|null;created:number};
type OfferRow={id:string;slot:string;request:string;name:string;position:number;status:AutoOffer['status'];token:string;expires_at:number|null;reason:string|null;hold:string|null};
const campaignFor=(env:Env,slot:string)=>db(env).prepare('SELECT * FROM auto_campaigns WHERE slot=?').bind(slot).first<CampaignRow>();
const offersFor=async(env:Env,slot:string)=>(await db(env).prepare('SELECT * FROM auto_offers WHERE slot=? ORDER BY position').bind(slot).all<OfferRow>()).results;
async function appendBusinessOffers(env:Env,slot:Slot){
 if(slot.source!=='business'||slot.status!=='released')return;
 const campaign=await campaignFor(env,slot.id);if(!campaign||!['running','exhausted'].includes(campaign.status))return;
 const wants=(await db(env).prepare('SELECT * FROM requests WHERE demo=? AND service_id=? AND active=1 AND consent_at IS NOT NULL ORDER BY vip DESC, rowid').bind(slot.demo,slot.service_id).all<Want>()).results.filter(w=>matches(slot,w));
 for(const want of wants)await db(env).prepare("INSERT OR IGNORE INTO auto_offers (id,slot,request,name,position,status,token) SELECT ?,?,?,?,(SELECT COALESCE(MAX(position),-1)+1 FROM auto_offers WHERE slot=?),'queued',? WHERE EXISTS (SELECT 1 FROM requests WHERE id=? AND active=1 AND consent_at IS NOT NULL) AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=? AND status IN ('running','exhausted'))").bind(id(),slot.id,want.id,want.name,slot.id,id(),want.id,slot.id).run();
 await db(env).prepare("UPDATE auto_campaigns SET status='running' WHERE slot=? AND status='exhausted' AND EXISTS (SELECT 1 FROM auto_offers WHERE slot=? AND status='queued')").bind(slot.id,slot.id).run();
}
// Reads and the authenticated background worker share the same durable state machine.
async function advanceAuto(env:Env,slot:Slot){
 try{await advanceAutoState(env,slot);}finally{if(slot.source==='business'){await syncNotifications(env,slot.id);try{await syncEmailAlerts(env,slot.id);await dispatchEmailAlerts(env,2);}catch(error){console.error('email alert dispatch failed',error);}}}
}
async function advanceAutoState(env:Env,slot:Slot){
 if(slot.source==='business'&&slot.status==='released'&&new Date(slot.date+'T'+slot.time+':00+08:00').getTime()<=Date.now()){
  await db(env).batch([
   db(env).prepare("UPDATE auto_campaigns SET status='stopped',paused_at=NULL WHERE slot=? AND status IN ('running','paused','exhausted')").bind(slot.id),
   db(env).prepare("UPDATE auto_offers SET status='closed',reason='Appointment time has passed',expires_at=NULL WHERE slot=? AND status IN ('queued','offered')").bind(slot.id),
  ]);return;
 }

 await appendBusinessOffers(env,slot);
 const campaign=await campaignFor(env,slot.id);if(!campaign)return;
 await db(env).prepare("UPDATE auto_offers SET status='closed',reason='Customer left the waitlist',expires_at=NULL WHERE slot=? AND status IN ('queued','offered') AND EXISTS (SELECT 1 FROM requests WHERE id=auto_offers.request AND (active=0 OR (?='business' AND consent_at IS NULL))) AND NOT EXISTS (SELECT 1 FROM slots WHERE id=auto_offers.slot AND status IN ('holding','paid','completed','refund_pending','refunded') AND hold=auto_offers.hold)").bind(slot.id,slot.source).run();
 if(['paid','completed','refund_pending','refunded'].includes(slot.status)){
  if(slot.source==='business')await db(env).prepare("UPDATE requests SET active=0 WHERE demo=? AND id IN (SELECT request FROM auto_offers WHERE slot=? AND hold=? AND status IN ('offered','claimed'))").bind(slot.demo,slot.id,slot.hold).run();
  await db(env).batch([
   db(env).prepare("UPDATE auto_campaigns SET status='filled',paused_at=NULL WHERE slot=?").bind(slot.id),
   db(env).prepare("UPDATE auto_offers SET status='claimed',reason='Payment confirmed',expires_at=NULL WHERE slot=? AND hold=? AND status='offered'").bind(slot.id,slot.hold),
   db(env).prepare("UPDATE auto_offers SET status='closed',reason='Appointment filled',expires_at=NULL WHERE slot=? AND status IN ('queued','offered')").bind(slot.id),
  ]);return;
 }
 if(slot.status==='holding'){
  if(campaign.status==='stopped')await db(env).prepare("UPDATE auto_offers SET status='closed',reason='Campaign stopped',expires_at=NULL WHERE slot=? AND status='queued'").bind(slot.id).run();
  return; // Checkout owns the inventory; its timeout is authoritative.
 }
 if(campaign.status==='stopped'){
  await db(env).prepare("UPDATE auto_offers SET status='closed',reason='Campaign stopped',expires_at=NULL WHERE slot=? AND status IN ('queued','offered')").bind(slot.id).run();return;
 }
 if(campaign.status!=='running'||slot.status!=='released')return;
 const now=Date.now();
 await db(env).prepare("UPDATE auto_offers SET status='expired',reason='Offer window elapsed',expires_at=NULL WHERE slot=? AND status='offered' AND expires_at<=? AND EXISTS (SELECT 1 FROM slots WHERE id=? AND status='released') AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=? AND status='running')").bind(slot.id,now,slot.id,slot.id).run();
 await db(env).prepare("UPDATE auto_offers SET status='offered',reason='Offer ready in customer portal; no message sent',expires_at=? WHERE id=(SELECT id FROM auto_offers WHERE slot=? AND status='queued' AND EXISTS (SELECT 1 FROM requests WHERE id=auto_offers.request AND active=1 AND (?<>'business' OR consent_at IS NOT NULL)) ORDER BY position LIMIT 1) AND NOT EXISTS (SELECT 1 FROM auto_offers WHERE slot=? AND status='offered') AND EXISTS (SELECT 1 FROM slots WHERE id=? AND status='released') AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=? AND status='running')").bind(now+campaign.window_seconds*1000,slot.id,slot.source,slot.id,slot.id,slot.id).run();
 await db(env).prepare("UPDATE auto_campaigns SET status='exhausted' WHERE slot=? AND status='running' AND NOT EXISTS (SELECT 1 FROM auto_offers WHERE slot=? AND status IN ('queued','offered')) AND EXISTS (SELECT 1 FROM slots WHERE id=? AND status='released')").bind(slot.id,slot.id,slot.id).run();
}
async function automationView(env:Env,slot:string):Promise<Automation|null>{const campaign=await campaignFor(env,slot);if(!campaign)return null;const offers=await offersFor(env,slot);return {status:campaign.status,windowSeconds:campaign.window_seconds,eligibleCount:offers.length,offers:await Promise.all(offers.map(async x=>({id:x.id,name:x.name,status:x.status,token:x.token,expiresAt:x.expires_at,reason:x.reason,notification:await notificationView(env,x.id),email:await emailView(env,x.id)})))};}
// Close to the appointment every minute counts: each person gets less time so more people can be asked.
function offerWindow(slot:Slot,requested:number){if(slot.source!=='business')return requested;const left=(new Date(slot.date+'T'+slot.time+':00+08:00').getTime()-Date.now())/60000;return left<45?Math.min(requested,180):left<120?Math.min(requested,300):requested;}
const dropPrice=(original:number,percent:number)=>Math.max(1000,Math.round(original*(100-percent)/100/100)*100);
async function autoDrop(env:Env,slot:Slot){
 if(slot.source!=='business'||slot.status!=='released'||slot.checkout)return;
 const floorRow=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind('floor:'+slot.id).first<{value:string}>();if(!floorRow)return;
 const floor=Number(floorRow.value),left=(new Date(slot.date+'T'+slot.time+':00+08:00').getTime()-Date.now())/60000;
 const target=Math.max(floor,left<45?floor:left<90?dropPrice(slot.original,20):left<180?dropPrice(slot.original,10):slot.original);
 if(target>=slot.price)return;
 const changed=await db(env).prepare("UPDATE slots SET price=? WHERE id=? AND status='released' AND checkout IS NULL AND price=?").bind(target,slot.id,slot.price).run();
 if(!changed.meta?.changes)return;
 await log(env,slot.demo,`Automatic price drop · now ${'S$'+(target/100).toFixed(2)} (was ${'S$'+(slot.price/100).toFixed(2)})`,slot.id);
 await advanceAuto(env,(await slotFor(env,slot.demo,slot.id))!);
}
async function startAuto(env:Env,slot:Slot,seconds:unknown){
 if(![20,60,300,600,900].includes(Number(seconds)))return json({error:'Choose an offer window of 20 or 60 seconds (demo), or 5, 10 or 15 minutes.'},400);
 if(slot.source==='business'&&Number(seconds)<300)return json({error:'Real openings use offer windows of 5, 10 or 15 minutes.'},400);
 seconds=offerWindow(slot,Number(seconds));
 if(await rescueFor(env,slot.id))return json({error:'Automatic refill and Deposit Rescue use separate demo appointments. Reset to switch.'},409);
 const existing=await campaignFor(env,slot.id);if(existing)return json({...await snapshot(env,slot.demo),notice:'This automatic refill already exists; no duplicate offers were created.'});
 if(slot.source==='business'&&!(await accessFor(env,slot.demo)).ok)return json({error:`Your ${FREE_DAYS} free days have ended. Start your GhostSlot plan (S$20/month) to keep sending offers.`},402);
 if(!['partner','business'].includes(slot.source)||!['cancelled','released'].includes(slot.status)||new Date(slot.date+'T'+slot.time+':00+08:00').getTime()<=Date.now())return json({error:'Start with an available future cancellation from this business.'},409);
 const wants=(await db(env).prepare('SELECT * FROM requests WHERE demo=? ORDER BY vip DESC, rowid').bind(slot.demo).all<Want>()).results.filter(w=>matches(slot,w));
 await db(env).batch([
  db(env).prepare("INSERT OR IGNORE INTO auto_campaigns (slot,status,window_seconds,created) SELECT id,'running',?,? FROM slots WHERE id=? AND price=? AND status IN ('cancelled','released') AND NOT EXISTS (SELECT 1 FROM deposit_rescues WHERE slot=slots.id)").bind(Number(seconds),Date.now(),slot.id,slot.price),
  ...wants.map((w,position)=>db(env).prepare("INSERT OR IGNORE INTO auto_offers (id,slot,request,name,position,status,token) SELECT ?,?,?,?,?, 'queued',? WHERE EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=?)").bind(id(),slot.id,w.id,w.name,position,id(),slot.id)),
  db(env).prepare("UPDATE slots SET status='released' WHERE id=? AND status='cancelled' AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id)").bind(slot.id),
 ]);
 if(!await campaignFor(env,slot.id))return json({error:'This appointment changed before automatic refill could start.'},409);
 await ensureLink(env,slot.id);await log(env,slot.demo,slot.source==='business'?'Automatic refill started · consented service-specific requests':'Automatic refill started · opted-in demo contacts only · no messages sent',slot.id);
 return json({...await snapshot(env,slot.demo),notice:slot.source==='business'?'Matching requests queued. Connected WhatsApp customers can receive their offer; check delivery status.':'Sample offers queued. No real messages are sent.'});
}
async function publicOffer(request:Request,env:Env){
 const token=new URL(request.url).searchParams.get('token')||'';
 if(!/^[a-f0-9-]{36}$/.test(token))return json({error:'This offer link is invalid.'},404);
 let offer=await db(env).prepare('SELECT * FROM auto_offers WHERE token=?').bind(token).first<OfferRow>();if(!offer)return json({error:'This offer could not be found.'},404);
 let slot=await db(env).prepare('SELECT * FROM slots WHERE id=?').bind(offer.slot).first<Slot>();if(!slot)return json({error:'This appointment could not be found.'},404);
 await refreshHold(env,slot);slot=(await slotFor(env,slot.demo,slot.id))!;await advanceAuto(env,slot);
 if(request.method==='POST'){
  if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON is required'},415);
  const raw=await request.text();if(raw.length>1000)return json({error:'Request too large'},413);let body:any;try{body=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
  if(body.action!=='decline')return json({error:'Only declining this offer is supported.'},400);
  const changed=await db(env).prepare("UPDATE auto_offers SET status='declined',reason='Customer declined',expires_at=NULL WHERE token=? AND status='offered' AND EXISTS (SELECT 1 FROM slots WHERE id=? AND status='released') AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=? AND status='running')").bind(token,slot.id,slot.id).run();
  if(!changed.meta.changes)return json({error:'This offer is no longer active, or Checkout is in progress.'},409);
  await advanceAuto(env,(await slotFor(env,slot.demo,slot.id))!);
 }else if(request.method!=='GET')return json({error:'Not found'},404);
 offer=(await db(env).prepare('SELECT * FROM auto_offers WHERE token=?').bind(token).first<OfferRow>())!;slot=(await slotFor(env,slot.demo,slot.id))!;
 const campaign=(await campaignFor(env,slot.id))!,own=Boolean(slot.hold&&slot.hold===offer.hold&&slot.hold===claimCookie(request));
 const active=campaign.status==='running'&&offer.status==='offered'&&slot.status==='released'&&Boolean(offer.expires_at&&offer.expires_at>Date.now());
 const link=active||own?await db(env).prepare('SELECT token FROM slot_links WHERE slot=?').bind(slot.id).first<{token:string}>():null;
 return json({slot:publicSlot(slot),offer:{name:offer.name,status:offer.status,expiresAt:offer.expires_at,reason:offer.reason,notification:await notificationView(env,offer.id)},claimToken:link?.token||null,stripeReady:ready(env),automationStatus:campaign.status,ownBooking:own,checkoutPending:slot.status==='holding'});
}
type RescueRow={slot:string;customer_token:string;deposit:number;mode:'stripe_test'|'simulation';status:RescueStatus;payment:string|null;refund:string|null;refund_attempt:number;created:number};
const rescueFor=(env:Env,slot:string)=>db(env).prepare('SELECT * FROM deposit_rescues WHERE slot=?').bind(slot).first<RescueRow>();
function rescueView(rescue:RescueRow):DepositRescue{return {deposit:rescue.deposit,mode:rescue.mode,status:rescue.status,customerToken:rescue.customer_token,refundStatus:rescue.status==='refunded'?'succeeded':rescue.status==='refund_pending'?'pending':rescue.status==='refund_failed'?'failed':'not_requested'};}
const publicSlot=(slot:Slot)=>({business:slot.business,service:slot.service,category:slot.category,area:slot.area,date:slot.date,time:slot.time,duration:slot.duration,price:slot.price,status:slot.status,source:slot.source,isSample:slot.source!=='business'});
async function applyRescueRefund(env:Env,rescue:RescueRow,refund:Stripe.Refund,eventId?:string){
 const payment=typeof refund.payment_intent==='string'?refund.payment_intent:refund.payment_intent?.id;
 if(payment!==rescue.payment||refund.amount!==rescue.deposit||refund.currency!=='sgd')return;
 const status=refund.status==='succeeded'?'refunded':['failed','canceled'].includes(refund.status||'')?'refund_failed':null;
 if(!status)return;
 const changed=await db(env).prepare("UPDATE deposit_rescues SET status=? WHERE slot=? AND status='refund_pending' AND refund=? AND refund_attempt=?").bind(status,rescue.slot,refund.id,rescue.refund_attempt).run();
 if(changed.meta.changes){const slot=await db(env).prepare('SELECT * FROM slots WHERE id=?').bind(rescue.slot).first<Slot>();if(slot)await log(env,slot.demo,status==='refunded'?'Original S$20 deposit refunded · replacement service completed':'Original deposit refund failed · merchant retry required',slot.id,eventId);}
}
// All original-deposit refunds are gated by a completed replacement. A durable attempt
// number makes recovery after a network failure reuse the same Stripe idempotency key.
async function settleRescue(env:Env,slot:Slot,retry=false){
 let rescue=await rescueFor(env,slot.id);
 if(!rescue||slot.status!=='completed'||['setup_pending','setup_failed','refunded'].includes(rescue.status))return;
 if(rescue.mode==='stripe_test'&&(slot.mode!=='stripe_test'||slot.connected||env.STRIPE_CONNECTED_ACCOUNT_ID))return;
 if(rescue.status==='held'||(retry&&rescue.status==='refund_failed')){
  const attempt=rescue.status==='held'?1:rescue.refund_attempt+(rescue.refund?1:0);
  await db(env).prepare("UPDATE deposit_rescues SET status='refund_pending',refund=NULL,refund_attempt=? WHERE slot=? AND status=? AND refund_attempt=?").bind(attempt,rescue.slot,rescue.status,rescue.refund_attempt).run();
  rescue=(await rescueFor(env,slot.id))!;
 }
 if(rescue.status!=='refund_pending')return;
 if(rescue.mode==='simulation'){
  const changed=await db(env).prepare("UPDATE deposit_rescues SET status='refunded' WHERE slot=? AND status='refund_pending' AND mode='simulation'").bind(slot.id).run();
  if(changed.meta.changes)await log(env,slot.demo,'Simulation: original S$20 deposit refunded · replacement completed',slot.id);
  return;
 }
 try{
  if(!rescue.payment)throw new Error('Original deposit payment is missing.');
  if(!rescue.refund){
   const refund=await stripe(env).refunds.create({payment_intent:rescue.payment,amount:rescue.deposit,metadata:{ghostslot_rescue:slot.id,refund_attempt:String(rescue.refund_attempt)}},{idempotencyKey:`rescue-refund-${slot.id}-${rescue.refund_attempt}`});
   await db(env).prepare("UPDATE deposit_rescues SET refund=?,status='refund_pending' WHERE slot=? AND status IN ('refund_pending','refund_failed') AND refund IS NULL AND refund_attempt=?").bind(refund.id,slot.id,rescue.refund_attempt).run();
   rescue=(await rescueFor(env,slot.id))!;
   await applyRescueRefund(env,rescue,refund);
  }
  rescue=(await rescueFor(env,slot.id))!;
  if(rescue.status==='refund_pending'&&rescue.refund)await applyRescueRefund(env,rescue,await stripe(env).refunds.retrieve(rescue.refund));
 }catch{
  // A known refund stays pending until its next reconciliation; an ambiguous create
  // failure is retryable with this same attempt/key, never a second refund request.
  await db(env).prepare("UPDATE deposit_rescues SET status='refund_failed' WHERE slot=? AND status='refund_pending' AND refund IS NULL AND refund_attempt=?").bind(slot.id,rescue.refund_attempt).run();
 }
}
async function startRescue(env:Env,slot:Slot,mode:unknown){
 if(await campaignFor(env,slot.id))return json({error:'Deposit Rescue is optional and needs a separate appointment from automatic refill. Reset to switch.'},409);
 if(mode!=='stripe_test'&&mode!=='simulation')return json({error:'Choose Stripe test or simulation for this deposit rescue.'},400);
 if(mode==='stripe_test'&&(!ready(env)||env.STRIPE_CONNECTED_ACCOUNT_ID))return json({error:env.STRIPE_CONNECTED_ACCOUNT_ID?'Deposit Rescue currently requires platform-only test payments; connected-account routing is not supported.':'Configure Stripe test mode, or start a simulation rescue.'},409);
 if(slot.source!=='partner'||slot.price<2000||new Date(slot.date+'T'+slot.time+':00+08:00').getTime()<=Date.now())return json({error:'Use a future fictional partner cancellation worth at least S$20.'},409);
 let rescue=await rescueFor(env,slot.id);
 if(!rescue){
  await db(env).prepare("INSERT OR IGNORE INTO deposit_rescues (slot,customer_token,deposit,mode,status,refund_attempt,created) SELECT id,?,2000,?,'setup_pending',0,? FROM slots WHERE id=? AND status='cancelled' AND source='partner' AND NOT EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id)").bind(id(),mode,Date.now(),slot.id).run();
  rescue=await rescueFor(env,slot.id);
 }
 if(!rescue)return json({error:'Start Deposit Rescue on a cancelled sample appointment.'},409);
 if(rescue.mode!==mode)return json({error:'This rescue already has a payment mode. Reset the demo to choose a different mode.'},409);
 if(['setup_pending','setup_failed'].includes(rescue.status)){
  try{
   let payment:string|null=null;
   if(mode==='stripe_test'){
    const intent=await stripe(env).paymentIntents.create({amount:2000,currency:'sgd',payment_method:'pm_card_visa',allowed_payment_method_types:['card'],confirm:true,description:'GhostSlot demo: Alex original S$20 appointment deposit (test fixture)',metadata:{ghostslot_demo:slot.demo,ghostslot_rescue:slot.id,kind:'original_deposit'}},{idempotencyKey:`rescue-deposit-${slot.id}`});
    if(intent.livemode||intent.status!=='succeeded'||intent.currency!=='sgd'||intent.amount_received!==2000)throw new Error('The original test deposit was not confirmed.');
    payment=intent.id;
   }
   const changed=await db(env).prepare("UPDATE deposit_rescues SET status='held',payment=? WHERE slot=? AND status IN ('setup_pending','setup_failed')").bind(payment,slot.id).run();
   if(changed.meta.changes)await log(env,slot.demo,mode==='stripe_test'?'Stripe test: Alex original S$20 deposit confirmed · rescue armed':'Simulation: Alex original S$20 deposit recorded · rescue armed',slot.id);
  }catch{
   await db(env).prepare("UPDATE deposit_rescues SET status='setup_failed' WHERE slot=? AND status='setup_pending'").bind(slot.id).run();
   return json({...await snapshot(env,slot.demo),notice:'The original test deposit could not be confirmed. Retry setup to resume the same payment attempt.'},502);
  }
 }
 rescue=(await rescueFor(env,slot.id))!;
 if(rescue.status==='held'){
  await ensureLink(env,slot.id);
  await db(env).prepare("UPDATE slots SET status='released' WHERE id=? AND status='cancelled'").bind(slot.id).run();
 }
 return json({...await snapshot(env,slot.demo),notice:'Deposit Rescue is ready. The original deposit is refunded only after the paid replacement service is completed.'});
}
async function publicRescue(request:Request,env:Env){
 if(request.method!=='GET')return json({error:'This customer page is read-only.'},405);
 const token=new URL(request.url).searchParams.get('token')||'';
 if(!/^[a-f0-9-]{36}$/.test(token))return json({error:'This deposit rescue link is invalid.'},404);
 let rescue=await db(env).prepare('SELECT * FROM deposit_rescues WHERE customer_token=?').bind(token).first<RescueRow>();
 if(!rescue)return json({error:'This deposit rescue link could not be found.'},404);
 let slot=await db(env).prepare('SELECT * FROM slots WHERE id=?').bind(rescue.slot).first<Slot>();
 if(!slot)return json({error:'This appointment could not be found.'},404);
 await refreshHold(env,slot);await refreshRefund(env,slot);slot=(await slotFor(env,slot.demo,slot.id))!;await settleRescue(env,slot);rescue=(await rescueFor(env,slot.id))!;
 const link=await db(env).prepare('SELECT token FROM slot_links WHERE slot=?').bind(slot.id).first<{token:string}>();
 const {customerToken:_,...view}=rescueView(rescue);
 return json({slot:publicSlot(slot),...view,claimToken:link?.token||null});
}
async function fulfill(env:Env,cs:Stripe.Checkout.Session,eventId?:string){if(cs.livemode||cs.payment_status!=='paid')return false;const meta=cs.metadata||{};const row=await slotFor(env,meta.ghostslot_demo||'',meta.slot_id||'');if(row&&meta.hold_id&&(row.checkout!==cs.id||row.hold!==meta.hold_id)){await refundOrphan(env,row,cs);return false;}if(!row||row.checkout!==cs.id||row.hold!==meta.hold_id||cs.currency!=='sgd'||cs.amount_total!==row.price)return false;
 const payment=typeof cs.payment_intent==='string'?cs.payment_intent:cs.payment_intent?.id||null;
 const updated=await db(env).prepare("UPDATE slots SET status='paid', payment=?, hold_until=NULL WHERE id=? AND status='holding' AND hold=?").bind(payment,row.id,row.hold).run();
 if(updated.meta.changes)await log(env,row.demo,'Stripe confirmed payment · booking secured',row.id,eventId);
 if(updated.meta.changes)await advanceAuto(env,(await slotFor(env,row.demo,row.id))!);
 return ['paid','completed','refund_pending','refunded'].includes(row.status)||Boolean(updated.meta.changes);
}
// A customer paid for a hold that had already expired or gone to someone else (slow PayNow scan, two tabs).
// Nobody gets a booking for it, so the money goes straight back. One refund per payment, whatever the retries.
async function refundOrphan(env:Env,row:Slot,cs:Stripe.Checkout.Session){
 const payment=typeof cs.payment_intent==='string'?cs.payment_intent:cs.payment_intent?.id;if(!payment)return;
 const connected=cs.metadata?.connected==='1';
 const refund=await stripe(env).refunds.create({payment_intent:payment,...(connected?{reverse_transfer:true}:{}),metadata:{ghostslot_orphan:row.id}},{idempotencyKey:`orphan-${payment}`});
 await log(env,row.demo,`Late payment for an opening that was no longer held · refunded automatically (${refund.status})`,row.id,`orphan-${payment}`);
}
async function refreshHold(env:Env,row:Slot){if(row.status!=='holding'||!row.hold_until||row.hold_until>Date.now())return;
 if(row.mode==='stripe_test'&&row.checkout){const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);if(cs.payment_status==='paid'){await fulfill(env,cs);return;}if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);}
 await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=?").bind(row.id,row.hold).run();await log(env,row.demo,'Checkout expired · slot available again',row.id);
}
// Returns true only when this call moved the booking out of refund_pending, so callers can log each outcome once.
async function applyRefund(env:Env,row:Slot,refund:Stripe.Refund):Promise<boolean>{
 const status=refund.status==='succeeded'?'refunded':['failed','canceled'].includes(refund.status||'')?'paid':null;
 if(!status)return false;
 const result=await db(env).prepare("UPDATE slots SET status=? WHERE id=? AND status='refund_pending' AND refund=?").bind(status,row.id,refund.id).run();
 return Boolean(result.meta?.changes);
}
async function refreshRefund(env:Env,row:Slot){
 if(row.status==='refund_pending'&&row.mode==='stripe_test'&&row.refund){const refund=await stripe(env).refunds.retrieve(row.refund);if(await applyRefund(env,row,refund))await log(env,row.demo,'Stripe refund status: '+refund.status,row.id,'refund:'+refund.id+':'+refund.status);}
}
// Recovery funnel for the owner: openings → offers sent → passes/timeouts → paid → completed, plus median time to fill.
async function insightsFor(env:Env,demo:string){
 const openings=await db(env).prepare("SELECT COUNT(*) n FROM slots WHERE demo=? AND source='business'").bind(demo).first<{n:number}>();
 const filled=await db(env).prepare("SELECT SUM(CASE WHEN status IN ('paid','completed') THEN 1 ELSE 0 END) filled, SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) completed, SUM(CASE WHEN status IN ('refunded','refund_pending') THEN 1 ELSE 0 END) refunded FROM slots WHERE demo=? AND source='business'").bind(demo).first<{filled:number|null;completed:number|null;refunded:number|null}>();
 const offers=await db(env).prepare("SELECT SUM(CASE WHEN o.status IN ('offered','declined','expired','claimed') THEN 1 ELSE 0 END) sent, SUM(CASE WHEN o.status='declined' THEN 1 ELSE 0 END) declined, SUM(CASE WHEN o.status='expired' THEN 1 ELSE 0 END) expired, SUM(CASE WHEN o.status='claimed' THEN 1 ELSE 0 END) claimed FROM auto_offers o JOIN slots s ON s.id=o.slot WHERE s.demo=?").bind(demo).first<{sent:number|null;declined:number|null;expired:number|null;claimed:number|null}>();
 const fills=(await db(env).prepare("SELECT (SELECT MIN(e.at) FROM events e WHERE e.slot=c.slot AND (e.label LIKE 'Stripe confirmed payment%' OR e.label LIKE 'Simulation:%payment confirmed%'))-c.created ms FROM auto_campaigns c JOIN slots s ON s.id=c.slot WHERE s.demo=?").bind(demo).all<{ms:number|null}>()).results.map(r=>r.ms).filter((ms):ms is number=>typeof ms==='number'&&ms>=0).sort((a,b)=>a-b);
 const median=fills.length?fills[Math.floor((fills.length-1)/2)]:null;
 return {openings:openings?.n||0,offersSent:offers?.sent||0,declined:offers?.declined||0,expired:offers?.expired||0,claimed:offers?.claimed||0,filled:filled?.filled||0,completed:filled?.completed||0,refunded:filled?.refunded||0,medianFillMs:median};
}
// Public "Your first S$100" tracker: GhostSlot's own subscription revenue, read live from Stripe (test mode),
// next to the booking value refilled for businesses. Booking value is the businesses' money, never GhostSlot revenue.
async function firstHundred(env:Env){
 const cached=await db(env).prepare("SELECT value,at FROM worker_state WHERE key='first-100'").first<{value:string;at:number}>();
 if(cached&&Date.now()-cached.at<60000)return json(JSON.parse(cached.value));
 let subscriptions:{status:string;amount:number;paid:number;discounted:boolean;created:number}[]=[],stripeOk=false;
 if(ready(env)){try{
  for await(const sub of stripe(env).subscriptions.list({status:'all',limit:100,expand:['data.latest_invoice']})){
   if(!sub.metadata?.ghostslot_plan||sub.livemode)continue;
   // Revenue = what the latest invoice actually collected, so a 100%-off FOUNDER month or an unpaid invoice counts as S$0.
   const invoice=typeof sub.latest_invoice==='object'?sub.latest_invoice:null,paid=invoice&&invoice.status==='paid'?invoice.amount_paid:0;
   const price=sub.items.data[0]?.price?.unit_amount??PLAN_PRICE;
   subscriptions.push({status:sub.status,amount:price,paid,discounted:Boolean(invoice&&invoice.amount_paid<price),created:sub.created});
  }
  stripeOk=true;
 }catch(error){console.error('first-100 Stripe read failed',error);subscriptions=[];}}
 const live=subscriptions.filter(x=>x.status==='active'),trialing=subscriptions.filter(x=>x.status==='trialing');
 const paying=live.filter(x=>x.paid>0),mrr=paying.reduce((a,x)=>a+x.paid,0),pipeline=trialing.reduce((a,x)=>a+x.amount,0)+live.filter(x=>x.paid===0).reduce((a,x)=>a+x.amount,0);
 const totals=await db(env).prepare("SELECT COUNT(DISTINCT s.demo) businesses, SUM(CASE WHEN s.status='completed' THEN s.price ELSE 0 END) recovered, SUM(CASE WHEN s.status='completed' THEN 1 ELSE 0 END) refills FROM slots s JOIN business_profiles b ON b.demo=s.demo WHERE s.source='business'").first<{businesses:number;recovered:number|null;refills:number|null}>();
 const workspaces=await db(env).prepare('SELECT COUNT(*) n FROM business_profiles').first<{n:number}>();
 const body={goal:10000,mrr,pipeline,paying:paying.length,discounted:live.length-paying.length,pastDue:subscriptions.filter(x=>x.status==='past_due').length,trialing:trialing.length,cancelled:subscriptions.filter(x=>x.status==='canceled').length,stripeOk,mode:'stripe_test',workspaces:workspaces?.n||0,recoveredForBusinesses:totals?.recovered||0,refills:totals?.refills||0,updatedAt:Date.now()};
 await db(env).prepare("INSERT INTO worker_state (key,value,at) VALUES ('first-100',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at").bind(JSON.stringify(body),Date.now()).run();
 return json(body);
}
// Dashboards stay fast as a business grows: the newest 300 openings and 500 requests, and only live or recent
// openings are re-checked against Stripe on each load (the background timer covers the rest).
const SLOT_LIMIT=300,REQUEST_LIMIT=500;
const recentSlots=async(env:Env,demo:string)=>(await db(env).prepare('SELECT * FROM (SELECT rowid AS r,* FROM slots WHERE demo=? ORDER BY rowid DESC LIMIT ?) ORDER BY r').bind(demo,SLOT_LIMIT).all<Slot&{r?:number}>()).results.map(({r,...row})=>row as Slot);
async function snapshot(env:Env,demo:string){const yesterday=new Date(Date.now()+8*3600000-86400000).toISOString().slice(0,10);let rows=await recentSlots(env,demo);for(const row of rows.filter(x=>['holding','refund_pending','released','cancelled'].includes(x.status)||x.date>=yesterday)){await refreshHold(env,row);await refreshRefund(env,row);await settleRescue(env,row);await autoDrop(env,(await slotFor(env,demo,row.id))!);await advanceAuto(env,(await slotFor(env,demo,row.id))!);}rows=await recentSlots(env,demo);
 const requests=(await db(env).prepare('SELECT * FROM (SELECT rowid AS r,* FROM requests WHERE demo=? ORDER BY active DESC, rowid DESC LIMIT ?) ORDER BY r').bind(demo,REQUEST_LIMIT).all<Want&{r?:number}>()).results.map(({r,...w})=>w as Want);
 const events=(await db(env).prepare('SELECT id,label,at,slot FROM events WHERE demo=? ORDER BY at DESC, rowid DESC LIMIT 25').bind(demo).all()).results;
 const links=(await db(env).prepare('SELECT slot,token FROM slot_links WHERE slot IN (SELECT id FROM slots WHERE demo=?)').bind(demo).all<{slot:string;token:string}>()).results;
 const rescues=(await db(env).prepare('SELECT * FROM deposit_rescues WHERE slot IN (SELECT id FROM slots WHERE demo=?)').bind(demo).all<RescueRow>()).results;
 const automations=await Promise.all(rows.map(row=>automationView(env,row.id)));
 const floors=new Map((await db(env).prepare("SELECT key,value FROM worker_state WHERE key IN (SELECT 'floor:'||id FROM slots WHERE demo=?)").bind(demo).all<{key:string;value:string}>()).results.map(x=>[x.key.slice(6),Number(x.value)]));
 const cancelAsks=new Set((await db(env).prepare("SELECT slot FROM events WHERE demo=? AND id LIKE 'cxl-%'").bind(demo).all<{slot:string}>()).results.map(x=>x.slot));
 const business=await businessFor(env,demo),services=(await db(env).prepare('SELECT * FROM services WHERE demo=? ORDER BY rowid').bind(demo).all<ServiceRow>()).results;
 if(business)await dispatchNotifications(env);
 return {business:business?{...businessView(business),waitlistToken:business.public_token,whatsapp:publicWhatsApp(env),scheduler:await schedulerStatus(env),plan:await planFor(env,demo),access:await accessFor(env,demo),referral:await referralFor(env,demo),ownerEmail:business.owner_email||null,emailLogin:emailConfig(env).ready,connect:connectView(await connectFor(env,demo)),insights:await insightsFor(env,demo)}:null,services:services.map(s=>({...serviceView(s),active:Boolean(s.active)})),slots:rows.map(({hold,checkout,payment,refund,...row},index)=>{const rescue=rescues.find(x=>x.slot===row.id);return {...row,autoFloor:floors.get(row.id)??null,cancelRequested:cancelAsks.has(row.id),checkoutPending:Boolean(checkout),share_token:links.find(x=>x.slot===row.id)?.token||null,rescue:rescue?rescueView(rescue):null,automation:automations[index]};}),requests:requests.map(({customer_token,contact_email,...want}:Want&{contact_email?:string|null})=>business?{...want,budget:null,budgetFits:want.budget>=(services.find(s=>s.id===want.service_id)?.price??Infinity),active:Boolean(want.active)}:{...want,active:Boolean(want.active)}),events,stripeReady:ready(env),connectReady:Boolean((await connectFor(env,demo))?.charges||(!business&&env.STRIPE_CONNECTED_ACCOUNT_ID)),webhookReady:Boolean(env.STRIPE_WEBHOOK_SECRET)};
}

// GhostSlot's own S$20/month plan: a Stripe Billing subscription in test mode. State lives in worker_state (no migration).
const PLAN_PRICE=2000;
type Plan={status:string;session:string;subscription:string|null;periodEnd:number|null;amount:number;mode:'stripe_test';customer?:string|null;trialEnd?:number|null};
// Cached ids for test-mode Stripe objects GhostSlot creates once per Stripe account.
async function cachedStripeId(env:Env,key:string,create:()=>Promise<string>){const row=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind(key).first<{value:string}>();if(row?.value)return row.value;const value=await create();await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind(key,value,Date.now()).run();return value;}
// FOUNDER: first month free for early salons. Created once in the connected Stripe test account.
async function ensureFounderCode(env:Env){return cachedStripeId(env,'stripe:promo:FOUNDER',async()=>{const existing=await stripe(env).promotionCodes.list({code:'FOUNDER',active:true,limit:1});if(existing.data[0])return existing.data[0].id;const coupon=await stripe(env).coupons.create({percent_off:100,duration:'once',name:'Founding salon: first month free'});const promo=await stripe(env).promotionCodes.create({promotion:{type:'coupon',coupon:coupon.id},code:'FOUNDER'});return promo.id;});}
async function ensurePortalConfig(env:Env){return cachedStripeId(env,'stripe:portal-config',async()=>{const c=await stripe(env).billingPortal.configurations.create({business_profile:{headline:'GhostSlot: manage your S$20/month plan'},features:{invoice_history:{enabled:true},payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'}}});return c.id;});}
// Every business gets 14 days of offers from signup with no card. After that, offers need an active or trialing plan.
async function accessFor(env:Env,demo:string){
 const plan=await planFor(env,demo);
 if(plan&&['active','trialing','past_due'].includes(plan.status))return {ok:true,reason:'plan' as const,freeUntil:null as number|null};
 const created=(await db(env).prepare('SELECT created FROM demos WHERE id=?').bind(demo).first<{created:number}>())?.created||0,freeUntil=created+FREE_DAYS*86400000;
 return {ok:Date.now()<freeUntil,reason:Date.now()<freeUntil?'free_start' as const:'ended' as const,freeUntil};
}
async function planFor(env:Env,demo:string):Promise<Plan|null>{const row=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind('plan:'+demo).first<{value:string}>();if(!row)return null;try{return JSON.parse(row.value) as Plan;}catch{return null;}}
async function savePlan(env:Env,demo:string,plan:Plan){await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind('plan:'+demo,JSON.stringify(plan),Date.now()).run();}
async function planFromSubscription(env:Env,demo:string,subscriptionId:string,session:string){const sub=await stripe(env).subscriptions.retrieve(subscriptionId);const item=sub.items.data[0] as {current_period_end?:number}|undefined;const plan:Plan={status:sub.status,session,subscription:sub.id,periodEnd:item?.current_period_end??null,amount:PLAN_PRICE,mode:'stripe_test',customer:typeof sub.customer==='string'?sub.customer:sub.customer?.id??null,trialEnd:sub.trial_end??null};await savePlan(env,demo,plan);return plan;}
async function syncPlan(env:Env,cs:Stripe.Checkout.Session){
 const demo=cs.metadata?.ghostslot_plan||'';if(cs.livemode||cs.mode!=='subscription'||!demo||cs.status!=='complete')return null;
 const current=await planFor(env,demo);if(!current||current.session!==cs.id)return null;
 const subscriptionId=typeof cs.subscription==='string'?cs.subscription:cs.subscription?.id;if(!subscriptionId)return null;
 const wasActive=['active','trialing'].includes(current.status);const plan=await planFromSubscription(env,demo,subscriptionId,cs.id);
 if(!wasActive&&['active','trialing'].includes(plan.status))await log(env,demo,plan.status==='trialing'?'GhostSlot plan started · free until the 14 days from signup end, then S$20/month (Stripe test)':'GhostSlot plan started · S$20/month Stripe test subscription',null,'plan-'+subscriptionId);
 return plan;
}
async function planAction(env:Env,url:URL,demo:string,path:string){
 if(!ready(env))return json({error:'Stripe test mode is not configured for this deployment.'},503);
 const plan=await planFor(env,demo);
 if(path==='plan-start'){
  if(plan&&['active','trialing','past_due'].includes(plan.status))return json({...await snapshot(env,demo),notice:'Your GhostSlot plan is already active.'});
  const origin=env.APP_URL||url.origin;
  try{await ensureFounderCode(env);}catch(error){console.error('FOUNDER promotion code unavailable',error);}
  // Billing starts when the free 14 days from signup end (Stripe needs a trial end at least 2 days away).
  const access=await accessFor(env,demo),trialEnd=access.freeUntil&&access.freeUntil>Date.now()+2.1*86400000?Math.floor(access.freeUntil/1000):null;
  const cs=await stripe(env).checkout.sessions.create({mode:'subscription',allow_promotion_codes:true,line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:PLAN_PRICE,recurring:{interval:'month'},product_data:{name:'GhostSlot business plan',description:'Automatic cancellation refill. No commission. Hackathon test mode; no real charge.'}}}],client_reference_id:demo,metadata:{ghostslot_plan:demo},subscription_data:{metadata:{ghostslot_plan:demo},...(trialEnd?{trial_end:trialEnd}:{})},success_url:`${origin}/dashboard?plan=success&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${origin}/dashboard?plan=cancel`});
  await savePlan(env,demo,{status:'checkout',session:cs.id,subscription:null,periodEnd:null,amount:PLAN_PRICE,mode:'stripe_test'});
  return json({url:cs.url});
 }
 if(!plan)return json({error:'No GhostSlot plan has been started for this business.'},404);
 if(path==='plan-check'){
  const cs=await stripe(env).checkout.sessions.retrieve(plan.session);const synced=await syncPlan(env,cs);
  return json({...await snapshot(env,demo),notice:synced?.status==='trialing'?`Plan set up. Stripe bills S$20/month when your free days end${synced.trialEnd?' on '+new Date(synced.trialEnd*1000).toLocaleDateString('en-SG',{day:'numeric',month:'short',timeZone:'Asia/Singapore'}):''} (test mode).`:synced?.status==='active'?'Plan active. Stripe confirmed the S$20/month test subscription.':'Stripe has not confirmed the subscription yet.'});
 }
 if(path==='plan-portal'){
  let customer=plan.customer||null;if(!customer&&plan.subscription)customer=(await planFromSubscription(env,demo,plan.subscription,plan.session)).customer||null;
  if(!customer)return json({error:'Start your plan first; Stripe has no billing account for this business yet.'},409);
  const origin=env.APP_URL||url.origin;
  const portal=await stripe(env).billingPortal.sessions.create({customer,configuration:await ensurePortalConfig(env),return_url:`${origin}/dashboard?plan=portal`});
  return json({url:portal.url});
 }
 if(path==='plan-cancel'){
  if(!plan.subscription)return json({error:'There is no subscription to cancel.'},409);
  await stripe(env).subscriptions.cancel(plan.subscription);await planFromSubscription(env,demo,plan.subscription,plan.session);
  await log(env,demo,'GhostSlot plan cancelled in Stripe test mode');
  return json({...await snapshot(env,demo),notice:'Plan cancelled. No further test charges.'});
 }
 return json({error:'Not found'},404);
}

// Stripe Connect: each business onboards its own Express-dashboard connected account (Stripe-hosted onboarding),
// and its customers' payments are destination charges to that account. GhostSlot takes no application fee.
// State lives in worker_state under 'connect:'+demo (no migration).
type Connect={account:string;details:boolean;charges:boolean;payouts:boolean;due:number;checkedAt:number};
async function connectFor(env:Env,demo:string):Promise<Connect|null>{const row=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind('connect:'+demo).first<{value:string}>();if(!row)return null;try{return JSON.parse(row.value) as Connect;}catch{return null;}}
async function saveConnect(env:Env,demo:string,account:Stripe.Account){const state:Connect={account:account.id,details:Boolean(account.details_submitted),charges:Boolean(account.charges_enabled),payouts:Boolean(account.payouts_enabled),due:account.requirements?.currently_due?.length||0,checkedAt:Date.now()};await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind('connect:'+demo,JSON.stringify(state),Date.now()).run();return state;}
function connectView(state:Connect|null){if(!state)return {status:'none' as const};const status=state.charges&&state.payouts&&!state.due?'ready':state.charges?'restricted':state.details?'review':'incomplete';return {status,charges:state.charges,payouts:state.payouts,due:state.due,account:'…'+state.account.slice(-4)};}
// Where a customer's payment for this business goes: its own onboarded account, else the deployment-wide fallback (if any).
// A real business is paid only into its own finished Stripe account. Until then its customers' payments stay on the
// platform (shown on the dashboard) and are never routed to the shared sample account.
async function payoutAccount(env:Env,demo:string){const state=await connectFor(env,demo);if(state?.charges)return state.account;return (await businessFor(env,demo))?undefined:env.STRIPE_CONNECTED_ACCOUNT_ID;}
const money=(cents:number)=>'S$'+(cents/100).toFixed(2);
async function connectAction(env:Env,url:URL,demo:string,path:string,business:{name:string}){
 if(!ready(env))return json({error:'Stripe test mode is not configured for this deployment.'},503);
 const origin=env.APP_URL||url.origin;let state=await connectFor(env,demo);
 if(path==='connect-start'){
  if(!state){
   const account=await stripe(env).accounts.create({controller:{stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'},requirement_collection:'stripe'},capabilities:{card_payments:{requested:true},transfers:{requested:true}},business_profile:{name:business.name.slice(0,100)},metadata:{ghostslot_demo:demo}},{idempotencyKey:'connect-'+demo});
   state=await saveConnect(env,demo,account);await log(env,demo,'Stripe payouts account created · onboarding started');
  }
  const link=await stripe(env).accountLinks.create({account:state.account,type:'account_onboarding',refresh_url:`${origin}/dashboard?connect=refresh`,return_url:`${origin}/dashboard?connect=return`});
  return json({url:link.url});
 }
 if(!state)return json({error:'Set up payouts first.'},404);
 if(path==='connect-check'){
  const before=state.charges;state=await saveConnect(env,demo,await stripe(env).accounts.retrieve(state.account));
  if(!before&&state.charges)await log(env,demo,'Stripe payouts ready · customer payments now go to your account');
  const view=connectView(state);
  return json({...await snapshot(env,demo),notice:view.status==='ready'?'Payouts ready. Customer payments go straight to your Stripe account.':view.status==='restricted'?'You can take payments. Stripe still needs a few details before paying out.':'Stripe still needs some details. Continue setup to finish.'});
 }
 if(path==='connect-dashboard'){const login=await stripe(env).accounts.createLoginLink(state.account);return json({url:login.url});}
 if(path==='connect-instant-payout'){
  // Paid out in minutes to an eligible debit card instead of the usual schedule. Stripe decides eligibility.
  const view=connectView(state);if(view.status!=='ready')return json({error:'Finish payouts setup first.'},409);
  const balance=await stripe(env).balance.retrieve({},{stripeAccount:state.account});
  const instant=(balance.instant_available||[]).find(b=>b.currency==='sgd');
  if(!instant||instant.amount<=0)return json({...await snapshot(env,demo),notice:`Nothing to pay out instantly yet. Available now: ${money((balance.available||[]).find(b=>b.currency==='sgd')?.amount||0)}. Instant Payouts need an eligible debit card on your Stripe account.`});
  try{const payout=await stripe(env).payouts.create({amount:instant.amount,currency:'sgd',method:'instant',description:'GhostSlot instant payout'},{stripeAccount:state.account,idempotencyKey:`instant-${state.account}-${instant.amount}-${Math.floor(Date.now()/60000)}`});
   await log(env,demo,`Instant payout of ${money(payout.amount)} sent to your card (${payout.status})`);return json({...await snapshot(env,demo),notice:`Instant payout of ${money(payout.amount)} started. It usually arrives within 30 minutes.`});}
  catch(error){return json({...await snapshot(env,demo),notice:'Stripe could not send an instant payout: '+(error instanceof Error?error.message:'not available for this account')+' Your regular payouts still run as normal.'});}
 }
 return json({error:'Not found'},404);
}
async function webhook(request:Request,env:Env){if(!ready(env)||!env.STRIPE_WEBHOOK_SECRET)return json({error:'Webhook not configured'},503);let event:Stripe.Event|undefined;const payload=await request.text(),signature=request.headers.get('stripe-signature')||'';for(const secret of [env.STRIPE_WEBHOOK_SECRET,env.STRIPE_CONNECT_WEBHOOK_SECRET].filter(Boolean) as string[]){try{event=await stripe(env).webhooks.constructEventAsync(payload,signature,secret,undefined,Stripe.createSubtleCryptoProvider());break;}catch{}}if(!event)return json({error:'Invalid Stripe signature'},400);if(event.livemode)return json({error:'Live events are not accepted by this demo'},400);
 if(await db(env).prepare('SELECT id FROM events WHERE id=?').bind(event.id).first())return json({received:true,duplicate:true});
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){const cs=event.data.object as Stripe.Checkout.Session;if(cs.mode==='subscription')await syncPlan(env,cs);else await fulfill(env,cs,event.id);}
 if(event.type==='account.updated'){const account=event.data.object as Stripe.Account;const demo=account.metadata?.ghostslot_demo||'';const state=demo?await connectFor(env,demo):null;if(state&&state.account===account.id){const next=await saveConnect(env,demo,account);if(!state.charges&&next.charges)await log(env,demo,'Stripe payouts ready · customer payments now go to your account',null,event.id);}}
 if(['customer.subscription.updated','customer.subscription.deleted'].includes(event.type)){const sub=event.data.object as Stripe.Subscription;const demo=sub.metadata?.ghostslot_plan||'';const plan=demo?await planFor(env,demo):null;if(plan&&plan.subscription===sub.id)await planFromSubscription(env,demo,sub.id,plan.session);}
 if(event.type==='checkout.session.expired'){const cs=event.data.object as Stripe.Checkout.Session;const meta=cs.metadata||{};const row=await slotFor(env,meta.ghostslot_demo||'',meta.slot_id||'');if(row&&row.checkout===cs.id&&row.status==='holding'){const changed=await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=? AND checkout=?").bind(row.id,row.hold,cs.id).run();if(changed.meta.changes)await log(env,row.demo,'Stripe checkout expired · slot released',row.id,event.id);}}
 if(['refund.updated','refund.failed','refund.created'].includes(event.type)){const refund=event.data.object as Stripe.Refund;const row=await db(env).prepare('SELECT * FROM slots WHERE refund=?').bind(refund.id).first<Slot>();if(row&&await applyRefund(env,row,refund))await log(env,row.demo,'Stripe refund status: '+refund.status,row.id,event.id);const rescue=await db(env).prepare('SELECT * FROM deposit_rescues WHERE refund=?').bind(refund.id).first<RescueRow>();if(rescue)await applyRescueRefund(env,rescue,refund,event.id);}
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
 await advanceAuto(env,row);
 const rescue=await rescueFor(env,row.id);
 const campaign=await campaignFor(env,row.id),offerToken=url.searchParams.get('offer')||'';
 const offer=offerToken?await db(env).prepare('SELECT * FROM auto_offers WHERE token=? AND slot=?').bind(offerToken,row.id).first<OfferRow>():null;
 const offerActive=Boolean(offer&&campaign?.status==='running'&&offer.status==='offered'&&offer.expires_at&&offer.expires_at>Date.now());
 const requiresOffer=Boolean(campaign&&campaign.status!=='stopped');
 const reply=(slot:Slot,extra:Record<string,unknown>={},headers:Record<string,string>={})=>json({slot:publicSlot(slot),expired:new Date(slot.date+'T'+slot.time+':00+08:00').getTime()<=Date.now(),ownBooking:Boolean(slot.hold&&slot.hold===claimCookie(request)),stripeReady:ready(env),mode:slot.hold===claimCookie(request)?slot.mode:null,rescueRequiresStripe:rescue?.mode==='stripe_test',automationRequiresOffer:requiresOffer,offerActive,offerEligible:offerToken?offerActive:!requiresOffer,offerStatus:offer?.status||null,...extra},200,headers);
 if(request.method==='GET')return reply(row);
 if(request.method!=='POST')return json({error:'Not found'},404);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON is required'},415);
 const raw=await request.text();if(raw.length>2000)return json({error:'Request too large'},413);
 let body:any;try{body=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(body.action==='verify'||body.action==='cancel'||body.action==='check'){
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
 if((offerToken&&!offerActive)||(requiresOffer&&!offerActive))return json({error:'This invitation is no longer active. Use the current customer offer link.'},409);
 if(rescue&&['setup_pending','setup_failed'].includes(rescue.status))return json({error:'The business must finish setting up this deposit rescue first.'},409);
 if(rescue?.mode==='stripe_test'&&(body.action==='simulate'||(body.action==='checkout'&&env.STRIPE_CONNECTED_ACCOUNT_ID)))return json({error:'This deposit rescue requires a genuine platform Stripe test payment; simulation and connected-account payments cannot claim it.'},409);
 if(new Date(row.date+'T'+row.time+':00+08:00').getTime()<=Date.now())return json({error:'This appointment has passed.'},409);
 if(row.status!=='released')return json({error:'This slot is no longer available. Refresh to see its status.'},409);
 if(body.expectedPrice!==row.price)return json({error:'The offer price changed. Review the updated price before claiming.'},409);
 if(row.source==='booking_feed'&&(!row.checked_at||Date.now()-row.checked_at>15*60000))return json({error:'The business must refresh this opening before it can be booked.'},409);
 if(offer&&body.oneTap===true){body.name=offer.name;body.accepted=true;}
 if(typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>40||body.accepted!==true)return json({error:'Enter a name or alias and confirm the appointment details.'},400);
 if(body.action==='checkout'&&!ready(env))return json({error:'Stripe test Checkout needs an account key. Use simulation.'},503);
 if(body.action==='decline')return reply(row,{notice:'Simulated card declined. The slot is still available; no booking or fee was created.'});
 const hold=id(),mode=body.action==='checkout'?'stripe_test':'simulation';
 // An abandoned Checkout must not freeze the queue: a waitlist offer's hold ends 8 minutes after its offer window.
 const holdUntil=offer?Math.min(Date.now()+31*60000,Math.max(offer.expires_at||0,Date.now())+8*60000):Date.now()+31*60000;
 const claimSql="UPDATE slots SET status='holding',hold=?,hold_until=?,customer=?,mode=? WHERE id=? AND status='released'";
 const locked=offer?await db(env).prepare(claimSql+" AND EXISTS (SELECT 1 FROM auto_offers JOIN auto_campaigns ON auto_campaigns.slot=auto_offers.slot JOIN requests ON requests.id=auto_offers.request WHERE auto_offers.slot=slots.id AND auto_offers.token=? AND auto_offers.status='offered' AND auto_offers.expires_at>? AND auto_campaigns.status='running' AND requests.active=1 AND (slots.source<>'business' OR requests.consent_at IS NOT NULL))").bind(hold,holdUntil,body.name.trim(),mode,row.id,offerToken,Date.now()).run():await db(env).prepare(claimSql+" AND NOT EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id AND status<>'stopped')").bind(hold,holdUntil,body.name.trim(),mode,row.id).run();
 if(!locked.meta.changes)return json({error:'Another customer just claimed this slot.'},409);
 if(offer)await db(env).prepare("UPDATE auto_offers SET hold=? WHERE id=? AND status='offered'").bind(hold,offer.id).run();
 const headers={'Set-Cookie':`ghostslot_claim=${hold}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${url.protocol==='https:'?'; Secure':''}`};
 if(body.action==='simulate'){
  await db(env).prepare("UPDATE slots SET status='paid',hold_until=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();
  await log(env,row.demo,'Simulation: shared slot link claimed · payment confirmed',row.id);
  await advanceAuto(env,(await slotFor(env,row.demo,row.id))!);
  return reply((await slotFor(env,row.demo,row.id))!,{ownBooking:true,mode:'simulation',notice:'Simulated payment successful. Your demo booking is confirmed.'},headers);
 }
 try{
  const origin=env.APP_URL||url.origin,guided=body.returnTo==='guided'&&row.source!=='business'&&Boolean(offerToken),base=guided?`${origin}/?claim=${token}&offer=${encodeURIComponent(offerToken)}`:`${origin}/claim?token=${token}${offerToken?'&offer='+encodeURIComponent(offerToken):''}`,anchor=guided?'#try':'',destination=rescue?undefined:await payoutAccount(env,row.demo);
  const own=row.source==='business'&&destination&&destination===(await connectFor(env,row.demo))?.account;
  const cs=await bookingCheckout(env,{mode:'payment',line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:row.price,product_data:{name:`${row.service} at ${row.business}`,description:`${row.date} · ${row.time} SGT · ${offerToken?'waitlist offer':'shared slot link'} · test booking`}}}],client_reference_id:row.id,metadata:{ghostslot_demo:row.demo,slot_id:row.id,hold_id:hold},payment_intent_data:{metadata:{ghostslot_demo:row.demo,slot_id:row.id},...(destination?{transfer_data:{destination}}:{}),...(own?{application_fee_amount:processingFee(row.price)}:{})},expires_at:Math.floor(Date.now()/1000)+30*60,success_url:`${base}&checkout=success&session_id={CHECKOUT_SESSION_ID}${anchor}`,cancel_url:`${base}&checkout=cancel${anchor}`},hold);
  await db(env).prepare('UPDATE slots SET checkout=?,connected=? WHERE id=? AND hold=?').bind(cs.id,destination?1:0,row.id,hold).run();
  await log(env,row.demo,(offerToken?'Waitlist offer':'Shared slot link')+' opened Stripe Checkout · payment pending',row.id);
  return json({url:cs.url},200,headers);
 }catch(error){await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,customer=NULL,mode=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();throw error;}
}

async function schedulerStatus(env:Env){
 const last=await db(env).prepare("SELECT value,at FROM worker_state WHERE key='refill_last_run'").first<{value:string;at:number}>();
 const recent=Boolean(last&&Date.now()-last.at<15*60000),enabled=env.REFILL_SCHEDULER_ENABLED==='1'||recent;
 return {enabled,healthy:Boolean(enabled&&last&&last.value==='ok'&&recent),lastRun:last?.at||null,intervalMinutes:recent&&env.REFILL_SCHEDULER_ENABLED!=='1'?1:5};
}
// Called only after authenticating an unattended job, or directly by offline tests.
// Bounded batches and a durable lease protect repeated/concurrent scheduler runs.
export async function runBackgroundRefill(env:Env){
 const now=Date.now(),lock=id(),database=db(env);
 await database.prepare("INSERT OR IGNORE INTO worker_state (key,value,at) VALUES ('refill_lock','',0)").run();
 const acquired=await database.prepare("UPDATE worker_state SET value=?,at=? WHERE key='refill_lock' AND at<?").bind(lock,now+120000,now).run();
 if(!acquired.meta.changes)return {busy:true,processed:0,errors:0,attempted:0,accepted:0};
 let processed=0,errors=0,expiredOffers=0,delivery={attempted:0,accepted:0};
 try{
  const rows=(await database.prepare("SELECT s.* FROM slots s JOIN auto_campaigns c ON c.slot=s.id WHERE s.source='business' AND (c.status IN ('running','exhausted','paused') OR s.status='holding') ORDER BY c.last_tick,c.created LIMIT 40").all<Slot>()).results;
  for(const row of rows){
   if(Date.now()-now>30000)break;
   try{const before=await database.prepare("SELECT COUNT(*) AS n FROM auto_offers WHERE slot=? AND status='expired'").bind(row.id).first<{n:number}>();await refreshHold(env,row);await autoDrop(env,(await slotFor(env,row.demo,row.id))!);await advanceAuto(env,(await slotFor(env,row.demo,row.id))!);const after=await database.prepare("SELECT COUNT(*) AS n FROM auto_offers WHERE slot=? AND status='expired'").bind(row.id).first<{n:number}>();expiredOffers+=Math.max(0,(after?.n||0)-(before?.n||0));processed++;}catch{errors++;}
   await database.prepare('UPDATE auto_campaigns SET last_tick=? WHERE slot=?').bind(Date.now(),row.id).run();
  }
  try{delivery=await dispatchNotifications(env,10);}catch{errors++;}
  try{await dispatchEmailAlerts(env,10);}catch{errors++;}
  await database.prepare("INSERT INTO worker_state (key,value,at) VALUES ('refill_last_run',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at").bind(errors?'partial_failure':'ok',Date.now()).run();
  await database.prepare('DELETE FROM job_tokens WHERE expires<?').bind(Date.now()-86400000).run();
  // Retention (see /privacy): requests whose dates ended 30+ days ago, or that left, lose name and contact details.
  const cutoff=new Date(Date.now()+8*3600000-30*86400000).toISOString().slice(0,10);
  await database.prepare("UPDATE requests SET name='Former customer',contact_email=NULL,active=0 WHERE name<>'Former customer' AND demo IN (SELECT demo FROM business_profiles) AND (active=0 OR COALESCE(date_to,date)<?)").bind(cutoff).run();
  await database.prepare("DELETE FROM worker_state WHERE (key LIKE 'rl:%' OR key LIKE 'login:%') AND at<?").bind(Date.now()-86400000).run();
  await database.prepare("DELETE FROM worker_state WHERE key LIKE 'err:%' AND at<?").bind(Date.now()-7*86400000).run();
  await database.prepare("DELETE FROM worker_state WHERE key LIKE 'floor:%' AND at<?").bind(Date.now()-60*86400000).run();
  return {processed,errors,expiredOffers,...delivery};
 }finally{await database.prepare("UPDATE worker_state SET at=0 WHERE key='refill_lock' AND value=?").bind(lock).run();}
}
// Public, throttled tick for the Cloudflare cron Worker (cron-worker/). It only advances due offers and sends
// already-consented alerts, the same work any open GhostSlot page triggers, so it needs no secret.
const icsText=(v:string)=>v.replace(/[\\;,]/g,m=>'\\'+m).replace(/\r?\n/g,'\\n');
const icsTime=(ms:number)=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
async function calendarFeed(request:Request,env:Env){
 const token=new URL(request.url).searchParams.get('token')||'';
 if(!/^[a-f0-9]{48}$/.test(token))return json({error:'Not found'},404);
 const row=await db(env).prepare('SELECT value FROM worker_state WHERE key=?').bind('cal:'+await hashRecovery(token)).first<{value:string}>();if(!row)return json({error:'Not found'},404);
 const business=await businessFor(env,row.value);if(!business)return json({error:'Not found'},404);
 const slots=(await db(env).prepare("SELECT * FROM slots WHERE demo=? AND source='business' AND status IN ('paid','completed') ORDER BY date,time").bind(row.value).all<Slot>()).results;
 const now=icsTime(Date.now());
 const events=slots.map(s=>{const start=new Date(s.date+'T'+s.time+':00+08:00').getTime();return ['BEGIN:VEVENT',`UID:${s.id}@ghostslot`,`DTSTAMP:${now}`,`DTSTART:${icsTime(start)}`,`DTEND:${icsTime(start+s.duration*60000)}`,`SUMMARY:${icsText(`${s.service} · ${s.customer||'GhostSlot booking'}`)}`,`DESCRIPTION:${icsText(`Refilled by GhostSlot. Paid ${money(s.price)} through Stripe${s.status==='completed'?' · completed':''}.`)}`,`LOCATION:${icsText(business.address||business.area)}`,'STATUS:CONFIRMED','END:VEVENT'].join('\r\n');});
 const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//GhostSlot//Refilled bookings//EN','CALSCALE:GREGORIAN',`X-WR-CALNAME:${icsText(business.name+' · GhostSlot')}`,'X-WR-TIMEZONE:Asia/Singapore',...events,'END:VCALENDAR',''].join('\r\n');
 return new Response(body,{headers:{'content-type':'text/calendar; charset=utf-8','cache-control':'private, max-age=300','x-robots-tag':'noindex'}});
}
// A small, redacted error log in D1 (kept 7 days) so failures are visible without a third-party tracker.
// Read it with: node scripts/recent-errors.mjs
async function recordError(env:Env,request:Request,message:string){try{const path=new URL(request.url).pathname;await db(env).prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?)').bind('err:'+id(),JSON.stringify({path,method:request.method,message:message.replace(/(?:sk|rk|rkcs|whsec)_(?:test|live)?_?[A-Za-z0-9]+/g,'[redacted]').replace(/[^\s@]+@[^\s@]+/g,'[email]').slice(0,300)}),Date.now()).run();}catch{}}
const referralCode=async(demo:string)=>(await hashRecovery('ref:'+demo)).slice(0,10);
async function referralFor(env:Env,demo:string){const code=await referralCode(demo);const n=(await db(env).prepare("SELECT COUNT(*) AS n FROM worker_state WHERE key LIKE 'ref:%' AND value=?").bind(code).first<{n:number}>())?.n||0;return {code,joined:n};}
async function sameSecret(a:string,b:string){const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest('SHA-256',enc.encode(a)),crypto.subtle.digest('SHA-256',enc.encode(b))]);const u=new Uint8Array(x),v=new Uint8Array(y);let d=0;for(let i=0;i<u.length;i++)d|=u[i]^v[i];return d===0;}
async function tickEndpoint(request:Request,env:Env){
 if(request.method!=='POST')return json({error:'POST required'},405);
 if(env.TICK_SECRET&&!(await sameSecret(request.headers.get('x-ghostslot-tick')||'',env.TICK_SECRET)))return json({error:'Not allowed'},401);
 const last=await db(env).prepare("SELECT at FROM worker_state WHERE key='refill_last_run'").first<{at:number}>();
 if(last&&Date.now()-last.at<45000)return json({skipped:true});
 const result=await runBackgroundRefill(env);
 return json({processed:result.processed,errors:result.errors});
}
async function backgroundEndpoint(request:Request,env:Env){
 if(request.method!=='POST')return json({error:'POST required'},405);
 const identity=await schedulerIdentity(request,env);if(!identity)return json({error:'Valid scheduler identity required'},401);
 const fresh=await db(env).prepare('INSERT OR IGNORE INTO job_tokens (id,expires) VALUES (?,?)').bind(identity.jti,identity.expires).run();
 if(!fresh.meta.changes)return json({error:'Scheduler token already used'},409);
 return json(await runBackgroundRefill(env));
}
export async function handle(request:Request,env:Env){
 const response=await route(request,env);
 // Sliding owner session: the dashboard's state load renews the 30-day cookie. Public customer pages never touch it.
 const demo=cookie(request);
 if(demo&&response.status<400&&!response.headers.has('Set-Cookie')&&new URL(request.url).pathname==='/api/state'){
  try{if(await businessFor(env,demo))response.headers.append('Set-Cookie',ownerCookie(request,demo)['Set-Cookie']);}catch{}
 }
 return response;
}
async function route(request:Request,env:Env){try{const url=new URL(request.url),path=url.pathname.replace('/api/','');
 if(path==='internal/refill')return await backgroundEndpoint(request,env);
 if(path==='internal/tick')return await tickEndpoint(request,env);
 if(path==='calendar')return await calendarFeed(request,env);
 if(path==='whatsapp/meta')return await whatsappWebhook(request,env,'meta');
 if(path==='whatsapp/twilio')return await whatsappWebhook(request,env,'twilio');
 if(path==='email/unsubscribe'&&request.method==='GET')return await emailUnsubscribe(request,env);
 if(path==='webhook'&&request.method==='POST')return await webhook(request,env);
 if(request.method==='POST'&&request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return json({error:'Origin not allowed'},403);
 if(path==='claim')return await publicClaim(request,env);
 if(path==='rescue')return await publicRescue(request,env);
 if(path==='offer')return await publicOffer(request,env);
 if(path==='first-100')return await firstHundred(env);
 if(path==='waitlist')return await publicWaitlist(request,env);
 if(path==='waitlist-status')return await publicWaitlistStatus(request,env);
 if(path==='config'&&request.method==='GET')return json({email:emailConfig(env).ready,whatsapp:publicWhatsApp(env).ready,stripe:ready(env),turnstileSiteKey:env.TURNSTILE_SECRET_KEY&&env.TURNSTILE_SITE_KEY?env.TURNSTILE_SITE_KEY:null});
 if(path==='waitlist-link')return await waitlistLink(request,env);
 if(['business-create','business-resume','business-login-request','business-login'].includes(path))return await businessAuth(request,env,path);
 if(path==='demo-start'&&request.method==='POST'){await readInput(request);if(await limited(env,request,'demo',20,3600000))return tooMany();const fresh=await seed(env);return json(await snapshot(env,fresh),200,ownerCookie(request,fresh));}
 let demo=await session(request,env);
 // Signed-out visitors get a sign-in prompt, never a silently created sample salon. The sample demo is opt-in (demo-start).
 if(path==='state'&&request.method==='GET'){if(!demo)return json({error:'You are signed out. Sign in to your business, or open the sample salon.',signedOut:true},401);return json(await snapshot(env,demo));}
 if(!demo)return json({error:'Open GhostSlot to start your demo.'},401);
 if(request.method!=='POST')return json({error:'Not found'},404);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'JSON is required'},415);
 const raw=await request.text();if(raw.length>8000)return json({error:'Request too large'},413);let body:Record<string,any>;try{body=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'A JSON object is required'},400);
 const business=await businessFor(env,demo);
 if(['plan-start','plan-check','plan-cancel','plan-portal'].includes(path)){if(!business)return json({error:'Create or resume your business workspace first.'},403);return await planAction(env,url,demo,path);}
 if(['connect-start','connect-check','connect-dashboard','connect-instant-payout'].includes(path)){if(!business)return json({error:'Create or resume your business workspace first.'},403);return await connectAction(env,url,demo,path,business);}
 if(['calendar-link','business-recovery','business-profile','business-service','service-archive','business-cancellation','business-vip','slot-price-drop','slot-auto-drop'].includes(path)){
  if(!business)return json({error:'Create or resume your business workspace first.'},403);
  return await ownerBusinessAction(request,env,demo,path,body,business);
 }
 if(business&&['reset','request','import-feed'].includes(path))return json({error:path==='reset'?'Business data is preserved. Use the separate sample demo action to switch workspaces.':'Business workspaces use their services and consented public waitlist; sample imports and requests are disabled.'},409);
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
 const rescue=await rescueFor(env,row.id);
 const campaign=await campaignFor(env,row.id);
 if(path==='auto-start')return await startAuto(env,row,body.windowSeconds);
 if(['auto-pause','auto-resume','auto-stop'].includes(path)){
  if(!campaign)return json({error:'Start automatic refill first.'},409);
  if(path==='auto-pause')await db(env).prepare("UPDATE auto_campaigns SET status='paused',paused_at=? WHERE slot=? AND status='running'").bind(Date.now(),row.id).run();
  if(path==='auto-resume'&&campaign.status==='paused')await db(env).batch([
   db(env).prepare("UPDATE auto_offers SET expires_at=expires_at+? WHERE slot=? AND status='offered' AND EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=? AND status='paused' AND paused_at=?)").bind(Math.max(0,Date.now()-(campaign.paused_at||Date.now())),row.id,row.id,campaign.paused_at),
   db(env).prepare("UPDATE auto_campaigns SET status='running',paused_at=NULL WHERE slot=? AND status='paused' AND paused_at=?").bind(row.id,campaign.paused_at),
  ]);
  if(path==='auto-stop')await db(env).prepare("UPDATE auto_campaigns SET status='stopped',paused_at=NULL WHERE slot=? AND status IN ('running','paused','exhausted')").bind(row.id).run();
  return json({...await snapshot(env,demo),notice:'Demo automation updated. Any Checkout already in progress can still finish; no further offers are sent.'});
 }
 if(campaign&&campaign.status!=='stopped'&&['release','withdraw','checkout','simulate'].includes(path))return json({error:'Use the active customer offer while automatic refill is running, or stop the campaign first.'},409);
 if(path==='rescue-start')return await startRescue(env,row,body.mode);
 if(path==='rescue-retry'){
  if(!rescue||row.status!=='completed'||!['refund_failed','refund_pending'].includes(rescue.status))return json({error:'Only a completed replacement with an outstanding deposit refund can be retried.'},409);
  await settleRescue(env,row,true);return json({...await snapshot(env,demo),notice:'Original deposit refund status checked. The replacement service remains completed.'});
 }
 if(['release','checkout','simulate'].includes(path)&&new Date(row.date+'T'+row.time+':00+08:00').getTime()<=Date.now())return json({error:'This appointment has passed. Reset the demo for fresh slots.'},409);
 if(rescue&&['release','checkout','simulate'].includes(path)&&['setup_pending','setup_failed'].includes(rescue.status))return json({error:'Finish the original deposit setup before releasing or claiming this slot.'},409);
 if(rescue&&path==='release'&&Number(body.price)<rescue.deposit)return json({error:'A rescued appointment must cover the original S$20 deposit.'},400);
 if(rescue?.mode==='stripe_test'&&(path==='simulate'||(path==='checkout'&&env.STRIPE_CONNECTED_ACCOUNT_ID)))return json({error:'This deposit rescue requires a genuine platform Stripe test replacement payment.'},409);
 if(path==='release'){if(row.status!=='cancelled')return json({error:'This slot has already been released.'},409);const price=Number(body.price);if(!Number.isInteger(price)||price<1000||price>50000)return json({error:'Set a price between S$10 and S$500.'},400);const changed=await db(env).prepare("UPDATE slots SET status='released',price=? WHERE id=? AND status='cancelled' AND NOT EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id AND status<>'stopped')").bind(price,row.id).run();if(!changed.meta.changes)return json({error:'This appointment changed. Refresh before editing it.'},409);await ensureLink(env,row.id);await log(env,demo,'Slot link created · ready to share on WhatsApp · '+row.business,row.id);}
 else if(path==='share'){if(row.status!=='released')return json({error:'Release this slot before creating a link.'},409);await ensureLink(env,row.id);await log(env,demo,'Slot link ready · no WhatsApp message sent',row.id);}
 else if(path==='withdraw'){if(row.status!=='released')return json({error:'Only an unbooked slot can be withdrawn.'},409);const changed=await db(env).prepare("UPDATE slots SET status='cancelled' WHERE id=? AND status='released' AND NOT EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id AND status<>'stopped')").bind(row.id).run();if(!changed.meta.changes)return json({error:'This appointment changed. Stop automatic refill before withdrawing it.'},409);await log(env,demo,'Offer withdrawn · no fee',row.id);}
 else if(path==='checkout'||path==='simulate'){if(row.source==='booking_feed'&&(!row.checked_at||Date.now()-row.checked_at>15*60000))return json({error:'This imported opening needs a fresh availability check. Refresh the sample feed before booking.'},409);if(row.status!=='released')return json({error:'This slot is no longer available. Refresh your matches.'},409);const want=await db(env).prepare('SELECT * FROM requests WHERE id=? AND demo=?').bind(String(body.requestId||''),demo).first<Want>();if(!want||!matches(row,want))return json({error:'This slot does not match the selected request.'},400);
 if(path==='checkout'&&!ready(env))return json({error:'Add your Stripe test secret key to activate hosted Checkout. Simulation remains available.'},503);
 if(path==='simulate'&&body.outcome==='decline'){await log(env,demo,'Simulation: card declined · slot remains available',row.id);return json({...await snapshot(env,demo),notice:'Payment declined. No booking or fee was created.'});}
 const hold=id(),mode=path==='checkout'?'stripe_test':'simulation';const locked=await db(env).prepare("UPDATE slots SET status='holding',hold=?,hold_until=?,customer=?,mode=? WHERE id=? AND status='released' AND NOT EXISTS (SELECT 1 FROM auto_campaigns WHERE slot=slots.id AND status<>'stopped')").bind(hold,Date.now()+31*60000,want.name,mode,row.id).run();if(!locked.meta.changes)return json({error:'Someone else just claimed this slot, or automatic refill started. Refresh to continue.'},409);
 if(path==='simulate'){await db(env).prepare("UPDATE slots SET status='paid',hold_until=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();await log(env,demo,'Simulation: payment confirmed · '+want.name,row.id);}
 else {let cs:Stripe.Checkout.Session;let destination:string|undefined;try{const origin=env.APP_URL||url.origin;destination=rescue?undefined:await payoutAccount(env,demo);cs=await bookingCheckout(env,{mode:'payment',line_items:[{quantity:1,price_data:{currency:'sgd',unit_amount:row.price,product_data:{name:`${row.service} at ${row.business}`,description:`${row.date} · ${row.time} SGT · ${row.duration} minutes · Hackathon test booking`}}}],client_reference_id:row.id,metadata:{ghostslot_demo:demo,slot_id:row.id,hold_id:hold},payment_intent_data:{metadata:{ghostslot_demo:demo,slot_id:row.id},...(destination?{transfer_data:{destination}}:{})},expires_at:Math.floor(Date.now()/1000)+30*60,success_url:`${origin}/dashboard?checkout=success&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${origin}/dashboard?checkout=cancel&slot=${row.id}`},hold);}catch(error){await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,customer=NULL,mode=NULL WHERE id=? AND hold=? AND status='holding'").bind(row.id,hold).run();throw error;}
 await db(env).prepare('UPDATE slots SET checkout=?,connected=? WHERE id=? AND hold=?').bind(cs.id,destination?1:0,row.id,hold).run();await log(env,demo,'Stripe Checkout created · slot reserved for 30 minutes',row.id);return json({url:cs.url});}}
 else if(path==='verify'){if(!row.checkout||row.checkout!==body.sessionId)return json({error:'Checkout does not belong to this booking.'},400);const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);const paid=await fulfill(env,cs);return json({...await snapshot(env,demo),notice:paid?'Stripe payment verified. Your booking is confirmed.':'Payment is not confirmed yet. Please refresh shortly.'});}
 else if(path==='cancel-checkout'){if(row.status==='holding'&&row.checkout){const cs=await stripe(env).checkout.sessions.retrieve(row.checkout);if(cs.payment_status==='paid')await fulfill(env,cs);else{if(cs.status==='open')await stripe(env).checkout.sessions.expire(cs.id);const changed=await db(env).prepare("UPDATE slots SET status='released',hold=NULL,hold_until=NULL,checkout=NULL,customer=NULL,mode=NULL WHERE id=? AND status='holding' AND hold=? AND checkout=?").bind(row.id,row.hold,row.checkout).run();if(changed.meta.changes)await log(env,demo,'Checkout cancelled · slot available again',row.id);}}}
 else if(path==='complete'){
  if(rescue?.mode==='stripe_test'&&(row.mode!=='stripe_test'||row.connected||env.STRIPE_CONNECTED_ACCOUNT_ID))return json({error:'A Stripe deposit rescue requires a paid platform Stripe replacement before completion.'},409);
  const changed=await db(env).prepare("UPDATE slots SET status='completed' WHERE id=? AND status='paid'").bind(row.id).run();
  if(!changed.meta.changes&&!(rescue&&(await slotFor(env,demo,row.id))?.status==='completed'))return json({error:'Only a paid upcoming booking can be completed.'},409);
  if(changed.meta.changes)await log(env,demo,'Appointment completed · recovered revenue recorded',row.id);
  if(rescue)await settleRescue(env,(await slotFor(env,demo,row.id))!);
 }
 else if(path==='refund'){if(row.status!=='paid')return json({error:'This demo refunds upcoming paid bookings only.'},409);const changed=await db(env).prepare("UPDATE slots SET status='refund_pending',refund=NULL WHERE id=? AND status='paid'").bind(row.id).run();if(!changed.meta.changes)return json({error:'Refund already started.'},409);
 if(row.mode==='simulation'){await db(env).prepare("UPDATE slots SET status='refunded' WHERE id=?").bind(row.id).run();await log(env,demo,'Simulation: full refund · no fee earned',row.id);}
 else {try{if(!row.payment)throw new Error('Payment record missing. Contact the demo owner.');const refund=await stripe(env).refunds.create({payment_intent:row.payment,...(row.connected?{reverse_transfer:true}:{})},{idempotencyKey:`refund-${row.payment}-${row.refund||'initial'}`});await db(env).prepare("UPDATE slots SET refund=? WHERE id=? AND status='refund_pending' AND refund IS NULL").bind(refund.id,row.id).run();await applyRefund(env,row,refund);await refreshRefund(env,(await slotFor(env,demo,row.id))!);await log(env,demo,'Stripe refund '+refund.status,row.id);}catch(error){await db(env).prepare("UPDATE slots SET status='paid',refund=? WHERE id=? AND status='refund_pending' AND refund IS NULL").bind(row.refund,row.id).run();throw error;}}}
 else if(path==='duplicate'){if(!['paid','completed'].includes(row.status))return json({error:'Complete a test payment first.'},400);await log(env,demo,'Duplicate event ignored · no second booking',row.id,`duplicate-${row.id}`);}
 else return json({error:'Not found'},404);
 return json(await snapshot(env,demo));
 }catch(error){console.error('request failed',error);const message=error instanceof Error?error.message:'Unexpected error';if(!(error instanceof InputError))await recordError(env,request,message);return json({error:message.replace(/(?:sk|rk|rkcs)_(?:test|live)_[A-Za-z0-9]+/g,'[redacted]')},error instanceof InputError?error.status:500);}}
