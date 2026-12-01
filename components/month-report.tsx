'use client';
import {useState} from 'react';
import {CalendarRange,Copy,Check} from 'lucide-react';
import {amount,type Slot} from '../lib/model';
// Owner's monthly recovery report, by appointment date in Singapore time. Only completed services count as
// recovered revenue; paid-but-not-yet-done bookings are shown separately and never added to it.
const PLAN=2000;
export default function MonthReport({businessName,slots}:{businessName:string;slots:Slot[]}){
 const [copied,setCopied]=useState(false);
 const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
 const label=new Intl.DateTimeFormat('en-SG',{timeZone:'Asia/Singapore',month:'long',year:'numeric'}).format(new Date());
 const mine=slots.filter(s=>s.source==='business'&&s.date.startsWith(month));
 const done=mine.filter(s=>s.status==='completed'),paid=mine.filter(s=>s.status==='paid'),open=mine.filter(s=>['cancelled','released','holding'].includes(s.status));
 const recovered=done.reduce((a,s)=>a+s.price,0),upcoming=paid.reduce((a,s)=>a+s.price,0),atRisk=open.reduce((a,s)=>a+s.price,0);
 const multiple=recovered>=PLAN?Math.floor(recovered/PLAN):0;
 const text=`${businessName} · GhostSlot report for ${label}\n`+
  `Recovered (service completed): ${amount(recovered)} from ${done.length} refilled appointment${done.length===1?'':'s'}\n`+
  `Paid, not yet done: ${amount(upcoming)} (${paid.length})\n`+
  `Cancellations still open: ${open.length}${open.length?` (${amount(atRisk)})`:''}\n`+
  `GhostSlot plan: S$20/month${multiple?` · recovered ${multiple}× the plan's price`:''}\n`+
  `Test mode: Stripe test payments, no real money.`;
 async function copy(){try{await navigator.clipboard.writeText(text);setCopied(true);setTimeout(()=>setCopied(false),2000);}catch{setCopied(false);}}
 return <section className="plan-card month-report" aria-label={`Report for ${label}`}>
  <div className="plan-main">
   <span className="plan-kicker"><CalendarRange size={15}/>{label} report</span>
   <strong>{recovered>0?`${amount(recovered)} recovered this month${multiple?`, ${multiple}× your plan`:''}.`:mine.length?'No completed refills yet this month.':'Nothing to report yet this month.'}</strong>
   <p>{done.length} completed · {paid.length} paid, not yet done{paid.length?` (${amount(upcoming)})`:''} · {open.length} still open. Recovered counts only completed services.</p>
  </div>
  <div className="plan-actions">
   <button className="button secondary" onClick={copy} disabled={!mine.length}>{copied?<><Check size={15}/>Copied</>:<><Copy size={15}/>Copy report</>}</button>
   <small>Paste it into a message or your records.</small>
  </div>
 </section>;
}
