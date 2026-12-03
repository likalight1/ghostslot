import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {createHmac} from 'node:crypto';
import ts from 'typescript';
const root=new URL('../',import.meta.url),require=createRequire(import.meta.url);
const mod=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const compile=async path=>ts.transpileModule(await readFile(new URL(path,root),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const wa=mod(await compile('lib/whatsapp.ts')),notification=mod((await compile('lib/notifications.ts')).replace("from './whatsapp'",`from '${wa}'`));
const scheduler=mod(await compile('lib/scheduler-auth.ts')),model=mod(await compile('lib/model.ts'));
const server=mod((await compile('lib/server.ts')).replace("from 'stripe'",`from '${pathToFileURL(require.resolve('stripe')).href}'`).replace("from './model'",`from '${model}'`).replace("from './email'",`from '${mod(await compile('lib/email.ts'))}'`).replace("from './notifications'",`from '${notification}'`).replace("from './scheduler-auth'",`from '${scheduler}'`));
const {handle,runBackgroundRefill}=await import(server),{dispatchNotifications}=await import(notification),{schedulerIdentity}=await import(scheduler);
const sqlite=new DatabaseSync(':memory:');for(const file of (await readdir(new URL('drizzle/',root))).filter(x=>x.endsWith('.sql')).sort())sqlite.exec(await readFile(new URL('drizzle/'+file,root),'utf8'));
function statement(sql,args=[]){const stmt=sqlite.prepare(sql);return {bind:(...a)=>statement(sql,a),first:async()=>stmt.get(...args)||null,all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})};}
const env={DB:{prepare:statement,batch:async a=>Promise.all(a.map(s=>s.run()))},APP_URL:'https://ghostslot.example',REFILL_SCHEDULER_ENABLED:'1',WHATSAPP_PROVIDER:'twilio',WHATSAPP_TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),WHATSAPP_TWILIO_AUTH_TOKEN:'fixture-not-secret',WHATSAPP_TWILIO_FROM:'whatsapp:+14155550101'};
let cookie='',sends=[],responseMode='ok',jwks,twilioLog=[],logReads=0;
globalThis.fetch=async (url,init)=>{
 if(String(url)==='https://token.actions.githubusercontent.com/.well-known/jwks')return Response.json({keys:[jwks]});
 if(/\/Messages\.json\?/.test(String(url))&&!init?.body){logReads++;assert.ok(init.headers.Authorization.startsWith('Basic '));return Response.json({messages:twilioLog});}
 assert.match(String(url),/^https:\/\/api\.twilio\.com\//);const form=new URLSearchParams(init.body);sends.push(form);
 if(responseMode==='timeout')throw Error('simulated network failure');
 return Response.json({sid:'SM'+sends.length.toString(16).padStart(32,'0'),status:'queued'},{status:201});
};
async function api(path,body,credentials=cookie,overrides={}){const r=await handle(new Request(env.APP_URL+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',cookie:credentials,Origin:env.APP_URL},body:body===undefined?undefined:JSON.stringify(body)}),{...env,...overrides});if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};}
let inbound=0;
async function incoming(from,text,extra={}){
 const form=new URLSearchParams({AccountSid:env.WHATSAPP_TWILIO_ACCOUNT_SID,MessageSid:'SM'+(++inbound+1000).toString(16).padStart(32,'0'),From:'whatsapp:'+from,To:env.WHATSAPP_TWILIO_FROM,Body:text,MessageStatus:'received',...extra});
 let input=env.APP_URL+'/api/whatsapp/twilio';for(const key of [...form.keys()].sort())input+=key+form.get(key);
 const signature=createHmac('sha1',env.WHATSAPP_TWILIO_AUTH_TOKEN).update(input).digest('base64');
 const request=()=>new Request(env.APP_URL+'/api/whatsapp/twilio',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','x-twilio-signature':signature},body:form});
 const result=await handle(request(),env);assert.equal(result.status,200);return request;
}
let data=(await api('business-create',{name:'Background fixture',area:'Singapore'})).data;
const merchant=cookie,publicToken=data.business.waitlistToken;
data=(await api('business-service',{name:'Consultation',category:'Other',duration:60,price:9000})).data;
const service=data.services[0].id,date=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
async function join(name,consent=true){const r=await api('waitlist?token='+publicToken,{serviceId:service,name,date,start:'16:00',end:'20:00',budget:10000,consent:true,email:name.toLowerCase().replace(/[^a-z0-9]+/g,'.')+'@example.com',whatsappConsent:consent},'');assert.equal(r.status,200);return r.data.customerToken;}
const first=await join('First'),second=await join('Second'),silent=await join('No WhatsApp',false);
assert.equal((await api('waitlist-status?token='+first,undefined,'')).data.whatsapp.connected,false);
const invalid=await handle(new Request(env.APP_URL+'/api/whatsapp/twilio',{method:'POST',headers:{'x-twilio-signature':'wrong'},body:'Body=GHOSTSLOT'}),env);assert.equal(invalid.status,403);
const pair=await incoming('+6590000001','GHOSTSLOT '+first);await incoming('+6590000002','GHOSTSLOT '+second);await incoming('+6590000003','GHOSTSLOT '+silent);
let status=(await api('waitlist-status?token='+first,undefined,'')).data;assert.equal(status.whatsapp.connected,true);assert.equal(status.whatsapp.phoneMasked,'•••• 0001');assert.ok(!JSON.stringify(status).includes('+6590000001'));
assert.equal((await api('waitlist-status?token='+silent,undefined,'')).data.whatsapp.connected,false);
// Pairing without a webhook: the message is found in Twilio's own log (trial sandboxes have no webhook setting).
const logged=await join('Logged');assert.equal((await api('waitlist-status?token='+logged,undefined,'')).data.whatsapp.connected,false);
twilioLog=[{sid:'SM'+'9'.padStart(32,'0'),from:'whatsapp:+6590000009',body:'GHOSTSLOT '+logged,direction:'inbound',date_sent:new Date().toUTCString()},{sid:'SM'+'8'.padStart(32,'0'),from:'whatsapp:+6590000008',body:'GHOSTSLOT '+logged,direction:'outbound-api',date_sent:new Date().toUTCString()}];
assert.equal((await api('waitlist-status?token='+logged,undefined,'')).data.whatsapp.connected,false,'log lookups are throttled');
sqlite.prepare("UPDATE worker_state SET at=0 WHERE key LIKE 'twlog:%'").run();
status=(await api('waitlist-status?token='+logged,undefined,'')).data;assert.equal(status.whatsapp.connected,true);assert.equal(status.whatsapp.phoneMasked,'•••• 0009');
const readsBefore=logReads;await api('waitlist-status?token='+logged,undefined,'');assert.equal(logReads,readsBefore,'no lookups once connected');
await api('waitlist-status?token='+logged,{action:'leave'},'');twilioLog=[];
data=(await api('business-cancellation',{serviceId:service,date,time:'18:00'},merchant)).data;const slot=data.newSlot;
data=(await api('auto-start',{slotId:slot,windowSeconds:300},merchant)).data;assert.equal(sends.length,1);assert.equal(sends[0].get('To'),'whatsapp:+6590000001');assert.ok(sends[0].get('Body').includes('/offer?token='));
await Promise.all([dispatchNotifications(env),dispatchNotifications(env)]);assert.equal(sends.length,1,'repeat reads must not resend');
const firstOffer=sqlite.prepare('SELECT * FROM auto_offers WHERE slot=? ORDER BY position').all(slot)[0];
await incoming('+14155550101','',{From:env.WHATSAPP_TWILIO_FROM,To:'whatsapp:+6590000001',MessageSid:'SM'+'1'.padStart(32,'0'),MessageStatus:'delivered'});
assert.equal(sqlite.prepare('SELECT status FROM notification_outbox WHERE offer=?').get(firstOffer.id).status,'delivered');
await incoming('+14155550101','',{From:env.WHATSAPP_TWILIO_FROM,To:'whatsapp:+6590000001',MessageSid:'SM'+'1'.padStart(32,'0'),MessageStatus:'sent'});
assert.equal(sqlite.prepare('SELECT status FROM notification_outbox WHERE offer=?').get(firstOffer.id).status,'delivered','out of order receipt cannot regress');
sqlite.prepare('UPDATE auto_offers SET expires_at=? WHERE id=?').run(Date.now()-1000,firstOffer.id);sqlite.prepare("UPDATE worker_state SET at=0 WHERE key='whatsapp_last_send'").run();
const tick=await runBackgroundRefill(env);assert.equal(tick.errors,0);assert.equal(sends.length,2);assert.equal(sends[1].get('To'),'whatsapp:+6590000002');assert.equal(sqlite.prepare('SELECT status FROM auto_offers WHERE id=?').get(firstOffer.id).status,'expired');
// No browser/state read occurred between forced deadline and this assertion.
await incoming('+6590000002','STOP');assert.equal(sqlite.prepare("SELECT consented_at FROM whatsapp_subscriptions WHERE phone='+6590000002'").get(),undefined);
await incoming('+6590000001','STOP');await handle(pair(),env);assert.equal(sqlite.prepare("SELECT phone FROM whatsapp_subscriptions WHERE request=(SELECT id FROM requests WHERE customer_token=?)").get(first).phone,null,'replayed inbound cannot undo opt-out');
const third=await join('Uncertain');await incoming('+6590000004','GHOSTSLOT '+third);
sqlite.prepare("UPDATE auto_offers SET status='expired',expires_at=NULL WHERE slot=? AND status IN ('offered','queued')").run(slot);sqlite.prepare("UPDATE worker_state SET at=0 WHERE key='whatsapp_last_send'").run();responseMode='timeout';
await runBackgroundRefill(env);assert.equal(sends.length,3);const uncertain=sqlite.prepare("SELECT * FROM notification_outbox WHERE status='unknown'").get();assert.ok(uncertain);sqlite.prepare("UPDATE worker_state SET at=0 WHERE key='whatsapp_last_send'").run();await runBackgroundRefill(env);assert.equal(sends.length,3,'unknown delivery never blindly retried');
const fourth=await join('Paused');await incoming('+6590000005','GHOSTSLOT '+fourth);sqlite.prepare("UPDATE auto_offers SET expires_at=? WHERE status='offered'").run(Date.now()-1);sqlite.prepare("UPDATE auto_campaigns SET status='paused' WHERE slot=?").run(slot);await runBackgroundRefill(env);assert.equal(sends.length,3,'paused campaign sends nothing');
assert.equal((await api('internal/refill',{},'')).status,401);
assert.equal((await api('internal/refill',undefined,'')).status,405);
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);jwks={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'fixture-key'};
const base64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url');
async function token(overrides={}){const now=Math.floor(Date.now()/1000),claims={iss:'https://token.actions.githubusercontent.com',aud:env.APP_URL+'/api/internal/refill',repository_id:'1475860477',repository_owner_id:'252963958',repository:'likalight1/ghostslot',ref:'refs/heads/main',workflow_ref:'likalight1/ghostslot/.github/workflows/refill.yml@refs/heads/main',event_name:'workflow_dispatch',exp:now+300,nbf:now-1,iat:now,jti:crypto.randomUUID(),...overrides};const message=base64({alg:'RS256',kid:'fixture-key'})+'.'+base64(claims),signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(message));return message+'.'+Buffer.from(signature).toString('base64url');}
const jwt=await token(),jobRequest=value=>new Request(env.APP_URL+'/api/internal/refill',{method:'POST',headers:{Authorization:'Bearer '+value}});
assert.ok(await schedulerIdentity(jobRequest(jwt),env));assert.equal(await schedulerIdentity(jobRequest(await token({event_name:'pull_request'})),env),null);assert.equal(await schedulerIdentity(jobRequest(await token({repository_id:'999'})),env),null);assert.equal(await schedulerIdentity(jobRequest(await token({aud:'wrong'})),env),null);assert.equal(await schedulerIdentity(jobRequest(jwt),{...env,REFILL_SCHEDULER_ENABLED:'0'}),null);
assert.equal((await handle(jobRequest(jwt),env)).status,200);assert.equal((await handle(jobRequest(jwt),env)).status,409);
console.log('PASS background state advancement with no browser reads; verified opt-in pairing, no unconsented send, signed receipts, monotonic delivery, STOP and replay, deduplication, uncertain-send protection, pause safety, GitHub OIDC scope/signature/replay. No external messages sent.');
