# GhostSlot — submission kit

## Project name
GhostSlot

## Description
GhostSlot turns a business's WhatsApp waitlist into paid replacement bookings. When an appointment is cancelled, the business creates one slot link and shares a prepared message. A customer opens the link, checks the time and price, and pays to claim it; later visitors see Booked. The dashboard tracks paid replacements and completed recovered revenue. The working demo supports separate browsers, prevents two customers claiming one slot, and includes labelled payment simulation, refunds, Stripe test Checkout code and signed webhooks. Our existing illustrative 10% model shows S$80 recovered, S$8 in fees and S$72 for the business before processing costs. Thirteen such completed bookings would yield S$104 in gross fees. Pricing and willingness to pay remain unvalidated; subscriptions or flat fees are candidates for the business's own waitlist.

## Submission links
- Demo: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site
- GitHub: https://github.com/likalight1/ghostslot
- Video: upload the supplied GhostSlot-demo.mp4 to YouTube as public or unlisted and test it signed out. A public video URL is still required.

## Two-minute presentation

**0:00–0:15 — Problem**

“You already have a WhatsApp waitlist. But filling a cancellation still means chasing replies, checking payment and telling late responders it's gone. GhostSlot turns that conversation into one claimable link.”

**0:15–0:40 — Create and share**

Create the S$80 replacement offer. Show the message preview and copy the slot link. Explain that Open WhatsApp draft opens a composer: the business chooses recipients and sends it. No message needs to be sent during the presentation.

**0:40–1:10 — Customer claims the opening**

Open the customer page, enter Jamie and confirm the details. Simulate payment. Open the same link in a separate browser to show Booked.

“The first successful payment claims the slot. Another customer cannot buy it. This payment is simulated; Stripe test Checkout requires credentials.”

**1:10–1:35 — Revenue recovered**

Return to the business dashboard. It shows S$80 paid and upcoming. Mark the service completed and show S$80 recovered, the illustrative S$8 fee and S$72 business share before processing costs. Refunds earn no recovery fee.

**1:35–2:00 — Paying customer and first S$100**

“The business brings its customers, so we don't need to build a marketplace first. Our existing demo models a 10% success fee: 13 completed S$80 bookings yields S$104 before processing costs. For an existing waitlist we would also test a small subscription or flat fee. Our pilot measures time saved, fill rate and willingness to pay.”

## Demo boundaries
- All shareable slot offers are fictional. Payment simulation creates no Stripe payment and moves no money.
- Stripe test integration is implemented; live account testing is pending credentials.
- WhatsApp is a pre-filled composer link. No automatic sends, contact imports or delivery tracking.
- The public link exposes one appointment; it does not grant merchant access.
- Real availability remains a secondary read-only view for two public sources, not partners or verified cancellations.
- The merchant dashboard is a browser-isolated demo, not production merchant authentication.
- Test the demo, repository and video URLs signed out before submission.
