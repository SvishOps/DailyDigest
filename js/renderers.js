// DailyDigest — Card UI renderers (dial, chips, cues, drivers, cards)
/**
 * =========================================================================
 * 5. REUSABLE UI RENDERERS (DIAL, CHIPS, SEARCH DROPDOWN, LIGHTWEIGHT CHART)
 * =========================================================================
 */
function renderFearGreedDial(containerId, score) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const clamped = Math.max(0, Math.min(100, score));
  const prefix = containerId.replace('-fg-dial', '');
  let scoreColor = '#f59e0b';
  let pillCls = 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35';
  let lblCls = 'text-xs font-mono font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400';
  if (clamped <= 35) {
    scoreColor = '#f43f5e';
    pillCls = 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35';
    lblCls = 'text-xs font-mono font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400';
  } else if (clamped >= 60) {
    scoreColor = '#10b981';
    pillCls = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
    lblCls = 'text-xs font-mono font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400';
  }
  const fgPill = document.getElementById(`${prefix}-fg-pill`);
  if (fgPill) fgPill.className = `px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${pillCls}`;
  const fgLbl = document.getElementById(`${prefix}-fg-label`);
  if (fgLbl) fgLbl.className = lblCls;

  const rad = ((180 - (clamped / 100) * 180) * Math.PI) / 180;
  const tipX = (100 + 62 * Math.cos(rad)).toFixed(2);
  const tipY = (100 - 62 * Math.sin(rad)).toFixed(2);
  container.innerHTML = `
    <svg viewBox="0 0 200 124" class="w-full h-auto overflow-visible" aria-label="Sentiment score ${clamped} out of 100">
      <defs>
        <linearGradient id="fgGrad-${containerId}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f43f5e" />
          <stop offset="50%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#10b981" />
        </linearGradient>
      </defs>
      <path d="M 20 96 A 80 80 0 0 1 180 96" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="14" stroke-linecap="round" />
      <path d="M 20 96 A 80 80 0 0 1 180 96" fill="none" stroke="url(#fgGrad-${containerId})" stroke-width="14" stroke-linecap="round" />
      <line x1="100" y1="96" x2="${tipX}" y2="${(Number(tipY) - 4).toFixed(2)}" stroke="${scoreColor}" stroke-width="3.5" stroke-linecap="round" />
      <circle cx="100" cy="96" r="6" fill="var(--bg-card)" stroke="${scoreColor}" stroke-width="3" />
      <text x="100" y="121" text-anchor="middle" fill="${scoreColor}" font-family="Source Serif 4, Georgia, serif" font-weight="700" font-size="24" style="font-variant-numeric:oldstyle-nums tabular-nums;font-feature-settings:'onum' 1,'tnum' 1">${clamped}</text>
      <text x="18" y="114" text-anchor="start" fill="currentColor" fill-opacity="0.6" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="10.5">FEAR</text>
      <text x="182" y="114" text-anchor="end" fill="currentColor" fill-opacity="0.6" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="10.5">GREED</text>
    </svg>
  `;
}

function getChipRegime(d) {
  if (!d) return 'FLAT';
  const rProb = d.regimeProbabilities;
  if (rProb && rProb.skillActive === false) return 'FLAT';
  if (rProb && (rProb.primaryRegime === 'BULLISH' || rProb.primaryRegime === 'BEARISH' || rProb.primaryRegime === 'FLAT')) {
    return rProb.primaryRegime;
  }
  if (d.regimeType === 'BULLISH' || d.regimeType === 'FLAT' || d.regimeType === 'BEARISH') return d.regimeType;
  return 'FLAT';
}

function getChipPriceStr(containerId, d) {
  if (!d) return '';
  if (containerId === 'crypto-chip-list') {
    return typeof d.usdPrice === 'number' && Number.isFinite(d.usdPrice)
      ? formatTargetUsd(d.usdPrice, d.decimals ?? 2)
      : '';
  }
  if (typeof d.price !== 'number' || !Number.isFinite(d.price) || d.price <= 0) return '';
  if (containerId === 'india-chip-list') {
    return `₹${d.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  const dec = containerId === 'comm-chip-list' ? (d.decimals ?? 2) : 2;
  return formatTargetUsd(d.price, dec);
}

function getChipDeltaHtml(d) {
  if (!d) return '';
  const pct = typeof d.rawChangePct === 'number'
    ? d.rawChangePct
    : (typeof d.changePct === 'number' ? d.changePct : null);
  if (pct === null || !Number.isFinite(pct)) return '';
  const cls = pct > 0 ? 'text-emerald-600 dark:text-emerald-400' : (pct < 0 ? 'text-rose-600 dark:text-rose-400' : 'txt-muted');
  return `<span class="yf-pinned-num text-[11px] font-semibold ${cls}">${pct > 0 ? '+' : ''}${pct.toFixed(2)}%</span>`;
}

function renderMiniSparkline(candles, isPos, idSeed) {
  if (!Array.isArray(candles) || candles.length < 2) return '';
  const slice = candles.slice(-20);
  const closes = slice.map((c) => Number(c?.close)).filter((n) => Number.isFinite(n));
  if (closes.length < 2) return '';
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const span = max - min || 1;
  const w = 40;
  const h = 20;
  const pad = 1.5;
  const pts = closes.map((v, i) => {
    const x = ((i / (closes.length - 1)) * w).toFixed(1);
    const y = (h - pad - ((v - min) / span) * (h - pad * 2)).toFixed(1);
    return `${x},${y}`;
  });
  const baseY = (h - pad - ((closes[0] - min) / span) * (h - pad * 2)).toFixed(1);
  const color = isPos ? '#10b981' : '#f43f5e';
  const gradId = `sp-${idSeed.replace(/[^a-z0-9]/gi, '')}`;
  const areaPts = `0,${h} ${pts.join(' ')} ${w},${h}`;
  return `<svg class="yf-sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.28"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" y1="${baseY}" x2="${w}" y2="${baseY}" stroke="${color}" stroke-opacity="0.25" stroke-width="0.75" stroke-dasharray="2 2"/>
    <polygon points="${areaPts}" fill="url(#${gradId})"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
}

function renderChips(containerId, keys, activeKey, onSelect, assetsObj) {
  const wrap = document.getElementById('header-pinned-tickers') || document.getElementById(containerId);
  if (!wrap) return;
  const tabMatch = (
    (containerId === 'us-chip-list' && activeTab === 'us') ||
    (containerId === 'india-chip-list' && activeTab === 'india') ||
    (containerId === 'crypto-chip-list' && activeTab === 'crypto') ||
    (containerId === 'comm-chip-list' && activeTab === 'commodities')
  );
  if (!tabMatch) return;
  wrap.innerHTML = keys.map((k) => {
    const asset = assetsObj?.[k];
    const isActive = k === activeKey;
    const priceStr = getChipPriceStr(containerId, asset);
    const deltaHtml = getChipDeltaHtml(asset);
    const pct = typeof asset?.rawChangePct === 'number'
      ? asset.rawChangePct
      : (typeof asset?.changePct === 'number' ? asset.changePct : 0);
    const spark = renderMiniSparkline(asset?.candles, pct >= 0, `${containerId}-${k}`);
    return `<button type="button" data-chip="${k}" title="${k} · 20D trend" class="yf-pinned-item${isActive ? ' active' : ''}">
      <span class="flex flex-col items-start gap-0.5 min-w-0">
        <span class="flex items-baseline gap-1.5 leading-tight">
          <span class="text-xs font-mono font-bold tracking-tight ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'txt-primary'}">${k}</span>
          ${deltaHtml}
        </span>
        ${priceStr ? `<span class="yf-pinned-num text-[11.5px] txt-secondary leading-tight">${priceStr}</span>` : ''}
      </span>
      ${spark}
    </button>`;
  }).join('');
  wrap.querySelectorAll('[data-chip]').forEach((btn) => {
    btn.addEventListener('click', () => onSelect(btn.getAttribute('data-chip')));
  });
}

function parseNumericLevel(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;
  const num = parseFloat(val.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? num : null;
}

/**
 * =========================================================================
 * 6. CARD RENDER FUNCTIONS
 * =========================================================================
 */
const DRIVER_HEADERS = [
  { label: 'MACRO & FLOWS', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  { label: 'CATALYST & POLICY', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  { label: 'SECTOR & RISK', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  { label: 'RATES & FX', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  { label: 'MARKET IMPACT', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
];

function renderDriversHtml(catalysts) {
  const esc = DailyDigestMetrics.escapeHtml;
  const list = catalysts || [];
  const isOdd = list.length % 2 === 1;
  return list.map((c, idx) => {
    const hdr = DRIVER_HEADERS[idx % DRIVER_HEADERS.length];
    const title = (typeof c === 'object' && (c.title || c.header)) ? String(c.title || c.header).replace(/&nbsp;/gi, ' ').trim() : hdr.label;
    const rawBody = (typeof c === 'object' && (c.summary || c.body)) ? (c.summary || c.body) : c;
    const body = String(rawBody || '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    const isDup = typeof c === 'object' && c.title && body.length <= title.length + 20 && body.toLowerCase().startsWith(title.slice(0, 35).toLowerCase());
    const metaSub = (typeof c === 'object' && c.time && isDup) ? c.time : '';
    const isLastOdd = isOdd && idx === list.length - 1;
    return `
      <li class="pb-3 border-b divider-line last:border-b-0 lg:border-b-0 lg:pb-0 ${isLastOdd ? 'md:col-span-2 lg:col-span-1' : ''} flex flex-col gap-1 min-w-0 overflow-hidden break-words">
        <div class="flex items-center justify-between gap-2 text-[10.5px] font-mono">
          <span class="font-bold uppercase tracking-wide txt-muted">${hdr.label}</span>
          <span class="txt-muted tabular-nums">${esc(metaSub || `0${idx + 1}`)}</span>
        </div>
        ${typeof c === 'object' && c.title ? `<div class="text-[13.5px] font-semibold txt-primary leading-snug line-clamp-2 break-words">${esc(title)}</div>` : ''}
        ${isDup ? '' : `<p class="text-xs txt-secondary leading-relaxed line-clamp-2 break-words">${esc(body)}</p>`}
      </li>
    `;
  }).join('');
}

function updateRangePin(pinId, cur, lo, hi) {
  const el = document.getElementById(pinId);
  if (!el) return;
  const c = parseNumericLevel(cur);
  const l = parseNumericLevel(lo);
  const h = parseNumericLevel(hi);
  if (c === null || l === null || h === null || h <= l) {
    el.style.left = '50%';
    el.style.opacity = '0.35';
    return;
  }
  const pct = Math.max(3, Math.min(97, ((c - l) / (h - l)) * 100));
  el.style.left = `${pct.toFixed(1)}%`;
  el.style.opacity = '1';
}

function updateTargetPin(prefix, curFormatted, curNum, bearVal, bullVal, changePct) {
  const badge = document.getElementById(`${prefix}-target-badge`);
  const pin = document.getElementById(`${prefix}-target-pin`);
  if (badge) badge.textContent = curFormatted && curFormatted !== '—' ? `Now ${curFormatted}` : 'Now —';
  const c = parseNumericLevel(curNum);
  const l = parseNumericLevel(bearVal);
  const h = parseNumericLevel(bullVal);
  const track = pin ? pin.parentElement : null;
  let pct = 50;
  let prevPct = 50;
  let fillEl = track ? track.querySelector('.yf-target-fill') : null;
  let prevTick = track ? track.querySelector('.yf-target-prev') : null;
  if (track && !fillEl) {
    fillEl = document.createElement('span');
    fillEl.className = 'yf-target-fill';
    track.insertBefore(fillEl, pin);
  }
  if (track && !prevTick) {
    prevTick = document.createElement('span');
    prevTick.className = 'yf-target-prev';
    prevTick.title = 'Previous close (0% move)';
    track.insertBefore(prevTick, pin);
  }
  if (c !== null && l !== null && h !== null && h > l) {
    const chg = typeof changePct === 'number' && Number.isFinite(changePct) ? changePct : null;
    if (chg !== null && Math.abs(chg) < 40) {
      // Plot Prev Close -> Now inside [PrevClose - 1σ, PrevClose + 1σ] so the pin shows actual daily excursion
      const prevClose = c / (1 + chg / 100);
      const halfSpan = (h - l) / 2;
      const envLow = prevClose - halfSpan;
      const envHigh = prevClose + halfSpan;
      const rawPct = ((c - envLow) / (envHigh - envLow)) * 100;
      pct = Math.max(8, Math.min(92, rawPct));
      prevPct = 50;
      if (track) {
        const used = Math.round((Math.abs(c - prevClose) / (halfSpan || 1)) * 100);
        track.title = `Today's move: ${chg >= 0 ? '+' : ''}${chg.toFixed(2)}% (${used}% of ±1σ ${chg >= 0 ? 'upside' : 'downside'} range used)`;
      }
    } else {
      pct = Math.max(10, Math.min(90, ((c - l) / (h - l)) * 100));
    }
  }
  if (fillEl) {
    const left = Math.min(prevPct, pct);
    const width = Math.abs(pct - prevPct);
    fillEl.style.left = `${left.toFixed(1)}%`;
    fillEl.style.width = `${width.toFixed(1)}%`;
    fillEl.style.background = pct >= prevPct ? '#10b981' : '#f43f5e';
  }
  if (prevTick) prevTick.style.left = `${prevPct}%`;
  const badgePct = Math.max(15, Math.min(85, pct));
  if (badge) badge.style.left = `${badgePct.toFixed(1)}%`;
  if (pin) pin.style.left = `${pct.toFixed(1)}%`;
}

function renderOptionsStrip(marketKey, assetKey) {
  const el = document.getElementById(`${marketKey}-options-strip`);
  if (!el) return;
  const esc = DailyDigestMetrics.escapeHtml;
  const opt = window.__optionsData?.[marketKey]?.[assetKey] || null;
  const digest = window.__digestData || {};
  const q = marketKey === 'crypto' ? digest.crypto?.assets?.[assetKey] : digest[marketKey]?.[assetKey];
  const spot = q?.price ?? opt?.spot ?? null;
  const cur = opt?.currency || (marketKey === 'india' ? '₹' : '$');

  const fmtPct = (v, d = 1, sgn = false) => (v == null || !Number.isFinite(Number(v))) ? '—' : `${sgn && v > 0 ? '+' : ''}${(Number(v) * 100).toFixed(d)}%`;
  const fmtPx = (v, d = 0) => (v == null || !Number.isFinite(Number(v))) ? '—' : `${cur}${Number(v).toLocaleString(cur === '₹' ? 'en-IN' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  const fmtBig = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const a = Math.abs(v), s = v < 0 ? '-' : '+';
    if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
    return `${s}$${Math.round(a).toLocaleString('en-US')}`;
  };
  const kv = (label, val, cls = 'txt-primary', tip = '') => `
    <div class="yf-kv"${tip ? ` title="${esc(tip)}"` : ''}>
      <span class="yf-kv-label">${label}</span>
      <span class="yf-kv-val ${cls}">${val}</span>
    </div>`;

  if (opt && opt.chainAvailable) {
    const expTxt = [opt.primaryExpiry ? `Exp ${opt.primaryExpiry}` : '', opt.dte != null ? `${Math.round(opt.dte)}d` : ''].filter(Boolean).join(' · ');
    const skewCls = opt.skew25Delta > 0.02 ? 'text-rose-600 dark:text-rose-400' : (opt.skew25Delta < -0.02 ? 'text-emerald-600 dark:text-emerald-400' : 'txt-primary');
    const vrpTxt = Number.isFinite(opt.vrp) ? `${opt.vrp >= 0 ? '+' : ''}${Math.round(opt.vrp * 10000)} var-bps` : '—';
    const vrpCls = Number.isFinite(opt.vrp) ? (opt.vrp > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : 'txt-primary';
    const gexTxt = Number.isFinite(opt.netGex) ? fmtBig(opt.netGex) : '—';
    const gexCls = Number.isFinite(opt.netGex) ? (opt.netGex >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : 'txt-primary';
    const pWall = parseNumericLevel(opt.putWall);
    const cWall = parseNumericLevel(opt.callWall);
    const sNum = parseNumericLevel(spot);
    const wallPct = (sNum !== null && pWall !== null && cWall !== null && cWall > pWall)
      ? Math.max(4, Math.min(96, ((sNum - pWall) / (cWall - pWall)) * 100))
      : 50;
    const diagHtml = renderVolDiagnosticsSection(q, cur);
    el.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-7 space-y-2">
          <div class="flex items-start justify-between gap-2 border-b divider-line pb-2">
            <div>
              <h3 class="text-xs font-bold uppercase tracking-wider txt-primary">Options Snapshot <span class="font-normal txt-muted">· ${esc(opt.source)}</span></h3>
            </div>
            ${expTxt ? `<span class="px-2 py-0.5 rounded text-[10.5px] font-mono inner-panel txt-muted shrink-0">${esc(expTxt)}</span>` : ''}
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 font-mono tabular-nums">
            <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">ATM IV</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${fmtPct(opt.atmIv, 1)}</div></div>
            <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">Straddle</div><div class="dd-num text-sm font-bold text-amber-700 dark:text-amber-300 mt-0.5">${opt.straddleMovePct != null ? `±${(opt.straddleMovePct * 100).toFixed(2)}%` : '—'}</div></div>
            <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">25Δ Skew</div><div class="dd-num text-sm font-bold ${skewCls} mt-0.5">${fmtPct(opt.skew25Delta, 1, true)}</div></div>
            <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">P/C OI</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${opt.putCallOiRatio != null ? opt.putCallOiRatio.toFixed(2) : '—'}</div></div>
            <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">Max Pain</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${fmtPx(opt.maxPain, 0)}</div></div>
            <div class="p-2 rounded-lg inner-panel" title="Variance Risk Premium = IV² − RV² in variance bps"><div class="text-[10px] uppercase txt-muted">VRP</div><div class="dd-num text-xs font-bold ${vrpCls} mt-1">${vrpTxt}</div></div>
          </div>
          ${(pWall !== null && cWall !== null) ? `
            <div class="flex flex-wrap items-center justify-between gap-3 pt-1 font-mono tabular-nums text-[11px]">
              <span class="txt-muted">Put Wall <strong class="dd-num txt-primary">${fmtPx(pWall, 0)}</strong></span>
              <span class="yf-range-track flex-1 min-w-[120px]" style="height:6px;background:linear-gradient(90deg,rgba(244,63,94,0.38),rgba(16,185,129,0.38));"><span class="yf-range-pin" style="left:${wallPct.toFixed(1)}%;"></span></span>
              <span class="txt-muted">Call Wall <strong class="dd-num txt-primary">${fmtPx(cWall, 0)}</strong></span>
              <span class="pl-3 border-l divider-line txt-muted">Net GEX <strong class="dd-num ${gexCls}">${gexTxt}</strong></span>
            </div>` : `<div class="text-xs font-mono pt-1"><span class="txt-muted">Dealer Net GEX: </span><strong class="${gexCls}">${gexTxt}</strong></div>`}
        </div>
        <div class="lg:col-span-5 lg:border-l divider-line lg:pl-5">
          ${diagHtml}
        </div>
      </div>`;
    return;
  }

  const ivAnn = opt?.atmIv ?? q?.vol?.sigmaAnn ?? null;
  const ivRank = q?.volDiagnostics?.ivRank252 ?? null;
  const vrp = opt?.vrp ?? q?.volDiagnostics?.vrp ?? null;
  const b1 = q?.bands?.d1;
  const srcNote = opt?.source || (q?.vol?.source === 'factor_decomposed' ? 'Factor-Decomposed Vol' : 'Realized Vol');
  const reasonNote = marketKey === 'india' ? 'Live NSE chain unavailable from host IP — showing IV / factor vol.' : (marketKey === 'commodities' ? 'IV index only (no free strike chain).' : 'Strike chain unavailable.');
  const diagHtml = renderVolDiagnosticsSection(q, cur);
  el.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="lg:col-span-7 space-y-2">
        <div class="flex items-start justify-between gap-2 border-b divider-line pb-2">
          <h3 class="text-xs font-bold uppercase tracking-wider txt-primary">Options &amp; Implied Vol <span class="font-normal txt-muted">· ${esc(srcNote)}</span></h3>
          <span class="text-[11px] txt-muted">${esc(reasonNote)}</span>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
          <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">Est. Ann Vol / IV</div><div class="text-sm font-bold txt-primary mt-0.5">${fmtPct(ivAnn, 1)}</div></div>
          <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">IV Rank (252D)</div><div class="text-sm font-bold txt-primary mt-0.5">${fmtPct(ivRank, 0)}</div></div>
          <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">VRP (IV²−RV²)</div><div class="text-xs font-bold ${vrp != null ? (vrp >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : 'txt-primary'} mt-1">${vrp != null ? `${vrp >= 0 ? '+' : ''}${Math.round(vrp * 10000)} var-bps` : '—'}</div></div>
          <div class="p-2 rounded-lg inner-panel"><div class="text-[10px] uppercase txt-muted">1D 68% Band</div><div class="text-xs font-bold text-amber-700 dark:text-amber-300 mt-1">${b1 ? `${fmtPx(b1.low68, q?.price < 10 ? 3 : 2)} – ${fmtPx(b1.high68, q?.price < 10 ? 3 : 2)}` : '—'}</div></div>
        </div>
      </div>
      <div class="lg:col-span-5 lg:border-l divider-line lg:pl-5">
        ${diagHtml}
      </div>
    </div>`;
}

function renderVolDiagnosticsSection(q, cur) {
  if (!q?.vol && !q?.volDiagnostics) return '';
  const v = q.vol || {};
  const vd = q.volDiagnostics || {};
  const pct = (x, d = 1) => (x != null && Number.isFinite(Number(x))) ? `${(Number(x) * 100).toFixed(d)}%` : '—';
  const row = (l, val, cls = 'txt-primary') => `<div class="yf-kv"><span class="yf-kv-label">${l}</span><span class="yf-kv-val ${cls}">${val}</span></div>`;
  const rows = [];
  if (v.yz20 != null) rows.push(row('Yang-Zhang 20D RV', pct(v.yz20)));
  if (v.ewma != null) rows.push(row('EWMA (λ=0.94) Vol', pct(v.ewma)));
  if (vd.ivPctRank252 != null) rows.push(row('IV Percentile (252D)', pct(vd.ivPctRank252, 0)));
  if (vd.ivRobustZ252 != null && Number.isFinite(Number(vd.ivRobustZ252))) {
    const z = Number(vd.ivRobustZ252);
    rows.push(row('Vol Robust Z-Score', `${z > 0 ? '+' : ''}${z.toFixed(2)}σ`, z >= 1 ? 'text-rose-600 dark:text-rose-400' : (z <= -0.5 ? 'text-emerald-600 dark:text-emerald-400' : 'txt-primary')));
  }
  if (vd.ts1 != null && Number.isFinite(Number(vd.ts1))) {
    const t = Number(vd.ts1);
    rows.push(row('Term Structure', `${t.toFixed(2)} (${t > 1 ? 'Backw.' : 'Contango'})`, t > 1 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'));
  }
  if (v.volBand2Str) rows.push(row('95% 1D Band (2σ)', v.volBand2Str, 'text-amber-700 dark:text-amber-300'));
  if (!rows.length) return '';
  return `<div class="space-y-1">
    <div class="flex items-center justify-between border-b divider-line pb-2">
      <h4 class="text-xs font-bold uppercase tracking-wider txt-primary">Vol &amp; Risk Diagnostics</h4>
      <span class="text-[10px] font-mono txt-muted uppercase">${(v.method || 'student_t').replace('_', '-')}</span>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5">${rows.join('')}</div>
  </div>`;
}

function renderCueStrip(marketKey) {
  const cues = window.__cues?.[marketKey];
  const el = document.getElementById(`${marketKey}-cues`);
  if (!el) return;
  const fmtChg = (pct) => {
    if (pct == null || !Number.isFinite(Number(pct))) return '';
    const n = Number(pct);
    const cls = n > 0 ? 'text-emerald-600 dark:text-emerald-400' : n < 0 ? 'text-rose-600 dark:text-rose-400' : 'txt-muted';
    return `<span class="font-semibold ${cls}">${n > 0 ? '+' : ''}${n.toFixed(2)}%</span>`;
  };
  const fmtBps = (bps) => {
    if (bps == null || !Number.isFinite(Number(bps))) return '';
    const n = Number(bps) / 100;
    const cls = n > 0 ? 'text-emerald-600 dark:text-emerald-400' : n < 0 ? 'text-rose-600 dark:text-rose-400' : 'txt-muted';
    return `<span class="font-semibold ${cls}" title="Yield change in percentage points (0.01 = 1 bp)">${n > 0 ? '+' : ''}${n.toFixed(2)}</span>`;
  };
  const bpsTile = (label, val, deltaBps = null) => `<div class="yf-ribbon-item"><span class="text-[11px] uppercase txt-muted font-semibold">${label}</span><span class="flex items-baseline gap-1.5"><strong class="txt-primary font-bold">${val || fmtBps(deltaBps)}</strong>${val ? fmtBps(deltaBps) : ''}</span></div>`;
  const tile = (label, val, chgPct = null) => `<div class="yf-ribbon-item"><span class="text-[11px] uppercase txt-muted font-semibold">${label}</span><span class="flex items-baseline gap-1.5"><strong class="txt-primary font-bold">${val || fmtChg(chgPct)}</strong>${val ? fmtChg(chgPct) : ''}</span></div>`;
  if (marketKey === 'us') {
    const tnx = cues?.tnx10y ?? US_ASSETS.TNX10Y?.price;
    const tnxBps = cues?.tnxChangeBps ?? null;
    const y2 = cues?.yield2y ?? US_ASSETS.YIELD2Y?.price;
    const y2Bps = cues?.yield2yChangeBps ?? null;
    const dxy = cues?.dxy ?? US_ASSETS.DXY?.price;
    const dxyChg = cues?.dxyChangePct ?? US_ASSETS.DXY?.changePct;
    const brent = cues?.brent ?? COMMODITIES_ASSETS.BRENT?.price;
    const brentChg = cues?.brentChangePct ?? COMMODITIES_ASSETS.BRENT?.rawChangePct;
    const gold = cues?.gold ?? COMMODITIES_ASSETS.GOLD?.price;
    const goldChg = cues?.goldChangePct ?? COMMODITIES_ASSETS.GOLD?.rawChangePct;
    const fut = cues?.futuresDelta ?? US_ASSETS.ES_FUT?.changePct;
    const parts = [];
    if (tnx != null) parts.push(bpsTile('10Y T-Bill', `${Number(tnx).toFixed(2)}%`, tnxBps));
    if (y2 != null) parts.push(bpsTile('2Y T-Bill', `${Number(y2).toFixed(2)}%`, y2Bps));
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (brent != null) parts.push(tile('Brent', formatTargetUsd(brent, 2), brentChg));
    if (gold != null) parts.push(tile('Gold', formatTargetUsd(gold, 0), goldChg));
    if (fut != null) parts.push(tile('S&amp;P Futures', '', fut));
    el.innerHTML = parts.join('');
  } else if (marketKey === 'india') {
    const inr = cues?.usdInr ?? USD_FX.INR?.value;
    const inrChg = cues?.usdInrChangePct ?? INDIA_ASSETS.USDINR?.changePct;
    const brent = cues?.brent ?? COMMODITIES_ASSETS.BRENT?.price;
    const brentChg = cues?.brentChangePct ?? COMMODITIES_ASSETS.BRENT?.rawChangePct;
    const spy = cues?.usSpyClose ?? US_ASSETS.SPY?.price;
    const spyChg = cues?.usSpyChangePct ?? US_ASSETS.SPY?.changePct;
    const tnx = cues?.tnx10y ?? window.__cues?.us?.tnx10y ?? US_ASSETS.TNX10Y?.price;
    const tnxBps = cues?.tnxChangeBps ?? window.__cues?.us?.tnxChangeBps ?? null;
    const dxy = cues?.dxy ?? window.__cues?.us?.dxy;
    const dxyChg = cues?.dxyChangePct ?? window.__cues?.us?.dxyChangePct;
    const gold = cues?.gold ?? COMMODITIES_ASSETS.GOLD?.price;
    const goldChg = cues?.goldChangePct ?? COMMODITIES_ASSETS.GOLD?.rawChangePct;
    const fiiNet = cues?.fiiNetCr;
    const diiNet = cues?.diiNetCr;
    const fiiDate = cues?.fiiDiiDate ? ` ${cues.fiiDiiDate}` : '';
    const fmtCr = (n) => `${n >= 0 ? '+' : '-'}₹${Math.abs(Math.round(Number(n))).toLocaleString('en-IN')}Cr`;
    const parts = [];
    if (inr != null) parts.push(tile('USD/INR', `₹${Number(inr).toFixed(2)}`, inrChg));
    if (brent != null) parts.push(tile('Brent', `$${Number(brent).toFixed(2)}`, brentChg));
    if (spy != null) parts.push(tile('SPY', `$${Number(spy).toFixed(2)}`, spyChg));
    if (tnx != null) parts.push(bpsTile('US 10Y T-Bill', `${Number(tnx).toFixed(2)}%`, tnxBps));
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (gold != null) parts.push(tile('Gold', `$${Number(gold).toLocaleString('en-US', { maximumFractionDigits: 0 })}`, goldChg));
    if (fiiNet != null || diiNet != null) {
      const flowCls = (n) => Number(n) >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400';
      const fiiTxt = fiiNet != null ? `<span class="font-bold ${flowCls(fiiNet)}">FII ${fmtCr(fiiNet)}</span>` : '';
      const diiTxt = diiNet != null ? `<span class="font-bold ${flowCls(diiNet)}">DII ${fmtCr(diiNet)}</span>` : '';
      parts.push(`<div class="yf-ribbon-item" title="NSE Provisional Cash Market Flows${fiiDate}"><span class="text-[11px] uppercase txt-muted font-semibold">Flows</span><span class="flex items-baseline gap-2">${fiiTxt}${diiTxt}</span></div>`);
    }
    el.innerHTML = parts.join('');
  } else if (marketKey === 'crypto') {
    const mcap = cues?.totalMarketCapUsd;
    const mcapChg = cues?.mcapChangePct;
    const btcDom = cues?.btcDominance;
    const dxy = cues?.dxy ?? window.__cues?.us?.dxy;
    const dxyChg = cues?.dxyChangePct ?? window.__cues?.us?.dxyChangePct;
    const tnx = cues?.tnx10y ?? window.__cues?.us?.tnx10y ?? US_ASSETS.TNX10Y?.price;
    const tnxBps = cues?.tnxChangeBps ?? window.__cues?.us?.tnxChangeBps ?? null;
    const qqq = cues?.qqq ?? US_ASSETS.QQQ?.price;
    const qqqChg = cues?.qqqChangePct ?? US_ASSETS.QQQ?.rawChangePct ?? US_ASSETS.QQQ?.changePct;
    const fut = cues?.futuresDelta ?? window.__cues?.us?.futuresDelta ?? US_ASSETS.ES_FUT?.changePct;
    const fmtMcap = (v) => v >= 1e12 ? `$${(v / 1e12).toFixed(2)}T` : `$${(v / 1e9).toFixed(0)}B`;
    const parts = [];
    if (mcap != null) parts.push(tile('MCap', fmtMcap(mcap), mcapChg));
    if (btcDom != null) parts.push(tile('BTC Dom', `${Number(btcDom).toFixed(1)}%`));
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (tnx != null) parts.push(bpsTile('10Y T-Bill', `${Number(tnx).toFixed(2)}%`, tnxBps));
    if (qqq != null) parts.push(tile('QQQ', formatTargetUsd(qqq, 0), qqqChg));
    if (fut != null) parts.push(tile('S&amp;P Futures', '', fut));
    el.innerHTML = parts.join('');
  } else if (marketKey === 'comm') {
    const dxy = cues?.dxy ?? window.__cues?.us?.dxy;
    const dxyChg = cues?.dxyChangePct ?? window.__cues?.us?.dxyChangePct;
    const fut = cues?.futuresDelta ?? window.__cues?.us?.futuresDelta ?? US_ASSETS.ES_FUT?.changePct;
    const vix = cues?.vix ?? window.__usVixLive;
    const vixChg = cues?.vixChangePct;
    const eur = cues?.eurUsd;
    const eurChg = cues?.eurUsdChangePct;
    const hyg = cues?.hyg;
    const hygChg = cues?.hygChangePct;
    const spy = cues?.usSpyClose ?? US_ASSETS.SPY?.price;
    const spyChg = cues?.usSpyChangePct ?? US_ASSETS.SPY?.changePct;
    const parts = [];
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (fut != null) parts.push(tile('S&amp;P Futures', '', fut));
    if (vix != null) parts.push(tile('VIX', Number(vix).toFixed(2), vixChg));
    if (eur != null) parts.push(tile('EUR/USD', Number(eur).toFixed(4), eurChg));
    if (hyg != null) parts.push(tile('HYG', `$${Number(hyg).toFixed(2)}`, hygChg));
    if (spy != null) parts.push(tile('SPY', `$${Number(spy).toFixed(0)}`, spyChg));
    el.innerHTML = parts.join('');
  }
}

function renderVolStatePill(pillId, vol1dStr, volDiag) {
  const el = document.getElementById(pillId);
  if (!el) return;
  const prefix = pillId.replace('-vol-state', '');
  const card = document.getElementById(`${prefix}-vol-card`);
  const pctRank = volDiag && typeof volDiag.ivPctRank252 === 'number' ? volDiag.ivPctRank252 : null;
  if (pctRank === null) {
    el.textContent = 'FLAT';
    el.className = 'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
    if (card) card.style.borderColor = 'rgba(245, 158, 11, 0.35)';
    return;
  }
  if (pctRank >= 0.67) {
    el.textContent = 'HIGH';
    el.className = 'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35';
    if (card) { card.style.borderColor = 'rgba(244, 63, 94, 0.38)'; card.style.backgroundColor = 'rgba(244, 63, 94, 0.045)'; }
  } else if (pctRank <= 0.33) {
    el.textContent = 'LOW';
    el.className = 'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35';
    if (card) { card.style.borderColor = 'rgba(16, 185, 129, 0.35)'; card.style.backgroundColor = 'rgba(16, 185, 129, 0.045)'; }
  } else {
    el.textContent = 'FLAT';
    el.className = 'px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
    if (card) { card.style.borderColor = 'rgba(245, 158, 11, 0.35)'; card.style.backgroundColor = 'rgba(245, 158, 11, 0.045)'; }
  }
  el.title = `252D Vol Percentile: P${Math.round(pctRank * 100)}`;
}

function renderExpectedPct(prefix, currentPrice, bearVal, baseVal, bullVal) {
  const cur = parseNumericLevel(currentPrice);
  if (!cur) return;
  const set = (id, target) => {
    const el = document.getElementById(id);
    const t = parseNumericLevel(target);
    if (!el || t === null) return;
    const pct = ((t - cur) / cur) * 100;
    const disp = Math.abs(pct) < 0.005 ? 0 : pct;
    el.textContent = `Exp ${disp > 0 ? '+' : ''}${disp.toFixed(2)}%`;
  };
  set(`${prefix}-bear-pct`, bearVal);
  set(`${prefix}-base-pct`, baseVal);
  set(`${prefix}-bull-pct`, bullVal);
}

function renderRegimeBadge(pillId, metaId, d, fallbackPct, fearGreed, prefix) {
  const probs = DailyDigestMetrics.resolveRegimeProbs(d, fallbackPct, fearGreed);
  const pill = document.getElementById(pillId);
  if (pill) {
    if (!probs.skillActive) {
      pill.className = 'px-2 py-0.5 rounded-md text-[11px] font-mono font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
      pill.textContent = '◆ FLAT';
      pill.title = probs.driverLine || 'No statistically significant directional edge out-of-sample — showing empirical base rate.';
    } else if (probs.primaryRegime === 'BULLISH') {
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35';
      pill.textContent = `▲ BULLISH ${probs.primaryProb}%`;
    } else if (probs.primaryRegime === 'BEARISH') {
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35';
      pill.textContent = `▼ BEARISH ${probs.primaryProb}%`;
    } else {
      const lbl = (probs.primaryLabel || 'FLAT').toUpperCase();
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
      pill.textContent = `◆ ${lbl} ${probs.primaryProb}%`;
    }
    if (probs.driverLine) pill.title = probs.driverLine;
  }
  if (prefix) {
    const subEl = document.getElementById(`${prefix}-scenarios-sub`);
    if (subEl) {
      subEl.textContent = probs.skillActive ? 'Model Odds' : '5Y Base Rate';
      subEl.title = probs.skillActive
        ? 'Calibrated out-of-sample directional probabilities (sum = 100%).'
        : 'Historical 5-year daily odds — no statistically significant directional edge today (sum = 100%).';
    }
    const bearLbl = document.getElementById(`${prefix}-bear-label`);
    const baseLbl = document.getElementById(`${prefix}-base-label`);
    const bullLbl = document.getElementById(`${prefix}-bull-label`);
    if (bearLbl) bearLbl.textContent = `${probs.bearish}%`;
    if (baseLbl) baseLbl.textContent = `${probs.flat}%`;
    if (bullLbl) bullLbl.textContent = `${probs.bullish}%`;
    const setSeg = (id, p, name) => {
      const b = document.getElementById(id);
      if (!b) return;
      const pct = Math.max(0, Math.min(100, Number(p) || 0));
      b.style.width = `${pct}%`;
      b.title = `${name}: ${pct}% probability`;
      const sp = b.querySelector('span');
      if (sp) sp.textContent = pct >= 14 ? `${pct}%` : '';
    };
    setSeg(`${prefix}-bear-bar`, probs.bearish, 'Bear');
    setSeg(`${prefix}-base-bar`, probs.flat, 'Flat');
    setSeg(`${prefix}-bull-bar`, probs.bullish, 'Bull');
  }
  const metaEl = document.getElementById(metaId);
  if (metaEl) metaEl.innerHTML = '';
}

function renderQuoteStatsPanel(marketKey, assetKey, d) {
  const prefix = marketKey === 'commodities' ? 'comm' : marketKey;
  const el = document.getElementById(`${prefix}-stats-panel`);
  if (!el) return;
  const digest = window.__digestData || {};
  const q = marketKey === 'crypto' ? digest.crypto?.assets?.[assetKey] : digest[marketKey]?.[assetKey];
  const candles = Array.isArray(d?.candles) && d.candles.length ? d.candles : (q?.candles || []);
  const rawSpot = Number.isFinite(q?.price) ? q.price : (Number.isFinite(d?.usdPrice) ? d.usdPrice : (Number.isFinite(d?.price) ? d.price : null));
  const cur = marketKey === 'india' ? '₹' : '$';
  const dec = Number.isFinite(d?.decimals) ? d.decimals : (rawSpot != null && rawSpot < 1 ? 4 : 2);
  const locale = cur === '₹' ? 'en-IN' : 'en-US';
  const fmtPx = (v, fd = dec) => (v == null || !Number.isFinite(Number(v))) ? '—' : `${cur}${Number(v).toLocaleString(locale, { minimumFractionDigits: fd, maximumFractionDigits: fd })}`;
  const fmtRangePx = (v) => fmtPx(v, v != null && Math.abs(v) >= 1000 ? 0 : dec);
  const fmtInt = (v) => (v == null || !Number.isFinite(Number(v)) || v <= 0) ? '—' : Math.round(v).toLocaleString(locale);
  const fmtBig = (v) => {
    if (v == null || !Number.isFinite(Number(v)) || v <= 0) return '—';
    if (v >= 1e12) return `${cur}${(v / 1e12).toFixed(2)}T`;
    if (v >= 1e9) return `${cur}${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${cur}${(v / 1e6).toFixed(1)}M`;
    return `${cur}${Math.round(v).toLocaleString(locale)}`;
  };
  const fmtRet = (v) => (v == null || !Number.isFinite(v)) ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
  const retCls = (v) => (v == null || !Number.isFinite(v)) ? 'txt-muted' : (v > 0 ? 'text-emerald-600 dark:text-emerald-400' : (v < 0 ? 'text-rose-600 dark:text-rose-400' : 'txt-muted'));

  const valid = candles.filter((c) => c && Number.isFinite(Number(c.close)) && Number(c.close) > 0 && c.date);
  const lastC = valid.length ? valid[valid.length - 1] : null;
  const spot = rawSpot != null ? rawSpot : (lastC ? Number(lastC.close) : null);

  const retSinceCutoff = (cutoffMs) => {
    if (!valid.length || !Number.isFinite(spot)) return null;
    let base = null;
    for (let i = valid.length - 1; i >= 0; i -= 1) {
      const ms = Date.parse(`${valid[i].date.slice(0, 10)}T00:00:00Z`);
      if (ms <= cutoffMs) { base = Number(valid[i].close); break; }
    }
    if (base == null || base <= 0) return null;
    return ((spot - base) / base) * 100;
  };
  const lastMs = lastC ? Date.parse(`${lastC.date.slice(0, 10)}T00:00:00Z`) : Date.now();
  const dtSub = (fn) => { const x = new Date(lastMs); fn(x); return x.getTime(); };
  const ret1d = typeof q?.changePct === 'number' ? q.changePct : (typeof d?.rawChangePct === 'number' ? d.rawChangePct : null);
  const ret5d = retSinceCutoff(lastMs - 7 * 86400000);
  const ret1m = retSinceCutoff(dtSub((x) => x.setUTCMonth(x.getUTCMonth() - 1)));
  const ret3m = retSinceCutoff(dtSub((x) => x.setUTCMonth(x.getUTCMonth() - 3)));
  const ret6m = retSinceCutoff(dtSub((x) => x.setUTCMonth(x.getUTCMonth() - 6)));
  const retYtd = retSinceCutoff(Date.UTC(new Date(lastMs).getUTCFullYear() - 1, 11, 31));
  const ret1y = retSinceCutoff(dtSub((x) => x.setUTCFullYear(x.getUTCFullYear() - 1)));
  const ret5y = valid.length >= 2 && Number.isFinite(spot) ? ((spot - Number(valid[0].close)) / Number(valid[0].close)) * 100 : null;
  const years = valid.length >= 2 ? Math.max(0.25, (lastMs - Date.parse(`${valid[0].date.slice(0, 10)}T00:00:00Z`)) / (365.25 * 86400000)) : null;
  const cagr = years && ret5y != null && valid[0].close > 0 ? (Math.pow(spot / Number(valid[0].close), 1 / years) - 1) * 100 : null;

  const stripDefs = [
    ['1D', '1D', ret1d],
    ['5D', '1W', ret5d],
    ['1M', '1M', ret1m],
    ['3M', '3M', ret3m],
    ['6M', '6M', ret6m],
    ['YTD', 'YTD', retYtd],
    ['1Y', '1Y', ret1y],
    ['5Y', '5Y', ret5y]
  ];
  const curTf = typeof activeTimeframes !== 'undefined' ? activeTimeframes[marketKey] : '1Y';
  const stripHtml = stripDefs.map(([lbl, tf, val]) => `
    <button type="button" data-perf-tf="${tf}" class="yf-perf-btn${curTf === tf ? ' active' : ''}" title="Switch chart to ${tf}">
      <span class="text-[11px] font-bold txt-primary">${lbl}</span>
      <span class="dd-num text-[11.5px] font-semibold ${retCls(val)}">${fmtRet(val)}</span>
    </button>
  `).join('');

  // Volume, Trend, and Risk Stats
  const vols20 = valid.slice(-20).map((c) => Number(c.volume) || 0).filter((v) => v > 0);
  const avgVol20 = vols20.length ? vols20.reduce((a, b) => a + b, 0) / vols20.length : null;
  const dv20 = (marketKey === 'us' || marketKey === 'india') && avgVol20 && Number.isFinite(spot) ? avgVol20 * spot : null;
  const tech = q?.tech || null;
  const hi5y = valid.length ? Math.max(...valid.map((c) => Number(c.high) || Number(c.close))) : null;
  const lo5y = valid.length ? Math.min(...valid.map((c) => Number(c.low) || Number(c.close))) : null;
  // 1Y Max Drawdown
  const yrCut = dtSub((x) => x.setUTCFullYear(x.getUTCFullYear() - 1));
  const yrBars = valid.filter((c) => Date.parse(`${c.date.slice(0, 10)}T00:00:00Z`) >= yrCut);
  let peak = 0, maxDd = 0;
  for (const b of yrBars) {
    const cl = Number(b.close);
    if (cl > peak) peak = cl;
    if (peak > 0) {
      const dd = (cl - peak) / peak;
      if (dd < maxDd) maxDd = dd;
    }
  }
  const yz20 = q?.vol?.yz20 != null ? `${(q.vol.yz20 * 100).toFixed(1)}%` : '—';
  const ewma = q?.vol?.ewma != null ? `${(q.vol.ewma * 100).toFixed(1)}%` : '—';
  const sigAnn = q?.vol?.sigmaAnn != null ? `${(q.vol.sigmaAnn * 100).toFixed(1)}%` : '—';

  const prevClose = q?.prevClose ?? (valid.length >= 2 ? valid[valid.length - 2].close : null);
  const openPx = q?.regQuote?.open ?? lastC?.open ?? null;
  const dayRangeTxt = (q?.dayLow != null && q?.dayHigh != null) ? `${fmtPx(q.dayLow)} – ${fmtPx(q.dayHigh)}` : '—';
  const w52Txt = (q?.w52Low != null && q?.w52High != null) ? `${fmtPx(q.w52Low)} – ${fmtPx(q.w52High)}` : '—';
  const volCur = q?.volume ?? q?.volume24h ?? lastC?.volume ?? null;
  const volRowLabel = marketKey === 'crypto' ? 'Volume (24h)' : 'Volume';
  const volRowVal = marketKey === 'crypto' ? fmtBig(volCur) : fmtInt(volCur);
  const avgVolRowVal = marketKey === 'crypto' ? fmtBig(avgVol20) : fmtInt(avgVol20);
  const col2Row3 = marketKey === 'crypto'
    ? ['Market Cap', fmtBig(q?.marketCap)]
    : (marketKey === 'commodities'
      ? ['RVOL (20D)', tech?.rvol20 != null ? `${tech.rvol20.toFixed(2)}×` : '—']
      : [marketKey === 'india' ? 'Turnover (20D)' : 'Dollar Vol (20D)', fmtBig(dv20)]);

  const kv = (k, v, cls = 'txt-primary') => `<div class="yf-kv"><span class="yf-kv-label">${k}</span><span class="yf-kv-val ${cls}">${v}</span></div>`;

  el.innerHTML = `
    <div class="yf-perf-strip no-scrollbar" role="group" aria-label="Period returns">${stripHtml}</div>
    <div class="yf-stats-grid">
      <div class="yf-stats-col">
        ${kv('Previous Close', fmtPx(prevClose))}
        ${kv('Open', fmtPx(openPx))}
        ${kv("Day's Range", dayRangeTxt)}
        ${kv('52 Week Range', w52Txt)}
      </div>
      <div class="yf-stats-col">
        ${kv(volRowLabel, volRowVal)}
        ${kv('Avg. Vol (20D)', avgVolRowVal)}
        ${kv(col2Row3[0], col2Row3[1])}
        ${kv('RSI (14)', tech?.rsi14 != null ? tech.rsi14.toFixed(1) : '—', tech?.rsi14 >= 70 ? 'text-rose-600 dark:text-rose-400' : (tech?.rsi14 <= 30 ? 'text-emerald-600 dark:text-emerald-400' : 'txt-primary'))}
      </div>
      <div class="yf-stats-col">
        ${kv('EMA 20', fmtPx(tech?.ema20))}
        ${kv('EMA 50', fmtPx(tech?.ema50))}
        ${kv('5Y Range', (lo5y != null && hi5y != null) ? `${fmtRangePx(lo5y)} – ${fmtRangePx(hi5y)}` : '—')}
        ${kv('Annualized (CAGR)', fmtRet(cagr), retCls(cagr))}
      </div>
      <div class="yf-stats-col">
        ${kv('Yang-Zhang 20D', yz20)}
        ${kv('EWMA λ=0.94', ewma)}
        ${kv('1Y Max Drawdown', yrBars.length > 5 ? `${(maxDd * 100).toFixed(2)}%` : '—', 'text-rose-600 dark:text-rose-400')}
        ${kv('Fwd Ann. Vol', sigAnn)}
      </div>
    </div>`;

  // Wire clickable performance boxes straight to the chart above
  el.querySelectorAll('[data-perf-tf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tf = btn.getAttribute('data-perf-tf');
      if (typeof activeTimeframes !== 'undefined') activeTimeframes[marketKey] = tf;
      const chartTfBtn = Array.from(document.querySelectorAll(`#${prefix}-chart-container [data-cc-tf]`))
        .find((b) => b.getAttribute('data-cc-tf') === tf);
      if (chartTfBtn) chartTfBtn.click();
      el.querySelectorAll('[data-perf-tf]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
}

function renderIndiaCard(key) {
  const d = INDIA_ASSETS[key] || INDIA_ASSETS.NIFTYBEES;
  activeTickers.india = key;
  renderChips('india-chip-list', Object.keys(INDIA_ASSETS), key, (k) => renderIndiaCard(k), INDIA_ASSETS);

  document.getElementById('india-etf-name').textContent = d.name;
  document.getElementById('india-index-readout').innerHTML = d.indexReadout;
  document.getElementById('india-price').textContent = (typeof d.price === 'number' && d.price > 0)
    ? `₹${d.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—';

  const chEl = document.getElementById('india-change');
  chEl.textContent = d.changeStr;
  chEl.className = `px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('india-regime-pill', 'india-regime-meta', d, d.isPositive ? 0.8 : -0.8, window.__indiaFgScore || 56, 'india');

  document.getElementById('india-subprice').textContent = d.subprice;
  document.getElementById('india-day-range').textContent = d.dayRange;
  document.getElementById('india-52w-range').textContent = d.w52Range;
  document.getElementById('india-vix-badge').textContent = d.vixBadge;
  renderVolStatePill('india-vol-state', d.vol1d, d.volDiagnostics);
  document.getElementById('india-vol-1d').textContent = d.vol1d;
  document.getElementById('india-vol-1d-etf').textContent = d.vol1dSub;
  document.getElementById('india-vol-1w').textContent = d.vol1w;
  document.getElementById('india-vol-1w-pts').textContent = d.vol1wSub;
  document.getElementById('india-vol-band').textContent = d.volBand;
  document.getElementById('india-bear').textContent = d.bear;
  document.getElementById('india-base').textContent = d.base;
  document.getElementById('india-bull').textContent = d.bull;
  renderExpectedPct('india', d.price, d.bear, d.base, d.bull);
  const indDrParts = String(d.dayRange || '').split(/[–-]/);
  const ind52Parts = String(d.w52Range || '').split(/[–-]/);
  updateRangePin('india-day-pin', d.price, d.rawLow ?? indDrParts[0], d.rawHigh ?? indDrParts[1]);
  updateRangePin('india-52w-pin', d.price, d.raw52Low ?? ind52Parts[0], d.raw52High ?? ind52Parts[1]);
  updateTargetPin('india', document.getElementById('india-price').textContent, d.price, d.bear, d.bull, d.rawChangePct);

  const indiaCatEl = document.getElementById('india-catalysts');
  if (indiaCatEl) indiaCatEl.innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('india');
  renderOptionsStrip('india', key);

  const indiaFg = window.__indiaFgScore;
  const indiaFgLbl = document.getElementById('india-fg-label');
  if (indiaFgLbl) indiaFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(indiaFg);
  if (Number.isFinite(indiaFg)) renderFearGreedDial('india-fg-dial', indiaFg);
  renderInteractiveChart('india', 'india-chart-container', 'india-chart-ohlc', d.symbol, d.price, activeTimeframes.india, d.candles, { bear: d.bear, base: d.base, bull: d.bull, intraday: d.intraday, intraday1m: d.intraday1m }, key);
  renderQuoteStatsPanel('india', key, d);
}

function renderUSCard(key) {
  const d = US_ASSETS[key] || US_ASSETS.SPY;
  activeTickers.us = key;
  renderChips('us-chip-list', Object.keys(US_ASSETS), key, (k) => renderUSCard(k), US_ASSETS);

  const usSt = getMarketStatus('us');
  const hasExt = !usSt.open && typeof d.extPrice === 'number';
  const uqLbl = document.getElementById('us-quote-label');
  if (uqLbl) uqLbl.textContent = usSt.open ? 'Live Quote' : 'Regular Close';
  const urLbl = document.getElementById('us-range-label');
  if (urLbl) urLbl.textContent = usSt.open ? 'Day Range' : 'Session Range';
  const u52 = document.getElementById('us-52w-range');
  if (u52) {
    u52.textContent = (typeof d.raw52Low === 'number' && typeof d.raw52High === 'number')
      ? `${formatTargetUsd(d.raw52Low, 2)} – ${formatTargetUsd(d.raw52High, 2)}`
      : (d.w52Range || '—');
  }
  document.getElementById('us-etf-name').textContent = d.name;
  document.getElementById('us-index-readout').innerHTML = d.indexReadout;
  document.getElementById('us-price').textContent = (typeof d.price === 'number' && d.price > 0) ? formatTargetUsd(d.price, 2) : '—';

  const chEl = document.getElementById('us-change');
  if (typeof d.rawChange === 'number' && typeof d.rawChangePct === 'number') {
    const sign = d.rawChange >= 0 ? '+' : '-';
    chEl.textContent = `${sign}${formatTargetUsd(Math.abs(d.rawChange), 2)} (${d.rawChange >= 0 ? '+' : ''}${d.rawChangePct.toFixed(2)}%)`;
  } else {
    chEl.textContent = d.changeStr;
  }
  chEl.className = `px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  const usExtEl = document.getElementById('us-ext-quote');
  if (usExtEl) {
    const regPx = typeof d.regPrice === 'number' ? d.regPrice : d.price;
    const hasExtLive = typeof d.extPrice === 'number' && d.extPrice > 0;
    if (hasExtLive) {
      const eChg = typeof d.extChange === 'number' ? d.extChange : (d.extPrice - regPx);
      const ePct = typeof d.extChangePct === 'number' ? d.extChangePct : (regPx > 0 ? ((d.extPrice - regPx) / regPx) * 100 : 0);
      const eCls = eChg >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
      const eBg = eChg >= 0 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
      const eSgn = eChg >= 0 ? '+' : '-';
      const eLbl = d.extLabel === 'Pre-Mkt' ? 'Pre-market' : 'After hours';
      const tStr = d.extTime
        ? new Date(d.extTime).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' EST'
        : '';
      usExtEl.className = 'inline-flex items-baseline gap-1.5 pl-2.5 ml-0.5 border-l divider-line font-mono tabular-nums';
      usExtEl.innerHTML = `<span class="dd-num text-lg sm:text-xl font-bold txt-primary leading-none">${formatTargetUsd(d.extPrice, 2)}</span><span class="dd-num px-1.5 py-0.5 rounded-md text-[11px] font-bold border ${eBg}">${eSgn}${formatTargetUsd(Math.abs(eChg), 2)} (${eChg >= 0 ? '+' : ''}${ePct.toFixed(2)}%)</span><span class="text-[10px] font-mono txt-muted uppercase whitespace-nowrap">${eLbl}${tStr ? ` · ${tStr}` : ''}</span>`;
      usExtEl.title = `${eLbl} close vs regular close (${formatTargetUsd(regPx, 2)})`;
    } else {
      usExtEl.className = 'hidden';
      usExtEl.innerHTML = '';
    }
  }

  renderRegimeBadge('us-regime-pill', 'us-regime-meta', d, d.isPositive ? 0.9 : -0.9, window.__usFgScore || 34, 'us');

  document.getElementById('us-subprice').textContent = d.subprice;
  document.getElementById('us-range').textContent = (typeof d.rawLow === 'number' && typeof d.rawHigh === 'number')
    ? `${formatTargetUsd(d.rawLow, 2)} – ${formatTargetUsd(d.rawHigh, 2)}`
    : d.range;
  document.getElementById('us-vix-badge').textContent = d.vixBadge;
  renderVolStatePill('us-vol-state', d.vol1d, d.volDiagnostics);
  document.getElementById('us-vol-1d').textContent = d.vol1d;
  document.getElementById('us-vol-1d-sub').textContent = typeof d.rawMove1d === 'number' ? `±${formatTargetUsd(d.rawMove1d, 2)}` : d.vol1dSub;
  document.getElementById('us-vol-1w').textContent = d.vol1w;
  document.getElementById('us-vol-1w-sub').textContent = typeof d.rawMove1w === 'number' ? `±${formatTargetUsd(d.rawMove1w, 2)}` : d.vol1wSub;
  document.getElementById('us-vol-band').textContent = (typeof d.rawBandLow === 'number' && typeof d.rawBandHigh === 'number')
    ? `${formatTargetUsd(d.rawBandLow, 2)} – ${formatTargetUsd(d.rawBandHigh, 2)}`
    : d.volBand;

  const bearVal = typeof d.rawBear === 'number' ? d.rawBear : parseNumericLevel(d.bear);
  const baseVal = typeof d.rawBase === 'number' ? d.rawBase : parseNumericLevel(d.base);
  const bullVal = typeof d.rawBull === 'number' ? d.rawBull : parseNumericLevel(d.bull);
  document.getElementById('us-bear').textContent = bearVal !== null ? formatTargetUsd(bearVal, 2) : d.bear;
  document.getElementById('us-base').textContent = baseVal !== null ? formatTargetUsd(baseVal, 2) : d.base;
  document.getElementById('us-bull').textContent = bullVal !== null ? formatTargetUsd(bullVal, 2) : d.bull;
  renderExpectedPct('us', d.price, bearVal ?? d.bear, baseVal ?? d.base, bullVal ?? d.bull);
  updateRangePin('us-day-pin', d.price, d.rawLow, d.rawHigh);
  updateRangePin('us-52w-pin', d.price, d.raw52Low, d.raw52High);
  updateTargetPin('us', document.getElementById('us-price').textContent, d.price, bearVal ?? d.bear, bullVal ?? d.bull, d.rawChangePct);
  const ucl = document.getElementById('us-chart-label');
  if (ucl) ucl.textContent = d.symbol;

  const usCatEl = document.getElementById('us-catalysts');
  if (usCatEl) usCatEl.innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('us');
  renderOptionsStrip('us', key);

  const usFg = window.__usFgScore;
  const usFgLbl = document.getElementById('us-fg-label');
  if (usFgLbl) usFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(usFg);
  if (Number.isFinite(usFg)) renderFearGreedDial('us-fg-dial', usFg);
  renderInteractiveChart('us', 'us-chart-container', 'us-chart-ohlc', d.symbol, d.price, activeTimeframes.us, d.candles, { bear: d.bear, base: d.base, bull: d.bull, intraday: d.intraday, intraday1m: d.intraday1m }, key);
  renderQuoteStatsPanel('us', key, d);
}

function formatUsd(val, decimals) {
  return formatTargetUsd(val, decimals);
}

function renderCryptoCard(key) {
  const d = CRYPTO_ASSETS[key] || CRYPTO_ASSETS.BTC;
  activeTickers.crypto = key;
  renderChips('crypto-chip-list', Object.keys(CRYPTO_ASSETS), key, (k) => renderCryptoCard(k), CRYPTO_ASSETS);

  const isPos = d.changePct >= 0;
  document.getElementById('crypto-coin-icon').innerHTML = d.iconSvg;
  document.getElementById('crypto-name').textContent = d.name;
  document.getElementById('crypto-price').textContent = typeof d.usdPrice === 'number' ? formatUsd(d.usdPrice, d.decimals) : '—';

  const chEl = document.getElementById('crypto-change');
  chEl.textContent = `${isPos ? '+' : ''}${d.changePct.toFixed(2)}%`;
  chEl.className = `px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums border ${isPos ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('crypto-regime-pill', 'crypto-regime-meta', d, d.changePct, window.__cryptoFgScore || 12, 'crypto');

  document.getElementById('crypto-subprice').textContent = d.novPerf;
  document.getElementById('crypto-band').textContent = (typeof d.rawLow === 'number' && typeof d.rawHigh === 'number')
    ? `${formatTargetUsd(d.rawLow, d.decimals)} – ${formatTargetUsd(d.rawHigh, d.decimals)}`
    : d.band;
  document.getElementById('crypto-dominance').textContent = d.dominance;
  document.getElementById('crypto-dvol-badge').textContent = d.dvol;
  renderVolStatePill('crypto-vol-state', d.vol1d, d.volDiagnostics);
  document.getElementById('crypto-vol-1d').textContent = d.vol1d;
  document.getElementById('crypto-vol-1d-sub').textContent = typeof d.rawMove1d === 'number' ? `±${formatTargetUsd(d.rawMove1d, d.decimals)}` : d.vol1dSub;
  document.getElementById('crypto-vol-7d').textContent = d.vol7d;
  document.getElementById('crypto-vol-7d-sub').textContent = typeof d.rawMove1w === 'number' ? `±${formatTargetUsd(d.rawMove1w, d.decimals)}` : d.vol7dSub;
  const pcEl = document.getElementById('crypto-pc-ratio');
  if (pcEl) {
    const optPc = window.__optionsData?.crypto?.[key]?.putCallOiRatio;
    pcEl.textContent = Number.isFinite(optPc) ? `${optPc.toFixed(2)} (Deribit OI)` : '—';
  }
  document.getElementById('crypto-bear').textContent = typeof d.bear === 'number' ? formatUsd(d.bear, d.decimals) : '—';
  document.getElementById('crypto-base').textContent = typeof d.base === 'number' ? formatUsd(d.base, d.decimals) : '—';
  document.getElementById('crypto-bull').textContent = typeof d.bull === 'number' ? formatUsd(d.bull, d.decimals) : '—';
  renderExpectedPct('crypto', d.usdPrice, d.bear, d.base, d.bull);
  updateRangePin('crypto-day-pin', d.usdPrice, d.rawLow, d.rawHigh);
  updateTargetPin('crypto', document.getElementById('crypto-price').textContent, d.usdPrice, d.bear, d.bull, d.changePct);
  const crcl = document.getElementById('crypto-chart-label');
  if (crcl) crcl.textContent = d.symbol;

  const cryptoCatEl = document.getElementById('crypto-catalysts');
  if (cryptoCatEl) cryptoCatEl.innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('crypto');
  renderOptionsStrip('crypto', key);

  const cryptoFg = window.__cryptoFgScore;
  const cryptoFgLbl = document.getElementById('crypto-fg-label');
  if (cryptoFgLbl) cryptoFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(cryptoFg);
  if (Number.isFinite(cryptoFg)) renderFearGreedDial('crypto-fg-dial', cryptoFg);
  renderInteractiveChart('crypto', 'crypto-chart-container', 'crypto-chart-ohlc', d.symbol, d.usdPrice, activeTimeframes.crypto, d.candles, { bear: d.bear, base: d.base, bull: d.bull, intraday: d.intraday, intraday1m: d.intraday1m }, key);
  renderQuoteStatsPanel('crypto', key, d);
}

function renderCommoditiesCard(key) {
  const d = COMMODITIES_ASSETS[key] || COMMODITIES_ASSETS.GOLD;
  activeTickers.commodities = key;
  renderChips('comm-chip-list', Object.keys(COMMODITIES_ASSETS), key, (k) => renderCommoditiesCard(k), COMMODITIES_ASSETS);

  document.getElementById('comm-icon').textContent = d.icon;
  document.getElementById('comm-name').textContent = d.name;
  document.getElementById('comm-unit-readout').innerHTML = d.unitReadout;
  document.getElementById('comm-price').textContent = typeof d.price === 'number' ? formatUsd(d.price, d.decimals) : '—';

  const chEl = document.getElementById('comm-change');
  if (typeof d.rawChange === 'number' && typeof d.rawChangePct === 'number') {
    const sign = d.rawChange >= 0 ? '+' : '-';
    chEl.textContent = `${sign}${formatTargetUsd(Math.abs(d.rawChange), d.decimals)} (${d.rawChange >= 0 ? '+' : ''}${d.rawChangePct.toFixed(2)}%)`;
  } else {
    chEl.textContent = d.changeStr;
  }
  chEl.className = `px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('comm-regime-pill', 'comm-regime-meta', d, d.isPositive ? 0.9 : -0.9, d.fgScore || 55, 'comm');

  document.getElementById('comm-subprice').textContent = d.subprice;
  document.getElementById('comm-day-range').textContent = (typeof d.rawLow === 'number' && typeof d.rawHigh === 'number')
    ? `${formatTargetUsd(d.rawLow, d.decimals)} – ${formatTargetUsd(d.rawHigh, d.decimals)}`
    : d.dayRange;
  document.getElementById('comm-52w-range').textContent = (typeof d.raw52Low === 'number' && typeof d.raw52High === 'number')
    ? `${formatTargetUsd(d.raw52Low, d.decimals)} – ${formatTargetUsd(d.raw52High, d.decimals)}`
    : d.w52Range;
  document.getElementById('comm-fg-label').textContent = d.fgLabel;
  document.getElementById('comm-iv-badge').textContent = d.ivBadge;
  renderVolStatePill('comm-vol-state', d.vol1d, d.volDiagnostics);
  document.getElementById('comm-vol-1d').textContent = d.vol1d;
  document.getElementById('comm-vol-1d-sub').textContent = typeof d.rawMove1d === 'number' ? `±${formatTargetUsd(d.rawMove1d, d.decimals)}` : d.vol1dSub;
  document.getElementById('comm-vol-1w').textContent = d.vol1w;
  document.getElementById('comm-vol-1w-sub').textContent = typeof d.rawMove1w === 'number' ? `±${formatTargetUsd(d.rawMove1w, d.decimals)}` : d.vol1wSub;
  document.getElementById('comm-vol-band').textContent = (typeof d.rawBandLow === 'number' && typeof d.rawBandHigh === 'number')
    ? `${formatTargetUsd(d.rawBandLow, d.decimals)} – ${formatTargetUsd(d.rawBandHigh, d.decimals)}`
    : d.volBand;

  const cBearVal = typeof d.rawBear === 'number' ? d.rawBear : parseNumericLevel(d.bear);
  const cBaseVal = typeof d.rawBase === 'number' ? d.rawBase : parseNumericLevel(d.base);
  const cBullVal = typeof d.rawBull === 'number' ? d.rawBull : parseNumericLevel(d.bull);
  document.getElementById('comm-bear').textContent = cBearVal !== null ? formatTargetUsd(cBearVal, d.decimals) : d.bear;
  document.getElementById('comm-base').textContent = cBaseVal !== null ? formatTargetUsd(cBaseVal, d.decimals) : d.base;
  document.getElementById('comm-bull').textContent = cBullVal !== null ? formatTargetUsd(cBullVal, d.decimals) : d.bull;
  renderExpectedPct('comm', d.price, cBearVal ?? d.bear, cBaseVal ?? d.base, cBullVal ?? d.bull);
  updateRangePin('comm-day-pin', d.price, d.rawLow, d.rawHigh);
  updateRangePin('comm-52w-pin', d.price, d.raw52Low, d.raw52High);
  updateTargetPin('comm', document.getElementById('comm-price').textContent, d.price, cBearVal ?? d.bear, cBullVal ?? d.bull, d.rawChangePct);
  const cmcl = document.getElementById('comm-chart-label');
  if (cmcl) cmcl.textContent = d.symbol;

  const commCatEl = document.getElementById('comm-catalysts');
  if (commCatEl) commCatEl.innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('comm');
  renderOptionsStrip('commodities', key);

  if (Number.isFinite(d.fgScore)) renderFearGreedDial('comm-fg-dial', d.fgScore);
  renderInteractiveChart('commodities', 'comm-chart-container', 'comm-chart-ohlc', d.symbol, d.price, activeTimeframes.commodities, d.candles, { bear: d.bear, base: d.base, bull: d.bull, intraday: d.intraday, intraday1m: d.intraday1m }, key);
  renderQuoteStatsPanel('commodities', key, d);
}

function renderAstroCard() {
  const signObj = ASTRO_SIGNS.find((s) => s.key === activeAstroSign) || ASTRO_SIGNS[1];
  const data = getAstroContent(activeAstroSign, activeAstroSys, activeAstroDay);

  document.getElementById('astro-glyph').textContent = signObj.glyph;
  document.getElementById('astro-system-kicker').textContent = data.kicker;
  document.getElementById('astro-title').textContent = data.title;
  document.getElementById('astro-lucky-num').textContent = data.luckyNum;
  document.getElementById('astro-lucky-color').textContent = data.luckyColor;
  document.getElementById('astro-color-swatch').style.backgroundColor = data.swatch;
  const srcBadge = document.getElementById('astro-source-badge');
  if (srcBadge) {
    srcBadge.textContent = data.sourceLabel || '';
    srcBadge.classList.toggle('hidden', !data.sourceLabel);
  }

  const esc = DailyDigestMetrics.escapeHtml;
  document.getElementById('astro-telemetry').innerHTML = data.telemetry.map((t) => `
    <div>
      <span class="block text-[12px] uppercase txt-muted">${esc(t.label)}</span>
      <strong class="txt-primary mt-0.5 block">${esc(t.value)}</strong>
    </div>
  `).join('');

  const badgeMap = {
    emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
  };

  document.getElementById('astro-blocks').innerHTML = data.blocks.map((b) => `
    <div class="p-5 rounded-2xl inner-panel space-y-2">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-base font-bold txt-primary">${esc(b.title)}</h3>
        <span class="px-2 py-0.5 rounded-md text-[12px] font-mono font-bold border ${badgeMap[b.color] || badgeMap.amber}">${esc(b.tag)}</span>
      </div>
      <p class="text-sm txt-secondary leading-relaxed">${esc(b.body)}</p>
    </div>
  `).join('');

  document.getElementById('astro-footer').textContent = data.footer;
}

function renderNewsCard() {
  const catColors = {
    MARKETS: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    WORLD: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    US: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    INDIA: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    STEM: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
  };
  const esc = DailyDigestMetrics.escapeHtml;
  const safeUrl = DailyDigestMetrics.safeHttpUrl;
  const renderItem = (n) => `
    <article class="p-5 rounded-2xl inner-panel flex flex-col justify-between gap-3">
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2 text-[12px] font-mono">
          <span class="px-2 py-0.5 rounded-md font-bold border ${catColors[n.cat] || ''}">${esc(n.cat)} &bull; ${esc(n.tag)}</span>
          <span class="txt-muted">${esc(n.time)}</span>
        </div>
        <h3 class="text-base font-bold txt-primary leading-snug">${n.link ? `<a href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener noreferrer" class="hover:underline">${esc(n.title)}</a>` : esc(n.title)}</h3>
        <p class="text-sm txt-secondary leading-relaxed">${esc(n.summary)}</p>
      </div>
    </article>
  `;

  // Gather live market catalysts moved from the 4 market tabs into the News card
  const md = window.__digestData?.marketDrivers || {};
  const marketItems = [
    ['U.S. MARKETS', md.us || []],
    ['INDIA MARKETS', md.india || []],
    ['CRYPTO', md.crypto || []],
    ['COMMODITIES', md.commodities || []]
  ].flatMap(([tag, list]) => list.map((d) => ({
    cat: 'MARKETS',
    tag,
    time: d.time || '',
    title: d.title || '',
    summary: d.summary || '',
    link: d.link || ''
  })));

  const buckets = window.__newsBuckets;
  if (buckets && !Array.isArray(buckets)) {
    const allCount = marketItems.length + (buckets.world?.length || 0) + (buckets.us?.length || 0) + (buckets.india?.length || 0) + (buckets.stem?.length || 0);
    const bucketCounts = { ALL: allCount, MARKETS: marketItems.length, WORLD: buckets.world?.length || 0, US: buckets.us?.length || 0, INDIA: buckets.india?.length || 0, STEM: buckets.stem?.length || 0 };
    document.querySelectorAll('.news-tab').forEach((btn) => {
      const k = btn.getAttribute('data-news-cat');
      if (bucketCounts[k] !== undefined) {
        const label = k === 'US' ? 'U.S.' : k;
        btn.textContent = `${label} (${bucketCounts[k]})`;
      }
    });

    const grid = document.getElementById('news-grid');
    if (activeNewsCat === 'ALL') {
      const sections = [
        { title: 'Market Catalysts (U.S. · India · Crypto · Commodities)', list: marketItems },
        { title: 'World', list: buckets.world || [] },
        { title: 'U.S.', list: buckets.us || [] },
        { title: 'India', list: buckets.india || [] },
        { title: 'STEM Highlights', list: buckets.stem || [] }
      ].filter((s) => s.list.length > 0);
      grid.className = 'space-y-5';
      grid.innerHTML = sections.length
        ? sections.map((sec) => `
          <div class="space-y-2.5">
            <div class="text-xs font-mono uppercase tracking-wider txt-muted font-bold">${sec.title} (${sec.list.length})</div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${sec.list.map(renderItem).join('')}</div>
          </div>
        `).join('')
        : '<p class="text-sm font-mono txt-muted">Fetching live headlines...</p>';
      document.getElementById('news-count-label').textContent = `Showing ${allCount} briefs across 5 buckets`;
      return;
    }
    if (activeNewsCat === 'MARKETS') {
      grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';
      grid.innerHTML = marketItems.map(renderItem).join('');
      document.getElementById('news-count-label').textContent = `Showing ${marketItems.length} market catalysts`;
      return;
    }
    const keyMap = { WORLD: 'world', US: 'us', INDIA: 'india', STEM: 'stem' };
    const filtered = buckets[keyMap[activeNewsCat]] || [];
    grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';
    grid.innerHTML = filtered.map(renderItem).join('');
    document.getElementById('news-count-label').textContent = `Showing ${filtered.length} brief${filtered.length === 1 ? '' : 's'}`;
    return;
  }

  const items = activeNewsCat === 'ALL' ? NEWS_ITEMS : NEWS_ITEMS.filter((n) => n.cat === activeNewsCat);
  const grid = document.getElementById('news-grid');
  grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';
  grid.innerHTML = items.length ? items.map(renderItem).join('') : '<p class="text-sm font-mono txt-muted">Fetching live headlines...</p>';
  document.getElementById('news-count-label').textContent = items.length ? `Showing ${items.length} brief${items.length === 1 ? '' : 's'}` : 'Loading live briefs...';
}
