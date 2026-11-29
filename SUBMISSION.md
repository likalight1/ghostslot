# GhostSlot — submission kit

## Project name

GhostSlot

## Description · what does it do?

Pass it on. Get it back. GhostSlot gives cancelling customers a reason to help refill an appointment. Alex has an S$20 deposit at stake and shares a replacement booking link with a friend. The friend pays S$80 through Stripe test Checkout. Once the replacement service is completed, GhostSlot refunds Alex's original deposit. The business retains S$80 before costs: S$20 deposit + S$80 replacement − S$20 refund. A private deposit tracker, public claim link and merchant dashboard make every step visible. Try it across two browsers: one opening, one replacement, no premature deposit refund. Businesses are the proposed paying customers at S$20/month; five subscribers would earn our first S$100. Pricing is unvalidated. Appointments and customers are fictional, Stripe payments are sandbox tests, and a clearly labelled simulation is available.

## Submission links

- Demo URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo
- Interactive app: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site
- Video URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4
- GitHub repository URL: https://github.com/likalight1/ghostslot

The captioned Deposit Rescue recording is approximately 99 seconds. Recheck the final hosted flow, MP4 playback and repository while signed out before submitting. If a playable YouTube gallery preview is useful, upload the recording as public or unlisted and replace the video URL; the supplied wording does not require YouTube.

## Two-minute presentation

**0:00–0:20 — A cancellation with two unhappy sides**

“Alex cancels an S$80 appointment and has an S$20 deposit at stake. The business has an empty hour. GhostSlot gives Alex a reason to help: pass the opening to a friend, and get the deposit back if the replacement completes.”

Show **Deposit Rescue**, then **Start Stripe deposit rescue**.

“This creates an original-deposit test fixture. No real customer is charged.”

**0:20–0:45 — Let the customer share**

Open the cancelling customer's page. Show **Pass it on. Get it back.**, S$20 eligible for refund, and the prepared WhatsApp message. Preview the friend's booking link.

“Alex keeps a private deposit tracker and shares this public booking link. GhostSlot adds a conditional refund incentive to the conversation. The customer chooses who to send it to.”

**0:45–1:10 — The friend pays**

Show the S$80 service and Stripe sandbox Checkout. Use the captioned recording if form entry or network latency threatens the time limit. Show a separate visitor seeing the booked state.

“The friend pays full price through Stripe test Checkout. One opening becomes one confirmed booking. Alex's deposit has not been refunded yet.”

If using simulation, explicitly say “This payment is simulated.”

**1:10–1:35 — Complete, then refund**

Return to the merchant dashboard, mark the replacement completed, then show Alex's updated tracker and the money calculation.

“Completion triggers the refund to Alex's original payment. S$20 in, S$80 in, S$20 back: the business retains S$80 before processing and service costs. Alex gets the deposit back; the business fills the hour.”

If Stripe reports a pending refund, describe it as pending and show the confirmed result in the recording. Do not claim success until its status confirms it.

**1:35–2:00 — The payer and first S$100**

“Our first customers would be independent service businesses already taking deposits and managing cancellations in chat. We propose S$20 a month, with no booking commission: five subscribers gets us to S$100. Refund-if-resold policies already exist. We are testing whether making sharing and conditional refunds easy produces enough completed replacements for owners to keep paying.”

## What works, and what remains a prototype?

- **Verified locally and on the public site (29 November 2026, Singapore):** genuine Stripe S$20 original test payment, S$80 replacement Checkout, no original refund at payment, and the original S$20 refund after service completion. Stripe records confirmed the original refund and untouched replacement; repeated completion was idempotent. Recheck before submission.
- The original deposit uses Stripe's official `pm_card_visa` fixture. It is not a real customer's saved card, an imported original appointment or production charge authorization.
- Stripe original-deposit mode requires a Stripe test replacement. Simulation is separate and labelled; simulated original deposits/refunds create no Stripe transactions.
- The conditional refund targets the original PaymentIntent, not the replacement payment. Completion/retry handling protects against duplicate refunds; pending and failed outcomes remain distinct.
- The private original-customer tracker and public booking link use different tokens. Neither grants merchant access or exposes payment identifiers. The private tracker is a bearer link and should not be forwarded.
- Signed payment webhooks, amount checks and atomic claims are implemented. The earlier ordinary hosted flow was verified with the customer return blocked; final Deposit Rescue webhook checks remain part of the submission run-through.
- WhatsApp opens a prepared draft. There is no automatic sending, contact import or delivery tracking.
- No established marketplace audience is claimed. Potential replacements come from the cancelling customer's network or the business's existing audience; whether people actually share remains unvalidated.
- Stripe Deposit Rescue does not support Connect routing. Test funds belong to the platform test account; merchant payouts/onboarding are not implemented.
- The merchant workspace is browser-isolated demo state, not production authentication. Calendar synchronization is not implemented. All shareable appointments and customers are fictional.
- Subscription billing is not activated. S$20/month and five businesses for the first S$100 are hypotheses, not sales or commitments.

## Money and policy clarity

The example business policy refunds the original S$20 only after a replacement pays and completes the service. If nobody books, or the replacement cancels before completion, it does not trigger the original refund. The business must approve customer suitability and use agreed cancellation terms in any real deployment.

“Held deposit” means a captured test payment retained until refunded; it is not escrow or a card authorization hold. S$80 net receipts is before processing and service costs. Compared with retaining only the original S$20 deposit, this example adds S$60 in receipts before costs. Completed replacement value is not proven incremental profit.

## Answer the obvious objections

**“Where do customers come from?”** — The original customer has a conditional reason to share with someone they know. The business can also use its own waitlist. GhostSlot supplies no guaranteed audience; sharing rate and completed replacements are core pilot measurements.

**“Why not just WhatsApp and a payment link?”** — Keep WhatsApp. GhostSlot connects the original customer's payment, a claimable replacement, service completion and the conditional original refund, with separate views for both customers and the business. We still need to prove this saves enough work to justify a subscription.

**“Doesn't refund-if-resold already exist?”** — Yes. [Wildhive Callow Hall publishes such a policy for treatments and bike rentals](https://callowhallwildhive.onejourney.travel/cancellation-policy). We do not claim to invent it. Our hypothesis is that customer sharing and an automated completion-gated refund make the workflow easier for smaller appointment businesses. That advantage is not yet proven.

**“Why return money the business could keep?”** — The hypothesis is that a full-price replacement, customer goodwill and less coordination outweigh retaining only a deposit. Processing/service costs, existing demand and policy matter. Ask actual owners; do not assume every business benefits.

**“What if the replacement cancels too?”** — Before completion, the replacement can be refunded and the original deposit remains retained under this example policy. There is no automatic promise to refund both customers.
