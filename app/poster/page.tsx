'use client';

import {useEffect,useMemo,useState} from 'react';
import {Ghost,Printer,Download,ArrowLeft} from 'lucide-react';
import qrcode from 'qrcode-generator';
import './poster.css';

type PosterData={business:{name:string;area:string};services:{id:string;name:string}[]};

// Printable A4 counter poster for a business's public waitlist link. Customers scan it at the front desk.
export default function PosterPage(){
 const [token,setToken]=useState(''),[data,setData]=useState<PosterData|null>(null),[error,setError]=useState('');
 useEffect(()=>{
  const t=new URLSearchParams(location.search).get('token')||'';setToken(t);
  if(!t){setError('This poster link is incomplete. Open it from your dashboard.');return;}
  fetch('/api/waitlist?token='+encodeURIComponent(t),{cache:'no-store'}).then(async r=>{const d=await r.json() as PosterData&{error?:string};if(!r.ok)throw new Error(d.error||'This waitlist is not available.');setData(d);}).catch(e=>setError(e instanceof Error?e.message:'Unable to load this waitlist.'));
 },[]);
 const url=token&&typeof window!=='undefined'?location.origin+'/waitlist?token='+encodeURIComponent(token):'';
 const svg=useMemo(()=>{
  if(!url)return '';
  const qr=qrcode(0,'M');qr.addData(url);qr.make();
  const n=qr.getModuleCount();let d='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))d+=`M${c},${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n+4} ${n+4}" shape-rendering="crispEdges" role="img" aria-label="QR code for the waitlist"><rect x="-2" y="-2" width="${n+4}" height="${n+4}" fill="#fff"/><path d="${d}" fill="#163a2d"/></svg>`;
 },[url]);
 function download(){const a=document.createElement('a');a.href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);a.download=(data?.business.name||'waitlist').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-waitlist-qr.svg';a.click();}
 if(error)return <main className="poster-shell"><p className="poster-error">{error}</p></main>;
 if(!data)return <main className="poster-shell"><p className="poster-error">Preparing your poster…</p></main>;
 const services=data.services.slice(0,4).map(s=>s.name);
 return <main className="poster-shell">
  <div className="poster-toolbar"><a href="/dashboard"><ArrowLeft size={16}/>Dashboard</a><span>Print on A4, or download the QR for your own design.</span><button onClick={download}><Download size={16}/>QR (SVG)</button><button className="primary" onClick={()=>window.print()}><Printer size={16}/>Print poster</button></div>
  <article className="poster">
   <header><span className="poster-brand"><Ghost size={22}/>{data.business.name}</span><span className="poster-area">{data.business.area}</span></header>
   <h1>Want an earlier appointment?</h1>
   <p className="poster-lead">Join our waitlist. When someone cancels, we’ll offer you the slot — only if it fits your day, time and budget.</p>
   <div className="poster-qr" dangerouslySetInnerHTML={{__html:svg}}/>
   <p className="poster-scan">Scan with your phone camera</p>
   <ol className="poster-steps"><li><b>1</b>Pick your service, days and budget</li><li><b>2</b>Get a private page for your offers</li><li><b>3</b>Claim the slot in one tap</li></ol>
   {services.length>0&&<p className="poster-services">{services.join(' · ')}</p>}
   <footer><span>Free to join · No spam · Leave any time</span><span>Powered by <b>ghostslot</b></span></footer>
  </article>
 </main>;
}
