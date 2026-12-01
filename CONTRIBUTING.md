# Contributing to GhostSlot

Thanks for your interest! GhostSlot is a hackathon prototype, so small, focused pull requests are easiest to review.

## Ground rules

- **Stripe test mode only.** Never add code paths, docs or examples that use live keys. The server rejects live keys and events; keep it that way.
- **Never commit secrets.** `.dev.vars`, `.env*` (except `.env.example`) and `.whatsapp.env` are git-ignored. Do not paste keys into issues or PRs.
- **Keep claims honest.** Docs and UI copy must not claim paying customers, traction or live delivery that has not happened. Booking value is the business's money, not GhostSlot revenue.
- **Respect consent.** New alert channels need separate, explicit opt-in and an easy way out.

## Getting set up

Follow [Quick start](README.md#quick-start) in the README. You need Node.js 22.13+ and npm. A Stripe test-mode key is only needed for payment work; the offline tests use a fake transport.

## Before you open a pull request

```sh
node scripts/test-server.mjs
node scripts/test-email.mjs
node scripts/test-whatsapp.mjs
node scripts/test-background.mjs
node scripts/test-live.mjs
npx tsc --noEmit
npm run lint
```

- Add or update tests in `scripts/test-*.mjs` for behaviour changes, especially anything touching matching, offers, holds, payments, refunds or webhooks.
- Schema changes need a new migration in `drizzle/` (`npm run db:generate`). Never edit an applied migration.
- Update the README or `docs/` if you change behaviour, configuration or routes.

## Reporting bugs and ideas

Use the issue templates. For security problems (for example a way to claim someone else's slot or read a private link), please do not open a public issue; contact the maintainers privately through GitHub instead.
