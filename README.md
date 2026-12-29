# Daily Digest (`v2.0.0-math`)

Original **6-tab Daily Digest UI** powered by the **v2.0.0 institutional-grade quantitative calculation engine** ([QUANT_ENGINE_SPEC.md](./QUANT_ENGINE_SPEC.md)).

> **Live Demo:** [svishops.github.io/DailyDigest](https://svishops.github.io/DailyDigest/)  
> **Branch:** `feat/v2-math-only` (original v1 look & layout, upgraded math under the hood)  
> **Optional Full UI Branch:** `feat/v2-quant-engine` / tag `v2.0.0` (adds Forecast & Risk cone, Options sub-views, and 7th Scanner tab)  
> **Changelog:** [CHANGELOG.md](./CHANGELOG.md)

---

## Core Honesty Contract

Public daily OHLC + macro data has very low directional signal-to-noise. DailyDigest v2.0.0 enforces strict quantitative discipline:

- **No magic priors or clamps:** No copying `^VIX` onto single stocks or commodities, no hardcoded crypto IV (`55`), no hardcoded directional weights/biases, and no `[15%, 80%]` probability clamping.
- **Fail closed to `null`:** Missing, stale, non-finite, or short-history inputs return `null` instead of fabricating values.
- **Skill-gated directional forecasts:** Ordinal logistic regression is evaluated via purged & embargoed walk-forward CV. Whenever out-of-sample Brier Skill Score is non-positive, the model shrinks to the empirical base rate and displays **`DIRECTION: BASE RATE (NO EDGE)`**.
- **Real edge focus:** Exact Yang-Zhang / EWMA / HAR-RV / factor-decomposed volatility, fat-tailed quantile bands (Cornish-Fisher / Student-$t$), VaR/ES, Ledoit-Wolf correlations, bps yield moves, options Greeks/skew/GEX, and Meeus ELP2000/82 ephemeris.

---

## Architecture

```text
DailyDigest/
├── index.html                  # 7-tab app (U.S., Comm, Crypto, Astro, News, India, Scanner)
├── package.json                # v2.0.0 scripts (zero npm dependencies)
├── QUANT_ENGINE_SPEC.md        # Authoritative calculation specification
├── CHANGELOG.md                # Semver release notes
├── shared/
│   ├── metrics.js              # Pure UMD quant engine (vol, tail risk, tech, LW corr, CV, Meeus)
│   ├── options.js              # Pure UMD Black-Scholes, Greeks, IV solver, Max Pain, Skew, GEX
│   └── live-refresh.js         # Optional browser live-refresh helper
├── js/
│   ├── config.js               # Tab metadata, FX engine, asset definitions
│   ├── charts.js               # TradingView widget loader
│   ├── search.js               # Ticker search dropdowns
│   ├── renderers.js            # Overview cards, bps yield tiles, dynamic P/C & vol badges
│   ├── forecast-panel.js       # Forecast & Risk sub-view (SVG cone, VaR/ES, LW corr, scorecard)
│   ├── options-panel.js        # Options sub-view (Smile, Term Structure, OI Walls, NTM Chain) + Scanner
│   ├── data-loader.js          # Hydrates digest.json + options.json (no extSpot clamping!)
│   └── app.js                  # Routing, sub-view switching, theme, keyboard shortcuts 1–7
├── scripts/
│   ├── backtest.mjs            # 5Y purged & embargoed walk-forward CV & significance tests
│   ├── fetch-data.mjs          # 5Y OHLCV, FRED bps rates, Deribit DVOL/perp, RSS, Astro, Scorecard
│   └── fetch-options.mjs       # CBOE (U.S.), Deribit (Crypto), NSE best-effort (India), IV-only (Comm)
├── tests/
│   ├── metrics.test.mjs        # All 8 QUANT_ENGINE_SPEC Section 10 invariants
│   └── options.test.mjs        # Black-Scholes parity, Greeks, IV round-trip, chain analysis
└── data/
    ├── digest.json             # Main quantitative snapshot (mirrored to live-brief.json)
    ├── options.json            # Lean strike-level options summaries & NTM chains
    ├── backtest-results.json   # Versioned CV metrics, config hash & trained HAR-RV artifacts
    └── forecast-log.json       # Rolling live prediction scorecard (1D/5D band hit rates)
```

---

## Data Sources (Zero Paid API Keys)

| Market | Price & Macro History | Volatility / Options Chain | Reliability |
|---|---|---|---|
| **U.S. ETFs & Stocks** (`SPY`, `QQQ`, `DIA`, `IWM`, Mag-7) | Yahoo Finance `5y` + FRED CSV (`DGS10`, `DGS2`, `DGS3MO`, `DFII10`, `T10YIE`, `BAMLH0A0HYM2`) | Direct IV (`^VIX`, `^VIX9D`, `^VIX3M`, `^VIX6M`, `^VVIX`, `^VXN`, `^MOVE`) + **CBOE Delayed Options JSON** | High |
| **Crypto** (`BTC`, `ETH`, `SOL`, `BNB`, `XRP`, `DOGE`, `ADA`, `LINK`) | Yahoo Finance `5y` + CoinGecko spot/global + Alternative.me F&G | **Deribit Public API** (`BTC`/`ETH` full options chain, `DVOL`, perp funding/OI/basis) + YZ/EWMA blend for alts | High |
| **Indian Indices & Stocks** (`NIFTYBEES`, `SENSEXIETF`, `BANKBEES`, `RELIANCE`, `HDFCBANK`, `TCS`, `INFY`, `ICICIBANK`, `SBIN`, `ITC`) | Yahoo Finance `5y` + NSE provisional FII/DII | Best-effort **NSE Option Chain API** (indices + equities). When blocked by NSE from datacenter/CI IPs, cleanly fails closed to **`^INDIAVIX` / Factor-Decomposed Vol (`β × India VIX + σ_idio`)** | Medium (run locally for live NSE strikes) |
| **Commodities** (`GOLD`, `BRENT`, `WTI`, `SILVER`, `NATGAS`, `COPPER`) | Yahoo Finance `5y` (flagged `rollAdjusted: false` on `=F`) | `^GVZ` (Gold), `^OVX` (WTI/Brent), YZ/EWMA blend (others) — IV-only (no free strike chain) | High (IV only) |
| **News & Panchang** | BBC, NPR, Al Jazeera, CNBC, MarketWatch, ET, Livemint, NASA, MIT, Ars + GaneshaSpeaks | Meeus ELP2000/82 + Lahiri ayanamsha + sunrise-anchored Vara (`Asia/Kolkata`) | High |

---

## Local Commands

Requires Node.js 20+. Zero `npm install` needed.

```bash
# Run full Section 10 quant + options unit/property test suite
npm test

# Run 5Y purged & embargoed walk-forward backtest -> data/backtest-results.json
npm run backtest

# Fetch 5Y markets, FRED rates, Deribit DVOL/perp, news, astro -> data/digest.json & forecast-log.json
npm run fetch

# Fetch options chains (CBOE, Deribit, NSE best-effort, IV-only commodities) -> data/options.json
npm run options

# Refresh everything
npm run refresh
```

Serve locally with any static server (e.g., `npx serve .` or `python -m http.server 8000`) so `fetch('./data/*.json')` works.

---

## Branching & Versioning Workflow

- **`main`** — untouched v1 baseline (`v1.0.0`, `v1.1.0`, `v1.2.0`).
- **`backup/v1-baseline`** — untouched v1 backup branch.
- **`feat/v2-math-only`** — **current branch**: exact original 6-tab UI powered by the spec-compliant v2 math engine (tagged `v2.0.0-math`).
- **`feat/v2-quant-engine`** — saved optional branch with extra Forecast/Options/Scanner UI panels (tagged `v2.0.0`).

---

## Standalone Cards

- [U.S. Markets](https://svishops.github.io/DailyDigest/cards/us.html) • [Commodities](https://svishops.github.io/DailyDigest/cards/commodities.html) • [Crypto Markets](https://svishops.github.io/DailyDigest/cards/crypto.html) • [Indian Markets](https://svishops.github.io/DailyDigest/cards/india.html) • [Astro Daily](https://svishops.github.io/DailyDigest/cards/astro.html) • [World News](https://svishops.github.io/DailyDigest/cards/news.html)
