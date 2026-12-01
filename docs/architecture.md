# GhostSlot architecture

GhostSlot is one Next.js-style app (built with [vinext](https://www.npmjs.com/package/vinext), Vite + React Server Components) deployed to **Cloudflare Pages**, backed by a **Cloudflare D1** (SQLite) database, with a tiny **cron Worker** that keeps offers moving when nobody has a page open. Payments, payouts and GhostSlot's own subscription all run on **Stripe (test mode only)**.

```mermaid
flowchart LR
    subgraph People
        O["Business owner<br/>/setup · /dashboard"]
        C["Customer<br/>/waitlist · /offer · inbox"]
        V["Anyone<br/>/first-100"]
    end
    subgraph CF["Cloudflare"]
        APP["GhostSlot app<br/>vinext on Pages"]
        DB[("D1 · SQLite")]
        CRON["ghostslot-cron Worker<br/>every minute"]
    end
    subgraph ST["Stripe · test mode"]
        CO["Checkout"]
        CX["Connect Express"]
        BL["Billing + portal"]
        WH["Signed webhooks"]
    end
    RS["Resend email"]
    WA["WhatsApp<br/>Twilio or Meta"]
    GH["GitHub Actions<br/>backup tick, OIDC"]

    O --> APP
    C --> APP
    V --> APP
    APP <--> DB
    CRON -- "POST /api/internal/tick" --> APP
    GH -. "backup" .-> APP
    APP --> CO
    APP --> CX
    APP --> BL
    CO --> WH
    CX --> WH
    BL --> WH
    WH -- "POST /api/webhook" --> APP
    APP -- "optional" --> RS
    APP -- "optional" --> WA
```

## Request flow

All API calls go through one catch-all route, `app/api/[...path]`, into `lib/server.ts`. The handler reads the workspace from a cookie (or a private bearer token), runs the action against D1 and returns a fresh snapshot of the workspace state.

Key ideas:

- **One offer at a time.** A recovery campaign (`auto_campaigns`) holds at most one active offer. A pass or an expired offer window advances to the next eligible request. Requests are ordered VIP first, then by join order.
- **Exact matching.** A request matches an opening only on the exact service, business/area, a date (or a date range of up to 14 days), the time window and the customer's maximum budget. A price drop can bring more requests into range; they queue behind anyone already waiting.
- **Atomic claims.** Claiming is a conditional `UPDATE … WHERE status='released'`. If another claim got there first, the server answers **HTTP 409** and no second Checkout is created.
- **Payment confirms, not the redirect.** A booking becomes `paid` only after a signed Stripe webhook or server-side verification of the Checkout Session (amount, currency, metadata). The success URL alone proves nothing.
- **Progress without a browser.** Every page read reconciles campaign state, and the cron Worker POSTs `/api/internal/tick` every minute. The tick is public but throttled (one run per 45 s) and does only what an open page would do. A GitHub Actions workflow authenticated with short-lived OIDC is kept as a backup; a shared lock prevents overlap.

## API surface

Grouped list of the actions handled in `lib/server.ts` (all under `/api/`).

| Area | Actions |
|---|---|
| Workspace and state | `state`, `business-create`, `business-resume`, `business-service`, `service-archive`, `demo-start`, `reset` |
| Waitlist | `waitlist`, `waitlist-status`, `request`, `business-vip` |
| Openings and refill | `business-recovery`, `auto-start`, `auto-stop`, `auto-pause`, `auto-resume`, `slot-price-drop`, `duplicate`, `release`, `withdraw`, `share` |
| Offers and booking | `offer`, `claim`, `checkout`, `cancel-checkout`, `verify`, `simulate`, `complete`, `refund` |
| GhostSlot plan (Stripe Billing) | `plan-start`, `plan-check`, `plan-portal`, `plan-cancel` |
| Payouts (Stripe Connect) | `connect-start`, `connect-check`, `connect-dashboard` |
| Public tracker | `first-100` |
| Webhooks and messaging | `webhook`, `whatsapp/twilio`, `whatsapp/meta`, `email/unsubscribe` |
| Background | `internal/tick`, `internal/refill` |
| Optional Deposit Rescue | `rescue`, `rescue-start`, `rescue-retry` |
| Secondary discovery | `import-feed`, plus `app/api/live-search` |

## Pages

| Path | Purpose |
|---|---|
| `/` (also `/demo`) | Landing page with the guided, resettable demo |
| `/setup` | Create an empty business workspace; private owner restore link |
| `/dashboard` | Owner dashboard: services, waitlist, openings, refill, insights, monthly report, plan, payouts |
| `/waitlist?token=…` | Public waitlist signup for one business |
| `/waitlist/status?token=…` | A customer's private inbox |
| `/offer` | A single offer, claimable through Stripe Checkout |
| `/claim` | Public booking page for a shared slot link |
| `/poster?token=…` | Printable A4 QR poster for the waitlist link |
| `/first-100` | Public "Your first S$100" tracker, read from Stripe |
| `/rescue` | Optional Deposit Rescue tracker |

## Data

Schema lives in `db/schema.ts` (Drizzle) with SQL migrations in `drizzle/` (`0000` … `0011`). Some small state, such as the GhostSlot plan (`plan:<workspace>`), the cached `/first-100` numbers and Stripe object ids created once (FOUNDER promotion code, billing-portal configuration), is stored as JSON in the `worker_state` table and needs no migration.

## Stripe objects

| Stripe product | How GhostSlot uses it |
|---|---|
| Checkout (`mode: payment`) | Customer pays the opening's price in SGD. 30-minute session expiry; local hold has a 1-minute reconciliation buffer. Idempotency key = hold id. |
| Connect Express | Each business clicks **Set up payouts**; once Stripe enables charges, bookings become destination charges (`transfer_data.destination`) with no application fee. Refunds reverse the transfer. |
| Billing (`mode: subscription`) | GhostSlot's own plan: S$20/month, 14-day free trial, promotion codes allowed (`FOUNDER` = 100% off once, i.e. first month free). |
| Billing portal | **Manage billing**: invoices, payment method, cancel at period end. |
| Subscriptions list | `/first-100` counts active/past-due subscriptions as monthly revenue and trialing ones as pipeline. |
| Webhooks | `checkout.session.*`, `customer.subscription.*`, `refund.*` on the platform endpoint, plus `account.updated` on a Connect endpoint. Signatures are verified; live-mode events are rejected. |
