<div align="center">

<a href="https://getghostslot.pages.dev">
  <img src="docs/banner.svg" alt="ghostslot. Cancelled appointment. Recovered revenue." width="100%" />
</a>

<h3>Refill last-minute cancellations, one paid offer at a time.</h3>

<p>GhostSlot matches a cancelled appointment to the business's own waitlist, offers it to <b>one</b> customer at a time, and lets the first one who <b>pays through Stripe Checkout</b> claim it. No broadcasts, no double bookings, no owner chasing.</p>

<p>
  <a href="https://getghostslot.pages.dev"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-getghostslot.pages.dev-7cf2b0?style=for-the-badge&logo=cloudflarepages&logoColor=white&labelColor=0c2e22" /></a>
</p>

<p>
  <img alt="Stripe Checkout, Connect, Billing" src="https://img.shields.io/badge/Stripe-Checkout%20%C2%B7%20Connect%20%C2%B7%20Billing-635BFF?logo=stripe&logoColor=white" />
  <img alt="Stripe test mode only" src="https://img.shields.io/badge/Stripe-test%20mode%20only-f5a623" />
  <img alt="Cloudflare Workers, Pages and D1" src="https://img.shields.io/badge/Cloudflare-Workers%20%C2%B7%20Pages%20%C2%B7%20D1-F38020?logo=cloudflare&logoColor=white" />
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" />
  <img alt="Tests passing" src="https://img.shields.io/badge/tests-passing-2ea44f" />
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-7cf2b0" /></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-7cf2b0" /></a>
  <img alt="Hack the Halls 2026" src="https://img.shields.io/badge/Hack%20the%20Halls-2026-2fb8ff" />
</p>

<p>
  <a href="https://getghostslot.pages.dev"><b>Live demo</b></a> ·
  <a href="https://getghostslot.pages.dev/first-100"><b>Your first S$100 tracker</b></a> ·
  <!-- VIDEO_LINK: replace docs/ below with the final video URL -->
  <a href="docs/"><b>Video</b></a> ·
  <a href="docs/architecture.md"><b>Docs</b></a> ·
  <a href="https://getghostslot.pages.dev/setup"><b>Set up a business</b></a>
</p>

</div>

> [!NOTE]
> **Hackathon prototype.** All payments, payouts and subscriptions run in **Stripe test mode**. No real money moves and there are **no paying customers yet**. Recovered booking value belongs to the business; it is not GhostSlot revenue.

<br/>

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/01-landing.png" alt="GhostSlot landing page with the guided demo" /><br/><sub><b>Landing + guided demo</b></sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/26-insights-report.png" alt="Owner dashboard with recovery insights" /><br/><sub><b>Owner dashboard</b></sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/first-100.png" alt="Public Your first S$100 tracker" /><br/><sub><b>Live "Your first S$100" tracker</b></sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/poster.png" alt="Printable QR waitlist poster" /><br/><sub><b>Printable QR waitlist poster</b></sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/13-jamie-offer-mobile.png" alt="Customer offer on a phone" width="320" /><br/><sub><b>A customer's offer, on their phone</b></sub></td>
  </tr>
</table>

## Contents

- [Why GhostSlot](#why-ghostslot)
- [Features](#features)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Business model: your first S$100](#business-model-your-first-s100)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Deploy](#deploy)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Privacy and limitations](#privacy-and-limitations)
- [Contributing](#contributing)
- [License and acknowledgements](#license-and-acknowledgements)

## Why GhostSlot

A client cancels their 6pm appointment an hour before. For a small salon that is S$80 of chair time gone, unless the owner stops working and messages people one by one. Most don't, so the slot stays empty.

Existing tools mostly **broadcast** the opening or **alert staff**, then leave the race (or the follow-up) to people. GhostSlot takes a narrower approach:

- **One offer at a time.** The opening goes to the best-fitting customer first (VIPs first, then join order). If they pass or the timer runs out, it moves on automatically.
- **Payment claims the slot.** A reply is not a commitment; a Stripe Checkout payment is. The slot is held during Checkout and a second claim gets HTTP 409.
- **Exact fit only.** Nobody gets an offer they can't use: exact service, date or date range, time window and budget.
- **An add-on, not a new booking system.** The business keeps its calendar and shares one waitlist link (or a QR poster) with its own customers.

| | GhostSlot | [Fill The Chair][ftc] | [Booksy][booksy] | [Square Appointments][square] | [Mangomint][mangomint] |
|---|:---:|:---:|:---:|:---:|:---:|
| Tells someone when a cancellation opens | ✅ | ✅ | ❔ | ✅ | ✅ |
| Who is told | One matched customer at a time | Everyone following the salon's WhatsApp Channel | ❔ | Waitlisted clients (optional setting) | Front desk / staff |
| Automatically moves to the next customer on pass or timeout | ✅ | — first-come, first-served | ❔ | ❔ | — staff decide next steps |
| Customer claims the slot by paying | ✅ Stripe Checkout | ❔ | ❔ | ❔ | ❔ |
| Built-in double-booking refusal on claim | ✅ HTTP 409 | ❔ | ❔ | ❔ | ❔ |

<sub>✅ yes · — no (per the linked source) · ❔ not stated in the linked source. Based on each vendor's public page as of December 2026; features change, so check the source. Booksy's help page could not be read automatically when this table was written, so its row reflects only that it has a waitlist. Similar waitlist features also exist elsewhere, for example <a href="https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates">Fresha's automated waitlist updates</a>. GhostSlot does not claim to have invented automatic waitlists; whether its approach wins customers is unproven.</sub>

[ftc]: https://fillthechair.com/
[booksy]: https://support.booksy.com/hc/en-gb/articles/16463469277714-How-does-the-waitlist-work
[square]: https://squareup.com/help/us/en/article/7923
[mangomint]: https://mangomint.com/blog/intelligent-waitlist-is-here

## Features

<table>
<tr>
<td width="50%" valign="top">

**For the business owner**

- 🎯 **Exact matching**: service, date or flexible date range (up to 14 days), time window and budget
- 👥 **Multi-staff openings**: two stylists free at the same time can each list an opening
- 👻 **Sequential offers**: one customer at a time, auto-advance on pass or timeout
- ⭐ **VIP customers**: star a regular and they are offered openings first
- 📉 **Last-minute price drop**: −10%, −20% or −30% re-matches customers with lower budgets, or **automatic**: the price steps down as the time nears (−10% inside 3 h, −20% inside 90 min, the owner's floor inside 45 min), never below the floor
- 🤝 **Referral link**: owners share `/setup?ref=…` with other salons and see how many joined
- 📊 **Recovery insights**: fill rate, median time to fill, passes and timeouts
- 🧾 **Monthly report**: completed revenue vs paid-not-yet-done, with "Copy report"
- 🖨️ **Printable QR poster** (`/poster?token=…`) for the front desk
- 💸 **Stripe Connect Express payouts**: destination charges; Stripe's card fee (3.4% + S$0.50) is passed through at cost as the application fee, **no GhostSlot commission**
- 🔑 **Owner sign-in**: 30-day sliding session, recovery key, and emailed login links (when email is on)
- ⚡ **Instant Payouts** button: send the available balance to an eligible debit card (Stripe decides eligibility)
- 📆 **Private calendar feed**: subscribe to paid GhostSlot bookings in Google, Apple or Outlook Calendar; rotating the address turns the old one off
- 🔁 **Re-offer a refunded time** in one click; customers can ask to cancel from their private page

</td>
<td width="50%" valign="top">

**For the customer and the platform**

- 💳 **Stripe Checkout with cards and PayNow**: one tap from the offer alert straight to Checkout; signed webhooks confirm payment
- 🔒 **Double-payment protection**: atomic hold, second claim gets **409**; an abandoned Checkout releases the slot 8 minutes after the offer window; a payment that arrives after the hold was lost is refunded automatically
- ⏳ **Real-world timing**: openings need 30 minutes' notice; offer windows are 5–15 minutes and shrink to 3 minutes when the appointment is under 45 minutes away
- 📅 **Add to calendar** with an `.ics` file (Singapore time)
- ✉️ **Email alerts** via Resend and 💬 **WhatsApp alerts** via Twilio or Meta: built, opt-in, configuration optional
- ⏱️ **Cloudflare cron Worker** every minute: offers advance with no page open
- 🧪 **14 days free from signup (no card)**, then offers need the S$20/month plan; **`FOUNDER`** promo code and **Manage billing** portal
- 📈 **Public `/first-100` tracker**: counts only invoices Stripe marked paid
- 🛡️ **Abuse and privacy controls**: per-IP rate limits, bot honeypot, optional Cloudflare Turnstile, one request per email and service, owners never see budgets or emails, [privacy notice](https://getghostslot.pages.dev/privacy) with 30-day retention
- 🕹️ **Guided demo**: resettable walkthrough on the real API with a fictional salon

</td>
</tr>
</table>

## How it works

```mermaid
sequenceDiagram
    autonumber
    actor Owner
    participant GS as GhostSlot
    actor Customer
    participant SC as Stripe Checkout

    Owner->>GS: Enter a cancelled appointment
    GS->>GS: Match consented waitlist requests (VIPs first)
    loop One offer at a time
        GS->>Customer: Offer (private inbox, optional email or WhatsApp)
        Customer-->>GS: Pass, or the offer window expires
    end
    GS->>Customer: Offer to the next eligible customer
    Customer->>GS: Claim
    GS->>GS: Hold the slot atomically (any other claim gets 409)
    GS->>SC: Create Checkout Session (destination charge if payouts are set up)
    Customer->>SC: Pay with a test card
    SC-->>GS: checkout.session.completed (signed webhook)
    GS->>GS: Mark paid and stop the campaign
    GS-->>Customer: Booking confirmed, .ics download
    Owner->>GS: Mark the service complete
    GS-->>Owner: Recovered booking value recorded
```

<details>
<summary><b>Step by step for a real business</b></summary>

1. **Set up** at `/setup`: business name and area. Save the private owner restore link (`/setup#key=…`); it is a bearer link, not the customer link.
2. **Add services** with name, category, duration and SGD price.
3. **Share** the public waitlist link (`/waitlist?token=…`) or print the QR poster. Customers pick a service, one day or a date range, a time window, a maximum budget and an alias, and explicitly consent. No email or phone is required.
4. **Customers keep** their private inbox link (`/waitlist/status?token=…`).
5. **Enter a cancellation** and start automatic refill. Offers go out one at a time; optionally drop the price by 10–30% if nobody bites.
6. **The customer pays** through Stripe test Checkout. Payment stops the campaign.
7. **Mark the service complete** to record the booking value in insights and the monthly report.

Full details: [docs/operations.md](docs/operations.md#owner-and-customer-links).

</details>

<details>
<summary><b>Try the guided demo</b></summary>

Open [getghostslot.pages.dev](https://getghostslot.pages.dev) and press **Try the demo**. It takes one cancellation from matching to a sequential offer, a pass, a Stripe test payment (card `4242 4242 4242 4242`), a refused double booking (HTTP 409) and recovered revenue. You can switch between the business dashboard and each customer's phone. It runs on the real API with a fictional sample salon and a shortened offer window, and you can reset it at any time. A labelled "Simulate the payment" path keeps the demo working if the network is slow.

</details>

## Architecture

```mermaid
flowchart LR
    subgraph People
        O["Business owner<br/>/setup · /dashboard"]
        C["Customer<br/>/waitlist · /offer · inbox"]
        V["Anyone<br/>/first-100"]
    end
    subgraph CF["Cloudflare"]
        APP["GhostSlot app<br/>Next.js via vinext on Pages"]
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

    O --> APP
    C --> APP
    V --> APP
    APP <--> DB
    CRON -- "POST /api/internal/tick" --> APP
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

All API calls go through one catch-all route into `lib/server.ts`, which runs each action against D1 and returns a fresh workspace snapshot. Claims are conditional `UPDATE`s, so only one can win. A booking becomes paid only after a signed webhook or server-side verification of the Checkout Session. A GitHub Actions workflow authenticated with short-lived OIDC remains as a backup timer.

Route list, data model and Stripe object details: **[docs/architecture.md](docs/architecture.md)**.

## Tech stack

| Layer | Technology |
|---|---|
| App | React 19, Next.js 16 APIs via [vinext](https://www.npmjs.com/package/vinext) (Vite), TypeScript 5.9, Tailwind CSS 4, shadcn/ui, lucide icons |
| Hosting | Cloudflare Pages + Workers, `ghostslot-cron` Worker (`* * * * *`) |
| Database | Cloudflare D1 (SQLite), Drizzle ORM and migrations |
| Payments | Stripe Checkout, Connect Express (destination charges), Billing + customer portal, signed webhooks |
| Messaging | Resend (email), Twilio or Meta Cloud API (WhatsApp) — optional |
| Extras | `qrcode-generator` for the poster, `.ics` calendar export, Zod validation |

## Business model: your first S$100

Businesses are the paying customers: **S$20 per business per month, no commission** on their customers' bookings.

> **5 businesses × S$20/month = S$100 in monthly subscription revenue.**

- **14-day free trial**, then S$20/month through Stripe Billing.
- **`FOUNDER`** promotion code: first month free for early salons.
- **Manage billing** opens the Stripe customer portal (invoices, payment method, cancel at period end).
- The public **[`/first-100`](https://getghostslot.pages.dev/first-100)** tracker reads subscriptions live from Stripe: active subscriptions count as revenue, trials count as pipeline. Booking value refilled for businesses is shown separately because it is **their** money, not ours.

> [!IMPORTANT]
> This is a pricing hypothesis. Everything runs in **Stripe test mode**; there are **no paying businesses or pilots**, and willingness to pay and retention are unvalidated.

## Quick start

**Requirements:** Node.js 22.13+, npm, a browser. Optional: a Stripe test-mode account and the [Stripe CLI](https://docs.stripe.com/stripe-cli).

```sh
git clone https://github.com/likalight1/ghostslot.git
cd ghostslot
npm ci
cp .env.example .dev.vars   # then add your Stripe *test* key
npm run build
```

Apply **all SQL files in `drizzle/` in filename order** to a fresh local D1 database, then start the dev server (PowerShell):

```powershell
Get-ChildItem -LiteralPath drizzle -Filter *.sql | Sort-Object Name | ForEach-Object {
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "Migration failed: $($_.Name)" }
}
npm run dev -- --port 5173
```

Open <http://localhost:5173/> for the guided demo or <http://localhost:5173/setup> to create a business.

For local webhooks:

```sh
stripe listen --forward-to localhost:5173/api/webhook   # put the whsec_… into STRIPE_WEBHOOK_SECRET
```

<details>
<summary><b>Local development notes</b></summary>

- Apply each migration once; on an existing database, apply only new ones. Local data persists in the ignored `.wrangler/` state.
- Browse on the same host as `APP_URL` (`localhost` vs `127.0.0.1`), otherwise the Stripe return lands on a different cookie origin.
- Use `sk_test_`, `rk_test_` or `rkcs_test_` keys with Checkout, PaymentIntent and refund permissions. Live keys and events are rejected.
- Pay with `4242 4242 4242 4242`, any future expiry and any CVC.
- Full Stripe setup, including webhook events: [docs/operations.md](docs/operations.md#stripe-test-payments).

</details>

## Configuration

Copy `.env.example` to `.dev.vars` (local) or set these as Cloudflare secrets (hosted). Only the Stripe values are needed for payments; everything else is optional.

| Variable | Required | Purpose |
|---|:---:|---|
| `STRIPE_SECRET_KEY` | ✅ for payments | Stripe **test** secret key. Never use a live key. |
| `STRIPE_WEBHOOK_SECRET` | ✅ for payments | Signing secret for `/api/webhook` (from `stripe listen` or the dashboard endpoint) |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | | Signing secret of a second endpoint scoped to Connected accounts (`account.updated`) |
| `STRIPE_CONNECTED_ACCOUNT_ID` | | Destination for the **sample** salon's payments only. Real businesses are paid only into their own Connect account. |
| `APP_URL` | ✅ | Public origin for Checkout return URLs, e.g. `http://localhost:5173` |
| `REFILL_SCHEDULER_ENABLED` | | `1` enables the backup GitHub Actions (OIDC) scheduler |
| `RESEND_API_KEY` | | Turns on email alerts (with `EMAIL_FROM` and `APP_URL`) |
| `EMAIL_FROM` | | Sender on a domain verified in Resend |
| `EMAIL_MAX_DAILY_MESSAGES` | | Daily email cap (default `100`) |
| `WHATSAPP_PROVIDER` | | `twilio` or `meta` |
| `WHATSAPP_TWILIO_ACCOUNT_SID`, `WHATSAPP_TWILIO_AUTH_TOKEN`, `WHATSAPP_TWILIO_FROM` | | Twilio WhatsApp sender |
| `WHATSAPP_TWILIO_CONTENT_SID`, `WHATSAPP_TEMPLATE_FIELDS` | | Approved template for messages outside the 24h window |
| `WHATSAPP_TWILIO_SANDBOX_JOIN_CODE` | | Twilio sandbox join code shown to test customers |
| `WHATSAPP_META_*` | | Meta Cloud API alternative (access token, phone number id, app secret, verify token, graph version, sender, template) |
| `WHATSAPP_MAX_DAILY_MESSAGES` | | Daily WhatsApp cap (default `100`) |
| `TICK_SECRET` | | Shared secret between the site and the `ghostslot-cron` Worker for `/api/internal/tick` (set on both) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | | Turn on Cloudflare Turnstile on waitlist sign-up (`scripts/set-turnstile-secrets.ps1`) |

Email setup: [docs/operations.md](docs/operations.md#email-offer-alerts) · WhatsApp setup: [WHATSAPP-SETUP.md](WHATSAPP-SETUP.md)

## Deploy

GhostSlot deploys to your own Cloudflare account (free plan is fine) with one script that builds the app, applies pending D1 migrations, deploys to Pages and ships the `ghostslot-cron` Worker:

```powershell
npx wrangler login
npx wrangler d1 create ghostslot-db
node scripts/deploy-cloudflare.mjs --database-id <your-database-id> --pages   # add --dry-run to check first
npx wrangler pages secret put STRIPE_SECRET_KEY --project-name <your-project>
```

Then create the Stripe webhook endpoint at `https://<your-site>/api/webhook` and redeploy so secrets apply. Step-by-step guide, webhook events and Connect setup: **[DEPLOY.md](DEPLOY.md)**.

## Testing

All suites run offline: no real Stripe charges, emails or WhatsApp messages.

```sh
node scripts/test-server.mjs       # main integration suite
node scripts/test-email.mjs        # email alerts
node scripts/test-whatsapp.mjs     # WhatsApp adapters and pairing
node scripts/test-background.mjs   # scheduler and background progression
node scripts/test-live.mjs         # public availability parser
npx tsc --noEmit                   # type check
npm test                           # the four main suites (also run by GitHub Actions on every push)
npm run smoke                      # read-only checks against the live site
node scripts/recent-errors.mjs     # server errors recorded in the last 7 days (redacted)
npm run lint                       # ESLint
```

| Suite | Covers |
|---|---|
| `test-server.mjs` | Runs the real handler and Stripe SDK against SQLite with a fake HTTP transport: onboarding, exact matching, flexible date ranges, VIP order, price drop re-matching, sequential offers, pass/expiry, checkout holds, 409 double-booking refusal, signed webhooks, refunds, Connect onboarding and destination charges, Deposit Rescue |
| `test-email.mjs` | Opt-in, one email per offer, idempotency, retries, unsubscribe, daily cap (real migrations, fake Resend) |
| `test-whatsapp.mjs` | Configuration gating, signed inbound pairing and status callbacks, STOP, deduplication, uncertain sends |
| `test-background.mjs` | Background tick progression and GitHub OIDC checks |
| `test-live.mjs` | Bookwhen schedule parsing for the secondary discovery feature |

> These are regression tests, not a substitute for Stripe end-to-end checks. Hosted verification history is in [docs/operations.md](docs/operations.md#verification-history).

## Project structure

```text
ghostslot/
├── app/
│   ├── page.tsx              # landing page + guided demo (/demo renders the same page)
│   ├── setup/                # create a workspace, owner restore link
│   ├── dashboard/            # owner dashboard
│   ├── waitlist/             # public signup + private customer inbox (status/)
│   ├── offer/  claim/        # customer offer and public booking pages
│   ├── poster/               # printable QR waitlist poster
│   ├── first-100/            # public "Your first S$100" tracker
│   ├── rescue/               # optional Deposit Rescue tracker
│   └── api/[...path]/        # catch-all API route → lib/server.ts
├── components/               # dashboard cards, guided demo, insights, plan, payouts, report
├── lib/
│   ├── server.ts             # API handler: matching, offers, Stripe, webhooks, tick
│   ├── email.ts  whatsapp.ts notifications.ts scheduler-auth.ts
│   └── model.ts  live.ts  search.ts
├── db/schema.ts              # Drizzle schema
├── drizzle/                  # SQL migrations 0000–0011
├── cron-worker/              # ghostslot-cron: POSTs /api/internal/tick every minute
├── worker/                   # Cloudflare Worker entry
├── scripts/                  # deploy, test and setup scripts
├── .github/workflows/        # backup OIDC refill job
└── docs/                     # architecture, operations, banner, screenshots
```

## Roadmap

- [x] Business setup, services and public waitlist link
- [x] Exact matching with flexible date ranges
- [x] Sequential offers with automatic advance on pass or timeout
- [x] Stripe Checkout claims, signed webhooks, 409 double-booking protection
- [x] VIP customers, last-minute price drop, recovery insights, monthly report
- [x] Printable QR poster and `.ics` calendar download
- [x] Stripe Connect Express payouts (destination charges, no booking fee)
- [x] S$20/month plan with 14-day trial, `FOUNDER` code and billing portal
- [x] Public `/first-100` tracker from Stripe
- [x] Cloudflare cron Worker every minute
- [x] Email (Resend) and WhatsApp alerts, built and tested offline
- [x] Private calendar feed (iCal subscription) of refilled bookings
- [x] Instant Payouts, customer cancel requests, one-click re-offer
- [ ] Two-way calendar sync with existing booking systems
- [ ] Real owner accounts (verified identity and account recovery)
- [ ] Stripe live mode, after Connect review and reconciliation
- [ ] SMS alerts
- [ ] Verified live email and WhatsApp delivery with a production sender
- [ ] First five paying businesses

## Privacy and limitations

<details>
<summary><b>What we store and who can see it</b></summary>

- Customers join with an alias, an email (used only to resend their private link and, if they opt in, for alerts) and explicit consent. The business never sees the email or the exact budget. Leaving erases name and email; requests whose dates ended 30+ days ago are anonymised automatically. See [/privacy](https://getghostslot.pages.dev/privacy).
- Email and WhatsApp alerts each need **separate opt-in**. WhatsApp numbers are stored server-side after signed inbound pairing and shown masked. Every email has one-click unsubscribe; WhatsApp honours STOP.
- Owner restore links, customer inbox links and offer links are private random bearer tokens. Only the public waitlist link and its poster are meant to be shared.
- Sample-workspace customers are fictional fixtures and are never emailed.

</details>

<details>
<summary><b>Honest limitations (as of 2 December 2026)</b></summary>

- **Test mode only.** No live payments, payouts or subscription billing. **No paying businesses yet.**
- **Light accounts.** A workspace is a 30-day cookie plus a private restore key and optional emailed login links; it is not verified identity, and creating one does not verify a business.
- **No two-way calendar sync.** Entering a cancellation records it in GhostSlot; it does not read or change an external calendar. Paid bookings can be followed in any calendar app through the private iCal feed, which is read-only.
- **Alerts need a sender.** Email (Resend) and WhatsApp (Twilio sandbox) switch on with `scripts/set-email-secrets.ps1` and `scripts/set-whatsapp-secrets.ps1`. Until then, offers show only on the customer's private page. No SMS.
- **Connect.** Onboarding link creation is verified in the sandbox; a payment routed to a fully onboarded account, and Instant Payouts, have been tested offline only. Until a business finishes onboarding, its customers' payments stay on the platform account.
- **Timing is best-effort.** The cron Worker runs every minute; the GitHub backup can be delayed by hours. Open pages also advance offers.
- **Not production ready.** Real-money pilots need identity and recovery, production senders, calendar connections, live-mode Connect review, reconciliation, support and abuse controls.

More in [docs/operations.md](docs/operations.md#known-limits-as-of-1-december-2026).

</details>

<details>
<summary><b>Optional: Deposit Rescue and secondary discovery</b></summary>

GhostSlot also contains two optional, separate sample flows that are not needed for automatic refill: **Deposit Rescue** (a customer shares a replacement link; their original deposit is refunded only after the replacement is completed) and **Real availability** discovery from public Bookwhen schedules. Both are documented in [docs/operations.md](docs/operations.md#optional-deposit-rescue).

</details>

## Contributing

Issues and pull requests are welcome. Please read **[CONTRIBUTING.md](CONTRIBUTING.md)** first. In short: keep Stripe in test mode, never commit secrets, run the offline test suites and `npx tsc --noEmit`, and keep claims in docs honest.

## License and acknowledgements

GhostSlot is released under the [MIT License](LICENSE). Use it, fork it and build on it.

Built with [Stripe](https://stripe.com) ([Checkout](https://docs.stripe.com/checkout/quickstart) · [Fulfillment](https://docs.stripe.com/checkout/fulfillment) · [Connect](https://docs.stripe.com/connect) · [Billing](https://docs.stripe.com/billing) · [Testing](https://docs.stripe.com/testing)), [Cloudflare Workers, Pages and D1](https://developers.cloudflare.com/), [vinext](https://www.npmjs.com/package/vinext), [Drizzle](https://orm.drizzle.team/), [shadcn/ui](https://ui.shadcn.com/), [lucide](https://lucide.dev/), [Resend](https://resend.com) and [Twilio](https://www.twilio.com/). Sample business images were generated; prompts are in [`IMAGE-PROMPTS.md`](IMAGE-PROMPTS.md).

<div align="center">
<br/>
<sub>👻 Built for <b>Hack the Halls: Your First S$100</b> · <a href="https://getghostslot.pages.dev">getghostslot.pages.dev</a></sub>
</div>
