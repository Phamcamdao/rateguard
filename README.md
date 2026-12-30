# RateGuard

**Free, 100% client-side freelance pricing calculator, scope-creep simulator, and instant vector Quote PDF generator.**

- **Live Demo:** https://rateguard.kinhku.workers.dev
- **Upwork Fee Calculator:** https://rateguard.kinhku.workers.dev/upwork-fee-calculator
- **Fiverr Fee Calculator:** https://rateguard.kinhku.workers.dev/fiverr-fee-calculator
- **Scope Creep Simulator:** https://rateguard.kinhku.workers.dev/scope-creep-calculator

## What It Solves

1. **Reverse Rate & Real Take-Home Calculator:** Uses compound reverse gross-up math (`Net / (1 - Tax) / (1 - PlatformFee)`) plus realistic billable hours, unpaid weeks off, business expenses, and a slow-month buffer so freelancers stop undercharging.
2. **Scope Creep Simulator:** Visualizes how unpaid revision rounds and unplanned calls erode a fixed-price project's effective hourly rate, calculates a fair Change Order fee, and provides a 1-click polite Change-Order email template.
3. **1-Click Anti-Scope-Creep Quote PDF:** Generates a clean, selectable vector PDF directly in the browser via `jsPDF` with a built-in revision cap & Change-Order protection clause. Zero server uploads.

## Tech Stack ($0 Operating Cost)

- **Framework:** Astro 6 (Static Site Generation + Islands Architecture) + React 19
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`)
- **PDF Generation:** `jsPDF` (100% client-side)
- **Hosting:** Cloudflare Workers Static Assets (`wrangler.jsonc`)

## Local Development

```bash
npm install
npm run dev
```

## Build & Deploy

```bash
npm run build
npm run deploy
```
