// DailyDigest — Native custom Canvas OHLCV chart engine (zero iframe, theme- & font-native)

window.activeChartOpts = window.activeChartOpts || {
  us: { style: 'candles', interval: 'D', vol: true, ema: false, bb: false, levels: true },
  india: { style: 'candles', interval: 'D', vol: true, ema: false, bb: false, levels: true },
  crypto: { style: 'candles', interval: 'D', vol: true, ema: false, bb: false, levels: true },
  commodities: { style: 'candles', interval: 'D', vol: true, ema: false, bb: false, levels: true }
};

// Per-container persistent interactive state (zoom/pan/hover/observer)
const __ddChartState = new Map();

const DD_TF_BARS = {
  '1D': 5,   // fallback to 1W daily window (digest stores daily OHLCV)
  '1W': 5,
  '1M': 22,
  '3M': 63,
  '6M': 126,
  '1Y': 180,
  '2Y': 180,
  'ALL': 9999
};

const DD_CHART_STYLES = [
  { id: 'candles', label: 'Candles', title: 'Filled candlesticks' },
  { id: 'hollow', label: 'Hollow', title: 'Hollow bullish candlesticks' },
  { id: 'bars', label: 'Bars', title: 'OHLC bars' },
  { id: 'line', label: 'Line', title: 'Closing line' },
  { id: 'area', label: 'Area', title: 'Closing area' }
];

const DD_CHART_TFS = ['1W', '1M', '3M', '6M', 'ALL'];
const DD_CHART_INTERVALS = ['D', 'W', 'M'];

function getThemeColors() {
  const light = Boolean(typeof isLightMode !== 'undefined' && isLightMode);
  const cs = getComputedStyle(document.documentElement);
  const v = (name, fb) => (cs.getPropertyValue(name) || '').trim() || fb;
  return {
    light,
    bg: v('--bg-card', light ? '#ffffff' : '#121821'),
    inner: v('--bg-inner', light ? '#f4efe6' : '#0d1219'),
    text: v('--text-primary', light ? '#1c1917' : '#e5e7eb'),
    textMuted: v('--text-muted', light ? '#6b6258' : '#8b95a7'),
    grid: light ? 'rgba(61, 56, 50, 0.11)' : 'rgba(148, 163, 184, 0.10)',
    border: light ? 'rgba(61, 56, 50, 0.22)' : 'rgba(148, 163, 184, 0.20)',
    cross: light ? 'rgba(61, 56, 50, 0.45)' : 'rgba(203, 213, 225, 0.42)',
    axisTagBg: light ? '#26211c' : '#e2e8f0',
    axisTagText: light ? '#faf6ef' : '#0f172a',
    up: light ? '#059669' : '#10b981',
    down: light ? '#e11d48' : '#f43f5e',
    upVol: light ? 'rgba(5, 150, 105, 0.28)' : 'rgba(16, 185, 129, 0.30)',
    downVol: light ? 'rgba(225, 29, 72, 0.25)' : 'rgba(244, 63, 94, 0.28)',
    line: light ? '#0f766e' : '#34d399',
    areaTop: light ? 'rgba(15, 118, 110, 0.24)' : 'rgba(52, 211, 153, 0.24)',
    areaBot: light ? 'rgba(15, 118, 110, 0.01)' : 'rgba(52, 211, 153, 0.01)',
    ema9: '#0ea5e9',
    ema20: '#f59e0b',
    ema50: '#a855f7',
    bbStroke: light ? 'rgba(59, 130, 246, 0.55)' : 'rgba(96, 165, 250, 0.50)',
    bbFill: light ? 'rgba(59, 130, 246, 0.07)' : 'rgba(96, 165, 250, 0.08)',
    bullLvl: light ? 'rgba(5, 150, 105, 0.65)' : 'rgba(52, 211, 153, 0.55)',
    bearLvl: light ? 'rgba(225, 29, 72, 0.65)' : 'rgba(251, 113, 133, 0.55)',
    flatLvl: light ? 'rgba(180, 83, 9, 0.55)' : 'rgba(251, 191, 36, 0.45)'
  };
}

function normalizeCandles(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => {
      const open = Number(c?.open);
      const high = Number(c?.high);
      const low = Number(c?.low);
      const close = Number(c?.close);
      if (!Number.isFinite(open) || !Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) return null;
      const dateStr = String(c?.date || '').slice(0, 10);
      const timeMs = dateStr ? Date.parse(`${dateStr}T00:00:00Z`) : (Number(c?.time) > 1e11 ? Number(c.time) : Number(c?.time) * 1000);
      const volume = Number.isFinite(Number(c?.volume)) ? Math.max(0, Number(c.volume)) : 0;
      return { date: dateStr || (Number.isFinite(timeMs) ? new Date(timeMs).toISOString().slice(0, 10) : ''), time: timeMs, open, high, low, close, volume };
    })
    .filter(Boolean)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function aggregateCandles(daily, interval) {
  if (interval === 'D' || daily.length <= 2) return daily;
  const buckets = new Map();
  for (const c of daily) {
    let key = c.date;
    if (interval === 'W' && c.date) {
      const dt = new Date(`${c.date}T00:00:00Z`);
      const day = dt.getUTCDay(); // 0=Sun..6=Sat
      const diff = (day === 0 ? -6 : 1 - day);
      dt.setUTCDate(dt.getUTCDate() + diff);
      key = dt.toISOString().slice(0, 10);
    } else if (interval === 'M' && c.date) {
      key = c.date.slice(0, 7);
    }
    const cur = buckets.get(key);
    if (!cur) {
      buckets.set(key, { date: c.date, time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume });
    } else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close;
      cur.date = c.date;
      cur.time = c.time;
      cur.volume += c.volume;
    }
  }
  return Array.from(buckets.values());
}

function calcEMA(series, period) {
  const out = new Array(series.length).fill(null);
  if (series.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += series[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < series.length; i++) {
    prev = series[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function calcBB(series, period = 20, mult = 2) {
  const mid = new Array(series.length).fill(null);
  const up = new Array(series.length).fill(null);
  const lo = new Array(series.length).fill(null);
  if (series.length < period) return { mid, up, lo };
  for (let i = period - 1; i < series.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += series[j];
    const m = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) { const d = series[j] - m; sq += d * d; }
    const sd = Math.sqrt(sq / period);
    mid[i] = m;
    up[i] = m + mult * sd;
    lo[i] = m - mult * sd;
  }
  return { mid, up, lo };
}

function fmtChartPrice(v, cur, span) {
  if (!Number.isFinite(v)) return '—';
  const dec = span < 1 ? 3 : span < 10 ? 2 : v >= 10000 ? 0 : v >= 1000 ? 1 : 2;
  const locale = cur === '₹' ? 'en-IN' : 'en-US';
  return `${cur || ''}${v.toLocaleString(locale, { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

function fmtChartVol(v) {
  if (!Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

function fmtChartDate(dateStr, short = false) {
  if (!dateStr) return '';
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-GB', short
    ? { day: '2-digit', month: 'short', timeZone: 'UTC' }
    : { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' });
}

function parseChartLevel(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const n = parseFloat(v.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function niceTicks(min, max, targetCount = 5) {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return [min];
  const rawStep = span / targetCount;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = nice * mag;
  const start = Math.ceil(min / step) * step;
  const ticks = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(v);
  return ticks;
}

function ensureChartOpts(marketKey) {
  if (!window.activeChartOpts[marketKey]) {
    window.activeChartOpts[marketKey] = { style: 'candles', interval: 'D', vol: true, ema: false, bb: false, levels: true };
  }
  const o = window.activeChartOpts[marketKey];
  if (!DD_CHART_STYLES.some((s) => s.id === o.style)) o.style = 'candles';
  if (!DD_CHART_INTERVALS.includes(o.interval)) o.interval = 'D';
  if (typeof o.vol !== 'boolean') o.vol = true;
  if (typeof o.ema !== 'boolean') o.ema = false;
  if (typeof o.bb !== 'boolean') o.bb = false;
  if (typeof o.levels !== 'boolean') o.levels = true;
  return o;
}

function buildChartShell(container, st) {
  container.innerHTML = '';
  container.classList.add('dd-custom-chart-host');

  const root = document.createElement('div');
  root.className = 'dd-cc-root';

  // Top toolbar (Timeframes | Intervals | Chart Styles | Overlays | Reset)
  const bar = document.createElement('div');
  bar.className = 'dd-cc-toolbar';

  const makeGroup = (cls) => {
    const g = document.createElement('div');
    g.className = `dd-cc-group ${cls || ''}`;
    return g;
  };

  // Timeframes
  const tfGrp = makeGroup();
  for (const tf of DD_CHART_TFS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-cc-btn';
    b.dataset.ccTf = tf;
    b.textContent = tf;
    b.title = `Show ${tf === 'ALL' ? 'all available (~180D)' : tf} window`;
    b.addEventListener('click', () => {
      st.tf = tf;
      if (typeof activeTimeframes !== 'undefined') activeTimeframes[st.marketKey] = tf;
      resetZoom(st);
      syncToolbar(st);
      drawChart(st);
    });
    tfGrp.appendChild(b);
  }

  // Interval aggregation (D / W / M)
  const intGrp = makeGroup();
  for (const iv of DD_CHART_INTERVALS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-cc-btn';
    b.dataset.ccIv = iv;
    b.textContent = iv;
    b.title = iv === 'D' ? 'Daily bars' : iv === 'W' ? 'Weekly aggregated OHLCV' : 'Monthly aggregated OHLCV';
    b.addEventListener('click', () => {
      ensureChartOpts(st.marketKey).interval = iv;
      resetZoom(st);
      syncToolbar(st);
      drawChart(st);
    });
    intGrp.appendChild(b);
  }

  // Chart style (Candles / Hollow / Bars / Line / Area)
  const styleGrp = makeGroup();
  for (const s of DD_CHART_STYLES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-cc-btn';
    b.dataset.ccStyle = s.id;
    b.textContent = s.label;
    b.title = s.title;
    b.addEventListener('click', () => {
      ensureChartOpts(st.marketKey).style = s.id;
      syncToolbar(st);
      drawChart(st);
    });
    styleGrp.appendChild(b);
  }

  // Indicators / Overlays
  const indGrp = makeGroup();
  const indDefs = [
    { key: 'vol', label: 'Vol', title: 'Toggle volume histogram' },
    { key: 'ema', label: 'EMA', title: 'Toggle EMA 9 / 20 / 50' },
    { key: 'bb', label: 'BB', title: 'Toggle Bollinger Bands (20, 2σ)' },
    { key: 'levels', label: '±1σ', title: 'Toggle Bear / Flat / Bull target lines' }
  ];
  for (const ind of indDefs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-cc-btn';
    b.dataset.ccInd = ind.key;
    b.textContent = ind.label;
    b.title = ind.title;
    b.addEventListener('click', () => {
      const o = ensureChartOpts(st.marketKey);
      o[ind.key] = !o[ind.key];
      syncToolbar(st);
      drawChart(st);
    });
    indGrp.appendChild(b);
  }

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'dd-cc-btn dd-cc-reset';
  resetBtn.textContent = 'Reset';
  resetBtn.title = 'Reset zoom & pan (or double-click chart)';
  resetBtn.addEventListener('click', () => {
    resetZoom(st);
    drawChart(st);
  });

  bar.append(tfGrp, intGrp, styleGrp, indGrp, resetBtn);

  // OHLCV Legend Row
  const legend = document.createElement('div');
  legend.className = 'dd-cc-legend';

  // Canvas Wrapper
  const stage = document.createElement('div');
  stage.className = 'dd-cc-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'dd-cc-canvas';
  stage.appendChild(canvas);

  root.append(bar, legend, stage);
  container.appendChild(root);

  st.root = root;
  st.bar = bar;
  st.legend = legend;
  st.stage = stage;
  st.canvas = canvas;
  st.ctx = canvas.getContext('2d');

  // Pointer interactions (crosshair, drag pan, wheel zoom, dblclick reset)
  const getIdxFromX = (x) => {
    const lay = st.lastLayout;
    if (!lay || !lay.visCount) return -1;
    const rel = (x - lay.padL) / lay.plotW;
    if (rel < 0 || rel > 1) return -1;
    const i = Math.floor(rel * lay.visCount);
    return Math.max(0, Math.min(lay.visCount - 1, i));
  };

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (st.drag) {
      const dx = x - st.drag.startX;
      const lay = st.lastLayout;
      if (lay && lay.barStep > 0) {
        const shift = Math.round(dx / lay.barStep);
        const total = st.aggCandles.length;
        const win = st.viewCount || total;
        const maxEnd = total;
        const minEnd = Math.min(total, win);
        st.viewEnd = Math.max(minEnd, Math.min(maxEnd, st.drag.startEnd - shift));
        drawChart(st);
      }
      return;
    }
    st.hover = { x, y, idx: getIdxFromX(x) };
    drawChart(st);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    st.drag = { startX: e.clientX - rect.left, startEnd: st.viewEnd ?? st.aggCandles.length };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  const endDrag = () => {
    if (!st.drag) return;
    st.drag = null;
    canvas.style.cursor = 'crosshair';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('pointerleave', () => {
    st.hover = null;
    drawChart(st);
  });

  canvas.addEventListener('wheel', (e) => {
    if (!st.aggCandles.length) return;
    e.preventDefault();
    const total = st.aggCandles.length;
    const cur = st.viewCount || Math.min(total, DD_TF_BARS[st.tf] || 63);
    const factor = e.deltaY > 0 ? 1.18 : 0.84;
    const minBars = Math.min(total, 8);
    const next = Math.max(minBars, Math.min(total, Math.round(cur * factor)));
    st.viewCount = next;
    st.viewEnd = Math.max(Math.min(total, next), Math.min(total, st.viewEnd ?? total));
    st.customZoom = true;
    drawChart(st);
  }, { passive: false });

  canvas.addEventListener('dblclick', () => {
    resetZoom(st);
    drawChart(st);
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => drawChart(st));
    ro.observe(stage);
    st.ro = ro;
  }
}

function resetZoom(st) {
  st.customZoom = false;
  st.viewCount = null;
  st.viewEnd = null;
}

function syncToolbar(st) {
  if (!st.bar) return;
  const o = ensureChartOpts(st.marketKey);
  st.bar.querySelectorAll('[data-cc-tf]').forEach((b) => {
    b.classList.toggle('active', !st.customZoom && b.dataset.ccTf === st.tf);
  });
  st.bar.querySelectorAll('[data-cc-iv]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ccIv === o.interval);
  });
  st.bar.querySelectorAll('[data-cc-style]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ccStyle === o.style);
  });
  st.bar.querySelectorAll('[data-cc-ind]').forEach((b) => {
    b.classList.toggle('active', Boolean(o[b.dataset.ccInd]));
  });
}

function updateLegend(st, bar, prevBar, emaVals, bbVals, span) {
  if (!st.legend) return;
  if (!bar) { st.legend.textContent = 'No OHLCV data available for this ticker.'; return; }
  const chg = prevBar && prevBar.close > 0 ? ((bar.close - prevBar.close) / prevBar.close) * 100 : null;
  const cls = chg === null ? 'txt-muted' : (bar.close >= bar.open ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400');
  const chgHtml = chg === null ? '' : `<span class="${cls} font-semibold">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>`;
  const o = ensureChartOpts(st.marketKey);
  const fp = (v) => fmtChartPrice(v, st.currency, span);
  const parts = [
    `<span class="txt-muted">${fmtChartDate(bar.date)}</span>`,
    `<span><span class="txt-muted">O</span> <strong class="txt-primary">${fp(bar.open)}</strong></span>`,
    `<span><span class="txt-muted">H</span> <strong class="txt-primary">${fp(bar.high)}</strong></span>`,
    `<span><span class="txt-muted">L</span> <strong class="txt-primary">${fp(bar.low)}</strong></span>`,
    `<span><span class="txt-muted">C</span> <strong class="${cls}">${fp(bar.close)}</strong></span>`,
    chgHtml,
    bar.volume > 0 ? `<span><span class="txt-muted">V</span> <strong class="txt-secondary">${fmtChartVol(bar.volume)}</strong></span>` : ''
  ];
  if (o.ema && emaVals) {
    if (emaVals.e9 != null) parts.push(`<span style="color:#0ea5e9">E9 ${fp(emaVals.e9)}</span>`);
    if (emaVals.e20 != null) parts.push(`<span style="color:#f59e0b">E20 ${fp(emaVals.e20)}</span>`);
    if (emaVals.e50 != null) parts.push(`<span style="color:#a855f7">E50 ${fp(emaVals.e50)}</span>`);
  }
  if (o.bb && bbVals && bbVals.up != null) {
    parts.push(`<span style="color:#60a5fa">BB ${fp(bbVals.lo)}–${fp(bbVals.up)}</span>`);
  }
  st.legend.innerHTML = parts.filter(Boolean).join('');
}

function drawChart(st) {
  if (!st || !st.canvas || !st.stage) return;
  const o = ensureChartOpts(st.marketKey);
  const agg = aggregateCandles(st.dailyCandles || [], o.interval);
  st.aggCandles = agg;

  const rect = st.stage.getBoundingClientRect();
  const W = Math.floor(rect.width);
  const H = Math.floor(rect.height);
  if (W < 80 || H < 80) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (st.canvas.width !== Math.floor(W * dpr) || st.canvas.height !== Math.floor(H * dpr)) {
    st.canvas.width = Math.floor(W * dpr);
    st.canvas.height = Math.floor(H * dpr);
  }

  const ctx = st.ctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const C = getThemeColors();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // Sync top-right header label
  const ohlcEl = document.getElementById(st.ohlcId);
  if (ohlcEl) ohlcEl.textContent = `${st.customZoom ? 'Zoom' : st.tf} · ${o.interval} · ${agg.length} bars`;

  if (!agg.length) {
    ctx.fillStyle = C.textMuted;
    ctx.font = '500 12px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('No OHLCV candle data available yet for this ticker.', W / 2, H / 2);
    updateLegend(st, null, null, null, null, 1);
    return;
  }

  // Compute indicators on FULL aggregated series for accurate edge EMAs
  const closes = agg.map((c) => c.close);
  const ema9 = o.ema ? calcEMA(closes, 9) : null;
  const ema20 = o.ema ? calcEMA(closes, 20) : null;
  const ema50 = o.ema ? calcEMA(closes, 50) : null;
  const bb = o.bb ? calcBB(closes, 20, 2) : null;

  // Determine visible slice
  const tfBars = DD_TF_BARS[st.tf] || 63;
  const winDefault = o.interval === 'W' ? Math.ceil(tfBars / 5)
    : o.interval === 'M' ? Math.max(3, Math.ceil(tfBars / 21))
    : tfBars;
  const win = Math.max(1, Math.min(agg.length, st.viewCount || winDefault));
  const end = Math.max(win, Math.min(agg.length, st.viewEnd ?? agg.length));
  const start = Math.max(0, end - win);
  st.viewCount = win;
  st.viewEnd = end;
  const vis = agg.slice(start, end);
  const visCount = vis.length;

  // Layout
  const padL = 8;
  const padR = W < 440 ? 58 : 72;
  const padT = 12;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const hasVol = o.vol && vis.some((c) => c.volume > 0);
  const priceH = hasVol ? plotH * 0.79 : plotH;
  const volTop = padT + priceH + plotH * 0.03;
  const volH = hasVol ? plotH - priceH - plotH * 0.03 : 0;

  // Price min/max
  let minP = Infinity;
  let maxP = -Infinity;
  let maxVol = 0;
  for (let i = 0; i < visCount; i++) {
    const c = vis[i];
    const gi = start + i;
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
    if (c.volume > maxVol) maxVol = c.volume;
    if (o.ema) {
      if (ema9[gi] != null) { minP = Math.min(minP, ema9[gi]); maxP = Math.max(maxP, ema9[gi]); }
      if (ema20[gi] != null) { minP = Math.min(minP, ema20[gi]); maxP = Math.max(maxP, ema20[gi]); }
      if (ema50[gi] != null) { minP = Math.min(minP, ema50[gi]); maxP = Math.max(maxP, ema50[gi]); }
    }
    if (o.bb && bb.up[gi] != null) {
      minP = Math.min(minP, bb.lo[gi]);
      maxP = Math.max(maxP, bb.up[gi]);
    }
  }
  const bearLvl = parseChartLevel(st.levels?.bear);
  const baseLvl = parseChartLevel(st.levels?.base);
  const bullLvl = parseChartLevel(st.levels?.bull);
  if (o.levels && st.tf !== 'ALL' && visCount <= 65) {
    if (bearLvl != null && bearLvl > minP * 0.85 && bearLvl < maxP * 1.15) { minP = Math.min(minP, bearLvl); maxP = Math.max(maxP, bearLvl); }
    if (bullLvl != null && bullLvl > minP * 0.85 && bullLvl < maxP * 1.15) { minP = Math.min(minP, bullLvl); maxP = Math.max(maxP, bullLvl); }
  }
  const rawSpan = maxP - minP || Math.max(1, maxP * 0.02);
  minP -= rawSpan * 0.06;
  maxP += rawSpan * 0.06;
  const span = maxP - minP;

  const yOf = (p) => padT + ((maxP - p) / span) * priceH;
  const barStep = plotW / visCount;
  const xOf = (i) => padL + (i + 0.5) * barStep;
  const bodyW = Math.max(1.5, Math.min(18, barStep * 0.64));

  st.lastLayout = { padL, padR, padT, padB, plotW, plotH, priceH, visCount, barStep };

  // Horizontal grid + right Y-axis labels
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const yTicks = niceTicks(minP, maxP, Math.max(3, Math.min(6, Math.round(priceH / 52))));
  for (const t of yTicks) {
    const y = Math.round(yOf(t)) + 0.5;
    if (y < padT || y > padT + priceH) continue;
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillStyle = C.textMuted;
    ctx.fillText(fmtChartPrice(t, st.currency, span), padL + plotW + 6, y);
  }

  // Vertical time grid + bottom X-axis labels
  const maxXLabels = Math.max(3, Math.floor(plotW / 86));
  const xStep = Math.max(1, Math.ceil(visCount / maxXLabels));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i < visCount; i += xStep) {
    const x = Math.round(xOf(i)) + 0.5;
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.fillStyle = C.textMuted;
    ctx.fillText(fmtChartDate(vis[i].date, true), x, padT + plotH + 6);
  }

  // Right & bottom axis divider lines
  ctx.strokeStyle = C.border;
  ctx.beginPath();
  ctx.moveTo(padL + plotW + 0.5, padT);
  ctx.lineTo(padL + plotW + 0.5, padT + plotH);
  ctx.moveTo(padL, padT + plotH + 0.5);
  ctx.lineTo(padL + plotW, padT + plotH + 0.5);
  ctx.stroke();

  // Clip plot area for series
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, plotH);
  ctx.clip();

  // ±1σ target lines (when toggled and within range)
  if (o.levels) {
    const drawLvl = (val, color, label) => {
      if (val == null || val < minP || val > maxP) return;
      const y = Math.round(yOf(val)) + 0.5;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, padL + 4, y - 2);
      ctx.restore();
    };
    drawLvl(bullLvl, C.bullLvl, `Bull ${fmtChartPrice(bullLvl, st.currency, span)}`);
    drawLvl(baseLvl, C.flatLvl, `Flat`);
    drawLvl(bearLvl, C.bearLvl, `Bear ${fmtChartPrice(bearLvl, st.currency, span)}`);
  }

  // Bollinger Bands
  if (o.bb && bb) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < visCount; i++) {
      const u = bb.up[start + i];
      if (u == null) continue;
      if (!started) { ctx.moveTo(xOf(i), yOf(u)); started = true; }
      else ctx.lineTo(xOf(i), yOf(u));
    }
    for (let i = visCount - 1; i >= 0; i--) {
      const l = bb.lo[start + i];
      if (l == null) continue;
      ctx.lineTo(xOf(i), yOf(l));
    }
    ctx.closePath();
    ctx.fillStyle = C.bbFill;
    ctx.fill();

    const drawSeries = (arr, color, lw = 1, dash = []) => {
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      let st2 = false;
      for (let i = 0; i < visCount; i++) {
        const val = arr[start + i];
        if (val == null) { st2 = false; continue; }
        if (!st2) { ctx.moveTo(xOf(i), yOf(val)); st2 = true; }
        else ctx.lineTo(xOf(i), yOf(val));
      }
      ctx.stroke();
      ctx.restore();
    };
    drawSeries(bb.up, C.bbStroke, 1);
    drawSeries(bb.lo, C.bbStroke, 1);
    drawSeries(bb.mid, C.bbStroke, 0.9, [3, 3]);
  }

  // Volume histogram
  if (hasVol && maxVol > 0) {
    const vW = Math.max(1, bodyW);
    for (let i = 0; i < visCount; i++) {
      const c = vis[i];
      if (!c.volume) continue;
      const h = Math.max(1, (c.volume / maxVol) * volH);
      const x = xOf(i) - vW / 2;
      const y = volTop + volH - h;
      ctx.fillStyle = c.close >= c.open ? C.upVol : C.downVol;
      ctx.fillRect(x, y, vW, h);
    }
  }

  // Price series
  const style = o.style;
  if (style === 'line' || style === 'area') {
    if (style === 'area') {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + priceH);
      grad.addColorStop(0, C.areaTop);
      grad.addColorStop(1, C.areaBot);
      ctx.beginPath();
      ctx.moveTo(xOf(0), padT + priceH);
      for (let i = 0; i < visCount; i++) ctx.lineTo(xOf(i), yOf(vis[i].close));
      ctx.lineTo(xOf(visCount - 1), padT + priceH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < visCount; i++) {
      if (i === 0) ctx.moveTo(xOf(i), yOf(vis[i].close));
      else ctx.lineTo(xOf(i), yOf(vis[i].close));
    }
    ctx.stroke();
    // Last point dot
    const last = vis[visCount - 1];
    ctx.fillStyle = C.line;
    ctx.beginPath();
    ctx.arc(xOf(visCount - 1), yOf(last.close), 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'bars') {
    const tick = Math.max(2, bodyW * 0.48);
    ctx.lineWidth = Math.max(1.2, Math.min(2, barStep * 0.14));
    for (let i = 0; i < visCount; i++) {
      const c = vis[i];
      const cx = Math.round(xOf(i)) + 0.5;
      ctx.strokeStyle = c.close >= c.open ? C.up : C.down;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(c.high));
      ctx.lineTo(cx, yOf(c.low));
      ctx.moveTo(cx - tick, yOf(c.open));
      ctx.lineTo(cx, yOf(c.open));
      ctx.moveTo(cx, yOf(c.close));
      ctx.lineTo(cx + tick, yOf(c.close));
      ctx.stroke();
    }
  } else {
    // Filled candles / Hollow candles
    const hollow = style === 'hollow';
    for (let i = 0; i < visCount; i++) {
      const c = vis[i];
      const up = c.close >= c.open;
      const col = up ? C.up : C.down;
      const cx = Math.round(xOf(i)) + 0.5;
      const yH = yOf(c.high);
      const yL = yOf(c.low);
      const yO = yOf(c.open);
      const yC = yOf(c.close);
      const top = Math.min(yO, yC);
      const bh = Math.max(1.5, Math.abs(yC - yO));
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, yH);
      ctx.lineTo(cx, top);
      ctx.moveTo(cx, top + bh);
      ctx.lineTo(cx, yL);
      ctx.stroke();
      const bx = Math.round(cx - bodyW / 2) + 0.5;
      if (hollow && up) {
        ctx.fillStyle = C.bg;
        ctx.fillRect(bx, top, bodyW, bh);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, top, bodyW, bh);
      } else {
        ctx.fillStyle = col;
        ctx.fillRect(bx, top, bodyW, bh);
      }
    }
  }

  // EMAs on top of candles
  if (o.ema) {
    const drawEma = (arr, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < visCount; i++) {
        const val = arr[start + i];
        if (val == null) { started = false; continue; }
        if (!started) { ctx.moveTo(xOf(i), yOf(val)); started = true; }
        else ctx.lineTo(xOf(i), yOf(val));
      }
      ctx.stroke();
    };
    drawEma(ema9, C.ema9);
    drawEma(ema20, C.ema20);
    drawEma(ema50, C.ema50);
  }

  ctx.restore();

  // Current price dashed line + right axis pill
  const lastBar = vis[visCount - 1];
  const lastUp = lastBar.close >= lastBar.open;
  const lastCol = lastUp ? C.up : C.down;
  const lastY = Math.max(padT + 8, Math.min(padT + priceH - 8, yOf(lastBar.close)));
  ctx.save();
  ctx.setLineDash([2, 3]);
  ctx.strokeStyle = lastCol;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, Math.round(lastY) + 0.5);
  ctx.lineTo(padL + plotW, Math.round(lastY) + 0.5);
  ctx.stroke();
  ctx.restore();

  // Right price badge
  ctx.fillStyle = lastCol;
  ctx.beginPath();
  ctx.roundRect(padL + plotW + 2, lastY - 9, padR - 4, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fmtChartPrice(lastBar.close, st.currency, span), padL + plotW + padR / 2, lastY + 0.5);

  // Crosshair & Hover pill
  let activeIdx = visCount - 1;
  if (st.hover && st.hover.idx >= 0 && st.hover.idx < visCount) {
    activeIdx = st.hover.idx;
    const hx = Math.round(xOf(activeIdx)) + 0.5;
    const hy = Math.max(padT, Math.min(padT + plotH, Math.round(st.hover.y) + 0.5));
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = C.cross;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx, padT);
    ctx.lineTo(hx, padT + plotH);
    ctx.moveTo(padL, hy);
    ctx.lineTo(padL + plotW, hy);
    ctx.stroke();
    ctx.restore();

    // Hover price pill
    if (hy <= padT + priceH) {
      const hp = maxP - ((hy - padT) / priceH) * span;
      ctx.fillStyle = C.axisTagBg;
      ctx.beginPath();
      ctx.roundRect(padL + plotW + 2, hy - 9, padR - 4, 18, 4);
      ctx.fill();
      ctx.fillStyle = C.axisTagText;
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmtChartPrice(hp, st.currency, span), padL + plotW + padR / 2, hy + 0.5);
    }

    // Hover date pill
    const dTxt = fmtChartDate(vis[activeIdx].date);
    const pillW = Math.max(66, dTxt.length * 6.8 + 12);
    const pillX = Math.max(padL, Math.min(padL + plotW - pillW, hx - pillW / 2));
    ctx.fillStyle = C.axisTagBg;
    ctx.beginPath();
    ctx.roundRect(pillX, padT + plotH + 3, pillW, 18, 4);
    ctx.fill();
    ctx.fillStyle = C.axisTagText;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dTxt, pillX + pillW / 2, padT + plotH + 12);
  }

  // Update OHLCV legend
  const gIdx = start + activeIdx;
  const activeBar = vis[activeIdx];
  const prevBar = gIdx > 0 ? agg[gIdx - 1] : null;
  updateLegend(
    st,
    activeBar,
    prevBar,
    o.ema ? { e9: ema9[gIdx], e20: ema20[gIdx], e50: ema50[gIdx] } : null,
    o.bb ? { up: bb.up[gIdx], lo: bb.lo[gIdx] } : null,
    span
  );
}

function renderInteractiveChart(marketKey, containerId, ohlcId, symbolLabel, basePrice, tf, realCandles, levels, tickerKey) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const chartBox = container.closest('.chart-box');
  const chartCard = chartBox && chartBox.parentElement && chartBox.parentElement.classList.contains('terminal-card') ? chartBox.parentElement : chartBox;
  if (chartCard) chartCard.classList.remove('hidden');
  if (chartBox) chartBox.classList.remove('hidden');

  const lblEl = document.getElementById(`${marketKey === 'commodities' ? 'comm' : marketKey}-chart-label`);
  if (lblEl) lblEl.textContent = tickerKey || symbolLabel || '';

  const cur = marketKey === 'india' ? '₹' : '$';
  const normalized = normalizeCandles(realCandles);

  let st = __ddChartState.get(containerId);
  if (!st || !container.querySelector('.dd-cc-root')) {
    st = {
      marketKey,
      containerId,
      ohlcId,
      currency: cur,
      tf: DD_CHART_TFS.includes(tf) ? tf : (tf === '1Y' || tf === '2Y' ? 'ALL' : '6M'),
      dailyCandles: normalized,
      aggCandles: [],
      levels: levels || null,
      ticker: tickerKey || symbolLabel || '',
      viewCount: null,
      viewEnd: null,
      customZoom: false,
      hover: null,
      drag: null
    };
    __ddChartState.set(containerId, st);
    buildChartShell(container, st);
  } else {
    const tickerChanged = st.ticker !== (tickerKey || symbolLabel || '');
    st.marketKey = marketKey;
    st.ohlcId = ohlcId;
    st.currency = cur;
    st.dailyCandles = normalized;
    st.levels = levels || null;
    st.ticker = tickerKey || symbolLabel || '';
    if (tickerChanged) {
      resetZoom(st);
      st.hover = null;
    }
  }

  syncToolbar(st);
  if (activeTab === marketKey) {
    drawChart(st);
  }
}
