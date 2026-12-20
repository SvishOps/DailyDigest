<div align="center">

# 📊 Daily Digest

U.S. Markets • Indian Markets • Commodities • Crypto • Astro • World News

**[Launch Daily Digest →](https://svishops.github.io/DailyDigest/)**

---

### Standalone Sites

<table>
  <tbody>
    <tr>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/us.html">
          <img src="https://flagcdn.com/w20/us.png" width="20" alt="U.S. Flag" /><br/>
          <strong>U.S. Markets</strong>
        </a>
      </td>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/commodities.html">
          🛢️<br/>
          <strong>Commodities</strong>
        </a>
      </td>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/crypto.html">
          <img src="https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/btc.png" width="20" alt="Crypto" /><br/>
          <strong>Crypto Markets</strong>
        </a>
      </td>
    </tr>
    <tr>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/astro.html">
          ✨<br/>
          <strong>Astro Daily</strong>
        </a>
      </td>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/news.html">
          🌐<br/>
          <strong>World News</strong>
        </a>
      </td>
      <td align="center" width="210">
        <a href="https://svishops.github.io/DailyDigest/cards/india.html">
          <img src="https://flagcdn.com/w20/in.png" width="20" alt="India Flag" /><br/>
          <strong>Indian Markets</strong>
        </a>
      </td>
    </tr>
  </tbody>
</table>

</div>

---

## Project Structure

```text
DailyDigest/
├── index.html                    # Main hub shell (6-tab single-card dashboard)
├── styles/
│   └── main.css                  # Theme tokens, card/panel styles, responsive helpers
├── js/
│   ├── config.js                 # Header metadata, FX engine, market datasets
│   ├── charts.js                 # TradingView symbol map, timeframe spec, widget renderer
│   ├── search.js                 # Ticker search catalog and dropdown lookup
│   ├── renderers.js              # Dial, chips, cues, drivers, and all 6 card renderers
│   ├── data-loader.js            # live-brief.json hydration and live refreshers
│   └── app.js                    # Tab switching, theme toggle, clock, startup wiring
├── shared/
│   ├── metrics.js                # Volatility, regime probabilities, Panchang, news helpers
│   └── live-refresh.js           # Optional browser CORS-proxy live refresh engine
├── cards/
│   ├── card-app.js               # Standalone card runtime
│   └── {us,india,crypto,commodities,astro,news}.html
├── scripts/
│   └── fetch-data.mjs            # Data fetcher (Yahoo, CoinGecko, RSS, FX, Astro)
├── data/
│   ├── digest.json               # Full generated snapshot
│   └── live-brief.json           # Snapshot polled by the frontend every 60s
├── tests/
│   └── metrics.test.mjs          # Unit tests for shared/metrics.js
└── .github/workflows/
    └── update-digest.yml         # Manual GitHub Actions data refresh workflow
```
