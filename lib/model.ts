export type RescueStatus = 'setup_pending'|'setup_failed'|'held'|'refund_pending'|'refunded'|'refund_failed';
export type DepositRescue = {deposit:number;mode:'stripe_test'|'simulation';status:RescueStatus;customerToken:string;refundStatus:'not_requested'|'pending'|'succeeded'|'failed'};
export type NotificationState={status:'pending'|'sending'|'accepted'|'sent'|'delivered'|'read'|'failed'|'unknown'|'cancelled';errorCode?:string};
export type AutoOffer = {notification?:NotificationState|null;id:string;name:string;status:'queued'|'offered'|'expired'|'declined'|'claimed'|'closed';token:string;expiresAt:number|null;reason:string|null};
export type Automation = {status:'running'|'paused'|'filled'|'exhausted'|'stopped';windowSeconds:number;offers:AutoOffer[];eligibleCount:number};
export type BusinessService={id:string;name:string;category:string;duration:number;price:number;active:boolean};
export type BusinessProfile={name:string;area:string;waitlistToken:string};
export type Slot = {share_token?:string|null;rescue?:DepositRescue|null;automation?:Automation|null;service_id?:string|null;id:string;demo:string;business:string;service:string;category:string;area:string;date:string;time:string;duration:number;price:number;original:number;status:string;customer:string|null;hold:string|null;hold_until:number|null;checkout:string|null;payment:string|null;mode:string|null;refund:string|null;connected:number;source:string;source_key:string|null;checked_at:number|null};
export type Want = {id:string;demo:string;name:string;category:string;area:string;date:string;start:string;end:string;budget:number;date_to?:string|null;vip?:number|boolean;service_id?:string|null;consent_at?:number|null;active?:number|boolean;customer_token?:string|null;budgetFits?:boolean};
export const categories = ['Hair','Nails','Massage','Fitness'];
export const serviceCategories = [...categories,'Tutoring','Photography','Other'];
export const areas = ['Tanjong Pagar','Bugis','Orchard'];
export const amount=(cents:number)=>'S$'+new Intl.NumberFormat('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100);
// Proposed S$20/month business plan; no commission on replacement bookings.
export const fee=(_cents:number)=>0;
export const minutes=(t:string)=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
// A waitlist request covers one day, or every day from date to date_to (inclusive).
export const onDays=(date:string,want:{date:string;date_to?:string|null})=>date>=want.date&&date<=(want.date_to||want.date);
export const daysLabel=(want:{date:string;date_to?:string|null})=>want.date_to&&want.date_to!==want.date?dateLabel(want.date)+' – '+dateLabel(want.date_to):dateLabel(want.date);
export function matches(slot:Slot,want:Want){if(want.active===0||want.active===false)return false;if(slot.source==='business'&&(!slot.service_id||slot.service_id!==want.service_id||!want.consent_at||slot.demo!==want.demo))return false;return slot.category===want.category&&slot.area===want.area&&onDays(slot.date,want)&&slot.price<=want.budget&&minutes(slot.time)>=minutes(want.start)&&minutes(slot.time)+slot.duration<=minutes(want.end);}
// Plain-language reason a waitlist request does not fit an opening, or null when it fits.
export function whyNot(slot:Slot,want:Want):string|null{
 if(want.active===0||want.active===false)return 'Left the waitlist';
 if(slot.source==='business'&&(!slot.service_id||slot.service_id!==want.service_id))return 'Wants a different service';
 if(slot.category!==want.category)return 'Wants a different service';
 if(slot.source==='business'&&!want.consent_at)return 'No waitlist consent';
 if(!onDays(slot.date,want))return want.date_to&&want.date_to!==want.date?'Wants '+dateLabel(want.date)+' – '+dateLabel(want.date_to):'Wants a different day';
 if(slot.area!==want.area)return 'Wants a different area';
 if(minutes(slot.time)<minutes(want.start)||minutes(slot.time)+slot.duration>minutes(want.end))return 'Only free '+want.start+'–'+want.end;
 if(slot.price>want.budget)return 'Budget up to S$'+(want.budget/100).toFixed(0);
 return matches(slot,want)?null:'Does not fit this opening';
}
// iCalendar file for a booked appointment (Singapore time), so customers can add it to any calendar app.
export function icsFor(slot:{business:string;service:string;area:string;date:string;time:string;duration:number}){
 const start=new Date(slot.date+'T'+slot.time+':00+08:00'),end=new Date(start.getTime()+slot.duration*60000);
 const stamp=(d:Date)=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const esc=(s:string)=>s.replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,' ');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//GhostSlot//Booking//EN','BEGIN:VEVENT',`UID:${stamp(start)}-${esc(slot.service).replace(/\W/g,'')}@ghostslot`,`DTSTAMP:${stamp(new Date())}`,`DTSTART:${stamp(start)}`,`DTEND:${stamp(end)}`,`SUMMARY:${esc(slot.service+' at '+slot.business)}`,`LOCATION:${esc(slot.area)}`,'DESCRIPTION:Booked through GhostSlot.','END:VEVENT','END:VCALENDAR'].join('\r\n');
}
export function countdown(seconds:number){const m=Math.floor(seconds/60),s=seconds%60;return m?m+':'+String(s).padStart(2,'0'):s+'s';}
export function tomorrow(){return new Date(Date.now()+32*3600000).toISOString().slice(0,10);}
export function dateLabel(date:string){return new Intl.DateTimeFormat('en-SG',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Singapore'}).format(new Date(date+'T12:00:00+08:00'));}
export const sampleSlots=[
 {business:'Sunday Studio',service:'Classic gel manicure',category:'Nails',area:'Tanjong Pagar',time:'18:00',duration:60,price:8000},
 {business:'Common Ground',service:'Haircut & finish',category:'Hair',area:'Tanjong Pagar',time:'17:30',duration:45,price:6000},
 {business:'Still House',service:'Relaxation massage',category:'Massage',area:'Orchard',time:'19:00',duration:60,price:10000},
 {business:'Form Club',service:'Reformer class · one place',category:'Fitness',area:'Bugis',time:'18:30',duration:50,price:4500},
];
export function summary(slots:Slot[]){const done=slots.filter(x=>x.status==='completed');return {recovered:done.reduce((a,x)=>a+x.price,0),fees:done.reduce((a,x)=>a+fee(x.price),0),completed:done.length,upcoming:slots.filter(x=>x.status==='paid').reduce((a,x)=>a+x.price,0),atRisk:slots.filter(x=>['cancelled','released','holding'].includes(x.status)).reduce((a,x)=>a+x.price,0)};}
