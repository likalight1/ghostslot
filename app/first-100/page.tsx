'use client';

import {useEffect,useState} from 'react';
import {Ghost,Sparkles,Store,RefreshCw,ShieldCheck} from 'lucide-react';
import './first-100.css';

type Tracker={goal:number;mrr:number;pipeline:number;paying:number;trialing:number;cancelled:number;stripeOk:boolean;workspaces:number;recoveredForBusinesses:number;refills:number;updatedAt:number};
const sgd=(c:number)=>'S$'+(c/100).toLocaleString('en-SG',{minimumFractionDigits:0,maximumFractionDigits:2});

// Public "Your first S$100" tracker. GhostSlot revenue = S$20/month subscriptions read live from Stripe (test mode).
// Booking value refilled for businesses is shown separately: it is the businesses' money, not ours.
export default function FirstHundred(){
 const [data,setData]=useState<Tracker|null>(null),[error,setError]=useState('');
 useEffect(()=>{let alive=true;
  const load=()=>fetch('/api/first-100',{cache:'no-store'}).then(r=>r.json() as Promise<Tracker>).then(d=>{if(alive)setData(d);}).catch(()=>{if(alive)setError('Could not reach Stripe right now.');});
  load();const t=setInterval(load,30000);return()=>{alive=false;clearInterval(t);};
 },[]);
 const progress=data?Math.min(1,data.mrr/data.goal):0,committed=data?Math.min(1,(data.mrr+data.pipeline)/data.goal):0;
 const R=118,C=2*Math.PI*R;
 return <main className="f100">
  <div className="f100-grid" aria-hidden="true"/>
  <header className="f100-head"><a href="/"><Ghost size={24}/>ghostslot.</a><span><ShieldCheck size={15}/>Live from Stripe · test mode</span></header>
  <section className="f100-hero">
   <p className="f100-kicker"><Sparkles size={15}/>Hack the Halls · Your first S$100</p>
   <h1>Five salons. S$20 a month.<br/><em>Our first S$100.</em></h1>
   <div className="f100-ring">
    <svg viewBox="0 0 280 280" aria-hidden="true"><defs><linearGradient id="f100g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7cf2b0"/><stop offset="1" stopColor="#2fb8ff"/></linearGradient></defs>
     <circle cx="140" cy="140" r={R} className="f100-track"/>
     <circle cx="140" cy="140" r={R} className="f100-pipe" strokeDasharray={C} strokeDashoffset={C*(1-committed)}/>
     <circle cx="140" cy="140" r={R} className="f100-fill" stroke="url(#f100g)" strokeDasharray={C} strokeDashoffset={C*(1-progress)}/>
    </svg>
    <div className="f100-ring-text"><b>{data?sgd(data.mrr):'—'}</b><span>collected this month, of S$100</span>{data&&data.pipeline>0&&<small>+{sgd(data.pipeline)} signed up, not yet paid (free days or FOUNDER month)</small>}</div>
   </div>
   {error&&<p className="f100-error">{error}</p>}
  </section>
  <section className="f100-stats">
   <div><Store size={18}/><span>Paying businesses</span><b>{data?.paying??'—'}<i>/ 5</i></b></div>
   <div><RefreshCw size={18}/><span>On free trial</span><b>{data?.trialing??'—'}</b></div>
   <div><Sparkles size={18}/><span>Booking value refilled for businesses</span><b>{data?sgd(data.recoveredForBusinesses):'—'}</b><small>{data?.refills??0} completed refills · their money, not ours</small></div>
  </section>
  <p className="f100-foot">{data?.stripeOk?'Read live from Stripe Billing. Only invoices Stripe marked paid count; free days and 100%-off months count as S$0.':'Stripe status unavailable.'} Test mode: no real money moves; these are demo subscriptions, not paying customers. {data&&<>Updated {new Date(data.updatedAt).toLocaleTimeString('en-SG',{timeZone:'Asia/Singapore'})} SGT.</>}</p>
  <a className="f100-cta" href="/setup">Set up your business · 14 days free</a>
 </main>;
}
