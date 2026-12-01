## What and why

<!-- A short description of the change and the problem it solves. -->

## Checklist

- [ ] `node scripts/test-server.mjs` (and any other affected `scripts/test-*.mjs`) pass
- [ ] `npx tsc --noEmit` and `npm run lint` pass
- [ ] New migration added in `drizzle/` if the schema changed
- [ ] README / `docs/` updated if behaviour, routes or configuration changed
- [ ] Stripe stays in test mode; no secrets committed
- [ ] No unverified claims (customers, traction, live delivery) added to docs or UI
