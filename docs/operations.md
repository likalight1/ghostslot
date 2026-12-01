# GhostSlot operations reference

Long-form reference moved out of the README: Stripe test setup, email and WhatsApp alerts, the background timer, the optional Deposit Rescue flow, secondary discovery, verification history and known limits. For deployment see [DEPLOY.md](../DEPLOY.md); for WhatsApp see [WHATSAPP-SETUP.md](../WHATSAPP-SETUP.md).

- [Owner and customer links](#owner-and-customer-links)
- [Stripe test payments](#stripe-test-payments)
- [Stripe Connect payouts](#stripe-connect-payouts)
- [GhostSlot plan (Stripe Billing)](#ghostslot-plan-stripe-billing)
- [Email offer alerts](#email-offer-alerts)
- [WhatsApp and background status](#whatsapp-and-background-status)
- [Optional: Deposit Rescue](#optional-deposit-rescue)
- [Secondary discovery](#secondary-discovery)
- [Verification history](#verification-history)
- [Known limits as of 1 December 2026](#known-limits-as-of-1-december-2026)

## Owner and customer links

1. Open **Set up your business** at `/setup`. Enter a business name and area. The workspace starts empty, without sample services or customers.
2. Save your **private owner restore link** (`/setup#key=…`). Anyone with this bearer link can restore access to the workspace. Keep it private; it is not the customer signup link or verified business authentication.
3. Add services with a name, category, duration and SGD price. Matching never substitutes a different service just because its category is the same.
4. Share the business's **public waitlist link** (`/waitlist?token=…`), or print the **QR poster** (`/poster?token=…`) for the counter. A customer chooses an exact service, one day or a date range of up to 14 days, available-from/until times, a maximum budget and an alias, and explicitly consents to storing preferences and showing offers. No email or phone number is required.
5. The customer saves their **private inbox link** (`/waitlist/status?token=…`). It shows persisted preferences and offers, polls while open and supports leaving the waitlist. Leaving does not cancel an existing booking.
6. In the owner workspace, enter a cancelled appointment for one of your services. This records the opening in GhostSlot; it does not cancel or synchronise an external booking.
7. Start automatic refill. Eligible consented requests receive sequential offers, VIPs first. Suitable customers joining later can enter matching on subsequent checks. A pass or expired window advances to the next request; only one offer is active. A last-minute price drop (10, 20 or 30% off the listed price) re-matches customers whose budget now fits.
8. The customer pays through Stripe test Checkout. Checkout holds the slot and pauses progression; confirmed payment stops the campaign. The customer can add the booking to their calendar with an `.ics` file. The owner marks the service complete to record booking value.

Only the public signup link (and its poster) is intended for broad sharing. Production identity verification, account recovery and live merchant onboarding remain future work.

## Stripe test payments

1. Obtain your own Stripe sandbox secret key. Never commit it or paste it into chat.
2. Copy `.env.example` to the ignored `.dev.vars`. Set `STRIPE_SECRET_KEY` to `sk_test_`, `rk_test_` or `rkcs_test_` credentials with Checkout, PaymentIntent and refund permissions.
3. Set `APP_URL=http://localhost:5173`. Leave `STRIPE_CONNECTED_ACCOUNT_ID` unset and restart.
4. For local webhooks, run `stripe listen --forward-to localhost:5173/api/webhook`, set its secret as `STRIPE_WEBHOOK_SECRET`, and restart. On hosting, use the public `/api/webhook` endpoint and its own signing secret.
5. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted`, `refund.created`, `refund.updated` and `refund.failed`.
6. Open an eligible offer and pay with test card `4242 4242 4242 4242`, any future expiry and any three-digit CVC. Verify campaign stop, merchant payment state and completed booking value.

No real money moves. Live keys and events are rejected. Checkout expires after 30 minutes; its local hold has a one-minute reconciliation buffer. A success URL alone does not prove payment. Browse on the same host as `APP_URL` (`127.0.0.1` versus `localhost`), otherwise the Stripe return lands on a different cookie origin.

## Stripe Connect payouts

Each business clicks **Set up payouts** on its dashboard. That creates its own Stripe connected account (Express Dashboard, Stripe-hosted onboarding). Once Stripe enables charges, customer payments for that business are **destination charges** to its account with **no GhostSlot application fee**. Refunds reverse the transfer. Before onboarding finishes, payments stay on the platform test account.

- Optional second webhook endpoint scoped to **Connected accounts** (event `account.updated`) with its own `STRIPE_CONNECT_WEBHOOK_SECRET`. Without it, the dashboard re-checks status when the owner returns from Stripe.
- Test onboarding data: SMS code `000-000`, ID number `000000000`, date of birth `1901-01-01`, and Stripe's test bank details.
- `STRIPE_CONNECTED_ACCOUNT_ID` is only a fallback for businesses that have not set up payouts. Leave it unset.
- Deposit Rescue rejects Connect routing; its test funds and refunds belong to the platform test account.

Live check on 1 December 2026: **Set up payouts** created a connected account in the GhostSlot sandbox and returned Stripe's onboarding link. Finishing onboarding and a payment routed to that account have been tested offline only.

## GhostSlot plan (Stripe Billing)

Business dashboards include GhostSlot's own **S$20/month** plan as a Stripe Billing subscription in test mode:

- `plan-start` opens subscription Checkout with a **14-day free trial** and promotion codes enabled. The **`FOUNDER`** code (100% off, once) gives the first month free; it is created once in the Stripe test account.
- `plan-check` confirms the subscription on return from Checkout; `customer.subscription.updated` / `.deleted` webhooks keep it in sync.
- `plan-portal` opens the Stripe **billing portal** (**Manage billing**): invoices, payment method, cancel at period end.
- `plan-cancel` cancels directly.
- State is stored under `plan:<workspace>` in `worker_state` (no migration).

The public **`/first-100`** tracker lists subscriptions from Stripe, counts active and past-due ones as monthly revenue and trialing ones as pipeline, and caches the result in `worker_state`. Booking value refilled for businesses is shown separately: it is the businesses' money, not GhostSlot revenue.

## Email offer alerts

Customers can opt in to an email when they get an offer, either on the signup form or later on their private page. The option appears only when `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL` are set; otherwise no address is collected. Only business-workspace requests with waitlist consent and separate email consent are emailed. Sample-workspace customers never are.

- One email per offer, queued in `email_outbox` and sent with a Resend idempotency key, so retries cannot double-send. Rate limits and server errors retry up to three attempts; other errors fail and show on the customer's page and the owner's offer row.
- Pending alerts are cancelled if the offer closes, the customer leaves the waitlist, or they unsubscribe. Every email has an unsubscribe link (`/api/email/unsubscribe`) and a `List-Unsubscribe` header.
- `EMAIL_MAX_DAILY_MESSAGES` (default 100) caps sends per day.
- `node scripts/test-email.mjs` runs the whole flow against the real migrations in in-memory SQLite with a fake Resend endpoint. No email is sent.
- Deploying needs migration `drizzle/0009_kind_brother_voodoo.sql` applied to D1.

"Sent" means Resend accepted the email, not that it reached the inbox. Delivery has not been verified on the demo because no Resend key is configured.

## WhatsApp and background status

Optional WhatsApp alerts use separate consent and signed inbound pairing; numbers stay server-side and appear masked. Meta Cloud API and Twilio adapters are implemented, but **no sender is configured on the demo and live delivery is not verified**. Follow [WHATSAPP-SETUP.md](../WHATSAPP-SETUP.md). Provider acceptance or sent status is not proof of delivery; require a verified delivered/read callback. Outside the 24-hour reply window an approved template is required. Customers can disable alerts or send STOP.

The offline `scripts/test-whatsapp.mjs` and `scripts/test-background.mjs` suites pass without sending external messages. They cover configuration gating, signed inbound pairing and status callbacks, STOP, deduplication, uncertain sends, background progression and GitHub OIDC checks.

The main background timer is the Cloudflare cron Worker in `cron-worker/` (deployed with the site, every minute, calls the public throttled `/api/internal/tick`). As a backup, set `REFILL_SCHEDULER_ENABLED=1` and use the trusted `.github/workflows/refill.yml` job, which authenticates with short-lived OIDC tokens, not a shared cron secret. Check **Delivery & background** on the dashboard for the last successful tick.

Hosted background verification: a [successful authenticated run](https://github.com/likalight1/ghostslot/actions/runs/46236610383) on 29 November 2026 expired one offer with zero processing errors and no dashboard/customer reads during the check. The cron Worker was verified on 1 December 2026 from the live database's last-run time.

## Optional: Deposit Rescue

Deposit Rescue is a separate, optional sample flow. It is not required for automatic waitlist refill.

Fictional Alex has an S$20 deposit on an S$80 cancelled appointment. Alex's private portal provides a public replacement link to share with a friend. The friend pays S$80. Only after the business marks the replacement completed does GhostSlot refund Alex's original S$20 PaymentIntent, not the friend's payment.

The ledger is **S$20 original deposit + S$80 replacement − S$20 original refund = S$80 retained before costs**. Payment alone does not refund the original deposit; a replacement refunded before completion does not trigger the conditional refund.

The original Stripe deposit is an explicit test fixture created with Stripe's `pm_card_visa`, not a real saved card or imported booking. Simulation is labelled and creates no Stripe payment or refund. Private and public links use separate random bearer tokens; neither exposes merchant controls or payment identifiers. Durable attempt keys protect retries, and completion replay cannot create a second refund. "Held deposit" means a captured test payment retained until refunded, not escrow or an authorization hold.

[Separate Deposit Rescue recording](https://getghostslot.pages.dev/DepositRescue-demo.mp4).

## Secondary discovery

**Real availability** reads public Bookwhen schedules for [Happy Cycle](https://bookwhen.com/happycycle) and [Muckypups](https://bookwhen.com/muckypups-kids). They are not partners; openings are not verified cancellations and cannot run recovery campaigns. Booking and payment remain with the providers. The adapter checks up to eight event pages per source within 31 days, requires published InStock status, caches searches for two minutes and **Check & continue** for at most 15 seconds.

The secondary marketplace uses fictional inventory and a sample JSON feed. Imports deduplicate and preserve held/booked slots; imported data becomes stale after 15 minutes. Search uses deterministic rules, not unrestricted web search.

## Verification history

| Check | Result |
|---|---|
| Guided demo payment through Stripe Checkout (test card 4242) | Verified 1 Dec 2026 in the dedicated GhostSlot sandbox: signed `checkout.session.completed` delivered with HTTP 200, booking went paid then completed |
| Double booking | Guided demo's "Try to book it again" gets HTTP 409 |
| GhostSlot S$20/month plan | Verified 1 Dec 2026: subscribe, confirm on return, cancel |
| Connect onboarding link | Verified 1 Dec 2026; routed payment tested offline only |
| Cron Worker tick | Verified 1 Dec 2026 from the live database's last-run time |
| Email and WhatsApp | Offline tests only; no live delivery |

Offline tests run the handler and Stripe SDK against SQLite with a fake HTTP transport. They are regression evidence, not a substitute for Stripe end-to-end tests.

## Known limits as of 1 December 2026

- **Scheduler timing:** the cron Worker runs every minute, so an expired offer moves on within about a minute. The backup GitHub workflow is set to a five-minute cron, but its observed runs arrived hours apart. Treat unattended progression as best-effort.
- **No live money:** no live payments, payouts or live subscription billing. No paying businesses yet.
- **Identity:** a workspace is a cookie plus a private bearer restore link, not verified identity.
- **No calendar sync:** GhostSlot does not read or change a business calendar. The `.ics` download is a one-off file for the customer.
- **One shared sender:** WhatsApp and email use one demo-wide sender, not production multi-tenant onboarding.

Before real-money pilots: robust identity and access recovery, production sender onboarding, calendar connections, live-mode Connect review, reconciliation, support and abuse controls, and agreed policies with businesses. This prototype is not production ready.
