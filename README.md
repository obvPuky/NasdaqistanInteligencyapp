# NasdaqistanIntel

A modern, responsive, local-first Nasdaq trading dashboard designed and maintained by **Lukas Baranovic**. It is plain HTML, CSS, and JavaScript: no build step, framework, backend, or API key is required.

## What is included

- **Trading-day overview** with the current New York session, next-window countdown, daily P&L, loss buffer, trade count, and checklist progress.
- **DST-aware session map** built around `America/New_York` and converted to the visitor's local time.
- **Lukas's CRT playbook**, adapted from the supplied “CRT NASDAQ STRATEGY” notes: Prague execution window, 1H range/key-level framing, 1-minute confirmation, OB/FVG/IFVG/BB confluence, retest discipline, and the major-news rule.
- **Daily plan and key-level board** with bias, reference price, prior-day and overnight levels, CRT key level, invalidation, target, thesis, distance-to-level calculations, and copy-previous-day support.
- **Position and risk planner** for NQ, MNQ, QQQ, or custom point values, with fees, slippage, direction validation, reward-to-risk, and optional daily-loss-buffer sizing.
- **Market-structure reader** for pasted OHLC candles with simplified fair value gap and order-block candidates on a responsive, high-DPI canvas.
- **Trade journal** with filters, expectancy, profit factor, win rate, plan adherence, streaks, and CSV export.
- **Daily risk guard** and **seven-point pre-market checklist**, keyed to the user's local calendar day.
- **Curated news wire** with search/direction filters and a clear dated/static-feed disclosure.
- **Responsive mobile layout** with touch-friendly controls, a fixed bottom navigation, table overflow handling, and accessible labels/focus states.

## Run locally

Serve the folder over HTTP, then create a throwaway demo codename. A local server is required for predictable multi-page localStorage behavior; browsers do not guarantee shared storage between separate `file://` pages.

```bash
python -m http.server 8080
```

Then visit `http://localhost:8080/login.html`.

## Deploy to GitHub Pages

Push the folder contents to a repository, then enable **Settings → Pages → Deploy from a branch** for the repository root. All links are relative and no build command is needed.

## Important limitations

- **The login is a demo convenience, not security.** Accounts, lightly obscured passphrases, and sessions exist only in localStorage. Never use a real password.
- **Trading records are browser-local.** Clearing site data removes them; use the journal's CSV export for a portable copy.
- **The News Wire is a dated editorial snapshot, not a live feed.** A production feed should use a licensed provider through a server or serverless proxy so its API key is not exposed.
- **The pattern reader is an educational review aid, not a signal engine.** Its FVG/order-block rules are intentionally simplified.
- **The privacy page describes this static build only.** Review it again before adding analytics, a backend, payments, cloud sync, or real accounts.

## File structure

```text
index.html          Dashboard and trader tools (demo-login gated)
news.html           Searchable curated news snapshot (demo-login gated)
login.html          Local demo login
register.html       Local demo registration
privacy.html        Plain-language static-build privacy brief
assets/style.css    Shared responsive design system
assets/auth.js      localStorage demo access helpers
assets/common.js    Clock, safe auth badge, and timezone-aware sessions
assets/dashboard.js Plans, chart, sizing, journal, risk guard, and checklist
```

NasdaqistanIntel is a planning and review toolkit, not investment advice.
