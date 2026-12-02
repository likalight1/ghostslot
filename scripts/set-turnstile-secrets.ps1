# Turn on Cloudflare Turnstile (a free, privacy-friendly "I'm human" check) for waitlist sign-ups, then redeploy.
# Before running: Cloudflare dashboard -> Turnstile -> Add widget. Hostname: getghostslot.pages.dev, mode: Managed.
# Keep the Site Key and Secret Key ready; wrangler hides what you type.
# Run from the outputs\ghostslot folder:  powershell -ExecutionPolicy Bypass -File scripts\set-turnstile-secrets.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host "`nTURNSTILE_SITE_KEY (public, starts with 0x)" -ForegroundColor Cyan
npx wrangler pages secret put TURNSTILE_SITE_KEY --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting TURNSTILE_SITE_KEY failed.' }
Write-Host "`nTURNSTILE_SECRET_KEY" -ForegroundColor Cyan
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting TURNSTILE_SECRET_KEY failed.' }
Write-Host "`nRedeploying so the check switches on..." -ForegroundColor Cyan
node scripts/deploy-cloudflare.mjs --database-id 7448954f-fdf2-4969-9b6b-4e2d3121d257 --pages --skip-cron
