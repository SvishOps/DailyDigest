# The Daily Digest (`v2.15.0-yahoo`)

Zero-dependency Broadsheet × Yahoo Finance market dashboard powered by an institutional-grade quantitative volatility, risk, options positioning, live news, and astronomical ephemeris engine.

> **Live Site:** [svishops.github.io/DailyDigest](https://svishops.github.io/DailyDigest/)  
> **Active Branch:** `main` (v1 preserved on `backup/v1-baseline`)  
> **Changelog:** [CHANGELOG.md](./CHANGELOG.md)

---

## Core Honesty Contract

Public daily OHLC + macro data has very low directional signal-to-noise. Daily Digest enforces strict quantitative discipline:

- **No magic priors or fabricated orders:** No copying `^VIX` onto single stocks or commodities, no hardcoded directional weights or `[15%, 80%]` clamps, and zero synthetic options flow when strike chains are unavailable.
- **Fail closed cleanly:** Missing, stale, or blocked inputs (e.g., NSE strike chains or commodity futures intraday bars) display `—` or an honest status notice instead of placeholders.
- **Skill-gated directional odds:** Out-of-sample Brier Skill Score is evaluated via purged & embargoed walk-forward CV. When non-positive, price scenarios display the **5Y Base Rate**.
- **Real edge focus:** Yang-Zhang / EWMA / HAR-RV / factor-decomposed volatility, fat-tailed Student-$t$ bands, VaR/ES, CBOE & Deribit strike-level options GEX/OI walls/skew/term structure, and Meeus ELP2000/82 + JPL orbital ephemeris.

---

## Features

- **Broadsheet Masthead & Unified Pinned Strip:** `Chomsky` blackletter masthead, monochrome B&W module nav (`U.S. Markets`, `Commodities`, `Crypto Markets`, `Astrology`, `News`, `Indian Markets`), and a unified Row 3 pinned bar across **all 6 tabs** (tickers with 20D sparklines, 12 zodiac signs, or 6 news desks).
- **3-Column Market Cockpit:**
  - **Left Rail:** Fear & Greed dial (multi-factor composite), Expected Vol (`±1σ` 1D/1W), and 1D Price Scenarios (100% proportional Bear/Flat/Bull bar).
  - **Center:** Regular & After-Hours close header, **Live TradingView** chart driven by our native toolbar (`Heikin-Ashi` default, `1D–5Y`, `OHLC D/W/M`, separate `Tick 1m–1h`, indicators, `Fullscreen ⛶`) + **Native Canvas chart** (default on Indian Markets, toggleable elsewhere), and a clickable **Yahoo-style Performance Strip (`1D–5Y`) + 4-column Key-Value Stats Grid**.
  - **Right Rail (Institutional Options Analysis):** Real strike-level positioning from `data/options.json` — **Dealer Gamma Regime** (`Long Gamma` / `Short Gamma`, `Net GEX`, `Gamma Flip`, `P/C OI`, `P/C Vol`, `25Δ Skew`, `PW / MP / CW` wall strip), **Strike OI Walls** Put-vs-Call ladder around spot, **Top Dealer Gamma** strike bars, and **IV Term Curve** (`Contango` / `Backwardation`). India & Commodities display an honest **Vol & Move Envelope** card.
  - **Bottom Panel:** Options Snapshot & Vol/Risk Diagnostics (`7 / 5` split).
- **Broadsheet News Front Page:** `Source Serif 4` Lead Briefing + cross-market sub-leads, Market Catalysts rail with `delta` badges, 4-column desk grid (`World | U.S. | India | STEM`), live headline search, and Market desk sub-filters.
- **Astrology & Sky Almanac:** `VEDIC` (Sidereal Lahiri) ↔ `WESTERN` (Tropical) live switching, visual SVG Moon phase disk, illumination `%` & elongation, `IST` Sunrise/Sunset & daylight, Rahu Kalam & Abhijit Muhurat, root-found Next New/Full Moon countdowns, and a compact single-row **Planetary Transits** ribbon (`☉ ☽ ☿ ♀ ♂ ♃ ♄ ☊` with `℞` retrograde markers).
- **Typography:** `Chomsky` masthead, `Source Serif 4` editorial headlines & `oldstyle-nums tabular-nums` strictly on pure numeric values, `IBM Plex Sans` & `JetBrains Mono` UI.

---

## Architecture

```text
DailyDigest/
├── index.html                  # Lightweight shell loading ./cards/*.html partials
├── package.json                # v2.15.0-yahoo scripts (zero npm dependencies)
├── CHANGELOG.md                # Release history
├── cards/                      # Split HTML card partials (no inline <svg> for Live Server safety)
│   ├── us.html
│   ├── india.html
│   ├── crypto.html
│   ├── commodities.html
│   ├── astro.html
│   └── news.html
├── styles/main.css             # Broadsheet × Yahoo Finance theme (light & dark)
├── shared/
│   ├── metrics.js              # Pure UMD quant engine + Meeus/NOAA/JPL sky & panchang math
│   ├── options.js              # Black-Scholes, Greeks, IV solver, Max Pain, Skew, GEX
│   └── live-refresh.js         # Optional browser live-refresh helper
├── js/
│   ├── config.js               # Tab metadata, FX engine, asset defs, astro prose sanitizer
│   ├── charts.js               # Live TradingView controller + custom Native Canvas OHLCV chart
│   ├── search.js               # Inline ticker search dropdowns
│   ├── renderers.js            # Cockpit, options right rail, stats panel, News, Astro
│   ├── data-loader.js          # Hydrates digest.json + options.json
│   └── app.js                  # Parallel card loader, routing, theme, keyboard shortcuts 1–6
├── scripts/
│   ├── backtest.mjs            # 5Y purged & embargoed walk-forward CV
│   ├── fetch-data.mjs          # 5Y OHLCV + 1m/5m intraday, FRED rates, Deribit, RSS, astro
│   └── fetch-options.mjs       # CBOE (U.S.), Deribit (Crypto), NSE best-effort, IV-only Comm
├── tests/
│   ├── metrics.test.mjs        # Section 10 quant invariants
│   └── options.test.mjs        # Black-Scholes parity, Greeks, IV, chain analysis
└── data/
    ├── digest.json             # 5Y market snapshot, intraday bars, news, panchang, astro
    ├── options.json            # Strike-level options summaries, OI walls, GEX, term curve
    ├── backtest-results.json   # CV metrics & HAR-RV artifacts
    └── forecast-log.json       # Rolling live prediction scorecard
```

---

## Data Sources (Zero Paid API Keys)

| Market | Price & Macro History | Volatility / Options Chain | Reliability |
|---|---|---|---|
| **U.S. ETFs & Stocks** (`SPY`, `QQQ`, `DIA`, `IWM`, Mag-7) | Yahoo Finance `5y` + `1m`/`5m` + FRED CSV (`DGS10`, `DGS2`, `DGS3MO`, `DFII10`, `T10YIE`, `BAMLH0A0HYM2`) | `^VIX`, `^VIX9D`, `^VIX3M`, `^VIX6M`, `^VVIX`, `^VXN`, `^MOVE` + **CBOE Delayed Options JSON** | High |
| **Crypto** (`BTC`, `ETH`, `SOL`, `BNB`, `XRP`, `DOGE`, `ADA`, `LINK`) | Yahoo Finance `5y` + `1m`/`5m` + CoinGecko + Alternative.me F&G | **Deribit Public API** (`BTC`/`ETH` strike chains, `DVOL`, perp funding/OI/basis) + YZ/EWMA blend for alts | High |
| **Indian ETFs & Stocks** (`NIFTYBEES`, `SENSEXIETF`, `BANKBEES`, etc.) | Yahoo Finance `5y` + `1m`/`5m` + NSE provisional FII/DII | Best-effort NSE Option Chain; fails closed to **`^INDIAVIX` / Factor-Decomposed Vol** | Medium |
| **Commodities** (`GOLD`, `BRENT`, `WTI`, `SILVER`, `NATGAS`, `COPPER`) | Yahoo Finance `5y` (`rollAdjusted: false` on `=F`) | `^GVZ`, `^OVX`, YZ/EWMA blend (IV only — no free strike chain) | High (IV only) |
| **News & Sky Almanac** | BBC, NPR, Al Jazeera, CNBC, ET, Livemint, OilPrice, NASA, MIT, Ars | Meeus ELP2000/82 + JPL J2000 orbital elements + NOAA solar (`IST`) | High |

---

## Local Commands

Requires Node.js 20+. Zero `npm install` needed.

```bash
npm test       # Unit & property test suite (metrics + options)
npm run backtest
npm run fetch
npm run options
npm run refresh
```

Serve locally via VS Code Live Server or `npx serve .` / `python -m http.server 8000` so `fetch('./cards/*.html')` and `fetch('./data/*.json')` work.

---

## Branches

- **`main`** — active production branch (deploys to GitHub Pages).
- **`backup/v1-baseline`** — untouched v1 backup.
- **`feat/v2-yahoo-ui`** — feature branch merged into `main`.
