# GhostSlot — submission kit

## Project name

GhostSlot

## One line

Cancelled appointment. Recovered revenue.

## Description

GhostSlot helps appointment businesses (salons, studios, clinics) refill last-minute cancellations. The business adds its services and shares a waitlist signup link with its own customers. When a booking cancels, GhostSlot finds the waitlist customers who fit the exact service, area, time window and budget, then offers the opening to one person at a time. If they pass or the timer runs out, the next person is offered it automatically. The customer claims the slot by paying through Stripe Checkout; the slot is held during checkout and a second payment for the same slot is refused. The business sees the replacement booking, then the recovered revenue once the service is done.

Businesses pay a flat S$20 a month with no commission on their customers' payments; the dashboard has a working Stripe test-mode subscription for that plan. Five businesses would be our first S$100 a month. That price is our plan, not validated sales: we have no paying businesses yet. Payments run in Stripe test mode only.

Open the demo and press **Try the demo**: a guided, resettable walkthrough runs one cancellation through the real server, from cancellation to matching, offer, decline, Stripe test payment, confirmation and revenue, and lets you switch between the business dashboard and each customer's phone.

## Changes on 2 December 2026

- Stripe Checkout offers **PayNow** next to cards (verified live in the sandbox Checkout page). Offers open Checkout in one tap.
- Customer payments to a business's own Connect account carry an application fee equal to Stripe's card fee (3.4% + S$0.50), so GhostSlot does not lose money per booking. GhostSlot's commission is still S$0.
- 14 days free from signup, then offers require the S$20/month plan.
- An abandoned Checkout holds a waitlist slot for at most 8 minutes past the offer window.
- `/first-100` counts only invoices Stripe marked paid; FOUNDER and free days count as S$0.
- Waitlist sign-up requires an email (for link recovery), merges repeat sign-ups, rate-limits by IP and has a bot honeypot. Owners never see budgets or emails. `/privacy` notice; leaving or 30 days after the last date erases name and email.
- Two staff members can list openings at the same time. Owners can add an address and phone (shown to customers after booking) and sign in with emailed links (when email is on). Signed-out visitors get a sign-in screen instead of an auto-created sample salon.

### Later on 2 December 2026

- A payment that lands after its hold was lost (slow PayNow scan, two tabs) is refunded automatically, once, with the transfer reversed.
- Openings need 30 minutes' notice. Real businesses use 5, 10 or 15-minute offer windows, cut to 5 minutes inside two hours and 3 minutes inside 45 minutes. 20/60-second windows stay demo-only.
- A business's customer payments never fall back to the shared sample Connect account; they stay on the platform until the business finishes onboarding.
- Customers can ask to cancel a paid booking from their private page; the owner sees the flag, refunds, and re-offers the time in one click.
- Owners get an Instant Payouts button and a private, rotatable iCal feed of paid bookings.
- The cron tick endpoint now needs a shared secret. Security headers on every page; private pages are `noindex`. Countdown timers are announced to screen readers once a minute.
- Fixed a live bug: D1 caps `LIKE` patterns at 50 bytes, which had broken saving cancellations since the earlier release. A test now forbids bound `LIKE` patterns.
- GitHub Actions runs the type check and all four test suites on every push (`npm test`).
- The demo video's payment scene now shows the one-tap Checkout with PayNow.

### Final additions on 2 December 2026

- **Automatic price drop**: the owner picks a lowest price; GhostSlot steps the price down as the appointment nears and re-matches customers whose budget now fits.
- **Optional Cloudflare Turnstile** on waitlist sign-up (off until keys are set; honeypot and rate limits always on).
- **Salon-to-salon referral link** with a joined count on the dashboard.
- Dashboards load at most the newest 300 openings and 500 requests; a redacted 7-day server error log (`node scripts/recent-errors.mjs`).
- Offer page states the cancellation and no-show policy; delivery panel no longer describes the old GitHub schedule as the main timer.
- `npm run smoke` runs read-only checks against the live site; [docs/ON-STAGE.md](docs/ON-STAGE.md) is a run-sheet for a live demo on a judge's phone.

## Changes on 3 December 2026

- Email offer alerts are live through Resend.
- WhatsApp: Twilio connected; pairing works without a webhook by reading Twilio's message log. Offer delivery is blocked by the trial sandbox's template-only rule (see the table).
- Fixed: WhatsApp sends used `fetch(..., {redirect:'error'})`, which Cloudflare Workers reject, so every send failed before reaching the provider. Now `redirect:'manual'`, with a test.
- Landing page "What works today" table brought up to date.
- Demo video re-rendered with the newer features.

## Submission links

- Demo URL: https://getghostslot.pages.dev/ (the submitted `/demo` path shows the same page)
- Video URL: **paste the YouTube link of the 3 December video here** (unlisted).
- GitHub repository URL: https://github.com/likalight1/ghostslot

## What works today, and what does not yet

| Part | Status |
|---|---|
| Guided demo on the entrance page (`/`) | Working. Uses the real API on a sample salon; resettable. |
| Matching and one-at-a-time offers, decline and timeout | Working; covered by `scripts/test-server.mjs`. |
| Stripe Checkout (sandbox), signed webhooks, return verification | Working in the Stripe sandbox. Verified on 1 Dec 2026 in the dedicated GhostSlot sandbox with test card 4242: the guided demo paid through Stripe Checkout, Stripe's signed `checkout.session.completed` webhook was delivered with HTTP 200, and the booking went paid, then completed. |
| Double-booking protection | Working. The guided demo's "Try to book it again" gets HTTP 409 from the server. |
| Business onboarding: `/setup` → services → waitlist link → cancellation → dashboard (`/dashboard`) | Working. Covered by offline tests. |
| Email offer alerts (Resend) | Working live. Verified 3 Dec 2026: a real cancellation at Lumière sent the offer email through Resend (`sent`). Until a domain is verified in Resend, its shared sender only reaches the account owner's address. |
| WhatsApp alerts | Partly. Connected to Twilio on 3 Dec 2026, and a real phone joined the sandbox and paired with its waitlist request (Twilio's new trial sandbox has no inbound webhook setting, so GhostSlot now finds the pairing message in Twilio's message log). Offer messages were refused with Twilio error 21654: the trial sandbox only sends Twilio's own pre-approved Content templates. Delivery needs an approved template (`WHATSAPP_TWILIO_CONTENT_SID`) on an upgraded account. |
| Offers advancing with no page open | Working. A Cloudflare cron Worker (`ghostslot-cron`) runs every minute and calls the site's throttled tick; verified on 1 Dec 2026 from the live database's last-run time. Open pages also advance offers. The older GitHub Actions job is now only a backup. |
| GhostSlot's own S$20/month plan | Working in Stripe test mode (Stripe Billing subscription via Checkout). Verified 1 Dec 2026: subscribe, confirm on return, cancel. Every business gets 14 days free from signup with no card; after that, starting offers requires the plan (HTTP 402 otherwise). |
| Stripe Connect: each business gets paid directly | Built and tested offline (`scripts/test-server.mjs`): per-business Express account, Stripe-hosted onboarding link, status check and `account.updated` webhook, destination charges with no platform fee, transfer reversal on refund. Live check on 1 Dec 2026: "Set up payouts" created a connected account in the GhostSlot sandbox and returned Stripe's onboarding link. Lumière's onboarding link was reopened on 3 Dec 2026 for the owner to finish in Stripe's test flow. |
| Flexible waitlist days | Working. Customers pick one day or "any day in a range" (up to 14 days); matching and the "why not offered" list use the range. Covered by `scripts/test-server.mjs`. |
| Monthly owner report | Working. Dashboard card for the current month: completed (recovered) revenue kept separate from paid-not-yet-done bookings and open cancellations, compared with the S$20 plan, with a "Copy report" button. |
| Add to calendar | Working. After booking, the customer can download an `.ics` calendar file (Singapore time). This is not calendar sync: the business calendar is not read or changed. |
| Live payments, payouts, live subscription billing | Not switched on. |
| Paying businesses | None yet. |

Payments now run in a dedicated Stripe account, **GhostSlot** (sandbox "GhostSlot sandbox"), created 1 Dec 2026 under the team's own Stripe login, so it does not expire like an unclaimed sandbox. The simulated payment path keeps the demo working either way and is labelled as simulated.

## Two-minute pitch (live presentation)

Open `/` in one tab. Press Restart in the demo before going on stage. Keep a recording ready in case of Wi-Fi trouble.

**0:00–0:15 · The problem.** [Hero on screen]
"A client cancels their 6pm appointment an hour before. For a small salon that is S$80 of chair time gone, unless the owner stops working and messages people one by one. Most don't. The slot just stays empty."

**0:15–0:30 · What we built.** [Click *Try the demo*]
"GhostSlot refills it for them. The salon shares a waitlist link with its own customers. When something cancels, GhostSlot does the chasing."

**0:30–0:50 · Matching.** [Find who can take it]
"Five customers want nails. Only two can actually take this slot: one is busy until 6:30, one's budget is too low, one's across town. Nobody gets an offer they can't use."

**0:50–1:10 · Sequential offer.** [Send the first offer → Customer view → Jamie passes]
"Jamie gets first refusal. Here's Jamie's phone. Jamie says no thanks, and without the owner doing anything, it moves to Maya."

**1:10–1:30 · Stripe.** [Pay with Stripe test card, or *Simulate the payment* if the network is slow]
"Maya pays through Stripe Checkout. This is a real Stripe sandbox payment. The slot is held while she pays."

**1:30–1:45 · No double booking.** [Try to book it again as Jamie]
"What if two people try to pay? The server refuses the second payment. One slot, one booking."

**1:45–2:00 · Money and our first S$100.** [Mark the appointment done → result; optionally flash a business dashboard with "Plan active"]
"The owner marks it done: S$80 recovered, zero messages typed. And this is how a business pays us: a S$20 monthly Stripe subscription, no commission, so one refill covers four months. Five salons is our first S$100. We haven't sold it yet. Our next step is signing those five."

### Numbers to have ready (vendor and press sources, so treat as directional)

- Salons lose about **7% of monthly revenue** to cancellations, and **62% of cancellations come with less than 24 hours' notice** (Fresha UK salon survey, December 2025).
- Automated outreach fills a slot in about **12 minutes, versus 45+ minutes** by hand; mature waitlist programmes reach **50–70% fill rates** (booking-software vendor reports).
- Singapore's consumer association **CASE** reported about **S$1.9M lost to beauty-package prepayments** in the first half of 2026. GhostSlot's angle: **pay per slot, not per package**. The customer pays only for one appointment they've chosen, at the moment they claim it.
- Our honest position: **S$0 revenue so far, test mode only.** One refill (S$80) is four months of the S$20 plan, and five salons on the plan is the first S$100 a month.

Live on-stage version with a judge's phone: see [docs/ON-STAGE.md](docs/ON-STAGE.md).

## Video (about 2 minutes)

Remotion source in `video/` (outside this repo); rendered 3 December 2026 with a new "New this week" scene (automatic price drop, email offers, Instant Payouts, calendar feed, cancel requests, referrals). The homepage plays a compressed copy (`public/GhostSlot-demo.mp4`). Upload the full-quality render to YouTube as unlisted and check it plays in a signed-out window.

## Questions to prepare for

**Where do customers come from?** The business's own customers, through its own waitlist link. GhostSlot is not a marketplace.

**Doesn't this exist?** Partly. [Fresha has automated waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates) and [Fill The Chair markets cancellation broadcasts](https://fillthechair.com/). Our bet is a focused add-on for businesses that don't want to switch booking systems: one offer at a time, payment claims the slot. Whether that is enough to win customers is unproven.

**Why payment instead of a reply?** Replies are not commitments. Payment is, and it prevents two people turning up for one slot.

**What is the first S$100?** Five subscriptions at S$20 a month. Recovered booking value belongs to the business; it is not our revenue.

**What is Deposit Rescue?** An optional, separate sample flow (customer shares a replacement link; original deposit refunded after the replacement is completed). Not needed for the main product.

## Final checks before submitting

- Deploy this version and confirm `/`, `/demo`, `/setup`, `/dashboard` load signed out.
- Run the guided demo on the deployed site once with Stripe and once with simulation.
- Claim the Stripe sandbox, or confirm its expiry date.
- Optional: add `RESEND_API_KEY` and `EMAIL_FROM` (verified domain) as secrets, apply migration 0009, join a business waitlist with your own email and confirm one offer email arrives before claiming email alerts work.
- Record and upload the video; test the link signed out.
- Never show the owner restore link or private customer links on screen.
