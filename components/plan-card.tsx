'use client';
import {CreditCard,CheckCircle2,RefreshCw} from 'lucide-react';
export type Plan={status:string;session:string;subscription:string|null;periodEnd:number|null;amount:number;mode:'stripe_test'};
type Props={plan:Plan|null|undefined;stripeReady:boolean;recovered:number;busy:boolean;onStart:()=>void;onCheck:()=>void;onCancel:()=>void};
const sgd=(cents:number)=>'S$'+(cents/100).toLocaleString('en-SG',{minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
export default function PlanCard({plan,stripeReady,recovered,busy,onStart,onCheck,onCancel}:Props){
 const active=plan&&['active','trialing','past_due'].includes(plan.status);
 const renews=plan?.periodEnd?new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Singapore'}).format(new Date(plan.periodEnd*1000)):'';
 const times=recovered>0?Math.floor(recovered/2000):0;
 return <section className={'plan-card'+(active?' on':'')} aria-label="GhostSlot plan">
  <div className="plan-main">
   <span className="plan-kicker">{active?<><CheckCircle2 size={15}/>Plan active</>:'Your GhostSlot plan'}</span>
   <strong>S$20 a month. No commission on your bookings.</strong>
   <p>{active?`Stripe test subscription${renews?` · next renewal ${renews}`:''}. ${recovered>0?`Recovered so far: ${sgd(recovered)}${times>=1?`, ${times}× the plan’s price`:''}.`:'Your first completed refill will show here.'}`:plan?.status==='checkout'?'Checkout was started. If you paid, check the status with Stripe.':plan?.status==='canceled'?'Plan cancelled. No further test charges.':'Everything in this dashboard, for one flat fee. Your customers’ payments stay yours.'}</p>
  </div>
  <div className="plan-actions">
   {active?<button className="button text-button" disabled={busy} onClick={onCancel}>Cancel plan</button>:<>
    <button className="button primary" disabled={busy||!stripeReady} onClick={onStart}><CreditCard size={16}/>{plan?.status==='canceled'?'Restart plan':'Start plan'} · Stripe test</button>
    {plan?.status==='checkout'&&<button className="button secondary" disabled={busy} onClick={onCheck}><RefreshCw size={15}/>Check status</button>}
   </>}
   <small>{stripeReady?'Test mode: card 4242 4242 4242 4242. No real money is charged.':'Stripe test mode is not configured on this deployment.'}</small>
  </div>
 </section>;
}
