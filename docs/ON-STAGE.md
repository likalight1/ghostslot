# GhostSlot live on stage: a judge's phone gets the offer

A 3-minute live moment: a cancellation goes out, a judge's phone gets the offer, the judge pays in test mode, and the owner's dashboard updates in front of everyone.

## The day before

1. **Turn on one alert channel**, or both:
   - Email: `powershell -ExecutionPolicy Bypass -File scripts\set-email-secrets.ps1` (Resend key).
   - WhatsApp: `powershell -ExecutionPolicy Bypass -File scripts\set-whatsapp-secrets.ps1` (Twilio sandbox). Each judge's phone must send the sandbox join code first, and sandbox membership lasts 3 days, so do this on the day.
2. **Use a fresh stage business**, not the showcase one: `/setup` → "Stage Studio", area "Singapore", one service "Gel manicure", 60 min, S$80. Finish Stripe Connect onboarding with test details so the payment routes to the business.
3. **Print or display its QR poster** (`/poster?token=…` from the dashboard's waitlist panel).
4. Rehearse once end to end, then refund that rehearsal booking from the dashboard.

## On stage

| Time | You do | They see |
|---|---|---|
| 0:00 | Show the QR. "Judge, please join the waitlist." | The judge scans, picks Gel manicure, today, a 3-hour window, budget S$100, ticks email (or WhatsApp) alerts. |
| 0:40 | Dashboard → **Add a cancellation** → today, 2+ hours from now, "Offer it to my waitlist now" ticked, 5-minute window. | "Offers are going to your matching waitlist." |
| 0:50 | "Check your phone." | Email or WhatsApp arrives with the private offer link (the background timer sends within about a minute; opening the dashboard sends it at once). |
| 1:10 | Judge taps **Book and pay S$80** → Stripe Checkout. Card `4242 4242 4242 4242`, any future date, any CVC. PayNow also shows. | Stripe sandbox Checkout, then "has your booking". |
| 1:40 | Refresh the dashboard. | The opening is **Paid**; the activity log shows Stripe's confirmation. |
| 2:00 | Show the iCal feed (or the "Add bookings to my calendar" button) and **Mark completed**. | Recovered revenue updates; "No booking commission". |
| 2:30 | Open `/first-100`. | "Only invoices Stripe marked paid count." Be honest: S$0 so far, test mode. |

## If something goes wrong

- **No alert arrives:** open the judge's private waitlist page (the link from the sign-up confirmation); the offer is shown there too.
- **Slow Wi-Fi at Checkout:** use the guided sample salon on `/` and its *Simulate the payment* button.
- **Need to undo:** dashboard → Refund (the transfer to the business is reversed), then *Offer this time again*.

All payments are Stripe test mode. No real money moves.
