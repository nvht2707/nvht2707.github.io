# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** Solar EPC hiring managers, senior PV design engineers, and recruiters evaluating Nguyễn Văn Hữu Tài (Renewable Energy Engineering student at HCMUTE) for Solar PV / Renewable Energy internships — reviewing on desktop or mobile in 60 seconds, in either Vietnamese or English.
- **Secondary:** Vietnamese homeowners, students, and junior rooftop solar installers using **Tài Solar Engineering Pro** (`/solar/`) on desktop or phone to size rooftop PV layouts, check MPPT strings, simulate NOAA shading, and model 5-tier EVN payback.

## Product Purpose

TAI.WORLD (`nvht2707.github.io`) is an engineering portfolio and working software showcase that proves renewable energy competency through verifiable, zero-backend browser tools rather than static claims. Success means a technical reviewer immediately trusts the candidate's engineering rigor (portfolio → A4 CV → live `/solar/` workbench) and a rooftop user can size a PV system with consistent, transparent numbers.

## Positioning

Unlike generic student portfolios that only list coursework or screenshots, TAI.WORLD ships an interactive, offline-capable rooftop PV engineering suite (29 real equipment datasheets, 32-vertex 3D/2D roof + 30-min NOAA shading, AutoCAD DXF/SVG export, temperature-adjusted MPPT sizing, Cu/Al voltage drop, Battery Lab, and Vietnam's 5-tier EVN Decision 2892/QĐ-BCT 20-year cash flow) alongside live Telegram automation bots (`@taidzbot`, `@Taifinancebot`) and a print-ready A4 CV.

## Operating Context

- Static hosting on GitHub Pages (`https://nvht2707.github.io/`) with optional backend integration (`meta[name="tai-api-base"]` for contact form and cloud project sync) and offline PWA support (`sw.js`).
- Evaluated both in bright office/field environments (light blueprint mode + A4 print) and low-light desktop/evening sessions (dark telemetry mode).
- Three surfaces share one identity: `/` (Experience/Persuade portfolio), `/cv/` (Read A4 print-ready resume), and `/solar/` (Operate PV engineering workbench + quick homeowner estimator + optional 3D house showcase).

## Capabilities and Constraints

- **Vanilla stack:** Pure HTML5, CSS3, and ES6+ JavaScript — zero framework build step, keeping load fast and maintenance self-contained.
- **Business logic preservation:** All PV formulas, NOAA solar position math, 29 equipment datasheets, DXF/SVG/PDF exporters, Open-Meteo ERA5 integration, EVN 5-tier tariff engine, and optional `/api/*` endpoints must remain intact.
- **Single irradiance truth:** City PSH defaults across `/` and `/solar/` must agree (using the ERA5 / Decision 2305 baseline, e.g., TP.HCM `4.33 h/day`).
- **Bilingual parity:** `/` and `/cv/` are fully bilingual (VI/EN via `localStorage` key `tai-lang`); `/solar/` is currently Vietnamese-primary and must disclose `(Vietnamese UI)` when launched from English mode on `/`.
- **Theme continuity:** All three surfaces share a single theme preference (`tai-theme-v4`) with complete Light Blueprint and Dark Telemetry parity.
- **Direct workspace entry:** `/solar/` opens directly into the functional workspace (with the 3D house model `#sunHome` available on demand via a dedicated button rather than blocking initial entry).

## Brand Commitments

- **Identity:** TAI.WORLD · Nguyễn Văn Hữu Tài · HCMUTE Renewable Energy Engineering.
- **Voice:** Direct, technical, candid about scope limits (e.g., *"Chỉ dùng để học"*, *"Chưa tính tải trọng gió, diode bypass..."*), never hyperbolic.
- **Tone:** Restrained CAD / precision engineering instrument aesthetic — never decorative neon cosplay, click confetti, or toy props.

## Evidence on Hand

- `index.html`, `tai-site.css`, `tai-site.js`, `tai-sunset.webp`, `tai-hillside.webp`, `tai-solar.webp`, `tai-radar.webp`, `tai-finance.webp` — live portfolio and mini PV oscilloscope / quick estimator.
- `cv/index.html` — bilingual A4 print-ready CV.
- `solar/` — complete 7-module PV workbench (`solar.js`, `evn-roi.js`, `cloud-sync.js`, `solax-ui.js`, `home.js`).
- `backend/` — optional Node/Cloudflare Worker contact & cloud-sync API (not deployed on static GitHub Pages unless `tai-api-base` is configured; never fabricate live backend responses).

## Product Principles

1. **Numbers over decoration:** Real formulas, datasheets, and transparent assumptions lead; every visual chrome element must earn its place.
2. **One continuous instrument across surfaces:** Navigating between `/`, `/cv/`, and `/solar/` preserves theme, language context, irradiance baselines, and a clear return path.
3. **Direct access to work:** Never gate tools behind mandatory splash screens or hidden navigation.
4. **Honest states:** Forms, cloud links, and mode switches always tell the truth upfront (e.g., `mailto:` fallback vs live API, loading vs no-JS).

## Accessibility & Inclusion

- Target **WCAG 2.1 AA** across both Dark and Light themes (body/placeholder contrast ≥ 4.5:1, large text ≥ 3:1).
- Minimum **44×44px** touch targets on mobile/coarse pointers, zero horizontal overflow at `390px` width, visible `:focus-visible` outlines on all interactive controls and charts, valid WAI-ARIA roles, and respectful `prefers-reduced-motion` handling.
