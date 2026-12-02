'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {CalendarDays,Clock,Ghost,Mail,MapPin,MessageCircle,ShieldCheck} from 'lucide-react';
import {amount} from '../../lib/model';
import './waitlist.css';

type Service={id:string;name:string;category:string;duration:number;price:number};
type WaitlistData={business:{name:string;area:string};services:Service[];whatsapp?:{ready:boolean;sender:string|null;provider:string|null};email?:{available:boolean}};

function singaporeToday(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value).join('-');
}

export default function WaitlistPage(){
 const [token,setToken]=useState(''),[data,setData]=useState<WaitlistData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [serviceId,setServiceId]=useState(''),[name,setName]=useState(''),[date,setDate]=useState(''),[flexible,setFlexible]=useState(false),[dateTo,setDateTo]=useState(''),[start,setStart]=useState('09:00'),[end,setEnd]=useState('18:00'),[budget,setBudget]=useState(''),[consent,setConsent]=useState(false),[whatsappConsent,setWhatsappConsent]=useState(false),[emailConsent,setEmailConsent]=useState(false),[email,setEmail]=useState(''),[today,setToday]=useState(''),[website,setWebsite]=useState(''),[lostOpen,setLostOpen]=useState(false),[lostEmail,setLostEmail]=useState(''),[lostNote,setLostNote]=useState('');
 const service=data?.services.find(s=>s.id===serviceId);
 const [siteKey,setSiteKey]=useState<string|null>(null);
 // Optional bot check: shown only when the deployment has Cloudflare Turnstile keys.
 useEffect(()=>{fetch('/api/config').then(r=>r.json() as Promise<{turnstileSiteKey?:string|null}>).then(c=>{if(!c.turnstileSiteKey)return;setSiteKey(c.turnstileSiteKey);if(!document.querySelector('script[data-turnstile]')){const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js';s.async=true;s.defer=true;s.dataset.turnstile='1';document.head.appendChild(s);}}).catch(()=>{});},[]);

 useEffect(()=>{
  const controller=new AbortController();let alive=true;
  const t=new URLSearchParams(location.search).get('token')||'';setToken(t);setToday(singaporeToday());
  if(!t){setError('This waitlist link is incomplete. Ask the business for its full sign-up link.');setLoading(false);return()=>controller.abort();}
  (async()=>{try{
   const response=await fetch('/api/waitlist?token='+encodeURIComponent(t),{signal:controller.signal,cache:'no-store'});
   const result=await response.json() as WaitlistData&{error?:string};
   if(!response.ok)throw new Error(result.error||'This waitlist is not available right now.');
   if(!result.business||!Array.isArray(result.services))throw new Error('The waitlist could not be loaded. Please try again.');
   if(alive)setData(result);
  }catch(e){if(alive&&!controller.signal.aborted)setError(e instanceof Error?e.message:'Unable to load this waitlist.');}finally{if(alive)setLoading(false);}})();
  return()=>{alive=false;controller.abort();};
 },[]);

 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setError('');
  const turnstileToken=String(new FormData(event.currentTarget).get('cf-turnstile-response')||'');
  const cents=Math.round(Number(budget)*100);
  if(!service){setError('Choose the service you want to join the waitlist for.');return;}
  if(!name.trim()){setError('Enter a name or alias so the business can recognize your request.');return;}
  if(!date||date<singaporeToday()){setError('Choose today or a future date.');return;}
  if(flexible&&(!dateTo||dateTo<date)){setError('Choose a last day on or after your first day.');return;}
  if(!start||!end||start>=end){setError('Your available-until time must be later than your available-from time.');return;}
  const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
  if(minutes(end)-minutes(start)<service.duration){setError(`Allow at least ${service.duration} minutes for this service.`);return;}
  if(!budget.trim()||!Number.isFinite(cents)||cents<1000||cents>50000){setError('Enter a maximum budget from S$10.00 to S$500.00.');return;}
  if(!consent){setError('Please agree to save these preferences and show matching offers on your private page.');return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())){setError('Enter a valid email address so you can get your private link back if you lose it.');return;}
  const wantsEmail=Boolean(data?.email?.available&&emailConsent);
  setBusy(true);
  try{
   const response=await fetch('/api/waitlist?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({serviceId,name:name.trim(),date,...(flexible&&dateTo&&dateTo!==date?{dateTo}:{}),start,end,budget:cents,consent:true,email:email.trim(),website,...(turnstileToken?{turnstileToken}:{}),...(data?.whatsapp?.ready&&whatsappConsent?{whatsappConsent:true}:{}),...(wantsEmail?{emailConsent:true}:{})})});
   const result=await response.json() as {customerToken?:string;error?:string;warning?:string;updated?:boolean};
   if(!response.ok)throw new Error(result.error||'Your request could not be saved. Please try again.');
   if(typeof result.customerToken!=='string'||!result.customerToken)throw new Error('Your private page could not be opened. Please contact the business before submitting again.');
   location.assign('/waitlist/status?token='+encodeURIComponent(result.customerToken)+(result.updated?'&notice=updated':''));
  }catch(e){setError(e instanceof Error?e.message:'Your request could not be saved. Please try again.');setBusy(false);}
 }

 return <div className="wl-shell">
  <header className="wl-header"><span className="wl-brand"><Ghost size={27} aria-hidden="true"/>ghostslot.</span><span>Customer waitlist</span></header>
  <main className="wl-main">
   <div className="wl-test"><ShieldCheck size={19} aria-hidden="true"/><p>Test payments only. Joining is free and does not book or charge you.</p></div>
   {loading?<section className="wl-card wl-loading" aria-live="polite"><Clock size={28} aria-hidden="true"/><h1>Finding your waitlist…</h1><p>Checking the business and its services.</p></section>:!data?<section className="wl-card wl-loading"><h1>This link cannot be opened.</h1><p role="alert">{error}</p><button className="wl-secondary" onClick={()=>location.reload()}>Try again</button></section>:<section className="wl-card">
    <div className="wl-heading"><p className="wl-eyebrow">{data.business.name}</p><h1>Be next when<br/>a slot opens.</h1><p className="wl-lead">Choose your service and when you’re free. Matching openings will appear on your private waitlist page.</p><p className="wl-location"><MapPin size={17} aria-hidden="true"/>{data.business.area}</p></div>
    {!data.services.length?<div className="wl-empty"><CalendarDays size={27} aria-hidden="true"/><h2>No services are open for waitlisting yet.</h2><p>Ask {data.business.name} to add an active service, then check this link again.</p><button className="wl-secondary" onClick={()=>location.reload()}>Check again</button></div>:<form className="wl-form" onSubmit={submit} aria-busy={busy}>
     <label htmlFor="wl-service">Which service?<select aria-label="Which service?" id="wl-service" value={serviceId} required disabled={busy} onChange={e=>{const next=data.services.find(s=>s.id===e.target.value);setServiceId(e.target.value);setBudget(next?(next.price/100).toFixed(2):'');}}><option value="">Choose a service</option>{data.services.map(s=><option key={s.id} value={s.id}>{s.name} · {s.duration} min · {amount(s.price)}</option>)}</select></label>
     {service&&<div className="wl-service-note"><Clock size={17} aria-hidden="true"/><p>{service.duration} minutes · listed price {amount(service.price)}. You’ll review the exact offer before paying.</p></div>}
     <label htmlFor="wl-name">Your name or alias<input id="wl-name" value={name} onChange={e=>setName(e.target.value)} maxLength={40} required disabled={busy} autoComplete="off" placeholder="e.g. Jamie"/></label>
     <label htmlFor="wl-email">Email<input id="wl-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required disabled={busy} autoComplete="email" placeholder="you@example.com" aria-describedby="wl-email-help"/></label>
     <p id="wl-email-help" className="wl-help">Used only to send you your private link if you lose it{data.email?.available?' and, if you tick it below, offer alerts':''}. {data.business.name} does not see it.</p>
     {siteKey&&<div className="cf-turnstile wl-turnstile" data-sitekey={siteKey} data-size="flexible"/>}
     <input className="wl-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={website} onChange={e=>setWebsite(e.target.value)}/>
     <div className="wl-days" role="radiogroup" aria-label="Which days work"><button type="button" role="radio" aria-checked={!flexible} className={!flexible?'on':''} onClick={()=>setFlexible(false)} disabled={busy}>One day</button><button type="button" role="radio" aria-checked={flexible} className={flexible?'on':''} onClick={()=>{setFlexible(true);if(date&&!dateTo){const d=new Date(date+'T12:00:00+08:00');d.setDate(d.getDate()+6);setDateTo(d.toISOString().slice(0,10));}}} disabled={busy}>Any day in a range</button></div>
     <div className={flexible?'wl-time-grid':undefined}><label htmlFor="wl-date">{flexible?'First day':'Preferred date'}<input id="wl-date" type="date" min={today||undefined} value={date} onChange={e=>setDate(e.target.value)} required disabled={busy}/></label>{flexible&&<label htmlFor="wl-date-to">Last day<input id="wl-date-to" type="date" min={date||today||undefined} max={date?new Date(new Date(date+'T12:00:00+08:00').getTime()+13*86400000).toISOString().slice(0,10):undefined} value={dateTo} onChange={e=>setDateTo(e.target.value)} required disabled={busy}/></label>}</div>
     {flexible&&<p className="wl-help">Up to 14 days. More days means more chances of an opening.</p>}
     <div className="wl-time-grid"><label htmlFor="wl-start">Available from<input id="wl-start" type="time" value={start} onChange={e=>setStart(e.target.value)} required disabled={busy}/></label><label htmlFor="wl-end">Available until<input id="wl-end" type="time" value={end} onChange={e=>setEnd(e.target.value)} required disabled={busy}/></label></div>
     <p className="wl-help">All times are Singapore time (SGT). The full service must fit within your window.</p>
     <label htmlFor="wl-budget">Maximum budget (SGD)<div className="wl-money"><span aria-hidden="true">S$</span><input id="wl-budget" type="number" inputMode="decimal" min="10" step="0.01" max="500" value={budget} onChange={e=>setBudget(e.target.value)} required disabled={busy} placeholder="80.00" aria-describedby="wl-budget-help"/></div></label>
     <p id="wl-budget-help" className="wl-help">Choose S$10–S$500. We only match offers within this amount. The business never sees your budget, only whether it fits. Joining does not guarantee an opening.</p>
     <label className="wl-consent" htmlFor="wl-consent"><input id="wl-consent" type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required disabled={busy}/><span>I agree to save these preferences with {data.business.name} and show matching offers on my private waitlist page. I can leave the waitlist at any time.</span></label>
     {data.email?.available&&<fieldset className="wl-whatsapp"><legend><Mail size={17} aria-hidden="true"/>Email me when an opening fits</legend><label className="wl-consent" htmlFor="wl-email-consent"><input id="wl-email-consent" type="checkbox" checked={emailConsent} onChange={e=>setEmailConsent(e.target.checked)} disabled={busy}/><span>Send me an email when {data.business.name} offers me an opening for this request. Every email has a link to stop alerts.</span></label><p>Offers are first come, first served in waitlist order, and each one has a time limit, so an alert helps you not miss yours.</p></fieldset>}
     {data.whatsapp?.ready?<fieldset className="wl-whatsapp"><legend><MessageCircle size={17} aria-hidden="true"/>Optional WhatsApp alerts</legend><label className="wl-consent" htmlFor="wl-whatsapp-consent"><input id="wl-whatsapp-consent" type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsappConsent(e.target.checked)} disabled={busy}/><span>I agree to receive WhatsApp alerts for this waitlist request. After joining, I’ll send a pairing message to connect my number. I can turn alerts off later.</span></label><p>Connecting shares your WhatsApp number with GhostSlot and its messaging provider. You can join without enabling alerts.</p></fieldset>:<p className="wl-channel-note"><MessageCircle size={17} aria-hidden="true"/><span>WhatsApp alerts aren’t available for this waitlist yet. Your private inbox still works.</span></p>}
     {error&&<div className="wl-error" role="alert">{error}</div>}
     <button className="wl-primary" disabled={busy} type="submit">{busy?'Saving your request…':'Join the waitlist'}</button>
     <p className="wl-delivery-note">{data.whatsapp?.ready||data.email?.available?'Turn on WhatsApp or email alerts so you don’t miss an offer. Each offer is held for you for a few minutes only.':'Alerts are not switched on for this waitlist yet, so check your private page for offers.'} Joining again with the same email updates your request instead of adding a second one.</p>
    </form>}
   </section>}
   {data&&<section className="wl-lost">{!lostOpen?<button type="button" className="wl-link" onClick={()=>setLostOpen(true)}>Already joined and lost your private link?</button>:<form onSubmit={async e=>{e.preventDefault();setLostNote('');try{const r=await fetch('/api/waitlist-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,email:lostEmail.trim()})});const d=await r.json() as {notice?:string;error?:string};setLostNote(d.notice||d.error||'Please try again.');}catch{setLostNote('Please try again.');}}}><label htmlFor="wl-lost-email">Email you joined with<input id="wl-lost-email" type="email" required value={lostEmail} onChange={e=>setLostEmail(e.target.value)} autoComplete="email"/></label><button className="wl-secondary" type="submit">Email me my link</button>{lostNote&&<p role="status">{lostNote}</p>}</form>}</section>}
   <footer className="wl-footer">Your preferences. Your choice. Review every offer before claiming. <a href="/privacy">Privacy</a></footer>
  </main>
 </div>;
}
