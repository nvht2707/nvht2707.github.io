---
name: TAI.WORLD
description: Precision CAD Blueprint & Solar PV Telemetry Design System for Nguyễn Văn Hữu Tài's portfolio, A4 CV, and Tài Solar Engineering Pro.
colors:
  canvas-dark: "#05080f"
  surface-dark: "#0b111c"
  surface-dark-alt: "#0f1726"
  surface-dark-raised: "#131e30"
  line-dark: "#1e2d44"
  line-dark-hi: "#2d4668"
  ink-dark: "#edf3fc"
  muted-dark: "#9bb0cc"
  canvas-light: "#f1f5fa"
  surface-light: "#ffffff"
  surface-light-alt: "#f5f8fc"
  surface-light-raised: "#e4ecf5"
  line-light: "#cbd6e4"
  line-light-hi: "#96adc7"
  ink-light: "#0b1320"
  muted-light: "#475569"
  signal-emerald: "#34f59a"
  signal-emerald-light: "#0f7a4a"
  signal-cyan: "#38bdf8"
  signal-blue-light: "#1463b4"
  solar-amber: "#f5b335"
  solar-amber-ink: "#0e1d30"
  fault-rose: "#fb7185"
  fault-red-light: "#b91c1c"
typography:
  display:
    fontFamily: "Be Vietnam Pro, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(38px, 5vw, 68px)"
    fontWeight: 800
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Be Vietnam Pro, system-ui, -apple-system, sans-serif"
    fontSize: "clamp(22px, 2.2vw, 30px)"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Be Vietnam Pro, system-ui, -apple-system, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.28
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Be Vietnam Pro, system-ui, -apple-system, sans-serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.6
  label-mono:
    fontFamily: "JetBrains Mono, Cascadia Mono, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0.04em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button-primary-dark:
    backgroundColor: "{colors.signal-emerald}"
    textColor: "#04150d"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-primary-light:
    backgroundColor: "{colors.signal-emerald-light}"
    textColor: "#ffffff"
    rounded: "{rounded.sm}"
    padding: "0 18px"
    height: "44px"
  button-solar-primary:
    backgroundColor: "{colors.solar-amber}"
    textColor: "{colors.solar-amber-ink}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "44px"
  panel:
    backgroundColor: "{colors.surface-dark}"
    rounded: "{rounded.md}"
    padding: "20px 22px"
---

# Design System: TAI.WORLD

## Overview

**Creative North Star: "The Precision Solar Blueprint"**

TAI.WORLD blends the calm clarity of an engineering blueprint with the live readability of a photovoltaic telemetry panel. Every visual choice exists to reinforce technical credibility: crisp Vietnamese diacritics, tabular numerals for measurements, structured specification layouts, and high-contrast surfaces that stay legible in bright field sunlight or dark late-night workspaces.

We intentionally reject decorative "AI slop" tropes: gradient display text, zero-offset neon halos, decorative pulsing dots, click confetti bursts, ambient dust particles, and cosmetic SCADA labels stamped onto non-instrument prose. Instrument detailing (corner registration ticks, status indicators) is reserved strictly for genuine technical instruments such as the live 24h PV oscilloscope and featured Solar specification panel.

**Key Characteristics:**
- Shared Light Blueprint and Dark Telemetry token architecture synced via `tai-theme-v4` across `/`, `/cv/`, and `/solar/`.
- `Be Vietnam Pro` for all Vietnamese/English UI and display copy, paired with `JetBrains Mono` (`tabular-nums`) strictly for code, measurements, units, and coordinates.
- Restrained elevation built from 1px structural borders and tonal surface steps rather than heavy glow shadows.
- Minimum 12px functional UI labels and 44×44px touch targets on mobile/coarse pointers.

## Colors

A technical navy-and-slate neutral scale anchors content while emerald/teal signals healthy PV output, cyan/blue guides focus and navigation, and solar amber highlights primary engineering actions.

### Primary
- **Signal Emerald (Dark)** (`#34f59a`) / **Blueprint Emerald (Light)** (`#0f7a4a`): Primary portfolio CTAs, active PV generation readouts, and verified status accents.
- **Solar Amber** (`#f5b335`) with **Deep Navy Ink** (`#0e1d30`): Primary action buttons in `/solar/` (PDF export, key calculations), always paired with dark ink (`≥ 9:1` contrast), never muted gray text.

### Secondary
- **Telemetry Cyan (Dark)** (`#38bdf8`) / **Engineering Blue (Light)** (`#1463b4`): Keyboard `:focus-visible` rings, active links, and secondary technical metrics.

### Neutral
- **Dark Telemetry Surfaces:** Deep Navy (`#05080f`), Panel Slate (`#0b111c`), Alt Slate (`#0f1726`), Raised Slate (`#131e30`), Hairline (`#1e2d44`), Border Hi (`#2d4668`), Primary Ink (`#edf3fc`), Muted Ink (`#9bb0cc`).
- **Light Blueprint Surfaces:** Blueprint Canvas (`#f1f5fa`), Paper White (`#ffffff`), Soft Slate (`#f5f8fc`), Raised Tint (`#e4ecf5`), Hairline (`#cbd6e4`), Border Hi (`#96adc7`), Deep Ink (`#0b1320`), Muted Slate (`#475569`).

### Semantic
- **Fault Rose (Dark)** (`#fb7185`) / **Fault Crimson (Light)** (`#b91c1c`): Validation errors, MPPT voltage violations, and destructive actions.

### Named Rules
**The Earned-Signal Rule.** Never apply neon glow halos (`box-shadow: 0 0 ...`) or pulsing animations to static labels; reserve signal hues strictly for live metrics, active states, and semantic warnings.

**The Single-Theme-Key Rule.** All three surfaces (`/`, `/cv/`, `/solar/`) read and write `tai-theme-v4`, ensuring seamless Light Blueprint and Dark Telemetry transitions with zero dark-only dead toggles.

## Typography

**UI & Display Font:** `'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif` — engineered specifically for crisp Vietnamese diacritics and balanced geometric proportions at both hero and dense form sizes.

**Data & Code Font:** `'JetBrains Mono', 'Cascadia Mono', Consolas, monospace` — paired with `font-variant-numeric: tabular-nums` exclusively for PV numbers, coordinates, units, timestamps, and datasheet specs.

### Hierarchy
- **Display (`h1`)** (`800`, `clamp(38px, 5vw, 68px)`, `line-height: 1.06`, `letter-spacing: -0.03em`): Solid high-contrast ink with bold weight contrast—never gradient-clipped text.
- **Headline (`h2`)** (`700`, `clamp(22px, 2.2vw, 30px)`, `line-height: 1.18`, `letter-spacing: -0.02em`): Clear section anchors without stacked uppercase eyebrow kickers.
- **Title (`h3`)** (`700`, `18px–24px`, `line-height: 1.28`): Project titles and workbench panels.
- **Body (`p`, `dd`)** (`400`, `15px–15.5px`, `line-height: 1.6`, measure `60–75ch`): Comfortable reading across portfolio case summaries, CV bullets, and engineering notes.
- **Mono Label** (`600`, `12px` minimum floor, `letter-spacing: 0.04em`): Form labels, telemetry readouts, and specification keys; never drop functional UI labels below `11.5px`.

## Layout

- **Portfolio (`/`):** Centered `min(90%, 1200px)` container (`92%` below `860px`), 2-column project grid with full-width flagship Solar showcase, asymmetric 2-column About + PV Oscilloscope pair, 3-column principles/skills/roadmap grids collapsing cleanly to 1 column below `860px`.
- **CV (`/cv/`):** Centered `max-width: 820px` A4 paper sheet (`padding: 36px 42px` desktop, `24px 18px` mobile) with `overflow-wrap: anywhere` on URLs and strict `@media print` A4 rules (`11mm 12mm` margins).
- **Solar Workbench (`/solar/`):** Centered `min(1200px, 94%)` shell with direct entry into the workspace, bottom-docked thumb-friendly navigation on mobile (`≤ 870px`), and grouped secondary controls inside collapsible popovers.

## Elevation & Depth

Surfaces rely primarily on 1px structural borders (`--line`) and subtle tonal stepping (`--bg` → `--surface` → `--raised`) rather than blurred elevation clouds.

**Shadow Vocabulary:**
- `dialog-shadow`: `0 18px 40px rgba(3, 8, 18, 0.45)` — modal dialogs and popovers only.
- `sheet-shadow-dark`: `0 18px 48px rgba(0, 0, 0, 0.36)` — A4 CV paper sheet on dark canvas.
- `sheet-shadow-light`: `0 8px 24px rgba(15, 23, 42, 0.08)` — A4 CV paper sheet on light canvas.

**The Flat-Instrument Rule.** Do not nest bordered cards inside bordered cards; use hairline dividers (`1px solid var(--line)`) or subtle surface tints to separate sub-blocks within a panel.

## Shapes

- **Portfolio & Instruments:** Crisp machined corners (`6px` buttons/inputs, `10px` panels/dialogs) with `1px` borders.
- **Solar Workbench:** Softened functional corners (`8px`–`14px`) harmonized between Pro and Consumer modes.
- **Corner Ticks:** `.cad-panel::after` registration ticks appear only on dedicated engineering instrument panels (`#pv-widget`, flagship Solar spec panel), never on biographical prose or contact forms.

## Components

- **Primary & Secondary Buttons:** Minimum `44px` height, clear `2.5px` `:focus-visible` outline (`--cyan` / `--blue`), subtle `-1px` hover lift on hover-capable devices, `0.48` opacity when disabled.
- **Navigation Bar:** Sticky header with `backdrop-filter: blur(12px)`, concise items (`≤ 5` desktop links), mobile menu including `CV`, and consistent `VI / EN` + Theme controls across surfaces.
- **Instrument Cards & Modals:** Bounded action buttons (never stretched `::after` overlays that block text selection), clear close buttons (`44×44px` on touch), native `<dialog>` with backdrop dismiss.
- **Tabs & Mode Switchers:** Semantic `role="tablist"` + `role="tab"` + `aria-selected` with Left/Right arrow-key navigation in `/solar/` Pro, plus a unified `Thợ | Người dùng` switcher that respects both Light and Dark themes.

## Do's and Don'ts

### Do:
- **Do** keep all functional UI text at `12px` or larger and verify `≥ 4.5:1` contrast (including form placeholders and chart labels) in both Dark and Light themes.
- **Do** use `Be Vietnam Pro` + `JetBrains Mono` (`tabular-nums`) consistently across `/`, `/cv/`, and `/solar/`.
- **Do** preserve visible `:focus-visible` outlines on every interactive button, link, tab, and chart bar.
- **Do** target `prefers-reduced-motion: reduce` selectively to disable ambient/looping motion while preserving instant state feedback.

### Don't:
- **Don't** use gradient-clipped text (`background-clip: text`), zero-offset neon halos, decorative pulsing dots, or click confetti bursts.
- **Don't** apply left-bar side-tabs (`border-left: 3px` on rounded boxes) or hardcode dark-only backgrounds inside themeable views.
- **Don't** stretch pseudo-element click overlays across multi-action cards or text blocks.
- **Don't** diverge city PSH constants or `localStorage` theme keys between `/` and `/solar/`.
