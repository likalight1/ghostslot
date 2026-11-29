# GhostSlot WhatsApp setup

**Account action required:** sign in to your own Twilio account and activate its WhatsApp Sandbox/test environment. GhostSlot's adapters and offline tests are implemented, but no sender is configured and live delivery has not been verified. Do not paste an auth token into chat.

## 1. Activate Twilio testing

Open [Twilio's Sandbox instructions](https://www.twilio.com/docs/whatsapp/sandbox). The legacy Console exposes Sandbox settings; newer trial accounts may show **Try out WhatsApp**. Follow your account's screen to activate it.

Each test recipient must send Twilio's displayed **join code** to its displayed sender and receive the join confirmation. This Twilio step is separate from GhostSlot pairing. Sandbox membership expires after three days; rejoin if needed. Sandbox messaging may consume trial units or incur charges. [Twilio's limits and joining instructions](https://www.twilio.com/docs/whatsapp/sandbox)

## 2. Save credentials privately

In the GhostSlot project folder, create the ignored file **`.whatsapp.env`**. Fill these values using your Twilio Console; the sender must be the actual sandbox number shown there:

```dotenv
WHATSAPP_PROVIDER=twilio
WHATSAPP_TWILIO_ACCOUNT_SID=
WHATSAPP_TWILIO_AUTH_TOKEN=
WHATSAPP_TWILIO_FROM=
WHATSAPP_TWILIO_SANDBOX_JOIN_CODE=
WHATSAPP_MAX_DAILY_MESSAGES=100
APP_URL=https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site
```

Use `whatsapp:+<country code and number>` for `WHATSAPP_TWILIO_FROM`. Use the account SID starting `AC`, not an API key SID. Set `WHATSAPP_TWILIO_SANDBOX_JOIN_CODE` to the code after “join” shown in Twilio; this adds the sandbox join link to the customer flow. Leave `WHATSAPP_TWILIO_CONTENT_SID` unset for this free-form sandbox demonstration.

This file is a private handoff, not automatically loaded by the deployed app. The project owner must install these values as hosted environment settings/secrets and redeploy. Never commit this file, record it, or include it in the submission ZIP. Tell the builder only that the file is ready.

## 3. Configure callbacks

In Twilio's testing/Sandbox settings, set **When a message comes in** to this exact URL with **POST**:

```text
https://ghostslot-hack-the-halls.blessmygpa.chatgpt.site/api/whatsapp/twilio
```

Set **Status callback URL** to the same endpoint with POST where that option appears. GhostSlot also attaches that URL when sending. The app verifies Twilio's signature using the configured auth token and public URL; a mismatch prevents pairing or status updates.

## 4. Join GhostSlot and connect the recipient

1. Create a business/service and open its public waitlist signup on the test customer's device.
2. Enter preferences and choose the separate optional WhatsApp consent checkbox.
3. Save the private customer inbox link.
4. After joining Twilio's sandbox, use **Open WhatsApp to send pairing message** on the private inbox page. Actually send the prefilled `GHOSTSLOT <customerToken>` message to the configured sender.
5. Return to the inbox. Wait for **Connected** with a masked number. Opening the chat alone does not connect it.

The raw phone number is stored server-side after verified inbound pairing; the UI receives a masked value. The pairing code and private inbox link must stay private.

## 5. Verify one real alert

Create an eligible cancellation and start recovery. Confirm the recipient sees the actual offer in WhatsApp, then check GhostSlot's delivery status.

**Accepted** means the provider accepted the request. **Sent** still does not establish recipient delivery. Claim verified delivery only after a signed **delivered** or **read** callback. If sending fails or is uncertain, use the private inbox and inspect its safe error code; do not repeatedly trigger sends.

Free-form messages require a recent customer message within the 24-hour window. Outside that window, an approved template is required. The Sandbox does not support custom templates, so run this demonstration shortly after pairing rather than promising ongoing alerts. [Twilio service-window and template rules](https://www.twilio.com/docs/whatsapp/sandbox)

Customers can turn off alerts without leaving the waitlist, or send **STOP**. STOP may also leave Twilio's sandbox; reconnect only after renewed opt-in and the required joining/pairing steps.

## Background checks

The GitHub job in `.github/workflows/refill.yml` is scheduled about every five minutes and authenticates with short-lived OIDC, not a shared cron secret. Schedules can be delayed. Check **Delivery & background** for the last successful authenticated tick; a hosted run has verified offer progression without browser reads. Page visits also reconcile campaign state.

This is one shared sender for a hackathon demonstration, not production multi-tenant WhatsApp onboarding. Stripe remains in test mode. The current sample-recovery video does not show WhatsApp or the new business setup.

Hosted background verification: [successful authenticated run](https://github.com/likalight1/ghostslot/actions/runs/46236610383) on 29 November 2026 expired one offer with zero processing errors and no dashboard/customer reads during the check. The workflow is active on a roughly five-minute schedule; this test used its manual dispatch trigger.
