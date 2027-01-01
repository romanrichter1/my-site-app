# CLAUDE.md

This file provides guidance to Claude Code and other AI agents working in this repository.

## Project Overview

Marketing website + client portal for **Nexivo** — a Czech AI agency selling AI receptionist, chatbot and AI agent services to small businesses (salons, clinics, guesthouses) in CZ and SK.

**Live site:** nexivoai.cz  
**GitHub:** github.com/romanrichter1/my-site-app  
**Vercel project:** my-site-app (linked via `.vercel/project.json`)  
**Owner:** Roman Richter — roman@nexivoai.cz

No build system, no package manager. All files are standalone HTML with inline or linked CSS/JS.

---

## File Structure

```
/
├── index.html                  ← Main landing page (nexivoai.cz)
├── nexivo_inquiry.html         ← Poptávkový formulář (nexivoai.cz/nexivo_inquiry)
├── nabor.html                  ← Nábor cold callerů (nexivoai.cz/nabor): tmavý dotazník krok po kroku, 17 otázek, poslední = e-mail/telefon/Instagram;
│                                  odesílá přes formsubmit.co na roman@nexivoai.cz, rozpracované odpovědi drží v localStorage, noindex
├── diktafon.html, diktafon.js, diktafon-docx.js ← Diktování knihy (nexivoai.cz/diktafon), noindex, za přístupovým kódem; server `api/diktafon.js`
├── poptavky.html, vic-casu.html, bez-vas.html, penize.html ← Landing pages podle problému klienta (stejná struktura, texty se liší); video hned pod titulkem = `data-video` na `.lp-video`
├── lp-video.js                 ← Video na úvodní stránce, landing pages a /tym: samo se pustí bez zvuku, tlačítko „Zapnout zvuk“ ho pustí od začátku;
│                                  bez `data-video` běží ukázkový klip `assets/video/ukazka.mp4` bez tlačítka (i na živém webu)
│                                  `.lp-video--subs` = video s titulky dole, tlačítko zvuku je vpravo nahoře; úvodní stránka má `assets/video/uvod.mp4` (Roman, leden 2027)
├── tym.html                    ← Zakladatelé + tým (v menu „O nás“), vzor acquisition.com/about, stejné místo na video; fotky z `assets/team/`
├── nexivo_marketing.css        ← Shared CSS for all marketing pages
├── colors_and_type.css         ← Design tokens: colors, typography, spacing
├── vercel.json                 ← cleanUrls + redirects
├── favicon.ico, favicon.svg, apple-touch-icon.png, site.webmanifest ← app icon „n.“ (root, absolute paths)
├── icons/                      ← android-chrome-192/512.png (rounded, transparent corners), maskable-512.png (80 % safe zone on #C5E832)
├── brand/                      ← logo.svg = vector MASTER of the app icon (1024 viewBox); icon-4096/2048/1024.png,
│                                  icon-1024-appstore.png (opaque, square), og-image.png = OG/Twitter náhled odkazu na všech stránkách (icon + wordmark on #1C1C1C)
├── assets/
│   ├── nexivo-logo.png         ← Logo (wordmark) — používá se všude na světlém pozadí
│   ├── nexivo-logo-inverse.png ← Totéž pro tmavé pozadí (patička)
│   └── ...
└── klient/
    ├── index.html              ← Login page (nexivoai.cz/klient) → real portal at /portal
    └── aktivovat.html          ← Account activation + invoice
```

**Deleted files** (redirects in vercel.json):
- `nexivo_landing.html` → `/` (was duplicate of index.html)
- `nexivo_login.html` → `/klient`
- `nexivo_register.html` → `/klient`

---

## Design System

**Colors** (defined in `colors_and_type.css`; dashboard keeps its own inline vars):
- `--bone-50: #F7F5EF` — primary background (cream)
- `--ink-1000: #0A0A0A` — primary text (near-black), ink scale is neutral grey
- `--lime-500: #C5E832` — accent, only for accents and CTA

**Fonts:** Fraunces (Google Fonts) for headings and big numbers, italic `<em>` in grey; system stack (-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif) for body text.

**Design language:** Apple-inspired — lots of whitespace, big bold headings, cards with 24–28 px radius and soft shadow, sticky blurred nav, line SVG icons, no emoji, Czech "vykání".
The "APPLE-STYLE LAYER" at the end of `nexivo_marketing.css` overrides the legacy components above it — keep new styles there.

---

## Marketing Landing Page (`index.html`)

Positioning: Nexivo sells ONLY AI agents to service firms with 5+ employees. No prices on the site.

Sections in order:
- Hero (`.hero--center`: title with lime underline `.hero__mark` → lead `.hero__sub--lead` → small line `.hero__note` → 1 CTA + quiz link `.hero__quiz` → `.hero__checks` trust row (no money-back guarantee on the home page, Roman removed it) → `.hero__video`: heading, company video `.lp-video` and CTA, like erevenue.cz)
- O majitelích (`#o-majitelich`, `.owners`, `.is-hidden` — show only once Nicolas's photo is in): small card under the company video, photo cut-out `assets/team/roman-majitel.webp` (transparent) + link to `/tym`. Nicolas is added as a second `.owners__photo` when his photo arrives
- Agenti v akci (`#agenti`) — `[data-agtabs]`, 3 tabs (inquiries, calendar, report), one agent at a time: result + 3 bullets left, HTML mockup right, `[data-live]` animates when shown; tabs scroll sideways on mobile. Foot line = custom agents + price on request (`#pricing` id kept for old links)
- Pro koho (`#pro-koho`) — construction firms first
- Case study (`#case-study`, `.is-hidden` — show only with verified client consent)
- Jak to funguje (`#jak-to-funguje`) — 3 short steps „s námi“, self-serve trial only as a link (`#sami`)
- Reference (`#reference`, `.is-hidden` — placeholder [DOPLNIT])
- FAQ (`#faq`, 4 questions, keep in sync with the FAQPage JSON-LD), Closing CTA, Footer

**Motion layer** (last `<script>` in `index.html`, styles at end of `nexivo_marketing.css`):
GSAP 3.12.5 + ScrollTrigger (cdnjs), `defer`. Runs only when `html.js-motion` is set (head script;
skipped for reduced motion, removed if GSAP fails to load). **Everything moves only with native scroll** —
no Lenis/smooth-scroll library and no pointer-driven effects (cursor follower, magnetic buttons, tilt,
spotlight, mouse parallax were removed: Roman found trackpad control broken).
- `[data-split]` headings → masked word reveal; `[data-extend]` sections → clip-path grows to full bleed
- **Hero is fully static** (Roman's call): no reveal, split, parallax, float or tilt anywhere inside `header.hero`; `.hero__layers` (grid, orbs) are static decoration, `.hero__mark` underline is drawn statically. Only the video plays.
- Elements GSAP transforms must not have a CSS `transform` transition (see `transition-property` override)

**Nav menu „Co vyřešíme“** (`details.nav__sub`, same markup in every page with the full nav; change it everywhere): items by client problem. `/#agtab-<id>` opens that agent tab.
Copy rule: agents prepare drafts and the client approves them, so never promise that replies are sent automatically.

`/#ukazka` opens the booking modal on load (used by subpage nav CTAs).

**Booking modal:** Custom cream overlay with `Calendly.initInlineWidget()` inside.  
Config: `window.CALENDLY_URL = "https://calendly.com/romecrichter/nexivo"` in `<head>`.  
Trigger: all `[data-cta="calendly"]` elements. **No href/target on these elements** — JS handles clicks only.  
Calendly CSS+JS loaded from `assets.calendly.com` in `<head>`.

**FAQ accordion:** `.faq__item[data-open]` toggle, `grid-template-rows` slide + opacity fade animation.

**Animated landing page videos**: source in `social/web-videa/` (steps in `social/README.md`), output in `assets/video/<page>.mp4` + `.jpg` poster, linked by `data-video`/`data-poster`.

**Social content** (`social/`, excluded from deploy via `.vercelignore`): `social/reels-prompts.md` holds
49 Reels/FB video prompts (16 agents, from the web + Google Slides deck „AI Agenti 2026 nexivo“), shared format rules and the only allowed statistics with sources.
Reels are built as HTML + GSAP timeline and rendered frame by frame with Playwright → ffmpeg (1080×1920, 30 fps):
see `social/README.md`; approved template `social/reels/inquiry-10s/`, renderer `social/tools/render-reel.js`.

---

## Pricing Packages

| Name | Price | Content |
|------|-------|---------|
| Basic | 13 890 Kč | OnePager + chatbot + rezervační systém |
| Plus | 28 680 Kč | Web + AI agent (Google Calendar / Reservio) |
| Business | 32 680 Kč | Web + chatbot + AI recepční |
| Premium | 37 680 Kč | Vše z Plus i Business — AI agent + AI recepční |

AI recepční (Business, Premium) has additional monthly phone costs billed by usage.

---

## Inquiry Page (`nexivo_inquiry.html`)

Multi-step form with plan summary sidebar. Plan pre-selected via `?plan=basic|plus|business|premium` URL param.

**Stripe payment links** (in `window.STRIPE_LINKS`):
- `basic`: `https://buy.stripe.com/00w3co36V0os4Xo2fo1B603`
- `plus`: `https://buy.stripe.com/eVq8wI5f34EI89Af2a1B602`
- `business`: `https://buy.stripe.com/7sY5kw9vjefi1Lc2fo1B601`
- `premium`: `https://buy.stripe.com/bJe4gs6j74EI4Xo9HQ1B600`

Page is `noindex` (form page, not for search engines).

---

## Client Portal (`klient/`)

**Login** (`klient/index.html`):
- Split layout: form left, stats panel right (cream + dark)
- Real sign-in to the client portal: supabase-js (UMD, jsdelivr, pinned) against `portal-api.nexivoagency.eu`
  with the public anon key and `storageKey: 'nexivo-portal-auth'` — the same key the portal uses, so the session
  carries over to `/portal/` (same origin). Already signed in → straight to `/portal/`.
- Links: „Aktivovat účet“ (`/klient/aktivovat`) and „Vyzkoušejte AI agenty 3 dny zdarma“ (`/vyzkouset`)
- `noindex, nofollow`

**Portal + free trial (proxied, `vercel.json` rewrites):** `/portal/*` and `/vyzkouset` are served by the
separate Vite app `nikec17/nexivo-portal` (nexivo-portal.vercel.app, built with `base: '/portal/'`).
Trial clients and paying clients share the same portal; it adapts to the account's plan.

**Videoeditor (proxied):** `/videoeditor/*` is served by the separate Node app `romanrichter1/nexivo-videoeditor` on Render
(nexivo-strih.onrender.com, which accepts the `/videoeditor` prefix). Internal tool, `noindex`. AI and transcription calls go from the browser straight to Render.

CTAs „Vyzkoušet zdarma“ (nav + hero) link to `/vyzkouset`.

„Zapomenuté heslo?“ calls `resetPasswordForEmail` (redirect to `/portal/`, the portal shows the new-password form).
Czech auth e-mail templates for the portal (GoTrue fetches them by URL): `email/potvrzeni-emailu.html`, `email/reset-hesla.html`, `email/zmena-emailu.html` (Go template, `{{ .ConfirmationURL }}`).
Legal: VOP článek IIIa (`#zkusebni-verze`) covers the trial and the subscription; gdpr.html lists Stripe, OpenRouter/Anthropic, Hetzner, Google.

**Dashboard** (`klient/dashboard.html`):
- React 18 via CDN + Babel standalone (JSX inline)
- Hash routing: `#/home`, `#/agent`, `#/reception`, `#/chatbot`
- Three services: AI agent, AI recepční, Chatbot
- Interactive charts: Kč/Hodiny toggle + Den/Týden/Měsíc/Rok
- Sidebar hamburger menu on mobile (< 900px)
- All CSS inline in `<style>`, all JSX in one `<script type="text/babel">`

---

## Aktivace účtu (`klient/aktivovat.html` + `api/aktivace.js`)

Formulář posílá JSON na `/api/aktivace` (Vercel serverless, CommonJS, bez závislostí).

- **Vždy:** Fakturoid API v3 → najde/založí odběratele podle IČO. **Tohle je jediné trvalé
  úložiště kontaktu** — i u platby kartou, aby se lead neztratil.
- **`platba = faktura`:** navíc vystaví **jednorázovou** fakturu se splatností v den vystavení
  (`FAKTUROID_DUE_DAYS=0`) a pošle ji klientovi. Odkaz na fakturu (`public_html_url`) se vrací
  do prohlížeče a zobrazí na potvrzovací obrazovce, takže klient může zaplatit hned.
- **`platba = karta`:** jen odběratel, pak redirect na Stripe Payment Link.

**Odeslání faktury mailem** má tři úrovně: Fakturoid (jen placený tarif, jinak 403) →
Resend (když je `RESEND_API_KEY`) → odkaz na obrazovce. Účet `riventi1` je na placeném tarifu,
takže platí první úroveň a faktura klientovi reálně odchází. Notifikace majiteli jde jen přes
Resend, který nastavený není — je best-effort, takže požadavek projde i bez ní.

**Účet Fakturoid:** slug `riventi1`, RIVENTI s.r.o., IČO 19892292, `vat_mode:
identified_person` → **fakturuje se bez DPH**, `FAKTUROID_VAT_RATE=0`. Klíče pro Client
Credentials se berou z **Nastavení → Uživatelský účet → API**, ne z OAuth aplikace.

Ceny počítá `priceFor()` — aktivace stojí 24 900 Kč za agenta, s množstevní slevou 20 %
při dvou a 40 % od tří výš. Na faktuře jsou vždy dva řádky: produkt „Konzultační
a implementační služby v oblasti automatizace procesů" a pod ním sleva.

| Agentů | Před slevou | Sleva | Celkem jednorázově |
|--------|-------------|-------|--------------------|
| 1 | 24 900 | — | 24 900 |
| 2 | 49 800 | 20 % | 39 840 |
| 3 | 74 700 | 40 % | 44 820 |
| 4 | 99 600 | 40 % | 59 760 |
| 5 | 124 500 | 40 % | 74 700 |

Tabulka výše platí pro **platbu fakturou** (jednorázově).

**Platba kartou = měsíční předplatné přes Stripe** (ne jednorázová částka):

| Agentů | Měsíčně |
|--------|---------|
| 1 | 2 490 Kč |
| 2 | 4 990 Kč |
| 3 | 7 490 Kč |
| 4 | 9 990 Kč |
| 5 | 12 490 Kč |

Stripe Payment Links pro kartu musí být nastavené jako opakovaná měsíční platba s těmito částkami.

Ochrana: jen POST, kontrola `Origin`, honeypot pole `website`, serverová validace všech polí.

**Proměnné prostředí ve Vercelu** (nastaveno v Production):
`FAKTUROID_SLUG`, `FAKTUROID_CLIENT_ID`, `FAKTUROID_CLIENT_SECRET`, `FAKTUROID_USER_AGENT`,
`FAKTUROID_VAT_RATE`, `FAKTUROID_DUE_DAYS`, `NOTIFY_EMAIL`.
Volitelné, zatím nenastavené: `RESEND_API_KEY`, `MAIL_FROM` — bez nich se jen neposílají maily.

---

## Diktafon (`diktafon.html` + `diktafon.js` + `api/diktafon.js`)

Dlouhé diktování v autě (iPhone, displej svítí) → knižní text. Klient bere PCM přes AudioWorklet, zahazuje
dlouhé ticho, dělí řeč na WAV úseky do 90 s (limit těla ve Vercelu je 4,5 MB) a každých 5 s ukládá do IndexedDB.
Úseky se přepisují průběžně, bez signálu čekají ve frontě. Server nic neukládá.

- `?akce=prepis` → OpenRouter `/audio/transcriptions`, `?akce=uprava` → `/chat/completions` (prompt `RULES`).
- **Povinné proměnné ve Vercelu:** `OPENROUTER_API_KEY`, `DIKTAFON_KOD` (dlouhý kód, pokusy se neomezují).
  Volitelné: `DIKTAFON_STT_MODEL`, `DIKTAFON_TEXT_MODEL`.
- Kapitoly: hlasem („další kapitola, název…“, rozpozná AI) nebo tlačítkem (úsek s `title: true` = řeč do první pauzy).
  V uloženém textu je název řádek `# Název`; editor ho dělí na kapitoly, export znak # vynechá.
- Po zastavení se z textu sám složí Word (`diktafon-docx.js`: titul, obsah s odkazy, kapitoly na nové stránce, bez knihoven)
  a `?akce=mail` ho pošle přes Resend na adresu uloženou v zařízení. Čekající mail přežije výpadek i zavření stránky.
  Potřebuje `RESEND_API_KEY` a ověřenou doménu odesílatele; volitelně `DIKTAFON_MAIL_FROM`.
- Mikrofon povoluje hlavička `Permissions-Policy` ve `vercel.json`; bez ní nahrávání nefunguje.

---

## Vercel Deployment

```bash
PATH="/opt/homebrew/opt/node@26/bin:/opt/homebrew/bin:$PATH" vercel --prod
```

`cleanUrls: true` → `.html` extensions stripped automatically.  
After deploy, always push to GitHub: `git push origin main`

**Domain:** nexivoai.cz (aliased in Vercel)

---

## Conventions

- **Language:** All nexivo files in Czech (`lang="cs"`), formal vykání
- **No build system** — edit HTML/CSS directly, no transpilation
- **CSS tokens** — use `colors_and_type.css` variables for marketing pages, inline `:root` vars for dashboard
- **Dual file rule ABOLISHED** — `nexivo_landing.html` deleted, `index.html` is the only landing page
- **Icons** — every Nexivo page head carries the same 6-line block: `/favicon.ico?v=2`, `/favicon.svg?v=2`, `/apple-touch-icon.png?v=2`, `/site.webmanifest?v=2`, `theme-color #F7F5EF`, `apple-mobile-web-app-title`. Copy it to new pages.
  Every icon PNG/ICO is exported from `brand/logo.svg` (resvg + sharp); change the SVG, re-export all sizes, bump `?v=`. Never edit the PNGs by hand.
- **Internal links** — always clean paths (`/`, `/nexivo_inquiry`, `/klient`), never `.html` extensions
- **No comments** in code unless WHY is non-obvious

---

## Rollback log (redesign hero + motion, říjen 2026)

Když Roman napíše „smaž animace“ / „vrať hero“ apod., vrať příslušný commit přes `git revert <hash>`
(nikdy ne reset/force-push na `main`) a pushni na `main`. Revertuj odshora dolů.

| Commit | Co dělá | Revert vrátí |
|--------|---------|--------------|
| _(feat/new-logo)_ | Ikona „n.“ překreslená do vektoru (`brand/logo.svg`), nové exporty (favicon.svg/ico, apple-touch, android, maskable, App Store, OG), manifest `theme_color #C5E832`, OG náhled na všech stránkách = `brand/og-image.png` (smazán hero screenshot, `nexivo-og.png` i `og-gen.html`), smazané staré ikony a nepoužívané SVG značky | rastrovou ikonu `icons/nexivo-*.png` |
| `3a813b3` | Nová ikona „n.“: favicon, ikona na plochu iPhonu, manifest aplikace na 11 stránkách (+ dashboard, který byl mezitím smazán) | starý SVG favicon |
| `18d6fce` | Hero úplně statický: nadpis, texty a vrstvy se nehýbou (žádný reveal, rozpad na slova, parallax, plovoucí karty, naklonění dema) | animace v hero zpět |
| `b4f654b` | Srovnání ChatGPT vs agent jako souboj při scrollu (přeškrtávání, skóre 4/4, odznak vs, kategorie řádků) | původní statické dva sloupce |
| `89b2ddd` | Odstraněn Lenis a všechny efekty řízené myší (kurzor, magnetická tlačítka, tilt, spotlight, parallax za myší) — trackpad nešel ovládat | Lenis + efekty myši zpět |
| `ee28ffa` | Motion layer: Lenis, GSAP/ScrollTrigger, parallax vrstvy v hero (mřížka, koule, plovoucí karty), word-reveal nadpisů, clip-path roztažení tmavých sekcí, kurzor, magnetická tlačítka, spotlight/tilt karet | stránku bez JS animací (CSS reveals zůstanou) |
| `e91ef5b` | Interaktivní demo „Zadej úkol“ (`.taskdemo`) místo chatu „Jana Dvořáková“ | původní chat mockup `.callcard` |
| `f9c068d` | Hero vycentrovaný ve stylu Everbot/Editee: pilulka, podtržené „rutinu“, řádek s fajfkami | původní dvousloupcový hero |

Vše v `index.html`, `nexivo_marketing.css` a `CLAUDE.md`; ikona navíc v hlavičkách 12 stránek, `icons/`, `favicon.ico`, `apple-touch-icon.png`, `site.webmanifest`.
