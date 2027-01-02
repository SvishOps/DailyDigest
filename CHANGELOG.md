# Changelog

All notable changes to DailyDigest follow [Semantic Versioning](https://semver.org/).

## [2.17.9-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Restored stepped broadsheet widths (`index.html`):** Widened Row 3 pinned tickers & single rule back to `max-w-[1620px]` (fixing `TSLA` cutoff and keeping it visibly wider than the `1440px` masthead double rule), and set `<main>` cockpit to `max-w-[1780px]` so the bottom chart + side rails stay wider than the pinned tickers.

## [2.17.8-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Side-rail cards flush with Chart Box bottom (`styles/main.css`):** Set desktop `min-height: 196px` and balanced padding on the 3 market left-rail cards (and India/Commodities right-rail cards) so they align flush with the bottom edge of the merged quote header + chart box (`~612px`).

## [2.17.7-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Aligned left/center/right rail heights across all 5 cockpit tabs (`styles/main.css`, `js/renderers.js`):**
  - Added a **Tail Risk & Return** card (`95% ES`, `99% VaR`, `1Y Max Drawdown`, `1Y Sharpe`) and `3M (±1σ)` row to the India & Commodities right rails so they align cleanly with the left rail (`~522px`).
  - Added sticky desktop positioning on market side rails so scrolling stays balanced beside tall charts.
  - Matched all 3 **Astrology** columns to the exact same height (`align-items: stretch`, tighter wheel/transit padding so zero column hangs below the others).

## [2.17.6-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Single-line extended-hours quote (`js/renderers.js`, `cards/us.html`):** Removed the visible timestamp from `#us-ext-quote` (kept in hover tooltip), tightened spacing, and added `xl:flex-nowrap` with compact `sm:w-52` search box so regular + after-hours prices stay cleanly on one line.

## [2.17.5-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Free chart pan & zoom limits (`js/charts.js`):** Removed hard edge clamping at `0` and `total` so you can freely drag past the latest bar (future margin) or past the first bar even when viewing full `5Y`, and zoom cleanly between `3` bars and `1.4×` full range.
- **Cockpit wider than pinned tickers (`index.html`):** Aligned Row 3 pinned tickers to `max-w-[1440px]` (matching the masthead double rule) and set `<main>` to `max-w-[1680px]` so the chart and side rails sit cleanly wider on desktop.
- **Card internal alignment (`styles/main.css`):** Standardized `.yf-kv` row heights (`min-height: 29px; align-items: center`), symmetrical `315px` side rails on `xl` (`340px` on `2xl`), and consistent side-rail card header alignment.

## [2.17.4-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Real closing price pill (`js/charts.js`):** Fixed the right-axis latest-price pill to use `visRaw` (actual close, e.g. `$723.41`) instead of Heikin-Ashi averaged close (`$724.90`).
- **60fps continuous pan & hover (`js/charts.js`):** Coalesced all `pointermove` redraws via `requestAnimationFrame` (`scheduleDraw`), switched horizontal drag from jerky integer `Math.round` snapping to continuous floating-point sub-bar panning (`fracEnd`).

## [2.17.3-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Unified `OHLC` dropdown (`js/charts.js`):** Removed the separate `OHLC` toggle chip and baked **`Off / Daily (D) / Weekly (W) / Monthly (M)`** directly into the `OHLC` dropdown.
- **Left-side non-overlapping OHLC pill bubbles (`js/charts.js`):** Rendered all 4 `O/H/L/C` labels as rounded pill bubbles along the left edge with a vertical collision-separation pass (`minGap = 19px`), removing the right-side text from those lines.
- **Smooth wheel zoom (`js/charts.js`):** Switched wheel zoom to floating-point accumulators (`_zoomF`, `_endF`), `deltaMode` normalization, `rAF` throttling, conditional `syncToolbar()`, and removed the duplicate `dblclick` listener.

## [2.17.2-yahoo] - 2027-01-02 (branch: `main`)

### Added
- **Free 2D grab-and-drag chart panning (`js/charts.js`, `styles/main.css`):** Added vertical `yOffset` panning (linear & log scale) alongside horizontal bar panning, `touch-action: none` for smooth touch dragging on mobile, `grab`/`grabbing` cursors, and double-click auto-fit reset.

## [2.17.1-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Removed cluttered header metadata line (`cards/us.html`, `cards/india.html`, `cards/crypto.html`, `cards/commodities.html`):** Hid redundant `SPY 1Y · W · Live TV • REGULAR CLOSE • S&P 500: ...` labels (and duplicate chart ticker/interval tags on India, Crypto, Commodities) so the quote header stays ultra-clean.

## [2.17.0-yahoo] - 2027-01-02 (branch: `main`)

### Added
- **Dotted `O / H / L / C` timeframe lines (`js/charts.js`):** Added an **`OHLC`** overlay toggle (on by default on the Native chart) that draws crisp dotted horizontal lines + compact labels for the selected timeframe's real **Open** (amber), **High** (emerald), **Low** (rose), and **Close** (blue). Changing the `OHLC` dropdown (`Daily` / `Weekly` / `Monthly`) automatically switches to Native mode so the dotted lines appear immediately (click `Live TV` anytime to return to TradingView).

## [2.16.5-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Merged quote header + chart into one singular block (`cards/us.html`, `cards/india.html`, `cards/crypto.html`, `cards/commodities.html`):** Removed the separate card split/gap between the ticker price header and the chart across all 4 market tabs, separated cleanly by a single `border-b divider-line`.

## [2.16.4-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Play Store-style scrollable markets nav & root overflow kill (`index.html`, `styles/main.css`, `js/app.js`):**
  - Fixed the trapped `flex justify-center` nav wrapper that prevented horizontal scrolling on mobile — now scrolls smoothly with momentum (`touch-action: pan-x`, `scroll-snap-type: x proximity`), subtle right-edge fade hint, rounded Play Store active underline indicator (`scaleX` transition), tap feedback, and auto-centering of the active tab.
  - Added `overflow-x: clip` on `html, body` and `.terminal-header`, plus `justify-content: flex-start` + snap scrolling on Row 3 pinned tickers on mobile.

## [2.16.3-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Full-page mobile overhaul (`index.html`, `styles/main.css`):**
  - Tightened mobile masthead to 2 clean rows (wordmark top, freshness + FX + theme toggle together underneath — no orphaned moon button).
  - Changed mobile `.yf-stats-grid` from colliding 2 columns (`52 Week Range ...RSI (14)`) to a clean, divider-separated 1-column stack at `12px`.
  - Changed mobile `.yf-perf-strip` to a crisp `4×2` grid so all 8 period returns (`1D–5Y`) are visible at once without clipping.
  - Fixed `#india-ext-quote` / `#comm-ext-quote` / `#crypto-ext-quote` clipping on `390px` (`0` clipped elements across all tabs).

## [2.16.2-yahoo] - 2027-01-02 (branch: `main`)

### Fixed
- **Actual mobile layout bugs caught via `390×844` screenshots (`cards/*.html`, `styles/main.css`):**
  - Fixed `#us-ext-quote` mid-number wrap (`$722.4` / `7`) and clipped `52W` range on US/India/Commodities headers.
  - Put US flag + inline search cleanly on one row on phones.
  - Switched chart toolbar selector to `.dd-cc-toolbar` so it scrolls as a single crisp horizontal row instead of stacking 4 rows tall.
  - Compacted Astrology mobile toggles and un-truncated sign element/ruler/nakshatra metadata.

## [2.16.1-yahoo] - 2027-01-02 (branch: `main`)

### Changed
- **Astrology 3-column cockpit layout (`cards/astro.html`, `js/renderers.js`, `styles/main.css`):** Matched the Market cards' `.dd-cockpit` layout — **Left rail:** Transit Wheel + Planetary Transits with house meanings; **Center:** Sign header + Overall Outlook + 2×2 aspect readings; **Right rail:** Sky Almanac (`Moon Phase`, `Tithi / Paksha`, `Moon Transit`, `Yoga / Karana`, `Sun (IST)`, `Rahu Kalam / Abhijit`, `Next New / Full`) with concise plain-English explanations.

## [2.16.0-yahoo] - 2027-01-02 (branch: `main`)

### Added
- **Interactive Astrology Zodiac Wheel & Plain-English Transits (`cards/astro.html`, `js/renderers.js`, `styles/main.css`):** Replaced the flat planetary text ribbon with a 360° SVG transit wheel (12 signs, house numbers anchored to selected sign, major aspect lines: trine/sextile/square/opp, retrograde flags) paired with an 8-row plain-English table explaining each planet's house meaning and retrograde effect. Auto-switches Sidereal ↔ Tropical.

### Changed
- **Merged chart header bar into top quote header (`cards/us.html`, `cards/india.html`, `cards/crypto.html`, `cards/commodities.html`, `js/charts.js`):** Removed the duplicate `SPY 1Y · D · Live TV / TradingView · Live` row above the chart and placed ticker + timeframe metadata neatly into the top quote header.
- **Mobile polish (`styles/main.css`):** Tightened masthead, pinned bars, single-row horizontally scrollable chart toolbar, 2-column mobile stats grid, full-width inline search, and scaled Astro wheel/ephemeris padding below `640px`.

## [2.15.0-yahoo] - 2026-12-31 (branch: `main`)

### Added
- **Institutional Options Analysis right rail (`cards/*.html`, `js/renderers.js`, `styles/main.css`):** Populated the empty right rail on all 4 market tabs with real `data/options.json` dealer positioning — **Dealer Gamma Regime** (`LONG GAMMA` / `SHORT GAMMA`, `Net GEX`, `Gamma Flip`, `P/C OI`, `P/C Vol`, `25Δ Skew`, `PW / MP / CW` wall strip), **Strike OI Walls** Put-vs-Call orderbook ladder around spot, **Top Dealer Gamma** strike bars, and **IV Term Curve** (`Contango` / `Backwardation`). India and Commodities show an honest no-chain **Options & Vol Context** + **Expected Move Envelope** card.

### Changed
- **Privacy (`shared/metrics.js`, `js/config.js`, `js/renderers.js`, `cards/astro.html`, `data/digest.json`):** Removed city name and exact coordinates from all visible Astrology UI labels, footer, and `digest.json` `panchang` payload (labeled **`IST`** / **`Sun (IST)`**).
- **Readability & alignment (`styles/main.css`, `cards/astro.html`, `js/renderers.js`):** Increased micro-font sizes across the Astrology sky panel (`9.5px–10.5px` → `11px–13px`), switched planetary ribbon to crisp wrapped flex alignment, and balanced spacing.

## [2.14.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added
- **Rich sky data & IST solar/muhurat panel (`shared/metrics.js`, `cards/astro.html`, `js/renderers.js`, `styles/main.css`, `data/digest.json`):**
  - Switched Panchang reference to **IST** with NOAA **Sunset**, **Daylight duration**, **Rahu Kalam**, and **Abhijit Muhurat**.
  - Added pure-JS **Planetary Transits** (JPL J2000 orbital elements for Mercury, Venus, Mars, Jupiter, Saturn + Meeus Sun/Moon + Mean Rahu, with retrograde `℞` detection) in a slim single-row ribbon.
  - Added **visual SVG Moon Phase disk**, exact elongation, and root-found **Next New / Full Moon** dates & countdowns.
  - Surfaced sign **Element**, **Ruler**, and **Nakshatra/Pada spans** subtly beneath the heading.

### Fixed
- **`WESTERN` toggle sky data:** Switching `VEDIC` ↔ `WESTERN` now switches both the ephemeris cells and planetary ribbon between **Sidereal (Lahiri)** and **Tropical** longitudes instead of leaving sidereal values on screen.
- **Minor prose typos:** Cleaned `Need more clue?.` → `Need more clues?` and `pray shower` → `shower` inside `sanitizeAstroText()`.

## [2.13.3-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Removed all `Ganesha` mentions from Astrology (`js/config.js`, `scripts/fetch-data.mjs`, `data/digest.json`):** Added `sanitizeAstroText()` to rewrite attribution/advice phrases cleanly (`"says Ganesha"`, `"feels Ganesha"`, `"Ganesha suggests you to..."`, `"Only Ganesha..."`, `"The Grace of Ganesha"`, etc.) with proper punctuation and capitalization, cleared `source`, and cleaned all 98 affected fields in `data/digest.json` (`0` remaining matches).

## [2.13.2-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Spacious Astrology pinned signs (`styles/main.css`):** Expanded `.yf-pinned-astro` to `flex: 1 0 116px; padding: 10px 14px; justify-content: center;` so the 12 zodiac cards fill the Row 3 strip evenly without cramping.
- **Restored original market nav symbols in B&W (`index.html`, `styles/main.css`):** Brought back the original pre-`caa88a6` symbols (U.S. flag, `🛢️`, Bitcoin badge, `♉`, `🌐`, India flag) rendered monochrome via `.dd-mono-sym` (`grayscale(100%) contrast(1.12)`).

## [2.13.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **News pinned labels & wording (`js/renderers.js`):** Replaced `"briefs"` / `"brief"` with `"stories"` / `"story"`, renamed `INDIA` subtitle from `"Domestic"` to `"Markets & policy"`, `ALL` to `"All stories"`, and `MARKETS` to `"Market news"`.
- **Aligned News & Astrology width (`cards/news.html`, `cards/astro.html`):** Constrained both panels to `max-w-[1440px] mx-auto` to match the Masthead double rule instead of stretching full viewport width.

## [2.13.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Unified Row 3 pinned strip across all 6 tabs (`js/app.js`, `js/renderers.js`, `cards/astro.html`, `cards/news.html`, `styles/main.css`):** Kept `#header-ticker-bar` visible on `Astrology` and `News`, rendering the 12 zodiac signs (`♈ ARI / Mesha … ♓ PIS / Meena`) and 6 news categories (`ALL`, `MARKETS`, `WORLD`, `U.S.`, `INDIA`, `STEM` with live counts) in the exact same `.yf-pinned-item` style used for market tickers. Removed the duplicate inline sign/category strips inside both cards.
- **Removed `GaneshaSpeaks` from UI & prose (`js/config.js`, `js/renderers.js`, `cards/astro.html`):** Removed the `#astro-source-badge` pill, cleared `sourceLabel`, and stripped any `ganeshaspeaks(.com)` mentions inside reading prose.

## [2.12.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **News front-page redesign (`cards/news.html`, `js/renderers.js`, `styles/main.css`):** Replaced uniform boxed cards with a Broadsheet editorial layout — `Source Serif 4` headlines, `ALL` hero lead + Market Catalysts rail, 4-column desk grid (`World | U.S. | India | STEM`) with hairline rules, underline tabs with counts, live headline search filter, Market desk sub-filters (`All · U.S. · India · Crypto · Commodities`), `delta` badges (`-0.8%`), `↗` external links, deduplication, and HTML entity decoding (`S&amp;P 500` → `S&P 500`).
- **Astrology almanac redesign (`cards/astro.html`, `js/config.js`, `js/renderers.js`, `styles/main.css`):** Added quick-select 12-sign horizontal strip, 8-field live Astronomical Ephemeris bar (`Tithi`, `Moon Transit`, `Yoga/Karana`, `Vara`, computed `Moon Phase %`, `Sunrise IST`, `Lahiri Ayanamsha`, `Sidereal Moon/Sun`), asymmetric editorial reading layout (`Overall Outlook` featured lead + separated `Career`, `Finance`, `Relationships`, `Health` hairline grid), sentence-spacing cleanup (`exercise.You` → `exercise. You`), honest `—` fallback when tomorrow's lucky values are absent, and compact footer strip with Lucky No / Color.

## [2.11.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Left rail stretching (`styles/main.css`):** Changed `.dd-cockpit` from `align-items: stretch` to `align-items: start`, stopped left/right rail cards from flex-growing (`flex: 0 0 auto`), and removed the stale `.dd-cockpit-center > .terminal-card:last-child` stretch rule (which targeted the new stats panel). The 3 left cards now stay compact at their natural height.

## [2.11.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added
- **Yahoo-style Performance Strip & 4-Column Key-Value Stats Grid (`cards/*.html`, `js/renderers.js`, `styles/main.css`):**
  - Clickable range-return boxes directly beneath the chart on all 4 markets: **`1D · 5D · 1M · 3M · 6M · YTD · 1Y · 5Y`** — computed live from 5Y `digest.json` candles; clicking any box switches the chart above to that timeframe.
  - Responsive 4-column key-value grid below with **100% real data** (zero fake fundamentals): `Previous Close`, `Open`, `Day's Range`, `52 Week Range`, `Volume` (`Volume (24h)` on Crypto), `Avg. Vol (20D)`, `Dollar Vol (20D)` (`Turnover (20D)` on India, `Market Cap` on Crypto, `RVOL (20D)` on Commodities), `RSI (14)`, `EMA 20`, `EMA 50`, `5Y Range`, `Annualized (CAGR)`, `Yang-Zhang 20D`, `EWMA λ=0.94`, `1Y Max Drawdown`, and `Fwd Ann. Vol`.

## [2.11.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added
- **Yahoo-style Performance Strip & 4-Column Key-Value Stats Grid (`cards/*.html`, `js/renderers.js`, `styles/main.css`):**
  - Clickable range-return boxes directly beneath the chart on all 4 markets: **`1D · 5D · 1M · 3M · 6M · YTD · 1Y · 5Y`** — computed live from 5Y `digest.json` candles; clicking any box switches the chart above to that timeframe.
  - Responsive 4-column key-value grid below with **100% real data** (zero fake fundamentals): `Previous Close`, `Open`, `Day's Range`, `52 Week Range`, `Volume` (`Volume (24h)` on Crypto), `Avg. Vol (20D)`, `Dollar Vol (20D)` (`Turnover (20D)` on India, `Market Cap` on Crypto, `RVOL (20D)` on Commodities), `RSI (14)`, `EMA 20`, `EMA 50`, `5Y Range`, `Annualized (CAGR)`, `Yang-Zhang 20D`, `EWMA λ=0.94`, `1Y Max Drawdown`, and `Fwd Ann. Vol`.

## [2.10.5-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Stronger chart gridlines (`js/charts.js`):** Increased grid opacity from `0.08–0.11` → **`0.18–0.22`** on both Live TradingView and Native charts in dark & light themes so price/time intersections read clearly.

## [2.10.4-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added
- **Fullscreen chart toggle (`js/charts.js`, `styles/main.css`):** Added a crisp **`⛶`** expand button at the far right of the chart toolbar (switches to **`✕`** while expanded; **`Esc`** exits) across **both Live TradingView and Native charts** on all 4 market tabs with zero iframe reload.

## [2.10.2-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added
- **Separate `Tick` time dropdown (`js/charts.js`):** Kept **`OHLC`** strictly for `Daily (D) / Weekly (W) / Monthly (M)` and added a dedicated **`Tick`** dropdown (`Auto · 1m · 5m · 15m · 30m · 1h`) to control intraday candle time independently on both live TradingView and the native chart.

## [2.10.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Trimmed `OHLC` dropdown to `Daily (D) · Weekly (W) · Monthly (M)` (`js/charts.js`):** Removed `1 min`–`1 hour` from the dropdown and restored the **`OHLC`** label (`1D` range button still automatically displays intraday `5m` bars).

## [2.10.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Live TradingView chart driven by our native toolbar (`js/charts.js`):**
  - Defaulted **U.S., Crypto, and Commodities** to **live TradingView** (`hide_top_toolbar: true`, `hide_side_toolbar: true`) while keeping **our exact native-font toolbar** driving Style (`Heikin-Ashi`, `Candles`, `Hollow`, `Bars`, `Line`, `Area`, `Baseline`), Range (`1D–5Y`), **`Candle` interval** (`1m / 5m / 15m / 30m / 1H / Daily / Weekly / Monthly`), and Studies (`Vol`, `EMA`, `SMA`, `VWAP`, `BB`, `RSI`).
  - Added a 1-click **`Native` / `Live TV`** toggle to flip back to our custom Canvas `±1σ` / `+Line` chart anytime (**Indian Markets** automatically uses the native chart because TradingView free embeds block NSE tickers).

## [2.9.9-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Clarified `Candle` interval dropdown & zoomed `1 min` view (`js/charts.js`):** Renamed `OHLC` → **`Candle`** (`time per candle: 1m, 5m, 15m, 30m, 1h, D, W, M`) and defaulted **`1 min`** to the latest **90 bars** (~1.5 hrs, still zoomable/pannable across the full session) so candles are wide and scannable.

## [2.9.8-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added / Fixed
- **Real `1 min` intraday candles (`scripts/fetch-data.mjs`, `js/data-loader.js`, `js/renderers.js`, `js/charts.js`):** Added **`1 min`** to the labeled **`OHLC`** dropdown alongside **`5 min · 15 min · 30 min · 1 hour · Daily (D) · Weekly (W) · Monthly (M)`**, backed by real Yahoo 1m bars for U.S., India, and Crypto.
- **Denser, draggable Y-axis (`js/charts.js`):** Increased price ticks from `~4–5` to **`8–10`** (`priceH / 38`), and enabled **click-and-drag directly on the right price axis** to stretch/compress the Y-scale (double-click chart or hit `Reset` to return to auto-scale).

## [2.9.7-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Labeled `OHLC` Interval dropdown (`js/charts.js`, `styles/main.css`):** Replaced mystery `D / W / M` buttons with a clearly labeled **`OHLC`** dropdown offering **`5 min`**, **`15 min`**, **`30 min`**, **`1 hour`** (real OHLCV rollups from saved 5m intraday bars), **`Daily (D)`**, **`Weekly (W)`**, and **`Monthly (M)`**.
- **Full legend labels:** Expanded `O / H / L / C / V` → **`Open · High · Low · Close · Vol`**.
- **Moved market driver news to the `News` card (`cards/*.html`, `js/renderers.js`):** Added a **`MARKETS`** filter tab inside `cards/news.html` (also shown under `ALL`) displaying all live U.S., India, Crypto, and Commodity catalysts, and left the right rail empty on all 4 market tabs while keeping the centered chart geometry intact.

## [2.9.6-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Zero layout jump & live visible bar count (`js/charts.js`, `styles/main.css`):**
  - Wrapped `ResizeObserver` redraw in `requestAnimationFrame` and locked `.dd-cc-legend` to a single scrollable `26px` line so toggling all indicators never triggers a `ResizeObserver` loop or shifts the chart height.
  - Header readout now shows **visible bar count** (e.g., `1Y · D · 252 bars` instead of total `1254 bars`) so timeframe & zoom changes are immediately clear.

## [2.9.5-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Full chart audit & fixes (`js/charts.js`):**
  - Switched timeframe slicing from fixed bar counts (`252`/`504`) to **actual calendar dates** (`getBarsForCalendarTf`) so `1W/1M/3M/6M/YTD/1Y/2Y/5Y` match accurately across U.S., India, Commodities, 24/7 Crypto, AND `D/W/M` rollups.
  - Switched X-axis tick mode from bar count (`> 360`) to **actual calendar span in days** — fixing 365-day **Crypto `1Y`** showing only `"2026"` instead of all 12 months, and adding clean `Jul` half-year ticks on `2Y`.
  - Cleared stale `st.lastLayout` when a ticker has zero `1D` intraday bars (prevents phantom crosshair/+Line clicks on empty state).
  - Added global `window.pointerup` drag release so dragging never sticks when released outside the canvas.

## [2.9.4-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Show `Jan '26` at left edge of `1Y` chart (`js/charts.js`):** Clamped opening month tick cleanly inside the left edge so all **12 months** (`Jan '26` through `Dec`) display together.

## [2.9.3-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Show all 12 months on `1Y` chart (`js/charts.js`):** Stopped skipping every other month on `1Y` (`monthStep: 1` whenever plot width `>= 540px`, `38px` min gap, consistent 3-letter `en-US` month labels `Jan–Dec`, and includes the opening month near the left edge).

## [2.9.2-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Zero-empty-space chart zoom & pan (`js/charts.js`):**
  - Reverted `v2.9.1-yahoo`'s empty left/right margin padding so candles always fill 100% of the chart width edge-to-edge.
  - Fixed cursor-anchored wheel zooming strictly clamped inside `[0, total]`, added a minimum 1-bar nudge so gentle trackpad scrolls never stall, fixed toolbar highlight sync during zoom/pan, and fixed `D/W/M` clicks while on `1D`.
  - Tightened `bodyW` floor (`1px`) so dense `5Y` (`1,254`-bar) candles stay sharp instead of overlapping.

## [2.9.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Smooth cursor-anchored chart zoom & drag-pan (`js/charts.js`):**
  - Replaced integer-clamped right-pinned zooming with **floating-point cursor-anchored exponential zoom** (smooth on both mouse wheel and trackpads; zooms down to 5 bars or out past full 5Y history with breathing room).
  - Enabled **continuous fractional drag-pan** past both left and right edges (no snapping/sticking on 5Y `1,254`-bar charts).
  - Switching `D / W / M` while on `1D` now jumps cleanly to `6M` so interval buttons stay responsive.

## [2.9.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added / Changed
- **Full 5-year daily history (`1Y`, `2Y`, `5Y`) + real `1D` 5-minute intraday candles (`scripts/fetch-data.mjs`, `js/data-loader.js`, `js/renderers.js`, `js/charts.js`):**
  - Removed the `.slice(-180)` cap (which stopped the chart in late April/May!) — saved compact **full 5Y daily OHLCV** (~1,260–1,300 bars per asset, stripped redundant `time`/`dataQualityFlag` keys and minified `digest.json` so it stays fast & lean).
  - Fetched real **5-minute intraday bars** (`intraday: [[unixSec, o, h, l, c, v], ...]`) for U.S. (reusing the existing extended-hours fetch), India, Commodities, and Crypto.
  - Updated chart timeframes to **`1D · 1W · 1M · 3M · 6M · YTD · 1Y · 2Y · 5Y`** with smart calendar X-axis ticks (`HH:MM` on `1D`, dates on `1W/1M`, months on `3M/6M/YTD/1Y`, years on `2Y/5Y`).

## [2.8.6-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Clean, visible X-axis timestamps on custom chart (`js/charts.js`, `styles/main.css`, `cards/*.html`):**
  - Replaced random uneven bar-step dates with **calendar-aligned month ticks** (`Jul`, `Aug`, `Sep`, `Oct`, `Nov`, `Dec` on `3M/6M/YTD/ALL`, and evenly spaced `15 Dec` dates on `1W/2W/1M`) with minimum `62px` spacing and edge-clip guards.
  - Switched axis & hover-date pills to crisp **`IBM Plex Sans`** (`padB: 26px`) and tightened desktop chart height (`xl:h-[465px]`) so the entire bottom date axis stays clearly visible above the fold.
  - Defaulted initial chart window to **`6M`** (instead of cramped `ALL` / mislabeled `1Y`).

## [2.8.5-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Default chart style set to `Heikin-Ashi`** across all 4 markets (`js/charts.js`).
- **Important-catalyst ranking across all 4 markets (`scripts/fetch-data.mjs`):** Expanded the major-event priority boost (`DRIVER_IMPORTANT_EVENT_RE`) to U.S., India, Crypto, and Commodities, tightened retail tip/SEO fluff filters (`stop-loss`, `check target`, `check 24 carat`, `what investors should know`), and refreshed `data/digest.json`.

## [2.8.4-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Sharper U.S. & India macro news ranking (`scripts/fetch-data.mjs`):**
  - Kept crypto-specific headlines (`bitcoin`, `crypto`, `binance`, `coinbase`, etc.) in the **Crypto Markets** tab instead of outranking Fed/S&P/macro stories in **U.S. Markets**.
  - Added strong priority boost for Fed/FOMC/CPI/PCE/Jobs/Treasury/S&P/Nasdaq/stock-futures headlines on U.S.
  - Filtered retail `stock picks` / `top buys` columns out of India market drivers.
  - Refreshed `data/digest.json`.

## [2.8.3-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Clear 100% proportional probability bar in Price Scenarios (`cards/*.html`, `js/renderers.js`, `styles/main.css`):** Replaced the confusing rainbow `Prev Close → Now` slider and tiny disconnected micro-bars with a single proportional **3-segment probability bar (`Bear | Flat | Bull = 100%`)** showing bold `%` values right inside each segment, plus bold probability `%` badges in each scenario card header across all 4 market tabs.

## [2.8.2-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Live Server `</svg>` truncation bug in card HTML partials (`cards/*.html`, `js/app.js`):** `ritwickdey.LiveServer` injects a 1,493-byte reload `<script>` before *every* `</svg>` inside `.html` files without updating `Content-Length` properly for multiple injections — truncating the tail of `cards/us.html`, `india.html`, `crypto.html`, and `commodities.html` on the wire (removing the quote row, chart, news rail, and options panel and causing `TypeError: Cannot set properties of null`). Replaced inline `<svg>` tags inside `cards/*.html` with crisp `<img src="data:image/svg+xml,...">` icons (zero `</svg>` tags → Live Server serves all 6 files byte-for-byte intact with `diff: 0`) and kept a defensive live-server script strip in `loadCards()`.

## [2.8.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Renamed `views/` → `cards/`** (`us.html`, `india.html`, `crypto.html`, `commodities.html`, `astro.html`, `news.html`) and updated `data-view` → `data-card-src` / `loadCardViews()` → `loadCards()` to match the repo's existing card terminology.

## [2.8.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed / Removed
- **Split each card panel into its own HTML partial (`views/*.html`):** Extracted `views/us.html`, `views/india.html`, `views/crypto.html`, `views/commodities.html`, `views/astro.html`, and `views/news.html`, trimming `index.html` from 776 lines down to a sleek ~140-line shell. Added `loadCardViews()` in `js/app.js` to fetch all 6 views in parallel before hydrating/binding events.
- **Removed unused duplicates & legacy files:**
  - Deleted unused `cards/` folder (`6 × .html` + `card-app.js`, ~109 KB).
  - Deleted unused `js/institutional.js` (~17.5 KB).
  - Deleted duplicate `data/live-brief.json` (3.7 MB exact copy of `data/digest.json`) and updated `js/data-loader.js`, `scripts/fetch-data.mjs`, and `.github/workflows/update-digest.yml` to use `data/digest.json` directly.

## [2.7.7-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Scoped `Source Serif 4` oldstyle numerals strictly to numbers (`styles/main.css`, `js/renderers.js`, `js/charts.js`):** Removed `.tabular-nums` / `.dd-cc-legend` from the global serif rule so text labels (`AFTER HOURS`, `DAY RANGE`, `S&P 500:`, `O/H/L/C/V`, `OPEN`, `CBOE VIX`, `Put Wall`, etc.) stay crisp in `IBM Plex Sans` / `JetBrains Mono` while prices, deltas, %s, yields, and stat values render in oldstyle `Source Serif 4`.
- **Cleaner chart toolbar wrapping & dropdown (`styles/main.css`):** Replaced dangling right borders with neat pill-grouped button clusters, gave the chart-style `<select>` a custom chevron and matching `22px` height so every control aligns and wraps cleanly at all widths.

## [2.7.6-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Compact inline U.S. title-inside-searchbox (`index.html`, `styles/main.css`):** Placed the search icon directly between the U.S. flag and **`SPDR S&P 500 ETF Trust`**, moving the heading cleanly inside the searchbox pill (hides smoothly on focus/typing and reappears with the newly picked ticker). Reclaims horizontal room so regular + after-hours closes sit neatly on one line.

## [2.7.5-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Oldstyle tabular numerals (`Source Serif 4`):** Switched `lining-nums` → **`oldstyle-nums tabular-nums`** (`font-feature-settings: "onum" 1, "tnum" 1`) so `6`/`8` rise tall and `3`/`4`/`5`/`7`/`9` descend cleanly below the baseline while keeping upright, sturdy strokes and aligned columns.

## [2.7.4-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Switched numeric font to `Source Serif 4` (`opsz 8..60, 500–700`):** Replaced thin/slanted `EB Garamond` with upright, optically-sized, thicker **`Source Serif 4`** (`lining-nums tabular-nums`) across all prices, deltas, tables, dial score, and custom chart axes for crisp financial-broadsheet readability.

## [2.7.3-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **EB Garamond lining numerals for numbers (`index.html`, `styles/main.css`, `js/renderers.js`, `js/charts.js`):**
  - Loaded **`EB Garamond`** (`400–700`) from Google Fonts with `font-variant-numeric: lining-nums tabular-nums` so serif numerals stay crisply aligned on the baseline across prices, deltas, FX rates, pinned tickers, macro ribbon, Options Snapshot, Vol Diagnostics, Fear & Greed dial, and custom chart axes/badges/legend (while UI micro-labels stay sharp sans/mono).
  - Added `document.fonts.ready` redraw hook in `js/charts.js` so Canvas axes render in EB Garamond as soon as the font loads.

## [2.7.2-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Yahoo Finance-style Regular Close + After-Market Close (`js/data-loader.js`, `js/renderers.js`, `index.html`):**
  - Regular session close (`$729.61`, delta) always remains the **primary** quote — never overwritten by extended hours.
  - After-hours / pre-market close (`$729.52`, delta, timestamp e.g. `AFTER HOURS · 7:59 PM EST`) renders **side-by-side** at full Yahoo-style visual weight right beside the regular close.
  - Refreshed `data/digest.json` with live Dec 30 regular + after-market closes across U.S. tickers.

## [2.7.1-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added / Changed
- **Pro custom chart upgrades (`js/charts.js`, `styles/main.css`):**
  - Added **`Heikin-Ashi`**, **`Baseline`** (emerald above / rose below visible start close), and **`Step`** styles alongside `Candles`, `Hollow`, `Bars`, `Line`, and `Area` inside a compact style selector.
  - Added **`2W`** and **`YTD`** timeframes alongside `1W`, `1M`, `3M`, `6M`, `ALL` (+ `D / W / M` OHLCV rollups).
  - Added **`SMA`** (`20 / 50 / 100`), **`VWAP`**, **`RSI`** (14-period Wilder oscillator sub-pane with 30/70 guides), **`Log`** (logarithmic Y-scale), and **`+Line`** / **`Clr`** horizontal price marker drawing!
- **Monochrome B&W nav symbols (`index.html`):** Restored crisp `currentColor` minimal SVG icons on all 6 market tabs.
- **Yahoo-style Regular + Extended close slot (`index.html`, `js/data-loader.js`, `js/renderers.js`):** U.S. quote header shows both regular session and pre/after-hours quote when reported by the feed (clean `Ext / After-Hrs: —` otherwise).
- **Meaningful `1D Price Scenarios` range bar (`js/renderers.js`, `styles/main.css`):** Plots actual `Prev Close → Now` excursion inside `[PrevClose - 1σ, PrevClose + 1σ]` with a shaded move fill, previous-close tick, and tooltip showing % of ±1σ range used; subtitle now reads **`±1σ Range`** (tooltip explains the 5Y base rate when `skillActive === false`).

## [2.7.0-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Added / Changed
- **Custom native Canvas OHLCV chart engine (`js/charts.js`, `styles/main.css`):** Replaced the cross-origin TradingView iframe across **all 4 market tabs** (including **Indian Markets**!) with a fast, zero-dependency, theme- and font-native interactive chart (`IBM Plex Sans` + `JetBrains Mono`, dark & light-beige aware):
  - **Timeframes:** `1W`, `1M`, `3M`, `6M`, `ALL` (~180D real daily OHLCV bars).
  - **Intervals:** `D` (Daily), `W` (Weekly rollup), `M` (Monthly rollup).
  - **Chart styles:** `Candles`, `Hollow`, `Bars`, `Line`, `Area`.
  - **Overlays:** `Vol` (histogram), `EMA` (9 / 20 / 50), `BB` (Bollinger 20, 2σ), `±1σ` (Bear/Flat/Bull target lines).
  - **Interactive:** Crosshair + live OHLCV/EMA/BB readout, right price badge, drag pan, mouse-wheel zoom, and double-click / `Reset` button.
- **Brighter single divider below markets nav:** Raised `.dd-single-rule` contrast from `26%` to `42%`.

## [2.6.9-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Brighter single divider below markets nav:** Updated `.dd-single-rule` from `var(--border-subtle)` to `color-mix(in srgb, var(--text-primary) 26%, transparent)` so it reads clearly in both dark and light themes while remaining a clean single line.

## [2.6.8-yahoo] - 2026-12-31 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Yahoo Finance header row proportions (`index.html`, `styles/main.css`):**
  - **Row 1 (Masthead):** `76px` desktop height (`min-h-[72px]`), keeping centered `The Daily Digest` blackletter wordmark + kicker.
  - **Row 2 (Markets nav):** `44px` height, centered horizontally & vertically (`14px` desktop font, active underline flush on bottom rule).
  - **Row 3 (Pinned ticker bar):** `58px` min-height (`padding: 10px 9px` on `>=1440px`), keeping centered `safe center` alignment and zero cutoff.
- **Single rule below markets nav:** Replaced the lower `.dd-double-rule` with a crisp `1px` `.dd-single-rule` while keeping the classic double rule under `The Daily Digest`.

## [2.6.7-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Honest multi-factor Fear & Greed (stops screaming Greed during selloffs):**
  - **Commodities (`scripts/fetch-data.mjs`, `js/data-loader.js`):** Replaced raw inverted IV percentile (which rated `BRENT -5.73%` as `94 Extreme Greed`) with an equal-weight composite of inverted IV rank, 252D range position, RSI(14), and 20D return percentile.
  - **India (`scripts/fetch-data.mjs`):** Expanded `compositeIndiaFg` beyond 2 slow signals (`-INDIAVIX`, `NIFTY50` Donchian) to include `NIFTY50` RSI(14), 20D return percentile, and core constituent breadth (`> EMA20`).
  - **U.S. (`scripts/fetch-data.mjs`):** Added `SPY` RSI(14) and 20D return percentile alongside the existing 5 macro/volatility/breadth signals.
- **Clearer scenario card subtitle (`index.html`, `js/renderers.js`):** Displays **`5Y Base Rate`** (with explanatory tooltip) whenever `skillActive === false` so the historical `33%` up / `29%` down frequency is never misread as a live bullish call.

## [2.6.6-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Clean text-only section nav:** Removed all flags/icons/emoji symbols from the 6 market navigation tabs (`U.S. Markets`, `Commodities`, `Crypto Markets`, `Astrology`, `News`, `Indian Markets`) for a cleaner broadsheet look.

## [2.6.5-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Vertically & horizontally centered markets nav between double rules:** Removed asymmetric `pt-1.5 pb-0` on `<nav>`, balanced `.dd-icon-tab` vertical padding (`9px` top / `7px` bottom + `2px` underline = mathematically centered text/icons between both rules while keeping the active underline flush on the lower double rule), and added `justify-content: safe center` on mobile.

## [2.6.4-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Market-moving News & Drivers ranking (`scripts/fetch-data.mjs`):**
  - Replaced noisy `MARKETWATCH` (`mw_topstories`) personal-finance/lifestyle feed in U.S. drivers with **`CNBC TOP`** (`id=100003114`) + **`CNBC TECH`** (`id=19854910`), alongside Economy, Markets, and Earnings.
  - Added **`OILPRICE`** (`oilprice.com/rss/main`) to Commodities for sharper energy/geopolitical catalysts (removed `DECRYPT` due to HTTP 403).
  - Expanded junk/fluff filter (air miles, retirement lifestyle, personal advice, prediction-market essays, retail stock-tip lists, holiday-hours explainers, generic daily roundups).
  - Upgraded `scoreMarketDriver(item, market)` with high-impact catalyst weighting, title-hit priority, per-market focus enforcement, hard penalties for zero-signal items, stale-story penalties (>48h/>72h), and low-signal retrospective demotion.
  - Refreshed `data/digest.json`.

## [2.6.3-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Standardized price delta pill:** Matched `-$2.93 (-0.40%)` sizing (`text-[11px] px-1.5 py-0.5 rounded-md`) directly to the adjacent `◆ FLAT` pill across all 4 market tabs.
- **Swapped News ↔ Options Snapshot:** Moved **Recent News & Market Drivers** into the **right rail** beside the TradingView chart (clean vertical feed) and moved **Options Snapshot + Vol & Risk Diagnostics** to a wide **full-width horizontal panel** directly below the cockpit.

## [2.6.2-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Compact 2-line quote header (half height):** Collapsed the bulky 4-row quote header across all 4 market tabs into a sleek 2-row strip — **Row 1:** Flag, Name, `OPEN` badge, Price, Change, `◆ FLAT`, and slim Search bar; **Row 2:** Metadata left + inline mini `Day` & `52W` range sliders right. Reclaimed **~70px** straight into the TradingView chart (`xl:h-[515px]`).

## [2.6.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Restyled Fear & Greed + Expected Vol cards to match reference:**
  - **Fear & Greed:** Mood-tinted **`SENTIMENT`** pill badge top-right, centered pointer-needle dial, and colored mood readout (`GREED (67/100)`) centered below the dial.
  - **Expected Vol (±1σ):** Subtle mood-tinted card border/surface (`LOW` emerald / `FLAT` amber / `HIGH` rose), **`LOW/FLAT/HIGH` + VIX** pills top-right, two crisp inset **`1D IMPLIED`** and **`1W IMPLIED`** sub-boxes, and **`1D Range:`** footer row.

## [2.6.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed / Fixed
- **Snug above-the-fold fit:** Slightly shrank the `The Daily Digest` masthead (`clamp(1.9rem, 3.3vw, 2.65rem)`), quote header (`px-3.5 py-2`, `h2` `text-lg sm:text-xl`, price `text-3xl`), and chart height (`h-[320px] sm:h-[380px] xl:h-[445px]`) so masthead, cards, pinned bar, quote header, chart, and side boxes fit cleanly above the fold.
- **Standalone left-rail cards:** Split `Sentiment & Vol` into **3 separate compact boxes** across all 4 market tabs:
  1. **Fear & Greed Dial** (restored classic pointer needle + hub + clear numeric score underneath).
  2. **Expected Vol / VIX** (standalone box).
  3. **1D / 24H Price Scenarios (`Bear · Flat · Bull`)** (standalone box).
- **No Edge → `FLAT`:** When `skillActive === false`, the regime badge displays **`◆ FLAT`** (with full base-rate explanation on hover) and the middle scenario card reads **`◆ Flat`**.
- Fixed `sm:flex-wrap.5` class typo on quote price rows.

## [2.5.5-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Extended the lower double rule under the market tabs to **`max-w-[1620px]`** so it aligns edge-for-edge with the pinned ticker bar below.

## [2.5.4-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Fixed
- Restored the lower double rule under the market tabs back to **`max-w-[1440px]`** (matching the top masthead rule).
- Trimmed pinned ticker padding (`7px 9px`, `gap: 7px`, `40×20px` sparklines) so all 11 tickers including **`TSLA`** fit comfortably inside `max-w-[1620px]` with ~120px to spare.

## [2.5.3-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Balanced pinned ticker bar width to **`max-w-[1620px]`** (slightly narrower than the `1860px` cockpit below, still wide enough for all 11 tickers + sparklines).
- Set `<nav class="pt-1.5 pb-0">` so the selected market underline sits flush against the double rule below.

## [2.5.2-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Broadsheet section links:** Removed pill boxes/borders from the 6 market tabs so they sit flat and clean between the two double rules, with a crisp `2px` underline on the selected market.

## [2.5.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Larger, readable pinned ticker bar:** Widened `#header-ticker-bar` (and its double rule) to `max-w-[1860px]` to match the cockpit below, scaling each tile up to `12px` bold symbol, `11.5px` price, `11px` `%`, generous `8px 14px` padding, and a crisp **`46×22px`** 20D sparkline with zero cutoff.

## [2.5.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Larger, readable pinned ticker bar:** Widened `#header-ticker-bar` (and its double rule) to `max-w-[1860px]` to match the cockpit below, scaling each tile up to `12px` bold symbol, `11.5px` price, `11px` `%`, generous `8px 14px` padding, and a crisp **`46×22px`** 20D sparkline with zero cutoff.

## [2.5.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed / Added
- **Flush, balanced 3-column cockpit (zero dead holes):** Switched `.dd-cockpit` to `align-items: stretch` with flex-column rails so **Left (`Sentiment & Scenarios`), Center (`Quote + Chart`), and Right (`Options + Vol & Risk`)** terminate 100% flush on the exact same baseline.
- **Vol & Risk Diagnostics (live v2 math):** Filled the empty right-rail space beneath `Options Snapshot` with real already-computed diagnostics from `digest.json` (`Yang-Zhang 20D RV`, `EWMA λ=0.94`, `IV Percentile 252D`, `Vol Robust Z-Score`, `Term Structure`, and `95% 1D Band 2σ`).
- Tightened masthead (`pt-2.5 sm:pt-3 pb-2`) and nav (`py-1.5`) padding to pull the entire dashboard higher above the fold.

## [2.4.9-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Fixed
- Tightened pinned ticker tiles (`28×16px` sparkline, `10–10.5px` mono type, `padding: 4px 6px`) so **every** ticker including `TSLA` and `ITC` fits completely inside `max-w-[1440px]` with ~160px margin to spare.

## [2.4.8-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Fixed
- **Zero cutoff on pinned ticker bar:** Stacked **`Symbol + %`** over **`Price`** with a sleek `34×18px` 20D sparkline and snug `padding: 5px 8px` so all 11 U.S. (`SPY` → `TSLA`) and 11 Indian (`NIFTYBEES` → `ITC`) pinned tickers fit completely visible inside `max-w-[1440px]` without clipping `AMZN` or trailing symbols.

## [2.4.7-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Snug cockpit fit & clean TradingView header:** Removed all redundant outer chart control buttons (`Candles/Line/Area`, `5m/15m/1H/D/W`, `SMA`, `1D–1Y`) leaving just the minimal symbol header above TradingView's full native toolbars; tightened page padding (`px-3 sm:px-4 pt-2.5 pb-6`), panel spacing (`space-y-3`), and `.dd-cockpit` gap (`0.75rem`).

## [2.4.6-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Fixed / Changed
- **Full responsive optimization (phone → tablet → laptop → 1080p+):**
  - `.dd-cockpit`: single-column stack on phones (`Quote+Chart → Sentiment/Scenarios → Options`), **full-width `Quote+Chart` with 2-col side-by-side rails** on tablets & small laptops (`768–1279px` — no cramped 400px chart!), and full 3-column cockpit (`305px / 1fr / 305px`, growing to `340px` at `2xl`) on desktop (`≥ 1280px`).
  - `.yf-pinned-strip`: switched to `justify-content: safe center` so leftmost pinned tickers (`SPY` / `NIFTYBEES`) never clip off-screen when scrolling on narrower laptops.
  - `.dd-tab-strip`: single smooth horizontally scrollable row on phones (`< 640px`), centered wrapping cards on tablet/desktop.
  - Responsive `Chomsky` masthead (`clamp(2.15rem, 5vw, 3.85rem)`), responsive kicker tracking, phone-friendly chart height (`340px / 440px / 520px`), and scrollable mobile chart toolbar rows.

## [2.4.5-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Quote header nested inside center chart column:** Moved the quote header (title, search, price, delta, Day/52W range tracks) across all 4 market tabs directly inside `.dd-cockpit-center` as a matching card right above the chart — exact same width as the chart, while the left (`Sentiment & Scenarios`) and right (`Options Snapshot`) rails rise flush alongside it.

## [2.4.4-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Restored full TradingView interactive toolbars** (`hide_top_toolbar: false`, `hide_side_toolbar: false`, `withdateranges: true`, `allow_symbol_change: true`) so all drawing tools, full indicator library, symbol compare, settings, and timeframe controls are available again. *(TradingView's cross-origin embed widget does not expose a JS API to recreate/trigger those tools from custom external HTML buttons.)*

## [2.4.4-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Restored full TradingView interactive toolbars** (`hide_top_toolbar: false`, `hide_side_toolbar: false`, `withdateranges: true`, `allow_symbol_change: true`) so all drawing tools, full indicator library, symbol compare, settings, and timeframe controls are available again. *(TradingView's cross-origin embed widget does not expose a JS API to recreate/trigger those tools from custom external HTML buttons.)*

## [2.4.3-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Tightened the quote header (`SPDR S&P 500 ETF Trust` / price / search / range sliders) across all 4 market tabs to **`max-w-[1200px]`** with snug `pb-2.5 space-y-1.5` spacing.

## [2.4.2-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Scoped full width to chart & below:** Reverted the masthead, double rules, centered market cards, pinned ticker bar, macro ribbon, and quote header back to **`max-w-[1440px]`** (with tighter quote-header vertical padding `pb-3 space-y-2`), while keeping the chart cockpit (`.dd-cockpit`) and Drivers full-width at **`max-w-[1860px]`**.

## [2.4.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Renamed masthead, `<title>`, meta description, and `manifest.json` from **`Daily Digest`** → **`The Daily Digest`**.

## [2.4.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Full native chart controls (`IBM Plex Sans`):** Replaced TradingView's hidden toolbar buttons with our own native **Style (`Candles | Line | Area`)**, **Interval (`5m | 15m | 1H | D | W`)**, **Indicator (`SMA`)**, and **Range (`1D | 1W | 1M | 3M | 1Y`)** controls wired live to the TradingView widget config.
- **Full-width cockpit (`max-w-[1860px]` + `.dd-cockpit`):** Eliminated ~420px of dead outer margin on wide monitors; chart expands to `~1,080–1,140px` (`520px` tall) flanked by roomier `315–345px` side rails (`Sentiment & Scenarios` left, `Options Snapshot` right).

## [2.3.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Native-only chart controls:** Hid TradingView's duplicate built-in toolbars (`hide_top_toolbar`, `hide_side_toolbar`, `withdateranges: false`, `allow_symbol_change: false`) so only the site's native `IBM Plex Sans` timeframe buttons (`1D | 1W | 1M | 3M | 1Y`) remain visible, with smart intraday candle intervals (`5m / 15m / 30m / 1h / D`).

## [2.3.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Symmetrical 3-column cockpit (`3 / 6 / 3`):** Centered the interactive TradingView chart (`lg:col-span-6`, `order-1 lg:order-2`) flanked by **Sentiment & Vol + 1D Price Scenarios** on the left (`lg:col-span-3`) and **Options Snapshot** on the right (`lg:col-span-3`). Drivers sit full-width below in a balanced 5-column row (on India without a TV chart, Drivers occupy the center `col-6`).
- **Native chart toolbar font:** Switched the site's chart header & `1D / 1W / 1M / 3M / 1Y` clickable buttons to native `IBM Plex Sans` (`font-sans`). *(Internal buttons inside TradingView's cross-origin iframe cannot be restyled by page CSS.)*

## [2.2.7-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Added the broadsheet double rule (`.dd-double-rule`) directly above the pinned tickers strip inside `#header-ticker-bar` (replaces single `border-t`; auto-hides cleanly on `News` and `Astrology`).

## [2.2.6-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Display 10Y/2Y yield changes as clean decimal points (e.g. **`+0.01`** / **`-0.01`**) instead of `+1 bps` / `-1 bps`, with a hover tooltip explaining percentage points (`0.01 = 1 bp`).

## [2.2.5-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Updated macro ribbon labels to **`10Y T-Bill`**, **`2Y T-Bill`**, **`US 10Y T-Bill`**, and full **`S&P Futures`** across U.S., India, Crypto, and Commodities with `min-width: fit-content` so labels never clip.

## [2.2.4-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Added
- **Mini 20D Sparklines on Pinned Tickers:** Added inline zero-dependency SVG sparklines (with gradient fill, dashed opening baseline, and emerald/rose trend coloring) next to every pinned ticker's symbol, price, and `%` change using the existing `candles` array across U.S., India, Crypto, and Commodities.

## [2.2.3-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Masthead font → *Chomsky* (SIL OFL):** Replaced curvy *UnifrakturMaguntia* with *Chomsky* (`fontlibrary.org`, *UnifrakturCook 700* fallback) — straight-stem, angular American newspaper blackletter with diamond serifs (`clamp(2.65rem, 4.9vw, 3.85rem)`). Copyright- and trademark-free.

## [2.2.2-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Full NYT-style broadsheet masthead (copyright-free):** Scaled **`Daily Digest`** (*UnifrakturMaguntia*, SIL Open Font License 1.1) up to `clamp(2.55rem, 4.6vw, 3.65rem)` with balanced flanking edition metadata (`date/clock + Updated` left, `FX + theme` right), an original tracked small-caps kicker (`Global Markets • Macro • News • Astrology`), and an authentic broadsheet **double rule** separating it from the centered market cards row.

## [2.2.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- Renamed **`World News`** tab & page title → **`News`** and **`Astro Daily`** tab & page title → **`Astrology`**.

## [2.2.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Broadsheet Masthead (`Daily Digest`):** Centered dead-middle in Row 1 using *UnifrakturMaguntia* (authentic NYTimes / Washington Post blackletter font) inside a balanced 3-column masthead grid (`clock & freshness | Daily Digest | FX & theme`).
- **Centered Market Cards (Row 2):** Turned all 6 market tabs (`U.S. Markets | Commodities | Crypto Markets | Astro Daily | World News | Indian Markets`) into padded, centered, wrapping cards with active border & bottom accent highlight.
- **Yahoo Finance Pinned Ticker Bar (Row 3):** Replaced pill chips with a clean divider-separated horizontal ticker strip displaying **Symbol + live Price + Percentage** for every pinned ticker (zero overflow across all 11 U.S. and 11 India tickers; auto-hides on `Astro Daily` and `World News`).
- Switched the 3-row header from `sticky` to normal scroll flow so the masthead scrolls naturally out of the way when reading charts and news.

## [2.1.1-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Editorial wordmark:** Set **`Daily Digest`** in italic *Playfair Display* (`700`) in Row 1 of the sticky header.
- **Yahoo-style 2-row header with pinned tickers in Row 2:** Moved the 6 flat underline tabs (`U.S. | Commodities | Crypto | Astro | News | India`) cleanly into Row 1 alongside the brand & FX/theme controls (zero clipping at `1440px`), and moved each market's **pinned tickers** with live `%` deltas into Row 2 (`#header-ticker-bar`). Automatically hides Row 2 on `Astro` and `News` tabs.
- Removed the duplicate ticker chip strip from inside the quote header to lift the chart and right-rail cards higher above the fold.

## [2.1.0-yahoo] - 2026-12-30 (branch: `feat/v2-yahoo-ui`)

### Changed
- **Full Yahoo Finance-style quote page rebuild (`max-w-[1440px]`)**:
  - Replaced bloated pill tabs with a flat horizontal underline navigation bar (`#10b981` dark / `#0f766e` light active indicator) synced to font load and resize.
  - Added a slim top macro ticker ribbon (`#*-cues`) right beneath the nav on every market tab (including India `FII / DII` flows inline).
  - Rebuilt the unboxed quote header with bold hero price, delta pill, `NO EDGE (BASE)` pill, and live **Day / Session & 52-Week visual range tracks** with position pins.
  - Switched all 4 market tabs to Yahoo Finance's **`8 / 4` split**: Interactive TradingView Chart + 2-column News/Drivers feed on the left (`lg:col-span-8`, with odd 5th catalyst spanning cleanly full width) and a dedicated stacked right rail (`lg:col-span-4`).
  - **Right rail cards:**
    1. **Sentiment & Vol** — restores the full Fear & Greed dial arc alongside `1D / 1W ±1σ` and `68% 1D Band` (plus `Put / Call Ratio` on Crypto).
    2. **1D Price Scenarios** — replaces stretched horizontal bars with a Yahoo-style **`Now` price-target gradient pin track** plus 3 tight equal-width vertical `Bear / Base / Bull` cards with proportional probability bars.
    3. **Options Snapshot** — moved side-by-side next to the chart/drivers with `2×3` hairline key-value rows, visual **Put Wall ↔ Spot ↔ Call Wall** range bar, and `Dealer Net GEX` footer (clean 4-row IV/factor fallback for India and Commodities).
  - Matched TradingView chart canvas background to `#121821` (dark) / `#ffffff` (light) for seamless framing.
  - Preserved all v2.0.1 math, tests, and original 6-tab element IDs; clean separate branch from `v2.0.1-math` so every prior version remains revertible.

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
