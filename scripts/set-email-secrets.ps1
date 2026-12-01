# Turn on email offer alerts on the live site (Resend), then redeploy so the secret takes effect.
# Wrangler hides what you type; nothing is written to disk or your shell history.
#   resend.com -> sign up -> API Keys -> Create API key (Sending access) -> copy re_...
# Without a verified domain, Resend's shared sender only delivers to the email you signed up with,
# which is enough to demo: join a waitlist with that same email and you'll receive the offer.
# Run from the outputs\ghostslot folder:  powershell -ExecutionPolicy Bypass -File scripts\set-email-secrets.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
Write-Host "`nRESEND_API_KEY" -ForegroundColor Cyan
npx wrangler pages secret put RESEND_API_KEY --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting RESEND_API_KEY failed.' }
'GhostSlot <onboarding@resend.dev>' | npx wrangler pages secret put EMAIL_FROM --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting EMAIL_FROM failed.' }
Write-Host "`nRedeploying so email alerts switch on..." -ForegroundColor Cyan
node scripts/deploy-cloudflare.mjs --database-id 7448954f-fdf2-4969-9b6b-4e2d3121d257 --pages --skip-cron
