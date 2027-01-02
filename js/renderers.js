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

function renderOptionsRightRail(marketKey, assetKey) {
  const prefix = marketKey === 'commodities' ? 'comm' : marketKey;
  const el = document.getElementById(`${prefix}-options-rail`);
  if (!el) return;
  const esc = DailyDigestMetrics.escapeHtml;
  const opt = window.__optionsData?.[marketKey]?.[assetKey] || null;
  const digest = window.__digestData || {};
  const q = marketKey === 'crypto' ? digest.crypto?.assets?.[assetKey] : digest[marketKey]?.[assetKey];
  const cur = opt?.currency || (marketKey === 'india' ? '₹' : '$');
  const spot = Number.isFinite(opt?.spot) ? opt.spot : (Number.isFinite(q?.price) ? q.price : null);

  const fmtPx = (v, d = 0) => (v == null || !Number.isFinite(Number(v)))
    ? '—'
    : `${cur}${Number(v).toLocaleString(cur === '₹' ? 'en-IN' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  const fmtCnt = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '0';
    const a = Math.abs(v);
    if (a >= 1e6) return `${(a / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}K`;
    return `${Math.round(a)}`;
  };
  const fmtGex = (v) => {
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const a = Math.abs(v), s = v < 0 ? '-' : '+';
    if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(1)}M`;
    if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(0)}K`;
    return `${s}$${Math.round(a)}`;
  };

  if (opt && opt.chainAvailable && Array.isArray(opt.smile) && opt.smile.length) {
    const netGex = Number(opt.netGex);
    const isLongGamma = Number.isFinite(netGex) && netGex >= 0;
    const regimePill = Number.isFinite(netGex)
      ? (isLongGamma
        ? '<span class="px-2 py-0.5 rounded text-[10.5px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">Long Gamma</span>'
        : '<span class="px-2 py-0.5 rounded text-[10.5px] font-mono font-bold uppercase bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">Short Gamma</span>')
      : '';
    const regimeHint = Number.isFinite(netGex)
      ? (isLongGamma
        ? 'Dealers dampen swings (buy dips, sell rallies).'
        : 'Dealers amplify swings (hedge into momentum).')
      : '';
    const gexCls = isLongGamma ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
    const skewVal = opt.skew25Delta;
    const skewTxt = Number.isFinite(skewVal) ? `${skewVal > 0 ? '+' : ''}${(skewVal * 100).toFixed(1)}%` : '—';
    const skewCls = skewVal > 0.02 ? 'text-rose-600 dark:text-rose-400' : (skewVal < -0.02 ? 'text-emerald-600 dark:text-emerald-400' : 'txt-primary');
    const pWall = parseNumericLevel(opt.putWall);
    const cWall = parseNumericLevel(opt.callWall);
    const wallPct = (spot != null && pWall != null && cWall != null && cWall > pWall)
      ? Math.max(4, Math.min(96, ((spot - pWall) / (cWall - pWall)) * 100))
      : 50;
    const expTxt = opt.primaryExpiry ? `${opt.primaryExpiry}${opt.dte != null ? ` · ${Math.round(opt.dte)}d` : ''}` : '';
    const decStrike = spot != null && spot < 10 ? 2 : 0;

    // Pick nearest 9 active strikes around spot for the OI Ladder
    const withOi = opt.smile.filter((s) => (Number(s.callOi) || 0) + (Number(s.putOi) || 0) > 0);
    const sortedByDist = [...withOi].sort((a, b) => Math.abs(a.strike - (spot || 0)) - Math.abs(b.strike - (spot || 0)));
    const ladder = sortedByDist.slice(0, 9).sort((a, b) => b.strike - a.strike);
    const maxOi = Math.max(1, ...ladder.map((s) => Math.max(Number(s.putOi) || 0, Number(s.callOi) || 0)));
    const spotStrike = spot != null && ladder.length
      ? ladder.reduce((best, s) => Math.abs(s.strike - spot) < Math.abs(best.strike - spot) ? s : best, ladder[0]).strike
      : null;

    const ladderHtml = ladder.map((s) => {
      const pOi = Number(s.putOi) || 0;
      const cOi = Number(s.callOi) || 0;
      const pPct = Math.round((pOi / maxOi) * 100);
      const cPct = Math.round((cOi / maxOi) * 100);
      const isSpot = s.strike === spotStrike;
      const badges = [];
      if (s.strike === opt.putWall) badges.push('<span class="opt-tag bg-rose-500/15 text-rose-700 dark:text-rose-300">PW</span>');
      if (s.strike === opt.callWall) badges.push('<span class="opt-tag bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">CW</span>');
      if (s.strike === opt.maxPain && badges.length < 1) badges.push('<span class="opt-tag bg-amber-500/15 text-amber-700 dark:text-amber-300">MP</span>');
      return `<div class="opt-ladder-row${isSpot ? ' is-spot' : ''}" title="Strike ${fmtPx(s.strike, decStrike)}: Put OI ${fmtCnt(pOi)} · Call OI ${fmtCnt(cOi)} · GEX ${fmtGex(s.netGex)}">
        <span class="dd-num font-bold txt-primary whitespace-nowrap">${fmtPx(s.strike, decStrike)} ${badges.join('')}</span>
        <span class="opt-bar-wrap-l"><span class="opt-bar-put" style="width:${pPct}%"></span></span>
        <span class="opt-bar-axis"></span>
        <span class="opt-bar-wrap-r"><span class="opt-bar-call" style="width:${cPct}%"></span></span>
        <span class="dd-num text-[11px] font-semibold text-right ${pOi >= cOi ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${pOi >= cOi ? `${fmtCnt(pOi)} P` : `${fmtCnt(cOi)} C`}</span>
      </div>`;
    }).join('');

    // Top 5 strikes by |netGex|
    const topGex = [...opt.smile]
      .filter((s) => Number.isFinite(Number(s.netGex)) && Number(s.netGex) !== 0)
      .sort((a, b) => Math.abs(b.netGex) - Math.abs(a.netGex))
      .slice(0, 5);
    const maxAbsGex = Math.max(1, ...topGex.map((s) => Math.abs(s.netGex)));
    const gexRowsHtml = topGex.map((s) => {
      const g = Number(s.netGex);
      const pos = g >= 0;
      const pct = Math.max(8, Math.round((Math.abs(g) / maxAbsGex) * 100));
      return `<div class="flex items-center gap-2 text-[11.5px]">
        <span class="dd-num font-bold txt-primary w-14 shrink-0">${fmtPx(s.strike, decStrike)}</span>
        <span class="flex-1 h-2 rounded-full bg-[var(--bg-inner)] overflow-hidden">
          <span class="block h-full rounded-full ${pos ? 'bg-emerald-500' : 'bg-rose-500'}" style="width:${pct}%"></span>
        </span>
        <span class="dd-num font-semibold w-16 text-right shrink-0 ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${fmtGex(g)}</span>
      </div>`;
    }).join('');

    // Term structure mini bars
    const ts = Array.isArray(opt.termStructure) ? opt.termStructure.slice(0, 8) : [];
    const tsMin = ts.length ? Math.min(...ts.map((t) => Number(t.atmIv) || 0)) : 0;
    const tsMax = ts.length ? Math.max(...ts.map((t) => Number(t.atmIv) || 0)) : 1;
    const tsBack = ts.length >= 2 && ts[0].atmIv > ts[ts.length - 1].atmIv + 0.005;
    const tsHtml = ts.length ? `
      <div class="pt-2.5 border-t divider-line">
        <div class="flex items-center justify-between text-[11px] font-mono mb-1">
          <span class="uppercase font-semibold txt-muted">IV Term Curve</span>
          <span class="${tsBack ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'} font-semibold">${tsBack ? 'Backwardation' : 'Contango'}</span>
        </div>
        <div class="opt-term-bars">
          ${ts.map((t) => {
            const iv = Number(t.atmIv) || 0;
            const hPct = tsMax > tsMin ? Math.max(18, Math.round(((iv - tsMin) / (tsMax - tsMin)) * 100)) : 60;
            const dLbl = `${Math.round(t.dte)}d`;
            return `<div class="opt-term-col" title="${esc(`${t.expiry} (${dLbl}): ${(iv * 100).toFixed(1)}% IV`)}">
              <div class="opt-term-bar${tsBack ? ' !bg-rose-500/75' : ''}" style="height:${hPct}%"></div>
              <span class="dd-num text-[10px] txt-muted leading-none">${dLbl}</span>
            </div>`;
          }).join('')}
        </div>
      </div>` : '';

    el.innerHTML = `
      <div class="terminal-card rounded-xl p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary">Options Positioning</h3>
          ${regimePill}
        </div>
        ${regimeHint ? `<p class="text-[11.5px] txt-secondary leading-snug">${regimeHint}</p>` : ''}
        <div class="opt-rail-kpi-grid">
          <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">Net GEX</div><div class="dd-num text-sm font-bold ${gexCls} mt-0.5">${fmtGex(netGex)}</div></div>
          <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">Gamma Flip</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${fmtPx(opt.gammaFlip, decStrike)}</div></div>
          <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">P/C OI Ratio</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${opt.putCallOiRatio != null ? opt.putCallOiRatio.toFixed(2) : '—'}</div><div class="text-[10.5px] font-mono txt-muted">${fmtCnt(opt.totalPutOi)}P / ${fmtCnt(opt.totalCallOi)}C</div></div>
          <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">25Δ Skew</div><div class="dd-num text-sm font-bold ${skewCls} mt-0.5">${skewTxt}</div><div class="text-[10.5px] font-mono txt-muted">P/C Vol ${opt.putCallVolRatio != null ? opt.putCallVolRatio.toFixed(2) : '—'}</div></div>
        </div>
        ${(pWall != null && cWall != null) ? `
          <div class="pt-1.5 border-t divider-line space-y-1">
            <div class="flex items-center justify-between text-[11px] font-mono">
              <span class="text-rose-600 dark:text-rose-400 font-semibold">PW ${fmtPx(pWall, decStrike)}</span>
              <span class="txt-muted">MP <strong class="dd-num txt-primary">${fmtPx(opt.maxPain, decStrike)}</strong></span>
              <span class="text-emerald-600 dark:text-emerald-400 font-semibold">CW ${fmtPx(cWall, decStrike)}</span>
            </div>
            <div class="yf-range-track" style="height:6px;background:linear-gradient(90deg,rgba(244,63,94,0.38),rgba(16,185,129,0.38));"><span class="yf-range-pin" style="left:${wallPct.toFixed(1)}%;"></span></div>
          </div>` : ''}
      </div>

      <div class="terminal-card rounded-xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary">Strike OI Walls</h3>
          <span class="text-[10.5px] font-mono txt-muted">${esc(expTxt)}</span>
        </div>
        <div class="flex items-center justify-between text-[10.5px] font-mono txt-muted pb-1 border-b divider-line">
          <span>Strike</span>
          <span class="flex items-center gap-2"><span class="text-rose-600 dark:text-rose-400">◀ Put OI</span><span class="text-emerald-600 dark:text-emerald-400">Call OI ▶</span></span>
          <span>Dom</span>
        </div>
        <div class="space-y-0.5">${ladderHtml || '<p class="text-xs txt-muted py-2">No active strikes near spot.</p>'}</div>
      </div>

      <div class="terminal-card rounded-xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary">Top Dealer Gamma</h3>
          <span class="text-[10.5px] font-mono txt-muted">${esc(opt.source || '')}</span>
        </div>
        <div class="space-y-1.5">${gexRowsHtml || '<p class="text-xs txt-muted">No GEX data available.</p>'}</div>
        ${tsHtml}
      </div>`;
    return;
  }

  // Honest fallback when no free public strike chain exists (India / Commodities)
  const b1 = q?.bands?.d1;
  const bw = q?.bands?.w1;
  const bm = q?.bands?.m1;
  const bq = q?.bands?.q1;
  const ivAnn = opt?.atmIv ?? q?.vol?.sigmaAnn ?? null;
  const vrp = opt?.vrp ?? q?.volDiagnostics?.vrp ?? null;
  const ivRank = q?.volDiagnostics?.ivRank252 ?? null;
  const dd1y = q?.tech?.risk252?.maxDrawdown ?? null;
  const sharpe = q?.tech?.risk252?.sharpe ?? null;
  const reason = marketKey === 'india'
    ? 'Live NSE strike-level chain is blocked from remote hosts. Showing implied/factor vol & risk envelope.'
    : 'No free public strike-level options chain for this market. Showing implied vol & risk envelope.';
  el.innerHTML = `
    <div class="terminal-card rounded-xl p-3 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary">Options &amp; Vol Context</h3>
        <span class="px-2 py-0.5 rounded text-[10.5px] font-mono uppercase inner-panel txt-muted">No Chain</span>
      </div>
      <p class="text-[11.5px] txt-secondary leading-snug">${reason}</p>
      <div class="opt-rail-kpi-grid">
        <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">Ann. Vol / IV</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${ivAnn != null ? `${(ivAnn * 100).toFixed(1)}%` : '—'}</div></div>
        <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">VRP</div><div class="dd-num text-sm font-bold ${vrp != null ? (vrp >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400') : 'txt-primary'} mt-0.5">${vrp != null ? `${vrp >= 0 ? '+' : ''}${Math.round(vrp * 10000)} bps` : '—'}</div></div>
        <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">IV Rank (1Y)</div><div class="dd-num text-sm font-bold txt-primary mt-0.5">${ivRank != null ? `${Math.round(ivRank * 100)}%` : '—'}</div></div>
        <div class="opt-rail-kpi"><div class="text-[10.5px] font-mono uppercase txt-muted">95% 1D VaR</div><div class="dd-num text-sm font-bold text-rose-600 dark:text-rose-400 mt-0.5">${b1?.var95Pct != null ? `-${(b1.var95Pct * 100).toFixed(2)}%` : '—'}</div></div>
      </div>
    </div>
    <div class="terminal-card rounded-xl p-3 space-y-1">
      <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary pb-1.5 border-b divider-line">Expected Move Envelope</h3>
      <div class="yf-kv"><span class="yf-kv-label text-xs">1D (±1σ)</span><span class="yf-kv-val text-xs">${b1 ? `${fmtPx(b1.low68, 0)} – ${fmtPx(b1.high68, 0)}` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">1W (±1σ)</span><span class="yf-kv-val text-xs">${bw ? `${fmtPx(bw.low68, 0)} – ${fmtPx(bw.high68, 0)}` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">1M (±1σ)</span><span class="yf-kv-val text-xs">${bm ? `${fmtPx(bm.low68, 0)} – ${fmtPx(bm.high68, 0)}` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">3M (±1σ)</span><span class="yf-kv-val text-xs">${bq ? `${fmtPx(bq.low68, 0)} – ${fmtPx(bq.high68, 0)}` : '—'}</span></div>
    </div>
    <div class="terminal-card rounded-xl p-3 space-y-1">
      <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary pb-1.5 border-b divider-line">Tail Risk &amp; Return</h3>
      <div class="yf-kv"><span class="yf-kv-label text-xs">95% 1D ES (CVaR)</span><span class="yf-kv-val text-xs text-rose-600 dark:text-rose-400">${b1?.es95Pct != null ? `-${(b1.es95Pct * 100).toFixed(2)}%` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">99% 1D VaR</span><span class="yf-kv-val text-xs text-rose-600 dark:text-rose-400">${b1?.var99Pct != null ? `-${(b1.var99Pct * 100).toFixed(2)}%` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">1Y Max Drawdown</span><span class="yf-kv-val text-xs text-rose-600 dark:text-rose-400">${dd1y != null ? `${(dd1y * 100).toFixed(2)}%` : '—'}</span></div>
      <div class="yf-kv"><span class="yf-kv-label text-xs">1Y Sharpe Ratio</span><span class="yf-kv-val text-xs">${sharpe != null ? sharpe.toFixed(2) : '—'}</span></div>
    </div>`;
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
  renderOptionsRightRail('india', key);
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
      usExtEl.className = 'inline-flex items-center gap-1.5 pl-2 ml-0.5 border-l divider-line font-mono tabular-nums whitespace-nowrap shrink-0';
      usExtEl.innerHTML = `<span class="dd-num text-lg sm:text-xl font-bold txt-primary leading-none">${formatTargetUsd(d.extPrice, 2)}</span><span class="dd-num px-1.5 py-0.5 rounded-md text-[11px] font-bold border ${eBg}">${eSgn}${formatTargetUsd(Math.abs(eChg), 2)} (${eChg >= 0 ? '+' : ''}${ePct.toFixed(2)}%)</span><span class="text-[10px] font-mono txt-muted uppercase whitespace-nowrap">${eLbl}</span>`;
      usExtEl.title = `${eLbl}${tStr ? ` (${tStr})` : ''} vs regular close (${formatTargetUsd(regPx, 2)})`;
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
  renderOptionsRightRail('us', key);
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
  renderOptionsRightRail('crypto', key);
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
  renderOptionsRightRail('commodities', key);
}

function decodeHtmlEntities(str) {
  if (typeof str !== 'string' || !str.includes('&')) return str || '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
    });
}

function getMoonPhaseInfo(moonLon, sunLon) {
  if (!Number.isFinite(moonLon) || !Number.isFinite(sunLon)) return null;
  const angle = ((moonLon - sunLon) % 360 + 360) % 360;
  const illum = Math.round(((1 - Math.cos((angle * Math.PI) / 180)) / 2) * 100);
  let name = 'New Moon';
  if (angle < 22.5 || angle >= 337.5) name = 'New Moon';
  else if (angle < 67.5) name = 'Waxing Crescent';
  else if (angle < 112.5) name = 'First Quarter';
  else if (angle < 157.5) name = 'Waxing Gibbous';
  else if (angle < 202.5) name = 'Full Moon';
  else if (angle < 247.5) name = 'Waning Gibbous';
  else if (angle < 292.5) name = 'Last Quarter';
  else name = 'Waning Crescent';
  return { angle, illum, name };
}

function renderHeaderPinnedAstro() {
  if (activeTab !== 'astro') return;
  const wrap = document.getElementById('header-pinned-tickers');
  if (!wrap) return;
  const esc = DailyDigestMetrics.escapeHtml;
  wrap.innerHTML = ASTRO_SIGNS.map((s) => {
    const isActive = s.key === activeAstroSign;
    const west = s.vedic.match(/\(([^)]+)\)/)?.[1] || s.key;
    const shortCode = west.slice(0, 3).toUpperCase();
    const subLabel = activeAstroSys === 'WESTERN' ? west : s.vedic.split(' (')[0];
    return `<button type="button" data-astro-quick-sign="${s.key}" title="${esc(s.vedic)}" class="yf-pinned-item yf-pinned-astro${isActive ? ' active' : ''}">
      <span class="flex items-center gap-2 min-w-0">
        <span class="text-base leading-none ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'txt-muted'}">${esc(s.glyph)}</span>
        <span class="flex flex-col items-start gap-0.5 min-w-0">
          <span class="text-xs font-mono font-bold tracking-tight leading-tight ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'txt-primary'}">${esc(shortCode)}</span>
          <span class="text-[10.5px] txt-secondary leading-tight">${esc(subLabel)}</span>
        </span>
      </span>
    </button>`;
  }).join('');
  wrap.querySelectorAll('[data-astro-quick-sign]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSign = btn.getAttribute('data-astro-quick-sign');
      if (!nextSign || nextSign === activeAstroSign) return;
      activeAstroSign = nextSign;
      try { localStorage.setItem('dd_astro_sign', activeAstroSign); } catch (err) {}
      renderAstroCard();
      if (typeof refreshLiveAstro === 'function') refreshLiveAstro(activeAstroSign, activeAstroDay);
    });
  });
}

function renderHeaderPinnedNews(counts) {
  if (activeTab !== 'intel') return;
  const wrap = document.getElementById('header-pinned-tickers');
  if (!wrap) return;
  const defs = [
    ['ALL', 'ALL', 'All stories'],
    ['MARKETS', 'MARKETS', 'Market news'],
    ['WORLD', 'WORLD', 'Global'],
    ['US', 'U.S.', 'United States'],
    ['INDIA', 'INDIA', 'Markets & policy'],
    ['STEM', 'STEM', 'Science & tech']
  ];
  wrap.innerHTML = defs.map(([k, lbl, sub]) => {
    const isActive = activeNewsCat === k;
    const cnt = counts?.[k];
    return `<button type="button" data-pinned-news-cat="${k}" class="yf-pinned-item yf-pinned-news${isActive ? ' active' : ''}">
      <span class="flex flex-col items-start gap-0.5 min-w-0">
        <span class="flex items-baseline gap-1.5 leading-tight">
          <span class="text-xs font-mono font-bold tracking-tight ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'txt-primary'}">${lbl}</span>
          ${cnt !== undefined ? `<span class="dd-num text-[11px] font-semibold ${isActive ? 'text-emerald-700 dark:text-emerald-400' : 'txt-muted'}">${cnt}</span>` : ''}
        </span>
        <span class="text-[10.5px] txt-secondary leading-tight">${sub}</span>
      </span>
    </button>`;
  }).join('');
  wrap.querySelectorAll('[data-pinned-news-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeNewsCat = btn.getAttribute('data-pinned-news-cat');
      renderNewsCard();
    });
  });
}

function renderMoonPhaseSvg(angleDeg) {
  const a = ((Number(angleDeg) || 0) % 360 + 360) % 360;
  const r = 10;
  const cx = 12, cy = 12;
  const rad = (a * Math.PI) / 180;
  // Terminator horizontal radius (cos(0)=1 new, cos(90)=0 quarter, cos(180)=-1 full)
  const rx = Math.abs(Math.cos(rad)) * r;
  const waxing = a <= 180;
  // Outer lit semicircle + inner elliptical terminator arc
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = (a < 90 || (a > 180 && a < 270))
    ? (waxing ? 0 : 1)
    : (waxing ? 1 : 0);
  const dPath = (a < 3 || a > 357)
    ? ''
    : ((a > 177 && a < 183)
      ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`
      : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r}`);
  return `<svg class="w-6 h-6 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="1" stroke-opacity="0.35"/>
    ${dPath ? `<path d="${dPath}" fill="#d97706" opacity="0.92"/>` : ''}
  </svg>`;
}

const HOUSE_MEANINGS = [
  'self, energy & personal direction',
  'finances, values & stability',
  'communication, learning & short trips',
  'home, family & emotional base',
  'creativity, romance & risk-taking',
  'work routine, health & problem-solving',
  'partnerships, contracts & others',
  'shared money, change & deep focus',
  'big picture, travel & study',
  'career, reputation & leadership',
  'networks, goals & teamwork',
  'rest, reflection & letting go'
];

const PLANET_THEMES = {
  sun: 'Focus & drive',
  moon: 'Mood & instincts',
  mercury: 'Thinking & talks',
  venus: 'Love & spending',
  mars: 'Action & energy',
  jupiter: 'Growth & luck',
  saturn: 'Discipline & limits',
  rahu: 'Ambition & pull'
};

function ordSuffix(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function renderZodiacWheelSvg(planets, activeSignKey, isVedic) {
  const size = 280, cx = 140, cy = 140;
  const rOuter = 128, rSignIn = 100, rPlanet = 80, rAspect = 62;
  const activeIdx = Math.max(0, ASTRO_SIGNS.findIndex((s) => s.key === activeSignKey));
  const rotOffset = 180 - activeIdx * 30;
  const toXY = (lonDeg, r) => {
    const rad = ((lonDeg + rotOffset) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy - r * Math.sin(rad)];
  };

  let sectors = '';
  for (let i = 0; i < 12; i++) {
    const sign = ASTRO_SIGNS[i];
    const a0 = i * 30, a1 = (i + 1) * 30;
    const [x1, y1] = toXY(a0, rOuter);
    const [x2, y2] = toXY(a1, rOuter);
    const [x3, y3] = toXY(a1, rSignIn);
    const [x4, y4] = toXY(a0, rSignIn);
    const isSel = i === activeIdx;
    const fill = isSel ? 'rgba(217,119,6,0.22)' : (i % 2 === 0 ? 'rgba(148,163,184,0.06)' : 'transparent');
    sectors += `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} A${rOuter},${rOuter} 0 0,0 ${x2.toFixed(1)},${y2.toFixed(1)} L${x3.toFixed(1)},${y3.toFixed(1)} A${rSignIn},${rSignIn} 0 0,1 ${x4.toFixed(1)},${y4.toFixed(1)} Z" fill="${fill}" stroke="currentColor" stroke-opacity="0.18" stroke-width="0.9"/>`;
    const [gx, gy] = toXY(a0 + 15, (rOuter + rSignIn) / 2);
    const [hx, hy] = toXY(a0 + 15, rSignIn - 9);
    const houseNum = ((i - activeIdx + 12) % 12) + 1;
    sectors += `<text x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="13" fill="${isSel ? '#d97706' : 'currentColor'}" opacity="${isSel ? '1' : '0.78'}">${sign.glyph}</text>`;
    sectors += `<text x="${hx.toFixed(1)}" y="${hy.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-family="JetBrains Mono,monospace" fill="currentColor" opacity="0.42">${houseNum}</text>`;
  }

  let aspects = '';
  const plLons = planets.map((p) => ({ p, lon: isVedic ? Number(p.sidereal) : Number(p.tropical) }));
  for (let i = 0; i < plLons.length; i++) {
    for (let j = i + 1; j < plLons.length; j++) {
      let diff = Math.abs(plLons[i].lon - plLons[j].lon);
      if (diff > 180) diff = 360 - diff;
      const hit = [
        [180, '#e11d48', '0.5'],
        [90, '#e11d48', '0.42'],
        [120, '#10b981', '0.5'],
        [60, '#0ea5e9', '0.42']
      ].find(([deg]) => Math.abs(diff - deg) <= 6);
      if (!hit) continue;
      const [ax, ay] = toXY(plLons[i].lon, rAspect);
      const [bx, by] = toXY(plLons[j].lon, rAspect);
      aspects += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${hit[1]}" stroke-opacity="${hit[2]}" stroke-width="1"/>`;
    }
  }

  const sorted = [...plLons].sort((a, b) => a.lon - b.lon);
  const placed = sorted.map((item) => ({ ...item, drawLon: item.lon }));
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < placed.length; i++) {
      const next = placed[(i + 1) % placed.length];
      let gap = next.drawLon - placed[i].drawLon;
      if (gap < 0) gap += 360;
      if (gap < 15) {
        const push = (15 - gap) * 0.5;
        placed[i].drawLon = (placed[i].drawLon - push + 360) % 360;
        next.drawLon = (next.drawLon + push) % 360;
      }
    }
  }

  let glyphs = '';
  for (const item of placed) {
    const [tx, ty] = toXY(item.lon, rSignIn);
    const [px, py] = toXY(item.drawLon, rPlanet);
    const [dx, dy] = toXY(item.lon, rAspect);
    const pos = isVedic ? item.p.sidPos : item.p.tropPos;
    const tip = `${item.p.name}: ${pos.text}${item.p.retrograde ? ' (Retrograde)' : ''}`;
    glyphs += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="2" fill="${item.p.retrograde ? '#e11d48' : '#d97706'}"/>`;
    glyphs += `<line x1="${dx.toFixed(1)}" y1="${dy.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="currentColor" stroke-opacity="0.14" stroke-width="0.7"/>`;
    glyphs += `<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="13.5" font-weight="700" fill="${item.p.retrograde ? '#e11d48' : '#d97706'}"><title>${DailyDigestMetrics.escapeHtml(tip)}</title>${item.p.glyph}</text>`;
  }

  const modeLbl = isVedic ? 'SIDEREAL' : 'TROPICAL';
  return `<svg viewBox="0 0 ${size} ${size}" class="dd-wheel-svg" role="img" aria-label="Zodiac planetary transit wheel">
    ${sectors}
    <circle cx="${cx}" cy="${cy}" r="${rAspect}" fill="none" stroke="currentColor" stroke-opacity="0.2" stroke-width="1"/>
    ${aspects}
    ${glyphs}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="9" font-family="JetBrains Mono,monospace" font-weight="700" fill="currentColor" opacity="0.55">${modeLbl}</text>
    <text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="9" font-family="IBM Plex Sans,sans-serif" fill="currentColor" opacity="0.45">H1 = ${ASTRO_SIGNS[activeIdx].western.slice(0, 3).toUpperCase()}</text>
  </svg>`;
}

function renderAstroTransitSection(pRaw, activeSignKey, isVedic) {
  const wheelEl = document.getElementById('astro-wheel');
  const listEl = document.getElementById('astro-transit-list');
  if (!wheelEl || !listEl || !Array.isArray(pRaw?.planets)) return;
  const esc = DailyDigestMetrics.escapeHtml;
  const activeIdx = Math.max(0, ASTRO_SIGNS.findIndex((s) => s.key === activeSignKey));

  wheelEl.innerHTML = `${renderZodiacWheelSvg(pRaw.planets, activeSignKey, isVedic)}
    <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] font-mono txt-muted mt-1.5">
      <span><span class="inline-block w-2 h-0.5 bg-emerald-500 mr-1 align-middle"></span>Trine</span>
      <span><span class="inline-block w-2 h-0.5 bg-sky-500 mr-1 align-middle"></span>Sextile</span>
      <span><span class="inline-block w-2 h-0.5 bg-rose-500 mr-1 align-middle"></span>Square/Opp</span>
      <span class="text-rose-600 dark:text-rose-400 font-bold">℞ Retro</span>
    </div>`;

  const hdr = `<div class="flex items-center justify-between gap-2 pb-1.5 border-b divider-line mb-0.5">
    <h3 class="text-[11px] font-bold uppercase tracking-wider txt-primary">Planetary Transits</h3>
    <span class="text-[10.5px] font-mono txt-muted">${isVedic ? `Lahiri ${pRaw.ayanamsha ? `${Number(pRaw.ayanamsha).toFixed(2)}°` : ''}` : 'Tropical'}</span>
  </div>`;
  const wheelModeEl = document.getElementById('astro-wheel-mode');
  if (wheelModeEl) wheelModeEl.textContent = isVedic ? `Sidereal · ${ASTRO_SIGNS[activeIdx].western.slice(0, 3)}` : `Tropical · ${ASTRO_SIGNS[activeIdx].western.slice(0, 3)}`;

  const rows = pRaw.planets.map((pl) => {
    const pos = isVedic ? pl.sidPos : pl.tropPos;
    const pIdx = Math.max(0, ASTRO_SIGNS.findIndex((s) => s.key === pos.signKey));
    const house = ((pIdx - activeIdx + 12) % 12) + 1;
    const theme = PLANET_THEMES[pl.key] || '';
    const houseMeaning = HOUSE_MEANINGS[house - 1] || '';
    const rxNote = pl.retrograde ? ' · <span class="text-rose-600 dark:text-rose-400 font-semibold">℞ review</span>' : '';
    return `<div class="py-1 space-y-0.5">
      <div class="flex items-center justify-between gap-1.5">
        <span class="flex items-center gap-1.5 min-w-0">
          <span class="dd-planet-glyph">${esc(pl.glyph)}</span>
          <span class="text-xs font-bold txt-primary">${esc(pl.name)}</span>
          <span class="dd-num text-xs font-semibold txt-secondary">${esc(pos.text)}</span>
        </span>
        <span class="text-[10.5px] font-mono px-1.5 py-0.5 rounded inner-panel txt-muted shrink-0">${ordSuffix(house)}</span>
      </div>
      <div class="text-[11px] txt-secondary leading-tight"><strong class="txt-primary font-medium">${esc(theme)}:</strong> ${esc(houseMeaning)}${rxNote}</div>
    </div>`;
  }).join('');

  listEl.innerHTML = hdr + `<div class="divide-y divide-[var(--border-subtle)]">${rows}</div>`;
}

function renderAstroCard() {
  const signObj = ASTRO_SIGNS.find((s) => s.key === activeAstroSign) || ASTRO_SIGNS[1];
  const data = getAstroContent(activeAstroSign, activeAstroSys, activeAstroDay);
  const isVedic = activeAstroSys !== 'WESTERN';

  const glyphEl = document.getElementById('astro-glyph');
  if (glyphEl) glyphEl.textContent = signObj.glyph;
  const kickerEl = document.getElementById('astro-system-kicker');
  if (kickerEl) kickerEl.textContent = data.kicker;
  const titleEl = document.getElementById('astro-title');
  if (titleEl) titleEl.textContent = data.title;
  const metaEl = document.getElementById('astro-sign-meta');
  if (metaEl) {
    const nakSpan = isVedic && Array.isArray(signObj.nakshatras)
      ? ` · ${signObj.nakshatras.map((n) => `${n.name} P${n.padas[0]}–${n.padas[n.padas.length - 1]}`).join(', ')}`
      : '';
    metaEl.textContent = `${signObj.element} · Ruler: ${signObj.ruler}${nakSpan}`;
  }
  const luckyNumEl = document.getElementById('astro-lucky-num');
  if (luckyNumEl) luckyNumEl.textContent = data.luckyNum ?? '—';
  const luckyColorEl = document.getElementById('astro-lucky-color');
  if (luckyColorEl) luckyColorEl.textContent = data.luckyColor || '—';
  const swatchEl = document.getElementById('astro-color-swatch');
  if (swatchEl) {
    swatchEl.style.backgroundColor = data.swatch || 'transparent';
    swatchEl.classList.toggle('hidden', !data.luckyColor || data.luckyColor === '—');
  }
  const signSelect = document.getElementById('astro-sign-select');
  if (signSelect) signSelect.value = activeAstroSign;

  // Populate Row 3 pinned strip with the 12 zodiac signs (matching Market cards)
  renderHeaderPinnedAstro();

  const esc = DailyDigestMetrics.escapeHtml;

  // Always prefer full IST Panchang + planetary positions (compute live if cached copy is older)
  const rawStored = data.panchangRaw || (window.__panchang ? (activeAstroDay === 'TOMORROW' ? window.__panchang.tomorrow : window.__panchang.today) : null);
  const pRaw = (rawStored && rawStored.planets && rawStored.sunsetUtc && rawStored.location === 'IST')
    ? rawStored
    : (window.DailyDigestMetrics && typeof DailyDigestMetrics.computePanchang === 'function'
      ? DailyDigestMetrics.computePanchang(new Date(Date.now() + (activeAstroDay === 'TOMORROW' ? 86400000 : 0)))
      : rawStored);

  const fmtIst = (iso) => {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso)).toUpperCase();
    } catch (e) { return '—'; }
  };
  const fmtIstShortDate = (iso) => {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }).format(new Date(iso));
    } catch (e) { return ''; }
  };

  const moonPhase = getMoonPhaseInfo(pRaw?.moonLongitude, pRaw?.sunLongitude);
  const sunRiseStr = fmtIst(pRaw?.sunriseUtc);
  const sunSetStr = fmtIst(pRaw?.sunsetUtc);
  const dayLenStr = pRaw?.dayLengthMin ? `${Math.floor(pRaw.dayLengthMin / 60)}h ${pRaw.dayLengthMin % 60}m` : '—';
  const rahuStr = pRaw?.rahuKalam ? `${fmtIst(pRaw.rahuKalam.startUtc).replace(' AM', '').replace(' PM', '')}–${fmtIst(pRaw.rahuKalam.endUtc)}` : '—';
  const abhijitStr = pRaw?.abhijitMuhurat ? `${fmtIst(pRaw.abhijitMuhurat.startUtc).replace(' AM', '').replace(' PM', '')}–${fmtIst(pRaw.abhijitMuhurat.endUtc)}` : '—';
  const nextNewStr = pRaw?.nextNewUtc ? `${fmtIstShortDate(pRaw.nextNewUtc)} (${pRaw.daysToNew}d)` : '—';
  const nextFullStr = pRaw?.nextFullUtc ? `${fmtIstShortDate(pRaw.nextFullUtc)} (${pRaw.daysToFull}d)` : '—';
  const moonPl = pRaw?.planets?.find((pl) => pl.key === 'moon');
  const sunPl = pRaw?.planets?.find((pl) => pl.key === 'sun');

  const moonPhaseMean = moonPhase
    ? (moonPhase.name === 'New Moon' ? 'Fresh starts & setting intentions.'
      : (moonPhase.name === 'Full Moon' ? 'Peak clarity, culmination & release.'
        : (moonPhase.angle < 180 ? 'Waxing phase — build momentum & act.' : 'Waning phase — finish, trim & reflect.')))
    : '';
  const tithiMean = pRaw?.paksha === 'Shukla'
    ? 'Bright fortnight (waxing) — favors new starts & growth.'
    : 'Dark fortnight (waning) — favors clearing backlog & rest.';
  const moonPhaseCell = `
    <div class="py-2 first:pt-0 space-y-1">
      <span class="dd-astro-ephem-label block">Moon Phase</span>
      <div class="flex items-center gap-2.5">
        ${moonPhase ? renderMoonPhaseSvg(moonPhase.angle) : ''}
        <div class="min-w-0 leading-tight">
          <strong class="dd-astro-ephem-val block">${esc(moonPhase ? moonPhase.name : '—')}</strong>
          <span class="text-[11.5px] font-mono txt-muted"><span class="dd-num font-semibold txt-secondary">${moonPhase ? `${moonPhase.illum}%` : ''}</span>${pRaw?.elongation != null ? ` · ${pRaw.elongation.toFixed(0)}°` : ''}</span>
        </div>
      </div>
      ${moonPhaseMean ? `<p class="text-[11.5px] txt-secondary leading-snug">${esc(moonPhaseMean)}</p>` : ''}
    </div>`;

  const cells = isVedic ? [
    { label: 'Tithi / Paksha', value: pRaw?.tithi || '—', meaning: tithiMean },
    { label: 'Moon Transit', value: pRaw?.transitNakshatra ? `${pRaw.transitNakshatra} (P${pRaw.transitPada}) · ${(pRaw.transitRashi || '').split(' ')[0]}` : '—', meaning: 'Lunar mansion shaping today’s emotional tone & focus.' },
    { label: 'Yoga / Karana', value: pRaw?.yoga && pRaw?.karana ? `${pRaw.yoga} · ${pRaw.karana}` : '—', meaning: 'Sun–Moon energy blend (Yoga) & half-tithi action window (Karana).' },
    { label: 'Sun (IST)', value: `${sunRiseStr} / ${sunSetStr}`, sub: `Daylight ${dayLenStr}`, meaning: 'Vedic day begins at local sunrise.' },
    { label: 'Rahu Kalam', value: rahuStr, sub: `Abhijit ${abhijitStr}`, meaning: 'Avoid starting big ventures in Rahu Kalam; Abhijit is the auspicious midday window.' },
    { label: 'Next New / Full', value: nextNewStr, sub: `Full ${nextFullStr}`, meaning: 'Upcoming lunar reset (New Moon) and peak (Full Moon).' }
  ] : [
    { label: 'Sun Position', value: sunPl ? sunPl.tropPos.text : '—', meaning: 'Core seasonal energy & outer focus in tropical zodiac.' },
    { label: 'Moon Position', value: moonPl ? moonPl.tropPos.text : '—', sub: `Day Lord: ${(pRaw?.vara || '').split(' ')[0]}`, meaning: 'Day’s emotional weather & intuitive tone.' },
    { label: 'Sun (IST)', value: `${sunRiseStr} / ${sunSetStr}`, sub: `Daylight ${dayLenStr}`, meaning: 'Local sunrise to sunset daylight span.' },
    { label: 'Solar Noon Window', value: abhijitStr, meaning: 'Midday window when the Sun peaks locally.' },
    { label: 'Next New Moon', value: nextNewStr, meaning: 'Conjunction (0°) — start of a new lunar cycle.' },
    { label: 'Next Full Moon', value: nextFullStr, meaning: 'Opposition (180°) — emotional peak & wrap-up.' }
  ];

  const telemEl = document.getElementById('astro-telemetry');
  if (telemEl) {
    telemEl.innerHTML = moonPhaseCell + cells.map((t) => `
      <div class="py-2 last:pb-0 space-y-0.5">
        <span class="dd-astro-ephem-label block">${esc(t.label)}</span>
        <strong class="dd-astro-ephem-val block">${esc(t.value)}</strong>
        ${t.sub ? `<span class="text-[11px] font-mono txt-muted block">${esc(t.sub)}</span>` : ''}
        ${t.meaning ? `<p class="text-[11.5px] txt-secondary leading-snug pt-0.5">${esc(t.meaning)}</p>` : ''}
      </div>
    `).join('');
  }

  renderAstroTransitSection(pRaw, activeAstroSign, isVedic);

  const tagTone = {
    emerald: 'text-emerald-700 dark:text-emerald-400',
    sky: 'text-sky-700 dark:text-sky-400',
    amber: 'text-amber-700 dark:text-amber-400',
    rose: 'text-rose-700 dark:text-rose-400'
  };

  // Asymmetric broadsheet reading layout: featured Overall Outlook + 2x2 hairline aspect grid
  const blocksEl = document.getElementById('astro-blocks');
  if (blocksEl) {
    const overall = data.overallBlock || data.blocks?.[0];
    const aspects = data.overallBlock ? (data.blocks || []) : (data.blocks || []).slice(1);
    const overallHtml = overall ? `
      <article class="dd-astro-lead">
        <div class="flex items-center justify-between gap-2 pb-2 border-b divider-line">
          <span class="text-[10.5px] font-mono font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400">${esc(overall.title)}</span>
          <span class="dd-num text-[11px] font-semibold txt-muted">${esc(data.readingDate || overall.tag || '')}</span>
        </div>
        <p class="dd-serif-body text-[15px] sm:text-[15.5px] txt-primary leading-[1.68] mt-3">${esc(overall.body)}</p>
        ${data.stale ? '<p class="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-3">Cached reading — live source delayed.</p>' : ''}
      </article>
    ` : '';

    const aspectsHtml = `
      <div class="dd-astro-aspects">
        ${aspects.map((b) => `
          <article class="dd-astro-aspect">
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <h3 class="dd-serif-head text-[15px] font-bold txt-primary">${esc(b.title)}</h3>
              <span class="text-[10px] font-mono font-bold uppercase tracking-wider ${tagTone[b.color] || 'txt-muted'}">${esc(b.tag)}</span>
            </div>
            <p class="text-[13px] txt-secondary leading-[1.6]">${esc(b.body)}</p>
          </article>
        `).join('')}
      </div>
    `;
    blocksEl.innerHTML = `${overallHtml}${aspectsHtml}`;
  }

  const footerEl = document.getElementById('astro-footer');
  if (footerEl) footerEl.textContent = data.footer;
}

let activeNewsSearch = '';
let activeNewsMarketDesk = 'ALL';

function renderNewsCard() {
  const esc = DailyDigestMetrics.escapeHtml;
  const safeUrl = DailyDigestMetrics.safeHttpUrl;
  const clean = (s) => decodeHtmlEntities(String(s || '')).replace(/\s{2,}/g, ' ').trim();
  const deskLabel = (cat, tag) => {
    const t = clean(tag);
    if (!t || t.toUpperCase() === cat) return cat;
    return t;
  };
  const deltaBadge = (delta) => {
    if (!delta || !delta.label) return '';
    const cls = delta.direction === 'up'
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/25'
      : (delta.direction === 'down'
        ? 'text-rose-700 dark:text-rose-400 bg-rose-500/12 border-rose-500/25'
        : 'txt-secondary inner-panel');
    return `<span class="dd-num px-1.5 py-0.5 rounded text-[10.5px] font-semibold border shrink-0 ${cls}">${esc(delta.label)}</span>`;
  };
  const linkWrap = (url, title, cls = '') => url
    ? `<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer" class="dd-news-link ${cls}">${esc(title)}<span class="dd-ext-arrow" aria-hidden="true">↗</span></a>`
    : esc(title);

  // Wire search input once
  const searchEl = document.getElementById('news-search-input');
  if (searchEl && !searchEl.dataset.wired) {
    searchEl.dataset.wired = '1';
    searchEl.addEventListener('input', (e) => {
      activeNewsSearch = String(e.target.value || '').trim().toLowerCase();
      renderNewsCard();
    });
  }

  // Gather live market catalysts with delta badges & desk key
  const md = window.__digestData?.marketDrivers || {};
  const marketItems = [
    ['US', 'U.S. MARKETS', md.us || []],
    ['INDIA', 'INDIA MARKETS', md.india || []],
    ['CRYPTO', 'CRYPTO', md.crypto || []],
    ['COMMODITIES', 'COMMODITIES', md.commodities || []]
  ].flatMap(([desk, tag, list]) => list.map((d) => ({
    cat: 'MARKETS',
    desk,
    tag,
    time: clean(d.time),
    title: clean(d.title),
    summary: clean(d.summary),
    link: d.link || '',
    delta: d.delta || null
  })));

  // Deduplicate by normalized title
  const dedup = (arr) => {
    const seen = new Set();
    return arr.filter((n) => {
      const k = clean(n.title).toLowerCase().slice(0, 72);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  const matchesSearch = (n) => {
    if (!activeNewsSearch) return true;
    return `${n.title} ${n.summary} ${n.tag} ${n.cat}`.toLowerCase().includes(activeNewsSearch);
  };

  const isDupSummary = (n) => {
    const s = (n.summary || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const meta = `${n.tag || ''}${n.time || ''}`.toLowerCase().replace(/[^a-z0-9]/g, '');
    return !s || s === meta;
  };
  const renderLead = (n, subLeads = []) => `
    <div class="dd-news-lead">
      <div class="dd-desk-head"><span>Lead Briefing</span><span class="txt-muted font-normal normal-case tracking-normal">${esc(n.time)}</span></div>
      <article class="mt-2">
        <div class="flex items-center gap-2 text-[10.5px] font-mono">
          <span class="font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 truncate">${esc(deskLabel(n.cat, n.tag))}</span>
          ${deltaBadge(n.delta)}
        </div>
        <h3 class="dd-serif-head text-2xl sm:text-[28px] font-bold txt-primary leading-[1.18] mt-1.5">${linkWrap(n.link, n.title)}</h3>
        ${!isDupSummary(n) ? `<p class="text-[14px] txt-secondary leading-[1.62] mt-2.5">${esc(n.summary)}</p>` : ''}
      </article>
      ${subLeads.length ? `<div class="dd-news-subleads">${subLeads.map((s) => `
        <article class="min-w-0">
          <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-semibold uppercase tracking-wider txt-muted truncate">${esc(deskLabel(s.cat, s.tag))}</span>
              ${deltaBadge(s.delta)}
            </div>
            <span class="txt-muted shrink-0">${esc(s.time)}</span>
          </div>
          <h4 class="dd-serif-head text-[15px] font-bold txt-primary leading-[1.3] mt-1">${linkWrap(s.link, s.title)}</h4>
          ${!isDupSummary(s) ? `<p class="text-[12px] txt-secondary leading-[1.5] mt-1 line-clamp-2">${esc(s.summary)}</p>` : ''}
        </article>`).join('')}</div>` : ''}
    </div>
  `;

  const renderCompactRow = (n) => `
    <article class="dd-news-row">
      <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="font-semibold uppercase tracking-wider txt-muted truncate">${esc(deskLabel(n.cat, n.tag))}</span>
          ${deltaBadge(n.delta)}
        </div>
        <span class="txt-muted shrink-0">${esc(n.time)}</span>
      </div>
      <h4 class="dd-serif-head text-[14.5px] font-bold txt-primary leading-[1.32] mt-1">${linkWrap(n.link, n.title)}</h4>
      ${!isDupSummary(n) ? `<p class="text-[12px] txt-secondary leading-[1.5] mt-1 line-clamp-2">${esc(n.summary)}</p>` : ''}
    </article>
  `;

  const renderBriefRow = (n) => `
    <article class="dd-news-row">
      <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
        <span class="font-semibold uppercase tracking-wider txt-muted truncate">${esc(deskLabel(n.cat, n.tag))}</span>
        <span class="txt-muted shrink-0">${esc(n.time)}</span>
      </div>
      <h4 class="dd-serif-head text-[14px] font-bold txt-primary leading-[1.32] mt-0.5">${linkWrap(n.link, n.title)}</h4>
      ${!isDupSummary(n) ? `<p class="text-[12px] txt-secondary leading-[1.48] mt-1 line-clamp-2">${esc(n.summary)}</p>` : ''}
    </article>
  `;

  // Market desk sub-filter toggle
  const subEl = document.getElementById('news-market-subfilter');
  if (subEl) {
    subEl.classList.toggle('hidden', activeNewsCat !== 'MARKETS');
    if (activeNewsCat === 'MARKETS') {
      const desks = [['ALL', 'All'], ['US', 'U.S.'], ['INDIA', 'India'], ['CRYPTO', 'Crypto'], ['COMMODITIES', 'Commodities']];
      subEl.innerHTML = desks.map(([k, lbl]) => {
        const cnt = k === 'ALL' ? marketItems.length : marketItems.filter((i) => i.desk === k).length;
        return `<button type="button" data-market-desk="${k}" class="dd-sub-pill${activeNewsMarketDesk === k ? ' active' : ''}">${lbl} <span class="opacity-70">${cnt}</span></button>`;
      }).join('');
      subEl.querySelectorAll('[data-market-desk]').forEach((b) => {
        b.addEventListener('click', () => {
          activeNewsMarketDesk = b.getAttribute('data-market-desk');
          renderNewsCard();
        });
      });
    }
  }

  const buckets = window.__newsBuckets;
  const grid = document.getElementById('news-grid');
  const countEl = document.getElementById('news-count-label');
  if (!grid) return;

  if (buckets && !Array.isArray(buckets)) {
    const normalizeBucket = (arr, cat) => dedup((arr || []).map((n) => ({
      cat,
      tag: clean(n.tag),
      time: clean(n.time),
      title: clean(n.title),
      summary: clean(n.summary),
      link: n.link || ''
    })));
    const mAll = dedup(marketItems);
    const wAll = normalizeBucket(buckets.world, 'WORLD');
    const uAll = normalizeBucket(buckets.us, 'US');
    const iAll = normalizeBucket(buckets.india, 'INDIA');
    const sAll = normalizeBucket(buckets.stem, 'STEM');

    const counts = {
      ALL: mAll.length + wAll.length + uAll.length + iAll.length + sAll.length,
      MARKETS: mAll.length,
      WORLD: wAll.length,
      US: uAll.length,
      INDIA: iAll.length,
      STEM: sAll.length
    };
    renderHeaderPinnedNews(counts);

    if (activeNewsCat === 'ALL' && !activeNewsSearch) {
      const lead = mAll[0] || wAll[0] || uAll[0] || null;
      const pickDeskLead = (desk) => mAll.find((i) => i.desk === desk && i !== lead);
      const subLeads = [pickDeskLead('INDIA'), pickDeskLead('COMMODITIES'), pickDeskLead('CRYPTO')].filter(Boolean).slice(0, 2);
      const usedSet = new Set([lead, ...subLeads]);
      const sideCatalysts = mAll.filter((i) => !usedSet.has(i)).slice(0, 4);
      const desks = [
        { key: 'WORLD', title: 'World', list: wAll },
        { key: 'US', title: 'U.S.', list: uAll },
        { key: 'INDIA', title: 'India', list: iAll },
        { key: 'STEM', title: 'STEM', list: sAll }
      ];
      grid.className = 'space-y-5';
      grid.innerHTML = `
        <div class="dd-news-hero">
          ${lead ? renderLead(lead, subLeads) : '<p class="text-sm font-mono txt-muted">Fetching live headlines...</p>'}
          <div class="dd-news-side">
            <div class="dd-desk-head"><span>Market Catalysts</span><button type="button" data-jump-cat="MARKETS" class="dd-desk-more">All ${mAll.length} →</button></div>
            <div class="dd-news-stack">${sideCatalysts.map(renderCompactRow).join('') || '<p class="text-xs txt-muted py-2">No market catalysts right now.</p>'}</div>
          </div>
        </div>
        <div class="dd-news-desks">
          ${desks.map((d) => `
            <section class="dd-news-desk">
              <div class="dd-desk-head"><span>${d.title}</span><button type="button" data-jump-cat="${d.key}" class="dd-desk-more">${d.list.length} →</button></div>
              <div class="dd-news-stack">${d.list.slice(0, 4).map(renderBriefRow).join('') || '<p class="text-xs txt-muted py-2">No stories yet.</p>'}</div>
            </section>
          `).join('')}
        </div>`;
      grid.querySelectorAll('[data-jump-cat]').forEach((b) => {
        b.addEventListener('click', () => {
          activeNewsCat = b.getAttribute('data-jump-cat');
          renderNewsCard();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
      if (countEl) countEl.textContent = `Front page • ${counts.ALL} live stories across 5 desks`;
      return;
    }

    let list = [];
    if (activeNewsCat === 'ALL') list = [...mAll, ...wAll, ...uAll, ...iAll, ...sAll];
    else if (activeNewsCat === 'MARKETS') list = activeNewsMarketDesk === 'ALL' ? mAll : mAll.filter((i) => i.desk === activeNewsMarketDesk);
    else if (activeNewsCat === 'WORLD') list = wAll;
    else if (activeNewsCat === 'US') list = uAll;
    else if (activeNewsCat === 'INDIA') list = iAll;
    else if (activeNewsCat === 'STEM') list = sAll;
    list = list.filter(matchesSearch);

    grid.className = 'dd-news-twocol';
    grid.innerHTML = list.length
      ? list.map(renderCompactRow).join('')
      : `<p class="text-sm font-mono txt-muted py-6">${activeNewsSearch ? `No headlines matching “${esc(activeNewsSearch)}”.` : 'Fetching live headlines...'}</p>`;
    if (countEl) countEl.textContent = `Showing ${list.length} stor${list.length === 1 ? 'y' : 'ies'}${activeNewsSearch ? ` matching “${activeNewsSearch}”` : ''}`;
    return;
  }

  renderHeaderPinnedNews(null);
  const items = (activeNewsCat === 'ALL' ? NEWS_ITEMS : NEWS_ITEMS.filter((n) => n.cat === activeNewsCat)).filter(matchesSearch);
  grid.className = 'dd-news-twocol';
  grid.innerHTML = items.length ? items.map(renderBriefRow).join('') : '<p class="text-sm font-mono txt-muted py-6">Fetching live headlines...</p>';
  if (countEl) countEl.textContent = items.length ? `Showing ${items.length} stor${items.length === 1 ? 'y' : 'ies'}` : 'Loading live stories...';
}
