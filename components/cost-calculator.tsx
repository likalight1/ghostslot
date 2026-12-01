'use client';
import {useState} from 'react';
const sgd=(n:number)=>'S$'+Math.round(n).toLocaleString('en-SG');
export default function CostCalculator(){
 const [count,setCount]=useState(3),[price,setPrice]=useState(80);
 const monthly=count*price*52/12;
 const covers=price>0?Math.floor(price/20):0;
 return <div className="cc">
  <div className="cc-inputs">
   <label><span>Last-minute cancellations a week</span><input type="range" min={0} max={20} value={count} onChange={e=>setCount(Number(e.target.value))}/><b>{count}</b></label>
   <label><span>Average appointment price</span><input type="range" min={20} max={300} step={5} value={price} onChange={e=>setPrice(Number(e.target.value))}/><b>{sgd(price)}</b></label>
  </div>
  <div className="cc-out" aria-live="polite">
   <div><span>Empty chair time each month</span><strong>{sgd(monthly)}</strong></div>
   <div><span>GhostSlot each month</span><strong>S$20</strong></div>
   <p>{covers>=1?<>Refill <b>one</b> {sgd(price)} appointment a month and the plan has paid for itself {covers>1?`${covers} times over`:'once'}.</>:'At this price, one refill covers part of the plan.'}</p>
   <small>Your numbers, not a forecast. How many openings get refilled depends on your waitlist.</small>
  </div>
 </div>;
}
