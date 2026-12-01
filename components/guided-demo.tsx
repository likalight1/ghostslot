'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Building2,Smartphone,Check,X,Clock,MapPin,CreditCard,RotateCcw,ShieldCheck,ArrowRight,Ban,LoaderCircle,CircleDollarSign,Sparkles} from 'lucide-react';
import {amount,dateLabel,matches,minutes,type Slot,type Want,type AutoOffer} from '../lib/model';

type State={business:{name:string}|null;slots:Slot[];requests:Want[];events:{id:string;label:string;at:number;slot:string|null}[];stripeReady:boolean;error?:string;notice?:string;url?:string};
type Saved={started:boolean;offersAt?:number;paidAt?:number;claimToken?:string;blocked?:{status:number;message:string}};
type View='business'|'customer';
const KEY='ghostslot-guided';
const STEPS=['Cancellation','Matching','Offer sent','Claim & pay','Confirmed','Revenue'];

function load():Saved{try{return JSON.parse(sessionStorage.getItem(KEY)||'')||{started:false};}catch{return {started:false};}}
function save(s:Saved){try{sessionStorage.setItem(KEY,JSON.stringify(s));}catch{}}
async function call(path:string,body?:unknown){
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,credentials:'same-origin'});
 const data=await r.json().catch(()=>({error:'Unexpected response.'})) as State&{claimToken?:string|null};
 return {ok:r.ok,status:r.status,data};
}
function duration(ms:number){const s=Math.max(1,Math.round(ms/1000));return s<60?`${s} s`:`${Math.floor(s/60)} min ${s%60} s`;}
function why(slot:Slot,w:Want){
 if(w.category!==slot.category)return {ok:false,text:`Wants ${w.category.toLowerCase()}, not ${slot.category.toLowerCase()}`};
 if(w.area!==slot.area)return {ok:false,text:`Only near ${w.area}`};
 if(w.budget<slot.price)return {ok:false,text:`Budget ${amount(w.budget)} is below ${amount(slot.price)}`};
 if(minutes(slot.time)<minutes(w.start))return {ok:false,text:`Free from ${w.start}; the slot starts ${slot.time}`};
 if(minutes(slot.time)+slot.duration>minutes(w.end))return {ok:false,text:`Must leave by ${w.end}`};
 return {ok:true,text:`Free ${w.start}–${w.end} · budget ${amount(w.budget)}`};
}
const offerLabel:Record<AutoOffer['status'],string>={queued:'Waiting',offered:'Offer open',expired:'Timed out',declined:'Passed',claimed:'Paid',closed:'Closed'};

export function StartDemoButton({className,children}:{className?:string;children:React.ReactNode}){
 return <button type="button" className={className} onClick={()=>{window.dispatchEvent(new Event('ghostslot:start'));document.getElementById('try')?.scrollIntoView({behavior:'smooth',block:'start'});}}>{children}</button>;
}

export default function GuidedDemo(){
 const [data,setData]=useState<State|null>(null),[loaded,setLoaded]=useState(false),[saved,setSaved]=useState<Saved>({started:false}),[looked,setLooked]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[now,setNow]=useState(Date.now()),[manual,setManual]=useState<{step:number;view:View}|null>(null),[phoneFor,setPhoneFor]=useState('');
 const savedRef=useRef(saved);savedRef.current=saved;
 const update=useCallback((patch:Partial<Saved>)=>{const next={...savedRef.current,...patch};savedRef.current=next;setSaved(next);save(next);},[]);
 const refresh=useCallback(async()=>{const r=await call('state');if(r.ok)setData(r.data);return r;},[]);

 // Initial load, including the return from Stripe Checkout.
 useEffect(()=>{let active=true;(async()=>{
  const stored=load();setSaved(stored);savedRef.current=stored;
  const p=new URLSearchParams(location.search),claim=p.get('claim'),offer=p.get('offer'),checkout=p.get('checkout');
  if(claim&&offer&&checkout){
   const r=await call(`claim?token=${encodeURIComponent(claim)}&offer=${encodeURIComponent(offer)}`,checkout==='success'?{action:'verify',sessionId:p.get('session_id')}:{action:'cancel'});
   if(active)setNotice(checkout==='success'?(r.ok?'Back from Stripe. Payment verified with Stripe.':'Back from Stripe. Waiting for Stripe to confirm the payment.'):'Checkout cancelled. No payment was taken and the offer is open again.');
   history.replaceState({},'',location.pathname+'#try');
   const next={...stored,started:true};setSaved(next);savedRef.current=next;save(next);
   setTimeout(()=>document.getElementById('try')?.scrollIntoView({block:'start'}),50);
  }
  const r=await call('state');if(active){if(r.ok)setData(r.data);else if(r.status!==401)setError(r.data.error||'The demo could not load. Please retry.');setLoaded(true);}
 })();return()=>{active=false;};},[]);

 const slot=useMemo(()=>data?.slots.find(s=>s.category==='Nails'&&s.source!=='business'),[data]);
 const campaign=slot?.automation||null;
 const offers=campaign?.offers||[];
 const active=offers.find(o=>o.status==='offered');
 const activeIndex=active?offers.indexOf(active):-1;
 const sameService=useMemo(()=>slot&&data?data.requests.filter(w=>w.category===slot.category):[],[slot,data]);
 const eligible=useMemo(()=>slot&&data?data.requests.filter(w=>matches(slot,w)):[],[slot,data]);
 const sample=!data?.business;
 const started=saved.started&&sample&&Boolean(slot);
 const exhausted=campaign?.status==='exhausted';
 const step=!started||!slot?0:slot.status==='completed'?6:['paid','refund_pending','refunded'].includes(slot.status)?5:slot.status==='holding'?4:campaign?(activeIndex>0||(!active&&!exhausted)?4:3):looked?2:1;
 const auto:View=step===3||step===4?'customer':'business';
 const view:View=manual&&manual.step===step?manual.view:auto;
 const payer=slot?.customer||'';
 const phoneName=phoneFor&&eligible.some(w=>w.name===phoneFor)?phoneFor:(active?.name||payer||eligible[0]?.name||'');
 const phoneOffer=offers.find(o=>o.name===phoneName);
 const seconds=active?.expiresAt?Math.max(0,Math.ceil((active.expiresAt-now)/1000)):0;
 const paidMode=slot?.mode==='stripe_test'?'Stripe test payment':slot?.mode==='simulation'?'Simulated payment':'';

 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);
 useEffect(()=>{if(!started||step<3||step===6)return;const t=setInterval(()=>{if(document.visibilityState==='visible')refresh().catch(()=>{});},2000);return()=>clearInterval(t);},[started,step,refresh]);
 useEffect(()=>{if(step>=5&&!savedRef.current.paidAt)update({paidAt:Date.now()});},[step,update]);
 useEffect(()=>{const go=()=>{if(step===0||step===6)start();};window.addEventListener('ghostslot:start',go);return()=>window.removeEventListener('ghostslot:start',go);});

 async function run(label:string,fn:()=>Promise<void>){setBusy(label);setError('');setNotice('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'Please retry.');}finally{setBusy('');}}
 function start(){return run('start',async()=>{const r=await call('demo-start',{});if(!r.ok)throw new Error(r.data.error||'Could not start the demo.');setData(r.data);setLooked(false);setManual(null);setPhoneFor('');update({started:true,offersAt:undefined,paidAt:undefined,claimToken:undefined,blocked:undefined});});}
 function sendOffers(){return run('offers',async()=>{const r=await call('auto-start',{slotId:slot!.id,windowSeconds:60});if(!r.ok)throw new Error(r.data.error||'Could not send the offer.');setData(r.data);update({offersAt:Date.now()});});}
 function decline(){return run('decline',async()=>{const r=await call('offer?token='+encodeURIComponent(active!.token),{action:'decline'});if(!r.ok)throw new Error(r.data.error||'Could not pass on the offer.');await refresh();});}
 function pay(mode:'checkout'|'simulate'){return run(mode,async()=>{
  const offer=active!;const o=await call('offer?token='+encodeURIComponent(offer.token));const claimToken=o.data.claimToken||slot!.share_token;if(!o.ok||!claimToken)throw new Error(o.data.error||'This offer is no longer open.');
  update({claimToken});
  const r=await call(`claim?token=${encodeURIComponent(claimToken)}&offer=${encodeURIComponent(offer.token)}`,{action:mode,name:offer.name,accepted:true,expectedPrice:slot!.price,returnTo:'guided'});
  if(r.data.url){location.assign(r.data.url);return;}
  if(!r.ok)throw new Error(r.data.error||'Payment could not start.');
  await refresh();
 });}
 function cancelCheckout(){return run('cancel',async()=>{const token=saved.claimToken||slot!.share_token;const offer=offers.find(o=>o.name===payer);const r=await call(`claim?token=${encodeURIComponent(token||'')}${offer?'&offer='+encodeURIComponent(offer.token):''}`,{action:'cancel'});if(!r.ok)throw new Error(r.data.error||'Could not cancel checkout.');await refresh();});}
 function checkPayment(){return run('check',async()=>{const token=saved.claimToken||slot!.share_token;const offer=offers.find(o=>o.name===payer);const r=await call(`claim?token=${encodeURIComponent(token||'')}${offer?'&offer='+encodeURIComponent(offer.token):''}`,{action:'check'});if(!r.ok)throw new Error(r.data.error||'Could not check the payment.');setNotice(r.data.notice||'');await refresh();});}
 function doubleBook(){return run('double',async()=>{
  const rival=offers.find(o=>o.name!==payer)||offers[0];const token=saved.claimToken||slot!.share_token;
  const r=await call(`claim?token=${encodeURIComponent(token||'')}&offer=${encodeURIComponent(rival.token)}`,{action:'simulate',name:rival.name,accepted:true,expectedPrice:slot!.price});
  update({blocked:{status:r.status,message:r.ok?'Unexpected: the server accepted a second claim.':(r.data.error||'Rejected.')}});await refresh();
 });}
 function complete(){return run('complete',async()=>{const r=await call('complete',{slotId:slot!.id});if(!r.ok)throw new Error(r.data.error||'Could not complete the booking.');setData(r.data);});}

 const copy:{title:string;body:string}[]=[
  {title:'See one cancellation get refilled.',body:'Six steps, about two minutes. You play the salon owner and the customers. Everything below runs on the real GhostSlot server with a sample business.'},
  {title:'A client cancels tomorrow’s 6pm manicure.',body:`That is ${slot?amount(slot.price):'S$80'} of chair time about to sit empty. Without GhostSlot, the owner scrolls through WhatsApp and messages people one by one between clients.`},
  {title:`${eligible.length} of ${sameService.length} nail customers can take it.`,body:'GhostSlot checks every waitlist request against the opening: same service, same area, free for the whole appointment, and within budget. Nobody gets an offer they cannot use.'},
  {title:exhausted?'Every matching customer had a turn.':`${active?.name||'The first customer'} gets first refusal.`,body:exhausted?'Nobody claimed the opening in time, so nothing was booked and no revenue is counted. Restart to try again.':`Only ${active?.name||'they'} can claim the slot right now. If they pass or the timer runs out, the next person in line gets it automatically. The owner does nothing.`},
  {title:slot?.status==='holding'?`Checkout open. The slot is held for ${payer}.`:`${active?.name||'The next customer'} claims it by paying.`,body:slot?.status==='holding'?'While Stripe Checkout is open, nobody else can buy this slot and the offer timer pauses. Finish or cancel the payment in the Stripe tab.':`${offers[0]?.status==='expired'?`${offers[0].name}’s offer timed out`:`${offers[0]?.name||'The first customer'} passed`}, so the offer moved on by itself. Paying is how a customer commits: the slot is reserved the moment checkout opens.`},
  {title:`Booked by ${payer}. The other offers closed.`,body:`${payer}’s payment stopped the sequence. No one else can pay for this slot: try it below. When the appointment has happened, the owner marks it done.`},
  {title:`${slot?amount(slot.price):'S$80'} back, without chasing.`,body:'The payment was collected when the customer booked. Once the service is done it counts as recovered revenue. GhostSlot takes no commission; the business pays a flat S$20 a month.'},
 ];

 const offerMinutes=saved.offersAt&&saved.paidAt?duration(saved.paidAt-saved.offersAt):'';
 const chip=(text:string,tone:'sample'|'sim'|'stripe')=><span className={'gd-chip '+tone}>{text}</span>;

 return <div className="gd" aria-live="polite">
  <div className="gd-top">
   <ol className="gd-steps" aria-label="Demo progress">{STEPS.map((s,i)=><li key={s} className={step>i+1?'done':step===i+1?'now':''} aria-current={step===i+1?'step':undefined}><span>{step>i+1?<Check size={14}/>:i+1}</span>{s}</li>)}</ol>
   <div className="gd-toggle" role="group" aria-label="Perspective">
    <button type="button" aria-pressed={view==='business'} onClick={()=>setManual({step,view:'business'})}><Building2 size={16}/>Business</button>
    <button type="button" aria-pressed={view==='customer'} onClick={()=>setManual({step,view:'customer'})}><Smartphone size={16}/>Customer</button>
   </div>
  </div>

  <div className="gd-body">
   <div className="gd-story">
    <span className="gd-count">{step===0?'Guided demo':`Step ${step} of 6`}</span>
    <h3>{copy[step].title}</h3>
    <p>{copy[step].body}</p>
    {error&&<p className="gd-error" role="alert">{error}</p>}
    {notice&&<p className="gd-notice" role="status">{notice}</p>}
    <div className="gd-actions">
     {step===0&&<>{data?.business&&<p className="gd-small">This browser is signed in to <b>{data.business.name}</b>. The demo switches to a separate sample workspace; your owner restore link brings your business back.</p>}<button className="gd-btn primary" disabled={!!busy||!loaded} onClick={start}>{busy==='start'?<LoaderCircle className="gd-spin" size={18}/>:<Sparkles size={18}/>}Start the demo</button></>}
     {step===1&&<button className="gd-btn primary" onClick={()=>{setLooked(true);setManual(null);}}>Find who can take it<ArrowRight size={18}/></button>}
     {step===2&&<><button className="gd-btn primary" disabled={!!busy||!eligible.length} onClick={sendOffers}>{busy==='offers'?<LoaderCircle className="gd-spin" size={18}/>:<ArrowRight size={18}/>}Send the first offer</button><p className="gd-small">Offers go out one at a time. Each customer gets 60 seconds in this demo; a real business would choose a longer window.</p></>}
     {step===3&&!exhausted&&active&&<><button className="gd-btn primary" disabled={!!busy} onClick={decline}>{busy==='decline'?<LoaderCircle className="gd-spin" size={18}/>:<X size={18}/>}{active.name} passes on it</button><p className="gd-small">Or wait {seconds}s for the offer to time out. Either way the next customer is offered the slot.</p></>}
     {step===3&&exhausted&&<button className="gd-btn primary" disabled={!!busy} onClick={start}><RotateCcw size={18}/>Restart the demo</button>}
     {step===4&&slot?.status!=='holding'&&active&&<>{data?.stripeReady&&<button className="gd-btn primary" disabled={!!busy} onClick={()=>pay('checkout')}>{busy==='checkout'?<LoaderCircle className="gd-spin" size={18}/>:<CreditCard size={18}/>}Pay {amount(slot!.price)} · Stripe test card</button>}<button className={'gd-btn '+(data?.stripeReady?'secondary':'primary')} disabled={!!busy} onClick={()=>pay('simulate')}>{busy==='simulate'?<LoaderCircle className="gd-spin" size={18}/>:<CircleDollarSign size={18}/>}Simulate the payment</button><p className="gd-small">{data?.stripeReady?<>Stripe Checkout runs in test mode: card 4242 4242 4242 4242, any future date, any CVC. No real money moves. </>:null}A simulated payment is labelled as simulated everywhere it appears.</p></>}
     {step===4&&!active&&slot?.status!=='holding'&&<p className="gd-small"><LoaderCircle className="gd-spin" size={14}/> Checking the next customer…</p>}
     {step===4&&slot?.status==='holding'&&<><button className="gd-btn secondary" disabled={!!busy} onClick={checkPayment}>{busy==='check'?<LoaderCircle className="gd-spin" size={18}/>:null}Check payment with Stripe</button><button className="gd-btn ghost" disabled={!!busy} onClick={cancelCheckout}>Cancel checkout</button></>}
     {step===5&&<><button className="gd-btn primary" disabled={!!busy} onClick={complete}>{busy==='complete'?<LoaderCircle className="gd-spin" size={18}/>:<Check size={18}/>}Mark the appointment done</button><button className="gd-btn secondary" disabled={!!busy||!offers.length} onClick={doubleBook}>{busy==='double'?<LoaderCircle className="gd-spin" size={18}/>:<Ban size={18}/>}Try to book it again as {offers.find(o=>o.name!==payer)?.name||'someone else'}</button>{saved.blocked&&<p className={'gd-blocked'+(saved.blocked.status===409?'':' bad')}><ShieldCheck size={17}/><span>{saved.blocked.status===409?<><b>Blocked.</b> The server refused a second payment for this slot. One slot, one paid booking.</>:<><b>Unexpected response.</b> {saved.blocked.message}</>}<small className="gd-raw">Server reply {saved.blocked.status}: {saved.blocked.message}</small></span></p>}</>}
     {step===6&&<><a className="gd-btn primary" href="/setup">Set up your business<ArrowRight size={18}/></a><button className="gd-btn secondary" disabled={!!busy} onClick={start}><RotateCcw size={18}/>Run it again</button></>}
    </div>
    {step>0&&<div className="gd-chips">{chip('Sample business and customers','sample')}{chip('Offers shown in-app, no messages sent','sim')}{paidMode?chip(paidMode,paidMode.startsWith('Stripe')?'stripe':'sim'):data?.stripeReady&&chip('Stripe test mode available','stripe')}</div>}
    {step>0&&step<6&&<button className="gd-reset" disabled={!!busy} onClick={start}><RotateCcw size={14}/>Restart</button>}
   </div>

   <div className="gd-frame">
    <div className="gd-frame-bar"><span/><span/><span/><b>{view==='business'?'GhostSlot · Sunday Studio dashboard':`${phoneName||'Customer'}’s phone · GhostSlot offer inbox`}</b></div>
    {!slot?<div className="gd-empty"><LoaderCircle className="gd-spin" size={26}/>Loading the sample salon…</div>:view==='business'?
    <div className="gd-biz">
     <div className={'gd-opening s-'+slot.status}>
      <div><span className="gd-label">{step===0?'Tomorrow':'Opening'}</span><strong>{slot.service}</strong><small><Clock size={14}/>{dateLabel(slot.date)} · {slot.time} · {slot.duration} min<MapPin size={14}/>{slot.area}</small></div>
      <div className="gd-opening-right"><b>{amount(slot.price)}</b><span className="gd-pill">{slot.status==='cancelled'?'Cancelled':slot.status==='holding'?'Checkout open':slot.status==='paid'?`Booked · ${payer}`:slot.status==='completed'?'Completed':campaign?.status==='exhausted'?'Unfilled':campaign?'Offering':'Open'}</span></div>
     </div>
     {step<=2?<div className="gd-list">
      <div className="gd-list-head"><span>Waitlist · {sameService.length} want nails</span><span>{step===2?`${eligible.length} match`:`${data!.requests.length} on the list`}</span></div>
      {sameService.map(w=>{const r=why(slot,w);return <div key={w.id} className={'gd-row'+(step===2?(r.ok?' yes':' no'):'')}><span className="gd-avatar">{w.name[0]}</span><div><strong>{w.name}</strong><small>{step===2?r.text:`Nails · ${w.area} · ${w.start}–${w.end}`}</small></div>{step===2&&<span className="gd-mark">{r.ok?<Check size={16}/>:<X size={16}/>}</span>}</div>;})}
     </div>:<div className="gd-list">
      <div className="gd-list-head"><span>Offer queue · one at a time</span><span>{campaign?.status==='running'?'Running':campaign?.status==='filled'||slot.status==='paid'||slot.status==='completed'?'Stopped: filled':campaign?.status}</span></div>
      {offers.map((o,i)=><div key={o.id} className={'gd-row q-'+o.status}><span className="gd-avatar">{i+1}</span><div><strong>{o.name}</strong><small>{o.status==='offered'?(slot.status==='holding'?'In checkout, slot held':`${seconds}s left to respond`):o.status==='claimed'?`${amount(slot.price)} paid`:o.reason||'In line'}</small></div><span className="gd-state">{o.status==='offered'&&slot.status==='holding'?'Checkout':offerLabel[o.status]}</span></div>)}
     </div>}
     <div className="gd-ledger">
      <div><span>At risk</span><strong>{amount(['cancelled','released','holding'].includes(slot.status)?slot.price:0)}</strong></div>
      <div><span>Paid, not yet done</span><strong>{amount(slot.status==='paid'?slot.price:0)}</strong></div>
      <div className="hot"><span>Recovered</span><strong>{amount(slot.status==='completed'?slot.price:0)}</strong></div>
     </div>
     {step>=2&&<div className="gd-log"><span>Server activity</span>{data!.events.filter(e=>e.slot===slot.id).slice(0,4).map(e=><p key={e.id}><time>{new Date(e.at).toLocaleTimeString('en-SG',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Singapore'})}</time>{e.label}</p>)}</div>}
    </div>:
    <div className="gd-phone-wrap">
     {eligible.length>1&&<div className="gd-who" role="group" aria-label="Whose phone">{eligible.map(w=><button key={w.id} type="button" aria-pressed={w.name===phoneName} onClick={()=>{setPhoneFor(w.name);}}>{w.name}</button>)}</div>}
     <div className="gd-phone">
      <div className="gd-phone-top"><span>9:41</span><span>GhostSlot</span></div>
      {(()=>{
       const mine=phoneOffer;const isPayer=payer&&phoneName===payer;
       if(!mine||!campaign)return <div className="gd-msg quiet"><span className="gd-label">Waitlist request</span><h4>Nothing yet. {phoneName} is on the list.</h4><p>Nails near {slot.area}<br/>{dateLabel(slot.date)}, free {eligible.find(w=>w.name===phoneName)?.start}–{eligible.find(w=>w.name===phoneName)?.end}<br/>Up to {amount(eligible.find(w=>w.name===phoneName)?.budget||0)}</p></div>;
       if(['paid','completed'].includes(slot.status))return <div className={'gd-msg '+(isPayer?'win':'quiet')}><span className="gd-label">{isPayer?'Booking confirmed':'Offer closed'}</span><h4>{isPayer?'You’re booked.':'This opening has been booked.'}</h4><p>{slot.service}<br/>{dateLabel(slot.date)} at {slot.time} · Sunday Studio</p>{isPayer&&<b className="gd-paid"><Check size={16}/>{amount(slot.price)} paid · {paidMode||'payment'}</b>}{!isPayer&&<p className="gd-fine">You were not charged.</p>}</div>;
       if(mine.status==='offered'){
        if(slot.status==='holding')return <div className="gd-msg"><span className="gd-label">Checkout in progress</span><h4>Your slot is held while you pay.</h4><p>{slot.service} · {slot.time}</p><p className="gd-fine">Nobody else can buy it during checkout.</p></div>;
        return <div className="gd-msg live"><span className="gd-label">Waitlist offer · {seconds}s left</span><h4>{mine.name}, an opening fits your plans.</h4><p>{slot.service}<br/>{dateLabel(slot.date)} at {slot.time} · {slot.duration} min<br/>Sunday Studio, {slot.area}</p><b className="gd-price">{amount(slot.price)}</b><div className="gd-timer"><i style={{width:`${Math.min(100,seconds/(campaign.windowSeconds||60)*100)}%`}}/></div>
         <div className="gd-phone-actions">{activeIndex===0?<><button className="gd-btn primary small" disabled={!!busy} onClick={decline}>No thanks, pass it on</button></>:<>{data?.stripeReady&&<button className="gd-btn primary small" disabled={!!busy} onClick={()=>pay('checkout')}><CreditCard size={16}/>Pay with Stripe (test)</button>}<button className="gd-btn secondary small" disabled={!!busy} onClick={()=>pay('simulate')}>Simulate payment</button></>}</div></div>;
       }
       if(mine.status==='queued')return <div className="gd-msg quiet"><span className="gd-label">In line</span><h4>Not your turn yet.</h4><p>{offers.findIndex(o=>o.id===mine.id)} customer ahead. If they pass, the offer comes here.</p></div>;
       return <div className="gd-msg quiet"><span className="gd-label">{mine.status==='declined'?'You passed':mine.status==='expired'?'Offer timed out':'Offer closed'}</span><h4>{mine.status==='declined'?'Thanks. It went to the next person.':mine.status==='expired'?'This offer expired.':'This offer is closed.'}</h4><p>No charge. You stay on the waitlist for the next opening.</p></div>;
      })()}
     </div>
    </div>}
   </div>
  </div>

  {step===6&&slot&&<div className="gd-result">
   <div className="gd-before"><span className="gd-label">Before GhostSlot</span><strong>6pm chair empty</strong><ul><li>{amount(slot.price)} at risk</li><li>Owner messages customers one by one</li><li>Then waits to see who replies first</li></ul></div>
   <ArrowRight className="gd-result-arrow" size={28}/>
   <div className="gd-after"><span className="gd-label">With GhostSlot</span><strong>Booked by {payer}, service done</strong><ul><li>{amount(slot.price)} collected · {paidMode||'payment'}</li><li>{offerMinutes?`Filled ${offerMinutes} after the first offer`:'Filled from the waitlist'}</li><li>Owner started it with one button and typed zero messages</li></ul></div>
   <div className="gd-math"><span className="gd-label">For the business</span><strong>{Math.floor(slot.price/2000)}×</strong><p>One refilled {amount(slot.price)} appointment covers the S$20 monthly plan {Math.floor(slot.price/2000)} times over.</p></div>
  </div>}
 </div>;
}
