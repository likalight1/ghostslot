'use client';
import {CreditCard,CheckCircle2,RefreshCw,Settings2} from 'lucide-react';
export type Plan={status:string;session:string;subscription:string|null;periodEnd:number|null;amount:number;mode:'stripe_test';customer?:string|null;trialEnd?:number|null};
export type Access={ok:boolean;reason:'plan'|'free_start'|'ended';freeUntil:number|null};
type Props={plan:Plan|null|undefined;access?:Access;stripeReady:boolean;recovered:number;busy:boolean;onStart:()=>void;onCheck:()=>void;onCancel:()=>void;onPortal?:()=>void};
const sgd=(cents:number)=>'S$'+(cents/100).toLocaleString('en-SG',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
export default function PlanCard({plan,access,stripeReady,recovered,busy,onStart,onCheck,onCancel,onPortal}:Props){
 const active=plan&&['active','trialing','past_due'].includes(plan.status);
 const renews=plan?.periodEnd?new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Singapore'}).format(new Date(plan.periodEnd*1000)):'';
 const times=recovered>0?Math.floor(recovered/2000):0;
 const trialing=plan?.status==='trialing';
 const freeUntil=access?.freeUntil?new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',timeZone:'Asia/Singapore'}).format(new Date(access.freeUntil)):'';
 const ended=access?.reason==='ended'&&!active;
 const trialEnds=trialing&&plan?.trialEnd?new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',timeZone:'Asia/Singapore'}).format(new Date(plan.trialEnd*1000)):'';
 return <section className={'plan-card'+(active?' on':'')} aria-label="GhostSlot plan">
  <div className="plan-main">
   <span className="plan-kicker">{active?<><CheckCircle2 size={15}/>{trialing?'Plan set up · free days running':'Plan active'}</>:'Your GhostSlot plan'}</span>
   <strong>{ended?'Offers are paused until you start your plan.':'S$20 a month. No commission on your bookings.'}</strong>
   <p>{active?`${trialing?`Free${trialEnds?` until ${trialEnds}`:''}, then S$20/month`:`Stripe test subscription${renews?` · next renewal ${renews}`:''}`}. ${recovered>0?`Recovered so far: ${sgd(recovered)}${times>=1?`, ${times}× the plan’s price`:''}.`:'Your first completed refill will show here.'}`:plan?.status==='checkout'?'Checkout was started. If you paid, check the status with Stripe.':plan?.status==='canceled'?'Plan cancelled. No further test charges.':ended?'Your 14 free days have ended. Start the plan to keep sending offers to your waitlist. Code FOUNDER makes the first paid month free.':`Free${freeUntil?` until ${freeUntil}`:' for 14 days'}, no card needed. Then one flat fee. Customers pay you directly; Stripe’s card fee (3.4% + S$0.50) is passed through at cost. Early salons: code FOUNDER makes the first paid month free.`}</p>
  </div>
  <div className="plan-actions">
   {active?<>{onPortal&&<button className="button secondary" disabled={busy} onClick={onPortal}><Settings2 size={15}/>Manage billing</button>}<button className="button text-button" disabled={busy} onClick={onCancel}>Cancel plan</button></>:<>
    <button className="button primary" disabled={busy||!stripeReady} onClick={onStart}><CreditCard size={16}/>{plan?.status==='canceled'||ended?'Start plan':'Add card now · billed after free days'} · Stripe test</button>
    {plan?.status==='checkout'&&<button className="button secondary" disabled={busy} onClick={onCheck}><RefreshCw size={15}/>Check status</button>}
   </>}
   <small>{stripeReady?'Test mode: card 4242 4242 4242 4242. No real money is charged.':'Stripe test mode is not configured on this deployment.'}</small>
  </div>
 </section>;
}
