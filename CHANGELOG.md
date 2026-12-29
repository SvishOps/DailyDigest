# Changelog

All notable changes to DailyDigest follow [Semantic Versioning](https://semver.org/).

## [2.0.1-math] - 2026-12-29 (branch: `feat/v2-math-only`)

### Changed
- **Unified layout grid & calmer visual hierarchy**: Locked header, nav, `<main>`, market cards, drivers, charts, Astro, and World News to `max-w-7xl mx-auto px-4 sm:px-6` with uniform `p-5 sm:p-6`, `space-y-5`, and `gap-4`. Softened borders/surfaces in both Dark and Light Beige modes and replaced boxed indicator strips with clean 2-line `.stat-cell` tiles (Commodities adapts dynamically to a full-width 3-column cue row; India `FII / DII Cash` spans edge-to-edge below the 6 macro tiles).
- **Inline Options Snapshot (no dropdown, no extra tab)**: Added visible inline Options strips across all 4 market tabs (`#us-options-strip`, `#crypto-options-strip`, `#india-options-strip`, `#commodities-options-strip`). Live chains (CBOE U.S., Deribit BTC/ETH) display a 6-cell row (`ATM IV`, `Straddle Move`, `25Δ Skew`, `P/C OI Ratio`, `Max Pain`, `Call / Put Wall`) plus `Exp`, `VRP (var-bps)`, and `Net GEX`. IV-only/fallback markets (India, Commodities) display a 4-cell row (`Est. Ann Vol / IV`, `IV Rank (252D)`, `VRP (IV² − RV²)`, `1D 68% Band`).
- **Sentiment dial & chip contrast**: Replaced the straight gauge needle (which crossed the score digits) with an arc marker dot, raised active ticker chip contrast across both themes, and kept lowercase `±1σ` rendering inside uppercase headers.

### Fixed
- Conviction-margin + `NO EDGE (BASE)` rule and restored 5Y purged walk-forward `data/backtest-results.json` base rate (see commit `2c05e14`).
- Eliminated `-0.00%` display in `renderExpectedPct`, standardized `var-bps` labeling with tooltip, added comma formatting to India's `Gold` macro tile, removed duplicate `AMEX:SPY` chart label, and scrubbed static placeholder values in `index.html`.

## [2.0.0] - 2026-12-29 (branch: `feat/v2-quant-engine`)

### Added
- **Quantitative Calculation Engine v2.0.0 (`shared/metrics.js`)** conforming to `QUANT_ENGINE_SPEC.md`:
  - Data hygiene: OHLC repair/flagging, strict UTC-date inner join, `availableAtUtc` point-in-time filter, Huberized `±5σ_MAD` returns, basis-point yield deltas.
  - Volatility & tail risk: Close-to-Close, Yang-Zhang, EWMA (`λ = 0.94`), lagged return/gap/intraday surprises, 3-tier forward vol hierarchy (Direct IV + HAR-RV, factor-decomposed single-stock vol, pure realized blend), VRP, term structure, 252D percentile rank & robust z-score, lognormal / Cornish-Fisher / variance-matched Student-$t$ bands, VaR & Expected Shortfall (95% / 99%).
  - Technicals & risk: SMA-seeded EMA (9/20/50/200), Wilder RSI(14), Wilder ATR(14) + lagged range expansion, MACD(12,26,9) + normalized histogram, TSMOM, Kaufman ER(20), Variance Ratio, regular-session CLV `[-1, +1]`, RVOL(20), Amihud illiquidity, Donchian position, true 24-bin Volume Profile (70% CME/Steidlmayer expansion) with `tpo*` fallback, ATR-spaced S/R with lagged `k=2` fractals, drawdown/Sharpe/Sortino/Calmar/Ulcer.
  - Cross-asset: Analytical Ledoit-Wolf (2004) constant-correlation shrinkage covariance/correlation with `nEff`, systemic absorption ratio (`AR₁`/`AR₂`), correlation-break `Δρ`, Vasicek-shrunk factor beta (down/up beta, `R²`, idiosyncratic surprise).
  - Regime forecasting: Cumulative-link Ordinal Logistic Regression with L2 regularization, temperature scaling, trading-day turn-of-month, un-clamped probabilities summing to `1.0 ± 1e-9`, strict out-of-sample skill gate.
  - Sentiment & news: 4-token negation scope, event × asset sensitivity matrix, exponential recency decay, TF-IDF cosine deduplication, unit-safe `pp`/`bps` delta extractor, composite 252D percentile Fear/Greed.
  - Validation stats: purged & embargoed walk-forward splits, Brier/BSS, LogLoss/Skill, Spearman IC, Wilson CI, Kupiec POF, Christoffersen independence, Diebold-Mariano HAC, stationary block bootstrap CI, Deflated Sharpe Ratio.
  - Ephemeris: Meeus ELP2000/82 truncated lunar longitude, solar true longitude with equation of center, Lahiri ayanamsha, Tithi/Nakshatra/Pada/Yoga/Karana, and sunrise-anchored Vara (`Asia/Kolkata`).
- **Options Pricing, Greeks & Chain Engine (`shared/options.js` + `scripts/fetch-options.mjs`)**:
  - Black-Scholes pricing, Greeks (`Δ, Γ, ν, Θ, ρ`), safeguarded IV solver, ATM straddle expected move, 25Δ skew, P/C OI & Vol ratio, max pain, OI walls, dealer GEX estimate, gamma flip, term structure, and NTM chain slice.
  - Live data feeds: CBOE delayed options (all 11 U.S. ETFs & stocks), Deribit public API (`BTC`/`ETH` options + DVOL + perp funding/OI/basis), best-effort NSE Option Chain (`NIFTY`, `BANKNIFTY`, and Indian stocks with clean fail-closed to India VIX / factor-decomposed vol), and `^GVZ`/`^OVX` summaries for commodities.
- **UI**:
  - Compact `Overview | Forecast & Risk | Options` sub-view switcher inside every market card (`js/forecast-panel.js`, `js/options-panel.js`).
  - 7th tab **`Scanner`** (key `7`) comparing U.S., Indian stocks, Crypto, and Commodities side-by-side.
  - Multi-horizon quantile forecast cone SVG, IV smile/skew SVG, term structure SVG, OI walls SVG, and rolling Live Prediction Scorecard (`data/forecast-log.json`).
- **Versioning & Tests**: Added `package.json`, `CHANGELOG.md`, expanded `README.md`, `tests/options.test.mjs`, and rewrote `tests/metrics.test.mjs` covering all Section 10 invariants.

### Changed
- Upgraded `scripts/fetch-data.mjs` to fetch 5Y OHLCV + FRED CSV yields (in bps) + asset-specific IV + Deribit DVOL/perp + Ledoit-Wolf correlations + skill-gated model consumption.
- Upgraded `scripts/backtest.mjs` to purged & embargoed 5Y walk-forward CV with in-fold `VVIX_resid` orthogonalization, continuous HAR-RV & binary vol regime, ordinal logistic directional CV, Kupiec/Christoffersen coverage, and Diebold-Mariano HAC.
- Updated `.github/workflows/update-digest.yml` to run both test suites, fetch options, and commit `data/options.json` & `data/forecast-log.json`.

### Fixed
- Regular-session `dayLow`/`dayHigh` are no longer mutated by extended-hours `extPrice`.
- Removed permanently hardcoded `Put / Call Ratio: 0.89 (Elevated)` and static placeholder values in `index.html`.
- Removed fabricated custom-search fallback prices/IVs in `js/app.js`.
- Removed unlinked dead file `js/institutional.js`.

## [1.2.0]
- Prior v1 release baseline (tag `v1.2.0` on `main`).

## [1.1.0]
- Prior v1 release (tag `v1.1.0` on `main`).

## [1.0.0]
- Initial DailyDigest release (tag `v1.0.0` on `main`).
