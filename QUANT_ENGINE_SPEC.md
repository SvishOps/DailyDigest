# Quantitative Calculation Engine — AI Implementation Specification

> **Purpose:** Authoritative, UI-free instructions for implementing the DailyDigest quantitative market-analytics, volatility, risk, cross-asset, regime-forecasting, sentiment, validation, and ephemeris engine from scratch.  
> **Target:** Any coding AI building the calculation engine (Node.js/TypeScript or Python). Follow every rule, formula, unit, guard, and invariant verbatim.

---

## 0. Core Mandates & Honesty Contract

1. **No UI code:** Emit pure, deterministic, framework-agnostic functions and structured JSON payloads.
2. **No snake-oil alpha claims:** Public daily OHLC + macro data has very low directional SNR. Your institutional-grade edge comes from:
   - Exact, bug-free volatility, tail-risk, correlation, beta, and liquidity estimators.
   - Strict point-in-time causality (zero lookahead).
   - Shrinking low-SNR directional forecasts smoothly to the empirical prior whenever out-of-sample skill is non-positive.
3. **Never ship hardcoded magic priors or arbitrary clamps:** Forbidden patterns include:
   - Applying equity `^VIX` to single stocks or commodities.
   - Hardcoding crypto implied vol (e.g., `55`).
   - Hardcoding directional weights, bullish/flat biases (e.g., `+0.06`, `-0.45`), or drift multipliers (e.g., `0.45`).
   - Clamping forecast probabilities (e.g., `[15%, 80%]`), which breaks proper scoring rules (Brier / LogLoss).
   - Hardcoding baselines (`18`, `16.5`, `92`, `100`, `2500 Cr`) instead of rolling/expanding percentile ranks and robust z-scores.
   - Using `%` change on interest-rate yields (always use basis points).
   - Aligning cross-asset series by array index instead of UTC trading date.
4. **Fail closed to `null`:** When inputs are missing, stale, non-finite, or shorter than the required lookback window, return `null` with an explicit reason/flag—never fabricate values or seed indicators from `close[0]`.

---

## 1. Units, Data Hygiene & Temporal Alignment

### 1.1 Canonical Units
- **Returns, volatilities, correlations, drawdowns:** Decimals internally (`0.01 = 1%`). Convert to `%` only at final presentation boundaries.
- **Interest-rate / yield moves:** Always basis points:
  $$\Delta y_t = (y_t - y_{t-1}) \times 100 \text{ bps}$$
  **NEVER** compute `pctChange` on yields (`^TNX`, `^IRX`, `DGS2`, `DFII10`, `T10YIE`).
- **Annualization factor $A$ and weekly horizon $W_k$:**
  - `us_equity`, `us_etf`, `india_equity`, `india_etf`, `commodity_future`, `index`, `rate`: $A = 252$, $W_k = 5$.
  - `crypto_spot`: $A = 365$, $W_k = 7$.

### 1.2 Return Definitions
- **Log return** (volatility, correlation, beta, scaling, drift): $r_t = \ln(P_t / P_{t-1})$.
- **Simple return** (portfolio P&L, aggregation): $R_t = P_t / P_{t-1} - 1$.
- **Series adjustments:**
  - Equities/ETFs: use dividend- and split-adjusted close (`adjClose`).
  - Futures: use back-adjusted continuous series; track roll yield separately. Flag raw front-month feeds (e.g., Yahoo `=F`) with `rollAdjusted: false`.

### 1.3 OHLC Validation & Session Separation
- Enforce finite values, $P > 0$, $H \ge \max(O, C)$, $L \le \min(O, C)$, $H \ge L$. Repair glitches only when minor and set `dataQualityFlag`.
- Store **regular-session** fields (`regSpot`, `regOpen`, `regHigh`, `regLow`, `regVolume`, `regMarketTimeUtc`) strictly separate from **extended-hours** fields (`extSpot`, `extLabel`, `extTimeUtc`).
- **NEVER** clamp `regLow`/`regHigh` using `extSpot` (corrupts CLV and regular session range). Clamp `regLow = min(regLow, regSpot)` and `regHigh = max(regHigh, regSpot)` only within the regular session.

### 1.4 Strict Point-in-Time Causality & Date Alignment
- Stamp every data point with `availableAtUtc` = close time + realistic publication lag (e.g., NSE provisional FII/DII ~18:00 IST; FRED release lag).
- At any decision timestamp `decisionTsUtc`, **strictly exclude** observations where `availableAtUtc > decisionTsUtc`.
  - Example: US close (21:00 UTC) is valid for India day $t+1$, **not** India day $t$ (closes 10:00 UTC).
- Inner-join all cross-asset series by UTC date `YYYY-MM-DD` before *any* correlation, beta, ratio, or regression.
- **24/7 crypto vs 5-day equities/bonds:** Either resample crypto close to 21:00 UTC on equity business days or compute synchronous multi-day (2D/5D) log returns.

### 1.5 Outlier Guard & History Floor
- **Covariance / beta estimation only** (never strip raw returns from VaR, ES, or drawdown): Huberize returns at $\pm 5\sigma_{\text{MAD}}$, where:
  $$\sigma_{\text{MAD}} = 1.4826 \cdot \operatorname{median}(|r - \operatorname{median}(r)|)$$
- Fetch **5–10 years** of daily OHLCV (minimum 504 trading bars for vol percentiles, 200-EMA, and multi-regime validation; 90 bars is insufficient).

---

## 2. Canonical Input Data Contract

### 2.1 Asset Object
```text
{
  id: string,
  symbol: string,
  assetClass: "us_equity" | "us_etf" | "india_equity" | "india_etf" | "commodity_future" | "crypto_spot" | "fx" | "index" | "rate",
  calendar: "XNYS" | "XNSE" | "XCME" | "24x7",
  currency: string,
  annualizationDays: 252 | 365,
  benchmarkId: string | null,
  rollAdjusted: boolean | null,
  regQuote: { price, prevClose, open, high, low, volume, marketTimeUtc, availableAtUtc },
  extQuote: { price, label, timeUtc } | null,
  w52: { low, high } | null,
  marketCap: number | null,
  volume24h: number | null,
  ohlcv: Array<{ date, tsUtc, availableAtUtc, open, high, low, close, adjClose, volume, dataQualityFlag }>
}
```

### 2.2 Asset-Specific Implied Volatility Mapping
| Asset / Benchmark | Direct IV Source |
|---|---|
| `SPY` / `^GSPC` | `^VIX` (plus term structure `^VIX9D`, `^VIX3M`, `^VIX6M`, vol-of-vol `^VVIX`) |
| `QQQ` | `^VXN` |
| `IWM` | `^RVX` |
| `NIFTY50` | `^INDIAVIX` |
| `GOLD` (`GC=F`) | `^GVZ` |
| `WTI` / `BRENT` | `^OVX` |
| `BTC` / `ETH` | Deribit 30D `DVOL` (public API) |
| Rates vol | `^MOVE` |
| Single stocks / other futures / altcoins | **No direct index-VIX copy** — use Section 3.2 priority hierarchy |

### 2.3 Macro, Credit, Breadth, Flows & Positioning Inputs
- **Rates (prefer FRED CSV/API over futures quirks):** `DGS10` (`US10Y`), `DGS2` (`US2Y`), `DGS3MO` (`US3M`), `DFII10` (10Y real yield), `T10YIE` (10Y breakeven), `BAMLH0A0HYM2` (HY OAS).
- **ETFs / FX / Commodities:** `HYG`, `IEF`, `LQD` (store effective durations $D_{\text{HYG}}, D_{\text{IEF}}$), `RSP`, `SPY`, `QQQ`, `IWM`, `DXY`, `EURUSD`, `USDJPY`, `USDINR`, `GC=F`, `SI=F`, `HG=F`, `CL=F`, `BZ=F`, `NG=F`.
- **Flows / Crypto Structure:** NSE `FII` & `DII` net cash (₹ Cr), crypto `totalMarketCap`, `btcDominance`, perpetual `fundingRate`, `openInterest`, `perpBasis = (perp - spot) / spot`.

---

## 3. Volatility, Forecast Dispersion & Tail-Risk Engine

### 3.1 Realized Volatility Estimators (Annualized Decimal)
Compute over windows $W \in \{5, 10, 20, 60, 252\}$; return `null` if available bars $< W$:

1. **Close-to-Close:**
   $$\sigma_{\text{CC}} = \sqrt{\frac{A}{W - 1}\sum_{t=1}^{W}(r_t - \bar{r})^2}$$
2. **Yang-Zhang (primary OHLC estimator — drift-independent, jump-aware):**
   Let $o_t = \ln(O_t/C_{t-1})$, $c_t = \ln(C_t/O_t)$, $u_t = \ln(H_t/O_t)$, $d_t = \ln(L_t/O_t)$:
   $$\sigma_o^2 = \frac{1}{W-1}\sum(o_t-\bar{o})^2, \quad \sigma_c^2 = \frac{1}{W-1}\sum(c_t-\bar{c})^2, \quad \sigma_{\text{RS}}^2 = \frac{1}{W}\sum\big[u_t(u_t - c_t) + d_t(d_t - c_t)\big]$$
   $$k = \frac{0.34}{1.34 + \frac{W+1}{W-1}}, \quad \sigma_{\text{YZ}} = \sqrt{A\big(\sigma_o^2 + k\,\sigma_c^2 + (1-k)\,\sigma_{\text{RS}}^2\big)}$$
3. **EWMA (RiskMetrics):**
   $$\sigma_t^2 = \lambda\,\sigma_{t-1}^2 + (1-\lambda)\,r_{t-1}^2, \quad \sigma_{\text{EWMA}} = \sqrt{A\,\sigma_t^2}$$
   Default $\lambda = 0.94$ (or MLE-estimated $\lambda \in [0.85, 0.98]$).
4. **Lagged return surprise ($z$-scores):** Always divide by **lagged** $\sigma_{t-1}$ (never same-day $\sigma_t$):
   $$z_{\text{ret},t} = \frac{r_t}{\sigma_{1d,t-1}}, \quad z_{\text{gap},t} = \frac{o_t}{\sigma_{o,t-1}}, \quad z_{\text{intra},t} = \frac{c_t}{\sigma_{c,t-1}}$$

### 3.2 Asset-Specific Forward Volatility Hierarchy ($\hat{\sigma}_{\text{ann}}$)
1. **Direct IV + HAR-RV** (preferred whenever direct IV exists):
   $$\ln(\widehat{RV}_{t+1}^{(h)}) = \beta_0 + \beta_d\ln(RV_t^{(1)}) + \beta_w\ln(RV_t^{(5)}) + \beta_m\ln(RV_t^{(22)}) + \beta_{\text{iv}}\ln(IV_t) + \beta_{\text{lev}}\min(0, z_{\text{ret},t}) + \epsilon$$
   Fit with Ridge on an expanding window for horizons $h \in \{1, 5, 21\}$. Apply Jensen bias correction $\widehat{RV} = \exp(\hat{\mu} + \frac{1}{2}\hat{s}^2)$ before taking the square root. (If fewer than 252 training bars exist, fall back directly to $\text{IV}_t$.)
2. **Factor-decomposed vol** (single stocks / ETFs linked to a benchmark with IV, no direct IV):
   $$\hat{\sigma}_i = \sqrt{\beta_i^2\,\sigma_{\text{IV,mkt}}^2 + \sigma_{\text{idio},i}^2}$$
   where $\beta_i$ and $\sigma_{\text{idio},i}^2 = \operatorname{Var}(\epsilon_i)$ come from Section 5.2.
3. **Pure realized blend** (no IV and no IV-linked benchmark):
   $$\hat{\sigma}_i = 0.5\,\sigma_{\text{YZ}}(20) + 0.5\,\sigma_{\text{EWMA}}(0.94)$$

### 3.3 Volatility Diagnostics (Dynamic, Not Hardcoded)
- **Variance Risk Premium:** $\text{VRP}_t = \sigma_{\text{IV},t}^2 - \widehat{RV}_{t+1:t+21}^2$ (plus vol spread $\sigma_{\text{IV},t} - \sigma_{\text{YZ},20,t}$).
- **Term structure ratios:** $\text{TS}_1 = \text{VIX9D}/\text{VIX}$, $\text{TS}_2 = \text{VIX}/\text{VIX3M}$ ($> 1.0$ = backwardation stress).
- **Rolling 252D percentile rank & robust z-score:**
  $$\text{pctRank}_{252}(x_t) = \frac{\operatorname{rank}(x_t)}{N}, \quad z_{\text{rob}}(x_t) = \frac{0.6745\,(x_t - \operatorname{median}_{252}(x))}{\operatorname{MAD}_{252}(x)}$$
  Guard: if $\operatorname{MAD}_{252} = 0$, return `null` (or `0` only for explicitly flat series).

### 3.4 Lognormal / Fat-Tailed Bands, Scenario Targets & Tail Risk
- **Horizon volatility:** $\sigma_h = \hat{\sigma}_{\text{ann}}\sqrt{h/A}$ ($h = 1$ for 1D, $h = W_k$ for 1W).
- **Grinold expected log-drift** (auto-zeroes when OOS IC $\le 0$):
  $$\hat{r}_h = \max(0, \text{IC}_{\text{oos}}) \cdot z(\hat{s}_t) \cdot \sigma_h, \quad \hat{\mu}_h = \hat{r}_h - \tfrac{1}{2}\sigma_h^2$$
- **Quantile price targets (strictly $> 0$, never linear `spot * (1 ± vol)`):**
  $$P_\alpha(h) = P_0 \cdot \exp(\hat{\mu}_h + q_\alpha \cdot \sigma_h)$$
  - Gaussian: $q_{0.1587} = -1$, $q_{0.8413} = +1$ (68.3%), $q_{0.025} = -1.96$, $q_{0.975} = +1.96$ (95%).
  - **Cornish-Fisher** (preferred with 252D standardized residuals $z_t = r_t / \sigma_{1d,t-1}$; estimate skewness $S$ and *excess* kurtosis $K$; clamp $|S| \le 1.5$, $0 \le K \le 6$ to prevent quantile inversion):
    $$q_\alpha^{\text{CF}} = z_\alpha + \frac{z_\alpha^2 - 1}{6}S + \frac{z_\alpha^3 - 3z_\alpha}{24}K - \frac{2z_\alpha^3 - 5z_\alpha}{36}S^2$$
    Verify monotonicity across requested quantile grid; if violated, fall back to variance-matched Student-$t$.
  - **Variance-matched Student-$t$:** $\nu = \max(4.5, 4 + 6/\max(K, 10^{-6}))$, $q_\alpha = t_\nu^{-1}(\alpha)\sqrt{(\nu - 2)/\nu}$.
- **Tail risk (loss magnitude, lower-tail $\alpha \in \{0.05, 0.01\}$):**
  - $\text{VaR}_\alpha(h) = -P_0\big(\exp(\hat{\mu}_h + q_\alpha\sigma_h) - 1\big)$.
  - Student-$t$ Expected Shortfall (return units; $t_\alpha = t_\nu^{-1}(1 - \alpha) > 0$, PDF $f_\nu$):
    $$\text{ES}_\alpha(h) = -\hat{\mu}_h + \sigma_h\sqrt{\frac{\nu - 2}{\nu}}\cdot\frac{f_\nu(t_\alpha)}{\alpha}\cdot\frac{\nu + t_\alpha^2}{\nu - 1}$$
    (Converges to Gaussian $\sigma_h\phi(z_{1-\alpha})/\alpha - \hat{\mu}_h$ as $\nu \to \infty$.)

---

## 4. Technical, Microstructure, Profile & Risk Metrics

Return `null` whenever bar count is below each indicator's stated minimum.

- **EMA($n$), $n \in \{9, 20, 50, 200\}$:** Require $N \ge n$. Seed $E_n$ with SMA of first $n$ closes (never `close[0]`). Update $E_t = \frac{2}{n+1}C_t + \left(1 - \frac{2}{n+1}\right)E_{t-1}$.
- **Wilder RSI(14):** Require $N \ge 15$. $G_t = \max(\Delta C_t, 0)$, $L_t = \max(-\Delta C_t, 0)$. Seed with 14-bar simple means; update via $\bar{G}_t = \frac{13\bar{G}_{t-1} + G_t}{14}$, $\bar{L}_t = \frac{13\bar{L}_{t-1} + L_t}{14}$. Return `50` if both 0, `100` if $\bar{L}_t = 0$, else $100 - \frac{100}{1 + \bar{G}_t/\bar{L}_t}$.
- **Wilder ATR(14):** Require $N \ge 15$. $TR_t = \max(H_t - L_t, |H_t - C_{t-1}|, |L_t - C_{t-1}|)$. Seed with 14-bar simple mean; update via $ATR_t = \frac{13\,ATR_{t-1} + TR_t}{14}$. Output `atr14`, `atrPct = ATR_t / C_t`, and lagged expansion ratio $TR_t / ATR_{20,t-1}$.
- **MACD(12, 26, 9):** Require $N \ge 35$. Compute `macd = EMA(12) - EMA(26)`, `signal = EMA_9(macd)`, `hist = macd - signal`, and scale-free `histNorm = hist / ATR(14)`.
- **Time-Series Momentum (skip recent reversal days):**
  $$\text{TSMOM}_{k,\text{skip}} = \frac{\ln(C_{t-\text{skip}} / C_{t-k})}{\sigma_{1d,t-k}\sqrt{k - \text{skip}}}, \quad k \in \{21, 63, 126, 252\},\; \text{skip} \in \{1, 5\}$$
- **Kaufman Efficiency Ratio ($n = 20$):**
  $$\text{KER}_n = \frac{|C_t - C_{t-n}|}{\sum_{i=0}^{n-1}|C_{t-i} - C_{t-i-1}|} \in [0, 1]$$
  (return `0` if denominator is 0).
- **Variance Ratio ($q \in \{5, 10, 21\}$):**
  $$\text{VR}(q) = \frac{\operatorname{Var}(r_t^{(q)})}{q \cdot \operatorname{Var}(r_t^{(1)})}$$
  ($< 1$ mean-reversion, $> 1$ trending).
- **Regular-Session CLV $\in [-1, +1]$:** $((C_t - L_t) - (H_t - C_t)) / (H_t - L_t)$ (`0` if $H_t = L_t$).
- **Liquidity (skip when volume is missing or synthetic, e.g., FX/spot indices):**
  - $\text{RVOL}_{20} = V_t / \operatorname{median}(V_{t-20:t-1})$ (median suppresses event spikes).
  - Amihud 20D illiquidity: $\text{ILLIQ}_{20} = \frac{1}{20}\sum \frac{|r_t|}{C_t V_t}$.
- **Donchian / Range Position ($n \in \{5, 20, 63, 252\}$):** $(C_t - L_n) / (H_n - L_n)$ (`null` if $H_n = L_n$).
- **True Volume Profile (`POC`, `VAL`, `VAH`):**
  - Use $B = 24$ equal price bins over trailing $W = 30$ (or 60) sessions.
  - Allocate each bar's volume $V_t$ across overlapped bins proportionally to overlap length / $(H_t - L_t)$ (if $H_t = L_t$, 100% into the containing bin).
  - **Rule:** If volume is absent/zero, emit `tpoPoc / tpoVal / tpoVah` (Time-Price Opportunity) instead—never label a close-count histogram as Volume Value Area.
  - `POC` = midpoint of max-volume bin. Starting at `POC`, iteratively expand up or down by choosing the side with the larger sum of the next 2 adjacent bins (CME/Steidlmayer method) until cumulative volume $\ge 0.70 \sum V$.
  - `distToPocAtr = (C_t - POC) / ATR(14)`.
- **Support / Resistance:**
  - Prior completed session Floor Pivots ($H_{t-1}, L_{t-1}, C_{t-1}$): $P = (H+L+C)/3$, $R_1 = 2P - L$, $S_1 = 2P - H$, $R_2 = P + (H - L)$, $S_2 = P - (H - L)$.
  - Combine with fractal swings ($k=2$, **lagged $k$ bars so zero lookahead**), `EMA20/50/200`, `VAL/POC/VAH`, prior day/week/month High/Low.
  - Deduplicate candidates with vol-scaled minimum spacing `0.35 * ATR(14)` (never hardcoded `0.4%`).
- **Drawdown & Risk-Adjusted Metrics (trailing 63D / 252D; $r_{f,\text{daily}} = \text{US3M}/A$):**
  - $DD_t = P_t / \max_{s \le t} P_s - 1$, `maxDrawdown`, `daysSincePeak`.
  - Excess return $e_t = r_t - r_{f,\text{daily}}$:
    - $\text{Sharpe} = \frac{\bar{e}}{\sigma_e}\sqrt{A}$
    - $\text{Sortino} = \frac{\bar{e}}{\sqrt{\frac{1}{N}\sum\min(e_t, 0)^2}}\sqrt{A}$
    - $\text{Calmar} = \frac{\text{CAGR}}{|\text{maxDD}|}$
    - $\text{Ulcer} = \sqrt{\frac{1}{N}\sum(100\cdot DD_t)^2}$
- **Candlestick patterns:** Treat Engulfing / Hammer / Shooting Star / 3-bar HH-HL strictly as candidate features inside CV; drop if out-of-sample IC $\approx 0$.

---

## 5. Cross-Asset Covariance, Factor Beta & Macro Spreads

### 5.1 Ledoit-Wolf Shrinkage Covariance & Correlation ($W = 63$ or $126$, UTC-Date Aligned)
$$\hat{\Sigma} = (1 - \delta) S + \delta F, \quad F_{ij} = \bar{\rho}\sqrt{S_{ii} S_{jj}}\;(i \ne j), \quad F_{ii} = S_{ii}$$
- Compute analytical Ledoit-Wolf (2004) constant-correlation shrinkage intensity $\delta \in [0, 1]$ on Huberized log returns.
- Correlation matrix: $\rho_{ij} = \hat{\Sigma}_{ij} / \sqrt{\hat{\Sigma}_{ii}\hat{\Sigma}_{jj}}$.
- Always emit `nEff` (flag `lowSample: true` if `nEff < 20`), correlation-break delta $\Delta\rho = \rho_{20} - \rho_{120}$, and **Systemic Absorption Ratio**:
  $$\text{AR}_k = \frac{\sum_{j=1}^{k}\lambda_j}{\operatorname{Tr}(\hat{\Sigma})}$$
  (top $k \in \{1, 2\}$ eigenvalues of the correlation matrix).

### 5.2 Factor Beta & Idiosyncratic Residual (Rolling 63D / 126D)
- Benchmark mapping: `SPY` (US), `NIFTY50` (India), `BTC` + `QQQ` (crypto), `DXY` + `US10Y` (commodities).
- OLS $\hat{\beta}_i = \operatorname{Cov}(r_i, r_m) / \operatorname{Var}(r_m)$, Vasicek/Blume-shrunk toward `1.0` (single-equity prior) using estimation error vs prior variance.
- Also compute downside beta $\beta_i^-$ ($r_m < 0$), upside beta $\beta_i^+$ ($r_m > 0$), $R^2$, residual volatility $\sigma_\epsilon$, and idiosyncratic surprise $z_{\epsilon,t} = \epsilon_{i,t} / \sigma_{\epsilon,t-1}$.

### 5.3 Orthogonal Macro / Credit / Breadth / Commodity / Flow Spreads
All spreads use bps (yields) or log-return differences, standardized via trailing 252D `z_rob`:
- **Rates:** `2s10s = (US10Y - US2Y) * 100` bps, `3m10y = (US10Y - US3M) * 100` bps, $\Delta\text{real10Y}$ (bps), $\Delta\text{breakeven10Y}$ (bps).
- **Duration-hedged credit:** `r(HYG) - (D_HYG / D_IEF) * r(IEF)` (approx. `r(HYG) - 0.47 * r(IEF)` when durations unavailable), or direct `ΔHY_OAS` (bps).
- **Breadth & factors:** `r(RSP) - r(SPY)`, `r(IWM) - r(SPY)`, `r(QQQ) - r(SPY)`.
- **FX / Carry:** `r(DXY)`, `r(USDJPY)`, `r(USDINR)`, `r(EURUSD)`.
- **Commodities:** `ln(Gold/Silver)` (252D `z_rob`), `ln(Copper/Gold)` (21D/63D log change), `Brent - WTI` ($\$/\text{bbl}$, 252D `z_rob`), annualized futures roll yield $(F_1 - F_2)/F_2 \times (12/\Delta m)$ when next contract is available.
- **India flows:** 60D `z_rob(FII_net)`, 60D `z_rob(DII_net)`, combined `FII + DII`, plus 5D/20D cumulative impulse.
- **Crypto structure:** `z_rob(fundingRate)`, `perpBasis`, `ΔOI_24h * sign(r_24h)`, `r(BTC.D)`, `r(TOTAL)`.

---

## 6. Regime Detection & Calibrated Forecasting

### 6.1 Volatility Regime Model (Primary Quant Edge)
- **Targets:** (1) continuous $\ln(RV_{t+1:t+5})$, (2) binary/tertile `CALM | NORMAL | EXPANDING` vs trailing `RV_20` (or rolling 252D tertiles).
- **Features:** `VIX_z`, `VIX/VIX3M`, `VVIX_resid` (**orthogonalize by regressing `VVIX` on `VIX` inside each train fold** — prevents collinearity sign flip with `MOVE`), `MOVE_z`, `|z_ret|`, leverage term `min(0, z_ret)`, `ln(RV_1)`, `ln(RV_5)`, `ln(RV_22)`.
- **Models:** Ridge regression (CV-tuned $\lambda$); optional forward-filtered **2- or 3-state Gaussian HMM** (Hamilton filter **only**—never backward-smoothed) on `[z_ret, VIX/VIX3M]` yielding $P(S_t = k \mid \mathcal{F}_t)$.

### 6.2 Directional Regime Model (Low-SNR, Heavily Regularized)
- **Label definition (symmetric vol-normalized deadzone):**
  $$y_{t,h} = \frac{\ln(P_{t+h}/P_t)}{\sigma_{1d,t}\sqrt{h}} \implies \begin{cases}\text{BULLISH} & y_{t,h} > \tau \\ \text{FLAT} & |y_{t,h}| \le \tau \\ \text{BEARISH} & y_{t,h} < -\tau\end{cases}$$
  Default $\tau = 0.4307$ ($\Phi^{-1}(2/3)$ for ~balanced base rates), or fixed economic $\tau = 0.25$ reported with empirical base rates.
- **Orthogonal feature buckets (no double-counting correlated cues):**
  1. *Discount-rate shock:* $\Delta\text{real10Y}$ bps (or $\Delta\text{US10Y}$ bps), $\Delta\text{2s10s}$ bps, $z_{\text{rob}}(\Delta\text{DXY})$.
  2. *Risk / credit / breadth shock:* duration-hedged `HYG-IEF`, `RSP-SPY`, `r(USDJPY)`.
  3. *Volatility stress:* `VIX/VIX3M`, `VVIX_resid`, `MOVE_z`.
  4. *Price state:* `-z(r_5d)`, `-CLV_t` (with **asset-class interaction terms** — equities mean-revert where commodities/crypto can trend), `TSMOM(21/63/126, skip=5)`, `KER_20`.
  5. *Session decomposition:* `z_gap`, `z_intra`.
  6. *Market-specific interactions:* lagged UTC-prior US `r(SPY)` & `FII/DII` z (India); `fundingRate` z & `ΔOI * sign(r)` (crypto); `r(DXY)` & roll yield (commodities).
  7. *Calendar:* **trading-day** turn-of-month (last 1 trading day + first 3 trading days — **never** calendar `day >= 29 || day <= 3`), macro-event indicator (`FOMC/CPI/RBI`).
- **Estimator:** Strongly L2-regularized **Ordinal Logistic Regression** (cumulative link enforces `BEARISH < FLAT < BULLISH` with fewer parameters than multinomial softmax):
  $$\operatorname{logit}\,P(y \le k \mid x) = \alpha_k - \beta^\top x, \quad \min_{\alpha,\beta} \mathcal{L} + \frac{\lambda}{2}\|\beta\|_2^2$$
  - Pool standardized targets across assets with asset-class interaction terms. Enforce $n / p \ge 50$.
  - Select $\lambda$ via purged/embargoed CV (Section 8). **Skill gate:** if optimal out-of-sample Brier Skill Score $\le 0$, shrink $\hat{\beta} \to 0$ and output the calibrated empirical base rate alongside `skillActive: false`.
- **Calibration:** Fit 1-parameter temperature scaling $T > 0$ (or Platt/isotonic) on a separate chronological calibration split. Emit exact un-clamped probabilities summing to `1.0` (`±1e-9` float tolerance; round only at display using largest-remainder method).
- **Optional sizing outputs (only when skill gate passes):**
  - Vol-targeted weight: $w_i = \operatorname{clip}(\sigma_{\text{target}} / \hat{\sigma}_i, -w_{\max}, w_{\max})$.
  - Fractional Kelly: $f^* = c \cdot \hat{\mu}_h / \sigma_h^2$, with $c \in [0.1, 0.25]$.

---

## 7. Sentiment, News & Text Scoring

- **Sentiment engine:** Financial-domain model (`FinBERT`) or Loughran-McDonald lexicon with a 4-token negation/diminisher scope (`not`, `less`, `ease`, `cool`, `avoid`, `below expectations`), multiplied by an **event × asset-sensitivity matrix** (e.g., `"inflation cools"` = `+` equities/bonds, `-` USD; `"oil spikes"` = `+` Brent, `-` India equities).
- **Deduplication & decay:** Normalized TF-IDF (or embedding) cosine similarity instead of Jaccard bag-of-words; apply recency weighting $\exp(-\Delta t / \tau)$ with half-life $\tau \in [6, 12]\text{ h}$.
- **Numeric delta extractor unit rule:** Moves like `"2.3% → 2.5%"` are **`+0.2 pp` (`+20 bps`)**, **NEVER** `+0.2%`.
- **Composite Fear/Greed (`[0, 100]`):** Equal-weight mean of trailing 252D percentile ranks across orthogonal signals: `[-VIX, -VIX/VIX3M, HYG-IEF, RSP-SPY, TSMOM_21, pos_252D]`.

---

## 8. Validation, Backtest & Significance Protocol

Implement all of the following in the backtest runner; emit results to a versioned JSON artifact containing config hash, date span, and exact `availableAtUtc` rules:

1. **Purged & Embargoed Walk-Forward CV:**
   - Expanding or rolling window (min 252D train, 63D step).
   - **Purge** train rows whose label horizon $[t, t+h]$ overlaps the validation/test start.
   - **Embargo** $\ge 5$ trading days past each boundary for autocorrelated features.
   - Fit **all** scalers, residualizations (`VVIX_resid`), Ledoit-Wolf $\delta$, model weights, and calibration strictly inside each training fold.
2. **Required Baselines:**
   - Expanding empirical base-rate prior (directional & vol-regime).
   - Zero-drift lognormal / Student-$t$ density forecast (bands & VaR).
3. **Required Metrics:**
   - Proper scoring rules: **Brier Score**, **Brier Skill Score** ($\text{BSS} = 1 - \text{BS}/\text{BS}_{\text{prior}}$), **LogLoss** & LogLoss Skill Score.
   - Ranking: Spearman **IC**, **ICIR** ($\overline{\text{IC}}/\sigma_{\text{IC}}$).
   - Coverage & independence: **Kupiec POF** (unconditional band/VaR coverage) and **Christoffersen** (breach independence), plus **PIT** uniformity check.
   - Accuracy with **Wilson 95% CI**.
4. **Significance & Overfitting Guards:**
   - **Diebold-Mariano test** on daily loss differentials vs prior with **Newey-West HAC** variance for $h > 1$ overlapping horizons.
   - **Stationary block bootstrap** (avg block 10–20D) for CIs on IC, BSS, and Sharpe.
   - **Deflated Sharpe Ratio (DSR)** correcting for trial count $K$, skewness, excess kurtosis, and length $T$.
   - Apply realistic half-spread, slippage, commission, and roll/funding costs before reporting any strategy return.

---

## 9. Astronomical / Panchang Ephemeris *(accuracy only — zero market-alpha use)*

- **Lunar longitude ($\lambda_{\text{Moon}}$):** Use Meeus truncated ELP2000/82 series (include equation of center $+6.289^\circ\sin M'$, evection $+1.274^\circ\sin(2D - M')$, variation $+0.658^\circ\sin 2D$, annual equation $-0.186^\circ\sin M$, reduction $-0.114^\circ\sin 2F$, and standard higher terms).
- **Solar longitude ($\lambda_{\text{Sun}}$):** True longitude with equation of center $+1.915^\circ\sin M + 0.020^\circ\sin 2M$.
- **Lahiri (Chitrapaksha) ayanamsha:**
  $$\text{ayanamsha}(t) \approx 23.8531^\circ + 0.0139697^\circ \cdot \frac{\text{JD} - 2451545.0}{365.25}$$
  Sidereal longitudes: $\lambda_{\text{sid}} = (\lambda - \text{ayanamsha}) \bmod 360^\circ$.
- **Indices:**
  - `Tithi` $= \lfloor ((\lambda_{\text{Moon}} - \lambda_{\text{Sun}}) \bmod 360^\circ) / 12^\circ \rfloor$ (0..29).
  - `Nakshatra` $= \lfloor \lambda_{\text{Moon,sid}} / (40^\circ/3) \rfloor$ (0..26); `Pada` $= \lfloor (\lambda_{\text{Moon,sid}} \bmod (40^\circ/3)) / (10^\circ/3) \rfloor + 1$ (1..4).
  - `Yoga` $= \lfloor ((\lambda_{\text{Moon,sid}} + \lambda_{\text{Sun,sid}}) \bmod 360^\circ) / (40^\circ/3) \rfloor$ (0..26); `Karana` = half-tithi ($6^\circ$).
  - `Vara` anchored to **local sunrise** (`Asia/Kolkata`), not midnight.

---

## 10. Required Unit & Property Test Suite

An implementation is complete only when automated tests pass for all invariants:

1. **Temporal causality:** Mutating any bar or cue with `availableAtUtc > t` produces zero change in any feature, volatility forecast, correlation, or probability at time `t`.
2. **Date alignment:** Inserting missing holidays or 24/7 weekend crypto rows never shifts cross-asset return pairings; `corr(A, A) == 1.0`, symmetric matrix, eigenvalues $\ge -10^{-9}$.
3. **Volatility accuracy & positivity:** Yang-Zhang matches reference test vectors to $10^{-6}$; lognormal / Cornish-Fisher / Student-$t$ price targets are strictly $> 0$ even at extreme crypto vol; Student-$t$ ES converges to Gaussian ES (`2.0627 * σ` at $\alpha = 0.05$) as $\nu \to \infty$.
4. **Standard technicals:** Wilder RSI(14) and Wilder ATR(14) match TradingView/TA-Lib reference fixtures to $10^{-4}$; EMA(50) returns `null` on `< 50` bars; Volume Profile Value Area covers $\ge 70\%$ of total volume and falls back to `tpo*` labels when volume is zero.
5. **Unit correctness:** Yield changes output bps (never `%`); `"2.3% → 2.5%"` parses as `+0.2 pp` / `+20 bps`; extended-hours quotes never mutate `regLow`/`regHigh`/`CLV`.
6. **Probability & skill gate:** Probabilities are un-clamped, finite, in $[0, 1]$, and sum to `1.0 ± 1e-9`; when trained on pure random noise, the CV skill gate shrinks $\hat{\beta} \to 0$ and sets `skillActive: false` with BSS $\approx 0$.
7. **Calendar & ephemeris:** Trading-day turn-of-month handles February and weekends correctly; Meeus Tithi/Nakshatra agrees with reference Swiss Ephemeris / JPL dates to within $\pm 5$ arcminutes on Moon longitude.
8. **Missing/edge data:** Handles `null`, `""`, `NaN`, `Infinity`, booleans, zero volume, zero range ($H = L$), and constant-price series without throwing or leaking `NaN`.
