// Email offer alerts through Resend (https://resend.com/docs/api-reference/emails/send-email).
// Off unless RESEND_API_KEY, EMAIL_FROM and APP_URL are configured. Only public-signup
// customers who gave separate email consent are alerted; seeded sample requests never are.
export type EmailEnv={DB?:D1Database;RESEND_API_KEY?:string;EMAIL_FROM?:string;EMAIL_MAX_DAILY_MESSAGES?:string;APP_URL?:string};
export type EmailAlertState={status:'pending'|'sending'|'sent'|'failed'|'cancelled'|'unknown';errorCode?:string};
type Fetcher=typeof fetch;
const db=(env:EmailEnv)=>{if(!env.DB)throw Error('Database missing');return env.DB;};
const id=()=>crypto.randomUUID();
const EMAIL=/^[^\s@<>()",;:]{1,64}@[^\s@<>()",;:]{1,180}\.[a-z]{2,24}$/i;

export function emailConfig(env:EmailEnv){const ready=Boolean(env.RESEND_API_KEY&&env.EMAIL_FROM&&env.APP_URL);return {ready};}
export function validEmail(value:unknown):value is string{return typeof value==='string'&&value.trim().length<=254&&EMAIL.test(value.trim());}
export function maskEmail(email:string){const [user,domain]=email.split('@');return (user.length<=2?user[0]+'•':user.slice(0,2)+'•••')+'@'+domain;}

export async function emailPreference(env:EmailEnv,request:string,email:string|null){
 const database=db(env);
 if(email){await database.prepare('INSERT INTO email_subscriptions (request,email,consented_at,unsubscribe_token) VALUES (?,?,?,?) ON CONFLICT(request) DO UPDATE SET email=excluded.email,consented_at=excluded.consented_at').bind(request,email.trim().toLowerCase(),Date.now(),id()).run();return;}
 await database.prepare('UPDATE email_subscriptions SET consented_at=NULL WHERE request=?').bind(request).run();
 await database.prepare("UPDATE email_outbox SET status='cancelled',error_code='OPTED_OUT',updated=? WHERE request=? AND status='pending'").bind(Date.now(),request).run();
}
export async function emailStatus(env:EmailEnv,request:string){
 const sub=await db(env).prepare('SELECT email,consented_at FROM email_subscriptions WHERE request=?').bind(request).first<{email:string;consented_at:number|null}>();
 const enabled=Boolean(sub?.consented_at);
 return {available:emailConfig(env).ready,enabled,emailMasked:enabled&&sub?maskEmail(sub.email):null};
}
export async function emailView(env:EmailEnv,offer:string):Promise<EmailAlertState|null>{
 const row=await db(env).prepare('SELECT status,error_code FROM email_outbox WHERE offer=?').bind(offer).first<{status:EmailAlertState['status'];error_code:string|null}>();
 return row?{status:row.status,...(row.error_code?{errorCode:row.error_code}:{})}:null;
}
const eligible="o.status='offered' AND o.expires_at>? AND c.status='running' AND s.source='business' AND s.status='released' AND r.active=1 AND r.consent_at IS NOT NULL AND e.consented_at IS NOT NULL";
export async function syncEmailAlerts(env:EmailEnv,slot:string){
 const now=Date.now(),database=db(env);
 await database.prepare(`INSERT OR IGNORE INTO email_outbox (offer,request,status,created,updated) SELECT o.id,o.request,'pending',?,? FROM auto_offers o JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id JOIN requests r ON r.id=o.request JOIN email_subscriptions e ON e.request=r.id WHERE s.id=? AND ${eligible}`).bind(now,now,slot,now).run();
 await database.prepare(`UPDATE email_outbox SET status='cancelled',error_code='OFFER_CLOSED',updated=? WHERE offer IN (SELECT id FROM auto_offers WHERE slot=?) AND status='pending' AND NOT EXISTS (SELECT 1 FROM auto_offers o JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id JOIN requests r ON r.id=o.request JOIN email_subscriptions e ON e.request=r.id WHERE o.id=email_outbox.offer AND ${eligible})`).bind(now,slot,now).run();
}
const sgt=(ms:number)=>new Intl.DateTimeFormat('en-SG',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Singapore'}).format(new Date(ms));
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
export function composeOfferEmail(x:{name:string;business:string;service:string;date:string;time:string;price:number;expiresAt:number;offerUrl:string;unsubscribeUrl:string}){
 const price='S$'+(x.price/100).toFixed(2),until=sgt(x.expiresAt);
 const subject=`${x.business}: an opening for ${x.service} at ${x.time}`;
 const text=`Hi ${x.name},\n\n${x.business} has an opening that fits your waitlist request:\n${x.service}\n${x.date} at ${x.time} (Singapore time)\n${price}\n\nIt's yours to claim until ${until} SGT. After that it goes to the next person on the waitlist.\nReview and pay only if it suits you: ${x.offerUrl}\n\nThis is a test environment; no real money is charged.\nStop email alerts: ${x.unsubscribeUrl}`;
 const html=`<div style="font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;color:#10231a;max-width:480px"><p>Hi ${esc(x.name)},</p><p><b>${esc(x.business)}</b> has an opening that fits your waitlist request:</p><p style="font-size:18px;margin:16px 0"><b>${esc(x.service)}</b><br>${esc(x.date)} at ${esc(x.time)} (Singapore time)<br><b>${price}</b></p><p>It's yours to claim until <b>${until} SGT</b>. After that it goes to the next person on the waitlist.</p><p><a href="${esc(x.offerUrl)}" style="display:inline-block;background:#1c5a3d;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:600">Review the opening</a></p><p style="color:#56635b;font-size:13px">Test environment: no real money is charged. <a href="${esc(x.unsubscribeUrl)}" style="color:#56635b">Stop email alerts</a>.</p></div>`;
 return {subject,text,html};
}
export async function sendEmail(env:EmailEnv,message:{to:string;subject:string;text:string;html:string;idempotencyKey:string;unsubscribeUrl:string},fetcher:Fetcher=fetch):Promise<{status:'sent'|'failed'|'unknown';providerId?:string;errorCode?:string;retry?:boolean}>{
 let res:Response;
 try{res=await fetcher('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':message.idempotencyKey},body:JSON.stringify({from:env.EMAIL_FROM,to:[message.to],subject:message.subject,text:message.text,html:message.html,headers:{'List-Unsubscribe':`<${message.unsubscribeUrl}>`}})});}
 catch{return {status:'unknown',errorCode:'NETWORK',retry:true};}
 if(res.ok){const data=await res.json().catch(()=>({})) as {id?:string};return {status:'sent',providerId:typeof data.id==='string'?data.id:undefined};}
 // Resend deduplicates on the idempotency key, so retrying rate limits and server errors cannot double-send.
 return {status:'failed',errorCode:'http_'+res.status,retry:res.status===429||res.status>=500};
}
export async function dispatchEmailAlerts(env:EmailEnv,limit=2,fetcher:Fetcher=fetch){
 if(!emailConfig(env).ready)return {attempted:0,sent:0};
 const database=db(env),now=Date.now(),base=env.APP_URL!.replace(/\/$/,'');let attempted=0,sent=0;
 await database.prepare("UPDATE email_outbox SET status='pending',lease_until=NULL WHERE status='sending' AND lease_until<? AND attempts<3").bind(now).run();
 for(let n=0;n<Math.min(limit,10);n++){
  const row=await database.prepare(`SELECT x.offer,x.request,x.attempts,o.token,o.expires_at,r.name,e.email,e.unsubscribe_token,s.business,s.service,s.date,s.time,s.price FROM email_outbox x JOIN auto_offers o ON o.id=x.offer JOIN requests r ON r.id=x.request JOIN email_subscriptions e ON e.request=r.id JOIN slots s ON s.id=o.slot JOIN auto_campaigns c ON c.slot=s.id WHERE x.status='pending' AND x.next_attempt<=? AND ${eligible} ORDER BY x.created LIMIT 1`).bind(Date.now(),Date.now()).first<{offer:string;request:string;attempts:number;token:string;expires_at:number;name:string;email:string;unsubscribe_token:string;business:string;service:string;date:string;time:string;price:number}>();
  if(!row)break;
  const quotaKey='email_quota:'+new Date().toISOString().slice(0,10),quota=await database.prepare('SELECT value FROM worker_state WHERE key=?').bind(quotaKey).first<{value:string}>();
  const dailyMax=Math.min(1000,Math.max(1,Number(env.EMAIL_MAX_DAILY_MESSAGES)||100));
  if(Number(quota?.value||0)>=dailyMax){await database.prepare("UPDATE email_outbox SET status='failed',error_code='DAILY_LIMIT',updated=? WHERE offer=? AND status='pending'").bind(Date.now(),row.offer).run();break;}
  const claimed=await database.prepare("UPDATE email_outbox SET status='sending',attempts=attempts+1,lease_until=?,updated=? WHERE offer=? AND status='pending'").bind(Date.now()+30000,Date.now(),row.offer).run();
  if(!claimed.meta.changes)continue;
  await database.prepare('INSERT INTO worker_state (key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at').bind(quotaKey,String(Number(quota?.value||0)+1),Date.now()).run();
  const offerUrl=`${base}/offer?token=${row.token}`,unsubscribeUrl=`${base}/api/email/unsubscribe?token=${row.unsubscribe_token}`;
  const mail=composeOfferEmail({name:row.name,business:row.business,service:row.service,date:row.date,time:row.time,price:row.price,expiresAt:row.expires_at,offerUrl,unsubscribeUrl});
  attempted++;
  const result=await sendEmail(env,{to:row.email,...mail,idempotencyKey:'ghostslot-offer-'+row.offer,unsubscribeUrl},fetcher);
  const retry=Boolean(result.retry)&&row.attempts+1<3;
  await database.prepare("UPDATE email_outbox SET status=?,provider_id=?,error_code=?,lease_until=NULL,next_attempt=?,updated=? WHERE offer=? AND status='sending'").bind(retry?'pending':result.status,result.providerId||null,result.errorCode||null,Date.now()+15000,Date.now(),row.offer).run();
  if(result.status==='sent')sent++;
 }
 return {attempted,sent};
}
export async function emailUnsubscribe(request:Request,env:EmailEnv){
 const token=new URL(request.url).searchParams.get('token')||'';
 const page=(title:string,body:string,status=200)=>new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:system-ui,sans-serif;background:#f6f5f0;color:#10231a;display:grid;place-items:center;min-height:90vh;margin:0"><main style="max-width:420px;padding:24px"><h1 style="font-size:26px">${title}</h1><p>${body}</p></main></body>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 if(!/^[a-f0-9-]{36}$/.test(token))return page('Link not recognised','This unsubscribe link is invalid.',404);
 const sub=await db(env).prepare('SELECT request FROM email_subscriptions WHERE unsubscribe_token=?').bind(token).first<{request:string}>();
 if(!sub)return page('Link not recognised','This unsubscribe link could not be found.',404);
 await emailPreference(env,sub.request,null);
 return page('Email alerts stopped','You will not receive more GhostSlot offer emails for this waitlist request. Your private waitlist page still shows any offers.');
}
