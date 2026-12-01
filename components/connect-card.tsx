'use client';
import {Landmark,CheckCircle2,RefreshCw,ExternalLink} from 'lucide-react';
export type ConnectState={status:'none'|'incomplete'|'review'|'restricted'|'ready';charges?:boolean;payouts?:boolean;due?:number;account?:string};
type Props={connect:ConnectState|null|undefined;stripeReady:boolean;busy:boolean;onStart:()=>void;onCheck:()=>void;onDashboard:()=>void};
const copy:Record<ConnectState['status'],string>={
 none:'Connect a Stripe account so customers’ payments for refilled slots go straight to you. Stripe handles identity checks and bank details; GhostSlot never sees them.',
 incomplete:'Setup started. Stripe still needs a few details before customers can pay you directly.',
 review:'Details sent. Stripe is reviewing them; this usually takes a moment in test mode.',
 restricted:'You can take payments. Stripe still needs a few details before it can pay out to your bank.',
 ready:'Customer payments for your refilled slots go straight to your Stripe account. GhostSlot takes no cut.',
};
export default function ConnectCard({connect,stripeReady,busy,onStart,onCheck,onDashboard}:Props){
 const status=connect?.status||'none',ready=status==='ready';
 return <section className={'plan-card'+(ready?' on':'')} aria-label="Payouts">
  <div className="plan-main">
   <span className="plan-kicker">{ready?<><CheckCircle2 size={15}/>Payouts ready{connect?.account?` · account ${connect.account}`:''}</>:'Get paid directly'}</span>
   <strong>{ready?'Your customers pay you, not us.':'Where should customer payments go?'}</strong>
   <p>{copy[status]}</p>
  </div>
  <div className="plan-actions">
   {ready||status==='restricted'?<button className="button secondary" disabled={busy} onClick={onDashboard}><ExternalLink size={15}/>Open Stripe dashboard</button>:null}
   {!ready&&<button className="button primary" disabled={busy||!stripeReady} onClick={onStart}><Landmark size={16}/>{status==='none'?'Set up payouts':'Continue setup'} · Stripe</button>}
   {status!=='none'&&!ready&&<button className="button text-button" disabled={busy} onClick={onCheck}><RefreshCw size={15}/>Check status</button>}
   <small>{stripeReady?'Stripe test mode: use test details, no real bank account needed.':'Stripe test mode is not configured on this deployment.'}</small>
  </div>
 </section>;
}
