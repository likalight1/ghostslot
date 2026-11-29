# GhostSlot

**Pass it on. Get it back.**

GhostSlot's **Deposit Rescue** gives a cancelling customer a reason to help refill an appointment. Alex has an S$20 deposit at stake. The business gives Alex a private rescue page; Alex shares the public booking link with a friend. The friend pays S$80 for the replacement appointment. Once the business marks the replacement service completed, GhostSlot refunds Alex's original S$20 deposit.

The business retains **S$20 original deposit + S$80 replacement payment − S$20 deposit refund = S$80 net receipts, before processing and service costs**. Payment alone does not trigger the deposit refund. No replacement, or a replacement cancelled before completion, leaves the original deposit retained under this example policy.

This is a working hackathon prototype with fictional appointments and test funds. Businesses are the proposed paying customers: **S$20 per business per month, with no GhostSlot booking commission**. Five subscribers would earn the first S$100 in monthly subscription revenue. Price, willingness to pay and retention are unvalidated; subscription billing is not activated.

[Interactive app](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site) · [Showcase](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo) · [Demo video](https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4) · [GitHub](https://github.com/likalight1/ghostslot)

## Try Deposit Rescue

1. Open the **Recovery dashboard** with a fresh cancelled S$80 appointment. Choose **Start Stripe deposit rescue**, or **Try instant simulation**.
2. Stripe setup creates a fixed S$20 original-deposit **test fixture** using Stripe's official `pm_card_visa` test payment method. It does not charge a real customer or reuse a real stored card. Simulation creates no original Stripe payment. The mode is fixed for that rescue.
3. Open **Open cancelling customer's page**. This private page belongs to fictional Alex and tracks the conditional deposit refund. Its prepared WhatsApp message contains a different, public replacement booking link. Share only that public link with the friend.
4. Preview the friend's booking page, or open the public link in a separate browser. Check the service, time and price, then pay S$80 through Stripe sandbox Checkout. A Stripe original-deposit rescue requires a Stripe test replacement; the server rejects a simulated claim for it.
5. The business sees a paid replacement, and Alex sees **A replacement has paid**. The original S$20 has not been refunded. Another visitor cannot claim the same opening.
6. Mark the replacement service completed. This triggers a refund to the **original deposit PaymentIntent**, not the replacement payment. Alex's page updates to **Your deposit is back** when the refund succeeds. Pending and failed refunds remain distinct; the merchant can retry a failed refund without undoing service completion.
7. Inspect the receipts: S$100 collected across both customers, S$20 returned, S$80 retained before costs. Reset the demo to try another scenario.

To demonstrate a cancellation, refund the paid replacement before completion. Alex's original deposit stays retained; that scenario does not trigger its conditional refund.

The original deposit is a captured test payment retained until refunded. The UI word “held” does **not** mean a card authorization hold, escrow account or regulated funds custody product. Production use needs the business's agreed terms and genuine original payment records.

## Links, payments and modes

- The **private rescue link** is a random bearer token for the original customer's read-only tracker. Keep it private. It exposes service details, deposit amount, test mode, refund status and the public claim link, but no customer name, merchant workspace ID or payment/refund identifiers.
- The **public claim link** is a separate random token scoped to one appointment. It grants no merchant access. Claims check current price and availability and atomically reserve the slot before creating Checkout.
- The server validates payment amount, currency and booking metadata. Signed webhooks confirm payment independently of the success-page redirect.
- Original refunds require a **completed** replacement. Durable setup and refund attempt keys protect retries; pending refunds reconcile on reads and signed webhooks. Completion replay cannot create a second original refund.
- A simulated original deposit/refund stays labelled as simulation and creates no Stripe transaction, even if the replacement uses Stripe test Checkout. A Stripe original deposit cannot be rescued by simulated payment.

WhatsApp uses the [official pre-filled message link](https://faq.whatsapp.com/5913398998672934), not the WhatsApp Business API. The customer or business chooses recipients and sends it. GhostSlot does not import contacts, send messages or track delivery. Customer-page shortcuts let judges try the flow without messaging anyone.

The ordinary business-to-waitlist flow remains available without an original-deposit rescue. All partner businesses and appointments are fictional. Each merchant browser gets an isolated demo workspace, not production merchant authentication. External calendar synchronization is not implemented.

## Interpreting the numbers

Completed replacement value is the price of completed replacement services before costs, not proven incremental profit. In the S$20/S$80 example, net receipts are S$80 after the original refund. Relative to retaining only the original S$20 deposit, additional receipts would be S$60 before processing and service costs. No incremental revenue lift, actual sales or paying pilots are claimed.

The business filter scopes dashboard totals and guided appointments; the revenue ledger is workspace-wide.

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
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0005_dapper_thundra.sql
npm run dev -- --port 5173
```

Open http://localhost:5173. Apply each SQL migration once, in order, to a fresh database. An existing database already on migration 0004 needs only **0005_dapper_thundra.sql** for Deposit Rescue. Local data persists in the ignored `.wrangler` directory; use **Reset demo** for a new workspace.

```sh
node scripts/test-server.mjs
node scripts/test-live.mjs
npx tsc --noEmit
```

Server tests execute the real handler and Stripe SDK against SQLite and a fake HTTP transport. They cover claim concurrency, webhook replay, expiration, payment validation and ordinary refunds, plus original-deposit setup retries, private/public link isolation, completion-only original refunds, failed and ambiguous refund retries, and mode separation. These do not replace a genuine Stripe sandbox test.

## Configure genuine Stripe test payments

1. Obtain a secret key from your own Stripe sandbox/test environment. Never paste it into a public repository or chat.
2. Copy `.env.example` to **`.dev.vars`**. Set `STRIPE_SECRET_KEY` to a sandbox key beginning `sk_test_`, `rk_test_` or `rkcs_test_`, with permissions for PaymentIntents, Checkout and refunds. Git ignores this file; no keys are supplied here.
3. Set `APP_URL=http://localhost:5173`, leave `STRIPE_CONNECTED_ACCOUNT_ID` unset for Deposit Rescue, and restart.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`. Put its signing secret in `STRIPE_WEBHOOK_SECRET` and restart. On hosting, register the public `/api/webhook` endpoint and use its own signing secret.
5. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated` and `refund.failed`.
6. Start a Stripe deposit rescue. The original S$20 fixture is created server-side using `pm_card_visa`. Pay the replacement in hosted Checkout with test card `4242 4242 4242 4242`, a future expiry and any three-digit CVC.
7. Verify that payment alone retains the original deposit. Complete the replacement, then verify the original refund and S$80 net receipts before costs.

No actual money moves. Live keys/events are rejected. Checkout expires after 30 minutes; the local hold allows a one-minute reconciliation buffer, and Stripe is checked before releasing the opening. A success URL alone never proves payment.

For hosting, configure secrets on the platform and set `APP_URL` to the deployment's HTTPS origin. Without credentials, use the explicitly labelled simulation.

**Connect is not supported for Stripe Deposit Rescue.** Its original payment and refund belong to the platform's test account; the server rejects this flow when a connected destination is configured. The older ordinary booking flow has an optional demo-wide Connect destination, but that is not merchant onboarding and does not demonstrate Deposit Rescue payouts. No production merchant payout is implemented.

## Verification and demo checklist

Genuine Stripe Deposit Rescue passed locally and on the public site on 29 November 2026 (Singapore): S$20 original test payment, S$80 replacement Checkout, no early original refund, completed service, and refund of the original S$20 payment. The earlier ordinary hosted flow also passed with the customer return blocked, confirming through its signed webhook. Stripe records confirmed that the original deposit was refunded and the replacement was not; repeated completion was idempotent. Public video playback and signed-out access passed. Recheck before submission.

Open the showcase, video, repository and customer links while signed out. Use two browser contexts to verify one opening cannot be purchased twice. Test the simulation fallback and keep the captioned video ready. Confirm that the published video shows the current Deposit Rescue flow.

## Startup hypothesis and alternatives

The hypothesis is that a conditional refund gives cancelling customers a reason to bring a suitable replacement, while linking payment, completion and refund saves businesses manual coordination. The cancelling customer's network is a potential distribution channel alongside the business's waitlist. It does not guarantee demand or prove a friend is a suitable customer.

The initial pilot would target independent appointment businesses that take deposits and manage cancellations in chat. Measure whether customers share, replacements complete, staff time is saved and refunds create support work. Ask owners to try the proposed S$20/month plan. Five paid subscriptions is the first-S$100 route, not achieved traction.

Refund-if-resold policies already exist: [Wildhive Callow Hall publishes one for treatment and bike-rental slots](https://callowhallwildhive.onejourney.travel/cancellation-policy). This is evidence of the underlying pattern, not a GhostSlot partnership or an identical completion-gated workflow. [Fresha offers WhatsApp waitlist notifications](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates), and [Stripe Payment Links support a payment limit](https://docs.stripe.com/payment-links/customize). GhostSlot does not claim to invent refundable cancellations, waitlists or one-use payments. It tests whether customer-assisted replacement and conditional refunds can be simple enough to operate together without migrating a whole calendar. Defensibility and willingness to pay remain unproven.

Before real-money use, add merchant authentication, genuine original-payment linkage and consent, merchant-specific payment routing, scheduling integration, operational reconciliation, abuse controls and agreed cancellation/refund policies. This prototype is not ready for live payments.

## Supporting consumer discovery

**Real availability** searches public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). They are not GhostSlot partners; their openings are not verified cancellations and cannot start Deposit Rescue. Real booking and payment remain on Bookwhen.

The adapter checks up to eight upcoming event pages per source within 31 days, from the first published schedule page. It requires published InStock status and usable ticket availability. Searches share a two-minute cache; **Check & continue** rechecks with a maximum 15-second cache. Prices may depend on eligibility/packages; missing prices remain unknown. Source failures and stale results are explicit. Providers determine final availability.

The **Marketplace demo** uses fictional inventory and a sample JSON feed. Repeat imports are deduplicated and held/booked slots preserved. Imported availability becomes stale after 15 minutes; it does not reserve an external calendar. Carousell is not connected. Search interpretation uses deterministic rules, not an LLM or unrestricted web search.

## Source map

- `components/deposit-rescue.tsx` and CSS — original deposit, replacement and business outcome.
- `app/rescue/page.tsx` and CSS — private cancelling-customer tracker and referral message.
- `app/page.tsx`, `components/recovery-flow.tsx`, `components/slot-share.tsx`, `app/recovery.css` — merchant dashboard, ordinary offers, sharing and completion.
- `app/claim/page.tsx` — public replacement booking page.
- `app/demo/page.tsx` — showcase, video and trial instructions.
- `lib/server.ts` — rescue state, atomic claims, Stripe Checkout/PaymentIntents/refunds and webhooks.
- `lib/model.ts` — typed rescue state, integer SGD cents and dashboard calculations.
- `db/schema.ts`, `drizzle/` — schema and migrations.
- `scripts/test-server.mjs` — offline integration tests.
- `lib/live.ts`, `components/live-search.tsx`, `app/api/live-search/route.ts` — public-source discovery.
- `lib/search.ts`, `components/search-experience.tsx` — fictional marketplace and sample feed.
- `public/images/`, `IMAGE-PROMPTS.md` — generated fictional business photos and prompts.

## Stripe references

[Checkout](https://docs.stripe.com/checkout/quickstart) · [Fulfillment](https://docs.stripe.com/checkout/fulfillment) · [Refunds](https://docs.stripe.com/refunds) · [Testing](https://docs.stripe.com/testing)

Built for Hack the Halls: **Your First S$100**.
