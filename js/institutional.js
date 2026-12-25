// DailyDigest — Institutional Multi-Asset Research Desk (Zero static filler; 100% live-computed from digest.json)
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
    return val > 0 ? 'text-emerald-400' : 'text-rose-400';
  }

  function corrCellStyle(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) {
      return 'background: rgba(148,163,184,0.06); color: var(--text-muted);';
    }
    const abs = Math.min(1, Math.abs(val));
    if (val >= 0.30) return `background: rgba(16,185,129,${(0.10 + abs * 0.30).toFixed(2)}); color: #34d399;`;
    if (val <= -0.30) return `background: rgba(244,63,94,${(0.10 + abs * 0.30).toFixed(2)}); color: #fb7185;`;
    return 'background: rgba(148,163,184,0.08); color: var(--text-secondary);';
  }

  function buildCorrelationMatrix() {
    const M = window.DailyDigestMetrics;
    if (!M || typeof M.computeCrossAssetCorrelations !== 'function') return null;
    const seriesMap = {};
    [
      ['SPY', findQuote('us', 'SPY')?.candles],
      ['10Y UST', findQuote('us', 'TNX10Y')?.candles],
      ['GOLD', findQuote('commodities', 'GOLD')?.candles],
      ['DXY', findQuote('us', 'DXY')?.candles],
      ['BTC', findQuote('crypto', 'BTC')?.candles],
      ['NIFTY', findQuote('india', 'NIFTYBEES')?.candles]
    ].forEach(([label, candles]) => {
      if (Array.isArray(candles) && candles.length >= 12) seriesMap[label] = candles;
    });
    return M.computeCrossAssetCorrelations(seriesMap, 30);
  }

  function buildScannerRows() {
    const M = window.DailyDigestMetrics;
    if (!M || typeof M.computeTechnicalSuite !== 'function') return [];
    const targets = [
      { tab: 'us', key: 'SPY', label: 'SPY', name: 'SPDR S&P 500 ETF', q: findQuote('us', 'SPY'), prefix: '$' },
      { tab: 'us', key: 'QQQ', label: 'QQQ', name: 'Invesco QQQ Trust', q: findQuote('us', 'QQQ'), prefix: '$' },
      { tab: 'us', key: 'IWM', label: 'IWM', name: 'Russell 2000 ETF', q: findQuote('us', 'IWM'), prefix: '$' },
      { tab: 'india', key: 'NIFTYBEES', label: 'NIFTYBEES', name: 'Nifty 50 BeES', q: findQuote('india', 'NIFTYBEES'), prefix: '₹' },
      { tab: 'commodities', key: 'GOLD', label: 'GOLD', name: 'COMEX Gold Futures', q: findQuote('commodities', 'GOLD'), prefix: '$' },
      { tab: 'commodities', key: 'WTI', label: 'WTI', name: 'NYMEX Crude Oil', q: findQuote('commodities', 'WTI'), prefix: '$' },
      { tab: 'commodities', key: 'COPPER', label: 'COPPER', name: 'COMEX High Grade Copper', q: findQuote('commodities', 'COPPER'), prefix: '$' },
      { tab: 'crypto', key: 'BTC', label: 'BTC', name: 'Bitcoin Spot', q: findQuote('crypto', 'BTC'), prefix: '$' }
    ];
    return targets
      .map((t) => {
        if (!t.q || !Array.isArray(t.q.candles) || t.q.candles.length < 5) return null;
        const tech = M.computeTechnicalSuite(t.q.candles);
        if (!tech) return null;
        return { ...t, tech, changePct: t.q.changePct };
      })
      .filter(Boolean);
  }

  function renderYieldSlopeSvg(y2, y10) {
    if (y2 === null || y10 === null) return '';
    const minY = Math.min(y2, y10) - 0.5;
    const maxY = Math.max(y2, y10) + 0.5;
    const span = Math.max(0.5, maxY - minY);
    const mapY = (v) => 66 - ((v - minY) / span) * 46;
    const p2 = mapY(y2);
    const p10 = mapY(y10);
    const isNormal = y10 >= y2;
    const stroke = isNormal ? '#10b981' : '#f43f5e';
    return `
      <svg viewBox="0 0 220 84" class="w-full h-20" aria-label="2Y to 10Y Treasury Slope">
        <line x1="24" y1="68" x2="196" y2="68" stroke="currentColor" stroke-opacity="0.14" stroke-width="1" />
        <path d="M 38 ${p2.toFixed(1)} Q 110 ${((p2 + p10) / 2).toFixed(1)} 182 ${p10.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round" />
        <circle cx="38" cy="${p2.toFixed(1)}" r="4" fill="${stroke}" />
        <circle cx="182" cy="${p10.toFixed(1)}" r="4" fill="${stroke}" />
        <text x="38" y="${(p2 - 8).toFixed(1)}" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">${y2.toFixed(2)}%</text>
        <text x="182" y="${(p10 - 8).toFixed(1)}" text-anchor="middle" fill="currentColor" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">${y10.toFixed(2)}%</text>
        <text x="38" y="80" text-anchor="middle" fill="currentColor" fill-opacity="0.55" font-family="JetBrains Mono, monospace" font-size="9.5">2Y UST</text>
        <text x="182" y="80" text-anchor="middle" fill="currentColor" fill-opacity="0.55" font-family="JetBrains Mono, monospace" font-size="9.5">10Y UST</text>
      </svg>
    `;
  }

  function collectLiveHeadlines() {
    const d = getDigest();
    const n = d.news || {};
    const buckets = [
      ...(Array.isArray(n.world) ? n.world : []),
      ...(Array.isArray(n.us) ? n.us : []),
      ...(Array.isArray(n.india) ? n.india : [])
    ];
    return buckets.slice(0, 6);
  }

  function renderWallStreetDesk() {
    const container = document.getElementById('desk-root');
    if (!container) return;

    const M = window.DailyDigestMetrics;
    const esc = M ? M.escapeHtml : (s) => String(s ?? '');
    const safeUrl = M ? M.safeHttpUrl : (u) => u;

    const spy = findQuote('us', 'SPY');
    const qqq = findQuote('us', 'QQQ');
    const iwm = findQuote('us', 'IWM');
    const vix = findQuote('us', 'VIX');
    const tnx10y = findQuote('us', 'TNX10Y');
    const y2y = findQuote('us', 'YIELD2Y');
    const dxy = findQuote('us', 'DXY');
    const hyg = findQuote('us', 'HYG');
    const eurusd = findQuote('us', 'EURUSD');
    const usdinr = findQuote('india', 'USDINR');
    const indiaVix = findQuote('india', 'INDIAVIX');
    const gold = findQuote('commodities', 'GOLD');
    const silver = findQuote('commodities', 'SILVER');
    const copper = findQuote('commodities', 'COPPER');
    const wti = findQuote('commodities', 'WTI');
    const brent = findQuote('commodities', 'BRENT');
    const natgas = findQuote('commodities', 'NATGAS');

    const y10 = tnx10y?.price ?? null;
    const y2 = y2y?.price ?? null;
    const slope2s10sBps = (y10 !== null && y2 !== null) ? Math.round((y10 - y2) * 100) : null;
    const goldSilverRatio = (gold?.price && silver?.price) ? (gold.price / silver.price) : null;
    const copperGoldRatio = (copper?.price && gold?.price) ? ((copper.price * 1000) / gold.price) : null;
    const brentWtiSpread = (brent?.price && wti?.price) ? (brent.price - wti.price) : null;
    const smallVsLargeSpread = (iwm?.changePct !== undefined && spy?.changePct !== undefined)
      ? (iwm.changePct - spy.changePct) : null;
    const techVsBroadSpread = (qqq?.changePct !== undefined && spy?.changePct !== undefined)
      ? (qqq.changePct - spy.changePct) : null;

    const corr = buildCorrelationMatrix();
    const scannerRows = buildScannerRows();
    const headlines = collectLiveHeadlines();
    const lunar = M && typeof M.computeLunarCycle === 'function' ? M.computeLunarCycle() : null;
    const panchang = M && typeof M.computePanchang === 'function' ? M.computePanchang(new Date()) : null;

    const spyTnxCorr = corr?.matrix?.['SPY']?.['10Y UST'];
    const curveMemo = slope2s10sBps !== null
      ? `The 2s10s sovereign curve sits at ${slope2s10sBps > 0 ? '+' : ''}${slope2s10sBps} bps (2Y ${fmt(y2, 2, '', '%')}, 10Y ${fmt(y10, 2, '', '%')}), signaling ${slope2s10sBps >= 0 ? 'a positively sloped curve with easing front-end pressure' : 'continued front-end policy tightness'}.`
      : 'Sovereign yield curve telemetry awaiting live feed.';
    const volMemo = vix?.price !== undefined
      ? `CBOE VIX prints ${fmt(vix.price, 2)} (${vix.price < 18 ? 'low-vol positive-gamma carry regime' : (vix.price < 25 ? 'elevated hedging demand' : 'stressed negative-gamma regime')}) while India VIX holds ${fmt(indiaVix?.price, 2)}.`
      : '';
    const corrMemo = (typeof spyTnxCorr === 'number')
      ? `Rolling 30D SPY–10Y correlation is ${spyTnxCorr.toFixed(2)} (${spyTnxCorr < -0.2 ? 'classic risk-off bond hedge active' : (spyTnxCorr > 0.2 ? 'rate-driven equity regime—higher yields pressure multiples' : 'decoupled rates/equity regime')}).`
      : '';

    container.innerHTML = `
      <!-- TOP INSTITUTIONAL TELEMETRY BAR -->
      <section class="terminal-card rounded-xl p-4 border border-slate-800/80">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b divider-line">
          <div>
            <div class="flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest txt-muted">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>INSTITUTIONAL MULTI-ASSET RESEARCH DESK</span>
              <span>•</span>
              <span>LIVE TELEMETRY</span>
            </div>
            <h2 class="text-lg sm:text-xl font-bold txt-primary tracking-tight mt-1">Cross-Asset Macro, Positioning &amp; Quant Matrix</h2>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div class="inner-panel rounded-lg px-3 py-1.5">
              <div class="text-[10px] font-mono uppercase txt-muted">10Y UST</div>
              <div class="text-sm font-mono font-bold txt-primary tabular-nums">${fmt(y10, 2, '', '%')}</div>
            </div>
            <div class="inner-panel rounded-lg px-3 py-1.5">
              <div class="text-[10px] font-mono uppercase txt-muted">2s10s Slope</div>
              <div class="text-sm font-mono font-bold tabular-nums ${slope2s10sBps !== null && slope2s10sBps >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${slope2s10sBps !== null ? `${slope2s10sBps > 0 ? '+' : ''}${slope2s10sBps} bps` : '—'}</div>
            </div>
            <div class="inner-panel rounded-lg px-3 py-1.5">
              <div class="text-[10px] font-mono uppercase txt-muted">DXY / INR</div>
              <div class="text-sm font-mono font-bold txt-primary tabular-nums">${fmt(dxy?.price, 2)} / ${fmt(usdinr?.price, 2, '₹')}</div>
            </div>
            <div class="inner-panel rounded-lg px-3 py-1.5">
              <div class="text-[10px] font-mono uppercase txt-muted">VIX / IVIX</div>
              <div class="text-sm font-mono font-bold txt-primary tabular-nums">${fmt(vix?.price, 2)} / ${fmt(indiaVix?.price, 2)}</div>
            </div>
            <div class="inner-panel rounded-lg px-3 py-1.5">
              <div class="text-[10px] font-mono uppercase txt-muted">Au / Ag Ratio</div>
              <div class="text-sm font-mono font-bold txt-primary tabular-nums">${fmt(goldSilverRatio, 1, '', 'x')}</div>
            </div>
          </div>
        </div>

        <!-- LIVE SYNTHESIZED MORNING RESEARCH NOTE -->
        <div class="pt-3 grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div class="lg:col-span-2 space-y-1.5">
            <div class="text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">Desk Synthesis (Computed from Live Snapshot)</div>
            <p class="text-xs sm:text-sm txt-secondary leading-relaxed">${esc(curveMemo)} ${esc(volMemo)} ${esc(corrMemo)}</p>
          </div>
          <div class="inner-panel rounded-lg p-2.5">
            <div class="flex items-center justify-between text-[10px] font-mono uppercase txt-muted mb-1">
              <span>Sovereign Curve (2Y → 10Y)</span>
              <span>${slope2s10sBps !== null ? (slope2s10sBps >= 0 ? 'Positive Slope' : 'Inverted') : ''}</span>
            </div>
            ${renderYieldSlopeSvg(y2, y10)}
          </div>
        </div>
      </section>

      <!-- MACRO, FX, COMMODITIES & BREADTH GRID -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <!-- RATES, FX & CREDIT -->
        <article class="terminal-card rounded-xl p-4 space-y-2.5">
          <div class="flex items-center justify-between border-b divider-line pb-2">
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">Rates, FX &amp; Credit</h3>
            <span class="text-[10px] font-mono txt-muted">MACRO</span>
          </div>
          <div class="divide-y divide-slate-800/40 text-xs font-mono">
            <div class="py-1.5 flex justify-between"><span>US 10Y Yield (^TNX)</span><span class="tabular-nums font-semibold txt-primary">${fmt(y10, 2, '', '%')} <span class="${chgClass(tnx10y?.changePct)}">(${fmt(tnx10y?.changePct, 2, tnx10y?.changePct > 0 ? '+' : '', '%')})</span></span></div>
            <div class="py-1.5 flex justify-between"><span>US 2Y Futures (2YY=F)</span><span class="tabular-nums font-semibold txt-primary">${fmt(y2, 2, '', '%')}</span></div>
            <div class="py-1.5 flex justify-between"><span>U.S. Dollar Index (DXY)</span><span class="tabular-nums font-semibold txt-primary">${fmt(dxy?.price, 2)} <span class="${chgClass(dxy?.changePct)}">(${fmt(dxy?.changePct, 2, dxy?.changePct > 0 ? '+' : '', '%')})</span></span></div>
            <div class="py-1.5 flex justify-between"><span>EUR / USD</span><span class="tabular-nums font-semibold txt-primary">${fmt(eurusd?.price, 4)} <span class="${chgClass(eurusd?.changePct)}">(${fmt(eurusd?.changePct, 2, eurusd?.changePct > 0 ? '+' : '', '%')})</span></span></div>
            <div class="py-1.5 flex justify-between"><span>USD / INR Spot</span><span class="tabular-nums font-semibold txt-primary">${fmt(usdinr?.price, 2, '₹')}</span></div>
            <div class="py-1.5 flex justify-between"><span>HYG High-Yield Credit</span><span class="tabular-nums font-semibold txt-primary">${fmt(hyg?.price, 2, '$')} <span class="${chgClass(hyg?.changePct)}">(${fmt(hyg?.changePct, 2, hyg?.changePct > 0 ? '+' : '', '%')})</span></span></div>
          </div>
        </article>

        <!-- COMMODITIES & HARD ASSETS -->
        <article class="terminal-card rounded-xl p-4 space-y-2.5">
          <div class="flex items-center justify-between border-b divider-line pb-2">
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">Commodities &amp; Ratios</h3>
            <span class="text-[10px] font-mono txt-muted">HARD ASSETS</span>
          </div>
          <div class="divide-y divide-slate-800/40 text-xs font-mono">
            <div class="py-1.5 flex justify-between"><span>Gold (GC=F)</span><span class="tabular-nums font-semibold txt-primary">${fmt(gold?.price, 2, '$')} <span class="${chgClass(gold?.changePct)}">(${fmt(gold?.changePct, 2, gold?.changePct > 0 ? '+' : '', '%')})</span></span></div>
            <div class="py-1.5 flex justify-between"><span>Silver (SI=F)</span><span class="tabular-nums font-semibold txt-primary">${fmt(silver?.price, 2, '$')} <span class="${chgClass(silver?.changePct)}">(${fmt(silver?.changePct, 2, silver?.changePct > 0 ? '+' : '', '%')})</span></span></div>
            <div class="py-1.5 flex justify-between"><span>Gold / Silver Ratio</span><span class="tabular-nums font-semibold txt-primary">${fmt(goldSilverRatio, 2, '', 'x')}</span></div>
            <div class="py-1.5 flex justify-between"><span>WTI / Brent Crude</span><span class="tabular-nums font-semibold txt-primary">${fmt(wti?.price, 2, '$')} / ${fmt(brent?.price, 2, '$')}</span></div>
            <div class="py-1.5 flex justify-between"><span>Brent–WTI Spread</span><span class="tabular-nums font-semibold txt-primary">${fmt(brentWtiSpread, 2, '$')}</span></div>
            <div class="py-1.5 flex justify-between"><span>Copper / Gold (×1000)</span><span class="tabular-nums font-semibold txt-primary">${fmt(copperGoldRatio, 2)} <span class="txt-muted">(NatGas ${fmt(natgas?.price, 2, '$')})</span></span></div>
          </div>
        </article>

        <!-- FACTOR SPREADS & CYCLICAL OVERLAY -->
        <article class="terminal-card rounded-xl p-4 space-y-2.5">
          <div class="flex items-center justify-between border-b divider-line pb-2">
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">Factor Spreads &amp; Cycles</h3>
            <span class="text-[10px] font-mono txt-muted">STRUCTURE</span>
          </div>
          <div class="divide-y divide-slate-800/40 text-xs font-mono">
            <div class="py-1.5 flex justify-between"><span>Small vs Large (IWM − SPY)</span><span class="tabular-nums font-semibold ${chgClass(smallVsLargeSpread)}">${fmt(smallVsLargeSpread, 2, smallVsLargeSpread > 0 ? '+' : '', '%')}</span></div>
            <div class="py-1.5 flex justify-between"><span>Nasdaq vs S&amp;P (QQQ − SPY)</span><span class="tabular-nums font-semibold ${chgClass(techVsBroadSpread)}">${fmt(techVsBroadSpread, 2, techVsBroadSpread > 0 ? '+' : '', '%')}</span></div>
            <div class="py-1.5 flex justify-between"><span>CBOE VIX Regime</span><span class="tabular-nums font-semibold txt-primary">${fmt(vix?.price, 2)}</span></div>
            <div class="py-1.5 flex justify-between"><span>India VIX Regime</span><span class="tabular-nums font-semibold txt-primary">${fmt(indiaVix?.price, 2)}</span></div>
            <div class="py-1.5 flex justify-between"><span>Synodic Lunar Phase</span><span class="tabular-nums font-semibold text-amber-400">${lunar ? `${esc(lunar.phaseName)} (${lunar.illuminationPct}%)` : '—'}</span></div>
            <div class="py-1.5 flex justify-between"><span>Vedic Panchang</span><span class="tabular-nums font-semibold txt-secondary">${panchang ? `${esc(panchang.tithi)} • ${esc(panchang.nakshatra)}` : '—'}</span></div>
          </div>
        </article>
      </div>

      <!-- MULTI-ASSET QUANT TECHNICAL SCANNER (CLICK ROW TO INSPECT) -->
      <article class="terminal-card rounded-xl p-4 space-y-2.5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b divider-line pb-2">
          <div>
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">Multi-Asset Quantitative Technical Scanner</h3>
            <p class="text-xs txt-muted">Computed from 90-day OHLC candles • Click any row to open full chart &amp; scenario analysis</p>
          </div>
          <span class="text-[11px] font-mono txt-muted">EMA 9/20/50 • RSI(14) • MACD • CLV% • ATR(14) • 30D VALUE AREA</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr class="border-b divider-line txt-muted uppercase text-[10.5px]">
                <th class="py-2 pr-3">Ticker</th>
                <th class="py-2 px-2 text-right">Spot</th>
                <th class="py-2 px-2 text-right">Chg%</th>
                <th class="py-2 px-2">Trend Alignment</th>
                <th class="py-2 px-2 text-right">RSI(14)</th>
                <th class="py-2 px-2 text-right">MACD</th>
                <th class="py-2 px-2 text-right">CLV%</th>
                <th class="py-2 px-2 text-right">ATR(14)</th>
                <th class="py-2 pl-3 text-right">VAL / POC / VAH</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/40">
              ${scannerRows.map((r) => {
                const t = r.tech;
                const trendCls = t.trendRegime.includes('BULLISH') || t.trendRegime.includes('UPWARD')
                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                  : (t.trendRegime.includes('BEARISH') || t.trendRegime.includes('DOWNWARD')
                    ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                    : 'text-amber-400 bg-amber-500/10 border-amber-500/30');
                return `
                  <tr data-jump-tab="${esc(r.tab)}" data-jump-key="${esc(r.key)}" class="hover:bg-white/[0.04] cursor-pointer transition-colors">
                    <td class="py-2 pr-3 font-bold txt-primary">${esc(r.label)} <span class="font-normal txt-muted text-[11px]">${esc(r.name)}</span></td>
                    <td class="py-2 px-2 text-right tabular-nums txt-primary">${esc(r.prefix)}${fmt(t.price, 2)}</td>
                    <td class="py-2 px-2 text-right tabular-nums ${chgClass(r.changePct)}">${fmt(r.changePct, 2, r.changePct > 0 ? '+' : '', '%')}</td>
                    <td class="py-2 px-2"><span class="px-2 py-0.5 rounded text-[10px] border ${trendCls}">${esc(t.trendRegime)}</span></td>
                    <td class="py-2 px-2 text-right tabular-nums ${t.rsi14 >= 70 ? 'text-rose-400' : (t.rsi14 <= 30 ? 'text-emerald-400' : 'txt-secondary')}">${fmt(t.rsi14, 1)}</td>
                    <td class="py-2 px-2 text-right tabular-nums ${t.macdHist >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${t.macdHist >= 0 ? '+' : ''}${fmt(t.macdHist, 2)}</td>
                    <td class="py-2 px-2 text-right tabular-nums txt-secondary">${fmt(t.clv, 0, '', '%')}</td>
                    <td class="py-2 px-2 text-right tabular-nums txt-muted">${fmt(t.atrPct, 2, '', '%')}</td>
                    <td class="py-2 pl-3 text-right tabular-nums txt-secondary">${esc(r.prefix)}${fmt(t.val, 1)} / <span class="text-amber-400 font-bold">${esc(r.prefix)}${fmt(t.poc, 1)}</span> / ${esc(r.prefix)}${fmt(t.vah, 1)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </article>

      <!-- 30D CROSS-ASSET CORRELATION MATRIX + LIVE CATALYST WIRE -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <article class="terminal-card rounded-xl p-4 space-y-2.5">
          <div class="flex items-center justify-between border-b divider-line pb-2">
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">30-Day Rolling Cross-Asset Correlation</h3>
            <span class="text-[10px] font-mono txt-muted">PEARSON (DAILY RETURNS)</span>
          </div>
          ${corr && corr.keys.length ? `
            <div class="overflow-x-auto">
              <table class="w-full text-center border-collapse text-xs font-mono">
                <thead>
                  <tr class="txt-muted text-[10.5px]">
                    <th class="py-1.5 text-left pr-2">Asset</th>
                    ${corr.keys.map((k) => `<th class="py-1.5 px-1.5">${esc(k)}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${corr.keys.map((k1) => `
                    <tr>
                      <td class="py-1.5 text-left pr-2 font-bold txt-primary">${esc(k1)}</td>
                      ${corr.keys.map((k2) => {
                        const v = corr.matrix[k1][k2];
                        return `<td class="py-1.5 px-1.5 rounded tabular-nums font-semibold" style="${corrCellStyle(v)}">${v !== null && v !== undefined ? v.toFixed(2) : '—'}</td>`;
                      }).join('')}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="text-xs txt-muted">Awaiting 90-day candle history...</p>'}
        </article>

        <article class="terminal-card rounded-xl p-4 space-y-2.5">
          <div class="flex items-center justify-between border-b divider-line pb-2">
            <h3 class="text-sm font-bold txt-primary uppercase tracking-wide">Policy, Geopolitics &amp; Macro Wire</h3>
            <span class="text-[10px] font-mono txt-muted">LIVE RSS</span>
          </div>
          <div class="divide-y divide-slate-800/40">
            ${headlines.length ? headlines.map((item) => `
              <a href="${esc(safeUrl(item.link || '#'))}" target="_blank" rel="noopener noreferrer" class="block py-2 hover:bg-white/[0.02] transition-colors">
                <div class="flex items-center justify-between gap-2 text-[10.5px] font-mono txt-muted">
                  <span class="uppercase">${esc(item.source || 'Wire')}</span>
                  <span>${esc(item.topic || 'MACRO')}</span>
                </div>
                <div class="text-xs sm:text-sm font-medium txt-primary mt-0.5 leading-snug">${esc(item.title || '')}</div>
              </a>
            `).join('') : '<p class="text-xs txt-muted py-2">No live headlines loaded.</p>'}
          </div>
        </article>
      </div>
    `;

    container.querySelectorAll('[data-jump-tab]').forEach((row) => {
      row.addEventListener('click', () => {
        const tab = row.getAttribute('data-jump-tab');
        const key = row.getAttribute('data-jump-key');
        if (tab && key && typeof activeTickers === 'object') {
          activeTickers[tab] = key;
          if (typeof setActiveTab === 'function') setActiveTab(tab);
        }
      });
    });
  }

  window.renderWallStreetDesk = renderWallStreetDesk;
})();
