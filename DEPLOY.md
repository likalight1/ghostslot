# Deploy GhostSlot to your own Cloudflare account

GhostSlot is a Cloudflare Worker with a D1 (SQLite) database. You can run it on Cloudflare's free plan; no ChatGPT Sites needed. Every command runs from the `outputs/ghostslot` folder in PowerShell.

## 1. One-time setup

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up.
2. Sign the command line in (opens your browser):

   ```powershell
   npx wrangler login
   ```

3. Create the database and copy the `database_id` it prints:

   ```powershell
   npx wrangler d1 create ghostslot-db
   ```

## 2. Deploy

Live site: **https://getghostslot.pages.dev** (Cloudflare Pages project `getghostslot`, database `ghostslot-db`).

```powershell
node scripts/deploy-cloudflare.mjs --database-id 7448954f-fdf2-4969-9b6b-4e2d3121d257 --pages
```

This builds the app, applies every migration in `drizzle/` to the remote database (only the ones not yet applied), deploys to `https://getghostslot.pages.dev`, and deploys the background timer Worker `ghostslot-cron` (skip it with `--skip-cron`). Without `--pages` it deploys a Worker to `<name>.<your-subdomain>.workers.dev` instead. A "project already exists" message during a Pages deploy is expected.

Check without uploading anything: add `--dry-run`.

## 3. Secrets (once, after the first deploy)

The Stripe account is **GhostSlot** (its sandbox is "GhostSlot sandbox"). Use its **test** secret key from Developers → API keys. Each command prompts for the value, so nothing is saved in your shell history.

```powershell
npx wrangler pages secret put APP_URL --project-name getghostslot
```
Enter `https://getghostslot.pages.dev` (already set).

```powershell
npx wrangler pages secret put STRIPE_SECRET_KEY --project-name getghostslot
```

Then create the Stripe webhook (step 4) and add its signing secret:

```powershell
npx wrangler pages secret put STRIPE_WEBHOOK_SECRET --project-name getghostslot
```

Optional:

| Secret | Turns on |
|---|---|
| `RESEND_API_KEY`, `EMAIL_FROM` | Email offer alerts (`EMAIL_FROM` must use a domain verified in Resend) |
| `WHATSAPP_*` | WhatsApp alerts (see `WHATSAPP-SETUP.md`) |

On Pages, secrets apply to the next deployment: rerun step 2 after adding them.

## 4. Stripe webhook

Already created in the GhostSlot sandbox as `ghostslot-live-site` (Workbench → Webhooks). To recreate it: Add destination, Events from: Your account,

- URL: `https://getghostslot.pages.dev/api/webhook`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted`, `refund.created`, `refund.updated`, `refund.failed`

Open the destination, reveal the signing secret (`whsec_…`) and paste it into `STRIPE_WEBHOOK_SECRET` (step 3).

### Stripe Connect (businesses get paid directly)

Each business clicks **Set up payouts** on its dashboard. That creates its own Stripe connected account (Express Dashboard, Stripe-hosted onboarding) and sends the owner to Stripe to finish. Once Stripe enables charges, customer payments for that business are destination charges to its account. GhostSlot takes no application fee; refunds reverse the transfer.

1. Connect is on in the GhostSlot sandbox, with the business model "You collect payments and pay recipients" (destination charges).
2. The second webhook, `ghostslot-connected-accounts` (Events from: Connected accounts, event `account.updated`, same URL), is also created. It has its own signing secret: save it with `npx wrangler pages secret put STRIPE_CONNECT_WEBHOOK_SECRET --project-name getghostslot`. Without it, the dashboard still re-checks the status when the owner returns from Stripe.
3. Test onboarding data: SMS code `000-000`, ID number `000000000`, date of birth `1901-01-01`, and Stripe's test bank details.

`STRIPE_CONNECTED_ACCOUNT_ID` is now only a fallback for businesses that have not set up payouts. Leave it unset.

## 5. Background timer

Cloudflare Pages cannot run scheduled jobs, so the deploy also ships a tiny Worker, `ghostslot-cron` (`cron-worker/`), that POSTs to `/api/internal/tick` every minute. The tick is public but throttled to one run per 45 seconds and only does what any open GhostSlot page already does: expire offers whose time ran out, offer the slot to the next person, and send alerts customers opted into. No secret is needed.

The older GitHub Action in `.github/workflows/refill.yml` still works as a backup (it needs `REFILL_SCHEDULER_ENABLED=1` on the site); the shared lock means the two never run at once. It calls your site every few minutes. In GitHub → the repo → Settings → Secrets and variables → Actions → **Variables**, add `GHOSTSLOT_URL` = `https://getghostslot.pages.dev` (optional: it is already the default). It only runs from `likalight1/ghostslot` (the server checks the repository id).

## 6. Check it

- `/` shows "Cancelled appointment. Recovered revenue."
- Run the guided demo once with Stripe (card 4242 4242 4242 4242) and once with "Simulate the payment".
- `/setup` → create a business → join its waitlist → open the private page. If that page loads, the database migrations are in place.

## Updating later

Run step 2 again. Already-applied migrations are skipped.

## Notes

- The new site starts with an empty database. Businesses created on the old ChatGPT Sites URL are not copied.
- Update the demo link in `SUBMISSION.md`, `README.md` and the hackathon submission to the new URL.
