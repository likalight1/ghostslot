# GhostSlot — submission kit

## Project name

GhostSlot

## Description · what does it do?

Refill the slot. Skip the chasing. GhostSlot lets a business create an empty workspace, add its own services, share a public waitlist and enter cancelled appointments. Customers choose an exact service, date, time window and budget, consent to storing their preferences, and check offers in a private in-app inbox. GhostSlot offers an opening to suitable customers sequentially, including eligible late joiners, advances after a decline or expiry, and stops when someone pays through Stripe test Checkout. Completion records recovered booking value before costs. Requests and offers are persisted; no email or phone number is collected and no WhatsApp, SMS or email is sent. Expiry advances on state reads rather than a background scheduler. Businesses are the proposed payers at S$20/month, with no GhostSlot booking commission: five subscriptions would earn our first S$100. Pricing is unvalidated and no sales are claimed. Sample recovery and optional Deposit Rescue remain separate.

## Submission links

- Demo URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/demo
- Set up your business: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/setup
- Try sample recovery: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/?tour=1
- Video URL: https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/GhostSlot-demo.mp4
- GitHub repository URL: https://github.com/likalight1/ghostslot

**Current video: sample recovery walkthrough, approximately 100 seconds.** It shows the supplied sample business/waitlist, a decline, next offer, Stripe test payment and completion. It does not show business setup, custom services or public signup. Do not present it as proof of the new onboarding journey. YouTube gets a playable gallery preview under the supplied rules; public/unlisted YouTube is useful but not mandatory. Test final links signed out.

## Two-minute presentation

Prepare an entered business with one service and two consented customer requests before presenting; say that these records were prepared for the demo. Keep the public signup and the two private inboxes in separate tabs. Never display the owner restore key.

**0:00–0:20 — [Show entered business and service.]**

“An appointment cancels, and the owner starts chasing the waitlist. GhostSlot handles the sequence. This is a business we entered ourselves: its service, price and duration. New workspaces start empty.”

**0:20–0:40 — [Show public signup and a customer's private inbox.]**

“The business shares this public signup link. Customers choose the exact service, date, time and budget, and agree to save their preferences. Their offers persist here in a private inbox. No email or phone number is collected.”

**0:40–1:00 — [Enter cancellation; start recovery; decline first offer.]**

“We enter a cancellation for that service. GhostSlot matches eligible requests and offers the opening one person at a time. The first customer declines, so the next gets a turn. Eligible late joiners can also match.”

**1:00–1:25 — [Open second offer; show Stripe test payment.]**

“The next customer pays through genuine Stripe sandbox Checkout. No real money moves. Checkout protects the opening; confirmed payment stops the sequence. This is an in-app flow, with no outbound WhatsApp, SMS or email.”

**1:25–1:40 — [Mark completion; show recovered value.]**

“The business marks the service complete and sees the booking value recovered before costs. Offer expiry advances on state checks in this prototype; an unattended background scheduler is still future work.”

**1:40–2:00 — [Show proposed price.]**

“We propose S$20 per business per month, with no booking commission. Five subscribers earns our first S$100. We will start with owners still handling cancellations manually and test whether completed replacements and time saved justify the subscription.”

Rehearse with the actual UI. A clearly identified recording is a fallback for Checkout latency. The existing sample video does not cover setup: label it accurately if used. Never describe simulated payment as Stripe-confirmed.

## Product scope and honest limits

- Entered business name/area, custom services and cancellation records are persisted; no sample data is required in a new workspace.
- The public waitlist accepts exact-service preferences and explicit consent to storage/in-app offers. Customers have private inboxes and can leave. Leaving does not cancel an existing booking.
- Matching checks active consented requests, exact service, business/area, date, available window and budget. Late joiners can become eligible on subsequent state checks.
- In-app offers are real persisted records. No outbound WhatsApp/SMS/email provider, phone/email collection, contact import or delivery tracking is connected.
- Expiry is evaluated on state and offer reads; there is no unattended scheduler.
- Payment is Stripe test mode. Atomic holds, payment validation and webhooks support claim/confirmation. New onboarding end-to-end and hosted checks must be completed before claiming they passed.
- The private owner restore link grants bearer access to the workspace. It is not verified business identity, production account recovery or Stripe Connect onboarding. Private customer links are also bearer links.
- No external calendar integration, merchant payouts or subscription billing. Entering a cancellation does not mutate another booking system. Not ready for real-money use.

## Questions worth preparing for

**Where do customers come from?** The business shares its public signup link with its existing audience. GhostSlot has no guaranteed marketplace demand. Customers enter preferences themselves; this does not prove acquisition or retention.

**Why use it over WhatsApp?** It coordinates matching, sequential offers, exclusive claims and payment state. Customers currently check their private inbox. Outbound messaging would be a later integration; time savings still need pilot evidence.

**Doesn't this exist?** Yes. [Fresha has automated WhatsApp waitlist updates](https://www.fresha.com/help-center/knowledge-base/calendar/169-send-waitlist-updates), [Fill The Chair markets cancellation broadcasts](https://fillthechair.com/), and [Stripe Payment Links support payment limits](https://docs.stripe.com/payment-links/customize). Our hypothesis is a focused workflow for businesses still coordinating across tools. Differentiation remains unproven.

**What is the first S$100?** Five S$20 business subscriptions, proposed and unvalidated. Recovered booking value belongs to the business and is before costs; it is not GhostSlot revenue or proven incremental profit.

**What is Deposit Rescue?** An optional sample: a cancelling customer shares a replacement link, and the original deposit is refunded after replacement completion. S$20 deposit + S$80 replacement − S$20 refund leaves S$80 before costs. It is separate from the main setup/waitlist flow.

## Final submission checks

- Create a genuinely empty workspace, add two different services and restore owner access in a separate browser.
- Register customers through the public signup. Test consent, exact-service isolation, time/budget constraints, late joins and leaving.
- Enter a cancellation; test decline/expiry, paused offers, checkout protection, payment stopping offers and completed value.
- Verify customer attribution: the first declining customer must not see the second customer's paid booking as their own.
- Test cancelled/failed Checkout and refunds; confirm signed-webhook state without relying on browser return.
- Check mobile layouts and every public link signed out. Private keys/customer links must not appear in the video or repository.
- Label the current recording “sample recovery”; do not imply it demonstrates the new onboarding.
- Record actual test outcomes before saying they passed. Keep an offline video and a known-working sample fallback.
