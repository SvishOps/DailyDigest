// DailyDigest v2.0.0 — Forecast & Risk Sub-View Renderer (js/forecast-panel.js)
(function () {
  'use strict';

  const esc = (s) => (window.DailyDigestMetrics ? window.DailyDigestMetrics.escapeHtml(s) : String(s ?? ''));

  function fmt(v, dec = 2, prefix = '', suffix = '') {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    return `${prefix}${Number(v).toFixed(dec)}${suffix}`;
  }

  function fmtPct(decVal, dec = 2, signed = false) {
    if (decVal === null || decVal === undefined || !Number.isFinite(Number(decVal))) return '—';
    const p = Number(decVal) * 100;
    return `${signed && p > 0 ? '+' : ''}${p.toFixed(dec)}%`;
  }

  function renderForecastConeSvg(candles, bands, spot, currency) {
    if (!bands || !bands.d1 || !(spot > 0)) {
      return '<div class="p-6 text-center text-xs font-mono txt-muted">Insufficient volatility history to render forecast cone.</div>';
    }
    const hist = Array.isArray(candles) ? candles.slice(-30).map((c) => Number(c.close)).filter((v) => Number.isFinite(v) && v > 0) : [spot];
    if (!hist.length) hist.push(spot);

    const pts = [
      { label: 'Now', x: 0, low95: spot, low68: spot, mid: spot, high68: spot, high95: spot },
      { label: `${bands.d1.horizonDays}D`, x: 1, low95: bands.d1.low95, low68: bands.d1.low68, mid: bands.d1.mid50, high68: bands.d1.high68, high95: bands.d1.high95 },
      bands.w1 ? { label: `${bands.w1.horizonDays}D`, x: 2, low95: bands.w1.low95, low68: bands.w1.low68, mid: bands.w1.mid50, high68: bands.w1.high68, high95: bands.w1.high95 } : null,
      bands.m1 ? { label: `${bands.m1.horizonDays}D`, x: 3, low95: bands.m1.low95, low68: bands.m1.low68, mid: bands.m1.mid50, high68: bands.m1.high68, high95: bands.m1.high95 } : null,
      bands.q1 ? { label: `${bands.q1.horizonDays}D`, x: 4, low95: bands.q1.low95, low68: bands.q1.low68, mid: bands.q1.mid50, high68: bands.q1.high68, high95: bands.q1.high95 } : null
    ].filter(Boolean);

    const allVals = hist.concat(pts.flatMap((p) => [p.low95, p.high95]));
    const minV = Math.min(...allVals) * 0.985;
    const maxV = Math.max(...allVals) * 1.015;
    const span = Math.max(1e-6, maxV - minV);

    const W = 720, H = 230, padL = 56, padR = 56, padT = 18, padB = 28;
    const histW = (W - padL - padR) * 0.48;
    const coneW = (W - padL - padR) * 0.52;
    const xNow = padL + histW;
    const yMap = (v) => padT + ((maxV - v) / span) * (H - padT - padB);
    const xHist = (i) => padL + (hist.length > 1 ? (i / (hist.length - 1)) * histW : histW);
    const xCone = (i) => xNow + (i / (pts.length - 1)) * coneW;

    const histPath = hist.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xHist(i).toFixed(1)} ${yMap(v).toFixed(1)}`).join(' ');
    const areaPath = (loKey, hiKey) => {
      const top = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xCone(i).toFixed(1)} ${yMap(p[hiKey]).toFixed(1)}`).join(' ');
      const bot = pts.slice().reverse().map((p, i) => `L ${xCone(pts.length - 1 - i).toFixed(1)} ${yMap(p[loKey]).toFixed(1)}`).join(' ');
      return `${top} ${bot} Z`;
    };
    const midPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xCone(i).toFixed(1)} ${yMap(p.mid).toFixed(1)}`).join(' ');
    const lastPt = pts[pts.length - 1];
    const fmtPx = (v) => `${currency}${v >= 1000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v < 10 ? 3 : 2)}`;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const val = maxV - f * span;
      const y = yMap(val);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="currentColor" stroke-opacity="0.09" stroke-dasharray="3 3" />
              <text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="currentColor" fill-opacity="0.55" font-size="9.5" font-family="JetBrains Mono, monospace">${fmtPx(val)}</text>`;
    }).join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" aria-label="Multi-horizon quantile forecast cone">
        ${gridLines}
        <line x1="${xNow}" y1="${padT}" x2="${xNow}" y2="${H - padB}" stroke="currentColor" stroke-opacity="0.25" stroke-dasharray="4 3" />
        <path d="${areaPath('low95', 'high95')}" fill="#f59e0b" fill-opacity="0.14" stroke="#f59e0b" stroke-opacity="0.4" stroke-width="1" />
        <path d="${areaPath('low68', 'high68')}" fill="#10b981" fill-opacity="0.22" stroke="#10b981" stroke-opacity="0.65" stroke-width="1.2" />
        <path d="${histPath}" fill="none" stroke="currentColor" stroke-opacity="0.85" stroke-width="2" stroke-linejoin="round" />
        <path d="${midPath}" fill="none" stroke="#10b981" stroke-width="2" stroke-dasharray="5 3" />
        <circle cx="${xNow}" cy="${yMap(spot).toFixed(1)}" r="4" fill="#10b981" />
        ${pts.map((p, i) => `<text x="${xCone(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="currentColor" fill-opacity="0.65" font-size="10" font-family="JetBrains Mono, monospace">${esc(p.label)}</text>`).join('')}
        <text x="${padL}" y="${H - 8}" text-anchor="start" fill="currentColor" fill-opacity="0.45" font-size="9.5" font-family="JetBrains Mono, monospace">−${hist.length}D</text>
        <text x="${W - padR + 5}" y="${(yMap(lastPt.high95) + 3).toFixed(1)}" fill="#f59e0b" font-size="9" font-family="JetBrains Mono, monospace">${fmtPx(lastPt.high95)}</text>
        <text x="${W - padR + 5}" y="${(yMap(lastPt.high68) + 3).toFixed(1)}" fill="#10b981" font-size="9" font-family="JetBrains Mono, monospace">${fmtPx(lastPt.high68)}</text>
        <text x="${W - padR + 5}" y="${(yMap(lastPt.low68) + 3).toFixed(1)}" fill="#10b981" font-size="9" font-family="JetBrains Mono, monospace">${fmtPx(lastPt.low68)}</text>
        <text x="${W - padR + 5}" y="${(yMap(lastPt.low95) + 3).toFixed(1)}" fill="#f59e0b" font-size="9" font-family="JetBrains Mono, monospace">${fmtPx(lastPt.low95)}</text>
      </svg>
    `;
  }

  function renderForecastPanel(containerId, marketKey, assetKey) {
    const host = document.getElementById(containerId);
    if (!host) return;
    const digest = window.__digestData || {};
    const q = marketKey === 'crypto' ? digest.crypto?.assets?.[assetKey] : digest[marketKey]?.[assetKey];
    if (!q || !Number.isFinite(q.price)) {
      host.innerHTML = '<div class="p-6 text-center text-sm font-mono txt-muted">Awaiting live snapshot for Forecast &amp; Risk view...</div>';
      return;
    }

    const currency = marketKey === 'india' ? '₹' : '$';
    const dec = q.price < 10 ? 4 : 2;
    const vol = q.vol || {};
    const vd = q.volDiagnostics || {};
    const b = q.bands || {};
    const t = q.tech || {};
    const fb = q.factorBeta || null;
    const rp = q.regimeProbabilities || {};
    const bt = digest.backtestSummary || null;
    const sc = digest.scorecard || null;
    const corr = digest.correlations || null;

    const srcBadgeMap = {
      direct_iv_har_rv: 'Direct IV + HAR-RV',
      direct_iv: 'Direct IV',
      factor_decomposed: 'Factor-Decomposed (β × Mkt IV + Idio)',
      realized_blend: 'Realized YZ(20) + EWMA(0.94)'
    };
    const volSourceLabel = srcBadgeMap[vol.source] || vol.source || 'Unavailable';
    const skillCls = rp.skillActive
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35';

    const horizonRows = [
      ['d1', b.d1], ['w1', b.w1], ['m1', b.m1], ['q1', b.q1]
    ].filter(([, x]) => Boolean(x)).map(([, x]) => `
      <tr class="border-t divider-line">
        <td class="py-1.5 font-bold txt-primary">${x.horizonDays}D</td>
        <td class="py-1.5 text-rose-600 dark:text-rose-400 tabular-nums">${fmt(x.low95, dec, currency)}</td>
        <td class="py-1.5 text-emerald-700 dark:text-emerald-400 tabular-nums">${fmt(x.low68, dec, currency)}</td>
        <td class="py-1.5 txt-primary tabular-nums">${fmt(x.mid50, dec, currency)}</td>
        <td class="py-1.5 text-emerald-700 dark:text-emerald-400 tabular-nums">${fmt(x.high68, dec, currency)}</td>
        <td class="py-1.5 text-amber-700 dark:text-amber-300 tabular-nums">${fmt(x.high95, dec, currency)}</td>
        <td class="py-1.5 text-rose-600 dark:text-rose-400 tabular-nums">${fmtPct(x.var95Pct, 2)}</td>
        <td class="py-1.5 text-rose-700 dark:text-rose-300 tabular-nums">${fmtPct(x.es95Pct, 2)}</td>
        <td class="py-1.5 txt-muted uppercase">${esc(x.method)}</td>
      </tr>
    `).join('');

    const profMode = t.profileMode === 'tpo' ? 'TPO (No Vol)' : 'Volume Profile';
    const pocVal = t.profileMode === 'tpo' ? t.tpoPoc : t.poc;
    const valVal = t.profileMode === 'tpo' ? t.tpoVal : t.val;
    const vahVal = t.profileMode === 'tpo' ? t.tpoVah : t.vah;
    const r252 = t.risk252 || {};

    let corrHtml = '';
    if (corr && Array.isArray(corr.keys) && corr.keys.length >= 2) {
      const cellCls = (v) => {
        if (v === null || v === undefined) return 'txt-muted';
        if (v >= 0.5) return 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300';
        if (v <= -0.3) return 'bg-rose-500/20 text-rose-700 dark:text-rose-300';
        return 'txt-secondary';
      };
      corrHtml = `
        <div class="inner-panel rounded-xl p-3 space-y-2 overflow-x-auto">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span class="uppercase font-bold txt-muted">Ledoit-Wolf Shrinkage Corr (${corr.windowDays}D UTC-Aligned Log Returns)</span>
            <span class="txt-muted">nEff: <strong class="txt-primary">${corr.nEff}</strong>${corr.lowSample ? ' (LOW)' : ''} • δ=${fmt(corr.shrinkageDelta, 2)} • AR₁=${fmtPct(corr.absorptionRatio1, 1)} • AR₂=${fmtPct(corr.absorptionRatio2, 1)}</span>
          </div>
          <table class="w-full text-[11.5px] font-mono tabular-nums text-center">
            <thead><tr class="txt-muted"><th class="text-left py-1"></th>${corr.keys.map((k) => `<th class="py-1 px-1">${esc(k)}</th>`).join('')}</tr></thead>
            <tbody>
              ${corr.keys.map((k1) => `
                <tr class="border-t divider-line">
                  <td class="text-left py-1 font-bold txt-primary pr-2">${esc(k1)}</td>
                  ${corr.keys.map((k2) => {
                    const v = corr.matrix?.[k1]?.[k2];
                    return `<td class="py-1 px-1 rounded ${cellCls(v)}">${v !== null && v !== undefined ? v.toFixed(2) : '—'}</td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="space-y-3 pt-1">
        <!-- Header & Skill Gate Banner -->
        <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl inner-panel text-xs font-mono">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold txt-primary">${esc(assetKey)} FORECAST &amp; RISK</span>
            <span class="px-2 py-0.5 rounded-md border ${skillCls} font-bold">${rp.skillActive ? 'DIRECTION SKILL ACTIVE' : 'DIRECTION: BASE RATE (NO EDGE)'}</span>
            <span class="px-2 py-0.5 rounded-md inner-panel txt-secondary">Vol: ${esc(volSourceLabel)}</span>
          </div>
          <span class="txt-muted">${esc(rp.driverLine || '')}</span>
        </div>

        <!-- Multi-Horizon Quantile Forecast Cone -->
        <div class="inner-panel rounded-xl p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span class="uppercase font-bold txt-muted">Multi-Horizon Quantile Forecast Cone (68% Green • 95% Amber • Strictly &gt; 0)</span>
            <span class="txt-muted">Ann Vol: <strong class="txt-primary">${fmt(vol.vix, 2, '', '%')}</strong> • YZ(20): <strong class="txt-primary">${fmtPct(vol.yz20, 2)}</strong> • EWMA: <strong class="txt-primary">${fmtPct(vol.ewma, 2)}</strong></span>
          </div>
          ${renderForecastConeSvg(q.candles, b, q.price, currency)}
          <div class="overflow-x-auto">
            <table class="w-full text-xs font-mono text-right">
              <thead>
                <tr class="txt-muted uppercase text-[10.5px]">
                  <th class="text-left py-1">Horizon</th><th>Low 95%</th><th>Low 68%</th><th>Median</th><th>High 68%</th><th>High 95%</th><th>VaR 95%</th><th>ES 95%</th><th>Dist</th>
                </tr>
              </thead>
              <tbody>${horizonRows}</tbody>
            </table>
          </div>
        </div>

        <!-- Diagnostics + Technicals + Risk Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-2.5 text-xs font-mono">
          <div class="inner-panel rounded-xl p-3 space-y-1.5">
            <div class="text-[11px] uppercase font-bold txt-muted">Vol Diagnostics &amp; Term Structure</div>
            <div class="flex justify-between"><span>IV Rank / Pct (252D)</span><strong class="txt-primary tabular-nums">${fmtPct(vd.ivRank252, 0)} / ${fmtPct(vd.ivPctRank252, 0)}</strong></div>
            <div class="flex justify-between"><span>Robust z (252D)</span><strong class="txt-primary tabular-nums">${fmt(vd.ivRobustZ252, 2)}</strong></div>
            <div class="flex justify-between"><span>VRP (IV² − RV²)</span><strong class="txt-primary tabular-nums">${vd.vrp !== null && vd.vrp !== undefined ? `${vd.vrp >= 0 ? '+' : ''}${(vd.vrp * 10000).toFixed(0)} var-bps` : '—'}</strong></div>
            <div class="flex justify-between"><span>Vol Spread (IV − YZ20)</span><strong class="txt-primary tabular-nums">${fmtPct(vd.volSpread, 2, true)}</strong></div>
            ${vd.ts2 !== null && vd.ts2 !== undefined ? `<div class="flex justify-between"><span>VIX/VIX3M (TS₂)</span><strong class="tabular-nums ${vd.backwardation ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${fmt(vd.ts2, 2)}${vd.backwardation ? ' BACKWARDATION' : ''}</strong></div>` : ''}
            ${fb ? `<div class="flex justify-between border-t divider-line pt-1"><span>β vs ${esc(fb.benchmark)} (Dn/Up)</span><strong class="txt-primary tabular-nums">${fmt(fb.beta, 2)} (${fmt(fb.downBeta, 2)}/${fmt(fb.upBeta, 2)})</strong></div>
                    <div class="flex justify-between"><span>R² / Idio Vol</span><strong class="txt-primary tabular-nums">${fmt(fb.r2, 2)} / ${fmtPct(fb.sigmaIdio, 1)}</strong></div>` : ''}
          </div>

          <div class="inner-panel rounded-xl p-3 space-y-1.5">
            <div class="flex justify-between items-center"><span class="text-[11px] uppercase font-bold txt-muted">Wilder Technicals &amp; ${esc(profMode)}</span><span class="txt-[10px] txt-secondary">${esc(t.trendRegime || '')}</span></div>
            <div class="flex justify-between"><span>EMA 9 / 20 / 50 / 200</span><strong class="txt-primary tabular-nums">${fmt(t.ema9, 1)} / ${fmt(t.ema20, 1)} / ${fmt(t.ema50, 1)} / ${fmt(t.ema200, 1)}</strong></div>
            <div class="flex justify-between"><span>Wilder RSI(14) / ATR%</span><strong class="txt-primary tabular-nums">${fmt(t.rsi14, 1)} / ${fmtPct(t.atrPct, 2)}</strong></div>
            <div class="flex justify-between"><span>MACD Hist (norm/ATR)</span><strong class="txt-primary tabular-nums">${fmt(t.macdHist, 2)} (${fmt(t.macdHistNorm, 2)})</strong></div>
            <div class="flex justify-between"><span>Reg CLV [−1,+1] / KER(20)</span><strong class="txt-primary tabular-nums">${fmt(t.clv, 2)} / ${fmt(t.ker20, 2)}</strong></div>
            <div class="flex justify-between"><span>TSMOM(21/63/126)</span><strong class="txt-primary tabular-nums">${fmt(t.tsmom21, 2)} / ${fmt(t.tsmom63, 2)} / ${fmt(t.tsmom126, 2)}</strong></div>
            <div class="flex justify-between"><span>VAL / POC / VAH</span><strong class="txt-primary tabular-nums">${fmt(valVal, 1)} / ${fmt(pocVal, 1)} / ${fmt(vahVal, 1)}</strong></div>
            <div class="flex justify-between"><span>S1..S3 / R1..R3</span><strong class="txt-primary tabular-nums">${(q.support || []).map((v) => fmt(v, dec)).join(', ') || '—'} | ${(q.resistance || []).map((v) => fmt(v, dec)).join(', ') || '—'}</strong></div>
          </div>

          <div class="inner-panel rounded-xl p-3 space-y-1.5">
            <div class="text-[11px] uppercase font-bold txt-muted">252D Risk &amp; Validation Scorecard</div>
            <div class="flex justify-between"><span>Sharpe / Sortino</span><strong class="txt-primary tabular-nums">${fmt(r252.sharpe, 2)} / ${fmt(r252.sortino, 2)}</strong></div>
            <div class="flex justify-between"><span>Max DD / Days Since Peak</span><strong class="text-rose-600 dark:text-rose-400 tabular-nums">${fmtPct(r252.maxDrawdown, 1)} (${r252.daysSincePeak ?? '—'}d)</strong></div>
            <div class="flex justify-between"><span>Calmar / Ulcer</span><strong class="txt-primary tabular-nums">${fmt(r252.calmar, 2)} / ${fmt(r252.ulcer, 2)}</strong></div>
            ${bt ? `
              <div class="border-t divider-line pt-1 flex justify-between"><span>CV 1D Dir BSS (p-val)</span><strong class="tabular-nums ${bt.directional1d?.skillActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}">${fmtPct(bt.directional1d?.bss, 2, true)} (${fmt(bt.directional1d?.dmPValue, 3)})</strong></div>
              <div class="flex justify-between"><span>CV 5D Vol BSS / R²</span><strong class="text-emerald-600 dark:text-emerald-400 tabular-nums">${fmtPct(bt.volRegime5d?.bss, 2, true)} / ${fmt(bt.volRegime5d?.r2LogRv5, 2)}</strong></div>
              <div class="flex justify-between"><span>SPY VaR95 Kupiec p</span><strong class="txt-primary tabular-nums">${fmt(bt.coverageSpy1d?.var95Kupiec?.pValue, 3)} ${bt.coverageSpy1d?.var95Kupiec?.pass95 ? '✓' : '⚠'}</strong></div>
            ` : ''}
            ${sc ? `<div class="border-t divider-line pt-1 flex justify-between"><span>Live Scorecard (n=${sc.totalGraded}/${sc.totalLogged})</span><strong class="txt-primary tabular-nums">68%: ${sc.hit68Pct !== null ? sc.hit68Pct + '%' : 'pending'} | 95%: ${sc.hit95Pct !== null ? sc.hit95Pct + '%' : 'pending'}</strong></div>` : ''}
          </div>
        </div>

        ${corrHtml}
      </div>
    `;
  }

  window.renderForecastPanel = renderForecastPanel;
})();
