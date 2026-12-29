// DailyDigest v2.0.0 — Options Analysis Sub-View & Cross-Market Scanner (js/options-panel.js)
(function () {
  'use strict';

  const esc = (s) => (window.DailyDigestMetrics ? window.DailyDigestMetrics.escapeHtml(s) : String(s ?? ''));

  function fmt(v, dec = 2, prefix = '', suffix = '') {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    return `${prefix}${Number(v).toFixed(dec)}${suffix}`;
  }
  function fmtPct(decVal, dec = 1, signed = false) {
    if (decVal === null || decVal === undefined || !Number.isFinite(Number(decVal))) return '—';
    const p = Number(decVal) * 100;
    return `${signed && p > 0 ? '+' : ''}${p.toFixed(dec)}%`;
  }
  function fmtBig(n, prefix = '') {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e9) return `${s}${prefix}${(a / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${s}${prefix}${(a / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `${s}${prefix}${(a / 1e3).toFixed(1)}K`;
    return `${s}${prefix}${Math.round(a)}`;
  }

  async function ensureOptionsData() {
    if (window.__optionsData) return window.__optionsData;
    try {
      const res = await fetch(`./data/options.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        window.__optionsData = await res.json();
        return window.__optionsData;
      }
    } catch { /* ignore */ }
    return null;
  }

  function renderSmileSvg(smile, spot, currency) {
    const pts = (smile || []).filter((p) => p.callIv !== null || p.putIv !== null);
    if (pts.length < 3) return '<div class="p-4 text-center text-xs font-mono txt-muted">Insufficient smile points.</div>';
    const allIv = pts.flatMap((p) => [p.callIv, p.putIv]).filter(Number.isFinite);
    const minIv = Math.max(0, Math.min(...allIv) - 0.02);
    const maxIv = Math.max(...allIv) + 0.02;
    const spanIv = Math.max(0.02, maxIv - minIv);
    const minK = pts[0].strike, maxK = pts[pts.length - 1].strike, spanK = Math.max(1e-6, maxK - minK);
    const W = 360, H = 165, pL = 40, pR = 14, pT = 14, pB = 24;
    const xM = (k) => pL + ((k - minK) / spanK) * (W - pL - pR);
    const yM = (iv) => pT + ((maxIv - iv) / spanIv) * (H - pT - pB);
    const lineFor = (key) => pts.filter((p) => Number.isFinite(p[key])).map((p, i) => `${i === 0 ? 'M' : 'L'} ${xM(p.strike).toFixed(1)} ${yM(p[key]).toFixed(1)}`).join(' ');
    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" aria-label="IV Smile and Skew">
        <line x1="${xM(spot).toFixed(1)}" y1="${pT}" x2="${xM(spot).toFixed(1)}" y2="${H - pB}" stroke="currentColor" stroke-opacity="0.28" stroke-dasharray="3 3" />
        <path d="${lineFor('putIv')}" fill="none" stroke="#f43f5e" stroke-width="2" />
        <path d="${lineFor('callIv')}" fill="none" stroke="#10b981" stroke-width="2" />
        <text x="${pL - 4}" y="${pT + 8}" text-anchor="end" fill="currentColor" fill-opacity="0.6" font-size="9" font-family="JetBrains Mono, monospace">${(maxIv * 100).toFixed(0)}%</text>
        <text x="${pL - 4}" y="${H - pB}" text-anchor="end" fill="currentColor" fill-opacity="0.6" font-size="9" font-family="JetBrains Mono, monospace">${(minIv * 100).toFixed(0)}%</text>
        <text x="${pL}" y="${H - 7}" fill="currentColor" fill-opacity="0.55" font-size="9" font-family="JetBrains Mono, monospace">${esc(currency)}${minK}</text>
        <text x="${W - pR}" y="${H - 7}" text-anchor="end" fill="currentColor" fill-opacity="0.55" font-size="9" font-family="JetBrains Mono, monospace">${esc(currency)}${maxK}</text>
        <text x="${pL + 6}" y="${pT + 9}" fill="#f43f5e" font-size="9" font-family="JetBrains Mono, monospace">Put IV</text>
        <text x="${pL + 46}" y="${pT + 9}" fill="#10b981" font-size="9" font-family="JetBrains Mono, monospace">Call IV</text>
      </svg>
    `;
  }

  function renderTermStructureSvg(ts) {
    const pts = (ts || []).filter((p) => Number.isFinite(p.atmIv));
    if (pts.length < 2) return '<div class="p-4 text-center text-xs font-mono txt-muted">Single expiry only.</div>';
    const ivs = pts.map((p) => p.atmIv);
    const minIv = Math.max(0, Math.min(...ivs) - 0.02);
    const maxIv = Math.max(...ivs) + 0.02;
    const span = Math.max(0.02, maxIv - minIv);
    const W = 360, H = 165, pL = 40, pR = 16, pT = 16, pB = 26;
    const xM = (i) => pL + (i / (pts.length - 1)) * (W - pL - pR);
    const yM = (v) => pT + ((maxIv - v) / span) * (H - pT - pB);
    const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xM(i).toFixed(1)} ${yM(p.atmIv).toFixed(1)}`).join(' ');
    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" aria-label="IV Term Structure">
        <path d="${path}" fill="none" stroke="#f59e0b" stroke-width="2.2" />
        ${pts.map((p, i) => `
          <circle cx="${xM(i).toFixed(1)}" cy="${yM(p.atmIv).toFixed(1)}" r="3.5" fill="#f59e0b" />
          <text x="${xM(i).toFixed(1)}" y="${(yM(p.atmIv) - 7).toFixed(1)}" text-anchor="middle" fill="currentColor" font-size="8.5" font-family="JetBrains Mono, monospace">${(p.atmIv * 100).toFixed(1)}%</text>
          <text x="${xM(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="currentColor" fill-opacity="0.6" font-size="8.5" font-family="JetBrains Mono, monospace">${Math.round(p.dte)}d</text>
        `).join('')}
      </svg>
    `;
  }

  function renderOiWallSvg(smile, spot) {
    const pts = (smile || []).filter((p) => (p.callOi || 0) + (p.putOi || 0) > 0);
    if (!pts.length) return '<div class="p-4 text-center text-xs font-mono txt-muted">No open interest data.</div>';
    const maxOi = Math.max(...pts.flatMap((p) => [p.callOi || 0, p.putOi || 0]), 1);
    const W = 360, H = 165, pL = 20, pR = 20, pT = 16, pB = 24;
    const bw = Math.max(3, ((W - pL - pR) / pts.length) * 0.38);
    const slot = (W - pL - pR) / pts.length;
    const yScale = (v) => (v / maxOi) * (H - pT - pB);
    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" aria-label="Open Interest Call Put Walls">
        ${pts.map((p, i) => {
          const cx = pL + i * slot + slot / 2;
          const ch = yScale(p.callOi || 0);
          const ph = yScale(p.putOi || 0);
          const isAtm = Math.abs(p.strike - spot) / spot < 0.01;
          return `
            <rect x="${(cx - bw - 0.5).toFixed(1)}" y="${(H - pB - ph).toFixed(1)}" width="${bw.toFixed(1)}" height="${ph.toFixed(1)}" fill="#f43f5e" fill-opacity="${isAtm ? 1 : 0.72}" />
            <rect x="${(cx + 0.5).toFixed(1)}" y="${(H - pB - ch).toFixed(1)}" width="${bw.toFixed(1)}" height="${ch.toFixed(1)}" fill="#10b981" fill-opacity="${isAtm ? 1 : 0.72}" />
            ${i % Math.max(1, Math.floor(pts.length / 6)) === 0 ? `<text x="${cx.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="currentColor" fill-opacity="0.6" font-size="8.5" font-family="JetBrains Mono, monospace">${p.strike}</text>` : ''}
          `;
        }).join('')}
        <text x="${pL}" y="${pT}" fill="#f43f5e" font-size="9" font-family="JetBrains Mono, monospace">■ Put OI</text>
        <text x="${pL + 52}" y="${pT}" fill="#10b981" font-size="9" font-family="JetBrains Mono, monospace">■ Call OI</text>
      </svg>
    `;
  }

  async function renderOptionsPanel(containerId, marketKey, assetKey) {
    const host = document.getElementById(containerId);
    if (!host) return;
    const optsData = await ensureOptionsData();
    const o = optsData?.[marketKey]?.[assetKey] || null;
    const digest = window.__digestData || {};
    const q = marketKey === 'crypto' ? digest.crypto?.assets?.[assetKey] : digest[marketKey]?.[assetKey];
    const currency = o?.currency || (marketKey === 'india' ? '₹' : '$');

    if (!o || !o.chainAvailable) {
      const ivAnn = o?.atmIv ?? q?.vol?.sigmaAnn ?? null;
      const vrp = o?.vrp ?? q?.volDiagnostics?.vrp ?? null;
      host.innerHTML = `
        <div class="inner-panel rounded-xl p-4 space-y-2.5 text-xs font-mono">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold txt-primary uppercase">${esc(assetKey)} Options &amp; Implied Vol</span>
            <span class="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-semibold">${esc(o?.source || 'IV Summary Only')}</span>
          </div>
          <p class="txt-secondary">${esc(o?.reason || 'Live strike-level option chain unavailable for this ticker from public CI endpoints.')}</p>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div class="terminal-card rounded-lg p-2.5"><span class="block text-[10px] txt-muted uppercase">Est. Ann Vol / IV</span><strong class="text-base txt-primary tabular-nums">${fmtPct(ivAnn, 2)}</strong></div>
            <div class="terminal-card rounded-lg p-2.5"><span class="block text-[10px] txt-muted uppercase">IV Rank (252D)</span><strong class="text-base txt-primary tabular-nums">${fmtPct(q?.volDiagnostics?.ivRank252, 0)}</strong></div>
            <div class="terminal-card rounded-lg p-2.5"><span class="block text-[10px] txt-muted uppercase">VRP (IV² − RV²)</span><strong class="text-base txt-primary tabular-nums">${vrp !== null ? `${vrp >= 0 ? '+' : ''}${(vrp * 10000).toFixed(0)} vb` : '—'}</strong></div>
            <div class="terminal-card rounded-lg p-2.5"><span class="block text-[10px] txt-muted uppercase">1D 68% Band</span><strong class="text-sm text-amber-700 dark:text-amber-300 tabular-nums">${q?.bands?.d1 ? `${fmt(q.bands.d1.low68, 2, currency)} – ${fmt(q.bands.d1.high68, 2, currency)}` : '—'}</strong></div>
          </div>
          <p class="txt-muted text-[11px]">${esc(o?.regimeNote || '')}</p>
        </div>
      `;
      return;
    }

    const chainRows = (o.chain || []).slice(0, 19).map((rw) => {
      const atm = Math.abs(rw.strike - o.atmStrike) < 1e-6;
      return `
        <tr class="border-t divider-line ${atm ? 'bg-amber-500/10 font-bold' : ''}">
          <td class="py-1 px-1 tabular-nums txt-muted">${fmt(rw.callBid, 2)}/${fmt(rw.callAsk, 2)}</td>
          <td class="py-1 px-1 tabular-nums text-emerald-700 dark:text-emerald-400">${fmtPct(rw.callIv, 1)}</td>
          <td class="py-1 px-1 tabular-nums txt-secondary">${fmt(rw.callDelta, 2)}</td>
          <td class="py-1 px-1 tabular-nums txt-secondary">${fmtBig(rw.callOi)}</td>
          <td class="py-1 px-2 text-center font-bold txt-primary bg-slate-500/10">${rw.strike}</td>
          <td class="py-1 px-1 tabular-nums txt-secondary">${fmtBig(rw.putOi)}</td>
          <td class="py-1 px-1 tabular-nums txt-secondary">${fmt(rw.putDelta, 2)}</td>
          <td class="py-1 px-1 tabular-nums text-rose-600 dark:text-rose-400">${fmtPct(rw.putIv, 1)}</td>
          <td class="py-1 px-1 tabular-nums txt-muted">${fmt(rw.putBid, 2)}/${fmt(rw.putAsk, 2)}</td>
        </tr>
      `;
    }).join('');

    host.innerHTML = `
      <div class="space-y-3 pt-1 text-xs font-mono">
        <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl inner-panel">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold txt-primary uppercase">${esc(assetKey)} OPTIONS CHAIN</span>
            <span class="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-semibold">${esc(o.source)}</span>
            <span class="txt-muted">Primary Expiry: <strong class="txt-primary">${esc(o.primaryExpiry)}</strong> (${Math.round(o.dte)} DTE)</span>
          </div>
          <span class="txt-secondary">${esc(o.regimeNote || '')}</span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 tabular-nums">
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">ATM IV</span><strong class="text-sm txt-primary">${fmtPct(o.atmIv, 1)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">Straddle Move</span><strong class="text-sm text-amber-700 dark:text-amber-300">${fmtPct(o.straddleMovePct, 2, false)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">25Δ Skew</span><strong class="text-sm ${o.skew25Delta > 0.02 ? 'text-rose-600 dark:text-rose-400' : 'txt-primary'}">${fmtPct(o.skew25Delta, 1, true)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">P/C OI Ratio</span><strong class="text-sm txt-primary">${fmt(o.putCallOiRatio, 2)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">Max Pain</span><strong class="text-sm txt-primary">${fmt(o.maxPain, 0, currency)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">Call / Put Wall</span><strong class="text-xs txt-primary">${fmt(o.callWall, 0, currency)} / ${fmt(o.putWall, 0, currency)}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">Net GEX (est.)</span><strong class="text-sm ${o.netGex >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${fmtBig(o.netGex, '$')}</strong></div>
          <div class="inner-panel rounded-xl p-2"><span class="block text-[10px] txt-muted uppercase">VRP (IV²−RV²)</span><strong class="text-sm txt-primary">${o.vrp !== null && o.vrp !== undefined ? `${o.vrp >= 0 ? '+' : ''}${(o.vrp * 10000).toFixed(0)} vb` : '—'}</strong></div>
        </div>

        ${o.perp ? `
          <div class="inner-panel rounded-xl px-3 py-2 flex flex-wrap items-center gap-4 text-[11.5px]">
            <span class="uppercase font-bold txt-muted">Perp Structure:</span>
            <span>Funding: <strong class="txt-primary tabular-nums">${fmtPct(o.perp.fundingRate, 4, true)}</strong></span>
            <span>OI: <strong class="txt-primary tabular-nums">${fmtBig(o.perp.openInterestUsd, '$')}</strong></span>
            <span>Basis: <strong class="txt-primary tabular-nums">${fmtPct(o.perp.perpBasis, 3, true)}</strong></span>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
          <div class="inner-panel rounded-xl p-2.5"><div class="text-[10.5px] uppercase txt-muted font-bold mb-1">IV Smile &amp; 25Δ Skew</div>${renderSmileSvg(o.smile, o.spot, currency)}</div>
          <div class="inner-panel rounded-xl p-2.5"><div class="text-[10.5px] uppercase txt-muted font-bold mb-1">IV Term Structure</div>${renderTermStructureSvg(o.termStructure)}</div>
          <div class="inner-panel rounded-xl p-2.5"><div class="text-[10.5px] uppercase txt-muted font-bold mb-1">OI Call / Put Walls</div>${renderOiWallSvg(o.smile, o.spot)}</div>
        </div>

        <div class="inner-panel rounded-xl p-2.5 overflow-x-auto">
          <div class="text-[10.5px] uppercase txt-muted font-bold mb-1.5">Near-the-Money Chain (±12% Spot)</div>
          <table class="w-full text-[11px] text-right">
            <thead>
              <tr class="txt-muted uppercase text-[10px]">
                <th>Call Bid/Ask</th><th>C-IV</th><th>C-Δ</th><th>C-OI</th><th class="text-center px-2">Strike</th><th>P-OI</th><th>P-Δ</th><th>P-IV</th><th>Put Bid/Ask</th>
              </tr>
            </thead>
            <tbody>${chainRows}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  let scannerFilter = 'ALL';
  async function renderScannerPanel() {
    const host = document.getElementById('scanner-root');
    if (!host) return;
    const digest = window.__digestData || {};
    const optsData = await ensureOptionsData();
    const rows = [];

    const pushGroup = (market, label, obj, cur) => {
      if (!obj) return;
      Object.entries(obj).forEach(([key, q]) => {
        if (!q || q.isIndex || !Number.isFinite(q.price)) return;
        const o = optsData?.[market]?.[key] || null;
        rows.push({
          market, label, key, cur,
          price: q.price,
          changePct: q.changePct,
          volSrc: o?.chainAvailable ? o.source : (q.vol?.source || '—'),
          annVol: o?.atmIv ?? q.vol?.sigmaAnn ?? null,
          ivRank: q.volDiagnostics?.ivRank252 ?? o?.ivRank252 ?? null,
          vrp: o?.vrp ?? q.volDiagnostics?.vrp ?? null,
          pcOi: o?.putCallOiRatio ?? null,
          skew: o?.skew25Delta ?? null,
          maxPain: o?.maxPain ?? null,
          netGex: o?.netGex ?? null,
          band1d: q.bands?.d1 ? `${fmt(q.bands.d1.low68, q.price < 10 ? 3 : 2, cur)}–${fmt(q.bands.d1.high68, q.price < 10 ? 3 : 2, cur)}` : '—',
          regime: q.regimeType || 'FLAT',
          skillActive: Boolean(q.regimeProbabilities?.skillActive),
          chainAvailable: Boolean(o?.chainAvailable)
        });
      });
    };

    pushGroup('us', 'U.S.', digest.us, '$');
    pushGroup('india', 'INDIA', digest.india, '₹');
    pushGroup('crypto', 'CRYPTO', digest.crypto?.assets, '$');
    pushGroup('commodities', 'COMM', digest.commodities, '$');

    const filtered = scannerFilter === 'ALL' ? rows : rows.filter((r) => r.market === scannerFilter);
    const pills = [
      ['ALL', 'ALL'], ['us', 'U.S.'], ['india', 'INDIA'], ['crypto', 'CRYPTO'], ['commodities', 'COMMODITIES']
    ].map(([k, lbl]) => `<button type="button" data-scan-f="${k}" class="seg-btn ${scannerFilter === k ? 'active' : ''} px-3 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer">${lbl}</button>`).join('');

    host.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b divider-line">
          <div>
            <span class="text-xs font-mono uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-semibold">CROSS-MARKET QUANT &amp; OPTIONS SCANNER</span>
            <h2 class="text-lg sm:text-xl font-bold txt-primary mt-0.5">U.S., Indian Stocks, Crypto &amp; Commodities</h2>
          </div>
          <div class="inline-flex flex-wrap p-1 rounded-xl pill-track">${pills}</div>
        </div>
        <div class="overflow-x-auto inner-panel rounded-xl p-2">
          <table class="w-full text-xs font-mono text-right">
            <thead>
              <tr class="txt-muted uppercase text-[10.5px]">
                <th class="text-left py-2 px-2">Asset</th>
                <th class="text-left py-2 px-1">Mkt</th>
                <th class="py-2 px-1">Spot</th>
                <th class="py-2 px-1">1D%</th>
                <th class="py-2 px-1">IV / Vol</th>
                <th class="py-2 px-1">IVR</th>
                <th class="py-2 px-1">VRP</th>
                <th class="py-2 px-1">1D 68% Band</th>
                <th class="py-2 px-1">P/C OI</th>
                <th class="py-2 px-1">25Δ Skew</th>
                <th class="py-2 px-1">Max Pain</th>
                <th class="py-2 px-1">Chain</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map((r) => `
                <tr class="border-t divider-line hover:bg-emerald-500/5">
                  <td class="text-left py-2 px-2 font-bold txt-primary">${esc(r.key)}</td>
                  <td class="text-left py-2 px-1 txt-muted">${esc(r.label)}</td>
                  <td class="py-2 px-1 tabular-nums txt-primary">${fmt(r.price, r.price < 10 ? 3 : 2, r.cur)}</td>
                  <td class="py-2 px-1 tabular-nums ${(r.changePct || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${r.changePct !== null && r.changePct !== undefined ? `${r.changePct >= 0 ? '+' : ''}${r.changePct.toFixed(2)}%` : '—'}</td>
                  <td class="py-2 px-1 tabular-nums txt-primary">${fmtPct(r.annVol, 1)}</td>
                  <td class="py-2 px-1 tabular-nums txt-secondary">${fmtPct(r.ivRank, 0)}</td>
                  <td class="py-2 px-1 tabular-nums txt-secondary">${r.vrp !== null && r.vrp !== undefined ? `${r.vrp >= 0 ? '+' : ''}${(r.vrp * 10000).toFixed(0)}vb` : '—'}</td>
                  <td class="py-2 px-1 tabular-nums txt-secondary whitespace-nowrap">${esc(r.band1d)}</td>
                  <td class="py-2 px-1 tabular-nums txt-primary">${fmt(r.pcOi, 2)}</td>
                  <td class="py-2 px-1 tabular-nums txt-secondary">${fmtPct(r.skew, 1, true)}</td>
                  <td class="py-2 px-1 tabular-nums txt-primary">${fmt(r.maxPain, 0, r.cur)}</td>
                  <td class="py-2 px-1">${r.chainAvailable ? '<span class="text-emerald-600 dark:text-emerald-400 font-bold">LIVE</span>' : '<span class="txt-muted">IV-ONLY</span>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <p class="text-[11px] font-mono txt-muted">Note: U.S. ETFs/stocks use CBOE delayed options; BTC/ETH use Deribit public API; Indian stocks attempt NSE Option Chain and cleanly fail closed to Factor-Decomposed Vol when blocked from CI IPs; Commodities use ^GVZ/^OVX/YZ-EWMA.</p>
      </div>
    `;

    host.querySelectorAll('[data-scan-f]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scannerFilter = btn.getAttribute('data-scan-f');
        renderScannerPanel();
      });
    });
  }

  window.renderOptionsPanel = renderOptionsPanel;
  window.renderScannerPanel = renderScannerPanel;
})();
