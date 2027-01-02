// DailyDigest — Native custom Canvas OHLCV chart engine (zero iframe, theme- & font-native)

window.activeChartOpts = window.activeChartOpts || {
  us: { style: 'heikin', interval: 'D', vol: true, ema: false, sma: false, vwap: false, bb: false, rsi: false, levels: true, ohlcLines: true, log: false },
  india: { style: 'heikin', interval: 'D', vol: true, ema: false, sma: false, vwap: false, bb: false, rsi: false, levels: true, ohlcLines: true, log: false },
  crypto: { style: 'heikin', interval: 'D', vol: true, ema: false, sma: false, vwap: false, bb: false, rsi: false, levels: true, ohlcLines: true, log: false },
  commodities: { style: 'heikin', interval: 'D', vol: true, ema: false, sma: false, vwap: false, bb: false, rsi: false, levels: true, ohlcLines: true, log: false }
};

const __ddChartState = new Map();

const DD_TF_BARS = {
  '1D': 9999,
  '1W': 5,
  '1M': 22,
  '3M': 63,
  '6M': 126,
  '1Y': 252,
  '2Y': 504,
  '5Y': 9999
};

const DD_CHART_STYLES = [
  { id: 'candles', label: 'Candles' },
  { id: 'hollow', label: 'Hollow Candles' },
  { id: 'heikin', label: 'Heikin-Ashi' },
  { id: 'bars', label: 'OHLC Bars' },
  { id: 'line', label: 'Line' },
  { id: 'area', label: 'Area' },
  { id: 'baseline', label: 'Baseline' },
  { id: 'step', label: 'Step Line' }
];

const DD_CHART_TFS = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '2Y', '5Y'];
const DD_CHART_INTERVALS = [
  { id: 'D', label: 'Daily (D)', intraday: false },
  { id: 'W', label: 'Weekly (W)', intraday: false },
  { id: 'M', label: 'Monthly (M)', intraday: false }
];

function aggregateIntraday(bars5m, mins) {
  if (!Array.isArray(bars5m) || !bars5m.length || mins <= 5) return bars5m || [];
  const stepMs = mins * 60000;
  const buckets = new Map();
  for (const b of bars5m) {
    const key = Math.floor(b.time / stepMs) * stepMs;
    const cur = buckets.get(key);
    if (!cur) {
      buckets.set(key, { ...b, time: key, date: new Date(key).toISOString() });
    } else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume += b.volume;
    }
  }
  return Array.from(buckets.values());
}

function getMarketTz(marketKey) {
  if (marketKey === 'us') return 'America/New_York';
  if (marketKey === 'india') return 'Asia/Kolkata';
  return 'UTC';
}

function normalizeIntraday(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((b) => {
      if (!Array.isArray(b) || b.length < 5) return null;
      const [tsSec, open, high, low, close, volume] = b;
      if (!Number.isFinite(tsSec) || !Number.isFinite(open) || !Number.isFinite(close)) return null;
      return { date: new Date(tsSec * 1000).toISOString(), time: tsSec * 1000, isIntraday: true, open, high: Number.isFinite(high) ? high : Math.max(open, close), low: Number.isFinite(low) ? low : Math.min(open, close), close, volume: Number.isFinite(volume) ? Math.max(0, volume) : 0 };
    })
    .filter(Boolean);
}

function fmtIntradayLabel(ms, marketKey, withDate = false) {
  const dt = new Date(ms);
  const tz = getMarketTz(marketKey);
  if (withDate) {
    return dt.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
  }
  return dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
}

function getBarsForCalendarTf(rawAgg, tf) {
  if (!rawAgg.length) return 0;
  if (tf === '5Y') return rawAgg.length;
  const lastMs = rawAgg[rawAgg.length - 1].time;
  const lastDate = new Date(lastMs);
  let cutoffMs = 0;
  if (tf === '1W') cutoffMs = lastMs - 7 * 86400000;
  else if (tf === '1M') { const d = new Date(lastDate); d.setUTCMonth(d.getUTCMonth() - 1); cutoffMs = d.getTime(); }
  else if (tf === '3M') { const d = new Date(lastDate); d.setUTCMonth(d.getUTCMonth() - 3); cutoffMs = d.getTime(); }
  else if (tf === '6M') { const d = new Date(lastDate); d.setUTCMonth(d.getUTCMonth() - 6); cutoffMs = d.getTime(); }
  else if (tf === 'YTD') cutoffMs = Date.UTC(lastDate.getUTCFullYear(), 0, 1);
  else if (tf === '1Y') { const d = new Date(lastDate); d.setUTCFullYear(d.getUTCFullYear() - 1); cutoffMs = d.getTime(); }
  else if (tf === '2Y') { const d = new Date(lastDate); d.setUTCFullYear(d.getUTCFullYear() - 2); cutoffMs = d.getTime(); }
  else return rawAgg.length;
  let idx = 0;
  for (let i = rawAgg.length - 1; i >= 0; i--) {
    if (rawAgg[i].time < cutoffMs) { idx = i + 1; break; }
  }
  return Math.max(Math.min(rawAgg.length, 5), rawAgg.length - idx);
}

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
    grid: light ? 'rgba(61, 56, 50, 0.22)' : 'rgba(148, 163, 184, 0.20)',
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
    baseUpFill: light ? 'rgba(5, 150, 105, 0.20)' : 'rgba(16, 185, 129, 0.22)',
    baseDnFill: light ? 'rgba(225, 29, 72, 0.20)' : 'rgba(244, 63, 94, 0.22)',
    ema9: '#0ea5e9',
    ema20: '#f59e0b',
    ema50: '#a855f7',
    sma20: '#f97316',
    sma50: '#6366f1',
    sma100: '#ec4899',
    vwap: '#eab308',
    rsiLine: light ? '#7c3aed' : '#a78bfa',
    userLine: light ? '#0284c7' : '#38bdf8',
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
      const day = dt.getUTCDay();
      dt.setUTCDate(dt.getUTCDate() + (day === 0 ? -6 : 1 - day));
      key = dt.toISOString().slice(0, 10);
    } else if (interval === 'M' && c.date) {
      key = c.date.slice(0, 7);
    }
    const cur = buckets.get(key);
    if (!cur) {
      buckets.set(key, { ...c });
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

function toHeikinAshi(bars) {
  const out = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const haOpen = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out.push({ ...b, open: haOpen, high: haHigh, low: haLow, close: haClose });
  }
  return out;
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

function calcSMA(series, period) {
  const out = new Array(series.length).fill(null);
  if (series.length < period) return out;
  let sum = 0;
  for (let i = 0; i < series.length; i++) {
    sum += series[i];
    if (i >= period) sum -= series[i - period];
    if (i >= period - 1) out[i] = sum / period;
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
    mid[i] = m; up[i] = m + mult * sd; lo[i] = m - mult * sd;
  }
  return { mid, up, lo };
}

function calcRSI(series, period = 14) {
  const out = new Array(series.length).fill(null);
  if (series.length <= period) return out;
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const chg = series[i] - series[i - 1];
    if (chg > 0) avgGain += chg;
    else avgLoss -= chg;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < series.length; i++) {
    const chg = series[i] - series[i - 1];
    avgGain = (avgGain * (period - 1) + (chg > 0 ? chg : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (chg < 0 ? -chg : 0)) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function calcAnchoredVWAP(visBars) {
  const out = new Array(visBars.length).fill(null);
  let pv = 0, vSum = 0;
  for (let i = 0; i < visBars.length; i++) {
    const b = visBars[i];
    const v = b.volume > 0 ? b.volume : 1;
    const tp = (b.high + b.low + b.close) / 3;
    pv += tp * v;
    vSum += v;
    out[i] = pv / vSum;
  }
  return out;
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

const TV_SYMBOL_MAP = {
  us: {
    SPY: 'AMEX:SPY', QQQ: 'NASDAQ:QQQ', DIA: 'AMEX:DIA', IWM: 'AMEX:IWM',
    NVDA: 'NASDAQ:NVDA', AAPL: 'NASDAQ:AAPL', MSFT: 'NASDAQ:MSFT',
    GOOGL: 'NASDAQ:GOOGL', AMZN: 'NASDAQ:AMZN', META: 'NASDAQ:META', TSLA: 'NASDAQ:TSLA'
  },
  crypto: {
    BTC: 'BINANCE:BTCUSDT', ETH: 'BINANCE:ETHUSDT', SOL: 'BINANCE:SOLUSDT',
    BNB: 'BINANCE:BNBUSDT', XRP: 'BINANCE:XRPUSDT', DOGE: 'BINANCE:DOGEUSDT',
    ADA: 'BINANCE:ADAUSDT', LINK: 'BINANCE:LINKUSDT'
  },
  commodities: {
    GOLD: 'TVC:GOLD', SILVER: 'TVC:SILVER', BRENT: 'TVC:UKOIL',
    WTI: 'TVC:USOIL', NATGAS: 'NYMEX:NG1!', COPPER: 'COMEX:HG1!'
  }
};

function getTvSymbol(marketKey, tickerKey) {
  if (marketKey === 'india') return null; // TradingView free embeds block NSE symbols
  const m = TV_SYMBOL_MAP[marketKey];
  if (m && m[tickerKey]) return m[tickerKey];
  if (marketKey === 'us' && tickerKey) return tickerKey;
  if (marketKey === 'crypto' && tickerKey) return `BINANCE:${tickerKey}USDT`;
  return null;
}

const TV_STYLE_MAP = {
  bars: '0',
  candles: '1',
  line: '2',
  area: '3',
  heikin: '8',
  hollow: '9',
  baseline: '10',
  step: '2'
};

const TV_INTERVAL_MAP = {
  '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1H': '60',
  'D': 'D', 'W': 'W', 'M': 'M'
};

const TV_RANGE_MAP = {
  '1D': '1D', '1W': '5D', '1M': '1M', '3M': '3M',
  '6M': '6M', 'YTD': 'YTD', '1Y': '12M', '2Y': '24M', '5Y': '60M'
};

function mountTradingViewIntoStage(st, tvSymbol) {
  const o = ensureChartOpts(st.marketKey);
  const theme = (typeof isLightMode !== 'undefined' && isLightMode) ? 'light' : 'dark';
  const bg = theme === 'light' ? '#ffffff' : '#121821';
  const style = TV_STYLE_MAP[o.style] || '8';
  const tickActive = o.tick && o.tick !== 'auto';
  const interval = tickActive
    ? (TV_INTERVAL_MAP[o.tick] || '5')
    : (st.tf === '1D' ? '5' : (TV_INTERVAL_MAP[o.interval] || 'D'));
  const range = TV_RANGE_MAP[st.tf] || '12M';
  const studies = [];
  if (o.ema) studies.push('STD;EMA');
  if (o.sma) studies.push('STD;SMA');
  if (o.vwap) studies.push('STD;VWAP');
  if (o.bb) studies.push('STD;Bollinger_Bands');
  if (o.rsi) studies.push('STD;RSI');
  const nextKey = `${tvSymbol}|${st.tf}|${interval}|${style}|${studies.join(',')}|${o.vol ? 1 : 0}|${o.log ? 1 : 0}|${theme}`;

  const ohlcEl = document.getElementById(st.ohlcId);
  const shownIv = tickActive ? o.tick : (st.tf === '1D' ? '5m' : o.interval);
  if (ohlcEl) ohlcEl.textContent = `${st.tf} · ${shownIv} · Live TV`;

  if (st.stage.dataset.tvKey === nextKey && st.stage.querySelector('.tradingview-widget-container')) {
    return;
  }
  st.stage.dataset.tvKey = nextKey;
  if (st.canvas) st.canvas.style.display = 'none';
  if (st.legend) st.legend.style.display = 'none';
  let tvHost = st.stage.querySelector('.dd-tv-host');
  if (!tvHost) {
    tvHost = document.createElement('div');
    tvHost.className = 'dd-tv-host';
    tvHost.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    st.stage.appendChild(tvHost);
  }
  tvHost.style.display = 'block';
  tvHost.innerHTML = '';

  const wrap = document.createElement('div');
  wrap.className = 'tradingview-widget-container w-full h-full';
  wrap.style.cssText = 'width:100%;height:100%;';
  const widgetDiv = document.createElement('div');
  widgetDiv.className = 'tradingview-widget-container__widget w-full h-full';
  widgetDiv.style.cssText = 'width:100%;height:100%;';
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify({
    autosize: true,
    width: '100%',
    height: '100%',
    symbol: tvSymbol,
    interval,
    range,
    timezone: 'Asia/Kolkata',
    theme,
    style,
    locale: 'en',
    backgroundColor: bg,
    gridColor: theme === 'light' ? 'rgba(61, 56, 50, 0.18)' : 'rgba(148, 163, 184, 0.18)',
    hide_top_toolbar: true,
    hide_side_toolbar: true,
    hide_legend: false,
    hide_volume: !o.vol,
    allow_symbol_change: false,
    withdateranges: false,
    studies,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com'
  });
  wrap.appendChild(widgetDiv);
  wrap.appendChild(script);
  tvHost.appendChild(wrap);
}

function showNativeCanvasInStage(st) {
  if (!st || !st.stage) return;
  const tvHost = st.stage.querySelector('.dd-tv-host');
  if (tvHost) { tvHost.innerHTML = ''; tvHost.style.display = 'none'; }
  delete st.stage.dataset.tvKey;
  if (st.canvas) st.canvas.style.display = 'block';
  if (st.legend) st.legend.style.display = 'flex';
}

const DD_TICK_OPTIONS = [
  { id: 'auto', label: 'Auto', mins: 0 },
  { id: '1m', label: '1m', mins: 1 },
  { id: '5m', label: '5m', mins: 5 },
  { id: '15m', label: '15m', mins: 15 },
  { id: '30m', label: '30m', mins: 30 },
  { id: '1H', label: '1h', mins: 60 }
];

function ensureChartOpts(marketKey) {
  if (!window.activeChartOpts[marketKey]) {
    window.activeChartOpts[marketKey] = { style: 'heikin', interval: 'D', tick: 'auto', vol: true, ema: false, sma: false, vwap: false, bb: false, rsi: false, levels: true, log: false };
  }
  const o = window.activeChartOpts[marketKey];
  if (!DD_CHART_STYLES.some((s) => s.id === o.style)) o.style = 'heikin';
  if (!DD_CHART_INTERVALS.some((iv) => iv.id === o.interval)) o.interval = 'D';
  if (!DD_TICK_OPTIONS.some((t) => t.id === o.tick)) o.tick = 'auto';
  for (const k of ['vol', 'levels']) if (typeof o[k] !== 'boolean') o[k] = true;
  for (const k of ['ema', 'sma', 'vwap', 'bb', 'rsi', 'log']) if (typeof o[k] !== 'boolean') o[k] = false;
  return o;
}

function getYtdCount(agg) {
  if (!agg.length) return 0;
  const yr = agg[agg.length - 1].date.slice(0, 4);
  let idx = agg.findIndex((b) => b.date.slice(0, 4) === yr);
  if (idx < 0) idx = 0;
  return Math.max(5, agg.length - idx);
}

function buildChartShell(container, st) {
  container.innerHTML = '';
  container.classList.add('dd-custom-chart-host');

  const root = document.createElement('div');
  root.className = 'dd-cc-root';

  const bar = document.createElement('div');
  bar.className = 'dd-cc-toolbar';

  const makeGroup = () => {
    const g = document.createElement('div');
    g.className = 'dd-cc-group';
    return g;
  };

  // Style selector (Candles, Hollow, Heikin-Ashi, Bars, Line, Area, Baseline, Step)
  const styleGrp = makeGroup();
  const styleSel = document.createElement('select');
  styleSel.className = 'dd-cc-select';
  styleSel.setAttribute('aria-label', 'Chart style');
  for (const s of DD_CHART_STYLES) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.label;
    styleSel.appendChild(opt);
  }
  styleSel.addEventListener('change', () => {
    ensureChartOpts(st.marketKey).style = styleSel.value;
    syncToolbar(st);
    drawChart(st);
  });
  styleGrp.appendChild(styleSel);

  // Timeframes (Range)
  const tfGrp = makeGroup();
  for (const tf of DD_CHART_TFS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-cc-btn';
    b.dataset.ccTf = tf;
    b.textContent = tf;
    b.title = tf === 'YTD' ? 'Year to date' : tf === '1D' ? 'Last session (intraday)' : `${tf} range`;
    b.addEventListener('click', () => {
      st.tf = tf;
      const o = ensureChartOpts(st.marketKey);
      if (tf === '1D') {
        if (!o.tick || o.tick === 'auto') o.tick = '5m';
      } else {
        o.tick = 'auto';
      }
      if (typeof activeTimeframes !== 'undefined') activeTimeframes[st.marketKey] = tf;
      resetZoom(st);
      syncToolbar(st);
      drawChart(st);
    });
    tfGrp.appendChild(b);
  }

  // Labeled OHLC dropdown (Off / Daily / Weekly / Monthly)
  const intGrp = makeGroup();
  const intLbl = document.createElement('span');
  intLbl.className = 'dd-cc-lbl';
  intLbl.textContent = 'OHLC';
  intLbl.title = 'Show/hide dotted Open / High / Low / Close lines for Daily, Weekly, or Monthly bars';
  const intSel = document.createElement('select');
  intSel.className = 'dd-cc-select';
  intSel.setAttribute('aria-label', 'OHLC interval and lines');
  const offOpt = document.createElement('option');
  offOpt.value = 'off';
  offOpt.textContent = 'Off';
  intSel.appendChild(offOpt);
  for (const iv of DD_CHART_INTERVALS) {
    const opt = document.createElement('option');
    opt.value = iv.id;
    opt.textContent = iv.label;
    intSel.appendChild(opt);
  }
  intSel.addEventListener('change', () => {
    const o = ensureChartOpts(st.marketKey);
    if (intSel.value === 'off') {
      o.ohlcLines = false;
    } else {
      o.interval = intSel.value;
      o.tick = 'auto';
      o.ohlcLines = true;
      o.engine = 'native';
      if (st.tf === '1D') st.tf = '6M';
      resetZoom(st);
    }
    syncToolbar(st);
    drawChart(st);
  });
  intGrp.append(intLbl, intSel);

  // Separate Tick Time dropdown (1m, 5m, 15m, 30m, 1h intraday candle period)
  const tickGrp = makeGroup();
  const tickLbl = document.createElement('span');
  tickLbl.className = 'dd-cc-lbl';
  tickLbl.textContent = 'Tick';
  tickLbl.title = 'Intraday candle / ticker time (1m–1h)';
  const tickSel = document.createElement('select');
  tickSel.className = 'dd-cc-select';
  tickSel.setAttribute('aria-label', 'Ticker candle time');
  for (const tk of DD_TICK_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = tk.id;
    opt.textContent = tk.label;
    tickSel.appendChild(opt);
  }
  tickSel.addEventListener('change', () => {
    const o = ensureChartOpts(st.marketKey);
    o.tick = tickSel.value;
    if (o.tick !== 'auto') st.tf = '1D';
    resetZoom(st);
    syncToolbar(st);
    drawChart(st);
  });
  tickGrp.append(tickLbl, tickSel);

  // Indicators / Overlays / Scale
  const indGrp = makeGroup();
  const indDefs = [
    { key: 'vol', label: 'Vol', title: 'Volume histogram' },
    { key: 'ema', label: 'EMA', title: 'EMA 9 / 20 / 50' },
    { key: 'sma', label: 'SMA', title: 'SMA 20 / 50 / 100' },
    { key: 'vwap', label: 'VWAP', title: 'Anchored VWAP (visible range)' },
    { key: 'bb', label: 'BB', title: 'Bollinger Bands (20, 2σ)' },
    { key: 'rsi', label: 'RSI', title: 'RSI (14) sub-pane' },
    { key: 'levels', label: '±1σ', title: 'Bear / Flat / Bull lines' },
    { key: 'log', label: 'Log', title: 'Logarithmic price scale' }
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

  // Horizontal line marker draw + clear + reset
  const actGrp = document.createElement('div');
  actGrp.className = 'dd-cc-actions';

  const drawBtn = document.createElement('button');
  drawBtn.type = 'button';
  drawBtn.className = 'dd-cc-btn';
  drawBtn.dataset.ccDraw = 'hline';
  drawBtn.textContent = '+Line';
  drawBtn.title = 'Click on Native chart to place a horizontal price line';
  drawBtn.addEventListener('click', () => {
    st.drawMode = st.drawMode === 'hline' ? null : 'hline';
    syncToolbar(st);
    canvas.style.cursor = st.drawMode ? 'cell' : 'crosshair';
  });

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'dd-cc-btn';
  modeBtn.dataset.ccMode = '1';
  modeBtn.title = 'Switch between Live TradingView and Native ±1σ chart';
  modeBtn.addEventListener('click', () => {
    const o = ensureChartOpts(st.marketKey);
    o.engine = o.engine === 'native' ? 'tv' : 'native';
    syncToolbar(st);
    drawChart(st);
  });

  const clrBtn = document.createElement('button');
  clrBtn.type = 'button';
  clrBtn.className = 'dd-cc-btn hidden';
  clrBtn.dataset.ccClear = '1';
  clrBtn.textContent = 'Clr';
  clrBtn.title = 'Clear drawn price lines';
  clrBtn.addEventListener('click', () => {
    st.userLines = [];
    st.drawMode = null;
    syncToolbar(st);
    drawChart(st);
  });

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'dd-cc-btn dd-cc-reset';
  resetBtn.textContent = 'Reset';
  resetBtn.title = 'Reset zoom & pan (or double-click chart)';
  resetBtn.addEventListener('click', () => {
    resetZoom(st);
    drawChart(st);
  });

  const fsBtn = document.createElement('button');
  fsBtn.type = 'button';
  fsBtn.className = 'dd-cc-btn dd-cc-fs';
  fsBtn.dataset.ccFs = '1';
  fsBtn.textContent = '⛶';
  fsBtn.title = 'Toggle fullscreen chart (Esc to exit)';
  fsBtn.setAttribute('aria-label', 'Toggle fullscreen chart');
  const setFullscreen = (on) => {
    st.isFullscreen = Boolean(on);
    root.classList.toggle('is-fullscreen', st.isFullscreen);
    document.body.classList.toggle('dd-chart-fs-open', st.isFullscreen);
    fsBtn.textContent = st.isFullscreen ? '✕' : '⛶';
    fsBtn.title = st.isFullscreen ? 'Exit fullscreen (Esc)' : 'Toggle fullscreen chart (Esc to exit)';
    fsBtn.classList.toggle('active', st.isFullscreen);
    if (st.canvas && st.stage && st.canvas.style.display !== 'none') {
      requestAnimationFrame(() => drawChart(st));
    }
  };
  st.setFullscreen = setFullscreen;
  fsBtn.addEventListener('click', () => setFullscreen(!st.isFullscreen));

  actGrp.append(drawBtn, clrBtn, resetBtn, modeBtn, fsBtn);
  bar.append(styleGrp, tfGrp, intGrp, tickGrp, indGrp, actGrp);

  const legend = document.createElement('div');
  legend.className = 'dd-cc-legend';

  const stage = document.createElement('div');
  stage.className = 'dd-cc-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'dd-cc-canvas';
  stage.appendChild(canvas);

  root.append(bar, legend, stage);
  container.appendChild(root);

  st.root = root;
  st.bar = bar;
  st.styleSel = styleSel;
  st.intSel = intSel;
  st.tickSel = tickSel;
  st.legend = legend;
  st.stage = stage;
  st.canvas = canvas;
  st.ctx = canvas.getContext('2d');

  const getIdxFromX = (x) => {
    const lay = st.lastLayout;
    if (!lay || !lay.visCount || !lay.barStep) return -1;
    const slot = Math.floor((x - lay.padL) / lay.barStep) - (lay.leftPadBars || 0);
    if (slot < 0 || slot >= lay.visCount) return -1;
    return slot;
  };

  const scheduleDraw = (targetSt) => {
    if (targetSt._drawRaf) return;
    targetSt._drawRaf = requestAnimationFrame(() => {
      targetSt._drawRaf = 0;
      drawChart(targetSt);
    });
  };

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (st.yDrag) {
      const dy = y - st.yDrag.startY;
      // Drag down on price axis compresses (zooms out Y); drag up stretches (zooms in Y)
      const factor = Math.exp(Math.max(-2.2, Math.min(2.2, dy * 0.008)));
      st.yScale = Math.max(0.2, Math.min(6, st.yDrag.startScale * factor));
      scheduleDraw(st);
      return;
    }
    if (st.drag) {
      const dx = x - st.drag.startX;
      const dy = y - st.drag.startY;
      const lay = st.lastLayout;
      if (lay && lay.barStep > 0) {
        const total = st.aggCandles.length;
        const winF = Math.min(total, Number.isFinite(st._zoomF) ? st._zoomF : (st.viewCount || total));
        const minEndF = Math.max(Math.min(total, 5), winF * 0.25);
        const maxEndF = total + winF * 0.7;
        const nextEndF = Math.max(minEndF, Math.min(maxEndF, st.drag.startEndF - dx / lay.barStep));
        st._zoomF = winF;
        st._endF = nextEndF;
        st.viewEnd = Math.round(nextEndF);
        // Free vertical pan (drag up lifts chart, drag down lowers chart)
        if (lay.priceH > 0) {
          st.yOffset = st.drag.startYOffset + (dy / lay.priceH) * (st.drag.startSpan || 0);
        }
        if (!st.customZoom && (Math.abs(dx) > 2 || Math.abs(dy) > 3)) {
          st.customZoom = true;
          syncToolbar(st);
        }
        scheduleDraw(st);
      }
      return;
    }
    // Show ns-resize on right Y-axis rail; grab anywhere inside plot
    const lay = st.lastLayout;
    if (!st.drawMode && lay && x > lay.padL + lay.plotW) canvas.style.cursor = 'ns-resize';
    else if (!st.drawMode) canvas.style.cursor = 'grab';
    st.hover = { x, y, idx: getIdxFromX(x) };
    scheduleDraw(st);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (st.drawMode === 'hline' && st.lastLayout && st.lastLayout.priceOfY) {
      const lay = st.lastLayout;
      if (y >= lay.padT && y <= lay.padT + lay.priceH) {
        const price = lay.priceOfY(y);
        if (Number.isFinite(price)) {
          st.userLines.push(price);
          st.drawMode = null;
          canvas.style.cursor = 'grab';
          syncToolbar(st);
          drawChart(st);
        }
      }
      return;
    }
    // Clicking/dragging inside right Y-axis stretches/compresses price scale
    if (st.lastLayout && x > st.lastLayout.padL + st.lastLayout.plotW) {
      st.yDrag = { startY: y, startScale: st.yScale || 1 };
      canvas.setPointerCapture?.(e.pointerId);
      canvas.style.cursor = 'ns-resize';
      return;
    }
    const curSpan = st.lastLayout?.span || 0;
    const startEndF = Number.isFinite(st._endF) ? st._endF : (st.viewEnd ?? st.aggCandles.length);
    st.drag = { startX: x, startY: y, startEndF, startYOffset: st.yOffset || 0, startSpan: curSpan };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('dblclick', () => {
    resetZoom(st);
    syncToolbar(st);
    drawChart(st);
  });

  const endDrag = () => {
    if (!st.drag && !st.yDrag) return;
    st.drag = null;
    st.yDrag = null;
    canvas.style.cursor = st.drawMode ? 'cell' : 'grab';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointerleave', () => { st.hover = null; drawChart(st); });

  canvas.addEventListener('wheel', (e) => {
    if (!st.aggCandles.length || e.deltaY === 0) return;
    e.preventDefault();
    const total = st.aggCandles.length;
    const rawDy = e.deltaMode === 1 ? e.deltaY * 16 : (e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY);
    const dy = Math.max(-180, Math.min(180, rawDy));
    const defWin = Math.min(total, DD_TF_BARS[st.tf] || 126);
    const curF = Number.isFinite(st._zoomF) ? st._zoomF : Math.min(total, st.viewCount || defWin);
    const curEndF = Number.isFinite(st._endF) ? st._endF : Math.max(curF, Math.min(total, st.viewEnd ?? total));
    const curStartF = curEndF - curF;

    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const lay = st.lastLayout;
    const anchorFrac = lay && lay.plotW > 0 ? Math.max(0, Math.min(1, (mx - lay.padL) / lay.plotW)) : 1;
    const anchorBar = curStartF + anchorFrac * curF;

    const minBars = Math.min(total, 3);
    const maxBars = Math.max(total, Math.round(total * 1.4));
    const nextF = Math.max(minBars, Math.min(maxBars, curF * Math.exp(dy * 0.0014)));
    const minEndF = Math.max(Math.min(total, 5), nextF * 0.25);
    const maxEndF = total + nextF * 0.7;
    const nextEndF = Math.max(minEndF, Math.min(maxEndF, anchorBar + (1 - anchorFrac) * nextF));

    st._zoomF = nextF;
    st._endF = nextEndF;
    st.viewCount = Math.max(minBars, Math.min(maxBars, Math.round(nextF)));
    st.viewEnd = Math.max(Math.round(minEndF), Math.min(Math.round(maxEndF), Math.round(nextEndF)));
    const nextCustom = st.viewCount !== defWin || st.viewEnd !== total;
    if (nextCustom !== st.customZoom) {
      st.customZoom = nextCustom;
      syncToolbar(st);
    }
    if (!st._wheelRaf) {
      st._wheelRaf = requestAnimationFrame(() => {
        st._wheelRaf = 0;
        drawChart(st);
      });
    }
  }, { passive: false });

  if (typeof ResizeObserver !== 'undefined') {
    let roRaf = 0;
    st.ro = new ResizeObserver(() => {
      if (roRaf) return;
      roRaf = requestAnimationFrame(() => { roRaf = 0; drawChart(st); });
    });
    st.ro.observe(stage);
  }
}

function resetZoom(st) {
  st.customZoom = false;
  st.viewCount = null;
  st.viewEnd = null;
  st._zoomF = null;
  st._endF = null;
  st.yScale = 1;
  st.yOffset = 0;
}

function syncToolbar(st) {
  if (!st.bar) return;
  const o = ensureChartOpts(st.marketKey);
  if (st.styleSel) st.styleSel.value = o.style;
  if (st.intSel) st.intSel.value = o.ohlcLines === false ? 'off' : o.interval;
  if (st.tickSel) st.tickSel.value = o.tick || 'auto';
  st.bar.querySelectorAll('[data-cc-tf]').forEach((b) => b.classList.toggle('active', !st.customZoom && b.dataset.ccTf === st.tf));
  st.bar.querySelectorAll('[data-cc-ind]').forEach((b) => b.classList.toggle('active', Boolean(o[b.dataset.ccInd])));
  const modeBtn = st.bar.querySelector('[data-cc-mode]');
  const tvSym = getTvSymbol(st.marketKey, st.ticker);
  const usingTv = Boolean(tvSym && o.engine !== 'native');
  if (modeBtn) {
    modeBtn.classList.toggle('hidden', !tvSym);
    modeBtn.textContent = usingTv ? 'Native' : 'Live TV';
    modeBtn.classList.toggle('active', !usingTv && Boolean(tvSym));
  }
  const drawBtn = st.bar.querySelector('[data-cc-draw]');
  if (drawBtn) {
    drawBtn.classList.toggle('hidden', usingTv);
    drawBtn.classList.toggle('active', st.drawMode === 'hline');
  }
  const clrBtn = st.bar.querySelector('[data-cc-clear]');
  if (clrBtn) clrBtn.classList.toggle('hidden', usingTv || !st.userLines || st.userLines.length === 0);
  const resetBtn = st.bar.querySelector('.dd-cc-reset');
  if (resetBtn) resetBtn.classList.toggle('hidden', usingTv);
  st.bar.querySelectorAll('[data-cc-ind="levels"], [data-cc-ind="log"]').forEach((b) => b.classList.toggle('hidden', usingTv));
}

function updateLegend(st, bar, prevBar, extras, span, isHA) {
  if (!st.legend) return;
  if (!bar) { st.legend.textContent = 'No OHLCV data available for this ticker.'; return; }
  const chg = prevBar && prevBar.close > 0 ? ((bar.close - prevBar.close) / prevBar.close) * 100 : null;
  const cls = chg === null ? 'txt-muted' : (bar.close >= bar.open ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400');
  const chgHtml = chg === null ? '' : `<span class="${cls} dd-num font-semibold">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</span>`;
  const o = ensureChartOpts(st.marketKey);
  const fp = (v) => fmtChartPrice(v, st.currency, span);
  const dateLbl = bar.isIntraday ? fmtIntradayLabel(bar.time, st.marketKey, true) : fmtChartDate(bar.date);
  const parts = [
    `<span class="txt-muted">${dateLbl}${isHA ? ' HA' : ''}</span>`,
    `<span><span class="txt-muted">Open</span> <strong class="txt-primary">${fp(bar.open)}</strong></span>`,
    `<span><span class="txt-muted">High</span> <strong class="txt-primary">${fp(bar.high)}</strong></span>`,
    `<span><span class="txt-muted">Low</span> <strong class="txt-primary">${fp(bar.low)}</strong></span>`,
    `<span><span class="txt-muted">Close</span> <strong class="${cls}">${fp(bar.close)}</strong></span>`,
    chgHtml,
    bar.volume > 0 ? `<span><span class="txt-muted">Vol</span> <strong class="txt-secondary">${fmtChartVol(bar.volume)}</strong></span>` : ''
  ];
  if (o.ema && extras.ema) {
    if (extras.ema.e9 != null) parts.push(`<span style="color:#0ea5e9">E9 ${fp(extras.ema.e9)}</span>`);
    if (extras.ema.e20 != null) parts.push(`<span style="color:#f59e0b">E20 ${fp(extras.ema.e20)}</span>`);
    if (extras.ema.e50 != null) parts.push(`<span style="color:#a855f7">E50 ${fp(extras.ema.e50)}</span>`);
  }
  if (o.sma && extras.sma) {
    if (extras.sma.s20 != null) parts.push(`<span style="color:#f97316">S20 ${fp(extras.sma.s20)}</span>`);
    if (extras.sma.s50 != null) parts.push(`<span style="color:#6366f1">S50 ${fp(extras.sma.s50)}</span>`);
    if (extras.sma.s100 != null) parts.push(`<span style="color:#ec4899">S100 ${fp(extras.sma.s100)}</span>`);
  }
  if (o.vwap && extras.vwap != null) parts.push(`<span style="color:#eab308">VWAP ${fp(extras.vwap)}</span>`);
  if (o.bb && extras.bb?.up != null) parts.push(`<span style="color:#60a5fa">BB ${fp(extras.bb.lo)}–${fp(extras.bb.up)}</span>`);
  if (o.rsi && extras.rsi != null) parts.push(`<span style="color:#a78bfa">RSI ${extras.rsi.toFixed(1)}</span>`);
  st.legend.innerHTML = parts.filter(Boolean).join('');
}

function drawChart(st) {
  if (!st || !st.canvas || !st.stage) return;
  const o = ensureChartOpts(st.marketKey);
  const tvSym = getTvSymbol(st.marketKey, st.ticker);
  if (tvSym && o.engine !== 'native') {
    mountTradingViewIntoStage(st, tvSym);
    return;
  }
  showNativeCanvasInStage(st);
  const tickActive = o.tick && o.tick !== 'auto';
  const tickSpec = DD_TICK_OPTIONS.find((t) => t.id === o.tick) || DD_TICK_OPTIONS[0];
  const is1D = st.tf === '1D' || tickActive;
  const rawAgg = is1D
    ? (tickSpec.id === '1m' ? (st.intraday1mBars || []) : aggregateIntraday(st.intradayBars || [], tickSpec.mins >= 5 ? tickSpec.mins : 5))
    : aggregateCandles(st.dailyCandles || [], o.interval);
  const isHA = o.style === 'heikin';
  const agg = isHA ? toHeikinAshi(rawAgg) : rawAgg;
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

  const ohlcEl = document.getElementById(st.ohlcId);
  const ivLabel = is1D ? (tickActive ? tickSpec.id : '5m') : o.interval;
  if (ohlcEl) ohlcEl.textContent = `${st.customZoom ? 'Zoom' : st.tf} · ${ivLabel} · ${agg.length} bars${o.log ? ' · LOG' : ''}`;

  if (!agg.length) {
    st.lastLayout = null;
    ctx.fillStyle = C.textMuted;
    ctx.font = '500 12px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(is1D ? '5m intraday bars unavailable for this ticker right now — try 1W or 1M.' : 'No OHLCV candle data available yet for this ticker.', W / 2, H / 2);
    updateLegend(st, null, null, {}, 1, false);
    return;
  }

  // Indicators computed on raw closes (standard convention even for Heikin-Ashi)
  const closes = rawAgg.map((c) => c.close);
  const ema9 = o.ema ? calcEMA(closes, 9) : null;
  const ema20 = o.ema ? calcEMA(closes, 20) : null;
  const ema50 = o.ema ? calcEMA(closes, 50) : null;
  const sma20 = o.sma ? calcSMA(closes, 20) : null;
  const sma50 = o.sma ? calcSMA(closes, 50) : null;
  const sma100 = o.sma ? calcSMA(closes, 100) : null;
  const bb = o.bb ? calcBB(closes, 20, 2) : null;
  const rsiArr = o.rsi ? calcRSI(closes, 14) : null;

  const tfBars = is1D ? agg.length : getBarsForCalendarTf(rawAgg, st.tf);
  const winDefault = Math.max(1, Math.min(agg.length, tfBars));
  const maxBarsView = Math.max(agg.length, Math.round(agg.length * 1.4));
  const win = Math.max(1, Math.min(maxBarsView, st.customZoom && Number.isFinite(st.viewCount) ? st.viewCount : winDefault));
  const minEnd = Math.max(Math.min(agg.length, 5), Math.round(win * 0.25));
  const maxEnd = agg.length + Math.round(win * 0.7);
  const rawEnd = st.customZoom && Number.isFinite(st.viewEnd) ? st.viewEnd : agg.length;
  const end = Math.max(minEnd, Math.min(maxEnd, rawEnd));
  const rawStart = end - win;
  const sliceStart = Math.max(0, rawStart);
  const sliceEnd = Math.min(agg.length, end);
  const leftPadBars = sliceStart - rawStart;
  const start = sliceStart;
  st.viewCount = win;
  st.viewEnd = end;
  const vis = agg.slice(sliceStart, sliceEnd);
  const visRaw = rawAgg.slice(sliceStart, sliceEnd);
  const visCount = vis.length;
  if (!visCount) return;
  const vwapVis = o.vwap ? calcAnchoredVWAP(visRaw) : null;
  if (ohlcEl) ohlcEl.textContent = `${st.customZoom ? 'Zoom' : st.tf} · ${ivLabel} · ${visCount} bars${o.log ? ' · LOG' : ''}`;

  // Pane geometry
  const padL = 10;
  const padR = W < 440 ? 60 : 74;
  const padT = 10;
  const padB = 26;
  const plotW = W - padL - padR;
  const totalH = H - padT - padB;
  const hasRsi = Boolean(o.rsi && rsiArr && rsiArr.slice(start, end).some((v) => v != null));
  const hasVol = o.vol && vis.some((c) => c.volume > 0);
  const rsiH = hasRsi ? Math.max(58, totalH * 0.21) : 0;
  const rsiGap = hasRsi ? 10 : 0;
  const mainH = totalH - rsiH - rsiGap;
  const priceH = hasVol ? mainH * 0.80 : mainH;
  const volTop = padT + priceH + mainH * 0.03;
  const volH = hasVol ? mainH - priceH - mainH * 0.03 : 0;
  const rsiTop = padT + mainH + rsiGap;

  // Min / Max price
  let minP = Infinity, maxP = -Infinity, maxVol = 0;
  for (let i = 0; i < visCount; i++) {
    const c = vis[i];
    const gi = start + i;
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
    if (c.volume > maxVol) maxVol = c.volume;
    if (o.ema) [ema9[gi], ema20[gi], ema50[gi]].forEach((v) => { if (v != null) { minP = Math.min(minP, v); maxP = Math.max(maxP, v); } });
    if (o.sma) [sma20[gi], sma50[gi], sma100[gi]].forEach((v) => { if (v != null) { minP = Math.min(minP, v); maxP = Math.max(maxP, v); } });
    if (o.vwap && vwapVis[i] != null) { minP = Math.min(minP, vwapVis[i]); maxP = Math.max(maxP, vwapVis[i]); }
    if (o.bb && bb.up[gi] != null) { minP = Math.min(minP, bb.lo[gi]); maxP = Math.max(maxP, bb.up[gi]); }
  }
  const bearLvl = parseChartLevel(st.levels?.bear);
  const baseLvl = parseChartLevel(st.levels?.base);
  const bullLvl = parseChartLevel(st.levels?.bull);
  if (o.levels && visCount <= 65) {
    if (bearLvl != null && bearLvl > minP * 0.85 && bearLvl < maxP * 1.15) { minP = Math.min(minP, bearLvl); maxP = Math.max(maxP, bearLvl); }
    if (bullLvl != null && bullLvl > minP * 0.85 && bullLvl < maxP * 1.15) { minP = Math.min(minP, bullLvl); maxP = Math.max(maxP, bullLvl); }
  }
  const useLog = Boolean(o.log && minP > 0);
  const rawSpan = maxP - minP || Math.max(1, maxP * 0.02);
  const yMid = (minP + maxP) / 2;
  const yScale = Number.isFinite(st.yScale) && st.yScale > 0 ? st.yScale : 1;
  const yOff = Number.isFinite(st.yOffset) ? st.yOffset : 0;
  if (useLog) {
    const lHalf = ((Math.log(maxP) - Math.log(minP)) / 2) * 1.06 * yScale;
    const lMid = (Math.log(maxP) + Math.log(minP)) / 2 + (yOff / Math.max(1e-6, rawSpan)) * (lHalf * 2);
    minP = Math.exp(lMid - lHalf);
    maxP = Math.exp(lMid + lHalf);
  } else {
    const half = (rawSpan / 2) * 1.12 * yScale;
    minP = yMid + yOff - half;
    maxP = yMid + yOff + half;
  }
  const span = maxP - minP;
  const logMin = useLog ? Math.log(minP) : 0;
  const logSpan = useLog ? Math.log(maxP) - logMin : 1;

  const yOf = (p) => useLog
    ? padT + ((Math.log(maxP) - Math.log(Math.max(minP * 0.1, p))) / logSpan) * priceH
    : padT + ((maxP - p) / span) * priceH;
  const priceOfY = (y) => useLog
    ? Math.exp(Math.log(maxP) - ((y - padT) / priceH) * logSpan)
    : maxP - ((y - padT) / priceH) * span;

  const barStep = plotW / win;
  // Sub-bar fractional shift + free past/future margin for true TradingView-style panning
  const fracEnd = Number.isFinite(st._endF) ? (st._endF - Math.round(st._endF)) : 0;
  const xOf = (i) => padL + (i + leftPadBars + 0.5 - fracEnd) * barStep;
  const bodyW = Math.max(1, Math.min(18, barStep * 0.68));

  st.lastLayout = { padL, padR, padT, padB, plotW, plotH: totalH, priceH, visCount, win, leftPadBars, barStep, priceOfY, span: useLog ? rawSpan : span };

  // Price Grid + Right Y-Axis
  ctx.font = '600 12px "Source Serif 4", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const t of niceTicks(minP, maxP, Math.max(5, Math.min(10, Math.round(priceH / 38))))) {
    const y = Math.round(yOf(t)) + 0.5;
    if (y < padT || y > padT + priceH) continue;
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    ctx.fillStyle = C.textMuted;
    ctx.fillText(fmtChartPrice(t, st.currency, span), padL + plotW + 6, y);
  }

  // Time Grid + X-Axis based on ACTUAL calendar span (works identically across Equities, India, Commodities & 24/7 Crypto)
  ctx.font = '500 10.5px "IBM Plex Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const xTicks = [];
  const minLabelGap = 62;
  let lastTickX = -999;
  const spanDays = visCount >= 2 ? (vis[visCount - 1].time - vis[0].time) / 86400000 : 0;
  if (is1D) {
    const maxLabels = Math.max(3, Math.floor(plotW / 80));
    const step = Math.max(1, Math.ceil(visCount / maxLabels));
    for (let i = 0; i < visCount; i += step) {
      const x = xOf(i);
      if (x < padL + 26 || x > padL + plotW - 26) continue;
      if (x - lastTickX < minLabelGap) continue;
      xTicks.push({ x: Math.round(x) + 0.5, lbl: fmtIntradayLabel(vis[i].time, st.marketKey, false), isMajor: false });
      lastTickX = x;
    }
  } else if (spanDays > 430) {
    // 2Y / 5Y — crisp year ticks (and Jul half-year ticks when wide enough on 2Y)
    let prevYm = '';
    const showHalfYr = spanDays <= 820 && plotW >= 640;
    for (let i = 0; i < visCount; i++) {
      const ds = vis[i].date || '';
      const ym = ds.slice(0, 7);
      if (!ym || ym === prevYm) continue;
      prevYm = ym;
      const mo = ds.slice(5, 7);
      const isJan = mo === '01';
      if (!isJan && !(showHalfYr && mo === '07')) continue;
      const x = xOf(i);
      if (x < padL + 18 || x > padL + plotW - 18) continue;
      if (x - lastTickX < 52) continue;
      xTicks.push({ x: Math.round(x) + 0.5, lbl: isJan ? ds.slice(0, 4) : 'Jul', isMajor: isJan });
      lastTickX = x;
    }
  } else if (spanDays > 45) {
    // 3M / 6M / YTD / 1Y (including 365-day Crypto!) — show ALL 12 months on desktop/tablet
    let prevYm = '';
    const monthStep = plotW >= 540 ? 1 : 2;
    const monthGap = plotW >= 540 ? 38 : 48;
    let mCount = 0;
    for (let i = 0; i < visCount; i++) {
      const ds = vis[i].date || '';
      const ym = ds.slice(0, 7);
      if (ym && ym !== prevYm) {
        prevYm = ym;
        const isJan = ds.slice(5, 7) === '01';
        mCount += 1;
        if (i > 0 && !isJan && mCount % monthStep !== 0) continue;
        if (i === 0 && Number(ds.slice(8, 10)) > 10) continue;
        const x = xOf(i);
        if (x < padL || x > padL + plotW - 12) continue;
        const clampedX = Math.max(padL + (isJan ? 18 : 12), Math.min(padL + plotW - 14, x));
        if (clampedX - lastTickX < monthGap) continue;
        const dt = new Date(`${ds}T00:00:00Z`);
        const lbl = isJan
          ? dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
          : dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
        xTicks.push({ x: Math.round(clampedX) + 0.5, lbl, isMajor: isJan });
        lastTickX = clampedX;
      }
    }
  } else {
    const maxLabels = Math.max(3, Math.floor(plotW / 84));
    const step = Math.max(1, Math.ceil(visCount / maxLabels));
    for (let i = 0; i < visCount; i += step) {
      const x = xOf(i);
      if (x < padL + 24 || x > padL + plotW - 24) continue;
      if (x - lastTickX < minLabelGap) continue;
      xTicks.push({ x: Math.round(x) + 0.5, lbl: fmtChartDate(vis[i].date, true), isMajor: false });
      lastTickX = x;
    }
  }
  const axisY = padT + totalH + padB / 2;
  for (const tk of xTicks) {
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tk.x, padT); ctx.lineTo(tk.x, padT + totalH); ctx.stroke();
    ctx.fillStyle = tk.isMajor ? C.text : C.textMuted;
    ctx.fillText(tk.lbl, tk.x, axisY);
  }
  // Subtle baseline strip under X-axis labels
  ctx.fillStyle = C.border;
  ctx.fillRect(padL, padT + totalH, plotW, 1);

  // Axis Borders
  ctx.strokeStyle = C.border;
  ctx.beginPath();
  ctx.moveTo(padL + plotW + 0.5, padT); ctx.lineTo(padL + plotW + 0.5, padT + totalH);
  ctx.moveTo(padL, padT + mainH + 0.5); ctx.lineTo(padL + plotW, padT + mainH + 0.5);
  if (hasRsi) { ctx.moveTo(padL, padT + totalH + 0.5); ctx.lineTo(padL + plotW, padT + totalH + 0.5); }
  ctx.stroke();

  // Clip main plot
  ctx.save();
  ctx.beginPath();
  ctx.rect(padL, padT, plotW, mainH);
  ctx.clip();

  // Dotted OHLC reference lines for the latest bar of the selected timeframe — left-side non-overlapping pill bubbles only
  if (o.ohlcLines !== false && rawAgg.length) {
    const isDark = document.documentElement.classList.contains('dark');
    const refBar = rawAgg[rawAgg.length - 1];
    const tfTag = is1D ? (tickActive ? tickSpec.id : '5m') : o.interval;
    const entries = [
      { key: 'H', val: refBar.high, line: isDark ? '#34d399' : '#059669', bg: isDark ? '#064e3b' : '#d1fae5', fg: isDark ? '#6ee7b7' : '#065f46' },
      { key: 'O', val: refBar.open, line: isDark ? '#fbbf24' : '#d97706', bg: isDark ? '#78350f' : '#fef3c7', fg: isDark ? '#fde68a' : '#92400e' },
      { key: 'C', val: refBar.close, line: isDark ? '#60a5fa' : '#2563eb', bg: isDark ? '#1e3a8a' : '#dbeafe', fg: isDark ? '#bfdbfe' : '#1e40af' },
      { key: 'L', val: refBar.low, line: isDark ? '#fb7185' : '#e11d48', bg: isDark ? '#881337' : '#ffe4e6', fg: isDark ? '#fecdd3' : '#9f1239' }
    ].filter((it) => Number.isFinite(it.val) && it.val >= minP && it.val <= maxP)
      .map((it) => ({ ...it, y: Math.round(yOf(it.val)) + 0.5, label: `${tfTag} ${it.key} ${fmtChartPrice(it.val, st.currency, span)}` }))
      .sort((a, b) => a.y - b.y);

    // Draw exact dotted lines first (no text on right edge)
    for (const it of entries) {
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = it.line;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(padL, it.y);
      ctx.lineTo(padL + plotW, it.y);
      ctx.stroke();
      ctx.restore();
    }

    // Separate bubble Y positions vertically so bubbles never overlap
    const bubbleH = 17;
    const minGap = 19;
    const minY = padT + 2 + bubbleH / 2;
    const maxY = padT + priceH - 2 - bubbleH / 2;
    const placed = entries.map((it) => ({ ...it, by: Math.max(minY, Math.min(maxY, it.y)) }));
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i < placed.length; i++) {
        if (placed[i].by - placed[i - 1].by < minGap) {
          const mid = (placed[i].by + placed[i - 1].by) / 2;
          placed[i - 1].by = mid - minGap / 2;
          placed[i].by = mid + minGap / 2;
        }
      }
      if (placed.length && placed[0].by < minY) {
        const shift = minY - placed[0].by;
        placed.forEach((p) => { p.by += shift; });
      }
      if (placed.length && placed[placed.length - 1].by > maxY) {
        const shift = placed[placed.length - 1].by - maxY;
        placed.forEach((p) => { p.by -= shift; });
      }
    }

    // Draw rounded pill bubbles cleanly along left edge
    ctx.save();
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const p of placed) {
      const tw = ctx.measureText(p.label).width;
      const bw = tw + 12;
      const bx = padL + 6;
      const top = p.by - bubbleH / 2;
      const r = 8.5;
      ctx.beginPath();
      ctx.roundRect(bx, top, bw, bubbleH, r);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = p.fg;
      ctx.fillText(p.label, bx + 6, p.by + 0.5);
    }
    ctx.restore();
  }

  // ±1σ target lines
  if (o.levels) {
    const drawLvl = (val, color, label) => {
      if (val == null || val < minP || val > maxP) return;
      const y = Math.round(yOf(val)) + 0.5;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color; ctx.font = '600 11px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(label, padL + 4, y - 2);
      ctx.restore();
    };
    drawLvl(bullLvl, C.bullLvl, `Bull ${fmtChartPrice(bullLvl, st.currency, span)}`);
    drawLvl(baseLvl, C.flatLvl, 'Flat');
    drawLvl(bearLvl, C.bearLvl, `Bear ${fmtChartPrice(bearLvl, st.currency, span)}`);
  }

  // User drawn horizontal price lines
  if (Array.isArray(st.userLines) && st.userLines.length) {
    for (const ul of st.userLines) {
      if (ul < minP || ul > maxP) continue;
      const y = Math.round(yOf(ul)) + 0.5;
      ctx.save();
      ctx.setLineDash([6, 3]);
      ctx.strokeStyle = C.userLine; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = C.userLine; ctx.font = '600 11px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(fmtChartPrice(ul, st.currency, span), padL + plotW - 4, y - 2);
      ctx.restore();
    }
  }

  const drawOverlay = (arr, color, lw = 1.25, dash = [], offset = start) => {
    ctx.save();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < visCount; i++) {
      const val = arr[offset + i];
      if (val == null) { started = false; continue; }
      if (!started) { ctx.moveTo(xOf(i), yOf(val)); started = true; }
      else ctx.lineTo(xOf(i), yOf(val));
    }
    ctx.stroke();
    ctx.restore();
  };

  // Bollinger Bands
  if (o.bb && bb) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < visCount; i++) {
      const u = bb.up[start + i];
      if (u == null) continue;
      if (!started) { ctx.moveTo(xOf(i), yOf(u)); started = true; } else ctx.lineTo(xOf(i), yOf(u));
    }
    for (let i = visCount - 1; i >= 0; i--) {
      const l = bb.lo[start + i];
      if (l != null) ctx.lineTo(xOf(i), yOf(l));
    }
    ctx.closePath();
    ctx.fillStyle = C.bbFill; ctx.fill();
    drawOverlay(bb.up, C.bbStroke, 1);
    drawOverlay(bb.lo, C.bbStroke, 1);
    drawOverlay(bb.mid, C.bbStroke, 0.9, [3, 3]);
  }

  // Volume histogram
  if (hasVol && maxVol > 0) {
    for (let i = 0; i < visCount; i++) {
      const c = visRaw[i];
      if (!c.volume) continue;
      const h = Math.max(1, (c.volume / maxVol) * volH);
      ctx.fillStyle = c.close >= c.open ? C.upVol : C.downVol;
      ctx.fillRect(xOf(i) - bodyW / 2, volTop + volH - h, bodyW, h);
    }
  }

  // Main series style
  const style = o.style;
  if (style === 'baseline') {
    const baseVal = vis[0].close;
    const baseY = yOf(baseVal);
    // Reference dashed baseline
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = C.cross; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, baseY); ctx.lineTo(padL + plotW, baseY); ctx.stroke();
    ctx.restore();

    const drawHalf = (clipTop, clipBot, fillCol, strokeCol) => {
      ctx.save();
      ctx.beginPath(); ctx.rect(padL, clipTop, plotW, Math.max(0, clipBot - clipTop)); ctx.clip();
      ctx.beginPath();
      ctx.moveTo(xOf(0), baseY);
      for (let i = 0; i < visCount; i++) ctx.lineTo(xOf(i), yOf(vis[i].close));
      ctx.lineTo(xOf(visCount - 1), baseY);
      ctx.closePath();
      ctx.fillStyle = fillCol; ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < visCount; i++) {
        if (i === 0) ctx.moveTo(xOf(i), yOf(vis[i].close)); else ctx.lineTo(xOf(i), yOf(vis[i].close));
      }
      ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.restore();
    };
    drawHalf(padT, baseY, C.baseUpFill, C.up);
    drawHalf(baseY, padT + priceH, C.baseDnFill, C.down);
  } else if (style === 'line' || style === 'area' || style === 'step') {
    if (style === 'area') {
      const grad = ctx.createLinearGradient(0, padT, 0, padT + priceH);
      grad.addColorStop(0, C.areaTop); grad.addColorStop(1, C.areaBot);
      ctx.beginPath();
      ctx.moveTo(xOf(0), padT + priceH);
      for (let i = 0; i < visCount; i++) ctx.lineTo(xOf(i), yOf(vis[i].close));
      ctx.lineTo(xOf(visCount - 1), padT + priceH);
      ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
    }
    ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < visCount; i++) {
      const px = xOf(i), py = yOf(vis[i].close);
      if (i === 0) ctx.moveTo(px, py);
      else if (style === 'step') { ctx.lineTo(px, yOf(vis[i - 1].close)); ctx.lineTo(px, py); }
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = C.line;
    ctx.beginPath(); ctx.arc(xOf(visCount - 1), yOf(vis[visCount - 1].close), 3.2, 0, Math.PI * 2); ctx.fill();
  } else if (style === 'bars') {
    const tick = Math.max(2, bodyW * 0.48);
    ctx.lineWidth = Math.max(1.2, Math.min(2, barStep * 0.14));
    for (let i = 0; i < visCount; i++) {
      const c = vis[i]; const cx = Math.round(xOf(i)) + 0.5;
      ctx.strokeStyle = c.close >= c.open ? C.up : C.down;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(c.high)); ctx.lineTo(cx, yOf(c.low));
      ctx.moveTo(cx - tick, yOf(c.open)); ctx.lineTo(cx, yOf(c.open));
      ctx.moveTo(cx, yOf(c.close)); ctx.lineTo(cx + tick, yOf(c.close));
      ctx.stroke();
    }
  } else {
    // Candles, Hollow Candles, Heikin-Ashi
    const hollow = style === 'hollow';
    for (let i = 0; i < visCount; i++) {
      const c = vis[i];
      const up = c.close >= c.open;
      const col = up ? C.up : C.down;
      const cx = Math.round(xOf(i)) + 0.5;
      const yO = yOf(c.open), yC = yOf(c.close);
      const top = Math.min(yO, yC), bh = Math.max(1.5, Math.abs(yC - yO));
      ctx.strokeStyle = col; ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(c.high)); ctx.lineTo(cx, top);
      ctx.moveTo(cx, top + bh); ctx.lineTo(cx, yOf(c.low));
      ctx.stroke();
      const bx = Math.round(cx - bodyW / 2) + 0.5;
      if (hollow && up) {
        ctx.fillStyle = C.bg; ctx.fillRect(bx, top, bodyW, bh);
        ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.strokeRect(bx, top, bodyW, bh);
      } else {
        ctx.fillStyle = col; ctx.fillRect(bx, top, bodyW, bh);
      }
    }
  }

  // Overlays drawn cleanly over price series
  if (o.ema) { drawOverlay(ema9, C.ema9, 1.3); drawOverlay(ema20, C.ema20, 1.3); drawOverlay(ema50, C.ema50, 1.3); }
  if (o.sma) { drawOverlay(sma20, C.sma20, 1.25); drawOverlay(sma50, C.sma50, 1.25); drawOverlay(sma100, C.sma100, 1.25); }
  if (o.vwap && vwapVis) drawOverlay(vwapVis, C.vwap, 1.35, [5, 3], 0);

  ctx.restore();

  // RSI (14) sub-pane
  if (hasRsi) {
    const yRsi = (val) => rsiTop + ((100 - val) / 100) * rsiH;
    ctx.fillStyle = C.inner;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(padL, rsiTop, plotW, rsiH);
    ctx.globalAlpha = 1;
    // 70 / 30 lines
    for (const lv of [30, 50, 70]) {
      const y = Math.round(yRsi(lv)) + 0.5;
      ctx.save();
      ctx.setLineDash(lv === 50 ? [2, 3] : [4, 4]);
      ctx.strokeStyle = lv === 70 ? C.bearLvl : lv === 30 ? C.bullLvl : C.grid;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.restore();
      if (lv !== 50) {
        ctx.fillStyle = C.textMuted; ctx.font = '600 11px "Source Serif 4", Georgia, serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(String(lv), padL + plotW + 6, y);
      }
    }
    ctx.fillStyle = C.rsiLine; ctx.font = '600 11px "Source Serif 4", Georgia, serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('RSI(14)', padL + 4, rsiTop + 2);
    ctx.strokeStyle = C.rsiLine; ctx.lineWidth = 1.4;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < visCount; i++) {
      const rv = rsiArr[start + i];
      if (rv == null) { started = false; continue; }
      if (!started) { ctx.moveTo(xOf(i), yRsi(rv)); started = true; } else ctx.lineTo(xOf(i), yRsi(rv));
    }
    ctx.stroke();
  }

  // Last price line + right pill (ALWAYS use real raw close, never Heikin-Ashi averaged close!)
  const lastBar = visRaw[visCount - 1];
  const lastCol = lastBar.close >= lastBar.open ? C.up : C.down;
  const lastY = Math.max(padT + 9, Math.min(padT + priceH - 9, yOf(lastBar.close)));
  ctx.save();
  ctx.setLineDash([2, 3]); ctx.strokeStyle = lastCol; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(padL, Math.round(lastY) + 0.5); ctx.lineTo(padL + plotW, Math.round(lastY) + 0.5); ctx.stroke();
  ctx.restore();

  ctx.fillStyle = lastCol;
  ctx.beginPath(); ctx.roundRect(padL + plotW + 2, lastY - 9, padR - 4, 18, 4); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 11.5px "Source Serif 4", Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(fmtChartPrice(lastBar.close, st.currency, span), padL + plotW + padR / 2, lastY + 0.5);

  // Crosshair
  let activeIdx = visCount - 1;
  if (st.hover && st.hover.idx >= 0 && st.hover.idx < visCount) {
    activeIdx = st.hover.idx;
    const hx = Math.round(xOf(activeIdx)) + 0.5;
    const hy = Math.max(padT, Math.min(padT + totalH, Math.round(st.hover.y) + 0.5));
    ctx.save();
    ctx.setLineDash([3, 3]); ctx.strokeStyle = C.cross; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + totalH);
    ctx.moveTo(padL, hy); ctx.lineTo(padL + plotW, hy); ctx.stroke();
    ctx.restore();

    if (hy <= padT + priceH) {
      const hp = priceOfY(hy);
      ctx.fillStyle = C.axisTagBg;
      ctx.beginPath(); ctx.roundRect(padL + plotW + 2, hy - 9, padR - 4, 18, 4); ctx.fill();
      ctx.fillStyle = C.axisTagText; ctx.font = '600 11.5px "Source Serif 4", Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(fmtChartPrice(hp, st.currency, span), padL + plotW + padR / 2, hy + 0.5);
    }

    const dTxt = is1D ? fmtIntradayLabel(vis[activeIdx].time, st.marketKey, true) : fmtChartDate(vis[activeIdx].date);
    const pillW = Math.max(is1D ? 96 : 70, dTxt.length * 6.5 + 14);
    const pillX = Math.max(padL, Math.min(padL + plotW - pillW, hx - pillW / 2));
    ctx.fillStyle = C.axisTagBg;
    ctx.beginPath(); ctx.roundRect(pillX, padT + totalH + 4, pillW, 18, 4); ctx.fill();
    ctx.fillStyle = C.axisTagText; ctx.font = '600 10.5px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(dTxt, pillX + pillW / 2, padT + totalH + 13);
  }

  const gIdx = start + activeIdx;
  updateLegend(
    st,
    vis[activeIdx],
    gIdx > 0 ? agg[gIdx - 1] : null,
    {
      ema: o.ema ? { e9: ema9[gIdx], e20: ema20[gIdx], e50: ema50[gIdx] } : null,
      sma: o.sma ? { s20: sma20[gIdx], s50: sma50[gIdx], s100: sma100[gIdx] } : null,
      vwap: o.vwap && vwapVis ? vwapVis[activeIdx] : null,
      bb: o.bb ? { up: bb.up[gIdx], lo: bb.lo[gIdx] } : null,
      rsi: o.rsi && rsiArr ? rsiArr[gIdx] : null
    },
    span,
    isHA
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
  const intradayNorm = normalizeIntraday(levels?.intraday);
  const intraday1mNorm = normalizeIntraday(levels?.intraday1m);

  let st = __ddChartState.get(containerId);
  if (!st || !container.querySelector('.dd-cc-root')) {
    st = {
      marketKey,
      containerId,
      ohlcId,
      currency: cur,
      tf: DD_CHART_TFS.includes(tf) ? tf : '6M',
      dailyCandles: normalized,
      intradayBars: intradayNorm,
      intraday1mBars: intraday1mNorm,
      aggCandles: [],
      levels: levels || null,
      ticker: tickerKey || symbolLabel || '',
      viewCount: null,
      viewEnd: null,
      yScale: 1,
      customZoom: false,
      hover: null,
      drag: null,
      yDrag: null,
      drawMode: null,
      userLines: []
    };
    __ddChartState.set(containerId, st);
    buildChartShell(container, st);
  } else {
    const tickerChanged = st.ticker !== (tickerKey || symbolLabel || '');
    st.marketKey = marketKey;
    st.ohlcId = ohlcId;
    st.currency = cur;
    st.dailyCandles = normalized;
    st.intradayBars = intradayNorm;
    st.intraday1mBars = intraday1mNorm;
    st.levels = levels || null;
    st.ticker = tickerKey || symbolLabel || '';
    if (tickerChanged) {
      resetZoom(st);
      st.hover = null;
      st.userLines = [];
      st.drawMode = null;
    }
  }

  syncToolbar(st);
  if (activeTab === marketKey) drawChart(st);
}

if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    __ddChartState.forEach((st) => {
      if (typeof activeTab !== 'undefined' && activeTab === st.marketKey) drawChart(st);
    });
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    __ddChartState.forEach((st) => {
      if (st.isFullscreen && typeof st.setFullscreen === 'function') st.setFullscreen(false);
    });
  });
}
