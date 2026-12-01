# Paste the GhostSlot sandbox's Stripe secrets into the live site, then redeploy so they take effect.
# Each wrangler prompt hides what you type; nothing is written to disk or your shell history.
#   Stripe Dashboard -> GhostSlot sandbox -> Developers -> API keys -> Secret key (sk_test_...)
#   Workbench -> Webhooks -> ghostslot-live-site -> Signing secret (whsec_...)
#   Workbench -> Webhooks -> ghostslot-connected-accounts -> Signing secret (whsec_...)
# Run from the outputs\ghostslot folder:  powershell -ExecutionPolicy Bypass -File scripts\set-stripe-secrets.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
foreach ($name in 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_CONNECT_WEBHOOK_SECRET') {
  Write-Host "`n$name" -ForegroundColor Cyan
  npx wrangler pages secret put $name --project-name getghostslot
  if ($LASTEXITCODE -ne 0) { throw "Setting $name failed." }
}
Write-Host "`nRedeploying so the new secrets take effect..." -ForegroundColor Cyan
node scripts/deploy-cloudflare.mjs --database-id 7448954f-fdf2-4969-9b6b-4e2d3121d257 --pages --skip-cron
