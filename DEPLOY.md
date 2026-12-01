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

This builds the app, applies every migration in `drizzle/` to the remote database (only the ones not yet applied), and deploys to `https://getghostslot.pages.dev`. Without `--pages` it deploys a Worker to `<name>.<your-subdomain>.workers.dev` instead. A "project already exists" message during a Pages deploy is expected.

Check without uploading anything: add `--dry-run`.

## 3. Secrets (once, after the first deploy)

Use Stripe **test** keys from https://dashboard.stripe.com/test/apikeys. Each command prompts for the value, so nothing is saved in your shell history.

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
| `REFILL_SCHEDULER_ENABLED` = `1` | Background offers with no page open (also do step 5) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email offer alerts (`EMAIL_FROM` must use a domain verified in Resend) |
| `WHATSAPP_*` | WhatsApp alerts (see `WHATSAPP-SETUP.md`) |

On Pages, secrets apply to the next deployment: rerun step 2 after adding them.

## 4. Stripe webhook

In Stripe (test mode) → Developers → Webhooks → Add endpoint:

- URL: `https://getghostslot.pages.dev/api/webhook`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted`, `refund.created`, `refund.updated`, `refund.failed`

Copy the signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET` (step 3).

### Stripe Connect (businesses get paid directly)

Each business clicks **Set up payouts** on its dashboard. That creates its own Stripe connected account (Express Dashboard, Stripe-hosted onboarding) and sends the owner to Stripe to finish. Once Stripe enables charges, customer payments for that business are destination charges to its account. GhostSlot takes no application fee; refunds reverse the transfer.

1. In Stripe (test mode), open https://dashboard.stripe.com/test/connect and finish the platform setup (choose "Platform", Express Dashboard for connected accounts).
2. Optional, so the status updates without the owner clicking "Check status": in Workbench → Webhooks, add a second endpoint with **Events from: Connected accounts**, the same URL `https://getghostslot.pages.dev/api/webhook`, event `account.updated`. It has its own signing secret: save it with `npx wrangler pages secret put STRIPE_CONNECT_WEBHOOK_SECRET --project-name getghostslot`. Without it, the dashboard still re-checks the status when the owner returns from Stripe.
3. Test onboarding data: SMS code `000-000`, ID number `000000000`, date of birth `1901-01-01`, and Stripe's test bank details.

`STRIPE_CONNECTED_ACCOUNT_ID` is now only a fallback for businesses that have not set up payouts. Leave it unset.

## 5. Background job (optional)

The GitHub Action in `.github/workflows/refill.yml` calls your site every few minutes. In GitHub → the repo → Settings → Secrets and variables → Actions → **Variables**, add `GHOSTSLOT_URL` = `https://getghostslot.pages.dev` (optional: it is already the default). It only runs from `likalight1/ghostslot` (the server checks the repository id).

## 6. Check it

- `/` shows "Cancelled appointment. Recovered revenue."
- Run the guided demo once with Stripe (card 4242 4242 4242 4242) and once with "Simulate the payment".
- `/setup` → create a business → join its waitlist → open the private page. If that page loads, the database migrations are in place.

## Updating later

Run step 2 again. Already-applied migrations are skipped.

## Notes

- The new site starts with an empty database. Businesses created on the old ChatGPT Sites URL are not copied.
- Update the demo link in `SUBMISSION.md`, `README.md` and the hackathon submission to the new URL.
