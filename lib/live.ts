// Public, read-only Bookwhen adapters. No login, booking mutation or API keys.
export const liveSources = [
 {id:'happycycle',name:'Happy Cycle',category:'Cycling & skating',url:'https://bookwhen.com/happycycle',website:'https://www.happycyclesg.com/class'},
 {id:'muckypups-kids',name:'Muckypups',category:'Kids activities',url:'https://bookwhen.com/muckypups-kids',website:'https://bookwhen.com/muckypups-kids'},
] as const;
export type LiveOpening={id:string;sourceId:string;business:string;category:string;title:string;description:string;date:string;time:string;endTime:string;start:string;end:string;location:string;address:string;area:string;prices:number[];available:boolean;remaining:number|null;checkedAt:number;url:string;conditions:string};
export type LiveResult={openings:LiveOpening[];sources:{id:string;name:string;url:string;status:'ok'|'error';checked:number;listed:number;error?:string}[];checkedAt:number;cached:boolean;stale:boolean;date:string;maxPerSource:number};
const decode=(text:string)=>text.replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)));
const clean=(value:unknown,max=300)=>typeof value==='string'?decode(value).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,max):'';
export const validEventId=(id:string)=>/^ev-[a-z0-9]+-\d{14}$/.test(id);
export function eventIds(html:string){return [...new Set([...html.matchAll(/data-event="(ev-[a-z0-9]+-\d{14})"/g)].map(m=>m[1]))];}
const eventDay=(id:string)=>{const s=id.slice(-14);return `${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}`;};
export function parseOpening(html:string,sourceId:string,eventId:string,now=Date.now()):LiveOpening{
 const source=liveSources.find(s=>s.id===sourceId);if(!source||!validEventId(eventId))throw new Error('Unsupported source');
 if(/password-protected|password protected/i.test(html))throw new Error('This event requires provider access');
 const blocks=[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
 let event:any;for(const block of blocks){try{const value=JSON.parse(block[1]);const nodes=Array.isArray(value)?value:value['@graph']||[value];event=nodes.find((x:any)=>x['@type']==='Event');if(event)break;}catch{}}
 if(!event||event.location?.address?.addressCountry!=='SG'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/.test(event.startDate||'')||!Number.isFinite(Date.parse(event.endDate)))throw new Error('Source did not publish a supported Singapore event');
 const offers=Array.isArray(event.offers)?event.offers:[event.offers].filter(Boolean);
 const attrs=[...html.matchAll(/data-attrs="([^"]+)"/g)].flatMap(m=>{try{const a=JSON.parse(decode(m[1]));return a.button_type==='ticket'?[a]:[];}catch{return [];}});
 const eligible=attrs.filter(a=>a.sold_out===false&&a.unavailable===false&&a.cancelled===false&&!a.reserved&&!a.member_exclusive&&!a.class_pass_only&&typeof a.available_spaces==='number'&&a.available_spaces>0&&typeof a.available_tickets==='number'&&a.available_tickets>0);
 const active=event.eventStatus==='https://schema.org/EventScheduled'&&Date.parse(event.startDate)>now;
 const available=active&&offers.some((o:any)=>o.availability==='https://schema.org/InStock')&&eligible.length>0;
 // All tickets can refer to the same capacity: do not sum them.
 const counts=eligible.map(a=>a.available_spaces).filter(Number.isInteger);
 const remaining=available&&counts.length?Math.min(...counts):available?null:0;
 const prices=[...new Set<number>(offers.filter((o:any)=>o.priceCurrency==='SGD'&&o.price!==undefined&&Number.isFinite(Number(o.price))&&Number(o.price)>=0&&(!available||o.availability==='https://schema.org/InStock')).map((o:any)=>Math.round(Number(o.price)*100)))].sort((a,b)=>a-b);
 const address=clean(event.location.address.streetAddress),location=clean(event.location.name),combined=address+' '+location;
 const area=/orchard/i.test(combined)?'Orchard':/katong|east coast/i.test(combined)?'Katong':/tanj[ou]ng rhu|bay east/i.test(combined)?'Tanjong Rhu':/kallang|sports hub/i.test(combined)?'Kallang':'Singapore';
 return {id:eventId,sourceId,business:source.name,category:source.category,title:clean(event.name,200),description:clean(event.description,600),date:event.startDate.slice(0,10),time:event.startDate.slice(11,16),endTime:event.endDate.slice(11,16),start:event.startDate,end:event.endDate,location,address,area,prices,available,remaining,checkedAt:now,url:`${source.url}/e/${eventId}`,conditions:prices.length>1?'Ticket prices vary. Trial, age and package conditions may apply.':'Confirm eligibility, final price and booking conditions with the provider.'};
}
async function readPublic(url:string){
 const parsed=new URL(url);if(parsed.origin!=='https://bookwhen.com')throw new Error('Unsupported source');
 const res=await fetch(url,{redirect:'manual',headers:{'Accept':'text/html','User-Agent':'GhostSlot/1.0 (public availability demo)'},signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw new Error(`Booking source returned ${res.status}`);
 if(!(res.headers.get('content-type')||'').includes('text/html'))throw new Error('Unexpected source format');
 const reader=res.body?.getReader();if(!reader)throw new Error('Source returned no content');let size=0;const parts:Uint8Array[]=[];
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>750000){await reader.cancel();throw new Error('Source response too large');}parts.push(value);}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return new TextDecoder().decode(bytes);
}
async function pooled<T,R>(items:T[],fn:(item:T)=>Promise<R>,n=3){let cursor=0;const results:PromiseSettledResult<R>[]=new Array(items.length);await Promise.all(Array.from({length:Math.min(n,items.length)},async()=>{for(;;){const index=cursor++;if(index>=items.length)return;try{results[index]={status:'fulfilled',value:await fn(items[index])};}catch(reason){results[index]={status:'rejected',reason};}}}));return results;}
async function cacheRead(DB:D1Database,key:string){return DB.prepare('SELECT payload,expires FROM public_cache WHERE key=?').bind(key).first<{payload:string;expires:number}>();}
async function cacheWrite(DB:D1Database,key:string,payload:unknown,ttl:number){await DB.prepare('INSERT INTO public_cache (key,payload,expires) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires').bind(key,JSON.stringify(payload),Date.now()+ttl).run();}
export async function liveSearch(DB:D1Database,date='any'):Promise<LiveResult>{
 const now=Date.now();if(date!=='any'&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00+08:00'))||Date.parse(date+'T23:59:59+08:00')<now||Date.parse(date+'T00:00:00+08:00')>now+31*86400000))throw new Error('Choose a date within the next 31 days');
 const key='search:'+date,previous=await cacheRead(DB,key);if(previous&&previous.expires>now)return {...JSON.parse(previous.payload),cached:true};
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 const sources:LiveResult['sources']=[],openings:LiveOpening[]=[];
 for(const source of liveSources){try{
 const html=await readPublic(source.url);const ids=eventIds(html).filter(id=>date==='any'?eventDay(id)>=today&&Date.parse(eventDay(id)+'T00:00:00+08:00')<now+31*86400000:eventDay(id)===date);
 if(!/agenda_list/.test(html))throw new Error('The schedule format changed');
 const selected=ids.slice(0,8),fetched=await pooled(selected,async id=>parseOpening(await readPublic(`${source.url}/e/${id}`),source.id,id));
 const successful=fetched.filter((x):x is PromiseFulfilledResult<LiveOpening>=>x.status==='fulfilled');
 openings.push(...successful.map(x=>x.value));
 sources.push({id:source.id,name:source.name,url:source.url,status:successful.length===selected.length?'ok':'error',checked:successful.length,listed:ids.length,...(successful.length<selected.length?{error:'Some event pages could not be verified.'}:{})});
 }catch(error){console.warn('Public availability source failed',source.id,error instanceof Error?error.message:'Unknown error');sources.push({id:source.id,name:source.name,url:source.url,status:'error',checked:0,listed:0,error:'This booking source is temporarily unavailable. Open its schedule directly.'});}}
 if(sources.every(s=>s.status==='error')&&previous)return {...JSON.parse(previous.payload),cached:true,stale:true,sources};
 const result:LiveResult={openings:openings.sort((a,b)=>a.start.localeCompare(b.start)),sources,checkedAt:now,cached:false,stale:false,date,maxPerSource:8};
 await cacheWrite(DB,key,result,sources.some(s=>s.status==='error')?30000:120000);return result;
}
export async function recheckOpening(DB:D1Database,sourceId:string,id:string){
 const source=liveSources.find(s=>s.id===sourceId);if(!source||!validEventId(id))throw new Error('Unsupported opening');
 // An ID must have been discovered on a public schedule, not supplied as a URL.
 const known=await DB.prepare("SELECT payload FROM public_cache WHERE key LIKE 'search:%' AND expires>? LIMIT 40").bind(Date.now()-86400000).all<{payload:string}>();
 if(!known.results.some(row=>{try{return (JSON.parse(row.payload) as LiveResult).openings.some(x=>x.sourceId===sourceId&&x.id===id);}catch{return false;}}))throw new Error('Search for this opening again before checking it.');
 const key=`check:${sourceId}:${id}`,cached=await cacheRead(DB,key);
 if(cached&&cached.expires>Date.now())return {opening:JSON.parse(cached.payload) as LiveOpening,cached:true};
 const opening=parseOpening(await readPublic(`${source.url}/e/${id}`),sourceId,id);await cacheWrite(DB,key,opening,15000);return {opening,cached:false};
}
