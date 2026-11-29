# GhostSlot

**Refill the slot. Skip the chasing.**

GhostSlot helps appointment businesses refill cancellations from their existing waitlist. It matches requests by service, area, date, time window and budget, offers the opening to one eligible customer at a time, advances after a decline or expiry, and stops when a customer pays. The business marks the service completed to record recovered booking value.

This is a hackathon prototype with fictional appointments, fictional opted-in waitlist requests and Stripe test funds. **Messaging is simulated in a preview inbox. Actual WhatsApp/email delivery, contact import and calendar synchronization are not connected.** Matching, expiry, locking and payment state run on the server. Expiry advances on state reads and offer-page reads; there is no background daemon progressing a campaign while nobody polls it.

Businesses are the proposed paying customers: **S$20 per business per month, no GhostSlot booking commission**. Five subscribers would produce the first S$100 in monthly subscription revenue. Pricing, willingness to pay and retention are unvalidated; no paying customers or pilots are claimed, and subscription billing is not activated.

[Try automatic refill](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/?tour=1) · [Showcase](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo) · [Automatic refill video](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4) · [GitHub](https://github.com/likalight1/ghostslot)

## Try automatic refill

1. Open the recovery dashboard and start matching for the cancelled S$80 appointment. Inspect which demo requests qualify and why.
2. Open the first offer in the preview inbox. Decline it, or let its **20-second demo window** expire. On the next state check, the server advances to the next eligible request. This accelerated window is for demonstration, not a recommended production response time.
3. Open the next customer's offer. Pay S$80 through Stripe sandbox Checkout, or use an explicitly labelled simulation where available. Starting Checkout pauses progression so another offer cannot take the same slot. Confirmed payment stops the campaign.
4. Return to the merchant dashboard and mark the service complete. The ledger records **S$80 completed replacement value before processing and service costs**. Another customer cannot claim the booked opening.

Customers come from the business's existing waitlist. The supplied contacts and opt-in status are fictional fixtures, not imported people or consent records. No message is sent when the demo inbox changes. This is a working state-machine demonstration, not a deployed communications service.

## What is implemented and what is simulated?

| Part | Current scope |
|---|---|
| Matching | Server rules for service, area, date, time window and budget; no LLM required |
| Offer sequence | One active offer; decline/expiry moves to the next eligible request on server reads |
| Scheduling | Read-driven demo timing; no autonomous background scheduler |
| Delivery | Preview inbox only; no WhatsApp/email API, contact import or delivery tracking |
| Checkout | Database-backed reservation, Stripe sandbox Checkout, verified amount/currency/metadata |
| Payment confirmation | Signed webhooks and server-side return verification; payment stops further offers |
| Recovery | Business completion records replacement value; refunds remain separate |
| Merchant access | Browser-isolated demo workspace, not production merchant authentication |
| External systems | No calendar synchronization or external appointment reservation |

## Optional: Deposit Rescue

Deposit Rescue is a separate, optional customer-sharing workflow. It is not required for automatic waitlist refill.

Fictional Alex has an S$20 deposit on an S$80 cancelled appointment. Alex's private portal provides a public replacement link to share with a friend. The friend pays S$80. Only after the business marks the replacement completed does GhostSlot refund Alex's original S$20 PaymentIntent—not the friend's S$80 payment.

The ledger is **S$20 original deposit + S$80 replacement − S$20 original refund = S$80 retained before costs**. Relative to retaining just the original deposit, the example adds S$60 in receipts before costs. Payment alone does not refund the original deposit. A replacement refunded before completion does not trigger its conditional refund.

The original Stripe deposit is an explicit test fixture created with Stripe's official `pm_card_visa`, not a real saved card or imported booking. Stripe original-deposit mode requires a Stripe test replacement. Simulation remains labelled and creates no original Stripe payment/refund. The mode is fixed for each rescue.

Private original-customer and public claim links use separate random bearer tokens. Share only the public booking link. Neither exposes merchant controls or payment identifiers. Durable setup/refund attempt keys protect retries; pending and failed refunds remain distinct. Completion replay cannot create a second original refund.

“Held deposit” means a captured test payment retained until refunded, not escrow or an authorization hold. Production policy requires the business's agreement and genuine original-payment linkage. Whether conditional refunds motivate sharing or goodwill is unvalidated.

The main captioned video demonstrates automatic refill in approximately 100 seconds. [Watch the optional Deposit Rescue recording](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/DepositRescue-demo.mp4).

## Run locally

Requires Node.js 22.13+, npm and a browser. Built with React, TypeScript, Vinext, Cloudflare Workers and D1 (SQLite).

```sh
npm ci
npm run build
```

Apply **all SQL files in `drizzle/` in filename order** to a fresh local database. This PowerShell command discovers current migrations:

```powershell
Get-ChildItem -LiteralPath drizzle -Filter *.sql | Sort-Object Name | ForEach-Object {
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "Migration failed: $($_.Name)" }
}
npm run dev -- --port 5173
```

Open http://localhost:5173. Apply each migration once; for an existing database, apply only migrations not previously applied. Local data persists in ignored `.wrangler` state. **Reset demo** creates a new workspace.

```sh
node scripts/test-server.mjs
node scripts/test-live.mjs
npx tsc --noEmit
```

Server tests run the handler and Stripe SDK against SQLite and a fake HTTP transport. They are regression evidence, not a substitute for genuine Stripe end-to-end tests. Verify the new automatic campaign publicly before submitting.

## Configure genuine Stripe test payments

1. Obtain your own Stripe sandbox secret key. Never commit it or paste it into chat.
2. Copy `.env.example` to ignored `.dev.vars`. Set `STRIPE_SECRET_KEY` to `sk_test_`, `rk_test_` or `rkcs_test_` credentials with Checkout, PaymentIntent and refund permissions.
3. Set `APP_URL=http://localhost:5173`. Leave `STRIPE_CONNECTED_ACCOUNT_ID` unset for this demo and restart.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`, set its secret as `STRIPE_WEBHOOK_SECRET`, and restart. On hosting, use the public `/api/webhook` endpoint and its own signing secret.
5. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated` and `refund.failed`.
6. Open an eligible automatic offer and pay with test card `4242 4242 4242 4242`, a future expiry and any three-digit CVC. Verify campaign stop, merchant payment state and completed booking value.
7. For optional Deposit Rescue, verify S$20 stays retained at replacement payment and is refunded only after service completion.

No real money moves. Live keys/events are rejected. Checkout expires after 30 minutes; its local hold has a one-minute reconciliation buffer. This payment hold differs from the 20-second offer window. A success URL alone does not prove payment.

For hosting, configure secrets and set `APP_URL` to the HTTPS origin. Stripe Deposit Rescue rejects Connect routing; its test funds/refunds belong to the platform test account. Ordinary booking has an optional demo-wide Connect destination, but that is not merchant onboarding or verified per-business payout. No production payout is implemented.

## Verification before submission

Earlier ordinary booking and optional Deposit Rescue flows passed genuine Stripe tests locally and publicly on 29 November 2026 (Singapore). The ordinary flow confirmed via signed webhook with its browser return blocked. Original-deposit refund identity and repeat-completion idempotency were verified. The new automatic campaign also passed local browser tests for timed advancement, stale-offer rejection, payment stopping offers, completion, and responsive layouts. Its recorded flow uses genuine Stripe sandbox Checkout.

For the new main flow, check matching, first-offer decline/expiry, next-offer advancement, checkout pause, paid-stop behavior, duplicate claims, failed/cancelled Checkout recovery and completed revenue. Confirm webhook behavior separately from browser return. Test private/public isolation, mobile layouts, fresh workspaces and signed-out links. The main video now shows automatic refill; Deposit Rescue has its own optional recording.

## Startup hypothesis and alternatives

We propose focused cancellation refill for businesses still chasing suitable customers manually. More completed bookings, less coordination and S$20/month willingness to pay are hypotheses. Compare with the current process; attributed booking value is not proven incremental revenue or profit.

[Fresha already offers automated WhatsApp waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates). [Fill The Chair markets cancellation broadcasts and claims](https://fillthechair.com/). [Stripe Payment Links support payment limits](https://docs.stripe.com/payment-links/customize). GhostSlot does not invent automatic waitlists or exclusive payments. Interviews must establish a reason to adopt it.

Refund-if-resold policies also exist, including [Wildhive Callow Hall's policy](https://callowhallwildhive.onejourney.travel/cancellation-policy). Optional Deposit Rescue tests whether coordinating original payment, replacement and completion makes that easier; it is not a unique-policy claim.

Before real-money pilots, add merchant access, verified consent, actual delivery/retries, background scheduling, calendar synchronization, merchant-specific routing, reconciliation, support/abuse controls and agreed policies. This prototype is not production ready.

## Supporting discovery

Secondary **Real availability** reads public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). They are not partners; openings are not verified cancellations and cannot run recovery campaigns. Booking/payment remain with providers.

The adapter checks up to eight event pages per source within 31 days from the first schedule page. It requires published InStock status and usable availability. Search caches last two minutes; **Check & continue** uses a maximum 15-second cache. Eligibility can affect prices; unknown values stay unknown. Providers determine final availability.

The secondary marketplace uses fictional inventory and a sample JSON feed. Imports deduplicate and preserve held/booked slots; imported data becomes stale after 15 minutes. Carousell is not connected. Search uses deterministic rules, not unrestricted web search.

## Source map

- `app/page.tsx`, `app/recovery.css` — main merchant dashboard.
- `app/demo/page.tsx` — showcase, optional video and main-flow instructions.
- `app/claim/page.tsx` — public booking page.
- `lib/server.ts`, `lib/model.ts`, `db/schema.ts`, `drizzle/` — server state, payments, models and migrations.
- `components/deposit-rescue.tsx`, `app/rescue/page.tsx` — optional deposit flow and private tracker.
- `components/recovery-flow.tsx`, `components/slot-share.tsx` — supporting manual flow.
- `scripts/test-server.mjs` — offline integration tests.
- `lib/live.ts`, `components/live-search.tsx`, `app/api/live-search/route.ts` — public-source discovery.
- `lib/search.ts`, `components/search-experience.tsx` — fictional marketplace.
- `public/images/`, `IMAGE-PROMPTS.md` — generated business images and prompts.

[Stripe Checkout](https://docs.stripe.com/checkout/quickstart) · [Fulfillment](https://docs.stripe.com/checkout/fulfillment) · [Refunds](https://docs.stripe.com/refunds) · [Testing](https://docs.stripe.com/testing)

Built for Hack the Halls: **Your First S$100**.
