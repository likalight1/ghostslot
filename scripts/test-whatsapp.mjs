import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import ts from 'typescript';

// Offline only: fake credentials, intercepted fetch, no provider or account writes.
const code=ts.transpileModule(await readFile(new URL('../lib/whatsapp.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {whatsappConfig,sendWhatsApp,metaChallenge,parseMetaWebhook,parseTwilioWebhook,normalizeWhatsAppNumber}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const meta={APP_URL:'https://ghostslot.example',WHATSAPP_PROVIDER:'meta',WHATSAPP_META_ACCESS_TOKEN:'fixture_meta_access_secret',WHATSAPP_META_PHONE_NUMBER_ID:'123456789012',WHATSAPP_META_APP_SECRET:'fixture_meta_app_secret',WHATSAPP_META_VERIFY_TOKEN:'fixture_verify_secret',WHATSAPP_META_GRAPH_VERSION:'v27.0',WHATSAPP_META_SENDER:'+6581234567'};
const twilio={APP_URL:'https://ghostslot.example',WHATSAPP_PROVIDER:'twilio',WHATSAPP_TWILIO_ACCOUNT_SID:'AC'+'1'.repeat(32),WHATSAPP_TWILIO_AUTH_TOKEN:'fixture_twilio_auth_secret',WHATSAPP_TWILIO_FROM:'whatsapp:+6581234567'};
const input={to:'+6591234567',body:'An opening is available. Review the offer: https://ghostslot.example/offer?token=fixture',offerUrl:'https://ghostslot.example/offer?token=fixture',business:'Fixture Business',service:'Fixture service',date:'2026-12-01',time:'18:00',price:8000,withinWindow:true};
const templateFields='business,service,date,time,price,offerUrl';
const originalFetch=globalThis.fetch,calls=[];
let respond=()=>Response.json({messages:[{id:'wamid.fixture_accepted'}]});
globalThis.fetch=async(url,options)=>{assert.ok(String(url).startsWith('https://graph.facebook.com/')||String(url).startsWith('https://api.twilio.com/'));calls.push({url:String(url),options});return respond(url,options);};
const signMeta=raw=>'sha256='+createHmac('sha256',meta.WHATSAPP_META_APP_SECRET).update(raw).digest('hex');
function signTwilio(raw,path,secret=twilio.WHATSAPP_TWILIO_AUTH_TOKEN){
 const form=new URLSearchParams(raw),params={};for(const [name,value]of form)(params[name]??=[]).push(value);
 const data=Object.keys(params).sort().reduce((text,name)=>text+[...new Set(params[name])].sort().map(value=>name+value).join(''),twilio.APP_URL+path);
 return createHmac('sha1',secret).update(data,'utf8').digest('base64');
}
try{
 assert.equal(whatsappConfig({}).ready,false);assert.equal(whatsappConfig({...meta,WHATSAPP_META_APP_SECRET:undefined}).ready,false);
 assert.equal(whatsappConfig({...meta,WHATSAPP_META_SENDER:undefined}).ready,false);assert.equal(whatsappConfig({...twilio,APP_URL:'http://localhost:5173'}).ready,false);
 assert.equal(whatsappConfig(meta).ready,true);assert.equal(whatsappConfig(twilio).ready,true);assert.equal(whatsappConfig(meta).templateReady,false);
 const publicConfig=JSON.stringify(whatsappConfig(meta));for(const value of [meta.WHATSAPP_META_ACCESS_TOKEN,meta.WHATSAPP_META_APP_SECRET,meta.WHATSAPP_META_VERIFY_TOKEN])assert.equal(publicConfig.includes(value),false);
 assert.equal(JSON.stringify(whatsappConfig(twilio)).includes(twilio.WHATSAPP_TWILIO_AUTH_TOKEN),false);
 assert.equal(normalizeWhatsAppNumber('whatsapp:+6591234567'),'+6591234567');assert.equal(normalizeWhatsAppNumber('6591234567'),'+6591234567');assert.equal(normalizeWhatsAppNumber('javascript:123'),null);
 assert.deepEqual(await sendWhatsApp({},input),{status:'failed',errorCode:'not_configured'});assert.equal(calls.length,0);
 assert.equal((await sendWhatsApp(meta,{...input,withinWindow:false})).errorCode,'template_required');assert.equal(calls.length,0);
 assert.equal((await sendWhatsApp(meta,{...input,offerUrl:'https://attacker.example/offer'})).errorCode,'invalid_message');assert.equal((await sendWhatsApp(meta,{...input,body:'x'.repeat(1601)})).errorCode,'invalid_message');assert.equal(calls.length,0);

 let result=await sendWhatsApp(meta,input);assert.deepEqual(result,{status:'accepted',providerId:'wamid.fixture_accepted'});
 let sent=calls.at(-1);assert.equal(sent.url,'https://graph.facebook.com/v27.0/123456789012/messages');assert.equal(sent.options.headers.Authorization,'Bearer '+meta.WHATSAPP_META_ACCESS_TOKEN);
 let payload=JSON.parse(sent.options.body);assert.equal(payload.type,'text');assert.equal(payload.to,'6591234567');assert.equal(payload.text.body,input.body);assert.equal(payload.template,undefined);assert.equal(sent.options.redirect,'manual','Workers only accept follow or manual');
 const metaTemplate={...meta,WHATSAPP_META_TEMPLATE_NAME:'approved_fixture_only',WHATSAPP_META_TEMPLATE_LANGUAGE:'en_US',WHATSAPP_TEMPLATE_FIELDS:templateFields};
 assert.equal(whatsappConfig(metaTemplate).templateReady,true);
 assert.equal(whatsappConfig({...metaTemplate,WHATSAPP_TEMPLATE_FIELDS:'business,service'}).templateReady,false,'offer link must be in configured template fields');
 result=await sendWhatsApp(metaTemplate,{...input,withinWindow:false});assert.equal(result.status,'accepted');payload=JSON.parse(calls.at(-1).options.body);
 assert.equal(payload.type,'template');assert.equal(payload.text,undefined);assert.equal(payload.template.name,'approved_fixture_only');assert.equal(payload.template.language.code,'en_US');assert.deepEqual(payload.template.components[0].parameters.map(x=>x.text),[input.business,input.service,input.date,input.time,'S$80.00',input.offerUrl]);

 respond=()=>Response.json({sid:'SM'+'a'.repeat(32),status:'queued'});
 result=await sendWhatsApp(twilio,input);assert.equal(result.status,'accepted');sent=calls.at(-1);let form=new URLSearchParams(sent.options.body);
 assert.equal(form.get('From'),'whatsapp:+6581234567');assert.equal(form.get('To'),'whatsapp:+6591234567');assert.equal(form.get('Body'),input.body);assert.equal(form.get('ContentSid'),null);assert.equal(form.get('StatusCallback'),'https://ghostslot.example/api/whatsapp/twilio');
 assert.equal(sent.options.headers.Authorization,'Basic '+Buffer.from(twilio.WHATSAPP_TWILIO_ACCOUNT_SID+':'+twilio.WHATSAPP_TWILIO_AUTH_TOKEN).toString('base64'));
 const twilioTemplate={...twilio,WHATSAPP_TWILIO_CONTENT_SID:'HX'+'b'.repeat(32),WHATSAPP_TEMPLATE_FIELDS:templateFields};
 assert.equal(whatsappConfig(twilioTemplate).templateReady,true);result=await sendWhatsApp(twilioTemplate,{...input,withinWindow:false});assert.equal(result.status,'accepted');form=new URLSearchParams(calls.at(-1).options.body);
 assert.equal(form.get('Body'),null);assert.equal(form.get('ContentSid'),twilioTemplate.WHATSAPP_TWILIO_CONTENT_SID);assert.equal(JSON.parse(form.get('ContentVariables'))['6'],input.offerUrl);

 respond=()=>Response.json({error:{code:190,message:meta.WHATSAPP_META_ACCESS_TOKEN}},{status:400});assert.deepEqual(await sendWhatsApp(meta,input),{status:'failed',errorCode:'meta_190'});
 respond=()=>Response.json({code:20429,message:twilio.WHATSAPP_TWILIO_AUTH_TOKEN},{status:429});assert.deepEqual(await sendWhatsApp(twilio,input),{status:'failed',errorCode:'twilio_20429'});
 respond=()=>Response.json({error:{message:meta.WHATSAPP_META_ACCESS_TOKEN}},{status:503});const before=calls.length;assert.deepEqual(await sendWhatsApp(meta,input),{status:'unknown',errorCode:'provider_unavailable'});assert.equal(calls.length,before+1,'no automatic retry on ambiguous server failure');
 respond=()=>Response.json({sid:'SM'+'c'.repeat(32),status:'undelivered',error_code:63016});assert.equal((await sendWhatsApp(twilio,input)).status,'failed');
 respond=()=>new Response('not-json');assert.equal((await sendWhatsApp(meta,input)).errorCode,'unconfirmed_response');
 respond=()=>{throw new Error('Do not expose '+twilio.WHATSAPP_TWILIO_AUTH_TOKEN);};assert.deepEqual(await sendWhatsApp(twilio,input),{status:'unknown',errorCode:'network_error'});
 respond=(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
 assert.deepEqual(await sendWhatsApp({...meta,WHATSAPP_TIMEOUT_MS:'1'},input),{status:'unknown',errorCode:'send_timeout'});

 const challenge='https://ghostslot.example/api/whatsapp/meta?hub.mode=subscribe&hub.verify_token='+meta.WHATSAPP_META_VERIFY_TOKEN+'&hub.challenge=12345';
 assert.equal(metaChallenge(meta,challenge),'12345');assert.equal(metaChallenge(meta,challenge.replace('12345','<script>')),null);assert.equal(metaChallenge({},challenge),null);assert.equal(metaChallenge(meta,challenge.replace('fixture_verify_secret','wrong')),null);
 const metaPayload={object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:meta.WHATSAPP_META_PHONE_NUMBER_ID},messages:[{from:'6591234567',id:'wamid.inbound',timestamp:'1700000000',type:'text',text:{body:'JOIN fixture'}},{from:'6591234567',id:'wamid.button',timestamp:'1700000000',type:'interactive',interactive:{button_reply:{id:'DECLINE'}}}],statuses:['sent','delivered','read','failed','ignored'].map(status=>({id:'wamid.delivery',status,errors:[{code:131026,message:'Never expose raw error text'}]}))}}]}]};
 const raw=JSON.stringify(metaPayload);let parsed=await parseMetaWebhook(meta,raw,signMeta(raw));
 assert.equal(parsed.valid,true);assert.deepEqual(parsed.inbound[0],{from:'+6591234567',id:'wamid.inbound',text:'JOIN fixture',timestamp:1700000000000});assert.equal(parsed.inbound[1].text,'DECLINE');assert.deepEqual(parsed.delivery.map(x=>x.status),['sent','delivered','read','failed']);assert.equal(parsed.delivery[3].errorCode,'meta_131026');
 assert.deepEqual(await parseMetaWebhook(meta,raw+' ',signMeta(raw)),{valid:false,inbound:[],delivery:[]});assert.equal((await parseMetaWebhook({...meta,WHATSAPP_META_APP_SECRET:undefined},raw,signMeta(raw))).valid,false);
 const wrongMeta=raw.replace(meta.WHATSAPP_META_PHONE_NUMBER_ID,'999999999999');assert.equal((await parseMetaWebhook(meta,wrongMeta,signMeta(wrongMeta))).inbound.length,0,'a signed event for another sender cannot pair our customer');
 assert.equal((await parseMetaWebhook(meta,'{',signMeta('{'))).valid,false);

 const path='/api/whatsapp/twilio?encoded=%2f&quote=%27';
 const inbound=new URLSearchParams({AccountSid:twilio.WHATSAPP_TWILIO_ACCOUNT_SID,MessageSid:'SM'+'d'.repeat(32),From:'whatsapp:+6591234567',To:twilio.WHATSAPP_TWILIO_FROM,Body:'JOIN fixture & café',SmsStatus:'received',UnknownFutureField:'value'}).toString()+'&Extra=z&Extra=a&Extra=z';
 parsed=await parseTwilioWebhook(twilio,inbound,signTwilio(inbound,path),path);assert.equal(parsed.valid,true);assert.equal(parsed.inbound[0].text,'JOIN fixture & café');assert.equal(parsed.inbound[0].from,'+6591234567');assert.ok(Math.abs(Date.now()-parsed.inbound[0].timestamp)<1000);
 assert.equal((await parseTwilioWebhook(twilio,inbound,signTwilio(inbound,path),path.replace('%2f','%2F'))).valid,false,'verify exact encoded URL');
 assert.equal((await parseTwilioWebhook(twilio,inbound+'&UnsignedField=bad',signTwilio(inbound,path),path)).valid,false,'all form fields must be signed');
 assert.equal((await parseTwilioWebhook(twilio,inbound,signTwilio(inbound,path,'wrong-secret'),path)).valid,false);
 const otherAccount=inbound.replace(twilio.WHATSAPP_TWILIO_ACCOUNT_SID,'AC'+'9'.repeat(32));assert.equal((await parseTwilioWebhook(twilio,otherAccount,signTwilio(otherAccount,path),path)).valid,false);
 assert.equal((await parseTwilioWebhook(twilio,inbound,signTwilio(inbound,path),'https://attacker.example')).valid,false);
 for(const status of ['queued','sent','delivered','read','failed','undelivered']){
  const delivery=new URLSearchParams({AccountSid:twilio.WHATSAPP_TWILIO_ACCOUNT_SID,MessageSid:'SM'+'e'.repeat(32),From:twilio.WHATSAPP_TWILIO_FROM,To:'whatsapp:+6591234567',MessageStatus:status,ErrorCode:'63016',ErrorMessage:'Do not expose'}).toString();
  parsed=await parseTwilioWebhook(twilio,delivery,signTwilio(delivery,path),path);assert.equal(parsed.valid,true);assert.equal(parsed.inbound.length,0);assert.equal(parsed.delivery[0].status,status);assert.equal(parsed.delivery[0].errorCode,'twilio_63016');
 }
 console.log('PASS: Meta/Twilio configuration gating, 24h/template routing, payloads, safe outcomes, bounded timeout, signed sender-scoped webhooks, exact Twilio URL/form verification and normalized receipts. No messages sent.');
}finally{globalThis.fetch=originalFetch;}
