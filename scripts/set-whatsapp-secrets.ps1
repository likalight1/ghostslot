# Turn on WhatsApp offer alerts on the live site (Twilio WhatsApp Sandbox), then redeploy.
# Wrangler hides what you type for secrets; nothing is written to disk or your shell history.
#
# Before running, in your own Twilio account (console.twilio.com):
#   1. Messaging -> Try it out -> Send a WhatsApp message. Note the sandbox number (+1 415 523 8886 for most
#      accounts) and your join code ("join <two-words>").
#   2. On that page's Sandbox settings, set BOTH "When a message comes in" and "Status callback URL" to
#        https://getghostslot.pages.dev/api/whatsapp/twilio      (method POST), then Save.
#   3. Keep the Account SID (starts with AC) and Auth Token from the console home page ready to paste.
#
# Sandbox limits: each phone must first send the join code to the sandbox number (GhostSlot's waitlist page shows a
# one-tap link for it), and sandbox membership lasts 3 days. Sandbox messages are free on a trial account.
#
# Run from the outputs\ghostslot folder:  powershell -ExecutionPolicy Bypass -File scripts\set-whatsapp-secrets.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

function Set-PagesSecret([string]$name, [string]$value) {
  $value | npx wrangler pages secret put $name --project-name getghostslot
  if ($LASTEXITCODE -ne 0) { throw "Setting $name failed." }
}

Write-Host "`nWHATSAPP_TWILIO_ACCOUNT_SID (starts with AC)" -ForegroundColor Cyan
npx wrangler pages secret put WHATSAPP_TWILIO_ACCOUNT_SID --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting WHATSAPP_TWILIO_ACCOUNT_SID failed.' }

Write-Host "`nWHATSAPP_TWILIO_AUTH_TOKEN" -ForegroundColor Cyan
npx wrangler pages secret put WHATSAPP_TWILIO_AUTH_TOKEN --project-name getghostslot
if ($LASTEXITCODE -ne 0) { throw 'Setting WHATSAPP_TWILIO_AUTH_TOKEN failed.' }

$from = Read-Host "`nTwilio sandbox WhatsApp number (press Enter for +14155238886)"
if (-not $from) { $from = '+14155238886' }
$from = $from -replace '[^0-9+]', ''
if ($from -notmatch '^\+[1-9][0-9]{7,14}$') { throw 'Enter the number in +<country><number> form.' }
$join = Read-Host 'Sandbox join code (the words after "join", e.g. bright-tiger)'
$join = ($join -replace '^\s*join\s+', '').Trim()
if ($join -notmatch '^[A-Za-z0-9-]{3,80}$') { throw 'The join code should look like two words joined by a dash.' }

Set-PagesSecret 'APP_URL' 'https://getghostslot.pages.dev'
Set-PagesSecret 'WHATSAPP_PROVIDER' 'twilio'
Set-PagesSecret 'WHATSAPP_TWILIO_FROM' "whatsapp:$from"
Set-PagesSecret 'WHATSAPP_TWILIO_SANDBOX_JOIN_CODE' $join
Set-PagesSecret 'WHATSAPP_MAX_DAILY_MESSAGES' '100'

Write-Host "`nRedeploying so WhatsApp alerts switch on..." -ForegroundColor Cyan
node scripts/deploy-cloudflare.mjs --database-id 7448954f-fdf2-4969-9b6b-4e2d3121d257 --pages --skip-cron
