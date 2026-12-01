# GhostSlot

**Cancelled appointment. Recovered revenue.**

Open the site and press **Try the demo**: a guided, resettable walkthrough takes one cancellation from matching to a sequential offer, a decline, a Stripe test payment, a refused double booking, and recovered revenue. You can switch between the business dashboard and each customer's phone. It runs on the real API with a fictional sample salon.

GhostSlot lets a business create an empty workspace, add its own services, collect customer waitlist requests and enter cancelled appointments. It matches consented requests for the exact service, business/area, date, time window and budget, offers the opening to one eligible customer at a time, advances after decline or expiry, and stops when someone pays. The business marks the service complete to record recovered booking value.

This is a hackathon prototype with **Stripe test payments only**. Your entered business, services, cancellation records, preferences and in-app offers are persisted. Customers read their own private inbox; this is not merely a sample message preview. No phone/email input is required at signup. Optional WhatsApp uses separate consent and signed inbound pairing; numbers stay server-side and appear masked. **Meta/Twilio adapters and an authenticated background job are implemented, but no sender is configured and live delivery is not verified.** GitHub schedules checks about every five minutes, subject to delay; a hosted run has verified offer progression without browser reads. Page reads also check expiry. SMS/email, contact import and calendar synchronization are not connected. Creating a workspace does not verify a business identity or complete Stripe Connect onboarding.

Businesses are the proposed paying customers: **S$20 per business per month, no GhostSlot booking commission**. Five subscribers would produce the first S$100 in monthly subscription revenue. Pricing, willingness to pay and retention are unvalidated; no paying customers or pilots are claimed, and subscription billing is not activated.

[Guided demo](https://getghostslot.pages.dev/#try) · [Set up your business](https://getghostslot.pages.dev/setup) · [Dashboard](https://getghostslot.pages.dev/dashboard) · [Earlier recorded walkthrough](https://getghostslot.pages.dev/GhostSlot-demo.mp4) · [GitHub](https://github.com/likalight1/ghostslot)

## Set up your own business and waitlist

1. Open **Set up your business** at `/setup`. Enter a business name and area. The workspace starts empty, without sample services or customers.
2. Save your **private owner restore link**, formatted `/setup#key=…`. Anyone with this bearer link can restore access to the workspace. Keep it private; it is not the customer signup link or verified business authentication.
3. Add services with a name, category, duration and SGD price. Each service has its own identity; matching does not substitute a different service just because its category is the same.
4. Share the business's **public waitlist link**, `/waitlist?token=…`. A customer chooses an exact service, date, available-from/until times, maximum budget and alias, and explicitly consents to storing preferences and showing offers. No email or phone number is collected.
5. The customer saves their **private inbox link**, `/waitlist/status?token=…`. It shows persisted preferences and offers, polls while open and supports leaving the waitlist. Leaving does not cancel an existing booking. Anyone holding the private link can access the request; do not share it publicly.
6. In the owner workspace, enter a cancelled appointment using one of your services, a date and time. This records the opening in GhostSlot; it does not cancel or synchronize an external booking.
7. Start automatic refill. Eligible consented requests receive sequential in-app offers. Suitable customers joining later can enter matching on subsequent state checks. A decline or expired window advances to the next request; only one offer is active. WhatsApp additionally requires an available sender, separate opt-in and verified pairing; otherwise customers use their private inbox.
8. The customer opens their offer and pays through Stripe test Checkout. Checkout protects the slot and pauses offer progression; confirmed payment stops the campaign. Mark service completion to record booking value before costs.

The owner restore link, public signup link, private customer inbox link and individual offer link have different purposes. Only the public signup link is intended for broad sharing. Production identity verification, account recovery and merchant payout onboarding remain future work.

## Try the separate sample recovery

The quickest path is the guided demo on `/`. It uses the same sample workspace and APIs, with a 60-second offer window and a Stripe Checkout that returns to the demo (`returnTo: 'guided'`, sample slots only). The full dashboard is at `/dashboard`.

1. Open the recovery dashboard and start matching for the cancelled S$80 appointment. Inspect which demo requests qualify and why.
2. Open the first offer in the preview inbox. Decline it, or let its **20-second demo window** expire. On the next state check, the server advances to the next eligible request. This accelerated window is for demonstration, not a recommended production response time.
3. Open the next customer's offer. Pay S$80 through Stripe sandbox Checkout, or use an explicitly labelled simulation where available. Starting Checkout pauses progression so another offer cannot take the same slot. Confirmed payment stops the campaign.
4. Return to the merchant dashboard and mark the service complete. The ledger records **S$80 completed replacement value before processing and service costs**. Another customer cannot claim the booked opening.

The sample business and its supplied opt-in requests are fictional fixtures. They are separate from the business you create. The roughly 100-second captioned video shows **sample recovery only**, not the new setup, service creation or public waitlist signup journey.

## What is implemented and what is simulated?

| Part | Current scope |
|---|---|
| Business setup | Entered name/area, private owner restore link and initially empty workspace |
| Services and openings | Entered services and cancellation records; no external calendar import (customers can download an `.ics` file for their booking) |
| Matching | Exact service, active consented request, business/area, date, time window and budget; late joiners can qualify |
| Offer sequence | One active offer; decline/expiry moves to the next eligible request on server reads |
| Scheduling | GitHub job about every five minutes using short-lived OIDC; hosted progression verified without browser reads. Runs may be delayed |
| Customer inbox | Persisted private offers; optional verified WhatsApp pairing/receipts. Optional email alerts (Resend) with separate consent and one-click unsubscribe. Email and WhatsApp senders not configured on the demo, so no live delivery is shown; no SMS |
| Checkout | Database-backed reservation, Stripe sandbox Checkout, verified amount/currency/metadata |
| Payment confirmation | Signed webhooks and server-side return verification; payment stops further offers |
| Recovery | Business completion records replacement value; refunds remain separate |
| Merchant access | Workspace cookie plus private bearer restore link, not verified identity or Connect onboarding |
| External systems | No calendar synchronization or external appointment reservation |

## Optional: Deposit Rescue

Deposit Rescue is a separate, optional customer-sharing workflow. It is not required for automatic waitlist refill.

Fictional Alex has an S$20 deposit on an S$80 cancelled appointment. Alex's private portal provides a public replacement link to share with a friend. The friend pays S$80. Only after the business marks the replacement completed does GhostSlot refund Alex's original S$20 PaymentIntent—not the friend's S$80 payment.

The ledger is **S$20 original deposit + S$80 replacement − S$20 original refund = S$80 retained before costs**. Relative to retaining just the original deposit, the example adds S$60 in receipts before costs. Payment alone does not refund the original deposit. A replacement refunded before completion does not trigger its conditional refund.

The original Stripe deposit is an explicit test fixture created with Stripe's official `pm_card_visa`, not a real saved card or imported booking. Stripe original-deposit mode requires a Stripe test replacement. Simulation remains labelled and creates no original Stripe payment/refund. The mode is fixed for each rescue.

Private original-customer and public claim links use separate random bearer tokens. Share only the public booking link. Neither exposes merchant controls or payment identifiers. Durable setup/refund attempt keys protect retries; pending and failed refunds remain distinct. Completion replay cannot create a second original refund.

“Held deposit” means a captured test payment retained until refunded, not escrow or an authorization hold. Production policy requires the business's agreement and genuine original-payment linkage. Whether conditional refunds motivate sharing or goodwill is unvalidated.

The main captioned video demonstrates sample recovery only. [Watch the separate optional Deposit Rescue recording](https://getghostslot.pages.dev/DepositRescue-demo.mp4).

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

Open http://localhost:5173/ for the guided demo or http://localhost:5173/setup for onboarding. Browse on the same host as `APP_URL` (for example `127.0.0.1` versus `localhost`), otherwise the Stripe return lands on a different cookie origin. Apply each migration once; for an existing database, apply only migrations not previously applied. Local data persists in ignored `.wrangler` state. Keep your owner restore link to return to an entered business. Sample reset is for the separate sample recovery.

```sh
node scripts/test-server.mjs
node scripts/test-live.mjs
node scripts/test-whatsapp.mjs
node scripts/test-background.mjs
npx tsc --noEmit
```

Server tests run the handler and Stripe SDK against SQLite and a fake HTTP transport. They are regression evidence, not a substitute for genuine Stripe end-to-end tests. Verify the new setup-to-customer-to-payment journey on the published deployment before submitting.

## Configure genuine Stripe test payments

1. Obtain your own Stripe sandbox secret key. Never commit it or paste it into chat.
2. Copy `.env.example` to ignored `.dev.vars`. Set `STRIPE_SECRET_KEY` to `sk_test_`, `rk_test_` or `rkcs_test_` credentials with Checkout, PaymentIntent and refund permissions.
3. Set `APP_URL=http://localhost:5173`. Leave `STRIPE_CONNECTED_ACCOUNT_ID` unset for this demo and restart.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`, set its secret as `STRIPE_WEBHOOK_SECRET`, and restart. On hosting, use the public `/api/webhook` endpoint and its own signing secret.
5. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated` and `refund.failed`.
6. Open an eligible automatic offer and pay with test card `4242 4242 4242 4242`, a future expiry and any three-digit CVC. Verify campaign stop, merchant payment state and completed booking value.
7. For optional Deposit Rescue, verify S$20 stays retained at replacement payment and is refunded only after service completion.

No real money moves. Live keys/events are rejected. Checkout expires after 30 minutes; its local hold has a one-minute reconciliation buffer. This payment hold differs from the 20-second offer window. A success URL alone does not prove payment.

For hosting, configure secrets and set `APP_URL` to the HTTPS origin. Stripe Deposit Rescue rejects Connect routing; its test funds/refunds belong to the platform test account. Ordinary bookings use Stripe Connect per business: the owner clicks "Set up payouts" on the dashboard, finishes Stripe-hosted onboarding (Express Dashboard account), and once Stripe enables charges, customer payments are destination charges to that account with no GhostSlot fee. Refunds reverse the transfer. Before onboarding finishes, payments stay on the platform test account. Test mode only; no live payout is switched on.

## Verification before submission

Earlier sample recovery and optional Deposit Rescue have payment verification history. That does not prove the newly added entered-business journey. Do not describe its end-to-end or hosted checks as passed until the corresponding test has completed.

Run the new flow from an empty workspace: create two different services, register customers through the public link, enter a cancellation, and verify exact-service matching, explicit consent, late joins, decline/expiry advancement, checkout pause, paid-stop behavior and completed revenue. Verify an earlier declined customer is not shown the later customer's payment as their own. Check paused campaigns, leaving, duplicate claims, failed/cancelled Checkout and refund behavior. Restore the owner in another browser without exposing the private key. Confirm webhook behavior independently of browser return. Inspect mobile layouts and signed-out links. The main video remains sample recovery; it is not evidence of business onboarding.

## Startup hypothesis and alternatives

We propose focused cancellation refill for businesses still chasing suitable customers manually. More completed bookings, less coordination and S$20/month willingness to pay are hypotheses. Compare with the current process; attributed booking value is not proven incremental revenue or profit.

[Fresha already offers automated WhatsApp waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates). [Fill The Chair markets cancellation broadcasts and claims](https://fillthechair.com/). [Stripe Payment Links support payment limits](https://docs.stripe.com/payment-links/customize). GhostSlot does not invent automatic waitlists or exclusive payments. Interviews must establish a reason to adopt it.

Refund-if-resold policies also exist, including [Wildhive Callow Hall's policy](https://callowhallwildhive.onejourney.travel/cancellation-policy). Optional Deposit Rescue tests whether coordinating original payment, replacement and completion makes that easier; it is not a unique-policy claim.

Before real-money pilots, add robust identity/access recovery, production sender onboarding, calendar connections, live-mode Connect review, reconciliation, support/abuse controls and agreed policies. WhatsApp has separate optional consent. One shared hackathon sender is not production multi-tenant onboarding. This prototype is not production ready.

## Supporting discovery

Secondary **Real availability** reads public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). They are not partners; openings are not verified cancellations and cannot run recovery campaigns. Booking/payment remain with providers.

The adapter checks up to eight event pages per source within 31 days from the first schedule page. It requires published InStock status and usable availability. Search caches last two minutes; **Check & continue** uses a maximum 15-second cache. Eligibility can affect prices; unknown values stay unknown. Providers determine final availability.

The secondary marketplace uses fictional inventory and a sample JSON feed. Imports deduplicate and preserve held/booked slots; imported data becomes stale after 15 minutes. Carousell is not connected. Search uses deterministic rules, not unrestricted web search.

## Source map

- `app/page.tsx`, `app/home.css`, `components/guided-demo.tsx`, `components/cost-calculator.tsx` — entrance page and guided demo (`/demo` renders the same page).
- `app/dashboard/page.tsx`, `app/recovery.css` — main merchant dashboard.
- `app/setup/page.tsx` — empty business setup and private owner restoration.
- `app/waitlist/page.tsx`, `app/waitlist/status/page.tsx` — public signup and private customer inbox.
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

## Email offer alerts

Customers can opt in to an email when they get an offer, either on the signup form or later on their private page. The option appears only when `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL` are set (see `.env.example`); otherwise no address is collected. Only business-workspace requests with waitlist consent and separate email consent are emailed. Sample-workspace customers never are.

- One email per offer, queued in `email_outbox` and sent with a Resend idempotency key, so retries cannot double-send. Rate limits and server errors retry up to three attempts; other errors fail and show on the customer's page and the owner's offer row.
- Pending alerts are cancelled if the offer closes, the customer leaves the waitlist, or they unsubscribe. Every email has an unsubscribe link (`/api/email/unsubscribe`) and a `List-Unsubscribe` header.
- `EMAIL_MAX_DAILY_MESSAGES` (default 100) caps sends per day.
- `node scripts/test-email.mjs` runs the whole flow against the real migrations in in-memory SQLite with a fake Resend endpoint. No email is sent.
- Deploying needs migration `drizzle/0009_kind_brother_voodoo.sql` applied to D1.

"Sent" means Resend accepted the email, not that it reached the inbox. Delivery has not been verified on the demo because no Resend key is configured.

## WhatsApp and background status

The offline `scripts/test-whatsapp.mjs` and `scripts/test-background.mjs` suites pass without sending external messages. They cover configuration gating, signed inbound pairing/status callbacks, STOP, deduplication, uncertain sends, background progression and GitHub OIDC checks. Hosted tick verification passed without browser reads. Live WhatsApp delivery remains pending.

The main background timer is the Cloudflare cron Worker in `cron-worker/` (deployed with the site, every minute, calls the public throttled `/api/internal/tick`). As a backup, configure `REFILL_SCHEDULER_ENABLED=1` and the trusted `.github/workflows/refill.yml` job. OIDC uses short-lived identity tokens, not a shared cron secret. Check **Delivery & background** for the last successful authenticated tick.

Follow [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md). Provider acceptance or sent status is not proof of delivery; require a verified delivered/read callback. Outside the 24-hour reply window an approved template is required. Customers can disable alerts or send STOP. The current video covers sample recovery only, not WhatsApp or onboarding.

Hosted background verification: [successful authenticated run](https://github.com/likalight1/ghostslot/actions/runs/46236610383) on 29 November 2026 expired one offer with zero processing errors and no dashboard/customer reads during the check. The workflow is active on a roughly five-minute schedule; this test used its manual dispatch trigger.

## Known limits as of 1 December 2026

- **Scheduler timing:** the Cloudflare cron Worker runs every minute, so an expired offer moves on within about a minute. The backup GitHub workflow is set to a five-minute cron, but its observed runs arrived hours apart. Treat unattended progression as best-effort; open dashboard and customer pages also advance offers. Do not promise prompt automatic notification.
- **Stripe sandbox:** Checkout shows "unclaimed Stripe sandbox". It was previously reported to expire on 5 December 2026. Claim it, or move to your own test account, before relying on it. A Checkout session and test payment were verified through the guided demo on 1 December 2026.
- **GhostSlot plan:** business dashboards include a S$20/month Stripe Billing subscription in test mode (`plan-start`, `plan-check`, `plan-cancel`; state stored under `plan:<workspace>` in `worker_state`, no migration). Activation is confirmed on return from Checkout; to also sync via webhooks, subscribe the endpoint to `customer.subscription.updated` and `customer.subscription.deleted`.
- **No live money:** no live payments, payouts or live subscription billing. No paying businesses yet.
