import {Ghost} from 'lucide-react';
import './privacy.css';

export const metadata={title:'Privacy · GhostSlot',description:'What GhostSlot collects, why, how long it keeps it, and how to leave.'};

// Plain-language notice written against Singapore's PDPA (consent, purpose, notification, retention, access).
export default function Privacy(){
 return <main className="privacy">
  <header><a href="/"><Ghost size={24}/>ghostslot.</a></header>
  <article>
   <p className="privacy-kicker">Privacy notice · updated 2 December 2026</p>
   <h1>What we keep, and why.</h1>
   <p className="privacy-lead">GhostSlot helps appointment businesses offer cancelled slots to their own waitlist. This page covers customers who join a waitlist and businesses that use GhostSlot. This is a hackathon project running in Stripe test mode: no real payments are taken.</p>

   <h2>If you join a business’s waitlist</h2>
   <ul>
    <li><b>What we collect:</b> the name or alias you give, your email, the service, dates and times you are free, and your maximum budget. If you turn on alerts, we also keep your WhatsApp number (after you message us to pair it) or use your email for alerts.</li>
    <li><b>Why:</b> to match you to cancelled openings at that business, show offers on your private page, send the alerts you asked for, and email you your private link if you lose it. Nothing else. We never sell your data or use it for advertising.</li>
    <li><b>What the business sees:</b> your name or alias, your dates and times, and whether your budget fits their price. They do <b>not</b> see your exact budget, your email or your phone number. When you book, they see the booking under the name you gave.</li>
    <li><b>Alerts:</b> email and WhatsApp alerts are off unless you tick them. Every email has a stop link; reply STOP on WhatsApp to stop messages straight away.</li>
    <li><b>Payments:</b> handled by Stripe. GhostSlot never sees or stores your card or PayNow details. See <a href="https://stripe.com/privacy">Stripe’s privacy policy</a>.</li>
   </ul>

   <h2>How long we keep it</h2>
   <ul>
    <li>When you leave a waitlist, your name and email are erased from it at once.</li>
    <li>When the last date you asked for is more than 30 days past, your request is closed and your name and email are erased automatically.</li>
    <li>Booking records (service, time, amount, payment status) are kept so the business can account for and refund payments.</li>
   </ul>

   <h2>If you run a business on GhostSlot</h2>
   <ul>
    <li>We keep your business name, area, and optionally your address and phone (shown to customers only after they book) and a login email (never shown to customers).</li>
    <li>Billing for the S$20/month plan and payouts to your account are handled by Stripe Billing and Stripe Connect.</li>
    <li>You are responsible for only inviting customers who want to hear from you. GhostSlot collects each customer’s consent when they join.</li>
   </ul>

   <h2>Service providers</h2>
   <p>Cloudflare (hosting and database), Stripe (payments, billing, payouts), Resend (email alerts, if switched on) and Twilio or Meta (WhatsApp alerts, if switched on). They process data only to provide those services.</p>

   <h2>Your choices</h2>
   <p>You can leave a waitlist any time from your private page, which erases your name and email from it. To ask what we hold about you, or to have it corrected or deleted, open an issue at <a href="https://github.com/likalight1/ghostslot/issues">github.com/likalight1/ghostslot</a> (don’t post personal details there; we will reply and arrange a private channel).</p>
  </article>
 </main>;
}
