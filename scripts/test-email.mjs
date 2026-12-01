import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';

// Offline only: in-memory SQLite stands in for D1, fetch is a fake, no email is sent.
const code=ts.transpileModule(await readFile(new URL('../lib/email.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const email=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

const sqlite=new DatabaseSync(':memory:');
const dir=new URL('../drizzle/',import.meta.url);
for(const file of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())
 for(const statement of (await readFile(new URL(file,dir),'utf8')).split('--> statement-breakpoint'))if(statement.trim())sqlite.exec(statement);
const DB={prepare(sql){let args=[];const stmt=sqlite.prepare(sql);return {bind(...values){args=values;return this;},async run(){const r=stmt.run(...args);return {meta:{changes:Number(r.changes)}};},async first(){return stmt.get(...args)??null;},async all(){return {results:stmt.all(...args)};}};}};
const cols=table=>sqlite.prepare(`PRAGMA table_info(${table})`).all().map(c=>c.name);
function insert(table,row){const names=cols(table),values={};for(const c of sqlite.prepare(`PRAGMA table_info(${table})`).all())if(c.notnull&&c.dflt_value===null&&!(c.name in row))values[c.name]=c.type==='integer'?0:'x';Object.assign(values,row);const keys=Object.keys(values).filter(k=>names.includes(k));sqlite.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...keys.map(k=>values[k]));}

const env={DB,RESEND_API_KEY:'re_fixture_secret',EMAIL_FROM:'GhostSlot <alerts@ghostslot.example>',APP_URL:'https://ghostslot.example/'};
const calls=[];let respond=()=>Response.json({id:'email_fixture_1'});
const fetcher=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');calls.push(options);return respond(options);};
const outbox=offer=>sqlite.prepare('SELECT * FROM email_outbox WHERE offer=?').get(offer);

// Configuration and helpers
assert.equal(email.emailConfig({}).ready,false);
assert.equal(email.emailConfig({...env,EMAIL_FROM:undefined}).ready,false);
assert.equal(email.emailConfig(env).ready,true);
assert.equal(JSON.stringify(email.emailConfig(env)).includes(env.RESEND_API_KEY),false,'config must not expose the key');
assert.ok(email.validEmail('wei.ling@example.sg'));
for(const bad of ['','nope','a@b','a b@example.com','<x>@example.com',null,'x'.repeat(250)+'@e.com'])assert.equal(email.validEmail(bad),false,String(bad));
assert.equal(email.maskEmail('weiling@example.sg'),'we•••@example.sg');

// Message content is escaped and carries the offer and unsubscribe links
const mail=email.composeOfferEmail({name:'<b>Wei</b>',business:'Nail & Co',service:'Gel manicure',date:'2026-12-02',time:'18:00',price:8000,expiresAt:Date.UTC(2026,11,2,10,5),offerUrl:'https://ghostslot.example/offer?token=t1',unsubscribeUrl:'https://ghostslot.example/api/email/unsubscribe?token=u1'});
assert.match(mail.subject,/Nail & Co: an opening for Gel manicure at 18:00/);
assert.ok(mail.html.includes('&lt;b&gt;Wei&lt;/b&gt;')&&!mail.html.includes('<b>Wei</b>'));
assert.ok(mail.text.includes('S$80.00')&&mail.text.includes('18:05 SGT')&&mail.text.includes('offer?token=t1')&&mail.text.includes('unsubscribe?token=u1'));

// sendEmail: success, retryable and permanent failures, network error, secrets never in errors
let r=await email.sendEmail(env,{to:'a@example.com',...mail,idempotencyKey:'k1',unsubscribeUrl:'https://ghostslot.example/u'},fetcher);
assert.deepEqual(r,{status:'sent',providerId:'email_fixture_1'});
const sent=calls.at(-1);assert.equal(sent.headers.Authorization,'Bearer '+env.RESEND_API_KEY);assert.equal(sent.headers['Idempotency-Key'],'k1');
const body=JSON.parse(sent.body);assert.deepEqual(body.to,['a@example.com']);assert.equal(body.from,env.EMAIL_FROM);assert.equal(body.headers['List-Unsubscribe'],'<https://ghostslot.example/u>');
respond=()=>Response.json({message:'rate limited'},{status:429});assert.deepEqual(await email.sendEmail(env,{to:'a@example.com',...mail,idempotencyKey:'k',unsubscribeUrl:'u'},fetcher),{status:'failed',errorCode:'http_429',retry:true});
respond=()=>Response.json({message:'bad from'},{status:422});assert.deepEqual(await email.sendEmail(env,{to:'a@example.com',...mail,idempotencyKey:'k',unsubscribeUrl:'u'},fetcher),{status:'failed',errorCode:'http_422',retry:false});
respond=()=>{throw new Error(env.RESEND_API_KEY);};assert.deepEqual(await email.sendEmail(env,{to:'a@example.com',...mail,idempotencyKey:'k',unsubscribeUrl:'u'},fetcher),{status:'unknown',errorCode:'NETWORK',retry:true});

// Full outbox flow against the real migrations
const now=Date.now();
insert('slots',{id:'s1',demo:'d1',business:'Nail & Co',service:'Gel manicure',date:'2026-12-02',time:'18:00',price:8000,status:'released',source:'business'});
insert('slots',{id:'s2',demo:'d1',business:'Sample Salon',service:'Gel manicure',date:'2026-12-02',time:'18:00',price:8000,status:'released',source:'sample'});
for(const [id,consent] of [['r1',now],['r2',now],['r3',null],['r4',now]])insert('requests',{id,demo:'d1',name:'Customer '+id,active:1,consent_at:consent});
insert('auto_campaigns',{slot:'s1',status:'running'});insert('auto_campaigns',{slot:'s2',status:'running'});
const offer=(id,slot,request,status='offered',expires=now+60000)=>insert('auto_offers',{id,slot,request,token:'tok-'+id,status,expires_at:expires});
offer('o1','s1','r1');offer('o2','s1','r2','queued');offer('o3','s1','r3');offer('o4','s2','r4');offer('o5','s1','r4','offered',now-1000);

await email.emailPreference(env,'r1','Wei@Example.SG');
await email.emailPreference(env,'r2','two@example.com');
await email.emailPreference(env,'r3','three@example.com'); // waitlist consent missing
await email.emailPreference(env,'r4','four@example.com');  // sample slot and expired offer
assert.deepEqual(await email.emailStatus(env,'r1'),{available:true,enabled:true,emailMasked:'we•••@example.sg'});

await email.syncEmailAlerts(env,'s1');await email.syncEmailAlerts(env,'s2');
assert.equal(outbox('o1').status,'pending');
for(const o of ['o2','o3','o4','o5'])assert.equal(outbox(o),undefined,o+' must not be queued');
await email.syncEmailAlerts(env,'s1');assert.equal(sqlite.prepare('SELECT count(*) n FROM email_outbox').get().n,1,'sync is idempotent');

// Not configured: nothing is attempted
calls.length=0;assert.deepEqual(await email.dispatchEmailAlerts({DB},5,fetcher),{attempted:0,sent:0});assert.equal(calls.length,0);

respond=()=>Response.json({id:'email_fixture_2'});
assert.deepEqual(await email.dispatchEmailAlerts(env,5,fetcher),{attempted:1,sent:1});
assert.equal(calls.length,1);const delivered=JSON.parse(calls[0].body);
assert.deepEqual(delivered.to,['wei@example.sg']);assert.equal(calls[0].headers['Idempotency-Key'],'ghostslot-offer-o1');
assert.ok(delivered.text.includes('https://ghostslot.example/offer?token=tok-o1'),'offer link uses APP_URL without double slash');
assert.deepEqual(await email.emailView(env,'o1'),{status:'sent'});
assert.equal(outbox('o1').provider_id,'email_fixture_2');
assert.deepEqual(await email.dispatchEmailAlerts(env,5,fetcher),{attempted:0,sent:0},'a sent alert is never resent');

// Next offer in the sequence: retry on 5xx, then give up after three attempts
sqlite.prepare("UPDATE auto_offers SET status='declined' WHERE id='o1'").run();
sqlite.prepare("UPDATE auto_offers SET status='offered' WHERE id='o2'").run();
await email.syncEmailAlerts(env,'s1');assert.equal(outbox('o2').status,'pending');
respond=()=>new Response('down',{status:503});
await email.dispatchEmailAlerts(env,1,fetcher);assert.equal(outbox('o2').status,'pending');assert.equal(outbox('o2').attempts,1);
sqlite.prepare("UPDATE email_outbox SET next_attempt=0 WHERE offer='o2'").run();await email.dispatchEmailAlerts(env,1,fetcher);
sqlite.prepare("UPDATE email_outbox SET next_attempt=0 WHERE offer='o2'").run();await email.dispatchEmailAlerts(env,1,fetcher);
assert.equal(outbox('o2').status,'failed');assert.equal(outbox('o2').attempts,3);assert.equal(outbox('o2').error_code,'http_503');

// Offer closes before sending → cancelled, not sent
sqlite.prepare("UPDATE auto_offers SET status='expired' WHERE id='o2'").run();
insert('requests',{id:'r5',demo:'d1',name:'Late',active:1,consent_at:now});offer('o6','s1','r5');
await email.emailPreference(env,'r5','late@example.com');await email.syncEmailAlerts(env,'s1');assert.equal(outbox('o6').status,'pending');
sqlite.prepare("UPDATE auto_offers SET status='claimed' WHERE id='o6'").run();await email.syncEmailAlerts(env,'s1');
assert.equal(outbox('o6').status,'cancelled');assert.equal(outbox('o6').error_code,'OFFER_CLOSED');

// Opt-out through the unsubscribe link cancels pending alerts
insert('requests',{id:'r6',demo:'d1',name:'Leaver',active:1,consent_at:now});offer('o7','s1','r6');
await email.emailPreference(env,'r6','leaver@example.com');await email.syncEmailAlerts(env,'s1');assert.equal(outbox('o7').status,'pending');
const unsub=sqlite.prepare("SELECT unsubscribe_token t FROM email_subscriptions WHERE request='r6'").get().t;
let page=await email.emailUnsubscribe(new Request('https://ghostslot.example/api/email/unsubscribe?token='+unsub),env);
assert.equal(page.status,200);assert.match(await page.text(),/Email alerts stopped/);
assert.equal(outbox('o7').status,'cancelled');assert.equal((await email.emailStatus(env,'r6')).enabled,false);
page=await email.emailUnsubscribe(new Request('https://ghostslot.example/api/email/unsubscribe?token=<script>'),env);assert.equal(page.status,404);
page=await email.emailUnsubscribe(new Request('https://ghostslot.example/api/email/unsubscribe?token='+crypto.randomUUID()),env);assert.equal(page.status,404);

// Daily limit stops sending
insert('requests',{id:'r7',demo:'d1',name:'Capped',active:1,consent_at:now});offer('o8','s1','r7');
await email.emailPreference(env,'r7','capped@example.com');await email.syncEmailAlerts(env,'s1');
calls.length=0;respond=()=>Response.json({id:'never'});
assert.deepEqual(await email.dispatchEmailAlerts({...env,EMAIL_MAX_DAILY_MESSAGES:'1'},5,fetcher),{attempted:0,sent:0});
assert.equal(calls.length,0);assert.equal(outbox('o8').error_code,'DAILY_LIMIT');

console.log('Email alert tests passed: config, content escaping, Resend request, retries, idempotency, eligibility, cancellation, unsubscribe and daily limit.');
