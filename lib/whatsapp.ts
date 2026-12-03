/** Provider transport only. Callers own consent, verified 24h windows, deduplication and outbox locks. */
export type WhatsAppEnv = {
 APP_URL?:string; WHATSAPP_PROVIDER?:string; WHATSAPP_TIMEOUT_MS?:string;
 WHATSAPP_META_ACCESS_TOKEN?:string; WHATSAPP_META_PHONE_NUMBER_ID?:string;
 WHATSAPP_META_APP_SECRET?:string; WHATSAPP_META_VERIFY_TOKEN?:string;
 WHATSAPP_META_GRAPH_VERSION?:string; WHATSAPP_META_SENDER?:string;
 WHATSAPP_META_TEMPLATE_NAME?:string; WHATSAPP_META_TEMPLATE_LANGUAGE?:string;
 WHATSAPP_TWILIO_ACCOUNT_SID?:string; WHATSAPP_TWILIO_AUTH_TOKEN?:string;
 WHATSAPP_TWILIO_FROM?:string; WHATSAPP_TWILIO_CONTENT_SID?:string;
 /** Ordered positional variables in an operator-configured, approved template. */
 WHATSAPP_TEMPLATE_FIELDS?:string;
};
export type WhatsAppSendInput = {to:string;body:string;offerUrl:string;business:string;service:string;date:string;time:string;price:string|number;withinWindow:boolean};
export type WhatsAppSendResult = {status:'accepted'|'failed'|'unknown';providerId?:string;errorCode?:string};
export type WhatsAppInbound = {from:string;text:string;id:string;timestamp:number};
export type WhatsAppDelivery = {id:string;status:'queued'|'sent'|'delivered'|'read'|'failed'|'undelivered';errorCode?:string};
export type WhatsAppWebhook = {valid:boolean;inbound:WhatsAppInbound[];delivery:WhatsAppDelivery[]};
type Provider='meta'|'twilio';
const fields=['business','service','date','time','price','offerUrl'] as const;
type TemplateField=typeof fields[number];
const encoder=new TextEncoder();
const invalidWebhook=():WhatsAppWebhook=>({valid:false,inbound:[],delivery:[]});
const sid=(value:unknown,prefix:string)=>typeof value==='string'&&new RegExp('^'+prefix+'[a-fA-F0-9]{32}$').test(value);
const nonempty=(value:unknown)=>typeof value==='string'&&value.trim().length>0;

export function normalizeWhatsAppNumber(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const number=value.replace(/^whatsapp:/,'').trim();
 const normalized=number.startsWith('+')?number:'+'+number;
 return /^\+[1-9]\d{7,14}$/.test(normalized)?normalized:null;
}
function publicBase(env:WhatsAppEnv):string|null{
 const raw=env.APP_URL?.trim();if(!raw)return null;
 try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')return null;return raw.replace(/\/$/,'');}catch{return null;}
}
function templateFields(env:WhatsAppEnv):TemplateField[]|null{
 if(!env.WHATSAPP_TEMPLATE_FIELDS)return null;
 const selected=env.WHATSAPP_TEMPLATE_FIELDS.split(',').map(x=>x.trim());
 if(!selected.length||selected.length>fields.length||new Set(selected).size!==selected.length||!selected.includes('offerUrl')||selected.some(x=>!fields.includes(x as TemplateField)))return null;
 return selected as TemplateField[];
}
/** ready means local settings exist, not provider credentials verified or a customer opted in. */
export function whatsappConfig(env:WhatsAppEnv){
 const provider:Provider|null=env.WHATSAPP_PROVIDER==='meta'||env.WHATSAPP_PROVIDER==='twilio'?env.WHATSAPP_PROVIDER:null;
 const setup:string[]=[];let sender:string|null=null,webhookReady=false,transportReady=false,templateReady=false;
 const base=publicBase(env);
 if(!provider)setup.push('Select WHATSAPP_PROVIDER=meta or twilio.');
 if(!base)setup.push('Set APP_URL to the exact public HTTPS origin.');
 if(provider==='meta'){
  sender=normalizeWhatsAppNumber(env.WHATSAPP_META_SENDER);
  const phoneId=/^\d{5,30}$/.test(env.WHATSAPP_META_PHONE_NUMBER_ID||'');
  const graphVersion=/^v\d{1,3}\.\d{1,2}$/.test(env.WHATSAPP_META_GRAPH_VERSION||'');
  if(!sender)setup.push('Set WHATSAPP_META_SENDER to the registered E.164 business phone number.');
  if(!phoneId)setup.push('Set WHATSAPP_META_PHONE_NUMBER_ID.');
  if(!graphVersion)setup.push('Set WHATSAPP_META_GRAPH_VERSION to a supported version, such as the version selected in Meta.');
  if(!nonempty(env.WHATSAPP_META_ACCESS_TOKEN))setup.push('Add the Meta access token as a secret.');
  if(!nonempty(env.WHATSAPP_META_APP_SECRET)||!nonempty(env.WHATSAPP_META_VERIFY_TOKEN))setup.push('Add the Meta app secret and webhook verification token as secrets.');
  webhookReady=Boolean(base&&phoneId&&nonempty(env.WHATSAPP_META_APP_SECRET)&&nonempty(env.WHATSAPP_META_VERIFY_TOKEN));
  transportReady=Boolean(sender&&phoneId&&graphVersion&&nonempty(env.WHATSAPP_META_ACCESS_TOKEN));
  templateReady=Boolean(/^[a-z0-9_]{1,512}$/.test(env.WHATSAPP_META_TEMPLATE_NAME||'')&&/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(env.WHATSAPP_META_TEMPLATE_LANGUAGE||'')&&templateFields(env));
 }
 if(provider==='twilio'){
  sender=normalizeWhatsAppNumber(env.WHATSAPP_TWILIO_FROM);
  const account=sid(env.WHATSAPP_TWILIO_ACCOUNT_SID,'AC'),auth=nonempty(env.WHATSAPP_TWILIO_AUTH_TOKEN);
  if(!sender)setup.push('Set WHATSAPP_TWILIO_FROM to the WhatsApp-enabled E.164 sender.');
  if(!account||!auth)setup.push('Configure the Twilio Account SID and store its Auth Token as a secret.');
  webhookReady=Boolean(base&&account&&auth&&sender);transportReady=Boolean(account&&auth&&sender);
  templateReady=Boolean(sid(env.WHATSAPP_TWILIO_CONTENT_SID,'HX')&&templateFields(env));
 }
 const ready=Boolean(provider&&transportReady&&webhookReady);
 if(provider&&!templateReady)setup.push('Outside the 24-hour window, configure an approved template and its ordered WHATSAPP_TEMPLATE_FIELDS including offerUrl.');
 if(provider)setup.push('Configure the signed provider webhook before pairing customers. Template approval is managed in the provider account, not verified by this local settings check.');
 return {ready,provider,sender,templateReady:ready&&templateReady,webhookReady,setup};
}
const safeCode=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?String(value):typeof value==='string'&&/^\d{1,12}$/.test(value)?value:undefined;
const providerId=(value:unknown)=>typeof value==='string'&&value.length>0&&value.length<=512&&/^[A-Za-z0-9._=+/-]+$/.test(value)?value:undefined;
function values(input:WhatsAppSendInput){return {business:input.business,service:input.service,date:input.date,time:input.time,price:typeof input.price==='number'?'S$'+(input.price/100).toFixed(2):input.price,offerUrl:input.offerUrl};}

/** No retries: a timeout/5xx is ambiguous and must not automatically send a duplicate message. */
export async function sendWhatsApp(env:WhatsAppEnv,input:WhatsAppSendInput):Promise<WhatsAppSendResult>{
 const config=whatsappConfig(env);if(!config.ready||!config.provider)return {status:'failed',errorCode:'not_configured'};
 const to=normalizeWhatsAppNumber(input.to),base=publicBase(env)!;
 let urlOk=false;try{const url=new URL(input.offerUrl);urlOk=url.protocol==='https:'&&url.origin===new URL(base).origin&&!url.username&&!url.password;}catch{}
 if(!to||!urlOk||typeof input.body!=='string'||!input.body.trim()||input.body.length>1600||typeof input.withinWindow!=='boolean'||(typeof input.price==='number'&&(!Number.isSafeInteger(input.price)||input.price<0)))return {status:'failed',errorCode:'invalid_message'};
 if(!input.withinWindow&&!config.templateReady)return {status:'failed',errorCode:'template_required'};
 const substitutions=values(input),selected=templateFields(env);
 if(!input.withinWindow&&selected?.some(field=>typeof substitutions[field]!=='string'||!substitutions[field].trim()||substitutions[field].length>1024))return {status:'failed',errorCode:'invalid_template_variables'};
 let endpoint:string,headers:Record<string,string>,body:string;
 if(config.provider==='meta'){
  endpoint=`https://graph.facebook.com/${env.WHATSAPP_META_GRAPH_VERSION}/${env.WHATSAPP_META_PHONE_NUMBER_ID}/messages`;
  headers={Authorization:'Bearer '+env.WHATSAPP_META_ACCESS_TOKEN,'Content-Type':'application/json'};
  body=JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to:to.slice(1),...(input.withinWindow?{type:'text',text:{preview_url:false,body:input.body}}:{type:'template',template:{name:env.WHATSAPP_META_TEMPLATE_NAME,language:{code:env.WHATSAPP_META_TEMPLATE_LANGUAGE},components:[{type:'body',parameters:selected!.map(field=>({type:'text',text:substitutions[field].replace(/\s+/g,' ').trim()}))}]}})});
 }else{
  endpoint=`https://api.twilio.com/2010-04-01/Accounts/${env.WHATSAPP_TWILIO_ACCOUNT_SID}/Messages.json`;
  headers={Authorization:'Basic '+btoa(env.WHATSAPP_TWILIO_ACCOUNT_SID+':'+env.WHATSAPP_TWILIO_AUTH_TOKEN),'Content-Type':'application/x-www-form-urlencoded'};
  const form=new URLSearchParams({From:'whatsapp:'+config.sender,To:'whatsapp:'+to,StatusCallback:base+'/api/whatsapp/twilio'});
  if(input.withinWindow)form.set('Body',input.body);
  else{form.set('ContentSid',env.WHATSAPP_TWILIO_CONTENT_SID!);form.set('ContentVariables',JSON.stringify(Object.fromEntries(selected!.map((field,index)=>[String(index+1),substitutions[field].replace(/\s+/g,' ').trim()]))));}
  body=form.toString();
 }
 const timeout=Math.max(250,Math.min(10000,Number(env.WHATSAPP_TIMEOUT_MS)||8000));
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const response=await fetch(endpoint,{method:'POST',headers,body,signal:controller.signal,redirect:'manual'});
  // Cloudflare Workers reject redirect:'error'. With 'manual', a redirect comes back as a non-2xx response and fails below.
  const raw=await response.text();let payload:any=null;if(raw.length<=65536){try{payload=JSON.parse(raw);}catch{}}
  const code=safeCode(config.provider==='meta'?payload?.error?.code:payload?.code??payload?.error_code);
  if(response.status>=500||response.status===408)return {status:'unknown',errorCode:'provider_unavailable'};
  if(!response.ok)return {status:'failed',errorCode:code?config.provider+'_'+code:'http_'+response.status};
  const id=providerId(config.provider==='meta'?payload?.messages?.[0]?.id:payload?.sid);
  if(!id)return {status:'unknown',errorCode:'unconfirmed_response'};
  if(config.provider==='twilio'&&['failed','undelivered'].includes(payload?.status))return {status:'failed',providerId:id,errorCode:code?'twilio_'+code:'provider_rejected'};
  // Even if the provider synchronously reports sent, accepted is not a delivery receipt.
  return {status:'accepted',providerId:id};
 }catch{return {status:'unknown',errorCode:controller.signal.aborted?'send_timeout':'network_error'};}
 finally{clearTimeout(timer);}
}
function equal(a:string,b:string){const x=encoder.encode(a),y=encoder.encode(b);if(x.length!==y.length)return false;let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;}
export function metaChallenge(env:WhatsAppEnv,url:string|URL):string|null{
 if(env.WHATSAPP_PROVIDER!=='meta'||!nonempty(env.WHATSAPP_META_VERIFY_TOKEN))return null;
 try{const query=(typeof url==='string'?new URL(url):url).searchParams;const challenge=query.get('hub.challenge');return query.get('hub.mode')==='subscribe'&&equal(query.get('hub.verify_token')||'',env.WHATSAPP_META_VERIFY_TOKEN!)&&challenge!==null&&/^\d{1,100}$/.test(challenge)?challenge:null;}catch{return null;}
}
async function verify(secret:string,algorithm:'SHA-256'|'SHA-1',signature:Uint8Array,message:string){
 try{const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:algorithm},false,['verify']);return await crypto.subtle.verify('HMAC',key,new Uint8Array(signature),encoder.encode(message));}catch{return false;}
}
export async function parseMetaWebhook(env:WhatsAppEnv,rawBody:string,signature:string|null):Promise<WhatsAppWebhook>{
 const config=whatsappConfig(env);
 if(config.provider!=='meta'||!config.webhookReady||rawBody.length>262144||!/^sha256=[a-fA-F0-9]{64}$/.test(signature||''))return invalidWebhook();
 const bytes=Uint8Array.from(signature!.slice(7).match(/../g)!.map(x=>parseInt(x,16)));
 if(!await verify(env.WHATSAPP_META_APP_SECRET!,'SHA-256',bytes,rawBody))return invalidWebhook();
 let payload:any;try{payload=JSON.parse(rawBody);}catch{return invalidWebhook();}
 if(payload?.object!=='whatsapp_business_account'||!Array.isArray(payload.entry))return invalidWebhook();
 const result:WhatsAppWebhook={valid:true,inbound:[],delivery:[]};
 for(const entry of payload.entry){if(!Array.isArray(entry?.changes))continue;for(const change of entry.changes){
  const value=change?.value;if(change?.field!=='messages'||value?.metadata?.phone_number_id!==env.WHATSAPP_META_PHONE_NUMBER_ID)continue;
  for(const message of Array.isArray(value.messages)?value.messages:[]){
   const from=normalizeWhatsAppNumber(message?.from),id=providerId(message?.id),timestamp=Number(message?.timestamp)*1000;
   const text=message?.type==='text'?message?.text?.body:message?.type==='button'?message?.button?.payload:message?.type==='interactive'?message?.interactive?.button_reply?.id??message?.interactive?.list_reply?.id:null;
   if(from&&id&&typeof text==='string'&&text.length<=4096&&Number.isFinite(timestamp)&&timestamp>0&&timestamp<=Date.now()+300000)result.inbound.push({from,text,id,timestamp});
  }
  for(const status of Array.isArray(value.statuses)?value.statuses:[]){
   const id=providerId(status?.id);if(!id||!['sent','delivered','read','failed'].includes(status?.status))continue;
   const error=safeCode(status?.errors?.[0]?.code);result.delivery.push({id,status:status.status,...(error?{errorCode:'meta_'+error}:{})});
  }
 }}return result;
}
/** Form-urlencoded/default Auth Token SHA1 only. Preserve raw path/query encoding exactly. */
export async function parseTwilioWebhook(env:WhatsAppEnv,rawBody:string,signature:string|null,pathAndQuery:string):Promise<WhatsAppWebhook>{
 const config=whatsappConfig(env),base=publicBase(env);
 if(config.provider!=='twilio'||!config.webhookReady||!base||rawBody.length>262144||!/^\/(?!\/)[^\s#]*$/.test(pathAndQuery)||!signature||!/^[A-Za-z0-9+/]{27}=$/.test(signature))return invalidWebhook();
 // JSON callbacks and shared-key signing require their own validators; never guess a fallback.
 if(new URL(base+pathAndQuery).searchParams.has('bodySHA256'))return invalidWebhook();
 const form=new URLSearchParams(rawBody);let signed=base+pathAndQuery;
 for(const name of [...new Set(form.keys())].sort())for(const value of [...new Set(form.getAll(name))].sort())signed+=name+value;
 let bytes:Uint8Array;try{bytes=Uint8Array.from(atob(signature),x=>x.charCodeAt(0));}catch{return invalidWebhook();}
 if(!await verify(env.WHATSAPP_TWILIO_AUTH_TOKEN!,'SHA-1',bytes,signed))return invalidWebhook();
 if(form.get('AccountSid')!==env.WHATSAPP_TWILIO_ACCOUNT_SID)return invalidWebhook();
 const result:WhatsAppWebhook={valid:true,inbound:[],delivery:[]};
 const id=form.get('MessageSid')||form.get('SmsSid'),from=normalizeWhatsAppNumber(form.get('From')),to=normalizeWhatsAppNumber(form.get('To'));
 if(!sid(id,'SM')&&!sid(id,'MM'))return result;
 const status=form.get('MessageStatus')||form.get('SmsStatus');
 if(status&&['queued','sent','delivered','read','failed','undelivered'].includes(status)&&from===config.sender){const code=safeCode(form.get('ErrorCode'));result.delivery.push({id:id!,status:status as WhatsAppDelivery['status'],...(code?{errorCode:'twilio_'+code}:{})});}
 // Twilio inbound forms have no reliable original timestamp: use receipt time and dedupe ID upstream.
 const text=form.get('Body');
 if(to===config.sender&&from&&form.get('From')?.startsWith('whatsapp:')&&text!==null&&text.length<=4096&&(!status||status==='received'))result.inbound.push({from,text,id:id!,timestamp:Date.now()});
 return result;
}
