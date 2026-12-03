import Link from 'next/link';
import {Ghost,ArrowRight,Check,Minus,Code,PlayCircle,Store,ListChecks,Link2,CalendarX2} from 'lucide-react';
import GuidedDemo,{StartDemoButton} from '../components/guided-demo';
import CostCalculator from '../components/cost-calculator';
import './home.css';

const status:[string,'yes'|'part'|'no',string][]=[
 ['Matching and one-at-a-time offers','yes','Exact service, date, time window and budget. Decline or timeout moves to the next customer.'],
 ['Stripe Checkout and signed webhooks','yes','Card or PayNow in Stripe Checkout. The slot is held during checkout, and a second payment for the same slot is refused.'],
 ['Payouts to the salon','yes','Stripe Connect Express. Customer payments go to the salon’s own account; refunds reverse the transfer; Instant Payouts on request.'],
 ['Your own business, services and waitlist link','yes','Create a workspace, add services, share the signup link, enter cancellations.'],
 ['WhatsApp offer alerts','part','Connected to Twilio and customers pair their number live. Twilio’s trial sandbox only sends its own pre-approved templates, so offer messages need an approved template before they are delivered.'],
 ['Email offer alerts','yes','Live through Resend, with opt-in, an unsubscribe link, retries and a daily cap.'],
 ['Automatic price drop','yes','The price steps down as the appointment nears, never below the owner’s floor, and re-matches customers whose budget now fits.'],
 ['Offers moving on with nobody watching','yes','A Cloudflare cron Worker moves offers on every minute, even with every page closed.'],
 ['Live-mode money','no','Not switched on. Payments, payouts and the S$20 subscription all run in Stripe test mode.'],
];

export default function Home(){
 return <div className="hm">
  <a className="hm-skip" href="#try">Skip to the demo</a>
  <header className="hm-nav"><div className="hm-wrap hm-nav-in">
   <Link href="/" className="hm-brand"><span><Ghost size={20}/></span>ghostslot</Link>
   <nav aria-label="Main"><a href="#try">Demo</a><a href="#why">Why pay</a><a href="#first-100">First S$100</a><Link href="/setup">For businesses</Link></nav>
   <StartDemoButton className="hm-btn primary sm">Try the demo</StartDemoButton>
  </div></header>

  <main>
   <section className="hm-hero"><div className="hm-wrap hm-hero-in">
    <div className="hm-hero-copy" data-enter>
     <p className="hm-eyebrow">For salons, studios and clinics that run on appointments</p>
     <h1>Cancelled appointment. <span>Recovered revenue.</span></h1>
     <p className="hm-lede">When a booking cancels, GhostSlot offers the opening to your waitlist one customer at a time, takes payment through Stripe, and shows you the money that came back.</p>
     <div className="hm-cta"><StartDemoButton className="hm-btn primary">Try the demo<ArrowRight size={18}/></StartDemoButton><Link className="hm-btn secondary" href="/setup">Set up your business</Link></div>
     <p className="hm-fact"><b>S$20 a month, no commission.</b> Stripe’s card fee is passed through at cost. One refilled S$80 appointment covers the plan four times over.</p>
    </div>
    <div className="hm-hero-ui" data-enter aria-label="Example of a refilled opening">
     <div className="hm-ui-bar"><span/><span/><span/><b>Sunday Studio · today</b><em>Sample</em></div>
     <div className="hm-ui-slot"><div><small>Tomorrow · 18:00 · 60 min</small><strong>Classic gel manicure</strong></div><b>S$80</b></div>
     <ol className="hm-ui-feed">
      <li className="bad"><CalendarX2 size={16}/><span><b>Client cancelled</b>Opening added to GhostSlot</span><time>17:02</time></li>
      <li><ListChecks size={16}/><span><b>2 waitlist matches</b>Same service, free, within budget</span><time>17:02</time></li>
      <li className="dim"><Minus size={16}/><span><b>Jamie passed</b>Offer moved on by itself</span><time>17:03</time></li>
      <li><Check size={16}/><span><b>Maya paid S$80</b>Stripe test payment · other offers closed</span><time>17:04</time></li>
      <li className="good"><Check size={16}/><span><b>S$80 recovered</b>Service completed</span><time>18:55</time></li>
     </ol>
    </div>
   </div></section>

   <section id="try" className="hm-demo"><div className="hm-wrap">
    <div className="hm-head"><h2>Refill one cancellation yourself.</h2><p>Switch between the salon’s dashboard and each customer’s phone at any step. The sample salon and customers are made up; the matching, offers and payments are the real product.</p></div>
    <GuidedDemo/>
   </div></section>

   <section id="why" className="hm-why"><div className="hm-wrap hm-split">
    <div>
     <h2>An empty chair is money you already lost.</h2>
     <p>A late cancellation leaves time the business cannot sell twice. Filling it today means messaging regulars between clients, waiting for replies, and sorting out who said yes first.</p>
     <ul className="hm-points">
      <li><Check size={18}/><span><b>No chasing.</b> Offers go out in order and move on by themselves.</span></li>
      <li><Check size={18}/><span><b>One opening, one payment.</b> The first payment claims the slot and a second one is refused. (Keep your own calendar in sync; calendar connections are next.)</span></li>
      <li><Check size={18}/><span><b>No guessing.</b> The dashboard separates paid bookings from completed revenue.</span></li>
     </ul>
    </div>
    <CostCalculator/>
   </div></section>

   <section id="first-100" className="hm-hundred"><div className="hm-wrap hm-split">
    <div>
     <h2>Our first S$100: five businesses at S$20 a month.</h2>
     <p>Businesses pay a flat subscription. Their customers’ money goes to them, with no GhostSlot commission. We will start with independent nail, hair and massage studios in Singapore that already keep a waitlist on WhatsApp, and offer each a free first month to see whether refills cover the fee.</p>
     <p className="hm-honest">This is our pricing plan. We have no paying businesses yet.</p>
    </div>
    <div className="hm-five" aria-label="Five businesses times S$20 equals S$100 a month">
     {['Nail studio','Hair salon','Massage','Brow bar','Pilates'].map((b,i)=><div key={b} style={{['--i' as string]:i}}><Store size={18}/><span>{b}</span><b>S$20</b></div>)}
     <div className="hm-five-total"><span>Every month</span><strong>S$100</strong></div>
    </div>
   </div></section>

   <section className="hm-setup"><div className="hm-wrap hm-split">
    <div>
     <h2>Use it with your own business today.</h2>
     <p>Your workspace starts empty. No sample data, no app for customers to install.</p>
     <div className="hm-cta"><Link className="hm-btn primary" href="/setup">Set up your business<ArrowRight size={18}/></Link><Link className="hm-btn secondary" href="/dashboard">Open the dashboard</Link></div>
    </div>
    <ol className="hm-steps">
     <li><span>1</span><div><b>Add your business and services</b>Name, area, each service’s length and price.</div></li>
     <li><span>2</span><div><b>Share your waitlist link</b><Link2 size={14}/> Customers pick a service, a time window and a budget.</div></li>
     <li><span>3</span><div><b>Enter a cancellation</b>GhostSlot finds who fits and starts offering.</div></li>
     <li><span>4</span><div><b>See the replacement</b>Paid booking, then completed revenue.</div></li>
    </ol>
   </div></section>

   <section className="hm-status"><div className="hm-wrap">
    <div className="hm-head"><h2>What works today.</h2><p>Built for Hack the Halls. We would rather show you the edges than hide them.</p></div>
    <div className="hm-table">{status.map(([what,level,detail])=><div key={what} className={'hm-row '+level}><span className="hm-dot">{level==='yes'?<Check size={15}/>:<Minus size={15}/>}</span><b>{what}</b><em>{level==='yes'?'Working':level==='part'?'Partly':'Not yet'}</em><p>{detail}</p></div>)}</div>
   </div></section>
  </main>

  <footer className="hm-foot"><div className="hm-wrap hm-foot-in">
   <span className="hm-brand small"><span><Ghost size={16}/></span>ghostslot</span>
   <nav aria-label="Footer"><a href="https://github.com/likalight1/ghostslot" target="_blank" rel="noreferrer"><Code size={15}/>Source on GitHub</a><a href="/GhostSlot-demo.mp4"><PlayCircle size={15}/>Demo video (2 min)</a><a href="/DepositRescue-demo.mp4">Optional: Deposit Rescue</a><Link href="/dashboard">Dashboard</Link></nav>
   <small>Hack the Halls · Your First S$100. Stripe test mode only; no real money moves.</small>
  </div> <a href="/privacy">Privacy</a></footer>
 </div>;
}
