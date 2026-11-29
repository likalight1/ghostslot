# GhostSlot — submission kit

## Project name

GhostSlot

## Description · what does it do?

Refill the slot. Skip the chasing. GhostSlot helps appointment businesses recover cancellations from their existing waitlist. It matches requests by service, area, date, time window and budget, offers the opening to one customer at a time, and advances after a decline or expiry. When a customer pays through Stripe sandbox Checkout, the sequence stops; service completion records recovered booking value. Try the S$80 example: decline the first offer, let the next customer pay, then complete the service. Matching and booking state run on the server; messaging uses a simulated inbox and demo timing advances on state checks. No real contacts are messaged. Businesses are the proposed payers at S$20/month, with no GhostSlot booking commission: five subscriptions would earn our first S$100. Pricing is unvalidated. Appointments, waitlist requests and payments are fictional/test data. Deposit Rescue is separate and optional.

## Submission links

- Demo URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo
- Try automatic refill: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/?tour=1
- Video URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4
- GitHub repository URL: https://github.com/likalight1/ghostslot

**Video: Automatic refill walkthrough, approximately 100 seconds.** It shows a decline, automatic handoff to the next eligible customer, genuine Stripe test Checkout and completed replacement value. Delivery is explicitly simulated. YouTube gets a playable gallery preview under the supplied rules; public/unlisted YouTube is useful, but not mandatory. Test final links signed out.

## Two-minute presentation

**0:00–0:20 — [Show the cancelled S$80 appointment.]**

“An S$80 appointment cancels. The business has a waitlist, but someone still has to find the right person, message them, wait, follow up, and check payment. GhostSlot refills the slot without making the owner chase every reply.”

**0:20–0:40 — [Start matching; show eligible requests and first offer.]**

“We match service, area, date, available time and budget. One eligible customer gets an offer. These are fictional, opted-in demo requests. The preview inbox simulates delivery; actual WhatsApp and email are not connected.”

**0:40–1:00 — [Decline first offer; show the next.]**

“The first customer declines. GhostSlot advances to the next suitable request. An expired offer does the same on the next state check. Our demo uses 20 seconds. There is one active offer, and Checkout pauses the sequence.”

**1:00–1:25 — [Open next offer; show Stripe payment and confirmation.]**

“The next customer pays S$80 through genuine Stripe sandbox Checkout. No real money moves. Verified payment stops the campaign and confirms the booking. The next customer cannot buy the same opening.”

Use a clearly identified recording if card entry or latency threatens the time limit. If showing simulation, explicitly call it simulated.

**1:25–1:40 — [Mark service complete; show S$80.]**

“The business marks the service complete. GhostSlot records S$80 recovered booking value before processing and service costs. We can see the path from cancellation to completed replacement.”

**1:40–2:00 — [Show price and first-customer plan.]**

“Our first customers are independent businesses still doing this manually. We propose S$20 per month, with no booking commission. Five subscriptions gets us our first S$100. Existing automatic waitlists are real competition; pilots must prove we save enough work to be worth paying for.”

## What works, and what remains a prototype?

- Server rules match the five request constraints. Declines and expiry progress a sequential campaign; only one offer is active.
- Timing is read-driven: the server advances expired offers when the app polls or a public offer is read. No background worker progresses unattended campaigns.
- Messages are simulated inbox previews. Actual WhatsApp/email delivery, contact import, consent collection and delivery tracking are not connected. Demo opt-in is fixture data, not genuine consent.
- Atomic booking holds, Stripe test Checkout, amount/currency/metadata validation and signed webhooks connect payment to booking state. Checkout pauses progression; paid status stops further offers.
- Earlier ordinary and optional Deposit Rescue flows passed public Stripe tests. The newly added automatic campaign requires separate hosted checks; previous payment proof does not establish its new behavior.
- Calendar synchronization, production merchant authentication, merchant onboarding/payouts and subscription billing are not implemented. This is not ready for real money.
- S$20/month and five businesses for S$100 are hypotheses, not sales or commitments.

## Answer the obvious questions

**“Where do customers come from?”** — The business's existing waitlist. GhostSlot supplies no guaranteed audience. Demo requests and opt-in are fictional; no actual contacts have been imported or messaged.

**“Why not just WhatsApp?”** — The goal is to remove matching, sequential follow-up and payment checking from the owner's work. Actual messaging still needs integration. Whether the finished workflow saves enough time is a pilot question.

**“Doesn't this exist?”** — Yes. [Fresha offers automated WhatsApp waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates), [Fill The Chair markets cancellation broadcasts](https://fillthechair.com/), and [Stripe Payment Links can limit payments](https://docs.stripe.com/payment-links/customize). Our hypothesis is a focused workflow for businesses still coordinating across tools, without migrating the whole calendar. Differentiation remains unproven.

**“What does automatic mean here?”** — Matching, progression and locking are server-controlled. Expiry is evaluated on reads; delivery is simulated. Production needs a scheduler, actual messaging, consent and delivery/retry handling. The demo does not send WhatsApp messages in the background.

**“How much revenue did you make?”** — None is claimed. S$80 is completed replacement value for a fictional merchant, not GhostSlot subscription revenue or profit. The first-S$100 plan is five businesses paying S$20/month.

**“What happened to Deposit Rescue?”** — It remains optional. A cancelling customer shares a replacement link; after the replacement pays and completes, the original deposit is refunded. S$20 deposit + S$80 replacement − S$20 original refund leaves S$80 before costs. Customer-sharing and goodwill benefits remain unvalidated; it is not required for automatic refill.

## Final checks

Test matching, decline, expiry, checkout pause, paid-stop behavior, duplicate claims and completion across independent browsers. Check signed-webhook confirmation without relying on the return page. Exercise cancelled/failed Checkout recovery and refunds. Verify mobile layout, fresh reset, public source and video playback. The main video now shows automatic refill; the deposit recording is separately labelled optional. No background-delivery or production-readiness claims.
