#!/usr/bin/env bash
# Rebuilds Nexivo-brand-kit.zip and the brief PDF from the originals in the repo. Run from the repo root.
set -euo pipefail
OUT=brand-kit/Nexivo-brand-kit
rm -rf "$OUT" brand-kit/Nexivo-brand-kit.zip
mkdir -p "$OUT"/{01-logo,02-socialni-site,03-fotky-tymu,04-hotova-videa}
node brand-kit/pdf.js
cp brand-kit/Nexivo-brand-brief.pdf "$OUT/"
cp assets/nexivo-logo.png "$OUT/01-logo/nexivo-logo-svetle-pozadi.png"
cp assets/nexivo-logo-inverse.png "$OUT/01-logo/nexivo-logo-tmave-pozadi.png"
cp brand/logo.svg "$OUT/01-logo/ikona-n.svg"
cp brand/icon-1024.png "$OUT/01-logo/ikona-n-1024.png"
cp brand/icon-2048.png "$OUT/01-logo/ikona-n-2048.png"
cp brand/icon-1024-appstore.png "$OUT/01-logo/profilovka-1024.png"
cp brand/og-image.png "$OUT/02-socialni-site/nahled-odkazu-1200x630.png"
cp assets/team/*.jpg "$OUT/03-fotky-tymu/"
cp social/reels/inquiry-a/nexivo-inquiry-a.mp4 "$OUT/04-hotova-videa/inquiry-agent-25s.mp4"
cp social/reels/inquiry-10s/nexivo-inquiry-reel.mp4 "$OUT/04-hotova-videa/inquiry-agent-10s.mp4"
cp social/reels/followup-a/nexivo-followup-a.mp4 "$OUT/04-hotova-videa/followup-agent-25s.mp4"
cp social/reels/chat-a/nexivo-chat-a.mp4 "$OUT/04-hotova-videa/chat-agent-25s.mp4"
printf 'Fraunces (nadpisy): https://fonts.google.com/specimen/Fraunces\nInter (text): https://fonts.google.com/specimen/Inter\n' > "$OUT/05-pisma.txt"
(cd brand-kit && zip -qr -X Nexivo-brand-kit.zip Nexivo-brand-kit)
rm -rf "$OUT"
echo "brand-kit/Nexivo-brand-kit.zip, brand-kit/Nexivo-brand-brief.pdf"
