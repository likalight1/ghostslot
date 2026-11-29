'use client';

import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,Clock,Copy,Ghost,LockKeyhole,MapPin,RefreshCw,ShieldCheck} from 'lucide-react';
import {amount,dateLabel} from '../../../lib/model';
import '../waitlist.css';
import './status.css';

type Offer={token:string;status:string;expiresAt:number|null;service:string;date:string;time:string;price:number;bookingStatus?:string;campaignStatus?:string};
type StatusData={business:{name:string;area:string};request:{name:string;date:string;start:string;end:string;budget:number;active:boolean;fulfilled?:boolean;service:{name:string;category:string;duration:number;price:number}};offers:Offer[]};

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
 const [token,setToken]=useState(''),[data,setData]=useState<StatusData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[confirmLeave,setConfirmLeave]=useState(false),[notice,setNotice]=useState(''),[privateUrl,setPrivateUrl]=useState(''),[copyFallback,setCopyFallback]=useState(false),[now,setNow]=useState(Date.now());
 const inputRef=useRef<HTMLInputElement>(null),mutating=useRef(false);

 useEffect(()=>{
  const t=new URLSearchParams(location.search).get('token')||'';setToken(t);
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

 async function leave(){
  mutating.current=true;setBusy(true);setError('');
  try{const response=await fetch('/api/waitlist-status?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave'})});const result=await response.json() as StatusData&{error?:string};if(!response.ok)throw new Error(result.error||'Could not leave the waitlist. Please try again.');if(!result.request||!Array.isArray(result.offers))throw new Error('Your updated status could not be loaded. Refresh before trying again.');setData(result);setConfirmLeave(false);setNotice('You have left the waitlist. Existing bookings have not been cancelled.');}
  catch(e){setError(e instanceof Error?e.message:'Could not leave the waitlist. Please try again.');}
  finally{mutating.current=false;setBusy(false);}
 }

 const request=data?.request,offers=data?.offers||[],visibleOffers=offers.filter(o=>o.status!=='queued');
 const activeOffer=visibleOffers.some(o=>o.status==='offered'&&o.campaignStatus!=='paused'&&o.campaignStatus!=='stopped'&&o.bookingStatus!=='holding'&&(o.expiresAt===null||o.expiresAt>now));
 return <div className="wl-shell wls-shell">
  <header className="wl-header"><a className="wl-brand" href="/demo"><Ghost size={27} aria-hidden="true"/>ghostslot.</a><span>Your private waitlist</span></header>
  <main className="wl-main wls-main">
   <div className="wl-test"><ShieldCheck size={19} aria-hidden="true"/><p>Stripe test payments only. An offer is not a confirmed appointment.</p></div>
   {error&&data&&<div className="wl-error" role="alert">{error} Your last loaded status remains below.</div>}
   {notice&&<div className="wls-notice" role="status">{notice}</div>}
   {loading&&!data?<section className="wl-card wl-loading" aria-live="polite"><Clock size={28} aria-hidden="true"/><h1>Checking your waitlist…</h1><p>Looking for your latest offers.</p></section>:!data||!request?<section className="wl-card wl-loading"><h1>This private page cannot be opened.</h1><p role="alert">{error||'Use the link you received after joining the waitlist.'}</p><button className="wl-secondary" onClick={()=>location.reload()}>Try again</button></section>:<>
    <section className="wl-card wls-summary"><div className="wl-heading"><p className="wl-eyebrow">{data.business.name}</p><h1>{request.fulfilled?(offers.some(o=>o.bookingStatus==='completed')?'Your appointment is complete.':'Your appointment is confirmed.'):request.active?(activeOffer?'An opening is here.':'You’re on the list.'):'This waitlist request is closed.'}</h1><p className="wl-lead">{request.fulfilled?'Your test booking is recorded. New offers for this request have stopped. Keep this page for your booking status.':request.active?`${request.name}, this private page is where your matching offers will appear. Keep it open or return using your saved link.`:'This request is inactive. Existing booking and refund details remain available below.'}</p><p className="wl-location"><MapPin size={17} aria-hidden="true"/>{data.business.area}</p></div><div className="wls-preferences"><h2>Your preferences</h2><dl><div><dt>Service</dt><dd>{request.service.name}<span>{request.service.duration} minutes</span></dd></div><div><dt>Date</dt><dd>{dateLabel(request.date)}</dd></div><div><dt>Time window</dt><dd>{request.start}–{request.end} SGT</dd></div><div><dt>Maximum budget</dt><dd>{amount(request.budget)}</dd></div></dl></div></section>
    <section className="wls-private"><LockKeyhole size={22} aria-hidden="true"/><div><h2>Keep this page private.</h2><p>Anyone with this link can see your preferences and offers, and leave this waitlist. Save it for yourself; it is not the business’s public sign-up link.</p><button className="wl-secondary" onClick={copyLink}><Copy size={17} aria-hidden="true"/>Copy my private link</button>{copyFallback&&<label className="wls-copy-label" htmlFor="wls-private-link">Your private link<input id="wls-private-link" ref={inputRef} value={privateUrl} readOnly onFocus={e=>e.target.select()}/></label>}</div></section>
    <section className="wls-offers" aria-labelledby="wls-offers-title"><div className="wls-section-heading"><h2 id="wls-offers-title">Your offers</h2><span><RefreshCw size={14} aria-hidden="true"/>Checks every 3 seconds</span></div>
     {!visibleOffers.length?<div className="wl-card wl-empty"><Clock size={27} aria-hidden="true"/><h2>{request.active?'Waiting for a suitable opening.':'No offers to show.'}</h2><p>{request.active?'The business can offer you a cancellation that fits your service, date, time and budget. There is no payment to make while you wait.':'Your request is inactive. Existing booking details remain available here if you claimed an offer.'}</p><p className="wls-small">No WhatsApp message or email will be sent. Check this page for updates.</p></div>:<div className="wls-offer-list">{visibleOffers.map(offer=>{
      const seconds=offer.expiresAt===null?null:Math.max(0,Math.ceil((offer.expiresAt-now)/1000));
      const ready=offer.status==='offered'&&offer.campaignStatus!=='paused'&&offer.campaignStatus!=='stopped'&&offer.bookingStatus!=='holding'&&(seconds===null||seconds>0)&&request.active;
      const completed=offer.bookingStatus==='completed',paid=offer.bookingStatus==='paid';
      const viewable=['offered','claimed'].includes(offer.status)||['holding','paid','completed','refunded','refund_pending'].includes(offer.bookingStatus||'');
      return <article key={offer.token} className={'wl-card wls-offer'+(ready?' wls-offer-active':'')}><div className="wls-offer-top"><span className={'wls-badge'+(ready?' wls-badge-ready':'')}>{(paid||completed)?<CheckCircle2 size={15} aria-hidden="true"/>:<Clock size={15} aria-hidden="true"/>}{offerLabel(offer,now)}</span><strong>{amount(offer.price)}</strong></div><h3>{offer.service}</h3><p className="wls-offer-time">{dateLabel(offer.date)} · {offer.time} SGT</p>{ready&&seconds!==null&&<p className="wls-countdown"><strong>{seconds}s</strong> to open your offer and start checkout</p>}{!ready&&offer.status==='offered'&&seconds===0&&<p className="wls-small">Checking the latest offer status. Expired offers cannot start a new checkout.</p>}{(paid||completed)&&<p className="wls-small">{completed?'The business marked this service complete.':'Your test payment is confirmed. Check the booking page for details.'}</p>}{viewable&&<a className={ready?'wl-primary':'wl-secondary'} href={'/offer?token='+encodeURIComponent(offer.token)}>{ready?'Review my offer':paid||completed||offer.status==='claimed'?'View booking status':'View offer status'}</a>}</article>;
     })}</div>}
    </section>
    <section className="wls-manage"><h2>Your choice, every time.</h2><p>You can decline an offer or leave the waitlist. No email or phone number is collected, and leaving does not cancel or refund a booking.</p>{request.active&&(confirmLeave?<div className="wls-leave-confirm" role="group" aria-label="Confirm leaving waitlist"><p>Stop future offers for this request?</p><div><button className="wl-secondary" disabled={busy} onClick={()=>setConfirmLeave(false)}>Stay on the waitlist</button><button className="wl-primary" disabled={busy} onClick={leave}>{busy?'Leaving…':'Yes, leave waitlist'}</button></div></div>:<button className="wls-leave" onClick={()=>setConfirmLeave(true)}>Leave this waitlist</button>)}</section>
   </>}
   <footer className="wl-footer">Private offers · payment only after you choose · no outbound messages</footer>
  </main>
 </div>;
}
