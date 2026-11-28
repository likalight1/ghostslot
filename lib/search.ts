import { areas, categories, minutes, tomorrow, type Slot } from './model';

export type SearchFilters = { category:string; area:string; date:string; start:string; end:string; budget:number };
export const defaultFilters = ():SearchFilters => ({category:'All services',area:'Anywhere',date:tomorrow(),start:'00:00',end:'23:59',budget:50000});
const aliases:Record<string,string[]> = { Hair:['hair','haircut','barber','blowout','blow dry'], Nails:['nail','nails','manicure','pedicure','gel'], Massage:['massage','spa','relaxation'], Fitness:['fitness','pilates','reformer','workout','gym','yoga'] };
function parseTime(hour:string, minute:string|undefined, period:string|undefined){let h=Number(hour);if(period==='pm'&&h<12)h+=12;if(period==='am'&&h===12)h=0;if(h>23||Number(minute||0)>59)return null;return String(h).padStart(2,'0')+':'+(minute||'00');}
export function interpretSearch(query:string):{filters:SearchFilters;warnings:string[];recognized:boolean}{
 const q=query.toLowerCase(), filters=defaultFilters(),warnings:string[]=[];
 const category=categories.find(c=>aliases[c].some(term=>new RegExp('\\b'+term+'\\b').test(q)));
 if(category)filters.category=category;
 const area=areas.find(a=>q.includes(a.toLowerCase()));if(area)filters.area=area;
 const budget=q.match(/(?:under|below|up to|max(?:imum)?|budget)\s*(?:s?\$)?\s*(\d+(?:\.\d{1,2})?)/i)||q.match(/s?\$\s*(\d+(?:\.\d{1,2})?)/);
 if(budget)filters.budget=Math.round(Number(budget[1])*100);
 if(/\btoday\b|\btonight\b/.test(q))filters.date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const date=q.match(/\b(\d{4}-\d{2}-\d{2})\b/);if(date)filters.date=date[1];
 const after=q.match(/(?:after|from|at)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
 if(after){const value=parseTime(after[1],after[2],after[3]);if(value)filters.start=value;if(!after[3]&&Number(after[1])<13)warnings.push('Time interpreted using the 24-hour clock. Use “6pm” for the evening.');}
 const before=q.match(/(?:before|until|finish by|end by)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
 if(before){const value=parseTime(before[1],before[2],before[3]);if(value)filters.end=value;}
 if(/\bevening\b/.test(q)&&!after)filters.start='18:00';
 if(/\bweekend\b|\bmonday\b|\btuesday\b|\bwednesday\b|\bthursday\b|\bfriday\b|\bsaturday\b|\bsunday\b/.test(q))warnings.push('Choose the exact date below for a weekday or weekend request.');
 if(query.trim()&&!category)warnings.push('Choose a supported service below: hair, nails, massage or fitness.');
 if(!area&&/\bnear\b|\bin\b/.test(q))warnings.push('Check the area filter; this demo covers Tanjong Pagar, Bugis and Orchard.');
 return {filters,warnings,recognized:Boolean(category)};
}
export function searchMatches(slot:Slot,filters:SearchFilters){return (filters.category==='All services'||slot.category===filters.category)&&(filters.area==='Anywhere'||slot.area===filters.area)&&slot.date===filters.date&&slot.price<=filters.budget&&minutes(slot.time)>=minutes(filters.start)&&minutes(slot.time)+slot.duration<=minutes(filters.end);}
export function feedIsFresh(slot:Slot){return slot.source!=='booking_feed'||Boolean(slot.checked_at&&Date.now()-slot.checked_at<15*60000);}
export const photos:Record<string,string>={Hair:'/images/hair.jpg',Nails:'/images/nails.jpg',Massage:'/images/massage.jpg',Fitness:'/images/fitness.jpg'};
export const descriptions:Record<string,string>={Hair:'A fresh cut, a little reset. An independent studio with room for you.',Nails:'Make some time for the finishing touches. A relaxed neighborhood nail studio.',Massage:'A quiet room and an hour to yourself. A small wellness studio in the city.',Fitness:'Stretch, strengthen, and step away from your desk. A boutique movement studio.'};
export function sampleFeed(){return {version:1,slots:[
 {key:'common-ground-1830',business:'Common Ground',service:'Haircut & finish',category:'Hair',area:'Tanjong Pagar',date:tomorrow(),time:'18:30',duration:45,price:5500},
 {key:'still-house-1830',business:'Still House',service:'Relaxation massage',category:'Massage',area:'Orchard',date:tomorrow(),time:'18:30',duration:60,price:8500},
 {key:'sunday-studio-1900',business:'Sunday Studio',service:'Classic gel manicure',category:'Nails',area:'Tanjong Pagar',date:tomorrow(),time:'19:00',duration:60,price:7000},
 {key:'form-club-1930',business:'Form Club',service:'Reformer class · one place',category:'Fitness',area:'Bugis',date:tomorrow(),time:'19:30',duration:50,price:4000},
 ]};}
