'use client';

import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,Clock,Copy,Ghost,LockKeyhole,Mail,MapPin,MessageCircle,RefreshCw,ShieldCheck} from 'lucide-react';
import {amount,countdown,dateLabel,daysLabel} from '../../../lib/model';
import '../waitlist.css';
import './status.css';

type Notification={status:'pending'|'sending'|'accepted'|'sent'|'delivered'|'read'|'failed'|'unknown'|'cancelled';errorCode?:string};
type Offer={token:string;status:string;expiresAt:number|null;service:string;date:string;time:string;price:number;bookingStatus?:string;campaignStatus?:string;notification?:Notification;email?:EmailAlert|null};
type EmailAlert={status:'pending'|'sending'|'sent'|'failed'|'cancelled'|'unknown';errorCode?:string};
type StatusData={business:{name:string;area:string;address?:string|null;phone?:string|null};request:{name:string;date:string;dateTo?:string|null;start:string;end:string;budget:number;active:boolean;fulfilled?:boolean;cancelRequested?:boolean;service:{name:string;category:string;duration:number;price:number}};offers:Offer[];email?:{available:boolean;enabled:boolean;emailMasked:string|null};whatsapp?:{available:boolean;consented:boolean;connected:boolean;phoneMasked:string|null;connectUrl:string|null;sandboxJoinUrl?:string|null;status:string}};

function deliveryLabel(notification:Notification){return ({pending:'WhatsApp alert queued',sending:'Sending WhatsApp alert to provider',accepted:'Accepted by WhatsApp provider · delivery unconfirmed',sent:'WhatsApp alert sent · delivery unconfirmed',delivered:'WhatsApp alert delivered',read:'WhatsApp alert read',failed:'WhatsApp alert failed · check offer status here',unknown:'WhatsApp delivery status unknown',cancelled:'WhatsApp alert cancelled'})[notification.status]||'WhatsApp delivery status unknown';}
function emailLabel(alert:EmailAlert){return ({pending:'Email alert queued',sending:'Sending email alert',sent:'Email alert sent · delivery unconfirmed',failed:'Email alert failed · check offers here',cancelled:'Email alert not sent (offer closed or alerts off)',unknown:'Email alert status unknown'})[alert.status]||'Email alert status unknown';}
function whatsappLink(value:string|null|undefined){try{const url=new URL(value||'');return url.protocol==='https:'&&['wa.me','api.whatsapp.com','web.whatsapp.com'].includes(url.hostname)?url.href:null;}catch{return null;}}

function offerLabel(offer:Offer,now:number){
 if(offer.bookingStatus==='completed')return 'Service completed';
 if(offer.bookingStatus==='paid')return 'Payment confirmed';
 if(offer.bookingStatus==='holding')return 'Checkout in progress';
 if(offer.bookingStatus==='refunded')return 'Booking refunded';
 if(offer.bookingStatus==='refund_pending')return 'Refund pending';
 if(offer.status==='offered'&&offer.campaignStatus==='paused')return 'Offer paused';
 if(offer.status==='offered')return offer.expiresAt!==null&&offer.expiresAt<=now?'Offer window ended':'Your turn to claim';
 return ({queued:'Waiting for your turn',expired:'Offer expired',declined:'You passed on this offer',claimed:'Offer claimed',closed:'Offer closed'} as Record<string,string>)[offer.status]||'Offer updated';
}

export default function WaitlistStatusPage(){
 const [token,setToken]=useState(''),[data,setData]=useState<StatusData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirmLeave,setConfirmLeave]=useState(false),[notice,setNotice]=useState(''),[privateUrl,setPrivateUrl]=useState(''),[copyFallback,setCopyFallback]=useState(false),[now,setNow]=useState(Date.now()),[whatsappConsent,setWhatsappConsent]=useState(false),[whatsappBusy,setWhatsappBusy]=useState(false),[emailInput,setEmailInput]=useState(''),[emailConsent,setEmailConsent]=useState(false),[emailBusy,setEmailBusy]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null),mutating=useRef(false);

 useEffect(()=>{
  const query=new URLSearchParams(location.search),t=query.get('token')||'';setToken(t);if(query.get('notice')==='updated')setNotice('You were already on this waitlist, so we updated your existing request instead of adding a second one.');
  if(!t){setError('This private link is incomplete. Use the full link saved when you joined the waitlist.');setLoading(false);return;}
  setPrivateUrl(location.origin+'/waitlist/status?token='+encodeURIComponent(t));
  let alive=true,inFlight=false;const controller=new AbortController();
  const load=async()=>{
   if(inFlight||mutating.current||document.visibilityState==='hidden')return;inFlight=true;
   try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(t),{signal:controller.signal,cache:'no-store'});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not refresh your waitlist.');if(!result.request||!Array.isArray(result.offers))throw new Error('Your waitlist could not be loaded.');if(alive&&!mutating.current){setData(result);setError('');}}
   catch(e){if(alive&&!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not refresh your waitlist.');}
   finally{inFlight=false;if(alive)setLoading(false);}
  };
  void load();const timer=setInterval(load,3000),clock=setInterval(()=>setNow(Date.now()),1000);
  window.addEventListener('focus',load);document.addEventListener('visibilitychange',load);
  return()=>{alive=false;controller.abort();clearInterval(timer);clearInterval(clock);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load);};
 },[]);

 async function copyLink(){
  try{await navigator.clipboard.writeText(privateUrl);setNotice('Private link copied. Save it somewhere only you can access.');setCopyFallback(false);}
  catch{setCopyFallback(true);setNotice('Select and copy your private link below.');setTimeout(()=>{inputRef.current?.focus();inputRef.current?.select();},0);}
 }

 async function askCancel(){
  mutating.current=true;setBusy(true);setError('');
  try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'cancel-request'})});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not send your request. Please try again.');setData(result);setNotice(`Request sent. ${result.business.name} will refund you through Stripe and offer the time to someone else.`);}
  catch(e){setError(e instanceof Error?e.message:'Could not send your request. Please try again.');}
  finally{mutating.current=false;setBusy(false);}
 }

 async function leave(){
  mutating.current=true;setBusy(true);setError('');
  try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave'})});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not leave the waitlist. Please try again.');if(!result.request||!Array.isArray(result.offers))throw new Error('Your updated status could not be loaded. Refresh before trying again.');setData(result);setConfirmLeave(false);setNotice('You have left the waitlist. Existing bookings have not been cancelled.');}
  catch(e){setError(e instanceof Error?e.message:'Could not leave the waitlist. Please try again.');}
  finally{mutating.current=false;setBusy(false);}
 }

 async function setEmail(enabled:boolean){
  if(enabled&&(!emailConsent||!emailInput.trim()))return;
  mutating.current=true;setEmailBusy(true);setError('');
  try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(enabled?{action:'email-enable',consent:true,email:emailInput.trim()}:{action:'email-disable'})});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not update email alerts. Please try again.');if(!result.request||!Array.isArray(result.offers))throw new Error('Your updated status could not be loaded. Refresh before trying again.');setData(result);setEmailConsent(false);setEmailInput('');setNotice(enabled?'Email alerts are on. Matching offers will be emailed to you.':'Email alerts turned off. Your waitlist request is unchanged.');}
  catch(e){setError(e instanceof Error?e.message:'Could not update email alerts. Please try again.');}
  finally{mutating.current=false;setEmailBusy(false);}
 }
 async function setWhatsApp(enabled:boolean){
  if(enabled&&!whatsappConsent)return;
  mutating.current=true;setWhatsappBusy(true);setError('');
  try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(enabled?{action:'whatsapp-enable',consent:true}:{action:'whatsapp-disable'})});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not update WhatsApp alerts. Please try again.');if(!result.request||!Array.isArray(result.offers))throw new Error('Your updated status could not be loaded. Refresh before trying again.');setData(result);setWhatsappConsent(false);setNotice(enabled?(result.whatsapp?.connected?'WhatsApp connection confirmed. Alerts are enabled.':'Consent saved. Send the pairing message in WhatsApp to finish connecting.'):'WhatsApp alerts turned off. Your waitlist request and existing bookings are unchanged.');}
  catch(e){setError(e instanceof Error?e.message:'Could not update WhatsApp alerts. Please try again.');}
  finally{mutating.current=false;setWhatsappBusy(false);}
 }

 const request=data?.request,offers=data?.offers||[],visibleOffers=offers.filter(o=>o.status!=='queued'),whatsapp=data?.whatsapp,connectUrl=whatsappLink(whatsapp?.connectUrl),sandboxJoinUrl=whatsappLink(whatsapp?.sandboxJoinUrl);
 const activeOffer=visibleOffers.some(o=>o.status==='offered'&&o.campaignStatus!=='paused'&&o.campaignStatus!=='stopped'&&o.bookingStatus!=='holding'&&(o.expiresAt===null||o.expiresAt>now));
 return <div className="wl-shell wls-shell">
  <header className="wl-header"><span className="wl-brand"><Ghost size={27} aria-hidden="true"/>ghostslot.</span><span>Your private waitlist</span></header>
  <main className="wl-main wls-main">
   <div className="wl-test"><ShieldCheck size={19} aria-hidden="true"/><p>Stripe test payments only. An offer is not a confirmed appointment.</p></div>
   {error&&data&&<div className="wl-error" role="alert">{error} Your last loaded status remains below.</div>}
   {notice&&<div className="wls-notice" role="status">{notice}</div>}
   {loading&&!data?<section className="wl-card wl-loading" aria-live="polite"><Clock size={28} aria-hidden="true"/><h1>Checking your waitlist…</h1><p>Looking for your latest offers.</p></section>:!data||!request?<section className="wl-card wl-loading"><h1>This private page cannot be opened.</h1><p role="alert">{error||'Use the link you received after joining the waitlist.'}</p><button className="wl-secondary" onClick={()=>location.reload()}>Try again</button></section>:<>
    <section className="wl-card wls-summary"><div className="wl-heading"><p className="wl-eyebrow">{data.business.name}</p><h1>{request.fulfilled?(offers.some(o=>o.bookingStatus==='completed')?'Your appointment is complete.':'Your appointment is confirmed.'):request.active?(activeOffer?'An opening is here.':'You’re on the list.'):'This waitlist request is closed.'}</h1><p className="wl-lead">{request.fulfilled?'Your test booking is recorded. New offers for this request have stopped. Keep this page for your booking status.':request.active?`${request.name}, this private page is where your matching offers will appear. Keep it open or return using your saved link.`:'This request is inactive. Existing booking and refund details remain available below.'}</p><p className="wl-location"><MapPin size={17} aria-hidden="true"/>{data.business.area}</p></div><div className="wls-preferences"><h2>Your preferences</h2><dl><div><dt>Service</dt><dd>{request.service.name}<span>{request.service.duration} minutes</span></dd></div><div><dt>{request.dateTo?'Days':'Date'}</dt><dd>{daysLabel({date:request.date,date_to:request.dateTo})}</dd></div><div><dt>Time window</dt><dd>{request.start}–{request.end} SGT</dd></div><div><dt>Maximum budget</dt><dd>{amount(request.budget)}</dd></div></dl></div></section>
    <section className="wls-private"><LockKeyhole size={22} aria-hidden="true"/><div><h2>Keep this page private.</h2><p>Anyone with this link can see your preferences and offers, and leave this waitlist. Save it for yourself; it is not the business’s public sign-up link.</p><button className="wl-secondary" onClick={copyLink}><Copy size={17} aria-hidden="true"/>Copy my private link</button>{copyFallback&&<label className="wls-copy-label" htmlFor="wls-private-link">Your private link<input id="wls-private-link" ref={inputRef} value={privateUrl} readOnly onFocus={e=>e.target.select()}/></label>}</div></section>
    {(data.email?.available||data.email?.enabled)&&<section className="wls-whatsapp" aria-labelledby="wls-email-title"><div className="wls-channel-heading"><Mail size={23} aria-hidden="true"/><div><h2 id="wls-email-title">Email alerts</h2><span>{data.email.enabled?'On'+(data.email.emailMasked?' · '+data.email.emailMasked:''):'Optional · currently off'}</span></div></div>
     {data.email.enabled?<p role="status">When the business offers you an opening, we email you a link to review it. Offers have a time limit; this page always shows the latest status.</p>:request.active&&data.email.available?<><label className="wl-consent" htmlFor="wls-email-consent"><input id="wls-email-consent" type="checkbox" checked={emailConsent} onChange={e=>setEmailConsent(e.target.checked)} disabled={busy||emailBusy}/><span>Email me when {data.business.name} offers me an opening for this request. Every email has a link to stop alerts.</span></label>{emailConsent&&<label className="wls-email-field" htmlFor="wls-email">Email address<input id="wls-email" type="email" value={emailInput} onChange={e=>setEmailInput(e.target.value)} maxLength={254} autoComplete="email" disabled={busy||emailBusy} placeholder="you@example.com"/></label>}<button className="wl-primary" disabled={!emailConsent||!emailInput.trim()||busy||emailBusy} onClick={()=>setEmail(true)}>{emailBusy?'Saving…':'Turn on email alerts'}</button></>:<p>Email alerts are not available for this request.</p>}
     {data.email.enabled&&<button className="wls-channel-stop" disabled={busy||emailBusy} onClick={()=>setEmail(false)}>{emailBusy?'Updating alerts…':'Turn off email alerts'}</button>}
    </section>}
    <section className="wls-whatsapp" aria-labelledby="wls-whatsapp-title"><div className="wls-channel-heading"><MessageCircle size={23} aria-hidden="true"/><div><h2 id="wls-whatsapp-title">WhatsApp alerts</h2><span>{!whatsapp?.available?'Sender unavailable':whatsapp.consented&&whatsapp.connected?'Connected':whatsapp.consented?'Waiting for your pairing message':'Optional · currently off'}</span></div></div>
     {!whatsapp?.available?<p>WhatsApp alerts are unavailable while the sender is not configured. Your private inbox still receives offers; check this page for updates.</p>:whatsapp.consented&&whatsapp.connected?<p role="status">Connection confirmed{whatsapp.phoneMasked?` for ${whatsapp.phoneMasked}`:''}. Matching offers can send WhatsApp alerts. Each offer shows its delivery status; an alert is not a confirmed booking.</p>:whatsapp.consented?<>{sandboxJoinUrl&&<div className="wls-sandbox"><strong>Join the test sandbox first</strong><p>Send Twilio’s prefilled join message and wait for its confirmation. Then send your GhostSlot pairing message below. Sandbox membership expires after three days.</p><a className="wl-secondary" href={sandboxJoinUrl} target="_blank" rel="noreferrer">Join WhatsApp test sandbox</a></div>}<p>Open WhatsApp, then <strong>send the prefilled pairing message</strong>. Opening the chat alone does not connect your number. Return here for confirmation.</p>{connectUrl?<a className="wl-primary" href={connectUrl} target="_blank" rel="noreferrer">Open WhatsApp to send pairing message</a>:<p className="wls-small">The pairing link is not available yet. Refresh this page before trying again.</p>}<p className="wls-small">Your connection changes to “Connected” only after the server verifies your message. Keep the pairing code private.</p></>:request.active?<><label className="wl-consent" htmlFor="wls-whatsapp-consent"><input id="wls-whatsapp-consent" type="checkbox" checked={whatsappConsent} onChange={e=>setWhatsappConsent(e.target.checked)} disabled={busy||whatsappBusy}/><span>I agree to receive WhatsApp alerts for this waitlist request and connect my number by sending a pairing message. I can turn alerts off here.</span></label><p className="wls-small">Connecting shares your WhatsApp number with GhostSlot and its messaging provider. SMS is not used.</p><button className="wl-primary" disabled={!whatsappConsent||busy||whatsappBusy} onClick={()=>setWhatsApp(true)}>{whatsappBusy?'Saving preference…':'Enable WhatsApp alerts'}</button></>:<p>This waitlist request is closed. Your booking details remain in this private inbox.</p>}
     {whatsapp?.consented&&<button className="wls-channel-stop" disabled={busy||whatsappBusy} onClick={()=>setWhatsApp(false)}>{whatsappBusy?'Updating alerts…':'Turn off WhatsApp alerts only'}</button>}
    </section>
    <section className="wls-offers" aria-labelledby="wls-offers-title"><div className="wls-section-heading"><h2 id="wls-offers-title">Your offers</h2><span><RefreshCw size={14} aria-hidden="true"/>Checks every 3 seconds</span></div>
     {!visibleOffers.length?<div className="wl-card wl-empty"><Clock size={27} aria-hidden="true"/><h2>{request.active?'Waiting for a suitable opening.':'No offers to show.'}</h2><p>{request.active?'The business can offer you a cancellation that fits your service, date, time and budget. There is no payment to make while you wait.':'Your request is inactive. Existing booking details remain available here if you claimed an offer.'}</p><p className="wls-small">{whatsapp?.available&&whatsapp.consented&&whatsapp.connected?'WhatsApp is connected. You can also check every offer here.':'Check this page for updates. WhatsApp alerts require an available sender, your opt-in and a confirmed connection.'}</p></div>:<div className="wls-offer-list">{visibleOffers.map(offer=>{
      const seconds=offer.expiresAt===null?null:Math.max(0,Math.ceil((offer.expiresAt-now)/1000));
      const ready=offer.status==='offered'&&offer.campaignStatus!=='paused'&&offer.campaignStatus!=='stopped'&&offer.bookingStatus!=='holding'&&(seconds===null||seconds>0)&&request.active;
      const completed=offer.bookingStatus==='completed',paid=offer.bookingStatus==='paid';
      const viewable=['offered','claimed'].includes(offer.status)||['holding','paid','completed','refunded','refund_pending'].includes(offer.bookingStatus||'');
      return <article key={offer.token} className={'wl-card wls-offer'+(ready?' wls-offer-active':'')}><div className="wls-offer-top"><span className={'wls-badge'+(ready?' wls-badge-ready':'')}>{(paid||completed)?<CheckCircle2 size={15} aria-hidden="true"/>:<Clock size={15} aria-hidden="true"/>}{offerLabel(offer,now)}</span><strong>{amount(offer.price)}</strong></div><h3>{offer.service}</h3><p className="wls-offer-time">{dateLabel(offer.date)} · {offer.time} SGT</p>{ready&&seconds!==null&&<p className="wls-countdown"><strong>{countdown(seconds)}</strong> left to claim this slot</p>}{!ready&&offer.status==='offered'&&seconds===0&&<p className="wls-small">Checking the latest offer status. Expired offers cannot start a new checkout.</p>}{(paid||completed)&&<p className="wls-small">{completed?'The business marked this service complete.':'Your test payment is confirmed. Check the booking page for details.'}</p>}{offer.email&&<p className={'wls-delivery wls-delivery-'+(offer.email.status==='sent'?'delivered':offer.email.status)}><Mail size={15} aria-hidden="true"/><span>{emailLabel(offer.email)}{offer.email.errorCode&&offer.email.status==='failed'?` · Code ${offer.email.errorCode}`:''}</span></p>}{offer.notification&&<p className={'wls-delivery wls-delivery-'+offer.notification.status}><MessageCircle size={15} aria-hidden="true"/><span>{deliveryLabel(offer.notification)}{offer.notification.errorCode&&['failed','unknown'].includes(offer.notification.status)?` · Code ${offer.notification.errorCode}`:''}</span></p>}{viewable&&<a className={ready?'wl-primary':'wl-secondary'} href={'/offer?token='+encodeURIComponent(offer.token)}>{ready?'Review my offer':paid||completed||offer.status==='claimed'?'View booking status':'View offer status'}</a>}</article>;
     })}</div>}
    </section>
    {request.fulfilled&&<section className="wl-card wls-contact"><h2>Where to go</h2><p><strong>{data.business.name}</strong><br/>{data.business.address||data.business.area}</p>{data.business.phone&&<p><a href={'tel:'+data.business.phone.replace(/[^0-9+]/g,'')}>Call {data.business.phone}</a> to change anything.</p>}{offers.some(o=>o.bookingStatus==='paid')&&(request.cancelRequested?<p role="status" className="wls-cancel-sent">You asked to cancel. {data.business.name} will refund you through Stripe.</p>:<button className="wl-link" disabled={busy} onClick={askCancel}>Can’t make it? Ask {data.business.name} to cancel and refund</button>)}</section>}
    <section className="wls-manage"><h2>Your choice, every time.</h2><p>You can turn off alerts, decline an offer or leave the waitlist. Leaving does not cancel or refund an existing booking{data.business.phone?<>; to cancel a booking, call {data.business.name} on <a href={'tel:'+data.business.phone.replace(/[^0-9+]/g,'')}>{data.business.phone}</a></>:''}. Leaving erases your name and email from the waitlist.</p>{request.active&&(confirmLeave?<div className="wls-leave-confirm" role="group" aria-label="Confirm leaving waitlist"><p>Stop future offers for this request?</p><div><button className="wl-secondary" disabled={busy||whatsappBusy} onClick={()=>setConfirmLeave(false)}>Stay on the waitlist</button><button className="wl-primary" disabled={busy||whatsappBusy} onClick={leave}>{busy?'Leaving…':'Yes, leave waitlist'}</button></div></div>:<button className="wls-leave" disabled={whatsappBusy} onClick={()=>setConfirmLeave(true)}>Leave this waitlist</button>)}</section>
   </>}
   <footer className="wl-footer">Private offers · payment only after you choose · WhatsApp alerts are optional</footer>
  </main>
 </div>;
}
