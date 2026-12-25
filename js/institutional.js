// DailyDigest — Institutional Quant & Cross-Asset Panel (Embedded directly into existing Market & Astro tabs)
(function () {
  'use strict';

  function getDigest() {
    return window.__digestData || {};
  }

  function findQuote(market, key) {
    const d = getDigest();
    return d?.[market]?.[key] || d?.raw?.[market]?.[key] || null;
  }

  function fmt(val, dec = 2, prefix = '', suffix = '') {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    return `${prefix}${Number(val).toFixed(dec)}${suffix}`;
  }

  function chgClass(val) {
    if (!Number.isFinite(val) || Math.abs(val) < 0.005) return 'txt-muted';
    return val > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
  }

  function renderYieldSlopeSvg(y2, y10) {
    if (y2 === null || y10 === null) return '';
    const minY = Math.min(y2, y10) - 0.5;
    const maxY = Math.max(y2, y10) + 0.5;
    const span = Math.max(0.5, maxY - minY);
    const mapY = (v) => 54 - ((v - minY) / span) * 34;
    const p2 = mapY(y2);
    const p10 = mapY(y10);
    const stroke = y10 >= y2 ? '#059669' : '#e11d48';
    return `
      <svg viewBox="0 0 180 68" class="w-full h-16" aria-label="2Y to 10Y Treasury Slope">
        <line x1="18" y1="56" x2="162" y2="56" stroke="currentColor" stroke-opacity="0.14" stroke-width="1" />
        <path d="M 30 ${p2.toFixed(1)} Q 90 ${((p2 + p10) / 2).toFixed(1)} 150 ${p10.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="30" cy="${p2.toFixed(1)}" r="3.5" fill="${stroke}" />
        <circle cx="150" cy="${p10.toFixed(1)}" r="3.5" fill="${stroke}" />
        <text x="30" y="${(p2 - 7).toFixed(1)}" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">${y2.toFixed(2)}%</text>
        <text x="150" y="${(p10 - 7).toFixed(1)}" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="600">${y10.toFixed(2)}%</text>
        <text x="30" y="65" text-anchor="middle" fill="currentColor" fill-opacity="0.55" font-family="JetBrains Mono, monospace" font-size="8.5">2Y UST</text>
        <text x="150" y="65" text-anchor="middle" fill="currentColor" fill-opacity="0.55" font-family="JetBrains Mono, monospace" font-size="8.5">10Y UST</text>
      </svg>
    `;
  }

  function buildTabMacroBlock(tabKey, esc) {
    const M = window.DailyDigestMetrics;
    const spy = findQuote('us', 'SPY');
    const qqq = findQuote('us', 'QQQ');
    const iwm = findQuote('us', 'IWM');
    const tnx10y = findQuote('us', 'TNX10Y');
    const y2y = findQuote('us', 'YIELD2Y');
    const dxy = findQuote('us', 'DXY');
    const hyg = findQuote('us', 'HYG');
    const usdinr = findQuote('india', 'USDINR');
    const indiaVix = findQuote('india', 'INDIAVIX');
    const gold = findQuote('commodities', 'GOLD');
    const silver = findQuote('commodities', 'SILVER');
    const copper = findQuote('commodities', 'COPPER');
    const wti = findQuote('commodities', 'WTI');
    const brent = findQuote('commodities', 'BRENT');
    const natgas = findQuote('commodities', 'NATGAS');
    const btc = findQuote('crypto', 'BTC');
    const nifty = findQuote('india', 'NIFTYBEES');

    // Compute 30D rolling correlations
    let corr = null;
    if (M && typeof M.computeCrossAssetCorrelations === 'function') {
      const map = {};
      if (spy?.candles?.length >= 12) map.SPY = spy.candles;
      if (tnx10y?.candles?.length >= 12) map['10Y'] = tnx10y.candles;
      if (gold?.candles?.length >= 12) map.GOLD = gold.candles;
      if (dxy?.candles?.length >= 12) map.DXY = dxy.candles;
      if (nifty?.candles?.length >= 12) map.NIFTY = nifty.candles;
      if (btc?.candles?.length >= 12) map.BTC = btc.candles;
      corr = M.computeCrossAssetCorrelations(map, 30);
    }

    if (tabKey === 'us') {
      const y10 = tnx10y?.price ?? null;
      const y2 = y2y?.price ?? null;
      const slopeBps = (y10 !== null && y2 !== null) ? Math.round((y10 - y2) * 100) : null;
      const iwmSpread = (iwm?.changePct !== undefined && spy?.changePct !== undefined) ? (iwm.changePct - spy.changePct) : null;
      const qqqSpread = (qqq?.changePct !== undefined && spy?.changePct !== undefined) ? (qqq.changePct - spy.changePct) : null;
      const c10 = corr?.matrix?.SPY?.['10Y'];
      const cGold = corr?.matrix?.SPY?.GOLD;
      const cDxy = corr?.matrix?.SPY?.DXY;
      return `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2">
          <div class="inner-panel rounded-xl p-3 flex items-center justify-between gap-3">
            <div>
              <div class="text-[10px] font-mono uppercase tracking-wider txt-muted">Sovereign Curve (2s10s)</div>
              <div class="text-sm font-mono font-bold tabular-nums mt-0.5 ${slopeBps !== null && slopeBps >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${slopeBps !== null ? `${slopeBps > 0 ? '+' : ''}${slopeBps} bps` : '—'}</div>
              <div class="text-[11px] font-mono txt-muted">HYG: ${fmt(hyg?.price, 2, '$')} <span class="${chgClass(hyg?.changePct)}">(${fmt(hyg?.changePct, 2, hyg?.changePct > 0 ? '+' : '', '%')})</span></div>
            </div>
            <div class="w-36 shrink-0">${renderYieldSlopeSvg(y2, y10)}</div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1 text-xs font-mono">
            <div class="text-[10px] uppercase tracking-wider txt-muted">Factor &amp; Breadth Spreads</div>
            <div class="flex justify-between"><span>Small vs Large (IWM − SPY)</span><span class="font-bold tabular-nums ${chgClass(iwmSpread)}">${fmt(iwmSpread, 2, iwmSpread > 0 ? '+' : '', '%')}</span></div>
            <div class="flex justify-between"><span>Tech vs Broad (QQQ − SPY)</span><span class="font-bold tabular-nums ${chgClass(qqqSpread)}">${fmt(qqqSpread, 2, qqqSpread > 0 ? '+' : '', '%')}</span></div>
            <div class="flex justify-between"><span>DXY Dollar Index</span><span class="font-bold tabular-nums txt-primary">${fmt(dxy?.price, 2)}</span></div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1 text-xs font-mono">
            <div class="text-[10px] uppercase tracking-wider txt-muted">30D SPY Cross-Asset Corr</div>
            <div class="flex justify-between"><span>SPY vs 10Y UST</span><span class="font-bold tabular-nums txt-primary">${c10 !== null && c10 !== undefined ? c10.toFixed(2) : '—'}</span></div>
            <div class="flex justify-between"><span>SPY vs Gold</span><span class="font-bold tabular-nums txt-primary">${cGold !== null && cGold !== undefined ? cGold.toFixed(2) : '—'}</span></div>
            <div class="flex justify-between"><span>SPY vs DXY</span><span class="font-bold tabular-nums txt-primary">${cDxy !== null && cDxy !== undefined ? cDxy.toFixed(2) : '—'}</span></div>
          </div>
        </div>
      `;
    }

    if (tabKey === 'india') {
      const cSpy = corr?.matrix?.NIFTY?.SPY;
      const cGold = corr?.matrix?.NIFTY?.GOLD;
      const cDxy = corr?.matrix?.NIFTY?.DXY;
      return `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 text-xs font-mono">
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">FX &amp; Volatility Regime</div>
            <div class="flex justify-between"><span>USD / INR Spot</span><span class="font-bold tabular-nums txt-primary">${fmt(usdinr?.price, 2, '₹')}</span></div>
            <div class="flex justify-between"><span>India VIX</span><span class="font-bold tabular-nums txt-primary">${fmt(indiaVix?.price, 2)}</span></div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">Global Spillover</div>
            <div class="flex justify-between"><span>US 10Y UST</span><span class="font-bold tabular-nums txt-primary">${fmt(tnx10y?.price, 2, '', '%')}</span></div>
            <div class="flex justify-between"><span>Brent Crude</span><span class="font-bold tabular-nums txt-primary">${fmt(brent?.price, 2, '$')}</span></div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">30D NIFTY Cross-Asset Corr</div>
            <div class="flex justify-between"><span>NIFTY vs SPY / Gold</span><span class="font-bold tabular-nums txt-primary">${cSpy !== undefined ? cSpy.toFixed(2) : '—'} / ${cGold !== undefined ? cGold.toFixed(2) : '—'}</span></div>
            <div class="flex justify-between"><span>NIFTY vs DXY</span><span class="font-bold tabular-nums txt-primary">${cDxy !== undefined ? cDxy.toFixed(2) : '—'}</span></div>
          </div>
        </div>
      `;
    }

    if (tabKey === 'commodities') {
      const auAg = (gold?.price && silver?.price) ? (gold.price / silver.price) : null;
      const cuAu = (copper?.price && gold?.price) ? ((copper.price * 1000) / gold.price) : null;
      const brentWti = (brent?.price && wti?.price) ? (brent.price - wti.price) : null;
      const cDxy = corr?.matrix?.GOLD?.DXY;
      return `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 text-xs font-mono">
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">Precious Metals Ratios</div>
            <div class="flex justify-between"><span>Gold / Silver Ratio</span><span class="font-bold tabular-nums txt-primary">${fmt(auAg, 2, '', 'x')}</span></div>
            <div class="flex justify-between"><span>30D Gold vs DXY Corr</span><span class="font-bold tabular-nums txt-primary">${cDxy !== undefined ? cDxy.toFixed(2) : '—'}</span></div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">Energy Term &amp; Spreads</div>
            <div class="flex justify-between"><span>Brent − WTI Spread</span><span class="font-bold tabular-nums txt-primary">${fmt(brentWti, 2, '$')}</span></div>
            <div class="flex justify-between"><span>NatGas (NG=F)</span><span class="font-bold tabular-nums txt-primary">${fmt(natgas?.price, 3, '$')}</span></div>
          </div>
          <div class="inner-panel rounded-xl p-3 space-y-1">
            <div class="text-[10px] uppercase tracking-wider txt-muted">Global Growth Proxy</div>
            <div class="flex justify-between"><span>Copper / Gold (×1000)</span><span class="font-bold tabular-nums txt-primary">${fmt(cuAu, 2)}</span></div>
            <div class="flex justify-between"><span>US 10Y Real Rate Anchor</span><span class="font-bold tabular-nums txt-primary">${fmt(tnx10y?.price, 2, '', '%')}</span></div>
          </div>
        </div>
      `;
    }

    // crypto
    const cSpy = corr?.matrix?.BTC?.SPY;
    const cGold = corr?.matrix?.BTC?.GOLD;
    const cDxy = corr?.matrix?.BTC?.DXY;
    return `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 text-xs font-mono">
        <div class="inner-panel rounded-xl p-3 space-y-1">
          <div class="text-[10px] uppercase tracking-wider txt-muted">30D BTC Macro Correlation</div>
          <div class="flex justify-between"><span>BTC vs SPY</span><span class="font-bold tabular-nums txt-primary">${cSpy !== undefined ? cSpy.toFixed(2) : '—'}</span></div>
          <div class="flex justify-between"><span>BTC vs Gold / DXY</span><span class="font-bold tabular-nums txt-primary">${cGold !== undefined ? cGold.toFixed(2) : '—'} / ${cDxy !== undefined ? cDxy.toFixed(2) : '—'}</span></div>
        </div>
        <div class="inner-panel rounded-xl p-3 space-y-1">
          <div class="text-[10px] uppercase tracking-wider txt-muted">Liquidity &amp; Rates Backdrop</div>
          <div class="flex justify-between"><span>US 10Y UST</span><span class="font-bold tabular-nums txt-primary">${fmt(tnx10y?.price, 2, '', '%')}</span></div>
          <div class="flex justify-between"><span>DXY Index</span><span class="font-bold tabular-nums txt-primary">${fmt(dxy?.price, 2)}</span></div>
        </div>
        <div class="inner-panel rounded-xl p-3 space-y-1">
          <div class="text-[10px] uppercase tracking-wider txt-muted">Market Structure</div>
          <div class="flex justify-between"><span>Regime</span><span class="font-bold txt-primary">24/7 Spot &amp; Perps</span></div>
          <div class="flex justify-between"><span>Risk Benchmark</span><span class="font-bold txt-primary">QQQ / Liquidity</span></div>
        </div>
      </div>
    `;
  }

  function renderTabQuantPanel(tabKey, assetKey, candles, prefix) {
    const panel = document.getElementById(`panel-${tabKey}`);
    const card = panel?.querySelector('.terminal-card');
    if (!card) return;

    let host = document.getElementById(`${tabKey}-quant-panel`);
    if (!host) {
      host = document.createElement('div');
      host.id = `${tabKey}-quant-panel`;
      host.className = 'pt-3 mt-2 border-t divider-line space-y-2';
      card.appendChild(host);
    }

    const M = window.DailyDigestMetrics;
    const esc = M ? M.escapeHtml : (s) => String(s ?? '');
    const tech = (M && typeof M.computeTechnicalSuite === 'function' && Array.isArray(candles))
      ? M.computeTechnicalSuite(candles) : null;

    const trendCls = tech
      ? (tech.trendRegime.includes('BULLISH') || tech.trendRegime.includes('UPWARD')
        ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
        : (tech.trendRegime.includes('BEARISH') || tech.trendRegime.includes('DOWNWARD')
          ? 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/30'
          : 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/30'))
      : '';

    host.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Institutional Quant &amp; Cross-Asset Telemetry &bull; ${esc(assetKey)}</span>
        ${tech ? `<span class="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold border ${trendCls}">${esc(tech.trendRegime)}</span>` : ''}
      </div>
      ${tech ? `
        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs font-mono">
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">EMA 9 / 20 / 50</div>
            <div class="font-bold txt-primary tabular-nums mt-0.5">${esc(prefix)}${fmt(tech.ema9, 1)} / ${fmt(tech.ema20, 1)} / ${fmt(tech.ema50, 1)}</div>
          </div>
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">RSI(14)</div>
            <div class="font-bold tabular-nums mt-0.5 ${tech.rsi14 >= 70 ? 'text-rose-600 dark:text-rose-400' : (tech.rsi14 <= 30 ? 'text-emerald-600 dark:text-emerald-400' : 'txt-primary')}">${fmt(tech.rsi14, 1)}</div>
          </div>
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">MACD Hist</div>
            <div class="font-bold tabular-nums mt-0.5 ${tech.macdHist >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${tech.macdHist >= 0 ? '+' : ''}${fmt(tech.macdHist, 2)}</div>
          </div>
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">CLV% (Close Loc)</div>
            <div class="font-bold txt-primary tabular-nums mt-0.5">${fmt(tech.clv, 0, '', '%')}</div>
          </div>
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">ATR(14) / Exp</div>
            <div class="font-bold txt-primary tabular-nums mt-0.5">${fmt(tech.atrPct, 2, '', '%')} (${fmt(tech.rangeExpansion, 2)}x)</div>
          </div>
          <div class="inner-panel rounded-xl px-2.5 py-2">
            <div class="text-[10px] txt-muted uppercase">30D VAL / POC / VAH</div>
            <div class="font-bold txt-primary tabular-nums mt-0.5">${esc(prefix)}${fmt(tech.val, 1)} / ${fmt(tech.poc, 1)} / ${fmt(tech.vah, 1)}</div>
          </div>
        </div>
      ` : ''}
      ${buildTabMacroBlock(tabKey, esc)}
    `;
  }

  // Wrap existing tab card renderers so every market tab automatically receives live institutional quant telemetry
  function wrapRenderer(fnName, tabKey, assetsVarGetter, prefix) {
    const orig = window[fnName];
    if (typeof orig !== 'function') return;
    window[fnName] = function (key) {
      orig.apply(this, arguments);
      const assets = assetsVarGetter();
      const d = assets?.[key];
      const rawQ = findQuote(tabKey, key);
      const candles = d?.candles || rawQ?.candles;
      renderTabQuantPanel(tabKey, key, candles, prefix);
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    wrapRenderer('renderUSCard', 'us', () => (typeof US_ASSETS !== 'undefined' ? US_ASSETS : {}), '$');
    wrapRenderer('renderIndiaCard', 'india', () => (typeof INDIA_ASSETS !== 'undefined' ? INDIA_ASSETS : {}), '₹');
    wrapRenderer('renderCommoditiesCard', 'commodities', () => (typeof COMMODITIES_ASSETS !== 'undefined' ? COMMODITIES_ASSETS : {}), '$');
    wrapRenderer('renderCryptoCard', 'crypto', () => (typeof CRYPTO_ASSETS !== 'undefined' ? CRYPTO_ASSETS : {}), '$');
  });
})();
