# GhostSlot

**Give an empty slot a second chance.**

A hackathon prototype for recovering revenue from cancelled service appointments. **Businesses are the proposed paying customers. They bring their existing WhatsApp waitlists; GhostSlot handles the slot link, claim, payment and recovery tracking.** The demo covers hair, nails, massage and fitness in Singapore. Public consumer discovery remains a secondary experiment.

The proposed pilot is **S$20 per business per month, with no GhostSlot booking commission**. Five subscribing businesses would earn the first S$100 in monthly subscription revenue. This price and willingness to pay are unvalidated; subscription billing is not activated. Payment processing costs would still apply.

[Interactive app](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site) · [Showcase](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo) · [Demo video](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4) · [GitHub](https://github.com/likalight1/ghostslot)

Public showcase, MP4 playback and repository access were checked without login on 29 November 2026 (Singapore). Recheck before the event.

## Try the WhatsApp recovery flow

1. Start on **Recovery dashboard**. Click **Create a replacement offer** for the S$80 cancellation. Confirm availability and create a shareable slot link.
2. Inspect the prepared WhatsApp message. **Open WhatsApp draft** opens the official click-to-chat composer; you choose recipients and send it. Copy message and Copy slot link also work. GhostSlot never sends or claims to track delivery.
3. Open **Open customer booking page**, or paste the slot link into a separate browser. The customer sees the service, time and current price, enters an alias and confirms the details. No merchant login or access is granted by the link.
4. Choose **Stripe test Checkout** when configured, or the explicitly labelled payment simulation. Genuine Stripe-hosted sandbox payment and refund passed locally and on the public site. The hosted test blocked the success-page return and confirmed the booking through the signed webhook; a second visitor was blocked. Neither mode creates a real appointment or moves live money.
5. A different visitor now sees **This slot is booked**. The business dashboard refreshes automatically and shows S$80 in paid replacements.
6. Mark the service completed: S$80 in completed replacement value, with no GhostSlot booking commission. Processing costs are not deducted in this demo. Refunded bookings are excluded from completed recovery totals. This measures replacement value, not proven incremental profit.

The public link uses a random token scoped to one slot. The public API omits customer names, merchant workspace identifiers, payment IDs and checkout secrets. Claiming checks the current price and availability and uses an atomic state change to prevent double booking. Reading a link does not reserve a slot. A Stripe Checkout hold temporarily reserves it. Checkout return verification and cancellation require the claiming browser's HttpOnly receipt cookie; signed webhooks independently confirm payment.

WhatsApp uses the [official pre-filled message link](https://faq.whatsapp.com/5913398998672934), not the WhatsApp Business API. No contacts are imported. You can demonstrate everything with the customer-page shortcut without messaging anyone.

The business filter scopes dashboard totals and guided appointments. The revenue ledger is workspace-wide. Original cancellation fees, retained deposits and business operating costs are not modelled.

## Supporting consumer discovery

**Real availability** searches public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). Try **Cycling lessons under $100** or **Baby activities in Orchard**. Service, neighborhood, date, time and budget filters are editable. Query interpretation uses deterministic rules, not an LLM or unrestricted web search.

The server checks up to eight upcoming event pages per source, within 31 days, from the first published schedule page. It requires both published InStock status and usable ticket availability. Searches share a two-minute cache; Check & continue rechecks with a maximum 15-second cache. Source failures and stale data are explicit. Prices may depend on trials, ages or packages; missing prices remain unknown. Final availability and eligibility are determined by the provider.

These businesses are **not GhostSlot partners**. Real bookings and payments stay on Bookwhen. Public openings are not necessarily cancellations, and external bookings do not generate GhostSlot fees or recovery metrics. No generated photos represent these real businesses.

**Marketplace demo** searches fictional partner inventory. Its Our sources panel imports a supplied sample JSON feed, deduplicates repeat imports and protects held/booked inventory. Imported availability becomes stale after 15 minutes. It does not reserve inventory in an external scheduler. Carousell is visibly **not connected**; approved access and a source-specific adapter remain future work.

Businesses and requests in the partner recovery demo are fictional. Each merchant browser receives an isolated demo workspace. Role switching demonstrates the flow; it is not merchant authentication. No WhatsApp, SMS or email notifications are sent. The business must keep its own calendar current: external calendar synchronization is not implemented.

## Run locally

Requires Node.js 22.13+, npm and a browser. Built with React, TypeScript, Vinext, Cloudflare Workers and D1 (SQLite).

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_kind_sheva_callister.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_public_squadron_sinister.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_previous_senator_kelly.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_nosy_lorna_dane.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_outgoing_rhino.sql
npm run dev -- --port 5173
```

Open http://localhost:5173. Apply each SQL migration once, in order, to a fresh database. Local data persists in the ignored .wrangler directory; use Reset demo for a new workspace.

```sh
node scripts/test-server.mjs
node scripts/test-live.mjs
npx tsc --noEmit
```

The server tests execute the real handler and Stripe SDK against SQLite and a fake HTTP transport. They cover amount verification, signed webhooks and replay, booking holds, Connect parameters, refunds, rollback and accounting. They do not replace testing against a genuine Stripe account.

## Activate Stripe test Checkout

1. Sign in to your own Stripe account, open its sandbox/test environment and obtain a test secret key. Never paste it into a public repository or chat.
2. Copy .env.example to **.dev.vars** in this project. Set STRIPE_SECRET_KEY to a sandbox key beginning sk_test_, rk_test_ or rkcs_test_, with permissions for the operations used. Git ignores the file. This Worker uses .dev.vars, not the example file. No keys are supplied in this repository.
3. Set APP_URL=http://localhost:5173 and restart. Hosted Checkout becomes available.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`. Put its signing secret in STRIPE_WEBHOOK_SECRET and restart. On hosting, register the public /api/webhook endpoint and use that endpoint's secret instead.
5. Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, refund.created, refund.updated and refund.failed.
6. Release a slot, open its customer link and choose Stripe test Checkout. Use Stripe's test card 4242 4242 4242 4242, a future expiry and any three-digit CVC. No actual money moves.
7. Confirm the returned booking, inspect the event trail and test a refund.

The server retrieves the Checkout Session and validates amount, currency and metadata; the success URL alone is never proof of payment. Signed webhooks confirm payment independently of the browser. Holds expire after 30 minutes, with Stripe checked before releasing them. Live keys and events are rejected.

For hosting, configure secret environment variables on the platform, never in source. Set APP_URL to the deployment's HTTPS origin. Without credentials, the demo remains in explicitly labelled simulation mode.

### Optional Connect demonstration

Connect is optional and is not configured for this demo. Set STRIPE_CONNECTED_ACCOUNT_ID to an eligible connected test account belonging to the platform to exercise a destination charge. There is no GhostSlot application fee; full refunds request transfer reversal.

This is one demo-wide destination, not multi-merchant onboarding. Without Connect, test payments belong to the platform; no merchant payout is demonstrated. Processing costs are not deducted in the dashboard.

## Startup hypothesis

GhostSlot starts with a business's existing WhatsApp waitlist. Validate whether a payment-backed slot link reduces manual replies, payment chasing and conflicting confirmations, and whether it fills cancellations faster than ordinary WhatsApp messages. Test the proposed S$20/month subscription with independent providers who coordinate appointments manually. Shared consumer demand is a later expansion hypothesis, not a prerequisite or an existing audience.

Existing products already cover much of this problem: [Fresha has automated WhatsApp waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates), and [Stripe Payment Links support a payment limit](https://docs.stripe.com/payment-links/customize). GhostSlot tests a focused cancellation-to-payment workflow without a full calendar migration; a competitive advantage has not yet been established.

Before real-money launch, add merchant authentication, merchant-specific Connect onboarding, scheduling integrations, opted-in customer communications, abuse controls, reconciliation and operational cancellation/refund policies. This prototype is not ready for live payments.

## Source map

- app/page.tsx — merchant/customer flow and dashboards.
- components/recovery-flow.tsx, components/slot-share.tsx and app/recovery.css — guided offer, WhatsApp draft and revenue journey.
- app/claim/page.tsx — independent customer claim page using a public slot token.
- app/demo/page.tsx — public showcase, walkthrough video and trial instructions.
- components/live-search.tsx and app/live.css — real public search, evidence and provider handoff.
- lib/live.ts and app/api/live-search/route.ts — bounded public-source adapters, availability validation and D1 cache.
- components/search-experience.tsx and app/search.css — search homepage, results, opening details and feed import.
- lib/search.ts — transparent query interpretation, filters and sample feed.
- public/images/ and IMAGE-PROMPTS.md — generated fictional business photos and prompts.
- app/globals.css — responsive UI.
- lib/model.ts — matching, integer SGD cents, fees and revenue calculations.
- lib/server.ts — state machine, Checkout, verification, refunds and signed webhooks.
- app/api/[...path]/route.ts — Worker API.
- db/schema.ts and drizzle/ — database schema and migration.
- scripts/test-server.mjs — offline integration tests.

## Stripe references

[Checkout](https://docs.stripe.com/checkout/quickstart) · [Fulfillment](https://docs.stripe.com/checkout/fulfillment) · [Connect destination charges](https://docs.stripe.com/connect/destination-charges) · [Testing](https://docs.stripe.com/testing)

Built for Hack the Halls: **Your First S$100**.

