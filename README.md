# GhostSlot

**Give an empty slot a second chance.**

A hackathon prototype for recovering revenue from cancelled service appointments. **Businesses are the proposed paying customers; consumer discovery supplies replacement demand.** The site includes real public booking discovery and a separate partner recovery simulation covering hair, nails, massage and fitness in Singapore.

The proposed business model is a 10% success fee on completed replacement bookings. Thirteen S$80 completed bookings would generate S$104 in gross fees before payment processing costs. This is a hypothesis, not evidence of paying customers.

## Try the business recovery flow

The homepage is the **Recovery dashboard**. Follow one cancellation from an empty slot to a paid replacement without switching dashboards:

1. Click **Recover this cancellation** for the S$80 Sunday Studio appointment. Confirm availability and release it.
2. Review the matched sample customer, Jamie. Matching checks service, location, date, full duration and budget.
3. Click **Preview customer payment**, then **Simulate payment**. No money moves; genuine Stripe test Checkout requires a configured test key.
4. The dashboard shows S$80 in **Paid replacements**, with completed revenue still at zero.
5. Click **Mark service completed**. Recovered revenue becomes S$80, the proposed fee is S$8, and the business share is S$72 before processing costs.
6. Open **See recovered revenue** for the workspace ledger. Completion is counted once. Refunded bookings earn no recovery fee.

The business filter scopes the dashboard totals and guided appointment choices. The revenue ledger is workspace-wide. Customer preview, Stripe integration and consumer discovery remain supporting views in the navigation.

## Supporting consumer discovery

**Real availability** searches public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). Try **Cycling lessons under $100** or **Baby activities in Orchard**. Service, neighborhood, date, time and budget filters are editable. Query interpretation uses deterministic rules, not an LLM or unrestricted web search.

The server checks up to eight upcoming event pages per source, within 31 days, from the first published schedule page. It requires both published InStock status and usable ticket availability. Searches share a two-minute cache; Check & continue rechecks with a maximum 15-second cache. Source failures and stale data are explicit. Prices may depend on trials, ages or packages; missing prices remain unknown. Final availability and eligibility are determined by the provider.

These businesses are **not GhostSlot partners**. Real bookings and payments stay on Bookwhen. Public openings are not necessarily cancellations, and external bookings do not generate GhostSlot fees or recovery metrics. No generated photos represent these real businesses.

**Marketplace demo** searches fictional partner inventory. Its Our sources panel imports a supplied sample JSON feed, deduplicates repeat imports and protects held/booked inventory. Imported availability becomes stale after 15 minutes. It does not reserve inventory in an external scheduler. Carousell is visibly **not connected**; approved access and a source-specific adapter remain future work.

Businesses and requests in the partner recovery simulation are fictional. Each browser receives an isolated demo workspace. Role switching demonstrates the flow; it is not merchant authentication. No WhatsApp, SMS or email notifications are sent.

## Run locally

Requires Node.js 22.13+, npm and a browser. Built with React, TypeScript, Vinext, Cloudflare Workers and D1 (SQLite).

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_kind_sheva_callister.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_public_squadron_sinister.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_previous_senator_kelly.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_nosy_lorna_dane.sql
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
2. Copy .env.example to **.dev.vars** in this project. Set STRIPE_SECRET_KEY to the sk_test_ value. Git ignores the file. This Worker uses .dev.vars, not the example file.
3. Set APP_URL=http://localhost:5173 and restart. Hosted Checkout becomes available.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`. Put its signing secret in STRIPE_WEBHOOK_SECRET and restart. On hosting, register the public /api/webhook endpoint and use that endpoint's secret instead.
5. Subscribe to checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, refund.created, refund.updated and refund.failed.
6. Release a slot, open a matching request and choose Stripe Checkout. Use Stripe's test card 4242 4242 4242 4242, a future expiry and any three-digit CVC. No actual money moves.
7. Confirm the returned booking, inspect the event trail and test a refund.

The server retrieves the Checkout Session and validates amount, currency and metadata; the success URL alone is never proof of payment. Signed webhooks confirm payment independently of the browser. Holds expire after 30 minutes, with Stripe checked before releasing them. Live keys and events are rejected.

For hosting, configure secret environment variables on the platform, never in source. Set APP_URL to the deployment's HTTPS origin. Without credentials, the demo remains in explicitly labelled simulation mode.

### Optional Connect demonstration

Set STRIPE_CONNECTED_ACCOUNT_ID to an eligible connected test account belonging to the platform. Checkout then uses a destination charge with a 10% application fee. Full refunds request transfer reversal and application-fee refund.

This is one demo-wide destination, not multi-merchant onboarding. Without Connect, test payments belong to the platform and the displayed fee is illustrative accounting. Stripe collects its application fee at payment; the earned-fee dashboard recognizes completion. Processing costs are not deducted in the dashboard.

## Startup hypothesis

GhostSlot pools flexible demand across independent businesses. A pilot should concentrate supply and demand in one neighborhood while supporting several service categories. Validate vacancy frequency, incremental completed bookings, fill time, repeat usage and willingness to pay. Supporting multiple categories alone does not establish venture potential: the question is whether pooled demand outperforms merchants' existing channels.

Before real-money launch, add merchant authentication, merchant-specific Connect onboarding, scheduling integrations, opted-in customer communications, abuse controls, reconciliation and operational cancellation/refund policies. This prototype is not ready for live payments.

## Source map

- app/page.tsx — merchant/customer flow and dashboards.
- components/recovery-flow.tsx and app/recovery.css — guided cancellation-to-revenue journey.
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

