# GhostSlot — submission kit

## Project name

GhostSlot

## Description · what does it do?

Cancelled. Not lost. GhostSlot turns an empty service appointment into a paid replacement using the customers already on a business's WhatsApp waitlist. The business creates one slot link and shares a prepared message; a customer checks the details and pays through Stripe test Checkout. Other visitors see that it is booked. The dashboard tracks payment secured, service completed and refunds. Try the same link in two browsers to see one opening become one booking. Our proposed pilot costs S$20 per business per month with no GhostSlot booking commission: five subscribers would earn our first S$100. Pricing remains unvalidated. The prototype uses fictional appointments and test funds, with a clearly labelled payment simulation available too.

## Submission links

- Demo URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo
- Interactive app: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site
- Video URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4
- GitHub repository URL: https://github.com/likalight1/ghostslot

Public links and MP4 playback passed signed-out checks on 29 November 2026 (Singapore). Recheck before submitting. If the gallery benefits from a YouTube preview, upload the finished video as public or unlisted and replace the video URL; YouTube is optional under the supplied submission wording.

## Two-minute presentation

**0:00–0:15 — The empty hour**

“A customer cancels an S$80 appointment. The business already has people waiting on WhatsApp. But it still has to chase replies, collect payment and tell late responders the slot is gone. GhostSlot gives that empty hour another chance.”

**0:15–0:40 — Create and share**

Create the S$80 replacement offer. Show the exact time, price and prepared WhatsApp message. Copy the customer link.

“Keep your customers and your WhatsApp. Create one offer and share it with the people who asked for an opening.”

The WhatsApp button opens a draft; the business chooses recipients and sends it. No message needs to be sent during the demo.

**0:40–1:10 — One opening, one paid claim**

Open the customer page, enter an alias, confirm the details and complete Stripe sandbox Checkout. Use the captioned recording if network latency threatens the two-minute limit. Open the same slot link in a separate browser to show Booked.

“That is genuine Stripe test Checkout. A booking hold protects the opening while this customer pays. Once payment is verified, another visitor cannot buy it.”

If using the instant fallback, say “This payment is simulated” instead; never describe a simulated transition as a Stripe payment.

**1:10–1:35 — Show the result**

Return to the business dashboard: S$80 payment secured. Mark the service completed and show S$80 in completed replacement value. Refunds are available before service completion and keep that booking out of recovered totals.

“The business can see the replacement payment and what was completed. These figures are before processing costs; we take no booking commission.”

**1:35–2:00 — Who pays, and the first S$100**

“Our first customers would be independent service providers coordinating appointments manually in chat. The proposed pilot is S$20 a month. Five subscribing businesses gets us to our first S$100. Next we will test whether owners save enough time and refill enough appointments to keep paying.”

## What is verified, and what is a prototype?

- Verified locally and on the public site: genuine Stripe sandbox payment and refund. Hosted confirmation succeeded with the customer return blocked, using the signed webhook; another visitor could not claim the booked slot.
- All shareable offers are fictional. Stripe sandbox payments move test funds only. Payment simulation creates no Stripe payment.
- Signed payment webhooks and atomic claim handling are implemented. The server validates payment amount, currency and booking metadata.
- WhatsApp is a pre-filled composer link, with no automatic sending, contact import or delivery tracking.
- Customers come from the business's own audience; GhostSlot has not built a customer marketplace.
- The merchant dashboard is a browser-isolated demo, not production merchant authentication. A customer link does not grant merchant access.
- Connect is optional and not configured. No merchant payout is demonstrated. Subscription billing is not activated; there are no claimed paying customers.
- The business must update its existing calendar manually. Calendar synchronization and merchant onboarding remain future work.
- “Recovered” measures completed replacement value before processing costs, not incremental profit. Original retained deposits and cancellation charges are not modelled.
- Secondary public availability search reads two external sources; those businesses are not partners, and openings are not verified cancellations.

## Answer the obvious objection

“Why not just use WhatsApp?” — Keep using it. GhostSlot adds a priced offer, payment-backed claim, availability state and recovery record around that conversation.

“Doesn't this already exist?” — Waitlists and one-use payment links already exist. We are testing whether a small cancellation-to-payment workflow is useful enough for businesses that do not want to migrate their entire calendar. A competitive advantage and willingness to pay are not yet proven.
