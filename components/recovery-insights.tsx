'use client';
import {Activity,Timer,UserX,Hourglass} from 'lucide-react';
import './recovery-insights.css';

export type Insights={openings:number;offersSent:number;declined:number;expired:number;claimed:number;filled:number;completed:number;refunded:number;medianFillMs:number|null};

const pct=(n:number,d:number)=>d?Math.round(n/d*100):0;
function duration(ms:number){const m=Math.round(ms/60000);if(m<1)return 'under 1 min';if(m<60)return m+' min';const h=Math.floor(m/60);return h+' h '+(m%60)+' min';}

// Owner-facing funnel: how many cancellations GhostSlot turned back into paid and completed appointments.
export default function RecoveryInsights({insights}:{insights:Insights|undefined}){
 if(!insights||!insights.openings)return null;
 const rows=[
  {label:'Cancellations entered',value:insights.openings,of:insights.openings},
  {label:'Refilled and paid',value:insights.filled+insights.refunded,of:insights.openings,hint:insights.refunded?`${insights.refunded} later refunded`:undefined},
  {label:'Service completed',value:insights.completed,of:insights.openings},
 ];
 const fillRate=pct(insights.filled,insights.openings);
 return <section className="insights" aria-label="Recovery insights">
  <header><span className="insights-kicker"><Activity size={15}/>Recovery insights</span><strong>{fillRate}% of cancellations refilled</strong><p>Every opening is offered one customer at a time, so you can see exactly where each one went.</p></header>
  <div className="insights-funnel">{rows.map(r=><div key={r.label} className="insights-row"><div className="insights-label"><span>{r.label}</span><b>{r.value}</b></div><div className="insights-bar"><i style={{width:Math.max(r.value?6:0,pct(r.value,r.of))+'%'}}/></div>{r.hint&&<small>{r.hint}</small>}</div>)}</div>
  <div className="insights-tiles">
   <div><Timer size={17}/><span>Median time to fill</span><b>{insights.medianFillMs===null?'—':duration(insights.medianFillMs)}</b></div>
   <div><Hourglass size={17}/><span>Offers sent</span><b>{insights.offersSent}</b></div>
   <div><UserX size={17}/><span>Passed · timed out</span><b>{insights.declined} · {insights.expired}</b></div>
  </div>
 </section>;
}
