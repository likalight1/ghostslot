'use client';
import {useState,type FormEvent} from 'react';
import {MapPin,CalendarPlus} from 'lucide-react';

type Props={referral?:{code:string;joined:number}|null;area:string;address?:string|null;phone?:string|null;ownerEmail?:string|null;emailLogin?:boolean;busy:boolean;onSave:(body:Record<string,string>)=>Promise<unknown>;onCalendar?:()=>Promise<unknown>};

// Where customers go after booking, and the owner's private login email. Address and phone are shown to a
// customer only once they have paid; the email is never shown to customers.
export default function BusinessDetails(p:Props){
 const [open,setOpen]=useState(false),[calendar,setCalendar]=useState('');
 async function calendarLink(){const r=await p.onCalendar?.() as {calendarUrl?:string}|undefined|false;if(r&&r.calendarUrl)setCalendar(r.calendarUrl);}
 async function save(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);await p.onSave({area:String(f.get('area')||''),address:String(f.get('address')||''),phone:String(f.get('phone')||''),ownerEmail:String(f.get('ownerEmail')||'')});setOpen(false);}
 return <section className="plan-card details-card" aria-label="Business details">
  <div className="plan-main"><span className="plan-kicker"><MapPin size={15}/>Business details</span>
   <strong>{p.address||p.area}</strong>
   <p>{p.phone?`Customers who book can call ${p.phone}.`:'Add an address and phone so booked customers know where to go and how to reach you.'} {p.ownerEmail?`Login links go to ${p.ownerEmail}.`:p.emailLogin?'Add your email to sign in with a link if you lose your access key.':''}</p>
  </div>
  {open?<form className="details-form" onSubmit={save}>
   <label>Area<input name="area" defaultValue={p.area} required maxLength={80}/></label>
   <label>Street address<input name="address" defaultValue={p.address||''} maxLength={160} placeholder="55 Tiong Bahru Rd, #01-12"/></label>
   <label>Phone for customers<input name="phone" defaultValue={p.phone||''} maxLength={20} inputMode="tel" placeholder="+65 6123 4567"/></label>
   <label>Your email for login links<input name="ownerEmail" type="email" defaultValue={p.ownerEmail||''} maxLength={254}/></label>
   <button className="button primary" disabled={p.busy}>Save details</button>
  </form>:<div className="plan-actions"><button className="button secondary" onClick={()=>setOpen(true)}>{p.address||p.phone?'Edit details':'Add address and phone'}</button>{p.onCalendar&&<button className="button text-button" disabled={p.busy} onClick={calendarLink}><CalendarPlus size={15}/>{calendar?'New calendar address':'Add bookings to my calendar'}</button>}</div>}
  {p.referral&&<div className="calendar-link"><label>Know another salon? Share GhostSlot with them<input readOnly value={(typeof location!=='undefined'?location.origin:'https://getghostslot.pages.dev')+'/setup?ref='+p.referral.code} onFocus={e=>e.currentTarget.select()}/></label><p>{p.referral.joined?`${p.referral.joined} business${p.referral.joined===1?'':'es'} joined with your link.`:'Nobody has joined with your link yet.'}</p></div>}
  {calendar&&<div className="calendar-link"><label>Private calendar address (subscribe in Google, Apple or Outlook Calendar)<input readOnly value={calendar} onFocus={e=>e.currentTarget.select()}/></label><p>Paid and completed GhostSlot bookings appear there. Anyone with this address can see them; make a new one to turn it off.</p></div>}
 </section>;
}
