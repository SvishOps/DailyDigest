/**
 * =========================================================================
 * 1. HEADER TAB METADATA & USD-BASE FOREX ENGINE
 * =========================================================================
 */
const TAB_META = {
  india: {
    title: 'Indian Markets',
    icon: `<svg class="w-6 h-4 rounded-[2px] border border-black/15" viewBox="0 0 24 16"><rect width="24" height="5.33" fill="#FF9933"/><rect width="24" height="5.34" y="5.33" fill="#FFF"/><rect width="24" height="5.33" y="10.67" fill="#138808"/><circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" stroke-width="0.7"/></svg>`
  },
  us: {
    title: 'U.S. Markets',
    icon: `<svg class="w-6 h-4 rounded-[2px] border border-black/15" viewBox="0 0 24 16"><rect width="24" height="16" fill="#B22234"/><rect width="24" height="2.28" y="2.28" fill="#FFF"/><rect width="24" height="2.28" y="6.85" fill="#FFF"/><rect width="24" height="2.28" y="11.42" fill="#FFF"/><rect width="10.5" height="9.14" fill="#3C3B6E"/></svg>`
  },
  crypto: {
    title: 'Crypto Markets',
    icon: `<span class="font-mono font-bold text-amber-500 text-lg">₿</span>`
  },
  commodities: {
    title: 'Commodities',
    icon: `<span class="text-lg">🛢️</span>`
  },
  astro: {
    title: 'Astro Daily',
    icon: `<span class="text-lg text-amber-500">♉</span>`
  },
  intel: {
    title: 'World News',
    icon: `<span class="text-lg">🌐</span>`
  }
};

const USD_FX = {
  USD: { prefix: '$', value: 1, decimals: 2 },
  INR: { prefix: '₹', value: null, decimals: 2 },
  EUR: { prefix: '€', value: null, decimals: 3 },
  GBP: { prefix: '£', value: null, decimals: 3 },
  JPY: { prefix: '¥', value: null, decimals: 2 },
  AED: { prefix: 'AED ', value: null, decimals: 3 },
  CHF: { prefix: 'Fr ', value: null, decimals: 3 },
  CAD: { prefix: 'C$', value: null, decimals: 3 },
  AUD: { prefix: 'A$', value: null, decimals: 3 }
};

let activeFxTarget = 'USD';
let activeTab = 'us';
let isLightMode = false;

const activeTickers = {
  india: 'NIFTYBEES',
  us: 'SPY',
  crypto: 'BTC',
  commodities: 'GOLD'
};

const activeTimeframes = {
  india: '1M',
  us: '1M',
  crypto: '1M',
  commodities: '1M'
};

function getTargetFx() {
  return USD_FX[activeFxTarget] || USD_FX.INR;
}

function convertUsdToTarget(usdAmount) {
  const fx = getTargetFx();
  return Number(usdAmount) * (fx && typeof fx.value === 'number' ? fx.value : 1);
}

function formatTargetUsd(usdAmount, baseDecimals = 2) {
  if (usdAmount === null || usdAmount === undefined || usdAmount === '' || !Number.isFinite(Number(usdAmount))) return '—';
  return DailyDigestMetrics.formatCurrencyValue(Number(usdAmount), '$', baseDecimals);
}

function setTabUpdatedAt(tabKey, isoTs) {
  if (!window.__tabUpdatedAt) window.__tabUpdatedAt = {};
  window.__tabUpdatedAt[tabKey] = isoTs || new Date().toISOString();
  if (activeTab === tabKey) updateFreshnessPill();
}

function updateFreshnessPill() {
  const el = document.getElementById('freshness-pill');
  if (!el) return;
  const ts = window.__tabUpdatedAt?.[activeTab] || window.__digestGeneratedAt;
  el.textContent = DailyDigestMetrics.formatRelativeFreshness(ts);
  const parsed = ts ? Date.parse(ts) : NaN;
  el.title = Number.isFinite(parsed) ? `Last updated: ${new Date(parsed).toLocaleString()}` : 'Cached fallback';
}

function renderFxBadge() {
  const fx = USD_FX[activeFxTarget];
  const el = document.getElementById('fx-rate-value');
  if (el && fx) {
    el.textContent = typeof fx.value === 'number' ? `${fx.prefix}${fx.value.toFixed(fx.decimals)}` : '—';
  }
}

async function tryFetchLiveFx() {
  let updated = false;
  // Primary CORS-open feed: Frankfurter API
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.rates) {
        Object.keys(USD_FX).forEach((code) => {
          if (typeof data.rates[code] === 'number') {
            USD_FX[code].value = data.rates[code];
            updated = true;
          }
        });
      }
    }
  } catch (e) { /* try secondary live source */ }
  // Secondary CORS-open feed for additional currencies (e.g. AED)
  try {
    const res2 = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2 && data2.rates) {
        Object.keys(USD_FX).forEach((code) => {
          if (code !== 'USD' && typeof data2.rates[code] === 'number' && (!updated || code === 'AED')) {
            USD_FX[code].value = data2.rates[code];
            updated = true;
          }
        });
      }
    }
  } catch (e) { /* retain fallback */ }
  if (updated) {
    renderFxBadge();
    if (['us', 'crypto', 'commodities'].includes(activeTab)) {
      setActiveTab(activeTab);
    }
  }
}

/**
 * =========================================================================
 * 2. MARKET DATASETS (INDIA, U.S., CRYPTO, COMMODITIES)
 * =========================================================================
 */
const mkEqMeta = (symbol, name, indexReadout) => ({
  symbol, name, price: null, changeStr: '—', isPositive: true, regimeType: 'FLAT',
  indexReadout, subprice: 'Loading live data...', dayRange: '—', range: '—', w52Range: '—',
  vixBadge: '—', vol1d: '—', vol1dSub: '—', vol1w: '—', vol1wSub: '—', volBand: '—',
  bear: '—', base: '—', bull: '—', catalysts: []
});

const INDIA_ASSETS = {
  NIFTYBEES: mkEqMeta('NSE:NIFTYBEES', 'Nippon India ETF Nifty 50 BeES', 'Nifty 50: <strong class="txt-primary">—</strong>'),
  SENSEXIETF: mkEqMeta('BSE:SENSEXIETF', 'ICICI Prudential BSE Sensex ETF', 'Sensex: <strong class="txt-primary">—</strong>'),
  BANKBEES: mkEqMeta('NSE:BANKBEES', 'Nippon India ETF Bank BeES', 'Sector: <strong class="txt-primary">Banking ETF</strong>'),
  GOLDBEES: mkEqMeta('NSE:GOLDBEES', 'Nippon India ETF Gold BeES', 'Asset: <strong class="txt-primary">Gold Bullion ETF</strong>'),
  RELIANCE: mkEqMeta('NSE:RELIANCE', 'Reliance Industries Ltd', 'Sector: <strong class="txt-primary">Energy / Telecom / Retail</strong>'),
  HDFCBANK: mkEqMeta('NSE:HDFCBANK', 'HDFC Bank Ltd', 'Sector: <strong class="txt-primary">Private Banking</strong>'),
  TCS: mkEqMeta('NSE:TCS', 'Tata Consultancy Services Ltd', 'Sector: <strong class="txt-primary">IT Services</strong>'),
  INFY: mkEqMeta('NSE:INFY', 'Infosys Ltd', 'Sector: <strong class="txt-primary">IT Services</strong>'),
  ICICIBANK: mkEqMeta('NSE:ICICIBANK', 'ICICI Bank Ltd', 'Sector: <strong class="txt-primary">Private Banking</strong>'),
  SBIN: mkEqMeta('NSE:SBIN', 'State Bank of India', 'Sector: <strong class="txt-primary">PSU Banking</strong>'),
  ITC: mkEqMeta('NSE:ITC', 'ITC Ltd', 'Sector: <strong class="txt-primary">FMCG / Diversified</strong>')
};

const US_ASSETS = {
  SPY: mkEqMeta('AMEX:SPY', 'SPDR S&P 500 ETF Trust', 'S&amp;P 500: <strong class="txt-primary">—</strong>'),
  QQQ: mkEqMeta('NASDAQ:QQQ', 'Invesco QQQ Trust (Nasdaq-100)', 'Index: <strong class="txt-primary">Nasdaq-100 ETF</strong>'),
  DIA: mkEqMeta('AMEX:DIA', 'SPDR Dow Jones Industrial Average ETF', 'Index: <strong class="txt-primary">Dow 30 ETF</strong>'),
  IWM: mkEqMeta('AMEX:IWM', 'iShares Russell 2000 ETF', 'Index: <strong class="txt-primary">Russell 2000 ETF</strong>'),
  NVDA: mkEqMeta('NASDAQ:NVDA', 'NVIDIA Corporation', 'Sector: <strong class="txt-primary">AI Semiconductors</strong>'),
  AAPL: mkEqMeta('NASDAQ:AAPL', 'Apple Inc.', 'Sector: <strong class="txt-primary">Consumer Tech</strong>'),
  MSFT: mkEqMeta('NASDAQ:MSFT', 'Microsoft Corporation', 'Sector: <strong class="txt-primary">Cloud &amp; Enterprise AI</strong>'),
  GOOGL: mkEqMeta('NASDAQ:GOOGL', 'Alphabet Inc.', 'Sector: <strong class="txt-primary">Search / Cloud / AI</strong>'),
  AMZN: mkEqMeta('NASDAQ:AMZN', 'Amazon.com Inc.', 'Sector: <strong class="txt-primary">E-Commerce &amp; AWS</strong>'),
  META: mkEqMeta('NASDAQ:META', 'Meta Platforms Inc.', 'Sector: <strong class="txt-primary">Digital Ads &amp; AI</strong>'),
  TSLA: mkEqMeta('NASDAQ:TSLA', 'Tesla Inc.', 'Sector: <strong class="txt-primary">EV / Autonomy / Energy</strong>')
};

const mkCryptoMeta = (id, symbol, name, iconSvg, decimals) => ({
  id, symbol, name, iconSvg, usdPrice: null, changePct: 0, novPerf: 'Loading live data...',
  band: '—', dominance: '—', dvol: '—', vol1d: '—', vol1dSub: '—', vol7d: '—', vol7dSub: '—',
  bear: null, base: null, bull: null, decimals, catalysts: []
});

const CRYPTO_ASSETS = {
  BTC: mkCryptoMeta('bitcoin', 'BTC / USD', 'Bitcoin (BTC / USD)', `<span class="font-mono font-bold text-amber-500 text-lg">₿</span>`, 0),
  ETH: mkCryptoMeta('ethereum', 'ETH / USD', 'Ethereum (ETH / USD)', `<span class="font-mono font-bold text-indigo-400 text-lg">Ξ</span>`, 0),
  SOL: mkCryptoMeta('solana', 'SOL / USD', 'Solana (SOL / USD)', `<span class="font-mono font-bold text-emerald-400 text-sm">SOL</span>`, 2),
  BNB: mkCryptoMeta('binancecoin', 'BNB / USD', 'BNB (BNB / USD)', `<span class="font-mono font-bold text-amber-400 text-sm">BNB</span>`, 2),
  XRP: mkCryptoMeta('ripple', 'XRP / USD', 'XRP (XRP / USD)', `<span class="font-mono font-bold text-sky-400 text-sm">XRP</span>`, 4),
  DOGE: mkCryptoMeta('dogecoin', 'DOGE / USD', 'Dogecoin (DOGE / USD)', `<span class="font-mono font-bold text-amber-400 text-sm">Ð</span>`, 4),
  ADA: mkCryptoMeta('cardano', 'ADA / USD', 'Cardano (ADA / USD)', `<span class="font-mono font-bold text-blue-400 text-sm">ADA</span>`, 3),
  LINK: mkCryptoMeta('chainlink', 'LINK / USD', 'Chainlink (LINK / USD)', `<span class="font-mono font-bold text-sky-400 text-sm">⬡</span>`, 2)
};

const mkCommMeta = (symbol, icon, name, unitReadout, decimals) => ({
  symbol, icon, name, price: null, changeStr: '—', isPositive: true, regimeType: 'FLAT',
  unitReadout, subprice: 'Loading live data...', dayRange: '—', w52Range: '—',
  fgScore: 50, fgLabel: '—', ivBadge: '—', vol1d: '—', vol1dSub: '—', vol1w: '—', vol1wSub: '—', volBand: '—',
  bear: '—', base: '—', bull: '—', decimals, catalysts: []
});

const COMMODITIES_ASSETS = {
  GOLD: mkCommMeta('XAU / USD', '🥇', 'Gold Spot (XAU / USD)', 'Unit: <strong class="txt-primary">USD / Troy Oz</strong>', 2),
  BRENT: mkCommMeta('ICE:BRN', '🛢️', 'Brent Crude Oil Futures', 'Unit: <strong class="txt-primary">USD / Barrel</strong>', 2),
  WTI: mkCommMeta('NYMEX:CL', '⛽', 'WTI Crude Oil Futures', 'Unit: <strong class="txt-primary">USD / Barrel</strong>', 2),
  SILVER: mkCommMeta('XAG / USD', '🥈', 'Silver Spot (XAG / USD)', 'Unit: <strong class="txt-primary">USD / Troy Oz</strong>', 2),
  NATGAS: mkCommMeta('NYMEX:NG', '🔥', 'Natural Gas Futures', 'Unit: <strong class="txt-primary">USD / MMBtu</strong>', 3),
  COPPER: mkCommMeta('COMEX:HG', '⚡', 'Copper Futures (High Grade)', 'Unit: <strong class="txt-primary">USD / Pound</strong>', 2)
};

/**
 * =========================================================================
 * 3. ASTRO DAILY (12 SIGNS, VEDIC MOON & WESTERN SUN)
 * =========================================================================
 */
const ASTRO_SIGNS = DailyDigestMetrics.ASTRO_SIGNS;

let activeAstroSys = 'VEDIC';
let activeAstroSign = 'TAURUS';
let activeAstroDay = 'TODAY';

function getAstroContent(signKey, sys, day) {
  const panchangOverride = window.__panchang
    ? (day === 'TOMORROW' ? window.__panchang.tomorrow : window.__panchang.today)
    : null;
  const base = DailyDigestMetrics.getAstroBrief(signKey, sys, day, panchangOverride);
  const gs = window.__astroCache?.[signKey.toLowerCase()]?.[day.toLowerCase()];
  if (!gs || !gs.overall) {
    return { ...base, sourceLabel: 'Source: Panchang Cache', stale: false };
  }

  const swatch = DailyDigestMetrics.resolveAstroSwatch(gs.luckyColor, base.swatch);

  return {
    ...base,
    luckyNum: gs.luckyNumber ?? base.luckyNum,
    luckyColor: gs.luckyColor || base.luckyColor,
    swatch,
    sourceLabel: gs.stale ? 'Source: GaneshaSpeaks (Cached)' : 'Source: GaneshaSpeaks',
    stale: Boolean(gs.stale),
    blocks: [
      { title: 'Overall Outlook', tag: gs.date || 'DAILY', color: 'emerald', body: gs.overall },
      { title: 'Career & Work', tag: 'CAREER', color: 'emerald', body: gs.career || gs.overall },
      { title: 'Finance & Markets', tag: 'FINANCE', color: 'amber', body: gs.finance || gs.overall },
      { title: 'Relationships & Health', tag: 'WELLNESS', color: 'emerald', body: [gs.relationships, gs.health].filter(Boolean).join(' ') || gs.overall }
    ],
    footer: `GaneshaSpeaks (${gs.date || day}) • Panchang: ${base.panchang.tithi} • ${base.panchang.transitNakshatra} (P${base.panchang.transitPada})`
  };
}

/**
 * =========================================================================
 * 4. WORLD NEWS, U.S., INDIA & STEM (16 CURATED BRIEFS)
 * =========================================================================
 */
const NEWS_ITEMS = [];

let activeNewsCat = 'ALL';

/**
 * =========================================================================
 * 5. REUSABLE UI RENDERERS (DIAL, CHIPS, SEARCH DROPDOWN, LIGHTWEIGHT CHART)
 * =========================================================================
 */
function renderFearGreedDial(containerId, score) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const clamped = Math.max(0, Math.min(100, score));
  const angle = -90 + (clamped / 100) * 180;
  let scoreColor = '#f59e0b';
  if (clamped <= 35) scoreColor = '#f43f5e';
  else if (clamped >= 60) scoreColor = '#10b981';

  container.innerHTML = `
    <svg viewBox="0 0 200 118" class="w-full h-auto overflow-visible" aria-label="Sentiment score ${clamped} out of 100">
      <defs>
        <linearGradient id="fgGrad-${containerId}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f43f5e" />
          <stop offset="50%" stop-color="#f59e0b" />
          <stop offset="100%" stop-color="#10b981" />
        </linearGradient>
      </defs>
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="14" stroke-linecap="round" />
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="url(#fgGrad-${containerId})" stroke-width="14" stroke-linecap="round" />
      <g transform="translate(100,100) rotate(${angle})">
        <line x1="0" y1="0" x2="0" y2="-66" stroke="${scoreColor}" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="0" cy="0" r="6" fill="${scoreColor}" />
      </g>
      <text x="100" y="84" text-anchor="middle" fill="${scoreColor}" font-family="JetBrains Mono, monospace" font-weight="700" font-size="22">${clamped}</text>
      <text x="18" y="114" text-anchor="start" fill="currentColor" fill-opacity="0.65" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="11.5">FEAR</text>
      <text x="182" y="114" text-anchor="end" fill="currentColor" fill-opacity="0.65" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="11.5">GREED</text>
    </svg>
  `;
}

function getChipRegime(d) {
  if (!d) return 'FLAT';
  const p = d.regimeProbs || d.regimeProbabilities?.regimeProbs;
  if (p && typeof p.bullish === 'number' && typeof p.flat === 'number' && typeof p.bearish === 'number') {
    if (p.bullish >= p.flat && p.bullish >= p.bearish) return 'BULLISH';
    if (p.bearish >= p.flat && p.bearish >= p.bullish) return 'BEARISH';
    return 'FLAT';
  }
  if (window.DailyDigestMetrics && typeof window.DailyDigestMetrics.computeRegimeProbabilities === 'function') {
    const volNum = parseFloat(String(d.vol1d || '').replace(/[^0-9.]/g, '')) || 1.1;
    const chg = typeof d.rawChangePct === 'number' ? d.rawChangePct : (typeof d.changePct === 'number' ? d.changePct : (d.isPositive ? 0.8 : -0.8));
    const res = window.DailyDigestMetrics.computeRegimeProbabilities({
      spotPrice: d.price ?? d.usdPrice,
      changePct: chg,
      sessionLow: d.rawLow,
      sessionHigh: d.rawHigh,
      fgScore: d.fgScore,
      vol1dPct: volNum
    });
    if (res?.regimeType) return res.regimeType;
  }
  if (d.regimeType === 'BULLISH' || d.regimeType === 'FLAT' || d.regimeType === 'BEARISH') return d.regimeType;
  return 'FLAT';
}

function renderChips(containerId, keys, activeKey, onSelect, assetsObj) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  const toneMap = {
    BULLISH: {
      active: 'bg-emerald-500/25 border border-emerald-500/70 text-emerald-800 dark:text-emerald-200 font-bold ring-1 ring-emerald-500/50',
      idle: 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-500/50',
      dot: 'bg-emerald-500',
    },
    FLAT: {
      active: 'bg-amber-500/25 border border-amber-500/70 text-amber-800 dark:text-amber-200 font-bold ring-1 ring-amber-500/50',
      idle: 'bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 hover:border-amber-500/50',
      dot: 'bg-amber-500',
    },
    BEARISH: {
      active: 'bg-rose-500/25 border border-rose-500/70 text-rose-800 dark:text-rose-200 font-bold ring-1 ring-rose-500/50',
      idle: 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 hover:border-rose-500/50',
      dot: 'bg-rose-500',
    },
  };
  wrap.innerHTML = keys.map((k) => {
    const reg = getChipRegime(assetsObj?.[k]);
    const t = toneMap[reg] || toneMap.FLAT;
    const isActive = k === activeKey;
    return `<button type="button" data-chip="${k}" title="${k} (${reg})" class="inline-flex items-center gap-1.5 ${isActive ? t.active : t.idle} px-3 py-1.5 rounded-xl text-xs font-sans font-semibold whitespace-nowrap cursor-pointer transition-colors"><span class="w-1.5 h-1.5 rounded-full ${t.dot} shrink-0"></span>${k}</button>`;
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

function getTradingViewSymbol(marketKey, tickerKey) {
  const usMap = {
    SPY: 'AMEX:SPY', QQQ: 'NASDAQ:QQQ', DIA: 'AMEX:DIA', IWM: 'AMEX:IWM',
    NVDA: 'NASDAQ:NVDA', AAPL: 'NASDAQ:AAPL', MSFT: 'NASDAQ:MSFT',
    GOOGL: 'NASDAQ:GOOGL', AMZN: 'NASDAQ:AMZN', META: 'NASDAQ:META', TSLA: 'NASDAQ:TSLA'
  };
  const cryptoMap = {
    BTC: 'BINANCE:BTCUSDT', ETH: 'BINANCE:ETHUSDT', SOL: 'BINANCE:SOLUSDT',
    BNB: 'BINANCE:BNBUSDT', XRP: 'BINANCE:XRPUSDT', DOGE: 'BINANCE:DOGEUSDT',
    ADA: 'BINANCE:ADAUSDT', LINK: 'BINANCE:LINKUSDT'
  };
  const commMap = {
    GOLD: 'TVC:GOLD', SILVER: 'TVC:SILVER'
  };
  if (marketKey === 'us') return usMap[tickerKey] || (tickerKey ? tickerKey : null);
  if (marketKey === 'crypto') return cryptoMap[tickerKey] || (tickerKey ? `BINANCE:${tickerKey}USDT` : null);
  if (marketKey === 'commodities') return commMap[tickerKey] || null;
  return null;
}

function renderTradingViewWidget(container, tvSymbol, tf, marketKey) {
  const mStatus = DailyDigestMetrics.getMarketStatus(marketKey);
  const isClosed = !mStatus.open;
  const intervalMap = { '1D': isClosed ? '15' : '5', '1W': '30', '1M': '60', '3M': 'D', '1Y': 'W' };
  const rangeVal = isClosed && (!tf || tf === '1D' || tf === '1W') ? '5D' : (tf === '1D' ? '1D' : undefined);
  const theme = isLightMode ? 'light' : 'dark';
  const bg = isLightMode ? '#f0e9db' : '#0c121e';
  container.innerHTML = '';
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
  const widgetCfg = {
    autosize: true,
    width: '100%',
    height: '100%',
    symbol: tvSymbol,
    interval: intervalMap[tf] || 'D',
    timezone: 'Asia/Kolkata',
    theme,
    style: '1',
    locale: 'en',
    backgroundColor: bg,
    gridColor: isLightMode ? 'rgba(61, 56, 50, 0.08)' : 'rgba(148, 163, 184, 0.08)',
    hide_top_toolbar: false,
    hide_legend: false,
    allow_symbol_change: true,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com'
  };
  if (tf === '1D' && rangeVal) widgetCfg.range = rangeVal;
  script.textContent = JSON.stringify(widgetCfg);
  wrap.appendChild(widgetDiv);
  wrap.appendChild(script);
  container.appendChild(wrap);
}


function renderInteractiveChart(marketKey, containerId, ohlcId, symbolLabel, basePrice, tf, realCandles, levels, tickerKey) {
  const container = document.getElementById(containerId);
  const ohlcEl = document.getElementById(ohlcId);
  if (!container) return;

  const tvSym = getTradingViewSymbol(marketKey, tickerKey || activeTickers[marketKey]);
  const chartBox = container.closest('.chart-box');
  const chartCard = chartBox && chartBox.parentElement && chartBox.parentElement.classList.contains('terminal-card') ? chartBox.parentElement : chartBox;
  if (!tvSym) {
    delete container.dataset.tvKey;
    container.innerHTML = '';
    if (chartCard) chartCard.classList.add('hidden');
    return;
  }
  if (chartCard) chartCard.classList.remove('hidden');
  if (chartBox) chartBox.classList.remove('hidden');
  if (activeTab !== marketKey) return;
  const mStatus = DailyDigestMetrics.getMarketStatus(marketKey);
  if (ohlcEl) ohlcEl.textContent = `${tvSym} • TradingView ${mStatus.open ? 'Live Terminal' : '5D Session View'}`;

  const nextKey = `${tvSym}|${tf || '1M'}|${isLightMode ? 'light' : 'dark'}|${mStatus.open ? '1' : '0'}`;
  if (container.dataset.tvKey === nextKey && container.querySelector('.tradingview-widget-container')) {
    return;
  }
  container.dataset.tvKey = nextKey;

  container.innerHTML = '';
  renderTradingViewWidget(container, tvSym, tf, marketKey);
}

const EXTRA_TICKER_CATALOG = {
  india: [
    ['TATAMOTORS', 'Tata Motors Ltd'], ['BAJFINANCE', 'Bajaj Finance Ltd'], ['LT', 'Larsen & Toubro Ltd'],
    ['MARUTI', 'Maruti Suzuki India'], ['TITAN', 'Titan Company Ltd'], ['ADANIENT', 'Adani Enterprises Ltd'],
    ['WIPRO', 'Wipro Ltd'], ['HCLTECH', 'HCL Technologies Ltd'], ['SUNPHARMA', 'Sun Pharmaceutical'],
    ['AXISBANK', 'Axis Bank Ltd'], ['KOTAKBANK', 'Kotak Mahindra Bank'], ['ASIANPAINT', 'Asian Paints Ltd'],
    ['ULTRACEMCO', 'UltraTech Cement Ltd'], ['NTPC', 'NTPC Ltd'], ['ONGC', 'Oil & Natural Gas Corp'],
    ['JSWSTEEL', 'JSW Steel Ltd'], ['DMART', 'Avenue Supermarts (DMart)'], ['TRENT', 'Trent Ltd'],
    ['ZOMATO', 'Eternal (Zomato)'], ['BAJAJFINSV', 'Bajaj Finserv Ltd']
  ],
  us: [
    ['AMD', 'Advanced Micro Devices'], ['NFLX', 'Netflix Inc.'], ['AVGO', 'Broadcom Inc.'],
    ['PLTR', 'Palantir Technologies'], ['CRM', 'Salesforce Inc.'], ['ORCL', 'Oracle Corporation'],
    ['INTC', 'Intel Corporation'], ['MU', 'Micron Technology'], ['UBER', 'Uber Technologies'],
    ['COIN', 'Coinbase Global'], ['MSTR', 'Strategy (MicroStrategy)'], ['ARM', 'Arm Holdings'],
    ['SMCI', 'Super Micro Computer'], ['JPM', 'JPMorgan Chase & Co.'], ['V', 'Visa Inc.'],
    ['MA', 'Mastercard Inc.'], ['LLY', 'Eli Lilly & Co.'], ['XOM', 'Exxon Mobil Corp.'],
    ['COST', 'Costco Wholesale'], ['DIS', 'Walt Disney Co.'], ['TLT', 'iShares 20+ Yr Treasury ETF'],
    ['GLD', 'SPDR Gold Shares ETF'], ['SLV', 'iShares Silver Trust ETF'], ['TQQQ', 'ProShares UltraPro QQQ'],
    ['SOXL', 'Direxion Daily Semicond Bull 3X']
  ],
  crypto: [
    ['AVAX', 'Avalanche', 'avalanche-2'], ['TON', 'Toncoin', 'the-open-network'], ['SUI', 'Sui', 'sui'],
    ['DOT', 'Polkadot', 'polkadot'], ['NEAR', 'NEAR Protocol', 'near'], ['ARB', 'Arbitrum', 'arbitrum'],
    ['OP', 'Optimism', 'optimism'], ['APT', 'Aptos', 'aptos'], ['INJ', 'Injective', 'injective-protocol'],
    ['UNI', 'Uniswap', 'uniswap'], ['AAVE', 'Aave', 'aave'], ['LTC', 'Litecoin', 'litecoin'],
    ['BCH', 'Bitcoin Cash', 'bitcoin-cash'], ['PEPE', 'Pepe', 'pepe'], ['SHIB', 'Shiba Inu', 'shiba-inu']
  ],
  comm: [
    ['COPPER', 'Copper Futures (HG=F)'], ['PLATINUM', 'Platinum Spot (XPT/USD)'],
    ['PALLADIUM', 'Palladium Spot (XPD/USD)'], ['WHEAT', 'CBOT Wheat Futures'],
    ['CORN', 'CBOT Corn Futures'], ['COFFEE', 'ICE Coffee Futures']
  ]
};

async function fetchSingleCoinGeckoPrice(sym, cgId) {
  if (!CRYPTO_ASSETS[sym]) return;
  try {
    let resolvedId = cgId || CRYPTO_ASSETS[sym].id;
    if (!resolvedId || resolvedId === sym.toLowerCase()) {
      const sRes = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(sym)}`, { cache: 'no-store' });
      if (sRes.ok) {
        const sData = await sRes.json();
        const exact = (sData?.coins || []).find((c) => c.symbol?.toUpperCase() === sym) || sData?.coins?.[0];
        if (exact?.id) {
          resolvedId = exact.id;
          CRYPTO_ASSETS[sym].id = resolvedId;
          CRYPTO_ASSETS[sym].name = exact.name || CRYPTO_ASSETS[sym].name;
        }
      }
    }
    if (!resolvedId) return;
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(resolvedId)}&vs_currencies=usd&include_24hr_change=true`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const row = data?.[resolvedId];
    if (!row || typeof row.usd !== 'number') return;
    const d = CRYPTO_ASSETS[sym];
    const dec = row.usd < 1 ? 4 : 2;
    d.usdPrice = row.usd;
    d.decimals = dec;
    if (typeof row.usd_24h_change === 'number') d.changePct = row.usd_24h_change;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'crypto', symbol: sym, spotPrice: row.usd, changePct: d.changePct || 0,
      vix: 55, fearGreed: window.__cryptoFgScore || 50, tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
    });
    d.regimeType = computed.regimeType;
    d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
    d.regimeProbabilities = computed.regimeProbabilities;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr;
      d.vol1dSub = computed.vol.vol1dSub;
      d.vol7d = computed.vol.vol1wStr;
      d.vol7dSub = computed.vol.vol1wSub;
      d.band = computed.vol.volBandStr;
      d.bear = computed.vol.bear;
      d.base = computed.vol.base;
      d.bull = computed.vol.bull;
    }
    d.novPerf = 'Live CoinGecko Spot';
    if (activeTab === 'crypto' && activeTickers.crypto === sym) renderCryptoCard(sym);
  } catch (e) {}
}

async function fetchCustomEquityQuote(marketKey, sym, assetsObj, renderFn) {
  const commYahooMap = { PLATINUM: 'PL=F', PALLADIUM: 'PA=F', WHEAT: 'ZW=F', CORN: 'ZC=F', COFFEE: 'KC=F' };
  const ySym = marketKey === 'india' ? `${sym}.NS` : (marketKey === 'comm' ? (commYahooMap[sym] || `${sym}=F`) : sym);
  const target = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=1d&interval=1d`;
  const proxies = window.DD_CORS_PROXY
    ? [`${window.DD_CORS_PROXY}${encodeURIComponent(target)}`]
    : [`https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`];
  for (const url of proxies) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!res.ok) continue;
      const json = await res.json();
      const meta = json?.chart?.result?.[0]?.meta;
      if (!meta || typeof meta.regularMarketPrice !== 'number') continue;
      const price = meta.regularMarketPrice;
      const prev = meta.chartPreviousClose || meta.previousClose || price;
      const chg = price - prev;
      const chgPct = prev ? (chg / prev) * 100 : 0;
      const cur = marketKey === 'india' ? '₹' : '$';
      const d = assetsObj[sym];
      if (!d) return;
      const computed = DailyDigestMetrics.computeAssetMetrics({
        market: marketKey === 'comm' ? 'commodities' : marketKey,
        symbol: ySym, spotPrice: price, changePct: chgPct,
        sessionLow: meta.regularMarketDayLow || price * 0.99,
        sessionHigh: meta.regularMarketDayHigh || price * 1.01,
        vix: marketKey === 'india' ? 16.5 : 20, fearGreed: 50,
        tradingDays: 252, currency: cur, decimals: 2
      });
      d.price = price;
      d.rawChange = chg;
      d.rawChangePct = chgPct;
      d.isPositive = chg >= 0;
      d.rawLow = computed.sessionLow;
      d.rawHigh = computed.sessionHigh;
      d.dayRange = `${cur}${computed.sessionLow.toFixed(2)} – ${cur}${computed.sessionHigh.toFixed(2)}`;
      if (typeof meta.fiftyTwoWeekLow === 'number' && typeof meta.fiftyTwoWeekHigh === 'number') {
        d.raw52Low = meta.fiftyTwoWeekLow;
        d.raw52High = meta.fiftyTwoWeekHigh;
        d.w52Range = `${cur}${meta.fiftyTwoWeekLow.toFixed(2)} – ${cur}${meta.fiftyTwoWeekHigh.toFixed(2)}`;
      }
      if (typeof computed.vol?.vix === 'number') {
        d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        d.ivBadge = `IV ${computed.vol.vix.toFixed(1)}`;
      }
      d.regimeType = computed.regimeType;
      d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
      d.regimeProbabilities = computed.regimeProbabilities;
      const sign = chg >= 0 ? '+' : '-';
      d.changeStr = `${sign}${cur}${Math.abs(chg).toFixed(2)} (${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%)`;
      d.subprice = 'Live Yahoo Quote • On-Demand';
      if (computed.vol) {
        d.vol1d = computed.vol.vol1dStr;
        d.vol1dSub = computed.vol.vol1dSub;
        d.vol1w = computed.vol.vol1wStr;
        d.vol1wSub = computed.vol.vol1wSub;
        d.volBand = computed.vol.volBandStr;
        d.bear = computed.vol.bearStr;
        d.base = computed.vol.baseStr;
        d.bull = computed.vol.bullStr;
      }
      renderFn(sym);
      return;
    } catch (e) {}
  }
}

function setupSearchDropdown(marketKey, assetsObj, onSelect, createCustom) {
  const form = document.getElementById(`${marketKey}-search-form`);
  const input = document.getElementById(`${marketKey}-search-input`);
  const toggleBtn = document.getElementById(`${marketKey}-dropdown-toggle`);
  const menu = document.getElementById(`${marketKey}-dropdown-menu`);
  if (!form || !input || !toggleBtn || !menu) return;

  let cgTimer = null;
  let cgSeq = 0;

  const bindMenuClicks = () => {
    menu.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-pick');
        input.value = '';
        menu.classList.add('hidden');
        onSelect(picked);
      });
    });
    menu.querySelectorAll('[data-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-extra');
        const name = btn.getAttribute('data-name') || sym;
        const cgId = btn.getAttribute('data-cg') || '';
        if (!assetsObj[sym]) createCustom(sym, name, cgId);
        input.value = '';
        menu.classList.add('hidden');
        onSelect(sym);
        if (marketKey === 'crypto' && cgId) fetchSingleCoinGeckoPrice(sym, cgId);
      });
    });
    menu.querySelectorAll('[data-custom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-custom');
        if (!assetsObj[sym]) createCustom(sym);
        input.value = '';
        menu.classList.add('hidden');
        onSelect(sym);
      });
    });
  };

  const renderMenu = (filterText = '', remoteCrypto = null) => {
    const q = filterText.trim().toUpperCase();
    const pinnedEntries = Object.entries(assetsObj).filter(([k, v]) =>
      !q || k.includes(q) || (v.name && v.name.toUpperCase().includes(q))
    );
    const extras = (EXTRA_TICKER_CATALOG[marketKey] || []).filter(([sym, name]) =>
      !assetsObj[sym] && (!q || sym.includes(q) || name.toUpperCase().includes(q))
    );

    let html = '';
    if (pinnedEntries.length) {
      html += `<div class="px-2.5 py-1 text-[11.5px] uppercase tracking-wider txt-muted">Pinned</div>`;
      html += pinnedEntries.map(([k, v]) => `
        <button type="button" data-pick="${k}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
          <span class="font-bold txt-primary">${k}</span>
          <span class="txt-muted truncate">${v.name}</span>
        </button>
      `).join('');
    }
    if (extras.length) {
      html += `<div class="px-2.5 pt-2 pb-1 text-[11.5px] uppercase tracking-wider txt-muted border-t divider-line mt-1">More Tickers (${marketKey === 'crypto' ? 'CoinGecko Live' : 'TradingView'})</div>`;
      html += extras.slice(0, 12).map(([sym, name, cgId]) => `
        <button type="button" data-extra="${sym}" data-name="${name}" data-cg="${cgId || ''}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
          <span class="font-bold text-emerald-600 dark:text-emerald-400">${sym}</span>
          <span class="txt-muted truncate">${name}</span>
        </button>
      `).join('');
    }
    if (marketKey === 'crypto' && Array.isArray(remoteCrypto) && remoteCrypto.length) {
      const seen = new Set([...pinnedEntries.map(([k]) => k), ...extras.map(([s]) => s)]);
      const liveHits = remoteCrypto.filter((c) => c.symbol && !seen.has(c.symbol.toUpperCase())).slice(0, 8);
      if (liveHits.length) {
        html += `<div class="px-2.5 pt-2 pb-1 text-[11.5px] uppercase tracking-wider txt-muted border-t divider-line mt-1">CoinGecko Live Results</div>`;
        html += liveHits.map((c) => {
          const sym = DailyDigestMetrics.escapeHtml(c.symbol.toUpperCase());
          const nameEsc = DailyDigestMetrics.escapeHtml(c.name || '');
          const idEsc = DailyDigestMetrics.escapeHtml(c.id || '');
          return `
            <button type="button" data-extra="${sym}" data-name="${nameEsc}" data-cg="${idEsc}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
              <span class="font-bold text-sky-600 dark:text-sky-400">${sym}</span>
              <span class="txt-muted truncate">${nameEsc}</span>
            </button>
          `;
        }).join('');
      }
    }
    if (q && !assetsObj[q]) {
      const qEsc = DailyDigestMetrics.escapeHtml(q);
      html += `<button type="button" data-custom="${qEsc}" class="dropdown-item w-full text-left px-3 py-2 rounded-xl text-xs font-mono text-emerald-600 dark:text-emerald-400 cursor-pointer border-t divider-line mt-1 pt-2">+ Load custom ticker: <strong>${qEsc}</strong></button>`;
    }
    menu.innerHTML = html;
    bindMenuClicks();
  };

  const populate = (filterText = '') => {
    renderMenu(filterText, null);
    if (marketKey === 'crypto') {
      const qRaw = filterText.trim();
      clearTimeout(cgTimer);
      if (qRaw.length >= 2) {
        const seq = ++cgSeq;
        cgTimer = setTimeout(async () => {
          try {
            const res = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(qRaw)}`, { cache: 'no-store' });
            if (!res.ok || seq !== cgSeq) return;
            const data = await res.json();
            renderMenu(filterText, data?.coins || []);
          } catch (e) {}
        }, 220);
      }
    }
  };

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    populate(input.value);
    menu.classList.toggle('hidden');
  });

  input.addEventListener('focus', () => {
    populate(input.value);
    menu.classList.remove('hidden');
  });

  input.addEventListener('input', () => {
    populate(input.value);
    menu.classList.remove('hidden');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim().toUpperCase();
    if (!q) return;
    if (!assetsObj[q]) createCustom(q);
    input.value = '';
    menu.classList.add('hidden');
    onSelect(q);
    if (marketKey === 'crypto') fetchSingleCoinGeckoPrice(q, assetsObj[q]?.id);
  });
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
  return (catalysts || []).map((c, idx) => {
    const hdr = DRIVER_HEADERS[idx % DRIVER_HEADERS.length];
    const title = (typeof c === 'object' && (c.title || c.header)) ? String(c.title || c.header).replace(/&nbsp;/gi, ' ').trim() : hdr.label;
    const rawBody = (typeof c === 'object' && (c.summary || c.body)) ? (c.summary || c.body) : c;
    const body = String(rawBody || '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    const isDup = typeof c === 'object' && c.title && body.length <= title.length + 20 && body.toLowerCase().startsWith(title.slice(0, 35).toLowerCase());
    const metaSub = (typeof c === 'object' && c.time && isDup) ? c.time : '';
    return `
      <li class="p-3.5 rounded-xl inner-panel space-y-2 flex flex-col">
        <div class="flex items-center justify-between gap-2">
          <span class="px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold uppercase border ${hdr.cls}">${hdr.label}</span>
          <span class="text-[11px] font-mono txt-muted">0${idx + 1}</span>
        </div>
        ${typeof c === 'object' && c.title ? `<div class="text-[13px] font-bold txt-primary leading-snug">${esc(title)}</div>` : ''}
        ${isDup ? (metaSub ? `<p class="text-xs font-mono txt-muted">${esc(metaSub)}</p>` : '') : `<p class="text-[12.5px] txt-secondary leading-relaxed line-clamp-4">${esc(body)}</p>`}
      </li>
    `;
  }).join('');
}

function renderCueStrip(marketKey) {
  const cues = window.__cues?.[marketKey];
  const el = document.getElementById(`${marketKey}-cues`);
  if (!el) return;
  const fmtChg = (pct) => {
    if (pct == null || !Number.isFinite(Number(pct))) return '';
    const n = Number(pct);
    const cls = n > 0
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
      : n < 0
        ? 'text-rose-700 dark:text-rose-400 bg-rose-500/15 border-rose-500/30'
        : 'txt-muted bg-slate-500/10 border-slate-500/25';
    const arrow = n > 0 ? '▲' : n < 0 ? '▼' : '◆';
    return `<span class="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border ${cls}">${arrow} ${n > 0 ? '+' : ''}${n.toFixed(2)}%</span>`;
  };
  const tile = (label, val, chgPct = null, valCls = 'txt-primary') => `<div class="px-2.5 py-1 rounded-lg inner-panel min-w-0 flex items-center justify-between gap-1.5"><span class="text-[11px] uppercase tracking-wider txt-muted truncate">${label}</span><span class="flex items-center gap-1 shrink-0">${fmtChg(chgPct)}${val ? `<span class="text-xs font-bold ${valCls}">${val}</span>` : ''}</span></div>`;
  if (marketKey === 'us') {
    const tnx = cues?.tnx10y ?? US_ASSETS.TNX10Y?.price;
    const tnxChg = cues?.tnxChangePct ?? US_ASSETS.TNX10Y?.changePct;
    const y2 = cues?.yield2y ?? US_ASSETS.YIELD2Y?.price;
    const y2Chg = cues?.yield2yChangePct ?? US_ASSETS.YIELD2Y?.changePct;
    const dxy = cues?.dxy ?? US_ASSETS.DXY?.price;
    const dxyChg = cues?.dxyChangePct ?? US_ASSETS.DXY?.changePct;
    const brent = cues?.brent ?? COMMODITIES_ASSETS.BRENT?.price;
    const brentChg = cues?.brentChangePct ?? COMMODITIES_ASSETS.BRENT?.rawChangePct;
    const gold = cues?.gold ?? COMMODITIES_ASSETS.GOLD?.price;
    const goldChg = cues?.goldChangePct ?? COMMODITIES_ASSETS.GOLD?.rawChangePct;
    const fut = cues?.futuresDelta ?? US_ASSETS.ES_FUT?.changePct;
    const parts = [];
    if (tnx != null) parts.push(tile('10Y Yield', `${Number(tnx).toFixed(2)}%`, tnxChg));
    if (y2 != null) parts.push(tile('2Y Yield', `${Number(y2).toFixed(2)}%`, y2Chg));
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
    const tnxChg = cues?.tnxChangePct ?? window.__cues?.us?.tnxChangePct ?? US_ASSETS.TNX10Y?.changePct;
    const dxy = cues?.dxy ?? window.__cues?.us?.dxy;
    const dxyChg = cues?.dxyChangePct ?? window.__cues?.us?.dxyChangePct;
    const gold = cues?.gold ?? COMMODITIES_ASSETS.GOLD?.price;
    const goldChg = cues?.goldChangePct ?? COMMODITIES_ASSETS.GOLD?.rawChangePct;
    const parts = [];
    if (inr != null) parts.push(tile('USD/INR', `₹${Number(inr).toFixed(2)}`, inrChg));
    if (brent != null) parts.push(tile('Brent', `$${Number(brent).toFixed(2)}`, brentChg));
    if (spy != null) parts.push(tile('U.S. SPY', `$${Number(spy).toFixed(2)}`, spyChg));
    if (tnx != null) parts.push(tile('U.S. 10Y', `${Number(tnx).toFixed(2)}%`, tnxChg));
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (gold != null) parts.push(tile('Gold', `$${Number(gold).toFixed(0)}`, goldChg));
    el.innerHTML = parts.join('');
  } else if (marketKey === 'crypto') {
    const mcap = cues?.totalMarketCapUsd;
    const mcapChg = cues?.mcapChangePct;
    const btcDom = cues?.btcDominance;
    const dxy = cues?.dxy ?? window.__cues?.us?.dxy;
    const dxyChg = cues?.dxyChangePct ?? window.__cues?.us?.dxyChangePct;
    const tnx = cues?.tnx10y ?? window.__cues?.us?.tnx10y ?? US_ASSETS.TNX10Y?.price;
    const tnxChg = cues?.tnxChangePct ?? window.__cues?.us?.tnxChangePct ?? US_ASSETS.TNX10Y?.changePct;
    const qqq = cues?.qqq ?? US_ASSETS.QQQ?.price;
    const qqqChg = cues?.qqqChangePct ?? US_ASSETS.QQQ?.rawChangePct ?? US_ASSETS.QQQ?.changePct;
    const fut = cues?.futuresDelta ?? window.__cues?.us?.futuresDelta ?? US_ASSETS.ES_FUT?.changePct;
    const fmtMcap = (v) => v >= 1e12 ? `$${(v / 1e12).toFixed(2)}T` : `$${(v / 1e9).toFixed(0)}B`;
    const parts = [];
    if (mcap != null) parts.push(tile('MCap', fmtMcap(mcap), mcapChg));
    if (btcDom != null) parts.push(tile('BTC Dom', `${Number(btcDom).toFixed(1)}%`));
    if (dxy != null) parts.push(tile('DXY', Number(dxy).toFixed(2), dxyChg));
    if (tnx != null) parts.push(tile('10Y Yield', `${Number(tnx).toFixed(2)}%`, tnxChg));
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
    if (spy != null) parts.push(tile('U.S. SPY', `$${Number(spy).toFixed(0)}`, spyChg));
    el.innerHTML = parts.join('');
  }
}

function renderVolStatePill(pillId, vol1dStr) {
  const el = document.getElementById(pillId);
  if (!el) return;
  const pct = parseFloat(String(vol1dStr || '').replace(/[^0-9.]/g, '')) || 1.1;
  if (pct >= 1.8) {
    el.textContent = 'HIGH';
    el.className = 'px-2 py-0.5 rounded-md text-[12px] font-bold uppercase bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35';
  } else if (pct <= 0.95) {
    el.textContent = 'LOW';
    el.className = 'px-2 py-0.5 rounded-md text-[12px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35';
  } else {
    el.textContent = 'FLAT';
    el.className = 'px-2 py-0.5 rounded-md text-[12px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
  }
}

function renderExpectedPct(prefix, currentPrice, bearVal, baseVal, bullVal) {
  const cur = parseNumericLevel(currentPrice);
  if (!cur) return;
  const set = (id, target) => {
    const el = document.getElementById(id);
    const t = parseNumericLevel(target);
    if (!el || t === null) return;
    const pct = ((t - cur) / cur) * 100;
    el.textContent = `Exp ${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
  };
  set(`${prefix}-bear-pct`, bearVal);
  set(`${prefix}-base-pct`, baseVal);
  set(`${prefix}-bull-pct`, bullVal);
}

function renderRegimeBadge(pillId, metaId, d, fallbackPct, fearGreed, prefix) {
  const probs = DailyDigestMetrics.resolveRegimeProbs(d, fallbackPct, fearGreed);
  const pill = document.getElementById(pillId);
  if (pill) {
    if (probs.primaryRegime === 'BULLISH') {
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35';
      pill.textContent = `▲ BULLISH ${probs.primaryProb}%`;
    } else if (probs.primaryRegime === 'BEARISH') {
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35';
      pill.textContent = `▼ BEARISH ${probs.primaryProb}%`;
    } else {
      pill.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35';
      pill.textContent = `◆ FLAT ${probs.primaryProb}%`;
    }
    if (probs.driverLine) pill.title = probs.driverLine;
  }
  if (prefix) {
    const bearLbl = document.getElementById(`${prefix}-bear-label`);
    const baseLbl = document.getElementById(`${prefix}-base-label`);
    const bullLbl = document.getElementById(`${prefix}-bull-label`);
    if (bearLbl) bearLbl.textContent = `▼ Bear (${probs.bearish}%)`;
    if (baseLbl) baseLbl.textContent = `◆ Base (${probs.flat}%)`;
    if (bullLbl) bullLbl.textContent = `▲ Bull (${probs.bullish}%)`;
  }
  const metaEl = document.getElementById(metaId);
  if (metaEl) metaEl.innerHTML = '';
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
  chEl.className = `px-2.5 py-1 rounded-lg text-sm font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('india-regime-pill', 'india-regime-meta', d, d.isPositive ? 0.8 : -0.8, window.__indiaFgScore || 56, 'india');

  document.getElementById('india-subprice').textContent = d.subprice;
  document.getElementById('india-day-range').textContent = d.dayRange;
  document.getElementById('india-52w-range').textContent = d.w52Range;
  document.getElementById('india-vix-badge').textContent = d.vixBadge;
  renderVolStatePill('india-vol-state', d.vol1d);
  document.getElementById('india-vol-1d').textContent = d.vol1d;
  document.getElementById('india-vol-1d-etf').textContent = d.vol1dSub;
  document.getElementById('india-vol-1w').textContent = d.vol1w;
  document.getElementById('india-vol-1w-pts').textContent = d.vol1wSub;
  document.getElementById('india-vol-band').textContent = d.volBand;
  document.getElementById('india-bear').textContent = d.bear;
  document.getElementById('india-base').textContent = d.base;
  document.getElementById('india-bull').textContent = d.bull;
  renderExpectedPct('india', d.price, d.bear, d.base, d.bull);

  document.getElementById('india-catalysts').innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('india');

  const indiaFg = window.__indiaFgScore ?? 56;
  const indiaFgLbl = document.getElementById('india-fg-label');
  if (indiaFgLbl) indiaFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(indiaFg);
  renderFearGreedDial('india-fg-dial', indiaFg);
}

function renderUSCard(key) {
  const d = US_ASSETS[key] || US_ASSETS.SPY;
  activeTickers.us = key;
  renderChips('us-chip-list', Object.keys(US_ASSETS), key, (k) => renderUSCard(k), US_ASSETS);

  const usSt = getMarketStatus('us');
  const hasExt = !usSt.open && typeof d.extPrice === 'number';
  const uqLbl = document.getElementById('us-quote-label');
  if (uqLbl) uqLbl.textContent = usSt.open ? 'Live Quote' : (hasExt ? `${d.extLabel || 'After-Hrs'} Quote` : (usSt.isPre ? 'Prev Regular Close' : 'Last Regular Close'));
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
  chEl.className = `px-2.5 py-1 rounded-lg text-sm font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('us-regime-pill', 'us-regime-meta', d, d.isPositive ? 0.9 : -0.9, window.__usFgScore || 34, 'us');

  document.getElementById('us-subprice').textContent = d.subprice;
  document.getElementById('us-range').textContent = (typeof d.rawLow === 'number' && typeof d.rawHigh === 'number')
    ? `${formatTargetUsd(d.rawLow, 2)} – ${formatTargetUsd(d.rawHigh, 2)}`
    : d.range;
  document.getElementById('us-vix-badge').textContent = d.vixBadge;
  renderVolStatePill('us-vol-state', d.vol1d);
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
  const ucl = document.getElementById('us-chart-label');
  if (ucl) ucl.textContent = d.symbol;

  document.getElementById('us-catalysts').innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('us');

  const usFg = window.__usFgScore ?? 34;
  const usFgLbl = document.getElementById('us-fg-label');
  if (usFgLbl) usFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(usFg);
  renderFearGreedDial('us-fg-dial', usFg);
  renderInteractiveChart('us', 'us-chart-container', 'us-chart-ohlc', d.symbol, d.price, activeTimeframes.us, d.candles, { bear: d.bear, base: d.base, bull: d.bull }, key);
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
  chEl.className = `px-2.5 py-1 rounded-lg text-sm font-mono font-bold tabular-nums border ${isPos ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

  renderRegimeBadge('crypto-regime-pill', 'crypto-regime-meta', d, d.changePct, window.__cryptoFgScore || 12, 'crypto');

  document.getElementById('crypto-subprice').textContent = d.novPerf;
  document.getElementById('crypto-band').textContent = (typeof d.rawLow === 'number' && typeof d.rawHigh === 'number')
    ? `${formatTargetUsd(d.rawLow, d.decimals)} – ${formatTargetUsd(d.rawHigh, d.decimals)}`
    : d.band;
  document.getElementById('crypto-dominance').textContent = d.dominance;
  document.getElementById('crypto-dvol-badge').textContent = d.dvol;
  renderVolStatePill('crypto-vol-state', d.vol1d);
  document.getElementById('crypto-vol-1d').textContent = d.vol1d;
  document.getElementById('crypto-vol-1d-sub').textContent = typeof d.rawMove1d === 'number' ? `±${formatTargetUsd(d.rawMove1d, d.decimals)}` : d.vol1dSub;
  document.getElementById('crypto-vol-7d').textContent = d.vol7d;
  document.getElementById('crypto-vol-7d-sub').textContent = typeof d.rawMove1w === 'number' ? `±${formatTargetUsd(d.rawMove1w, d.decimals)}` : d.vol7dSub;
  document.getElementById('crypto-bear').textContent = typeof d.bear === 'number' ? formatUsd(d.bear, d.decimals) : '—';
  document.getElementById('crypto-base').textContent = typeof d.base === 'number' ? formatUsd(d.base, d.decimals) : '—';
  document.getElementById('crypto-bull').textContent = typeof d.bull === 'number' ? formatUsd(d.bull, d.decimals) : '—';
  renderExpectedPct('crypto', d.usdPrice, d.bear, d.base, d.bull);
  const crcl = document.getElementById('crypto-chart-label');
  if (crcl) crcl.textContent = d.symbol;

  document.getElementById('crypto-catalysts').innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('crypto');

  const cryptoFg = window.__cryptoFgScore ?? 50;
  const cryptoFgLbl = document.getElementById('crypto-fg-label');
  if (cryptoFgLbl) cryptoFgLbl.textContent = DailyDigestMetrics.getSentimentLabel(cryptoFg);
  renderFearGreedDial('crypto-fg-dial', cryptoFg);
  renderInteractiveChart('crypto', 'crypto-chart-container', 'crypto-chart-ohlc', d.symbol, d.usdPrice, activeTimeframes.crypto, d.candles, { bear: d.bear, base: d.base, bull: d.bull }, key);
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
  chEl.className = `px-2.5 py-1 rounded-lg text-sm font-mono font-bold tabular-nums border ${d.isPositive ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}`;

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
  renderVolStatePill('comm-vol-state', d.vol1d);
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
  const cmcl = document.getElementById('comm-chart-label');
  if (cmcl) cmcl.textContent = d.symbol;

  document.getElementById('comm-catalysts').innerHTML = renderDriversHtml(d.catalysts);
  renderCueStrip('comm');

  renderFearGreedDial('comm-fg-dial', d.fgScore);
  renderInteractiveChart('commodities', 'comm-chart-container', 'comm-chart-ohlc', d.symbol, d.price, activeTimeframes.commodities, d.candles, { bear: d.bear, base: d.base, bull: d.bull }, key);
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
  if (srcBadge) srcBadge.textContent = data.sourceLabel || 'Source: GaneshaSpeaks';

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

  const buckets = window.__newsBuckets;
  if (buckets && !Array.isArray(buckets)) {
    const allCount = (buckets.world?.length || 0) + (buckets.us?.length || 0) + (buckets.india?.length || 0) + (buckets.stem?.length || 0);
    const bucketCounts = { ALL: allCount, WORLD: buckets.world?.length || 0, US: buckets.us?.length || 0, INDIA: buckets.india?.length || 0, STEM: buckets.stem?.length || 0 };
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
      document.getElementById('news-count-label').textContent = `Showing ${allCount} briefs across 4 buckets`;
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

/**
 * =========================================================================
 * 7. LIVE PUBLIC CRYPTO & FEAR/GREED FETCHERS
 * =========================================================================
 */
async function tryLoadLiveBrief(forceBust = false) {
  try {
    const qs = `?t=${Date.now()}`;
    let res = await fetch(`./data/live-brief.json${qs}`, { cache: 'no-store' });
    if (!res.ok) res = await fetch(`./data/digest.json${qs}`, { cache: 'no-store' });
    if (!res.ok) return;
    const brief = await res.json();

    const briefTs = brief.generatedAt || new Date().toISOString();
    window.__digestGeneratedAt = briefTs;
    if (!window.__tabUpdatedAt) window.__tabUpdatedAt = {};
    ['us', 'india', 'commodities', 'crypto', 'astro', 'intel'].forEach((t) => {
      const prevTs = window.__tabUpdatedAt[t];
      if (!prevTs || Date.parse(briefTs) > Date.parse(prevTs)) {
        window.__tabUpdatedAt[t] = briefTs;
      }
    });
    updateFreshnessPill();
    if (!forceBust && brief.generatedAt && window.__lastBriefGenAt === brief.generatedAt) return;
    window.__lastBriefGenAt = brief.generatedAt;
    if (brief.panchang) window.__panchang = brief.panchang;
    if (brief.astro) window.__astroCache = brief.astro;
    if (brief.cues) window.__cues = brief.cues;

    const fmtInr = (n) => DailyDigestMetrics.formatCurrencyValue(n, '₹', 2);
    const fmtUsdVal = (n, d = 2) => DailyDigestMetrics.formatCurrencyValue(n, '$', d);

    if (brief.forex && brief.forex.rates) {
      Object.keys(USD_FX).forEach((code) => {
        if (code !== 'USD' && typeof brief.forex.rates[code] === 'number') {
          USD_FX[code].value = brief.forex.rates[code];
        }
      });
      renderFxBadge();
    }

    try {
      if (brief.india) {
      const nifty = brief.india.NIFTY50;
      const sensex = brief.india.SENSEX;
      const vixVal = brief.india.INDIAVIX?.price || 16.5;
      window.__indiaFgScore = DailyDigestMetrics.computeMarketSentiment(vixVal, nifty?.changePct, 16.5);
      Object.keys(INDIA_ASSETS).forEach((k) => {
        const q = brief.india[k];
        if (!q || typeof q.price !== 'number') return;
        const d = INDIA_ASSETS[k];
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'india', symbol: q.symbol || k, spotPrice: q.price, changePct: q.changePct || 0,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: window.__indiaFgScore || 56,
              drivers: q.drivers, news: brief.news?.india,
              tradingDays: 252, currency: '₹', decimals: 2
            });
        d.price = q.price;
        d.rawChangePct = q.changePct;
        const sign = q.change >= 0 ? '+' : '-';
        d.isPositive = q.change >= 0;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.changeStr = `${sign}₹${Math.abs(q.change).toFixed(2)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
        d.dayRange = `${fmtInr(computed.sessionLow)} – ${fmtInr(computed.sessionHigh)}`;
        if (q.w52Low && q.w52High) d.w52Range = `${fmtInr(q.w52Low)} – ${fmtInr(q.w52High)}`;
        if (k === 'NIFTYBEES' && nifty?.price) d.indexReadout = `Nifty 50: <strong class="txt-primary">${nifty.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
        if (k === 'SENSEXIETF' && sensex?.price) d.indexReadout = `Sensex: <strong class="txt-primary">${sensex.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
        if (vixVal && ['NIFTYBEES', 'SENSEXIETF', 'BANKBEES'].includes(k)) d.vixBadge = `INDIA VIX ${vixVal.toFixed(2)}`;
        else if (typeof computed.vol?.vix === 'number') d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        const indFg = DailyDigestMetrics.computeMarketSentiment(vixVal, q.changePct, 16.5);
        d.fgScore = indFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(indFg);
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.volBand = computed.vol.volBandStr;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
          d.subprice = `${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] india hydration error:', err); }

    try {
      if (brief.us) {
      const sp500 = brief.us.SP500;
      const vixVal = brief.us.VIX?.price || 18.0;
      window.__usFgScore = DailyDigestMetrics.computeMarketSentiment(vixVal, sp500?.changePct, 18.0);
      const usSt = getMarketStatus('us');
      Object.keys(US_ASSETS).forEach((k) => {
        const q = brief.us[k];
        if (!q || typeof q.price !== 'number') return;
        const d = US_ASSETS[k];
        const useExt = !usSt.open && typeof q.extPrice === 'number';
        const displayPrice = useExt ? q.extPrice : q.price;
        const displayChg = useExt ? (q.extChange ?? 0) : (q.change ?? 0);
        const displayChgPct = useExt ? (q.extChangePct ?? 0) : (q.changePct ?? 0);
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'us', symbol: q.symbol || k, spotPrice: displayPrice, changePct: displayChgPct,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: window.__usFgScore || 45,
              drivers: q.drivers, news: brief.news?.us,
              tradingDays: 252, currency: '$', decimals: 2
            });
        d.price = displayPrice;
        d.extPrice = useExt ? q.extPrice : null;
        d.extLabel = q.extLabel;
        d.rawChange = displayChg;
        d.rawChangePct = displayChgPct;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.rawLow = computed.sessionLow;
        d.rawHigh = computed.sessionHigh;
        if (q.w52Low && q.w52High) {
          d.raw52Low = q.w52Low;
          d.raw52High = q.w52High;
          d.w52Range = `${fmtUsdVal(q.w52Low)} – ${fmtUsdVal(q.w52High)}`;
        }
        const sign = displayChg >= 0 ? '+' : '-';
        d.isPositive = displayChg >= 0;
        d.changeStr = `${sign}$${Math.abs(displayChg).toFixed(2)} (${displayChgPct >= 0 ? '+' : ''}${displayChgPct.toFixed(2)}%)`;
        d.range = `${fmtUsdVal(computed.sessionLow)} – ${fmtUsdVal(computed.sessionHigh)}`;
        if (k === 'SPY' && sp500?.price) d.indexReadout = `S&amp;P 500: <strong class="txt-primary">${sp500.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>`;
        if (vixVal && ['SPY', 'QQQ', 'DIA', 'IWM'].includes(k)) d.vixBadge = `CBOE VIX ${vixVal.toFixed(2)}`;
        else if (typeof computed.vol?.vix === 'number') d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        const usItemFg = DailyDigestMetrics.computeMarketSentiment(vixVal, q.changePct, 18.0);
        d.fgScore = usItemFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(usItemFg);
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.rawMove1d = computed.vol.move1d;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.rawMove1w = computed.vol.move1w;
          d.volBand = computed.vol.volBandStr;
          d.rawBandLow = computed.vol.bandLow;
          d.rawBandHigh = computed.vol.bandHigh;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
          d.rawBear = computed.vol.bear;
          d.rawBase = computed.vol.base;
          d.rawBull = computed.vol.bull;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
          const regLine = useExt
            ? `Reg Close: $${q.price.toFixed(2)} (${q.change >= 0 ? '+' : ''}${Number(q.changePct || 0).toFixed(2)}%) • `
            : '';
          d.subprice = `${regLine}${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] us hydration error:', err); }

    try {
      if (brief.crypto) {
      if (brief.crypto.fearGreed && typeof brief.crypto.fearGreed.value === 'number') {
        window.__cryptoFgScore = brief.crypto.fearGreed.value;
        const lbl = document.getElementById('crypto-fg-label');
        if (lbl) lbl.textContent = `${brief.crypto.fearGreed.classification} (${brief.crypto.fearGreed.value}/100)`;
      }
      if (brief.crypto.assets) {
        const fgVal = window.__cryptoFgScore || 50;
        Object.keys(CRYPTO_ASSETS).forEach((k) => {
          const q = brief.crypto.assets[k];
          if (!q || typeof q.price !== 'number') return;
          const d = CRYPTO_ASSETS[k];
          const dec = d.decimals || 2;
          const computed = DailyDigestMetrics.computeAssetMetrics({
                market: 'crypto', symbol: k, spotPrice: q.price, changePct: q.changePct || 0,
                sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: 55, fearGreed: fgVal,
                drivers: q.drivers, news: brief.news?.world,
                tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
              });
          d.usdPrice = q.price;
          d.rawLow = computed.sessionLow;
          d.rawHigh = computed.sessionHigh;
          if (typeof q.changePct === 'number') d.changePct = q.changePct;
          d.regimeType = computed.regimeType;
          d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
          d.regimeProbabilities = computed.regimeProbabilities;
          if (typeof q.marketCap === 'number' && q.marketCap > 0) {
            d.dominance = `MCap $${(q.marketCap / 1e9).toFixed(1)}B`;
          }
          if (computed.vol) {
            if (typeof computed.vol.vix === 'number') d.dvol = `IV ${computed.vol.vix.toFixed(1)}`;
            d.vol1d = computed.vol.vol1dStr;
            d.vol1dSub = computed.vol.vol1dSub;
            d.rawMove1d = computed.vol.move1d;
            d.vol7d = computed.vol.vol1wStr;
            d.vol7dSub = computed.vol.vol1wSub;
            d.rawMove1w = computed.vol.move1w;
            d.band = computed.vol.volBandStr;
            d.bear = computed.vol.bear;
            d.base = computed.vol.base;
            d.bull = computed.vol.bull;
          }
          if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
          if (q.marketTime) {
            const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
            d.novPerf = `${dtStr} Spot${q.volume24h ? ` • 24h Vol: $${(q.volume24h / 1e9).toFixed(2)}B` : ''}`;
          }
          if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
        });
      }
      }
    } catch (err) { console.warn('[DailyDigest] crypto hydration error:', err); }

    try {
      if (brief.commodities) {
      const vixVal = brief.us?.VIX?.price || 18.0;
      Object.keys(COMMODITIES_ASSETS).forEach((k) => {
        const q = brief.commodities[k];
        if (!q || typeof q.price !== 'number') return;
        const d = COMMODITIES_ASSETS[k];
        const dec = d.decimals || 2;
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'commodities', symbol: q.symbol || k, spotPrice: q.price, changePct: q.changePct || 0,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: d.fgScore || 55,
              drivers: q.drivers, news: brief.news?.world,
              tradingDays: 252, currency: '$', decimals: dec
            });
        d.price = q.price;
        d.rawChange = q.change;
        d.rawChangePct = q.changePct;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.rawLow = computed.sessionLow;
        d.rawHigh = computed.sessionHigh;
        if (q.w52Low && q.w52High) {
          d.raw52Low = q.w52Low;
          d.raw52High = q.w52High;
          d.w52Range = `${fmtUsdVal(q.w52Low, dec)} – ${fmtUsdVal(q.w52High, dec)}`;
        }
        const sign = q.change >= 0 ? '+' : '-';
        d.isPositive = q.change >= 0;
        d.changeStr = `${sign}$${Math.abs(q.change).toFixed(dec)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
        d.dayRange = `${fmtUsdVal(computed.sessionLow, dec)} – ${fmtUsdVal(computed.sessionHigh, dec)}`;
        const commFg = DailyDigestMetrics.computeMarketSentiment(vixVal, q.changePct, 18.0);
        d.fgScore = commFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(commFg);
        if (typeof computed.vol?.vix === 'number') {
          d.ivBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        } else {
          d.ivBadge = `CBOE VIX ${vixVal.toFixed(2)}`;
        }
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.rawMove1d = computed.vol.move1d;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.rawMove1w = computed.vol.move1w;
          d.volBand = computed.vol.volBandStr;
          d.rawBandLow = computed.vol.bandLow;
          d.rawBandHigh = computed.vol.bandHigh;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
          d.rawBear = computed.vol.bear;
          d.rawBase = computed.vol.base;
          d.rawBull = computed.vol.bull;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
          d.subprice = `${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] commodities hydration error:', err); }

    try {
      if (brief.news && !Array.isArray(brief.news) && (brief.news.world || brief.news.us || brief.news.india || brief.news.stem)) {
        window.__newsBuckets = brief.news;
      } else if (Array.isArray(brief.news) && brief.news.length > 0) {
        window.__newsBuckets = null;
        NEWS_ITEMS.splice(0, NEWS_ITEMS.length, ...brief.news);
      }
    } catch (err) { console.warn('[DailyDigest] news hydration error:', err); }

    try {
      setActiveTab(activeTab);
    } catch (err) { console.warn('[DailyDigest] render error:', err); }
    if (brief.crypto?.assets) tryFetchLiveCrypto();
  } catch (e) { console.warn('[DailyDigest] live brief fetch failed:', e); }
}

function getMarketStatus(market) {
  return DailyDigestMetrics.getMarketStatus(market);
}

function renderMarketBadges() {
  ['india', 'us', 'crypto', 'commodities'].forEach((m) => {
    const el = document.getElementById(`${m}-market-badge`);
    if (!el) return;
    const st = getMarketStatus(m);
    const cls = st.open
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
      : st.isPre
        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35'
        : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/25';
    const dotCls = st.open ? 'bg-emerald-500 pulse-live' : st.isPre ? 'bg-amber-500 pulse-live' : 'bg-slate-400';
    el.className = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-mono font-bold uppercase border ${cls}`;
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotCls}"></span>${st.label}`;
  });
}

async function tryFetchLiveCrypto() {
  let updated = false;
  // Primary CORS-open live feed: Binance public API
  try {
    const bMap = { BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', BNB: 'BNBUSDT', XRP: 'XRPUSDT', DOGE: 'DOGEUSDT', ADA: 'ADAUSDT', LINK: 'LINKUSDT' };
    const syms = encodeURIComponent(JSON.stringify(Object.values(bMap)));
    const bRes = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${syms}`, { cache: 'no-store' });
    if (bRes.ok) {
      const rows = await bRes.json();
      if (Array.isArray(rows)) {
        rows.forEach((r) => {
          const k = Object.keys(bMap).find((key) => bMap[key] === r.symbol);
          if (k && CRYPTO_ASSETS[k]) {
            const p = parseFloat(r.lastPrice);
            const pct = parseFloat(r.priceChangePercent);
            const low = parseFloat(r.lowPrice);
            const high = parseFloat(r.highPrice);
            if (Number.isFinite(p)) CRYPTO_ASSETS[k].usdPrice = p;
            if (Number.isFinite(pct)) CRYPTO_ASSETS[k].changePct = pct;
            if (Number.isFinite(low)) CRYPTO_ASSETS[k].rawLow = low;
            if (Number.isFinite(high)) CRYPTO_ASSETS[k].rawHigh = high;
            updated = true;
          }
        });
      }
    }
  } catch (e) { /* try CoinGecko fallback */ }

  if (!updated) {
    try {
      const ids = Object.values(CRYPTO_ASSETS).map((c) => c.id).filter(Boolean).join(',');
      const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        Object.keys(CRYPTO_ASSETS).forEach((k) => {
          const id = CRYPTO_ASSETS[k].id;
          if (data[id] && data[id].usd) {
            CRYPTO_ASSETS[k].usdPrice = data[id].usd;
            if (typeof data[id].usd_24h_change === 'number') {
              CRYPTO_ASSETS[k].changePct = data[id].usd_24h_change;
            }
            updated = true;
          }
        });
      }
    } catch (e) { /* retain fallback */ }
  }

  if (updated) {
    const fgVal = window.__cryptoFgScore || 50;
    Object.keys(CRYPTO_ASSETS).forEach((k) => {
      const d = CRYPTO_ASSETS[k];
      if (typeof d.usdPrice !== 'number' || !Number.isFinite(d.usdPrice)) return;
      const dec = d.decimals || 2;
      const computed = DailyDigestMetrics.computeAssetMetrics({
        market: 'crypto', symbol: k, spotPrice: d.usdPrice, changePct: d.changePct || 0,
        sessionLow: d.rawLow, sessionHigh: d.rawHigh, candles: d.candles, vix: 55, fearGreed: fgVal,
        drivers: d.catalysts, news: window.__newsBuckets?.world,
        tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
      });
      d.rawLow = computed.sessionLow;
      d.rawHigh = computed.sessionHigh;
      d.regimeType = computed.regimeType;
      d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
      d.regimeProbabilities = computed.regimeProbabilities;
      if (computed.vol) {
        if (typeof computed.vol.vix === 'number') d.dvol = `IV ${computed.vol.vix.toFixed(1)}`;
        d.vol1d = computed.vol.vol1dStr;
        d.vol1dSub = computed.vol.vol1dSub;
        d.rawMove1d = computed.vol.move1d;
        d.vol7d = computed.vol.vol1wStr;
        d.vol7dSub = computed.vol.vol1wSub;
        d.rawMove1w = computed.vol.move1w;
        d.band = computed.vol.volBandStr;
        d.bear = computed.vol.bear;
        d.base = computed.vol.base;
        d.bull = computed.vol.bull;
      }
      if (!Array.isArray(d.catalysts) || !d.catalysts.length) {
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = computed.drivers;
      }
    });
    setTabUpdatedAt('crypto');
    if (activeTab === 'crypto') renderCryptoCard(activeTickers.crypto);
  }

  try {
    const fgRes = await fetch('https://api.alternative.me/fng/?limit=1');
    if (fgRes.ok) {
      const fgData = await fgRes.json();
      if (fgData && fgData.data && fgData.data[0]) {
        const val = parseInt(fgData.data[0].value, 10);
        const cls = fgData.data[0].value_classification;
        if (!Number.isNaN(val)) {
          window.__cryptoFgScore = val;
          const lbl = document.getElementById('crypto-fg-label');
          if (lbl) lbl.textContent = `${cls} (${val}/100)`;
          renderFearGreedDial('crypto-fg-dial', val);
          setTabUpdatedAt('crypto');
        }
      }
    }
  } catch (e) { /* retain fallback */ }
}

function applyLiveQuoteToMarket(market, key, q) {
  const fmtInr = (n) => DailyDigestMetrics.formatCurrencyValue(n, '₹', 2);
  const fmtUsdVal = (n, d = 2) => DailyDigestMetrics.formatCurrencyValue(n, '$', d);
  if (market === 'india') {
    if (key === 'NIFTY50' && q.price) {
      if (window.__cues?.india) { window.__cues.india.giftNifty = q.price; window.__cues.india.giftNiftyChangePct = q.changePct; }
      if (INDIA_ASSETS.NIFTYBEES) INDIA_ASSETS.NIFTYBEES.indexReadout = `Nifty 50: <strong class="txt-primary">${q.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'SENSEX' && q.price) {
      if (INDIA_ASSETS.SENSEXIETF) INDIA_ASSETS.SENSEXIETF.indexReadout = `Sensex: <strong class="txt-primary">${q.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'INDIAVIX' && q.price) {
      window.__indiaVixLive = q.price;
      if (window.__cues?.india) { window.__cues.india.indiaVix = q.price; if (q.changePct != null) window.__cues.india.indiaVixChangePct = q.changePct; }
      return;
    }
    if (key === 'USDINR' && q.price) {
      if (window.__cues?.india) { window.__cues.india.usdInr = q.price; if (q.changePct != null) window.__cues.india.usdInrChangePct = q.changePct; }
      return;
    }
    const d = INDIA_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const vixVal = window.__indiaVixLive || 16.5;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'india', symbol: d.symbol || key, spotPrice: q.price, changePct: q.changePct || 0,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: window.__indiaFgScore || 56,
      drivers: d.catalysts, news: window.__newsBuckets?.india, tradingDays: 252, currency: '₹', decimals: 2
    });
    d.price = q.price;
    d.rawChangePct = q.changePct;
    d.isPositive = q.change >= 0;
    d.regimeType = computed.regimeType;
    d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
    d.regimeProbabilities = computed.regimeProbabilities;
    d.changeStr = `${q.change >= 0 ? '+' : '-'}₹${Math.abs(q.change).toFixed(2)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
    d.dayRange = `${fmtInr(computed.sessionLow)} – ${fmtInr(computed.sessionHigh)}`;
    if (q.w52Low && q.w52High) d.w52Range = `${fmtInr(q.w52Low)} – ${fmtInr(q.w52High)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub;
      d.volBand = computed.vol.volBandStr; d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
    }
  } else if (market === 'us') {
    if (key === 'SP500' && q.price) {
      if (US_ASSETS.SPY) US_ASSETS.SPY.indexReadout = `S&amp;P 500: <strong class="txt-primary">${q.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'VIX' && q.price) {
      window.__usVixLive = q.price;
      if (window.__cues?.commodities) { window.__cues.commodities.vix = q.price; if (q.changePct != null) window.__cues.commodities.vixChangePct = q.changePct; }
      return;
    }
    if (key === 'TNX10Y' && q.price) {
      if (window.__cues?.us) { window.__cues.us.tnx10y = q.price; if (q.changePct != null) window.__cues.us.tnxChangePct = q.changePct; }
      if (window.__cues?.crypto) { window.__cues.crypto.tnx10y = q.price; if (q.changePct != null) window.__cues.crypto.tnxChangePct = q.changePct; }
      return;
    }
    if (key === 'ES_FUT' && q.changePct != null) {
      if (window.__cues?.us) window.__cues.us.futuresDelta = q.changePct;
      if (window.__cues?.commodities) window.__cues.commodities.futuresDelta = q.changePct;
      return;
    }
    if (key === 'DXY' && q.price) {
      ['us', 'crypto', 'commodities'].forEach((mk) => {
        if (window.__cues?.[mk]) { window.__cues[mk].dxy = q.price; if (q.changePct != null) window.__cues[mk].dxyChangePct = q.changePct; }
      });
      return;
    }
    const d = US_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const vixVal = window.__usVixLive || 18.0;
    const usSt = getMarketStatus('us');
    const useExt = !usSt.open && typeof q.extPrice === 'number';
    const displayPrice = useExt ? q.extPrice : q.price;
    const displayChg = useExt ? (q.extChange ?? 0) : (q.change ?? 0);
    const displayChgPct = useExt ? (q.extChangePct ?? 0) : (q.changePct ?? 0);
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'us', symbol: d.symbol || key, spotPrice: displayPrice, changePct: displayChgPct,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: window.__usFgScore || 45,
      drivers: d.catalysts, news: window.__newsBuckets?.us, tradingDays: 252, currency: '$', decimals: 2
    });
    d.price = displayPrice; d.extPrice = useExt ? q.extPrice : null; d.extLabel = q.extLabel;
    d.rawChange = displayChg; d.rawChangePct = displayChgPct; d.isPositive = displayChg >= 0;
    d.regimeType = computed.regimeType; d.regimeProbs = computed.regimeProbabilities?.regimeProbs; d.regimeProbabilities = computed.regimeProbabilities;
    d.rawLow = computed.sessionLow; d.rawHigh = computed.sessionHigh;
    if (q.w52Low && q.w52High) { d.raw52Low = q.w52Low; d.raw52High = q.w52High; d.w52Range = `${fmtUsdVal(q.w52Low)} – ${fmtUsdVal(q.w52High)}`; }
    d.changeStr = `${displayChg >= 0 ? '+' : '-'}$${Math.abs(displayChg).toFixed(2)} (${displayChgPct >= 0 ? '+' : ''}${displayChgPct.toFixed(2)}%)`;
    d.range = `${fmtUsdVal(computed.sessionLow)} – ${fmtUsdVal(computed.sessionHigh)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub; d.rawMove1d = computed.vol.move1d;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub; d.rawMove1w = computed.vol.move1w;
      d.volBand = computed.vol.volBandStr; d.rawBandLow = computed.vol.bandLow; d.rawBandHigh = computed.vol.bandHigh;
      d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
      d.rawBear = computed.vol.bear; d.rawBase = computed.vol.base; d.rawBull = computed.vol.bull;
    }
    if (q.marketTime) {
      const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
      const regLine = useExt
        ? `Reg Close: $${q.price.toFixed(2)} (${q.change >= 0 ? '+' : ''}${Number(q.changePct || 0).toFixed(2)}%) • `
        : '';
      d.subprice = `${regLine}${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
    }
    if (key === 'SPY' && window.__cues?.india) { window.__cues.india.usSpyClose = q.price; window.__cues.india.usSpyChangePct = q.changePct; }
    if (key === 'QQQ' && window.__cues?.crypto) { window.__cues.crypto.qqq = q.price; if (q.changePct != null) window.__cues.crypto.qqqChangePct = q.changePct; }
  } else if (market === 'commodities') {
    const d = COMMODITIES_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const dec = d.decimals || 2;
    const vixVal = window.__usVixLive || 18.0;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'commodities', symbol: d.symbol || key, spotPrice: q.price, changePct: q.changePct || 0,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: d.fgScore || 55,
      drivers: d.catalysts, news: window.__newsBuckets?.world, tradingDays: 252, currency: '$', decimals: dec
    });
    d.price = q.price; d.rawChange = q.change; d.rawChangePct = q.changePct; d.isPositive = q.change >= 0;
    d.regimeType = computed.regimeType; d.regimeProbs = computed.regimeProbabilities?.regimeProbs; d.regimeProbabilities = computed.regimeProbabilities;
    d.rawLow = computed.sessionLow; d.rawHigh = computed.sessionHigh;
    if (q.w52Low && q.w52High) { d.raw52Low = q.w52Low; d.raw52High = q.w52High; d.w52Range = `${fmtUsdVal(q.w52Low, dec)} – ${fmtUsdVal(q.w52High, dec)}`; }
    d.changeStr = `${q.change >= 0 ? '+' : '-'}$${Math.abs(q.change).toFixed(dec)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
    d.dayRange = `${fmtUsdVal(computed.sessionLow, dec)} – ${fmtUsdVal(computed.sessionHigh, dec)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub; d.rawMove1d = computed.vol.move1d;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub; d.rawMove1w = computed.vol.move1w;
      d.volBand = computed.vol.volBandStr; d.rawBandLow = computed.vol.bandLow; d.rawBandHigh = computed.vol.bandHigh;
      d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
      d.rawBear = computed.vol.bear; d.rawBase = computed.vol.base; d.rawBull = computed.vol.bull;
    }
    if (key === 'BRENT') {
      if (window.__cues?.us) { window.__cues.us.brent = q.price; if (q.changePct != null) window.__cues.us.brentChangePct = q.changePct; }
      if (window.__cues?.india) { window.__cues.india.brent = q.price; if (q.changePct != null) window.__cues.india.brentChangePct = q.changePct; }
    }
  }
}

async function refreshLiveAstro(signKey, dayKey) {
  if (!window.DailyDigestLiveRefresh || !window.DailyDigestLiveRefresh.hasProxy()) return;
  try {
    const res = await DailyDigestLiveRefresh.fetchLiveAstroSign(signKey, dayKey);
    if (res) {
      if (!window.__astroCache) window.__astroCache = {};
      const sk = signKey.toLowerCase();
      if (!window.__astroCache[sk]) window.__astroCache[sk] = {};
      window.__astroCache[sk][dayKey.toLowerCase()] = res;
      setTabUpdatedAt('astro');
      if (activeTab === 'astro') renderAstroCard();
    }
  } catch (e) {}
}

async function tryLiveRefreshAll() {
  const lr = window.DailyDigestLiveRefresh;
  if (!lr || window.__liveRefreshRunning) return;
  window.__liveRefreshRunning = true;
  try {
    const marketOrder = ['us', 'india', 'commodities'].sort((a, b) => (a === activeTab ? -1 : b === activeTab ? 1 : 0));
    const refreshMarket = async (m) => {
      const list = [...(lr.MARKET_SYMBOLS[m] || [])];
      const activeTk = activeTickers[m];
      list.sort((a, b) => (a.key === activeTk ? -1 : b.key === activeTk ? 1 : 0));
      const usClosed = m === 'us' && !getMarketStatus('us').open;
      let anyUpdated = false;
      await lr.runBatched(list, 4, async (item) => {
        try {
          const q = await lr.fetchYahooLiveQuote(item.symbol, usClosed && !item.isIndex, item.decimals || 2);
          applyLiveQuoteToMarket(m, item.key, q);
          anyUpdated = true;
        } catch (e) {}
      });
      if (anyUpdated) {
        setTabUpdatedAt(m);
        if (activeTab === m) setActiveTab(m);
      }
    };

    // Run active market + news + active astro in parallel first, then remaining markets
    const tasks = [
      (async () => {
        try {
          const buckets = await lr.fetchLiveNewsBuckets();
          if (buckets && (buckets.world.length || buckets.us.length || buckets.india.length || buckets.stem.length)) {
            window.__newsBuckets = {
              world: buckets.world.length ? buckets.world : (window.__newsBuckets?.world || []),
              us: buckets.us.length ? buckets.us : (window.__newsBuckets?.us || []),
              india: buckets.india.length ? buckets.india : (window.__newsBuckets?.india || []),
              stem: buckets.stem.length ? buckets.stem : (window.__newsBuckets?.stem || [])
            };
            setTabUpdatedAt('intel');
            if (activeTab === 'intel') renderNewsCard();
          }
        } catch (e) {}
      })()
    ];
    if (lr.hasProxy()) {
      tasks.push(refreshMarket(marketOrder[0]));
      tasks.push(refreshLiveAstro(activeAstroSign, activeAstroDay));
    }
    await Promise.allSettled(tasks);

    if (lr.hasProxy()) {
      for (let i = 1; i < marketOrder.length; i += 1) {
        await refreshMarket(marketOrder[i]);
      }
    }
  } finally {
    window.__liveRefreshRunning = false;
  }
}

/**
 * =========================================================================
 * 8. TAB SWITCHING, THEME TOGGLE, CLOCK & INITIALIZATION
 * =========================================================================
 */
function setActiveTab(tabKey) {
  if (!TAB_META[tabKey]) tabKey = 'us';
  activeTab = tabKey;
  updateFreshnessPill();
  try { localStorage.setItem('dd_active_tab', tabKey); } catch (e) {}

  const meta = TAB_META[tabKey];
  document.getElementById('header-active-title').textContent = meta.title;
  document.getElementById('header-active-icon').innerHTML = meta.icon;
  document.title = `${meta.title} — Daily Digest`;

  const fxContainer = document.getElementById('fx-selector-container');
  if (fxContainer) {
    fxContainer.classList.toggle('hidden', tabKey === 'astro' || tabKey === 'intel');
  }

  document.querySelectorAll('[data-card-tab]').forEach((btn) => {
    const match = btn.getAttribute('data-card-tab') === tabKey;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-selected', match ? 'true' : 'false');
  });

  document.querySelectorAll('.card-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabKey}`);
  });

  // Re-render active market chart after panel becomes visible so width calculates properly
  if (tabKey === 'india') renderIndiaCard(activeTickers.india);
  else if (tabKey === 'us') renderUSCard(activeTickers.us);
  else if (tabKey === 'crypto') renderCryptoCard(activeTickers.crypto);
  else if (tabKey === 'commodities') renderCommoditiesCard(activeTickers.commodities);
  else if (tabKey === 'astro') renderAstroCard();
  else if (tabKey === 'intel') renderNewsCard();
}

function getAutoLightMode() {
  const hr = new Date().getHours();
  return hr >= 6 && hr < 18;
}

function applyTheme(light, skipRender = false) {
  isLightMode = light;
  const htmlEl = document.documentElement;
  if (light) {
    htmlEl.classList.remove('dark');
    htmlEl.classList.add('light-beige');
  } else {
    htmlEl.classList.remove('light-beige');
    htmlEl.classList.add('dark');
  }
  const labelText = light ? 'Switch to Dark Mode' : 'Switch to Beige Mode';
  document.querySelectorAll('#theme-toggle-mobile, #theme-toggle-desktop').forEach((btn) => {
    btn.setAttribute('aria-label', labelText);
    btn.setAttribute('title', labelText);
  });
  document.querySelectorAll('.theme-icon').forEach((el) => {
    el.textContent = light ? '☾' : '☀';
  });
  // Refresh visible chart palette
  if (!skipRender && ['india', 'us', 'crypto', 'commodities'].includes(activeTab)) {
    setActiveTab(activeTab);
  }
}

function updateClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  try {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
    el.textContent = `${fmt.format(now).toUpperCase().replace(',', '')} IST`;
    const bw = document.getElementById('briefing-window-label');
    if (bw) {
      const dateFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
      });
      bw.textContent = `BRIEFING WINDOW: ${dateFmt.format(now).toUpperCase().replace(',', '')} • KEYS 1–6 SWITCH TABS`;
    }
  } catch (e) { /* keep static fallback */ }
}

document.addEventListener('DOMContentLoaded', () => {
  // Populate Astro sign dropdown (restoring saved Rashi from localStorage)
  const savedRashi = (() => { try { return localStorage.getItem('dd_astro_sign'); } catch (e) { return null; } })();
  if (savedRashi && ASTRO_SIGNS.some((s) => s.key === savedRashi)) {
    activeAstroSign = savedRashi;
  }
  const signSelect = document.getElementById('astro-sign-select');
  if (signSelect) {
    signSelect.innerHTML = ASTRO_SIGNS.map((s) =>
      `<option value="${s.key}">${s.glyph} ${s.vedic}</option>`
    ).join('');
    signSelect.value = activeAstroSign;
    signSelect.addEventListener('change', (e) => {
      activeAstroSign = e.target.value;
      try { localStorage.setItem('dd_astro_sign', activeAstroSign); } catch (err) {}
      renderAstroCard();
      refreshLiveAstro(activeAstroSign, activeAstroDay);
    });
  }

  // Astro system & day switches
  document.querySelectorAll('.astro-sys-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAstroSys = btn.getAttribute('data-astro-sys');
      document.querySelectorAll('.astro-sys-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderAstroCard();
    });
  });

  document.querySelectorAll('.astro-day-tab').forEach((btn) => {
    const dayKey = btn.getAttribute('data-astro-day');
    try {
      const dt = new Date(Date.now() + (dayKey === 'TODAY' ? 0 : 86400000));
      const shortDt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' }).format(dt).toUpperCase();
      btn.textContent = `${dayKey} • ${shortDt}`;
    } catch (e) {}
    btn.addEventListener('click', () => {
      activeAstroDay = dayKey;
      document.querySelectorAll('.astro-day-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderAstroCard();
    });
  });

  document.getElementById('astro-refresh-btn')?.addEventListener('click', () => {
    tryLoadLiveBrief(true);
    refreshLiveAstro(activeAstroSign, activeAstroDay);
  });

  // News category tabs
  document.querySelectorAll('.news-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeNewsCat = btn.getAttribute('data-news-cat');
      document.querySelectorAll('.news-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderNewsCard();
    });
  });

  // Main navigation tabs
  document.querySelectorAll('[data-card-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-card-tab')));
  });

  // Theme toggles (persisted in localStorage, auto-switch by local time unless overridden)
  const savedTheme = (() => { try { return localStorage.getItem('dd_theme'); } catch (e) { return null; } })();
  applyTheme(savedTheme ? savedTheme === 'light' : getAutoLightMode(), true);
  setInterval(() => {
    let hasSaved = false;
    try { hasSaved = Boolean(localStorage.getItem('dd_theme')); } catch (e) {}
    if (!hasSaved) {
      const shouldLight = getAutoLightMode();
      if (shouldLight !== isLightMode) applyTheme(shouldLight);
    }
  }, 60000);
  const toggleTheme = () => {
    const next = !isLightMode;
    try { localStorage.setItem('dd_theme', next ? 'light' : 'dark'); } catch (e) {}
    applyTheme(next);
  };
  const mobBtn = document.getElementById('theme-toggle-mobile');
  const deskBtn = document.getElementById('theme-toggle-desktop');
  if (mobBtn) mobBtn.addEventListener('click', toggleTheme);
  if (deskBtn) deskBtn.addEventListener('click', toggleTheme);

  // Forex selector (persisted in localStorage; displays live 1 USD = target rate in header only)
  const savedFx = (() => { try { return localStorage.getItem('dd_fx_target'); } catch (e) { return null; } })();
  if (savedFx && USD_FX[savedFx]) activeFxTarget = savedFx;
  const fxSelect = document.getElementById('fx-target-select');
  if (fxSelect) {
    fxSelect.value = activeFxTarget;
    fxSelect.addEventListener('change', (e) => {
      activeFxTarget = e.target.value;
      try { localStorage.setItem('dd_fx_target', activeFxTarget); } catch (err) {}
      renderFxBadge();
    });
  }

  // Timeframe selectors
  document.querySelectorAll('[data-tf-group]').forEach((group) => {
    const market = group.getAttribute('data-tf-group');
    group.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTimeframes[market] = btn.getAttribute('data-tf');
        group.querySelectorAll('.tf-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (market === 'india') renderIndiaCard(activeTickers.india);
        else if (market === 'us') renderUSCard(activeTickers.us);
        else if (market === 'crypto') renderCryptoCard(activeTickers.crypto);
        else if (market === 'commodities') renderCommoditiesCard(activeTickers.commodities);
      });
    });
  });

  // Search & dropdowns with custom ticker support
  setupSearchDropdown('india', INDIA_ASSETS, renderIndiaCard, (sym, labelName) => {
    INDIA_ASSETS[sym] = {
      symbol: `NSE:${sym}`, name: labelName || `${sym} (NSE Ticker)`,
      price: null, changeStr: 'Live in Chart', isPositive: true, regimeType: 'FLAT',
      indexReadout: 'Exchange: <strong class="txt-primary">NSE India</strong>',
      subprice: 'On-Demand Lookup • Fetching Quote / Live Chart Below',
      dayRange: 'See Chart', w52Range: 'See Chart',
      vixBadge: 'INDIA VIX 16.66', vol1d: '—', vol1dSub: 'On-Demand', vol1w: '—', vol1wSub: 'On-Demand', volBand: 'See Chart',
      bear: '—', base: '—', bull: '—',
      catalysts: ['Custom NSE symbol loaded on demand.', 'Live price & candles stream inside the TradingView chart.', 'Ask to pin this ticker if you want full GitHub Actions analytics.']
    };
    fetchCustomEquityQuote('india', sym, INDIA_ASSETS, renderIndiaCard);
  });

  setupSearchDropdown('us', US_ASSETS, renderUSCard, (sym, labelName) => {
    US_ASSETS[sym] = {
      symbol: `US:${sym}`, name: labelName || `${sym} (U.S. Ticker)`,
      price: null, changeStr: 'Live in Chart', isPositive: true, regimeType: 'FLAT',
      indexReadout: 'Exchange: <strong class="txt-primary">NYSE / Nasdaq</strong>',
      subprice: 'On-Demand Lookup • Live TradingView Chart Below',
      range: 'See Chart',
      vixBadge: 'CBOE VIX', vol1d: '—', vol1dSub: 'On-Demand', vol1w: '—', vol1wSub: 'On-Demand', volBand: 'See Chart',
      bear: '—', base: '—', bull: '—',
      catalysts: ['Custom U.S. symbol loaded on demand.', 'Live price & candles stream inside the TradingView chart below.', 'Ask to pin this ticker if you want full GitHub Actions analytics.']
    };
    fetchCustomEquityQuote('us', sym, US_ASSETS, renderUSCard);
  });

  setupSearchDropdown('crypto', CRYPTO_ASSETS, renderCryptoCard, (sym, labelName, cgId) => {
    CRYPTO_ASSETS[sym] = {
      id: cgId || sym.toLowerCase(), symbol: `${sym} / USD`, name: labelName || `${sym} (Crypto)`,
      iconSvg: `<span class="font-mono font-bold text-amber-400 text-xs">${sym.slice(0, 4)}</span>`,
      usdPrice: 10.00, changePct: 1.50, novPerf: 'Custom Spot Pair',
      band: '$9.65 – $10.35', dominance: 'Global Spot',
      dvol: 'IV 70.0', vol1d: '±3.65%', vol1dSub: '±$0.37', vol7d: '±9.50%', vol7dSub: '24/7 Spot',
      bear: 9.20, base: 10.05, bull: 11.10, decimals: 2,
      catalysts: ['Custom crypto pair loaded on demand.', 'Supports live CoinGecko USD pricing when matched to CoinGecko ID.', 'Use timeframe controls to inspect trend structure.']
    };
  });

  setupSearchDropdown('comm', COMMODITIES_ASSETS, renderCommoditiesCard, (sym, labelName) => {
    COMMODITIES_ASSETS[sym] = {
      symbol: `FUT:${sym}`, icon: '📦', name: labelName || `${sym} (Commodity)`,
      price: 100.00, changeStr: '+$0.85 (+0.86%)', isPositive: true, regimeType: 'NEUTRAL',
      unitReadout: 'Unit: <strong class="txt-primary">USD Benchmark</strong>',
      subprice: 'Custom Commodity Futures',
      dayRange: '$98.50 – $101.20', w52Range: '$82.00 – $116.00',
      fgScore: 55, fgLabel: 'Neutral (55/100)',
      ivBadge: 'IV 22.0', vol1d: '±1.38%', vol1dSub: '±$1.38', vol1w: '±3.10%', vol1wSub: 'Futures', volBand: '$98.60 – $101.40',
      bear: '$96.50', base: '$100.00', bull: '$104.50', decimals: 2,
      catalysts: ['Custom commodity symbol loaded on demand.', 'Wire Yahoo Finance futures tickers in GitHub Actions for daily updates.', 'Inspect candles using the timeframe selector above.']
    };
  });

  // Close open dropdowns on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-search-wrapper]')) {
      document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
    }
  });

  // Keyboard shortcuts 1–6 (ignored while typing in inputs)
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const map = { '1': 'us', '2': 'commodities', '3': 'crypto', '4': 'astro', '5': 'intel', '6': 'india' };
    if (map[e.key]) setActiveTab(map[e.key]);
  });

  // Deep-link query params (?tab=crypto&ticker=BTC&sign=TAURUS&sys=VEDIC)
  const params = new URLSearchParams(window.location.search);
  const qTab = params.get('tab');
  const qTicker = params.get('ticker');
  const qSign = params.get('sign');
  const qSys = params.get('sys');
  if (qTicker) {
    const tk = qTicker.toUpperCase();
    if (INDIA_ASSETS[tk]) activeTickers.india = tk;
    if (US_ASSETS[tk]) activeTickers.us = tk;
    if (CRYPTO_ASSETS[tk]) activeTickers.crypto = tk;
    if (COMMODITIES_ASSETS[tk]) activeTickers.commodities = tk;
  }
  if (qSign && ASTRO_SIGNS.some((s) => s.key === qSign.toUpperCase())) {
    activeAstroSign = qSign.toUpperCase();
    if (signSelect) signSelect.value = activeAstroSign;
  }
  if (qSys && ['VEDIC', 'WESTERN'].includes(qSys.toUpperCase())) {
    activeAstroSys = qSys.toUpperCase();
  }

  // Initial renders
  const savedTab = (() => { try { return localStorage.getItem('dd_active_tab'); } catch (e) { return null; } })();
  const initialTab = qTab || (savedTab && TAB_META[savedTab] ? savedTab : 'us');
  renderFxBadge();
  renderMarketBadges();
  updateClock();
  updateFreshnessPill();
  setInterval(() => { updateClock(); renderMarketBadges(); updateFreshnessPill(); }, 15000);
  setActiveTab(initialTab);
  tryLoadLiveBrief().then(() => tryLiveRefreshAll());
  setInterval(tryLoadLiveBrief, 60000);
  setInterval(tryLiveRefreshAll, 180000);
  tryFetchLiveFx();
  setInterval(tryFetchLiveFx, 60000);
  tryFetchLiveCrypto();
  setInterval(tryFetchLiveCrypto, 20000);
  let lastFocusRefresh = 0;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      tryLoadLiveBrief();
      tryFetchLiveFx();
      tryFetchLiveCrypto();
      const now = Date.now();
      if (now - lastFocusRefresh > 60000) {
        lastFocusRefresh = now;
        tryLiveRefreshAll();
      }
    }
  });

  // Floating info tooltip handler (hover, focus, and tap)
  const tipEl = document.createElement('div');
  tipEl.id = 'dd-floating-tip';
  document.body.appendChild(tipEl);
  let activeTipBtn = null;
  const showTip = (btn) => {
    const txt = btn?.getAttribute('data-tip');
    if (!txt) return;
    activeTipBtn = btn;
    tipEl.textContent = txt;
    tipEl.classList.add('visible');
    const r = btn.getBoundingClientRect();
    const tw = tipEl.offsetWidth || 240;
    const th = tipEl.offsetHeight || 60;
    const left = Math.min(window.innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2));
    const top = (r.top - th - 8 > 8) ? (r.top - th - 8) : (r.bottom + 8);
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  };
  const hideTip = () => { activeTipBtn = null; tipEl.classList.remove('visible'); };
  document.addEventListener('mouseover', (e) => { const b = e.target.closest('.dd-tip-btn'); if (b) showTip(b); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('.dd-tip-btn')) hideTip(); });
  document.addEventListener('focusin', (e) => { const b = e.target.closest('.dd-tip-btn'); if (b) showTip(b); });
  document.addEventListener('focusout', (e) => { if (e.target.closest('.dd-tip-btn')) hideTip(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.dd-tip-btn');
    if (b) { e.stopPropagation(); if (activeTipBtn === b && tipEl.classList.contains('visible')) hideTip(); else showTip(b); }
    else hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });
});
