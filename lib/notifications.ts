import type {NotificationState} from './model';
import {whatsappConfig,sendWhatsApp,metaChallenge,parseMetaWebhook,parseTwilioWebhook,type WhatsAppEnv} from './whatsapp';
type Env=WhatsAppEnv&{DB?:D1Database;WHATSAPP_MAX_DAILY_MESSAGES?:string;WHATSAPP_TWILIO_SANDBOX_JOIN_CODE?:string};
type Subscription={request:string;phone:string|null;consented_at:number|null;connected_at:number|null;last_inbound:number|null};
const db=(env:Env)=>{if(!env.DB)throw Error('Database missing');return env.DB;};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const id=()=>crypto.randomUUID();
export function publicWhatsApp(env:Env){const c=whatsappConfig(env);return {ready:c.ready,provider:c.provider,sender:c.sender,templateReady:c.templateReady};}
export async function whatsappPreference(env:Env,request:string,enable:boolean){
 if(enable)await db(env).prepare('INSERT INTO whatsapp_subscriptions (request,consented_at) VALUES (?,?) ON CONFLICT(request) DO UPDATE SET consented_at=excluded.consented_at,connected_at=NULL,phone=NULL,last_inbound=NULL').bind(request,Date.now()).run();
 else await db(env).prepare('UPDATE whatsapp_subscriptions SET consented_at=NULL,connected_at=NULL,phone=NULL,last_inbound=NULL WHERE request=?').bind(request).run();
 if(!enable)await db(env).prepare("UPDATE notification_outbox SET status='cancelled',error_code='OPTED_OUT',updated=? WHERE request=? AND status='pending'").bind(Date.now(),request).run();
}
export async function whatsappStatus(env:Env,request:string,token:string){
 await pairFromTwilioLog(env,request,token).catch(()=>{});
 const config=whatsappConfig(env),sub=await db(env).prepare('SELECT * FROM whatsapp_subscriptions WHERE request=?').bind(request).first<Subscription>();
 const consented=Boolean(sub?.consented_at),connected=Boolean(consented&&sub?.phone&&sub.connected_at);
 const sandboxCode=(env.WHATSAPP_TWILIO_SANDBOX_JOIN_CODE||'').replace(/^join\s+/i,'').trim();
 const sandboxJoinUrl=config.ready&&config.provider==='twilio'&&config.sender&&/^[a-z0-9-]{3,80}$/i.test(sandboxCode)?'https://wa.me/'+config.sender.replace(/\D/g,'')+'?text='+encodeURIComponent('join '+sandboxCode):null;
 return {available:config.ready,sandboxJoinUrl,consented,connected,phoneMasked:connected?'•••• '+sub!.phone!.slice(-4):null,connectUrl:config.ready&&config.sender&&consented&&!connected?'https://wa.me/'+config.sender.replace(/\D/g,'')+'?text='+encodeURIComponent('GHOSTSLOT '+token):null,status:!config.ready?'sender_not_configured':!consented?'not_enabled':connected?'connected':'awaiting_message'};
}
// Twilio's newer trial sandbox has no inbound webhook setting, so the pairing message never reaches us.
// While a customer waits to pair, look for their "GHOSTSLOT <token>" message in Twilio's own message log
// (authenticated with the account's credentials, so the sender number is as trustworthy as a signed webhook).
async function pairFromTwilioLog(env:Env,request:string,token:string){
 const config=whatsappConfig(env);if(!config.ready||config.provider!=='twilio'||!config.sender)return;
 if(!/^[a-f0-9-]{36}$/i.test(token))return;
 const sub=await db(env).prepare('SELECT * FROM whatsapp_subscriptions WHERE request=?').bind(request).first<Subscription>();
 if(!sub?.consented_at||(sub.phone&&sub.connected_at))return;
 const key='twlog:'+request,now=Date.now();
 const won=await db(env).prepare("INSERT INTO worker_state (key,value,at) VALUES (?,'',?) ON CONFLICT(key) DO UPDATE SET at=excluded.at WHERE worker_state.at<?").bind(key,now,now-8000).run();
 if(!won.meta.changes)return;
 const account=env.WHATSAPP_TWILIO_ACCOUNT_SID!,url=`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json?To=${encodeURIComponent('whatsapp:'+config.sender)}&PageSize=50`;
 const res=await fetch(url,{headers:{Authorization:'Basic '+btoa(account+':'+env.WHATSAPP_TWILIO_AUTH_TOKEN)}});if(!res.ok)return;
 const data=await res.json() as {messages?:{sid:string;from:string;body:string;direction:string;date_sent?:string|null;date_created?:string}[]};
 const want='ghostslot '+token.toLowerCase();
 const hit=(data.messages||[]).find(m=>m.direction==='inbound'&&(m.body||'').trim().toLowerCase()===want&&Date.parse(m.date_sent||m.date_created||'')>now-86400000);
 if(!hit)return;
 const phone=(hit.from||'').replace(/^whatsapp:/,'');if(!/^\+[1-9]\d{7,14}$/.test(phone))return;
 const stamp=Math.min(now,Date.parse(hit.date_sent||hit.date_created||'')||now);
 await db(env).prepare('INSERT OR IGNORE INTO inbound_messages (id,received) VALUES (?,?)').bind('twilio:'+hit.sid,now).run();
 await db(env).prepare('UPDATE whatsapp_subscriptions SET phone=?,connected_at=?,last_inbound=? WHERE request=? AND consented_at IS NOT NULL AND (phone IS NULL OR phone=?) AND request IN (SELECT id FROM requests WHERE customer_token=? AND active=1 AND consent_at IS NOT NULL)').bind(phone,now,stamp,request,phone,token.toLowerCase()).run();
}
export async function notificationView(env:Env,offer:string):Promise<NotificationState|null>{const row=await db(env).prepare('SELECT status,error_code FROM notification_outbox WHERE offer=?').bind(offer).first<{status:NotificationState['status'];error_code:string|null}>();return row?{status:row.status,...(row.error_code?{errorCode:row.error_code}:{})}:null;}
export async function syncNotifications(env:Env,slot:string){
 const now=Date.now();
 // Never send seeded/demo requests. Public signup plus a signed inbound message
 // supplies consent and verifies the destination number independently of a form.
 await db(env).prepare("INSERT OR IGNORE INTO notification_outbox (offer,request,status,created,updated) SELECT o.id,o.request,'pending',?,? FROM auto_offers o JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id JOIN requests r ON r.id=o.request JOIN whatsapp_subscriptions w ON w.request=r.id WHERE s.id=? AND s.source='business' AND s.status='released' AND c.status='running' AND o.status='offered' AND o.expires_at>? AND r.active=1 AND r.consent_at IS NOT NULL AND w.consented_at IS NOT NULL").bind(now,now,slot,now).run();
 await db(env).prepare("UPDATE notification_outbox SET status='cancelled',error_code='OFFER_CLOSED',updated=? WHERE offer IN (SELECT id FROM auto_offers WHERE slot=?) AND status='pending' AND NOT EXISTS (SELECT 1 FROM auto_offers o JOIN auto_campaigns c ON c.slot=o.slot JOIN requests r ON r.id=o.request JOIN whatsapp_subscriptions w ON w.request=r.id JOIN slots s ON s.id=o.slot WHERE o.id=notification_outbox.offer AND o.status='offered' AND c.status IN ('running','paused') AND s.status IN ('released','holding') AND r.active=1 AND r.consent_at IS NOT NULL AND w.consented_at IS NOT NULL)").bind(now,slot).run();
}
const receiptRanks:Record<string,number>={queued:1,accepted:1,sent:2,failed:3,undelivered:3,delivered:4,read:5};
async function applyReceipt(env:Env,providerId:string){
 const receipt=await db(env).prepare('SELECT * FROM notification_receipts WHERE id=?').bind(providerId).first<{status:string;error_code:string|null}>();
 if(receipt)await db(env).prepare("UPDATE notification_outbox SET status=?,error_code=?,updated=? WHERE provider_id=? AND status NOT IN ('cancelled')").bind(receipt.status==='queued'?'accepted':receipt.status==='undelivered'?'failed':receipt.status,receipt.error_code,Date.now(),providerId).run();
}
export async function whatsappWebhook(request:Request,env:Env,provider:'meta'|'twilio'){
 if(whatsappConfig(env).provider!==provider)return json({error:'Sender not configured'},503);
 if(provider==='meta'&&request.method==='GET'){const challenge=metaChallenge(env,new URL(request.url));return challenge===null?json({error:'Invalid verification token'},403):new Response(challenge,{headers:{'Content-Type':'text/plain'}});}
 if(request.method!=='POST')return json({error:'POST required'},405);
 const raw=await request.text();if(raw.length>128000)return json({error:'Payload too large'},413);
 const url=new URL(request.url),parsed=provider==='meta'?await parseMetaWebhook(env,raw,request.headers.get('x-hub-signature-256')):await parseTwilioWebhook(env,raw,request.headers.get('x-twilio-signature'),url.pathname+url.search);
 if(!parsed.valid)return json({error:'Invalid provider signature'},403);
 for(const message of parsed.inbound.slice(0,50)){
  const fresh=await db(env).prepare('INSERT OR IGNORE INTO inbound_messages (id,received) VALUES (?,?)').bind(provider+':'+message.id,Date.now()).run();if(!fresh.meta.changes)continue;
  // A stale replay cannot reopen a messaging window. Provider retries are already deduplicated.
  if(!/^\+[1-9]\d{7,14}$/.test(message.from)||message.timestamp<Date.now()-86400000||message.timestamp>Date.now()+300000)continue;
  const text=message.text.trim(),stamp=Math.min(Date.now(),message.timestamp);
  if(/^(stop|unsubscribe|cancel|end|quit)$/i.test(text)){
   await db(env).prepare("UPDATE notification_outbox SET status='cancelled',error_code='OPTED_OUT',updated=? WHERE status='pending' AND request IN (SELECT request FROM whatsapp_subscriptions WHERE phone=?)").bind(Date.now(),message.from).run();
   await db(env).prepare('UPDATE whatsapp_subscriptions SET consented_at=NULL,connected_at=NULL,last_inbound=NULL,phone=NULL WHERE phone=?').bind(message.from).run();continue;
  }
  await db(env).prepare('UPDATE whatsapp_subscriptions SET last_inbound=MAX(COALESCE(last_inbound,0),?) WHERE phone=? AND consented_at IS NOT NULL').bind(stamp,message.from).run();
  const pairing=text.match(/^GHOSTSLOT ([a-f0-9-]{36})$/i);
  if(pairing)await db(env).prepare('UPDATE whatsapp_subscriptions SET phone=?,connected_at=?,last_inbound=? WHERE consented_at IS NOT NULL AND (phone IS NULL OR phone=?) AND request IN (SELECT id FROM requests WHERE customer_token=? AND active=1 AND consent_at IS NOT NULL)').bind(message.from,Date.now(),stamp,message.from,pairing[1].toLowerCase()).run();
 }
 for(const receipt of parsed.delivery.slice(0,100)){
  const rank=receiptRanks[receipt.status];if(!rank)continue;
  await db(env).prepare('INSERT INTO notification_receipts (id,status,rank,error_code,at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,rank=excluded.rank,error_code=excluded.error_code,at=excluded.at WHERE excluded.rank>notification_receipts.rank').bind(receipt.id,receipt.status,rank,receipt.errorCode||null,Date.now()).run();
  await applyReceipt(env,receipt.id);
 }
 return provider==='twilio'?new Response('<Response/>',{headers:{'Content-Type':'text/xml'}}):json({received:true});
}
type Candidate={offer:string;request:string;token:string;name:string;phone:string;last_inbound:number;business:string;service:string;date:string;time:string;price:number;expires_at:number;attempts:number};
export async function dispatchNotifications(env:Env,limit=1){
 if(!whatsappConfig(env).ready||!env.APP_URL)return {attempted:0,accepted:0};
 const database=db(env),lock=id(),now=Date.now();
 await database.prepare("INSERT OR IGNORE INTO worker_state (key,value,at) VALUES ('whatsapp_send','',0)").run();
 const won=await database.prepare("UPDATE worker_state SET value=?,at=? WHERE key='whatsapp_send' AND at<?").bind(lock,now+90000,now).run();if(!won.meta.changes)return {attempted:0,accepted:0};
 let attempted=0,accepted=0;
 try{
  await database.prepare("UPDATE notification_outbox SET status='unknown',error_code='DELIVERY_UNCERTAIN',updated=? WHERE status='sending' AND lease_until<?").bind(now,now).run();
  for(let n=0;n<Math.min(limit,10);n++){
   if(Date.now()-now>35000)break;
   const last=await database.prepare("SELECT at FROM worker_state WHERE key='whatsapp_last_send'").first<{at:number}>();
   if(last&&Date.now()-last.at<3100){if(limit===1)break;await new Promise(r=>setTimeout(r,3100-(Date.now()-last.at)));}
   const row=await database.prepare("SELECT x.offer,x.request,x.attempts,o.token,o.expires_at,r.name,w.phone,w.last_inbound,s.business,s.service,s.date,s.time,s.price FROM notification_outbox x JOIN auto_offers o ON o.id=x.offer JOIN requests r ON r.id=x.request JOIN whatsapp_subscriptions w ON w.request=r.id JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id WHERE x.status='pending' AND x.next_attempt<=? AND o.status='offered' AND o.expires_at>? AND c.status='running' AND s.source='business' AND s.status='released' AND r.active=1 AND r.consent_at IS NOT NULL AND w.consented_at IS NOT NULL AND w.phone IS NOT NULL AND w.connected_at IS NOT NULL ORDER BY x.created LIMIT 1").bind(Date.now(),Date.now()+15000).first<Candidate>();if(!row)break;
   if(new Date(row.date+'T'+row.time+':00+08:00').getTime()<=Date.now()){await database.prepare("UPDATE notification_outbox SET status='cancelled',error_code='APPOINTMENT_PASSED',updated=? WHERE offer=?").bind(Date.now(),row.offer).run();continue;}
   const quotaKey='whatsapp_quota:'+new Date().toISOString().slice(0,10),quota=await database.prepare('SELECT value FROM worker_state WHERE key=?').bind(quotaKey).first<{value:string}>();
   const dailyMax=Math.min(1000,Math.max(1,Number(env.WHATSAPP_MAX_DAILY_MESSAGES)||100));
   if(Number(quota?.value||0)>=dailyMax){await database.prepare("UPDATE notification_outbox SET status='failed',error_code='SENDER_DAILY_LIMIT',updated=? WHERE offer=? AND status='pending'").bind(Date.now(),row.offer).run();break;}
   const phoneCount=await database.prepare('SELECT COUNT(*) AS n FROM notification_outbox x JOIN whatsapp_subscriptions w ON w.request=x.request WHERE w.phone=? AND x.attempts>0 AND x.updated>?').bind(row.phone,Date.now()-86400000).first<{n:number}>();
   if((phoneCount?.n||0)>=10){await database.prepare("UPDATE notification_outbox SET status='failed',error_code='RECIPIENT_DAILY_LIMIT',updated=? WHERE offer=? AND status='pending'").bind(Date.now(),row.offer).run();continue;}
   const claimed=await database.prepare("UPDATE notification_outbox SET status='sending',attempts=attempts+1,lease_until=?,updated=? WHERE offer=? AND status='pending' AND EXISTS (SELECT 1 FROM auto_offers o JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id JOIN whatsapp_subscriptions w ON w.request=o.request JOIN requests r ON r.id=o.request WHERE o.id=notification_outbox.offer AND o.status='offered' AND o.expires_at>? AND c.status='running' AND s.status='released' AND w.consented_at IS NOT NULL AND w.phone=? AND r.active=1 AND r.consent_at IS NOT NULL)").bind(Date.now()+60000,Date.now(),row.offer,Date.now()+15000,row.phone).run();if(!claimed.meta.changes)continue;
   await database.prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind(quotaKey,String(Number(quota?.value||0)+1),Date.now()).run();
   await database.prepare("INSERT INTO worker_state (key,value,at) VALUES ('whatsapp_last_send','',?) ON CONFLICT(key) DO UPDATE SET at=excluded.at").bind(Date.now()).run();
   const offerUrl=env.APP_URL.replace(/\/$/,'')+'/offer?token='+row.token,price='S$'+(row.price/100).toFixed(2);
   const body=`GhostSlot: ${row.business} has an opening for ${row.service} on ${row.date} at ${row.time} SGT (${price}). Your offer is reserved until ${new Intl.DateTimeFormat('en-SG',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Singapore'}).format(new Date(row.expires_at))} SGT. Review and pay only if it suits you: ${offerUrl}\nTest payment environment. Reply STOP to stop WhatsApp offers.`;
   attempted++;let result:Awaited<ReturnType<typeof sendWhatsApp>>;
   try{result=await sendWhatsApp(env,{to:row.phone,body,offerUrl,business:row.business,service:row.service,date:row.date,time:row.time,price,withinWindow:Date.now()-row.last_inbound<86400000});}catch{result={status:'unknown',errorCode:'DELIVERY_UNCERTAIN'};}
   // Only a definite rate rejection is retried. An uncertain network result could
   // already have sent a message, so automatic retries would risk duplicates.
   const retry=result.status==='failed'&&['http_429','twilio_20429','twilio_63018','meta_130429'].includes(result.errorCode||'')&&row.attempts<2;
   await database.prepare("UPDATE notification_outbox SET status=?,provider_id=?,error_code=?,lease_until=NULL,next_attempt=?,updated=? WHERE offer=? AND status='sending'").bind(retry?'pending':result.status,result.providerId||null,result.errorCode||null,Date.now()+30000,Date.now(),row.offer).run();
   if(result.providerId)await applyReceipt(env,result.providerId);if(result.status==='accepted')accepted++;
  }
 }finally{await database.prepare("UPDATE worker_state SET at=0 WHERE key='whatsapp_send' AND value=?").bind(lock).run();}
 return {attempted,accepted};
}
