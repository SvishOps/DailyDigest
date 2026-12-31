// DailyDigest — Header metadata, FX engine, and market datasets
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
    icon: `<svg class="w-6 h-6 shrink-0" viewBox="0 0 32 32" aria-label="Bitcoin"><circle cx="16" cy="16" r="16" fill="#F7931A"/><path fill="#FFF" d="M22.5 14.1c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.6-.4-.7 2.6c-.4-.1-.9-.2-1.3-.3l.7-2.6-1.6-.4-.7 2.7c-.3-.1-.7-.2-1-.2l-2.3-.6-.4 1.7s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.2c0 0 .1 0 .2.1l-.2-.1-1.1 4.5c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.1.5c.4.1.8.2 1.2.3l-.7 2.7 1.6.4.7-2.7c.4.1.9.2 1.3.3l-.7 2.7 1.6.4.7-2.7c2.8.5 4.9.3 5.8-2.2.7-2-.1-3.2-1.5-4 1.1-.2 1.9-1 2.1-2.5zm-3.8 5.3c-.5 2-3.9.9-5 .6l.9-3.6c1.1.3 4.6.8 4.1 3zm.5-5.3c-.5 1.8-3.3.9-4.2.7l.8-3.2c.9.2 3.9.7 3.4 2.5z"/></svg>`
  },
  commodities: {
    title: 'Commodities',
    icon: `<span class="text-lg">🛢️</span>`
  },
  astro: {
    title: 'Astrology',
    icon: `<span class="text-lg text-amber-500">♉</span>`
  },
  intel: {
    title: 'News',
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
  india: '1Y',
  us: '1Y',
  crypto: '1Y',
  commodities: '1Y'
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
  BTC: mkCryptoMeta('bitcoin', 'BTC / USD', 'Bitcoin (BTC / USD)', `<svg class="w-7 h-7 shrink-0" viewBox="0 0 32 32" aria-label="Bitcoin"><circle cx="16" cy="16" r="16" fill="#F7931A"/><path fill="#FFF" d="M22.5 14.1c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.6-.4-.7 2.6c-.4-.1-.9-.2-1.3-.3l.7-2.6-1.6-.4-.7 2.7c-.3-.1-.7-.2-1-.2l-2.3-.6-.4 1.7s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.2c0 0 .1 0 .2.1l-.2-.1-1.1 4.5c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.1.5c.4.1.8.2 1.2.3l-.7 2.7 1.6.4.7-2.7c.4.1.9.2 1.3.3l-.7 2.7 1.6.4.7-2.7c2.8.5 4.9.3 5.8-2.2.7-2-.1-3.2-1.5-4 1.1-.2 1.9-1 2.1-2.5zm-3.8 5.3c-.5 2-3.9.9-5 .6l.9-3.6c1.1.3 4.6.8 4.1 3zm.5-5.3c-.5 1.8-3.3.9-4.2.7l.8-3.2c.9.2 3.9.7 3.4 2.5z"/></svg>`, 0),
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

function sanitizeAstroText(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .replace(/ganeshaspeaks(\.com)?/gi, '')
    .replace(/([.!?])([A-Z])/g, '$1 $2');

  // Specific idiomatic phrases
  s = s.replace(/Only Ganesha,\s*and he[’']s smiling an impish grin!/gi, 'Only time will tell!');
  s = s.replace(/,?\s*and Ganesha gives a pat on your back for that\./gi, ' — you have earned it.');
  s = s.replace(/The Grace of Ganesha/gi, 'Good fortune');
  s = s.replace(/,?\s*as per Ganesha[’']s view/gi, '');
  s = s.replace(/(^|[.!?]\s+)According to Ganesha,\s*/gi, '$1');
  s = s.replace(/(^|[.!?]\s+)So,\s*Ganesha hopes you are prepared\./gi, '$1Be prepared.');
  s = s.replace(/(^|[.!?]\s+)Ganesha says to\s+/gi, '$1');

  // Advice / warning lead-ins
  s = s.replace(/\bGanesha\s+warns\s+you\s+against\s+/gi, 'Avoid ');
  s = s.replace(/\bGanesha\s+(?:advises|advices)\s+you\s+against\s+/gi, 'Be wary of ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests)\s*,?\s*you\s+not\s+to\s+/gi, 'Do not ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests|wants)\s*,?\s*(?:that\s+)?you\s+to\s+/gi, '');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests|insists)\s*,?\s*that\s+you\s+(must|should)\s+/gi, 'You $1 ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests)\s*,?\s*that\s+you\s+/gi, 'You should ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|wants)\s+you\s+(?=be\b|remain\b|try\b|avoid\b|keep\b)/gi, '');

  // Negative / observational lead-ins
  s = s.replace(/\bGanesha\s+does\s+not\s+foresee\s+you\s+facing\s+/gi, 'You are unlikely to face ');
  s = s.replace(/\bGanesha\s+does\s+not\s+foresee\s+/gi, 'Do not expect ');
  s = s.replace(/\bGanesha\s+finds\s+you\s+/gi, 'You may feel ');
  s = s.replace(/\bGanesha\s+finds\s+this\s+/gi, 'This ');
  s = s.replace(/\bGanesha\s+finds\s+your\s+/gi, 'Your ');
  s = s.replace(/\bGanesha\s+foresees\s+the\s+day\s+as\s+/gi, 'The day looks like ');

  // Leading declarative clauses
  s = s.replace(/\bGanesha\s+(?:also\s+|strongly\s+)?(?:says|feels|foresees|predicts|foretells|assures|hopes|finds|observes|tips|warns)\s*,?\s*(?:that\s+)?/gi, '');

  // Trailing / mid attribution clauses (e.g. ', says Ganesha.' or ', advises Ganesha because...')
  s = s.replace(/,?\s*(?:says|feels|tips|foresees|warns|suggests|observes|advises|advices|predicts|assures|foretells|insists)\s+Ganesha(?=[.,!?;:\s]|$)/gi, '');

  // Hard fallback in case any unexpected form appears
  s = s.replace(/\bGanesha[’']?s?\b/gi, '');

  // Clean punctuation, spacing, and sentence-initial capitalization
  s = s
    .replace(/\?\./g, '?')
    .replace(/!\./g, '!')
    .replace(/\bNeed more clue\?/gi, 'Need more clues?')
    .replace(/\bpray shower\b/gi, 'shower')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/,\s*([.!?])/g, '$1')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s+because\b/gi, ' because')
    .replace(/\s{2,}/g, ' ')
    .trim();
  s = s.replace(/(^|[.!?]\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  return s;
}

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

  const fixProse = sanitizeAstroText;
  const relBody = fixProse(gs.relationships) || fixProse(gs.overall);
  const healthBody = fixProse(gs.health) || fixProse(gs.overall);

  return {
    ...base,
    luckyNum: gs.luckyNumber ?? (day === 'TODAY' ? base.luckyNum : '—'),
    luckyColor: gs.luckyColor || (day === 'TODAY' ? base.luckyColor : '—'),
    swatch: gs.luckyColor ? swatch : (day === 'TODAY' ? base.swatch : 'transparent'),
    sourceLabel: '',
    stale: Boolean(gs.stale),
    readingDate: gs.date || '',
    panchangRaw: panchangOverride || base.panchang || null,
    overallBlock: { title: 'Overall Outlook', tag: gs.date || 'DAILY', color: 'emerald', body: fixProse(gs.overall) },
    blocks: [
      { title: 'Career & Work', tag: 'CAREER', color: 'sky', body: fixProse(gs.career) || fixProse(gs.overall) },
      { title: 'Finance & Markets', tag: 'FINANCE', color: 'amber', body: fixProse(gs.finance) || fixProse(gs.overall) },
      { title: 'Relationships', tag: 'LOVE', color: 'rose', body: relBody },
      { title: 'Health & Routine', tag: 'WELLNESS', color: 'emerald', body: healthBody }
    ],
    footer: `Chennai (13.08°N, 80.27°E • IST) • ${base.panchang.tithi} • ${base.panchang.transitNakshatra} (P${base.panchang.transitPada})`
  };
}

/**
 * =========================================================================
 * 4. WORLD NEWS, U.S., INDIA & STEM (16 CURATED BRIEFS)
 * =========================================================================
 */
const NEWS_ITEMS = [];

let activeNewsCat = 'ALL';
