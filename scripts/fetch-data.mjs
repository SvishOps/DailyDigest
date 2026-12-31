#!/usr/bin/env node
/**
 * DailyDigest Live Data & Quantitative Engine Pipeline v2.0.0 (scripts/fetch-data.mjs)
 * Zero paid API keys. Runs on Node.js 20+ (and Bun).
 *   - 5Y daily OHLCV with adjClose, volume, availableAtUtc, dataQualityFlag, rollAdjusted
 *   - Strict regular-session vs extended-hours separation (never clamps regLow/regHigh with extSpot)
 *   - Asset-specific IV mapping (^VIX, ^VXN, ^INDIAVIX, ^GVZ, ^OVX, Deribit DVOL)
 *   - Factor-decomposed vol for single stocks (US & India), realized YZ/EWMA blend for altcoins/other futures
 *   - FRED rates in basis points (never % change on yields) + credit/breadth/carry spreads
 *   - Deribit live perpetual fundingRate / openInterest / perpBasis
 *   - Ledoit-Wolf shrinkage correlation matrix + systemic absorption ratio + deltaRho
 *   - Skill-gated directional probabilities & HAR-RV vol forecasts from data/backtest-results.json
 *   - Rolling live Prediction Scorecard written to data/forecast-log.json
 *   - World/US/India/STEM RSS news (TF-IDF dedup) + GaneshaSpeaks Astro + Meeus ELP2000/82 Panchang
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metrics from '../shared/metrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT_DIR, 'data', 'digest.json');
const BACKTEST_FILE = path.join(ROOT_DIR, 'data', 'backtest-results.json');
const FORECAST_LOG_FILE = path.join(ROOT_DIR, 'data', 'forecast-log.json');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const INDIA_SYMBOLS = [
  { key: 'NIFTYBEES', symbol: 'NIFTYBEES.NS', assetClass: 'india_etf', bench: 'NIFTY50', directIvKey: 'INDIAVIX' },
  { key: 'SENSEXIETF', symbol: 'SENSEXIETF.BO', assetClass: 'india_etf', bench: 'NIFTY50', directIvKey: 'INDIAVIX' },
  { key: 'BANKBEES', symbol: 'BANKBEES.NS', assetClass: 'india_etf', bench: 'NIFTY50', directIvKey: null },
  { key: 'GOLDBEES', symbol: 'GOLDBEES.NS', assetClass: 'india_etf', bench: 'GOLD', directIvKey: 'GVZ' },
  { key: 'RELIANCE', symbol: 'RELIANCE.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'HDFCBANK', symbol: 'HDFCBANK.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'TCS', symbol: 'TCS.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'INFY', symbol: 'INFY.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'ICICIBANK', symbol: 'ICICIBANK.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'SBIN', symbol: 'SBIN.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'ITC', symbol: 'ITC.NS', assetClass: 'india_equity', bench: 'NIFTY50', directIvKey: null },
  { key: 'NIFTY50', symbol: '^NSEI', assetClass: 'index', isIndex: true, directIvKey: 'INDIAVIX' },
  { key: 'SENSEX', symbol: '^BSESN', assetClass: 'index', isIndex: true, directIvKey: 'INDIAVIX' },
  { key: 'INDIAVIX', symbol: '^INDIAVIX', assetClass: 'index', isIndex: true },
  { key: 'USDINR', symbol: 'INR=X', assetClass: 'fx', isIndex: true }
];

const US_SYMBOLS = [
  { key: 'SPY', symbol: 'SPY', assetClass: 'us_etf', bench: 'SPY', directIvKey: 'VIX' },
  { key: 'QQQ', symbol: 'QQQ', assetClass: 'us_etf', bench: 'SPY', directIvKey: 'VXN' },
  { key: 'DIA', symbol: 'DIA', assetClass: 'us_etf', bench: 'SPY', directIvKey: null },
  { key: 'IWM', symbol: 'IWM', assetClass: 'us_etf', bench: 'SPY', directIvKey: 'RVX' },
  { key: 'NVDA', symbol: 'NVDA', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'AAPL', symbol: 'AAPL', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'MSFT', symbol: 'MSFT', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'GOOGL', symbol: 'GOOGL', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'AMZN', symbol: 'AMZN', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'META', symbol: 'META', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'TSLA', symbol: 'TSLA', assetClass: 'us_equity', bench: 'SPY', directIvKey: null },
  { key: 'SP500', symbol: '^GSPC', assetClass: 'index', isIndex: true, directIvKey: 'VIX' },
  { key: 'VIX', symbol: '^VIX', assetClass: 'index', isIndex: true },
  { key: 'VIX9D', symbol: '^VIX9D', assetClass: 'index', isIndex: true },
  { key: 'VIX3M', symbol: '^VIX3M', assetClass: 'index', isIndex: true },
  { key: 'VIX6M', symbol: '^VIX6M', assetClass: 'index', isIndex: true },
  { key: 'VVIX', symbol: '^VVIX', assetClass: 'index', isIndex: true },
  { key: 'VXN', symbol: '^VXN', assetClass: 'index', isIndex: true },
  { key: 'GVZ', symbol: '^GVZ', assetClass: 'index', isIndex: true },
  { key: 'OVX', symbol: '^OVX', assetClass: 'index', isIndex: true },
  { key: 'MOVE', symbol: '^MOVE', assetClass: 'index', isIndex: true },
  { key: 'TNX10Y', symbol: '^TNX', assetClass: 'rate', isIndex: true },
  { key: 'IRX3M', symbol: '^IRX', assetClass: 'rate', isIndex: true },
  { key: 'YIELD2Y', symbol: '2YY=F', assetClass: 'rate', isIndex: true },
  { key: 'ES_FUT', symbol: 'ES=F', assetClass: 'commodity_future', isIndex: true },
  { key: 'DXY', symbol: 'DX-Y.NYB', assetClass: 'fx', isIndex: true },
  { key: 'USDJPY', symbol: 'USDJPY=X', assetClass: 'fx', isIndex: true },
  { key: 'EURUSD', symbol: 'EURUSD=X', assetClass: 'fx', isIndex: true },
  { key: 'HYG', symbol: 'HYG', assetClass: 'us_etf', bench: 'SPY' },
  { key: 'IEF', symbol: 'IEF', assetClass: 'us_etf', bench: 'SPY' },
  { key: 'LQD', symbol: 'LQD', assetClass: 'us_etf', bench: 'SPY' },
  { key: 'RSP', symbol: 'RSP', assetClass: 'us_etf', bench: 'SPY' }
];

const COMMODITY_SYMBOLS = [
  { key: 'GOLD', symbol: 'GC=F', assetClass: 'commodity_future', directIvKey: 'GVZ' },
  { key: 'BRENT', symbol: 'BZ=F', assetClass: 'commodity_future', directIvKey: 'OVX' },
  { key: 'WTI', symbol: 'CL=F', assetClass: 'commodity_future', directIvKey: 'OVX' },
  { key: 'SILVER', symbol: 'SI=F', assetClass: 'commodity_future', directIvKey: null },
  { key: 'NATGAS', symbol: 'NG=F', assetClass: 'commodity_future', directIvKey: null },
  { key: 'COPPER', symbol: 'HG=F', assetClass: 'commodity_future', directIvKey: null }
];

const CRYPTO_COINS = [
  { key: 'BTC', id: 'bitcoin', yahoo: 'BTC-USD', dvol: true },
  { key: 'ETH', id: 'ethereum', yahoo: 'ETH-USD', dvol: true },
  { key: 'SOL', id: 'solana', yahoo: 'SOL-USD', dvol: false },
  { key: 'BNB', id: 'binancecoin', yahoo: 'BNB-USD', dvol: false },
  { key: 'XRP', id: 'ripple', yahoo: 'XRP-USD', dvol: false },
  { key: 'DOGE', id: 'dogecoin', yahoo: 'DOGE-USD', dvol: false },
  { key: 'ADA', id: 'cardano', yahoo: 'ADA-USD', dvol: false },
  { key: 'LINK', id: 'chainlink', yahoo: 'LINK-USD', dvol: false }
];

const FX_CODES = ['INR', 'EUR', 'GBP', 'JPY', 'AED', 'CHF', 'CAD', 'AUD'];

const CLOSE_HOUR_UTC = { XNYS: '21:00:00Z', XNSE: '10:00:00Z', XCME: '22:00:00Z', '24x7': '23:59:59Z' };

async function fetchJson(url, timeoutMs = 15000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, text/plain, */*' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchTextWithMeta(url, timeoutMs = 12000) {
  const headers = {
    'User-Agent': USER_AGENT,
    'Accept-Language': 'en-US,en;q=0.9',
    Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml,text/xml,*/*'
  };
  if (url.includes('ganeshaspeaks.com')) {
    headers.Referer = 'https://www.ganeshaspeaks.com/';
    headers['Cache-Control'] = 'no-cache';
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return { status: res.status, text: await res.text() };
}

async function fetchText(url, timeoutMs = 12000) {
  return (await fetchTextWithMeta(url, timeoutMs)).text;
}

async function fetchTextWithRetry(url, maxAttempts = 3, timeoutMs = 12000) {
  let lastErr;
  for (let i = 1; i <= maxAttempts; i += 1) {
    try { return await fetchTextWithMeta(url, timeoutMs); }
    catch (err) {
      lastErr = err;
      if (i < maxAttempts) await new Promise((r) => setTimeout(r, 2000 * i));
    }
  }
  throw lastErr;
}

const roundNum = metrics.roundNum;
const formatDateYmd = (sec) => new Date(sec * 1000).toISOString().slice(0, 10);

async function fetchYahooChart5Y(symbol, calendar = 'XNYS', decimals = 2) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d&includePrePost=false`;
  const data = await fetchJson(url);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty Yahoo chart for ${symbol}`);

  const meta = result.meta || {};
  const ts = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const adjArr = result.indicators?.adjclose?.[0]?.adjclose || [];
  const closeHr = CLOSE_HOUR_UTC[calendar] || '21:00:00Z';

  const map = new Map();
  for (let i = 0; i < ts.length; i += 1) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (![o, h, l, c].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) continue;
    const adj = typeof adjArr[i] === 'number' && Number.isFinite(adjArr[i]) && adjArr[i] > 0 ? adjArr[i] : c;
    const vol = typeof q.volume?.[i] === 'number' && Number.isFinite(q.volume[i]) && q.volume[i] >= 0 ? q.volume[i] : null;
    const date = formatDateYmd(ts[i]);
    map.set(date, {
      date,
      time: date,
      tsUtc: `${date}T${closeHr}`,
      availableAtUtc: `${date}T${closeHr}`,
      open: roundNum(o, decimals),
      high: roundNum(h, decimals),
      low: roundNum(l, decimals),
      close: roundNum(c, decimals),
      adjClose: roundNum(adj, decimals),
      volume: vol,
      dataQualityFlag: 'ok'
    });
  }

  const fullCandles = metrics.validateAndRepairOhlc(
    Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date))
  );
  const last = fullCandles[fullCandles.length - 1];
  const prev = fullCandles[fullCandles.length - 2];

  const price = typeof meta.regularMarketPrice === 'number' && meta.regularMarketPrice > 0 ? meta.regularMarketPrice : last?.close ?? null;
  const prevClose = typeof meta.regularMarketPreviousClose === 'number' && meta.regularMarketPreviousClose > 0
    ? meta.regularMarketPreviousClose
    : (typeof meta.previousClose === 'number' && meta.previousClose > 0 ? meta.previousClose : prev?.close ?? price);
  const change = price !== null && prevClose !== null ? price - prevClose : 0;
  const changePct = prevClose && prevClose !== 0 ? (change / prevClose) * 100 : 0;

  // Regular-session clamp ONLY (never involves extended hours)
  const rawLow = typeof meta.regularMarketDayLow === 'number' && meta.regularMarketDayLow > 0 ? meta.regularMarketDayLow : last?.low ?? price;
  const rawHigh = typeof meta.regularMarketDayHigh === 'number' && meta.regularMarketDayHigh > 0 ? meta.regularMarketDayHigh : last?.high ?? price;
  const regClamped = metrics.clampSessionRange(price, rawLow, rawHigh);

  const w52Slice = fullCandles.slice(-252);
  const w52Low = typeof meta.fiftyTwoWeekLow === 'number' ? meta.fiftyTwoWeekLow : (w52Slice.length ? Math.min(...w52Slice.map((c) => c.low)) : price);
  const w52High = typeof meta.fiftyTwoWeekHigh === 'number' ? meta.fiftyTwoWeekHigh : (w52Slice.length ? Math.max(...w52Slice.map((c) => c.high)) : price);
  const marketTime = meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : (last?.tsUtc || null);
  const isFuture = symbol.endsWith('=F');

  return {
    symbol,
    calendar,
    currency: meta.currency || 'USD',
    rollAdjusted: isFuture ? false : null,
    price: roundNum(price, decimals),
    prevClose: roundNum(prevClose, decimals),
    change: roundNum(change, decimals),
    changePct: roundNum(changePct, 2),
    changeBps: prevClose !== null && price !== null ? roundNum((price - prevClose) * 100, 1) : null,
    dayLow: roundNum(regClamped.low, decimals),
    dayHigh: roundNum(regClamped.high, decimals),
    w52Low: roundNum(w52Low, decimals),
    w52High: roundNum(w52High, decimals),
    volume: last?.volume ?? null,
    marketTime,
    regQuote: {
      price: roundNum(price, decimals),
      prevClose: roundNum(prevClose, decimals),
      open: last?.open ?? null,
      high: roundNum(regClamped.high, decimals),
      low: roundNum(regClamped.low, decimals),
      volume: last?.volume ?? null,
      marketTimeUtc: marketTime,
      availableAtUtc: marketTime
    },
    extQuote: null,
    fullCandles
  };
}

async function fetchYahooExtendedQuote(symbol, regularPrice, regularMarketTimeIso, decimals = 2, needIntraday = false, filterEtHours = false) {
  if (!regularMarketTimeIso || !(regularPrice > 0)) return null;
  const regSec = Math.floor(Date.parse(regularMarketTimeIso) / 1000);
  if (!Number.isFinite(regSec) || regSec <= 0) return null;
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=2d&interval=5m&includePrePost=true`;
    const data = await fetchJson(url, 7000);
    const result = data?.chart?.result?.[0];
    const ts = result?.timestamp || [];
    const qObj = result?.indicators?.quote?.[0] || {};
    const opens = qObj.open || [], highs = qObj.high || [], lows = qObj.low || [], closes = qObj.close || [], vols = qObj.volume || [];
    const regPeriod = result?.meta?.currentTradingPeriod?.regular;
    const regStart = regPeriod?.start || 0;
    const regEnd = regPeriod?.end || regSec;

    // Extract latest trading session's 5m OHLCV tuples: [unixSec, o, h, l, c, v]
    const intraday = [];
    if (needIntraday && ts.length) {
      const regBars = [];
      for (let i = 0; i < ts.length; i += 1) {
        const c = closes[i];
        if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
        if (filterEtHours) {
          // Filter U.S. equities strictly to regular session hours (9:30–16:00 ET)
          const etParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ts[i] * 1000));
          const etMins = (Number(etParts.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 + Number(etParts.find((p) => p.type === 'minute')?.value || 0);
          if (etMins < 570 || etMins > 965) continue;
        }
        const o = Number.isFinite(opens[i]) && opens[i] > 0 ? opens[i] : c;
        const h = Number.isFinite(highs[i]) && highs[i] > 0 ? highs[i] : Math.max(o, c);
        const l = Number.isFinite(lows[i]) && lows[i] > 0 ? lows[i] : Math.min(o, c);
        const v = Number.isFinite(vols[i]) && vols[i] > 0 ? Math.round(vols[i]) : 0;
        regBars.push([ts[i], roundNum(o, decimals), roundNum(h, decimals), roundNum(l, decimals), roundNum(c, decimals), v]);
      }
      if (regBars.length) {
        const lastDay = new Date(regBars[regBars.length - 1][0] * 1000).toISOString().slice(0, 10);
        const dayBars = regBars.filter((b) => new Date(b[0] * 1000).toISOString().slice(0, 10) === lastDay);
        intraday.push(...(dayBars.length >= 6 ? dayBars : regBars.slice(-96)));
      }
    }

    let lastExtPrice = null, lastExtTs = 0;
    for (let i = ts.length - 1; i >= 0; i -= 1) {
      if (typeof closes[i] === 'number' && Number.isFinite(closes[i]) && closes[i] > 0 && ts[i] > regSec + 60) {
        lastExtPrice = closes[i]; lastExtTs = ts[i]; break;
      }
    }
    const out = {};
    if (intraday.length) out.intraday = intraday;
    if (lastExtPrice !== null) {
      const extPrice = roundNum(lastExtPrice, decimals);
      const extChange = roundNum(extPrice - regularPrice, decimals);
      const extChangePct = roundNum(((extPrice - regularPrice) / regularPrice) * 100, 2);
      const etParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(lastExtTs * 1000));
      const etMins = (Number(etParts.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 + Number(etParts.find((p) => p.type === 'minute')?.value || 0);
      const extLabel = etMins >= 240 && etMins < 570 ? 'Pre-Mkt' : 'After-Hrs';
      const timeUtc = new Date(lastExtTs * 1000).toISOString();
      Object.assign(out, {
        extPrice, extChange, extChangePct, extLabel, extTime: timeUtc,
        extQuote: { price: extPrice, change: extChange, changePct: extChangePct, label: extLabel, timeUtc }
      });
    }
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}

async function fetchYahooIntraday5m(symbol, decimals = 2) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=5m`;
    const data = await fetchJson(url, 7000);
    const result = data?.chart?.result?.[0];
    const ts = result?.timestamp || [];
    const qObj = result?.indicators?.quote?.[0] || {};
    const opens = qObj.open || [], highs = qObj.high || [], lows = qObj.low || [], closes = qObj.close || [], vols = qObj.volume || [];
    const bars = [];
    for (let i = 0; i < ts.length; i += 1) {
      const c = closes[i];
      if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
      const o = Number.isFinite(opens[i]) && opens[i] > 0 ? opens[i] : c;
      const h = Number.isFinite(highs[i]) && highs[i] > 0 ? highs[i] : Math.max(o, c);
      const l = Number.isFinite(lows[i]) && lows[i] > 0 ? lows[i] : Math.min(o, c);
      const v = Number.isFinite(vols[i]) && vols[i] > 0 ? Math.round(vols[i]) : 0;
      bars.push([ts[i], roundNum(o, decimals), roundNum(h, decimals), roundNum(l, decimals), roundNum(c, decimals), v]);
    }
    if (!bars.length) return [];
    const lastDay = new Date(bars[bars.length - 1][0] * 1000).toISOString().slice(0, 10);
    const dayBars = bars.filter((b) => new Date(b[0] * 1000).toISOString().slice(0, 10) === lastDay);
    return dayBars.length >= 6 ? dayBars : bars.slice(-96);
  } catch { return []; }
}

async function fetchYahooIntraday1m(symbol, decimals = 2, filterEtHours = false) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1m`;
    const data = await fetchJson(url, 7000);
    const result = data?.chart?.result?.[0];
    const ts = result?.timestamp || [];
    const qObj = result?.indicators?.quote?.[0] || {};
    const opens = qObj.open || [], highs = qObj.high || [], lows = qObj.low || [], closes = qObj.close || [], vols = qObj.volume || [];
    const bars = [];
    for (let i = 0; i < ts.length; i += 1) {
      const c = closes[i];
      if (typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
      if (filterEtHours) {
        const etParts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ts[i] * 1000));
        const etMins = (Number(etParts.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 + Number(etParts.find((p) => p.type === 'minute')?.value || 0);
        if (etMins < 570 || etMins > 965) continue;
      }
      const o = Number.isFinite(opens[i]) && opens[i] > 0 ? opens[i] : c;
      const h = Number.isFinite(highs[i]) && highs[i] > 0 ? highs[i] : Math.max(o, c);
      const l = Number.isFinite(lows[i]) && lows[i] > 0 ? lows[i] : Math.min(o, c);
      const v = Number.isFinite(vols[i]) && vols[i] > 0 ? Math.round(vols[i]) : 0;
      bars.push([ts[i], roundNum(o, decimals), roundNum(h, decimals), roundNum(l, decimals), roundNum(c, decimals), v]);
    }
    return bars;
  } catch { return []; }
}

async function fetchYahooBatch(items, calendar, decimalsFn = () => 2, includeExtended = false) {
  const out = {};
  const results = await Promise.allSettled(
    items.map(async (item) => {
      const dec = decimalsFn(item.key);
      const q = await fetchYahooChart5Y(item.symbol, calendar, dec);
      let extra = null;
      const isTradeable = !item.isIndex && item.assetClass !== 'rate' && item.assetClass !== 'fx';
      if (includeExtended && isTradeable && q?.price != null) {
        const [ext, i1m] = await Promise.all([
          fetchYahooExtendedQuote(item.symbol, q.price, q.marketTime, dec, true, calendar === 'XNYS'),
          calendar === 'XNYS' ? fetchYahooIntraday1m(item.symbol, dec, true) : Promise.resolve([])
        ]);
        extra = { ...(ext || {}), ...(i1m.length ? { intraday1m: i1m } : {}) };
      } else if (isTradeable && q?.price != null) {
        const [intraday, i1m] = await Promise.all([
          fetchYahooIntraday5m(item.symbol, dec),
          calendar === 'XNSE' ? fetchYahooIntraday1m(item.symbol, dec, false) : Promise.resolve([])
        ]);
        extra = { ...(intraday.length ? { intraday } : {}), ...(i1m.length ? { intraday1m: i1m } : {}) };
      }
      return { item, quote: extra ? { ...q, ...extra } : q };
    })
  );
  for (const r of results) {
    if (r.status === 'fulfilled') {
      out[r.value.item.key] = { ...r.value.quote, metaCfg: r.value.item, isIndex: Boolean(r.value.item.isIndex) };
    } else {
      console.warn(`[warn] Yahoo fetch failed: ${r.reason?.message || r.reason}`);
    }
  }
  if (out.SENSEXIETF && out.SENSEXIETF.fullCandles.length < 30 && out.SENSEX?.fullCandles?.length >= 30 && out.SENSEX.price) {
    const ratio = out.SENSEXIETF.price / out.SENSEX.price;
    out.SENSEXIETF.fullCandles = out.SENSEX.fullCandles.map((c) => ({
      ...c, open: roundNum(c.open * ratio, 2), high: roundNum(c.high * ratio, 2), low: roundNum(c.low * ratio, 2), close: roundNum(c.close * ratio, 2), adjClose: roundNum(c.adjClose * ratio, 2)
    }));
  }
  return out;
}

async function fetchFredSeriesLatest(id) {
  try {
    const txt = await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`, 10000);
    const lines = txt.split(/\r?\n/).filter((l) => l && !l.startsWith('observation_date'));
    const valid = [];
    for (let i = lines.length - 1; i >= 0 && valid.length < 260; i -= 1) {
      const [date, valStr] = lines[i].split(',');
      if (!valStr || valStr === '.') continue;
      const v = Number(valStr);
      if (Number.isFinite(v)) valid.push({ date, value: v });
    }
    if (!valid.length) return null;
    const latest = valid[0];
    const prev = valid[1] || null;
    return {
      id,
      date: latest.date,
      value: roundNum(latest.value, 3),
      prevValue: prev ? roundNum(prev.value, 3) : null,
      changeBps: prev ? roundNum((latest.value - prev.value) * 100, 1) : null,
      history: valid.reverse()
    };
  } catch (e) {
    console.warn(`[warn] FRED ${id} failed: ${e.message}`);
    return null;
  }
}

async function fetchDeribitDvol(currency) {
  try {
    const end = Date.now();
    const start = end - 370 * 86400000;
    const url = `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=${currency}&resolution=86400&start_timestamp=${start}&end_timestamp=${end}`;
    const j = await fetchJson(url, 10000);
    const rows = Array.isArray(j?.result?.data) ? j.result.data : [];
    if (!rows.length) return null;
    const histDec = rows.map((r) => r[4] / 100).filter((v) => Number.isFinite(v) && v > 0);
    return {
      latestPct: roundNum(rows[rows.length - 1][4], 2),
      latestDec: rows[rows.length - 1][4] / 100,
      historyDec: histDec.slice(-252)
    };
  } catch (e) {
    console.warn(`[warn] Deribit DVOL ${currency} failed: ${e.message}`);
    return null;
  }
}

async function fetchDeribitPerp(currency) {
  try {
    const j = await fetchJson(`https://www.deribit.com/api/v2/public/ticker?instrument_name=${currency}-PERPETUAL`, 7000);
    const r = j?.result;
    if (!r) return null;
    return {
      fundingRate: Number.isFinite(r.current_funding) ? r.current_funding : null,
      openInterestUsd: Number.isFinite(r.open_interest) ? r.open_interest : null,
      markPrice: Number.isFinite(r.mark_price) ? r.mark_price : null,
      indexPrice: Number.isFinite(r.index_price) ? r.index_price : null,
      perpBasis: (Number.isFinite(r.mark_price) && Number.isFinite(r.index_price) && r.index_price > 0)
        ? roundNum((r.mark_price - r.index_price) / r.index_price, 6)
        : null
    };
  } catch { return null; }
}

async function fetchCrypto() {
  const result = { assets: {}, fearGreed: null, dvol: {}, perp: {}, global: null };
  try {
    const ids = CRYPTO_COINS.map((c) => c.id).join(',');
    const cg = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`);
    for (const coin of CRYPTO_COINS) {
      const row = cg[coin.id];
      if (row && typeof row.usd === 'number') {
        const decimals = row.usd >= 100 ? 2 : row.usd >= 1 ? 3 : 4;
        result.assets[coin.key] = {
          id: coin.id, symbol: coin.yahoo, price: roundNum(row.usd, decimals),
          changePct: roundNum(row.usd_24h_change ?? 0, 2),
          marketCap: row.usd_market_cap ?? null, volume24h: row.usd_24h_vol ?? null, fullCandles: []
        };
      }
    }
  } catch (e) { console.warn(`[warn] CoinGecko spot failed: ${e.message}`); }

  const [candleSettled, btcDvol, ethDvol, btcPerp, ethPerp] = await Promise.all([
    Promise.allSettled(CRYPTO_COINS.map(async (coin) => {
      const dec = ['DOGE', 'ADA', 'XRP'].includes(coin.key) ? 4 : 2;
      const [q, intraday, intraday1m] = await Promise.all([
        fetchYahooChart5Y(coin.yahoo, '24x7', dec),
        fetchYahooIntraday5m(coin.yahoo, dec),
        fetchYahooIntraday1m(coin.yahoo, dec, false)
      ]);
      return { coin, q: { ...q, intraday, intraday1m } };
    })),
    fetchDeribitDvol('BTC'),
    fetchDeribitDvol('ETH'),
    fetchDeribitPerp('BTC'),
    fetchDeribitPerp('ETH')
  ]);
  if (btcDvol) result.dvol.BTC = btcDvol;
  if (ethDvol) result.dvol.ETH = ethDvol;
  if (btcPerp) result.perp.BTC = btcPerp;
  if (ethPerp) result.perp.ETH = ethPerp;

  for (const r of candleSettled) {
    if (r.status !== 'fulfilled') continue;
    const { coin, q } = r.value;
    if (!result.assets[coin.key]) {
      result.assets[coin.key] = {
        id: coin.id, symbol: coin.yahoo, price: q.price, changePct: q.changePct,
        dayLow: q.dayLow, dayHigh: q.dayHigh, w52Low: q.w52Low, w52High: q.w52High,
        marketTime: q.marketTime, regQuote: q.regQuote, extQuote: null, fullCandles: q.fullCandles, intraday: q.intraday || [], intraday1m: q.intraday1m || []
      };
    } else {
      const cl = metrics.clampSessionRange(result.assets[coin.key].price, q.dayLow, q.dayHigh);
      Object.assign(result.assets[coin.key], {
        dayLow: roundNum(cl.low, 4), dayHigh: roundNum(cl.high, 4), w52Low: q.w52Low, w52High: q.w52High,
        marketTime: q.marketTime, regQuote: q.regQuote, extQuote: null, fullCandles: q.fullCandles, intraday: q.intraday || [], intraday1m: q.intraday1m || []
      });
    }
  }

  try {
    const fng = await fetchJson('https://api.alternative.me/fng/?limit=1', 8000);
    const row = fng?.data?.[0];
    if (row) result.fearGreed = { value: parseInt(row.value, 10), classification: row.value_classification, timestamp: row.timestamp ? new Date(Number(row.timestamp) * 1000).toISOString() : null };
  } catch (e) { console.warn(`[warn] Crypto F&G failed: ${e.message}`); }

  try {
    const g = (await fetchJson('https://api.coingecko.com/api/v3/global', 9000))?.data;
    if (g?.total_market_cap?.usd) {
      result.global = {
        totalMarketCapUsd: Math.round(g.total_market_cap.usd),
        mcapChangePct: typeof g.market_cap_change_percentage_24h_usd === 'number' ? roundNum(g.market_cap_change_percentage_24h_usd, 2) : null,
        btcDominance: typeof g.market_cap_percentage?.btc === 'number' ? roundNum(g.market_cap_percentage.btc, 1) : null
      };
    }
  } catch (e) { console.warn(`[warn] CoinGecko global failed: ${e.message}`); }

  return result;
}

async function fetchForex() {
  const rates = {};
  let latestMs = 0;
  const settled = await Promise.allSettled(FX_CODES.map(async (code) => {
    const data = await fetchJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code + '=X')}?range=1d&interval=5m`, 8000);
    const meta = data?.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (!(typeof price === 'number' && Number.isFinite(price) && price > 0)) throw new Error('Invalid');
    return { code, price, tsMs: typeof meta.regularMarketTime === 'number' ? meta.regularMarketTime * 1000 : 0 };
  }));
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      rates[r.value.code] = roundNum(r.value.price, r.value.code === 'JPY' ? 3 : 4);
      if (r.value.tsMs > latestMs) latestMs = r.value.tsMs;
    }
  }
  if (Object.keys(rates).length === FX_CODES.length) {
    return { base: 'USD', source: 'Yahoo Finance (live)', updatedUtc: latestMs > 0 ? new Date(latestMs).toUTCString() : new Date().toUTCString(), rates };
  }
  try {
    const data = await fetchJson('https://open.er-api.com/v6/latest/USD', 8000);
    for (const c of FX_CODES) if (rates[c] === undefined && typeof data?.rates?.[c] === 'number') rates[c] = data.rates[c];
    if (Object.keys(rates).length) return { base: 'USD', source: 'Yahoo + open.er-api.com', updatedUtc: data?.time_last_update_utc || new Date().toUTCString(), rates };
  } catch { /* ignore */ }
  return Object.keys(rates).length ? { base: 'USD', source: 'Yahoo (partial)', updatedUtc: new Date().toUTCString(), rates } : null;
}

async function fetchNseFiiDii() {
  try {
    const res = await fetch('https://www.nseindia.com/api/fiidiiTradeReact', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', Referer: 'https://www.nseindia.com/' },
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    const parseNum = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
    const fii = rows.find((r) => /fii|fpi/i.test(String(r?.category || '')));
    const dii = rows.find((r) => /dii/i.test(String(r?.category || '')));
    return { date: fii?.date || dii?.date || null, fiiNetCr: parseNum(fii?.netValue), diiNetCr: parseNum(dii?.netValue) };
  } catch { return null; }
}

// ---------- RSS NEWS & ASTRO HELPERS (preserved from v1) ----------
function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&nbsp;/gi, ' ').replace(/&ndash;/gi, '–').replace(/&mdash;/gi, '—')
    .replace(/&rsquo;/gi, '’').replace(/&lsquo;/gi, '‘').replace(/&rdquo;/gi, '”').replace(/&ldquo;/gi, '“')
    .replace(/&hellip;/gi, '...').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function isEnglishText(str = '') { return !/[\u0400-\u04FF\u0600-\u06FF\u0900-\u0D7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(str); }
function relativeTimeLabel(pubDateStr) {
  const ts = Date.parse(pubDateStr || '');
  if (Number.isNaN(ts)) return 'Today';
  const dm = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (dm < 60) return `${dm}m ago`;
  const dh = Math.round(dm / 60);
  return dh < 24 ? `${dh}h ago` : `${Math.round(dh / 24)}d ago`;
}
function parseRssItems(xmlText, cat, defaultTag, limit = 8) {
  const items = [];
  for (const raw of (xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [])) {
    if (items.length >= limit) break;
    const title = decodeXmlEntities(raw.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    if (!title || !isEnglishText(title)) continue;
    const tag = (decodeXmlEntities(raw.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '').toUpperCase() || defaultTag).slice(0, 22);
    const pubDecoded = decodeXmlEntities(raw.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '');
    const pubTs = Date.parse(pubDecoded) || 0;
    const relTime = relativeTimeLabel(pubDecoded);
    let summary = decodeXmlEntities(raw.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '');
    const hasRealSummary = Boolean(summary && summary !== title && isEnglishText(summary));
    if (!hasRealSummary) summary = `${tag} • ${relTime}`;
    else if (summary.length > 175) summary = `${summary.slice(0, 172).trim()}...`;
    const link = decodeXmlEntities(raw.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] || raw.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1] || '');
    items.push({ cat, tag, title, summary, hasRealSummary, time: relTime, link, pubTs });
  }
  return items;
}

async function fetchNews() {
  const groups = {
    world: { cat: 'WORLD', feeds: [['BBC WORLD', 'https://feeds.bbci.co.uk/news/world/rss.xml'], ['NPR WORLD', 'https://feeds.npr.org/1004/rss.xml'], ['AL JAZEERA', 'https://www.aljazeera.com/xml/rss/all.xml']] },
    us: { cat: 'US', feeds: [['CNBC MARKETS', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664'], ['CNBC ECONOMY', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258'], ['NPR US', 'https://feeds.npr.org/1003/rss.xml']] },
    india: { cat: 'INDIA', feeds: [['ET MARKETS', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms'], ['LIVEMINT', 'https://www.livemint.com/rss/markets'], ['THE HINDU', 'https://www.thehindu.com/news/national/feeder/default.rss']] },
    stem: { cat: 'STEM', feeds: [['MIT RESEARCH', 'https://news.mit.edu/rss/research'], ['NASA', 'https://www.nasa.gov/rss/dyn/breaking_news.rss'], ['ARS SCIENCE', 'https://feeds.arstechnica.com/arstechnica/science']] }
  };
  const buckets = { world: [], us: [], india: [], stem: [] };
  await Promise.all(Object.entries(groups).map(async ([k, g]) => {
    const pool = [];
    for (const [tag, url] of g.feeds) {
      try { pool.push(...parseRssItems(await fetchText(url, 9000), g.cat, tag, 10)); }
      catch (e) { console.warn(`[warn] RSS failed (${tag}): ${e.message}`); }
    }
    const dedup = metrics.deduplicateNews(pool.sort((a, b) => (b.pubTs || 0) - (a.pubTs || 0)), 0.45);
    buckets[k] = dedup.slice(0, 4).map(({ pubTs, hasRealSummary, ...rest }) => rest);
  }));
  return buckets;
}

const DRIVER_MACRO_RE = /\b(fomc|fed|federal reserve|powell|rate cut|rate hike|raises? rates?|cuts? rates?|interest rate|cpi|pce|ppi|inflation|nonfarm|payroll|jobs report|jobless|unemployment|gdp|treasury|yield|bond|tariff|recession|rbi|mpc|repo rate|opec|brent|wti|crude|oil|gold|silver|copper|natural gas|gas prices?|lng|energy|etf|inflow|outflow|sec|sebi|bps|basis points|dxy|dollar|rupee|inr|yen|boj|ecb|nasdaq|s&p 500|dow jones|wall street|stocks?|equities|nifty|sensex|fii|dii|earnings|eps|guidance|revenue|profit|buyback|dividend|merger|acquisition|m&a|bitcoin|btc|ethereum|eth|crypto|coinbase|binance|stablecoin|volatility|vix|hormuz|iran|sanctions|bankrupt\w*|hack\w*|chip\w*|semiconductor|billion)\b/gi;
const DRIVER_HIGH_IMPACT_RE = /\b(fomc|fed minutes|federal reserve|powell|rate cut|rate hike|interest rate|cpi|pce|ppi|core inflation|nonfarm|payrolls?|jobs report|jobless claims|unemployment|treasury yields?|bond selloff|bond yields?|tariff|recession|rbi|mpc|repo rate|opec\+?|hormuz|oil production|crude oil|brent|wti|gas prices?|gold|silver|copper|etf|inflows?|outflows?|sec|sebi|court ruling|hack\w*|halts? operations|bankrupt\w*|beats? on earnings|earnings beat|miss\w* estimates|guidance|stocks seesaw|stocks slide|stocks rally|stocks drop|stocks jump|s&p 500|nasdaq|dow jones|nifty|sensex|rupee|fii|dii|boj|ecb|live updates)\b/gi;
const DRIVER_MARKET_FOCUS_RE = {
  us: /\b(fed|fomc|powell|fed minutes|cpi|pce|ppi|inflation|payroll|jobs|jobless|treasury|yield|bond|s&p|nasdaq|dow|wall street|stocks?|equities|earnings|guidance|revenue|tariff|recession|vix|dollar|dxy|billion|chip\w*|semiconductor|ai)\b/gi,
  india: /\b(rbi|mpc|repo|sebi|nifty|sensex|rupee|inr|india|indian|fii|dii|bond|yield|fed|gold|silver|crude|tariff|gdp|inflation)\b/gi,
  crypto: /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|coinbase|binance|etf|inflow|outflow|sec|cftc|stablecoin|hack|stolen|halts?|reserve|treasury|yield|fed|court ruling)\b/gi,
  commodities: /\b(oil|crude|brent|wti|opec|gas|lng|energy|power grid|hormuz|tanker|iran|saudi|houthi|russia|ukraine|gold|silver|copper|iron ore|steel|metals?|wheat|corn|coffee|commodity|commodities|bpd)\b/gi
};
const DRIVER_IMPORTANT_EVENT_RE = {
  us: /\b(fomc|fed\b|federal reserve|powell|fed minutes|cpi|pce|ppi|core inflation|nonfarm|payrolls?|jobs report|jobless claims|unemployment|treasury yields?|bond yields?|stock futures|s&p 500|nasdaq|dow jones|wall street|tariffs?|recession|rate cut|rate hike|interest rate|gdp|earnings)\b/gi,
  india: /\b(rbi|mpc|repo rate|sebi|fomc|fed minutes|fed\b|nifty|sensex|rupee|india'?s \d+-year bond|bond yield|fii|dii|tariff|gdp|cpi|inflation|crude|oil prices?)\b/gi,
  crypto: /\b(bitcoin|btc|ethereum|eth|etf|inflows?|outflows?|sec|cftc|fomc|fed minutes|fed\b|rate hike|rate cut|hack|stolen|liquidat\w*|stablecoin|reserve|treasury yield)\b/gi,
  commodities: /\b(opec\+?|hormuz|oil tankers?|crude|brent|wti|oil production|oil prices?|houthi|saudi|iran|sanctions|tariff|gas prices?|lng|natural gas|gold|silver|copper|supply|inventory|inventories)\b/gi
};
const DRIVER_CRYPTO_ONLY_RE = /\b(crypto|bitcoin|btc|ethereum|eth|solana|binance|coinbase|defi|nft|altcoin)\b/i;
const DRIVER_LOW_SIGNAL_RE = /\b(in six charts|what awaits .* in 20\d\d|boldest .* predictions|year in .* 20\d\d|newsletter|opinion|commentary|roundup|wrap-up|check \d+ carat|what investors should know)\b/i;
const DRIVER_JUNK_RE = /\b(401\(k\)|retirement|retire\b|tax-loss harvesting|medicare|mutual funds?|financial adviser|forever home|life savings|credit card|mortgage tips|keeps me awake|buy or sell\?|personal finance|millionaire|shoppers|black friday|celebrity|horoscope|movie|football|cricket|air miles|frequent flyer|flights? for my|my partner|partner and me|my husband|my wife|work less|vacation|travel tips|free money|side hustle|student loan|wedding|divorce|renting|social security|budgeting|savings account|dating|parenting|credit score|gift guide|holiday shopping|who['’]s right|advice column|\bdear [a-z]+|here['’]s how to|\bquiz\b|podcast|newsletter|here['’]s what happened in crypto today|prediction markets?|top \d+ stocks?|stocks? to buy|stock picks?|top buys?|stop-?loss|check target|multibagger|penny stocks?|my top play|i['’]m buying .* stock|social media.*children|open or closed|markets? holiday|trading hours)\b/i;

function scoreMarketDriver(item, market) {
  const title = item.title || '';
  const summary = item.summary || '';
  const txt = `${title} ${summary}`;
  if (DRIVER_JUNK_RE.test(txt)) return -100;

  const titleMacro = title.match(DRIVER_MACRO_RE);
  const fullMacro = txt.match(DRIVER_MACRO_RE);
  const titleHigh = title.match(DRIVER_HIGH_IMPACT_RE);
  const fullHigh = txt.match(DRIVER_HIGH_IMPACT_RE);
  const focusRe = DRIVER_MARKET_FOCUS_RE[market];
  const titleFocus = focusRe ? title.match(focusRe) : null;

  const uniqMacroTitle = titleMacro ? new Set(titleMacro.map((m) => m.toLowerCase())).size : 0;
  const uniqMacroFull = fullMacro ? new Set(fullMacro.map((m) => m.toLowerCase())).size : 0;
  const uniqHighTitle = titleHigh ? new Set(titleHigh.map((m) => m.toLowerCase())).size : 0;
  const uniqHighFull = fullHigh ? new Set(fullHigh.map((m) => m.toLowerCase())).size : 0;
  const uniqFocusTitle = titleFocus ? new Set(titleFocus.map((m) => m.toLowerCase())).size : 0;

  // Hard penalty for items with zero market/macro signal
  if (uniqMacroFull === 0 && uniqHighFull === 0) return -50;
  // Require at least one market-specific signal in commodities & crypto titles/bodies
  if (market === 'commodities' && uniqFocusTitle === 0 && !(focusRe && focusRe.test(txt))) return -30;
  if (market === 'crypto' && uniqFocusTitle === 0 && !(focusRe && focusRe.test(txt))) return -30;

  // Keep crypto-specific stories in Crypto tab, not dominating U.S. equity/macro rail
  if (market === 'us' && DRIVER_CRYPTO_ONLY_RE.test(title)) return -25;

  const ageHrs = item.pubTs ? Math.max(0, (Date.now() - item.pubTs) / 3600000) : 48;
  const stalePenalty = ageHrs > 72 ? 35 : ageHrs > 48 ? 14 : 0;
  const freshnessPenalty = Math.min(18, ageHrs * 0.25) + stalePenalty;
  const lowSignalPenalty = DRIVER_LOW_SIGNAL_RE.test(title) ? -8 : 0;
  const summaryScore = item.hasRealSummary ? 2 : -4;
  const impRe = DRIVER_IMPORTANT_EVENT_RE[market];
  const impMatches = impRe ? title.match(impRe) : null;
  const impUniq = impMatches ? new Set(impMatches.map((m) => m.toLowerCase())).size : 0;
  const importantBoost = Math.min(24, impUniq * 12);

  return (
    uniqHighTitle * 8 +
    (uniqHighFull - uniqHighTitle) * 3 +
    uniqMacroTitle * 4 +
    (uniqMacroFull - uniqMacroTitle) * 1.5 +
    uniqFocusTitle * 5 +
    importantBoost +
    summaryScore +
    lowSignalPenalty -
    freshnessPenalty
  );
}

async function fetchMarketDrivers() {
  const sources = {
    us: [
      ['CNBC TOP', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114'],
      ['CNBC ECONOMY', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258'],
      ['CNBC MARKETS', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664'],
      ['CNBC EARNINGS', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135'],
      ['CNBC TECH', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910']
    ],
    india: [
      ['LIVEMINT', 'https://www.livemint.com/rss/markets'],
      ['ET MARKETS', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms']
    ],
    crypto: [
      ['THE BLOCK', 'https://www.theblock.co/rss.xml'],
      ['COINTELEGRAPH', 'https://cointelegraph.com/rss']
    ],
    commodities: [
      ['OILPRICE', 'https://oilprice.com/rss/main'],
      ['CNBC ENERGY', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19836768'],
      ['CNBC MARKETS', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664']
    ]
  };
  const out = {};
  await Promise.all(Object.entries(sources).map(async ([k, feeds]) => {
    const pool = [];
    for (const [tag, url] of feeds) {
      try { pool.push(...parseRssItems(await fetchText(url, 9000), k.toUpperCase(), tag, 15)); }
      catch (e) { console.warn(`[warn] Driver RSS failed (${k}/${tag}): ${e.message}`); }
    }
    const clean = pool
      .map((item) => ({ item, score: scoreMarketDriver(item, k) }))
      .filter(({ score }) => score > -20);
    const strong = clean.filter(({ score }) => score > 0);
    const ranked = (strong.length >= 5 ? strong : clean.length ? clean : pool.map((item) => ({ item, score: -50 })))
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item);
    const dedup = metrics.deduplicateNews(ranked, 0.45);
    out[k] = dedup.slice(0, 5).map((p) => {
      const delta = metrics.extractDriverDelta(`${p.title} ${p.summary}`);
      return { title: p.title, summary: p.summary, link: p.link, time: p.time, pubTs: p.pubTs, delta };
    });
  }));
  return out;
}

const ASTRO_SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const getIstYmd = (off = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + off * 86400000));
const stripClean = (raw = '') => decodeXmlEntities(raw.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' '));
function sanitizeAstroText(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .replace(/ganeshaspeaks(\.com)?/gi, '')
    .replace(/([.!?])([A-Z])/g, '$1 $2');
  s = s.replace(/Only Ganesha,\s*and he[’']s smiling an impish grin!/gi, 'Only time will tell!');
  s = s.replace(/,?\s*and Ganesha gives a pat on your back for that\./gi, ' — you have earned it.');
  s = s.replace(/The Grace of Ganesha/gi, 'Good fortune');
  s = s.replace(/,?\s*as per Ganesha[’']s view/gi, '');
  s = s.replace(/(^|[.!?]\s+)According to Ganesha,\s*/gi, '$1');
  s = s.replace(/(^|[.!?]\s+)So,\s*Ganesha hopes you are prepared\./gi, '$1Be prepared.');
  s = s.replace(/(^|[.!?]\s+)Ganesha says to\s+/gi, '$1');
  s = s.replace(/\bGanesha\s+warns\s+you\s+against\s+/gi, 'Avoid ');
  s = s.replace(/\bGanesha\s+(?:advises|advices)\s+you\s+against\s+/gi, 'Be wary of ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests)\s*,?\s*you\s+not\s+to\s+/gi, 'Do not ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests|wants)\s*,?\s*(?:that\s+)?you\s+to\s+/gi, '');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests|insists)\s*,?\s*that\s+you\s+(must|should)\s+/gi, 'You $1 ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|suggests)\s*,?\s*that\s+you\s+/gi, 'You should ');
  s = s.replace(/\bGanesha\s+(?:advises|advices|wants)\s+you\s+(?=be\b|remain\b|try\b|avoid\b|keep\b)/gi, '');
  s = s.replace(/\bGanesha\s+does\s+not\s+foresee\s+you\s+facing\s+/gi, 'You are unlikely to face ');
  s = s.replace(/\bGanesha\s+does\s+not\s+foresee\s+/gi, 'Do not expect ');
  s = s.replace(/\bGanesha\s+finds\s+you\s+/gi, 'You may feel ');
  s = s.replace(/\bGanesha\s+finds\s+this\s+/gi, 'This ');
  s = s.replace(/\bGanesha\s+finds\s+your\s+/gi, 'Your ');
  s = s.replace(/\bGanesha\s+foresees\s+the\s+day\s+as\s+/gi, 'The day looks like ');
  s = s.replace(/\bGanesha\s+(?:also\s+|strongly\s+)?(?:says|feels|foresees|predicts|foretells|assures|hopes|finds|observes|tips|warns)\s*,?\s*(?:that\s+)?/gi, '');
  s = s.replace(/,?\s*(?:says|feels|tips|foresees|warns|suggests|observes|advises|advices|predicts|assures|foretells|insists)\s+Ganesha(?=[.,!?;:\s]|$)/gi, '');
  s = s.replace(/\bGanesha[’']?s?\b/gi, '');
  s = s
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/,\s*([.!?])/g, '$1')
    .replace(/\.\s*\./g, '.')
    .replace(/,\s+because\b/gi, ' because')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s.replace(/(^|[.!?]\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase());
}

function parseGaneshaHtml(html, targetDate) {
  const clean = html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ');
  const text = stripClean(clean);
  const luckyNumM = clean.match(/Lucky\s*Number[\s\S]{0,120}?<span[^>]*>\s*(\d{1,2})\s*<\/span>/i) || text.match(/Lucky\s*Number\s*[:\-]?\s*(\d{1,2})/i);
  const luckyColM = clean.match(/Lucky\s*Colou?r[\s\S]{0,120}?<span[^>]*>\s*([^<]{1,32}?)\s*<\/span>/i);
  const mainM = clean.match(/<div[^>]*class="[^"]*horoscope-description[^"]*"[^>]*>[\s\S]*?<\/div>\s*([\s\S]*?)(?=<div[^>]*class="[^"]*(?:horoscope-strip|lucky-color-number|daily-horoscopes-by-areas-of-life-block)[^"]*")/i);
  const overall = mainM ? stripClean(mainM[1]) : null;
  const area = {};
  for (const m of clean.matchAll(/<div[^>]*class="[^"]*area-list-heading[^"]*"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const h = stripClean(m[1]).toLowerCase(), b = stripClean(m[2]);
    if (b.length < 20) continue;
    if (/love|relationship/.test(h)) area.relationships = b;
    else if (/health|well/.test(h)) area.health = b;
    else if (/money|finance/.test(h)) area.finance = b;
    else if (/career|work|business/.test(h)) area.career = b;
  }
  if (!overall && !area.career && !area.finance) return null;
  const base = overall || area.career || area.finance;
  return {
    source: '', date: targetDate, stale: false, fetchedAt: new Date().toISOString(),
    luckyNumber: luckyNumM ? parseInt(luckyNumM[1], 10) : null,
    luckyColor: luckyColM ? stripClean(luckyColM[1]) || null : null,
    overall: sanitizeAstroText(base),
    career: sanitizeAstroText(area.career || base),
    finance: sanitizeAstroText(area.finance || base),
    relationships: sanitizeAstroText(area.relationships || base),
    health: sanitizeAstroText(area.health || base)
  };
}
async function fetchAllAstro() {
  const astro = {};
  for (const slug of ASTRO_SIGNS) {
    const fetchDay = async (isToday) => {
      try {
        const { text } = await fetchTextWithRetry(`https://www.ganeshaspeaks.com/horoscopes/${isToday ? 'daily-horoscope' : 'tomorrow-horoscope'}/${slug}/`, 2, 10000);
        return parseGaneshaHtml(text, getIstYmd(isToday ? 0 : 1));
      } catch { return null; }
    };
    const [today, tomorrow] = await Promise.all([fetchDay(true), fetchDay(false)]);
    astro[slug] = { today, tomorrow };
  }
  return astro;
}

// ---------- ENRICH ASSET MAP WITH FULL V2 QUANT METRICS ----------
function enrichAssetMap(assetMap, market, opts) {
  const {
    ivLookup = {}, ivHistoryLookup = {}, benchLookup = {}, harModels = {},
    rfAnnual = 0, baseRate1d = [1 / 3, 1 / 3, 1 / 3], dir1dSkillActive = false,
    marketDriversList = [], newsSentiment = 0, decimalsFn = () => 2
  } = opts || {};

  const currency = market === 'india' ? '₹' : '$';
  const isCrypto = market === 'crypto';
  const out = {};

  for (const [key, q] of Object.entries(assetMap || {})) {
    if (!q || !Number.isFinite(q.price)) { out[key] = q; continue; }
    const dec = decimalsFn(key, q);
    const full = Array.isArray(q.fullCandles) ? q.fullCandles : [];
    const cfg = q.metaCfg || {};
    const assetClass = cfg.assetClass || (isCrypto ? 'crypto_spot' : (market === 'india' ? 'india_equity' : (market === 'commodities' ? 'commodity_future' : 'us_equity')));
    const A = metrics.annualizationForClass(assetClass);

    // Direct IV ONLY when asset has its own mapped IV source (never copy ^VIX to single stocks!)
    const directIvKey = isCrypto ? (['BTC', 'ETH'].includes(key) ? `DVOL_${key}` : null) : cfg.directIvKey;
    const directIvDec = directIvKey && Number.isFinite(ivLookup[directIvKey]) ? ivLookup[directIvKey] : null;
    const ivHist = directIvKey && Array.isArray(ivHistoryLookup[directIvKey]) ? ivHistoryLookup[directIvKey] : [];

    // Factor beta vs benchmark (for single stocks / ETFs without direct IV)
    const benchKey = isCrypto ? (key === 'BTC' ? null : 'BTC') : cfg.bench;
    const benchCandles = benchKey ? benchLookup[benchKey] : null;
    const factorBeta = benchCandles ? metrics.computeFactorBeta(full, benchCandles, { windowDays: 63, annualizationDays: A }) : null;
    const benchIvKey = market === 'india' ? 'INDIAVIX' : (market === 'us' ? 'VIX' : (benchKey === 'BTC' ? 'DVOL_BTC' : null));
    const benchmarkIvDec = (!directIvDec && benchIvKey && Number.isFinite(ivLookup[benchIvKey])) ? ivLookup[benchIvKey] : null;

    const computed = metrics.computeAssetMetrics({
      market,
      assetClass,
      symbol: q.symbol || key,
      regSpot: q.price,
      sessionLow: q.dayLow,
      sessionHigh: q.dayHigh,
      candles: full,
      directIv: directIvDec,
      harModel: key === 'SPY' ? harModels.harRv5Spy : null,
      benchmarkIv: benchmarkIvDec,
      beta: factorBeta ? factorBeta.beta : null,
      sigmaIdio: factorBeta ? factorBeta.sigmaIdio : null,
      rfAnnual,
      baseRate: baseRate1d,
      dirModel: { skillActive: dir1dSkillActive, baseRate: baseRate1d },
      currency,
      decimals: dec,
      isCrypto
    });

    // Volatility diagnostics (VRP, Term Structure, IV Rank / Pct / robust z)
    const yz20 = metrics.realizedVolYangZhang(full, 20, A);
    const rv20Hist = [];
    if (full.length >= 45) {
      for (let i = Math.max(21, full.length - 252); i < full.length; i += 1) {
        const rv = metrics.realizedVolYangZhang(full.slice(Math.max(0, i - 21), i + 1), 20, A);
        if (rv) rv20Hist.push(rv);
      }
    }
    const volDiag = metrics.computeVolDiagnostics({
      iv: directIvDec ?? (computed.vol ? computed.vol.sigmaAnn : null),
      rv20: yz20,
      rvForecast: computed.vol ? computed.vol.sigmaAnn : null,
      ivHistory: ivHist.length >= 20 ? ivHist : rv20Hist,
      vix9d: market === 'us' && key === 'SPY' ? ivLookup.VIX9D : null,
      vix: market === 'us' && key === 'SPY' ? ivLookup.VIX : null,
      vix3m: market === 'us' && key === 'SPY' ? ivLookup.VIX3M : null
    });

    // Save full 5Y daily OHLCV history compactly (no redundant time/flag fields)
    const compactCandles = full.slice(-1300).map((c) => {
      const o = { date: c.date, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume };
      if (c.adjClose != null && c.adjClose !== c.close) o.adjClose = c.adjClose;
      return o;
    });

    // Compact summary of tech & bands (avoid sending giant histogram arrays)
    const techSummary = computed.tech ? { ...computed.tech } : null;
    if (techSummary && techSummary.profile) {
      techSummary.profile = { mode: techSummary.profile.mode, coverage: roundNum(techSummary.profile.coverage, 3), bins: techSummary.profile.bins, distToPocAtr: roundNum(techSummary.profile.distToPocAtr, 2) };
    }
    const roundBand = (b) => b ? {
      horizonDays: b.horizonDays, method: b.method, sigmaH: roundNum(b.sigmaH, 5), muH: roundNum(b.muH, 5),
      low95: roundNum(b.low95, dec), low68: roundNum(b.low68, dec), low50: roundNum(b.low50, dec),
      mid50: roundNum(b.mid50, dec), high50: roundNum(b.high50, dec), high68: roundNum(b.high68, dec), high95: roundNum(b.high95, dec),
      var95: roundNum(b.var95, dec), var99: roundNum(b.var99, dec),
      var95Pct: roundNum(b.var95Pct, 5), var99Pct: roundNum(b.var99Pct, 5),
      es95Pct: roundNum(b.es95Pct, 5), es99Pct: roundNum(b.es99Pct, 5),
      nu: Number.isFinite(b.nu) ? roundNum(b.nu, 2) : null
    } : null;

    const newsDrivers = Array.isArray(marketDriversList) && marketDriversList.length
      ? marketDriversList.slice(0, 5).map(({ pubTs, ...d }) => d)
      : computed.drivers.map((txt, i) => ({ title: ['Volatility & Pricing', 'Dispersion & Risk', 'Regime Skill Gate'][i] || 'Metric', summary: txt }));

    const { fullCandles, metaCfg, ...rest } = q;
    out[key] = {
      ...rest,
      assetClass,
      dayLow: computed.sessionLow,
      dayHigh: computed.sessionHigh,
      regimeType: computed.regimeType,
      regimeProbs: computed.regimeProbabilities.regimeProbs,
      regimeProbabilities: computed.regimeProbabilities,
      support: computed.support,
      resistance: computed.resistance,
      vol: computed.vol,
      volDiagnostics: {
        vrp: roundNum(volDiag.vrp, 6),
        volSpread: roundNum(volDiag.volSpread, 5),
        ts1: roundNum(volDiag.ts1, 3),
        ts2: roundNum(volDiag.ts2, 3),
        backwardation: volDiag.backwardation,
        ivPctRank252: roundNum(volDiag.ivPctRank252, 4),
        ivRank252: roundNum(volDiag.ivRank252, 4),
        ivRobustZ252: roundNum(volDiag.ivRobustZ252, 3)
      },
      bands: computed.bands ? { d1: roundBand(computed.bands.d1), w1: roundBand(computed.bands.w1), m1: roundBand(computed.bands.m1), q1: roundBand(computed.bands.q1) } : null,
      tech: techSummary,
      factorBeta: factorBeta ? {
        benchmark: benchKey, beta: roundNum(factorBeta.beta, 3), olsBeta: roundNum(factorBeta.olsBeta, 3),
        downBeta: roundNum(factorBeta.downBeta, 3), upBeta: roundNum(factorBeta.upBeta, 3),
        r2: roundNum(factorBeta.r2, 3), sigmaIdio: roundNum(factorBeta.sigmaIdio, 4), zIdio: roundNum(factorBeta.zIdio, 2), nEff: factorBeta.nEff
      } : null,
      newsSentiment: roundNum(newsSentiment, 3),
      ivHistory: ivHist.slice(-60),
      candles: compactCandles,
      intraday: Array.isArray(q.intraday) ? q.intraday : [],
      intraday1m: Array.isArray(q.intraday1m) ? q.intraday1m : [],
      drivers: newsDrivers
    };
  }
  return out;
}

async function updateForecastLog(payload) {
  let log = { version: '2.0.0', entries: [], scorecard: null };
  try {
    const existing = JSON.parse(await readFile(FORECAST_LOG_FILE, 'utf8'));
    if (Array.isArray(existing?.entries)) log = existing;
  } catch { /* first run */ }

  const todayYmd = payload.generatedAt.slice(0, 10);
  const tracked = [
    ['us', 'SPY'], ['us', 'QQQ'], ['us', 'NVDA'],
    ['india', 'NIFTYBEES'], ['india', 'RELIANCE'],
    ['commodities', 'GOLD'], ['commodities', 'BRENT'],
    ['crypto', 'BTC'], ['crypto', 'ETH']
  ];

  // Grade matured entries
  for (const e of log.entries) {
    if (e.graded) continue;
    const asset = e.market === 'crypto' ? payload.crypto?.assets?.[e.key] : payload[e.market]?.[e.key];
    if (!asset?.candles?.length) continue;
    const futureBars = asset.candles.filter((c) => c.date > e.asOfDate);
    if (futureBars.length >= e.horizonBars) {
      const targetBar = futureBars[e.horizonBars - 1];
      const realized = targetBar.close;
      e.realizedPrice = realized;
      e.realizedDate = targetBar.date;
      e.in68 = realized >= e.low68 && realized <= e.high68;
      e.in95 = realized >= e.low95 && realized <= e.high95;
      e.graded = true;
    }
  }

  // Append today's forecasts if not already logged for this date
  for (const [market, key] of tracked) {
    const asset = market === 'crypto' ? payload.crypto?.assets?.[key] : payload[market]?.[key];
    const b1 = asset?.bands?.d1;
    if (!asset || !b1 || !Number.isFinite(asset.price)) continue;
    const exists = log.entries.some((e) => e.asOfDate === todayYmd && e.market === market && e.key === key && e.horizonBars === 1);
    if (!exists) {
      log.entries.push({
        asOfDate: todayYmd, market, key, horizonBars: 1,
        spotAtForecast: asset.price,
        volSource: asset.vol?.source || null,
        low68: b1.low68, high68: b1.high68, low95: b1.low95, high95: b1.high95,
        var95Pct: b1.var95Pct,
        dirProbs: asset.regimeProbs,
        skillActive: Boolean(asset.regimeProbabilities?.skillActive),
        graded: false
      });
    }
  }

  log.entries = log.entries.slice(-500);
  const graded = log.entries.filter((e) => e.graded);
  log.scorecard = {
    totalLogged: log.entries.length,
    totalGraded: graded.length,
    hit68Pct: graded.length ? roundNum((graded.filter((e) => e.in68).length / graded.length) * 100, 1) : null,
    hit95Pct: graded.length ? roundNum((graded.filter((e) => e.in95).length / graded.length) * 100, 1) : null,
    nominal68Pct: 68.3,
    nominal95Pct: 95.0,
    updatedAt: payload.generatedAt
  };
  await writeFile(FORECAST_LOG_FILE, JSON.stringify(log, null, 2) + '\n', 'utf8');
  return log.scorecard;
}

async function main() {
  console.log('[fetch-data v2.0.0] Fetching 5Y OHLCV, FRED rates, Deribit DVOL/perp, FX, FII/DII, RSS, Astro...');
  let backtest = null;
  try { backtest = JSON.parse(await readFile(BACKTEST_FILE, 'utf8')); } catch { /* ok */ }

  const [indiaSrc, usSrc, commSrc, cryptoSrc, forex, fiiDii, newsBuckets, marketDrivers, astro,
         dgs10, dgs2, dgs3m, dfii10, t10yie, hyOas] = await Promise.all([
    fetchYahooBatch(INDIA_SYMBOLS, 'XNSE', () => 2, false),
    fetchYahooBatch(US_SYMBOLS, 'XNYS', () => 2, true),
    fetchYahooBatch(COMMODITY_SYMBOLS, 'XCME', (k) => (k === 'NATGAS' ? 3 : 2), true),
    fetchCrypto(),
    fetchForex(),
    fetchNseFiiDii(),
    fetchNews(),
    fetchMarketDrivers(),
    fetchAllAstro(),
    fetchFredSeriesLatest('DGS10'),
    fetchFredSeriesLatest('DGS2'),
    fetchFredSeriesLatest('DGS3MO'),
    fetchFredSeriesLatest('DFII10'),
    fetchFredSeriesLatest('T10YIE'),
    fetchFredSeriesLatest('BAMLH0A0HYM2')
  ]);

  // Build asset-specific IV decimal lookup + histories
  const ivLookup = {
    VIX: usSrc.VIX?.price ? usSrc.VIX.price / 100 : null,
    VIX9D: usSrc.VIX9D?.price ? usSrc.VIX9D.price / 100 : null,
    VIX3M: usSrc.VIX3M?.price ? usSrc.VIX3M.price / 100 : null,
    VIX6M: usSrc.VIX6M?.price ? usSrc.VIX6M.price / 100 : null,
    VVIX: usSrc.VVIX?.price ? usSrc.VVIX.price / 100 : null,
    VXN: usSrc.VXN?.price ? usSrc.VXN.price / 100 : null,
    GVZ: usSrc.GVZ?.price ? usSrc.GVZ.price / 100 : null,
    OVX: usSrc.OVX?.price ? usSrc.OVX.price / 100 : null,
    MOVE: usSrc.MOVE?.price ? usSrc.MOVE.price / 100 : null,
    INDIAVIX: indiaSrc.INDIAVIX?.price ? indiaSrc.INDIAVIX.price / 100 : null,
    DVOL_BTC: cryptoSrc.dvol?.BTC?.latestDec ?? null,
    DVOL_ETH: cryptoSrc.dvol?.ETH?.latestDec ?? null
  };
  const ivHistoryLookup = {
    VIX: (usSrc.VIX?.fullCandles || []).slice(-252).map((c) => c.close / 100),
    VXN: (usSrc.VXN?.fullCandles || []).slice(-252).map((c) => c.close / 100),
    GVZ: (usSrc.GVZ?.fullCandles || []).slice(-252).map((c) => c.close / 100),
    OVX: (usSrc.OVX?.fullCandles || []).slice(-252).map((c) => c.close / 100),
    INDIAVIX: (indiaSrc.INDIAVIX?.fullCandles || []).slice(-252).map((c) => c.close / 100),
    DVOL_BTC: cryptoSrc.dvol?.BTC?.historyDec || [],
    DVOL_ETH: cryptoSrc.dvol?.ETH?.historyDec || []
  };
  const benchLookup = {
    SPY: usSrc.SPY?.fullCandles || [],
    NIFTY50: indiaSrc.NIFTY50?.fullCandles || [],
    GOLD: commSrc.GOLD?.fullCandles || [],
    BTC: cryptoSrc.assets?.BTC?.fullCandles || []
  };

  // Canonical rates in bps (prefer FRED over Yahoo ticker quirks)
  const us10yVal = dgs10?.value ?? usSrc.TNX10Y?.price ?? null;
  const us10yBps = dgs10?.changeBps ?? usSrc.TNX10Y?.changeBps ?? null;
  const us2yVal = dgs2?.value ?? usSrc.YIELD2Y?.price ?? null;
  const us2yBps = dgs2?.changeBps ?? usSrc.YIELD2Y?.changeBps ?? null;
  const us3mVal = dgs3m?.value ?? usSrc.IRX3M?.price ?? null;
  const rfAnnual = Number.isFinite(us3mVal) ? us3mVal / 100 : 0;
  const curve2s10sBps = (us10yVal !== null && us2yVal !== null) ? roundNum((us10yVal - us2yVal) * 100, 1) : null;
  const curve3m10yBps = (us10yVal !== null && us3mVal !== null) ? roundNum((us10yVal - us3mVal) * 100, 1) : null;

  // Orthogonal composite U.S. Fear/Greed from 252D percentile ranks
  const vixHist = ivHistoryLookup.VIX;
  const vixCur = ivLookup.VIX;
  const spyFull = usSrc.SPY?.fullCandles || [];
  const hygIefJoined = metrics.innerJoinByDate({ HYG: usSrc.HYG?.fullCandles || [], IEF: usSrc.IEF?.fullCandles || [] });
  const rspSpyJoined = metrics.innerJoinByDate({ RSP: usSrc.RSP?.fullCandles || [], SPY: spyFull });
  const pctRanks = [];
  if (vixCur && vixHist.length >= 20) pctRanks.push(1 - metrics.rollingPercentileRank(vixCur, vixHist));
  if (usSrc.VIX?.price && usSrc.VIX3M?.price) {
    const tsJoined = metrics.innerJoinByDate({ VIX: usSrc.VIX.fullCandles || [], VIX3M: usSrc.VIX3M.fullCandles || [] });
    if (tsJoined.dates.length >= 20) {
      const ratios = tsJoined.dates.slice(-252).map((_, idx) => {
        const i = tsJoined.dates.length - Math.min(252, tsJoined.dates.length) + idx;
        return tsJoined.series.VIX[i] / tsJoined.series.VIX3M[i];
      });
      pctRanks.push(1 - metrics.rollingPercentileRank(usSrc.VIX.price / usSrc.VIX3M.price, ratios));
    }
  }
  if (hygIefJoined.dates.length >= 25) {
    const spreads = [];
    for (let i = Math.max(1, hygIefJoined.dates.length - 252); i < hygIefJoined.dates.length; i += 1) {
      spreads.push(Math.log(hygIefJoined.series.HYG[i] / hygIefJoined.series.HYG[i - 1]) - 0.47 * Math.log(hygIefJoined.series.IEF[i] / hygIefJoined.series.IEF[i - 1]));
    }
    pctRanks.push(metrics.rollingPercentileRank(spreads[spreads.length - 1], spreads));
  }
  if (rspSpyJoined.dates.length >= 25) {
    const bSpreads = [];
    for (let i = Math.max(1, rspSpyJoined.dates.length - 252); i < rspSpyJoined.dates.length; i += 1) {
      bSpreads.push(Math.log(rspSpyJoined.series.RSP[i] / rspSpyJoined.series.RSP[i - 1]) - Math.log(rspSpyJoined.series.SPY[i] / rspSpyJoined.series.SPY[i - 1]));
    }
    pctRanks.push(metrics.rollingPercentileRank(bSpreads[bSpreads.length - 1], bSpreads));
  }
  const momentumSignals = (candles) => {
    const out = [];
    if (!Array.isArray(candles) || candles.length < 30) return out;
    const t = metrics.computeTechnicalSuite(candles);
    if (Number.isFinite(t?.rsi14)) out.push(Math.max(0, Math.min(1, t.rsi14 / 100)));
    const closes = candles.map((c) => c.adjClose ?? c.close).filter(Number.isFinite);
    if (closes.length >= 40) {
      const r20s = [];
      for (let i = Math.max(20, closes.length - 272); i < closes.length; i += 1) {
        if (closes[i - 20] > 0) r20s.push(closes[i] / closes[i - 20] - 1);
      }
      if (r20s.length >= 20) out.push(metrics.rollingPercentileRank(r20s[r20s.length - 1], r20s));
    }
    return out;
  };
  if (spyFull.length >= 252) {
    const dp = metrics.donchianPosition(spyFull, 252);
    if (dp !== null) pctRanks.push(dp);
  }
  pctRanks.push(...momentumSignals(spyFull));
  const compositeUsFg = metrics.computeCompositeFearGreed(pctRanks);
  const indVixHist = ivHistoryLookup.INDIAVIX;
  const indVixCur = ivLookup.INDIAVIX;
  const indRanks = [];
  const niftyFull = indiaSrc.NIFTY50?.fullCandles || [];
  if (indVixCur && indVixHist.length >= 20) indRanks.push(1 - metrics.rollingPercentileRank(indVixCur, indVixHist));
  if (niftyFull.length >= 252) {
    const dpIn = metrics.donchianPosition(niftyFull, 252);
    if (dpIn !== null) indRanks.push(dpIn);
  }
  indRanks.push(...momentumSignals(niftyFull));
  const indBreadthKeys = ['NIFTYBEES', 'BANKBEES', 'RELIANCE', 'HDFCBANK', 'TCS', 'INFY', 'ICICIBANK', 'SBIN', 'ITC'];
  let indAbove = 0, indTotal = 0;
  for (const bk of indBreadthKeys) {
    const bc = indiaSrc[bk]?.fullCandles || [];
    if (bc.length >= 25) {
      const bt = metrics.computeTechnicalSuite(bc);
      const lastPx = bc[bc.length - 1]?.adjClose ?? bc[bc.length - 1]?.close;
      if (Number.isFinite(bt?.ema20) && Number.isFinite(lastPx)) {
        indTotal += 1;
        if (lastPx > bt.ema20) indAbove += 1;
      }
    }
  }
  if (indTotal >= 5) indRanks.push(indAbove / indTotal);
  const compositeIndiaFg = metrics.computeCompositeFearGreed(indRanks);

  const baseRate1d = backtest?.baselines?.baseRate1d_bearFlatBull || [1 / 3, 1 / 3, 1 / 3];
  const dir1dSkillActive = Boolean(backtest?.trainedModels?.dir1dSkillActive);
  const harModels = backtest?.trainedModels || {};

  const sentUs = metrics.computeNewsSentiment(marketDrivers.us, { market: 'us' });
  const sentIn = metrics.computeNewsSentiment(marketDrivers.india, { market: 'india' });
  const sentCr = metrics.computeNewsSentiment(marketDrivers.crypto, { market: 'crypto' });
  const sentCm = metrics.computeNewsSentiment(marketDrivers.commodities, { market: 'commodities' });

  const usdInr = indiaSrc.USDINR?.price ?? forex?.rates?.INR ?? null;
  const btcUsd = cryptoSrc.assets?.BTC?.price ?? null;

  const cues = {
    us: {
      tnx10y: us10yVal, tnxChangeBps: us10yBps,
      yield2y: us2yVal, yield2yChangeBps: us2yBps,
      us3m: us3mVal, curve2s10sBps, curve3m10yBps,
      real10y: dfii10?.value ?? null, real10yChangeBps: dfii10?.changeBps ?? null,
      breakeven10y: t10yie?.value ?? null, breakeven10yChangeBps: t10yie?.changeBps ?? null,
      hyOas: hyOas?.value ?? null, hyOasChangeBps: hyOas?.changeBps ?? null,
      dxy: usSrc.DXY?.price ?? null, dxyChangePct: usSrc.DXY?.changePct ?? null,
      brent: commSrc.BRENT?.price ?? null, brentChangePct: commSrc.BRENT?.changePct ?? null,
      gold: commSrc.GOLD?.price ?? null, goldChangePct: commSrc.GOLD?.changePct ?? null,
      futuresDelta: usSrc.ES_FUT?.changePct ?? usSrc.SPY?.changePct ?? null,
      vix9d: usSrc.VIX9D?.price ?? null, vix: usSrc.VIX?.price ?? null,
      vix3m: usSrc.VIX3M?.price ?? null, vix6m: usSrc.VIX6M?.price ?? null,
      vvix: usSrc.VVIX?.price ?? null, vxn: usSrc.VXN?.price ?? null,
      move: usSrc.MOVE?.price ?? null,
      compositeFg: compositeUsFg
    },
    india: {
      niftySpot: indiaSrc.NIFTY50?.price ?? null, niftyChangePct: indiaSrc.NIFTY50?.changePct ?? null,
      indiaVix: indiaSrc.INDIAVIX?.price ?? null,
      usdInr: usdInr != null ? roundNum(usdInr, 2) : null, usdInrChangePct: indiaSrc.USDINR?.changePct ?? null,
      brent: commSrc.BRENT?.price ?? null, brentChangePct: commSrc.BRENT?.changePct ?? null,
      usSpyClose: usSrc.SPY?.price ?? null, usSpyChangePct: usSrc.SPY?.changePct ?? null,
      tnx10y: us10yVal, tnxChangeBps: us10yBps,
      dxy: usSrc.DXY?.price ?? null, dxyChangePct: usSrc.DXY?.changePct ?? null,
      gold: commSrc.GOLD?.price ?? null, goldChangePct: commSrc.GOLD?.changePct ?? null,
      fiiNetCr: fiiDii?.fiiNetCr ?? null, diiNetCr: fiiDii?.diiNetCr ?? null, fiiDiiDate: fiiDii?.date ?? null,
      compositeFg: compositeIndiaFg
    },
    crypto: {
      usdInr: usdInr != null ? roundNum(usdInr, 2) : null,
      btcInr: btcUsd != null && usdInr != null ? roundNum(btcUsd * usdInr, 0) : null,
      btcChangePct: cryptoSrc.assets?.BTC?.changePct ?? null,
      totalMarketCapUsd: cryptoSrc.global?.totalMarketCapUsd ?? null,
      mcapChangePct: cryptoSrc.global?.mcapChangePct ?? null,
      btcDominance: cryptoSrc.global?.btcDominance ?? null,
      dvolBtc: cryptoSrc.dvol?.BTC?.latestPct ?? null,
      dvolEth: cryptoSrc.dvol?.ETH?.latestPct ?? null,
      fundingRate: cryptoSrc.perp?.BTC?.fundingRate ?? null,
      openInterestUsd: cryptoSrc.perp?.BTC?.openInterestUsd ?? null,
      perpBasis: cryptoSrc.perp?.BTC?.perpBasis ?? null,
      dxy: usSrc.DXY?.price ?? null, dxyChangePct: usSrc.DXY?.changePct ?? null,
      tnx10y: us10yVal, tnxChangeBps: us10yBps,
      qqq: usSrc.QQQ?.price ?? null, qqqChangePct: usSrc.QQQ?.changePct ?? null,
      futuresDelta: usSrc.ES_FUT?.changePct ?? usSrc.SPY?.changePct ?? null,
      fearGreed: cryptoSrc.fearGreed ?? null
    },
    commodities: {
      dxy: usSrc.DXY?.price ?? null, dxyChangePct: usSrc.DXY?.changePct ?? null,
      futuresDelta: usSrc.ES_FUT?.changePct ?? usSrc.SPY?.changePct ?? null,
      gvz: usSrc.GVZ?.price ?? null, ovx: usSrc.OVX?.price ?? null,
      vix: usSrc.VIX?.price ?? null, vixChangePct: usSrc.VIX?.changePct ?? null,
      eurUsd: usSrc.EURUSD?.price ?? null, eurUsdChangePct: usSrc.EURUSD?.changePct ?? null,
      hyg: usSrc.HYG?.price ?? null, hygChangePct: usSrc.HYG?.changePct ?? null,
      usSpyClose: usSrc.SPY?.price ?? null, usSpyChangePct: usSrc.SPY?.changePct ?? null,
      goldSilverRatio: (commSrc.GOLD?.price && commSrc.SILVER?.price) ? roundNum(commSrc.GOLD.price / commSrc.SILVER.price, 2) : null,
      brentWtiSpread: (commSrc.BRENT?.price && commSrc.WTI?.price) ? roundNum(commSrc.BRENT.price - commSrc.WTI.price, 2) : null,
      copperGoldRatio: (commSrc.COPPER?.price && commSrc.GOLD?.price) ? roundNum((commSrc.COPPER.price * 1000) / commSrc.GOLD.price, 3) : null
    }
  };

  // Ledoit-Wolf shrinkage correlation matrix (63D, strictly UTC-date inner-joined log returns)
  const corrSeries = {
    SPY: usSrc.SPY?.fullCandles || [],
    QQQ: usSrc.QQQ?.fullCandles || [],
    NIFTY: indiaSrc.NIFTY50?.fullCandles || [],
    GOLD: commSrc.GOLD?.fullCandles || [],
    BRENT: commSrc.BRENT?.fullCandles || [],
    DXY: usSrc.DXY?.fullCandles || [],
    IEF: usSrc.IEF?.fullCandles || [],
    BTC: cryptoSrc.assets?.BTC?.fullCandles || []
  };
  const correlations = metrics.computeCrossAssetCorrelations(corrSeries, 63);

  const commonOpts = { ivLookup, ivHistoryLookup, benchLookup, harModels, rfAnnual, baseRate1d, dir1dSkillActive };
  const india = enrichAssetMap(indiaSrc, 'india', { ...commonOpts, marketDriversList: marketDrivers.india, newsSentiment: sentIn });
  const us = enrichAssetMap(usSrc, 'us', { ...commonOpts, marketDriversList: marketDrivers.us, newsSentiment: sentUs });
  const commodities = enrichAssetMap(commSrc, 'commodities', { ...commonOpts, marketDriversList: marketDrivers.commodities, newsSentiment: sentCm, decimalsFn: (k) => (k === 'NATGAS' ? 3 : 2) });
  // Multi-factor Fear & Greed per commodity (avoid pure inverted-IV spikes like Brent -5.7% -> 94 Greed)
  for (const [ck, ca] of Object.entries(commodities)) {
    const cCandles = commSrc[ck]?.fullCandles || [];
    const cRanks = [];
    const ivR = ca.volDiagnostics?.ivPctRank252;
    if (typeof ivR === 'number') cRanks.push(1 - ivR);
    if (cCandles.length >= 30) {
      const dpC = metrics.donchianPosition(cCandles, Math.min(252, cCandles.length));
      if (dpC !== null) cRanks.push(dpC);
      cRanks.push(...momentumSignals(cCandles));
    }
    const fgC = metrics.computeCompositeFearGreed(cRanks);
    if (fgC !== null) {
      ca.fgScore = fgC;
      ca.fgLabel = metrics.getSentimentLabel(fgC);
    }
  }
  const crypto = {
    fearGreed: cryptoSrc.fearGreed,
    global: cryptoSrc.global,
    dvol: { BTC: cryptoSrc.dvol?.BTC?.latestPct ?? null, ETH: cryptoSrc.dvol?.ETH?.latestPct ?? null },
    perp: cryptoSrc.perp,
    assets: enrichAssetMap(cryptoSrc.assets, 'crypto', { ...commonOpts, marketDriversList: marketDrivers.crypto, newsSentiment: sentCr, decimalsFn: (k, q) => (['DOGE', 'ADA', 'XRP'].includes(k) || q.price < 10 ? 4 : 2) })
  };

  const panchang = {
    today: metrics.computePanchang(new Date()),
    tomorrow: metrics.computePanchang(new Date(Date.now() + 86400000))
  };

  let prevPayload = null;
  try { prevPayload = JSON.parse(await readFile(OUT_FILE, 'utf8')); } catch { /* ignore */ }
  const finalAstro = Object.values(astro).some((s) => s && (s.today || s.tomorrow)) ? astro : (prevPayload?.astro || astro);
  const finalNews = (newsBuckets.world.length || newsBuckets.us.length || newsBuckets.india.length || newsBuckets.stem.length) ? newsBuckets : (prevPayload?.news || newsBuckets);

  const payload = {
    version: '2.0.0',
    generatedAt: new Date().toISOString(),
    india: Object.keys(india).length ? india : (prevPayload?.india || india),
    us: Object.keys(us).length ? us : (prevPayload?.us || us),
    commodities: Object.keys(commodities).length ? commodities : (prevPayload?.commodities || commodities),
    crypto: Object.keys(crypto.assets).length ? crypto : (prevPayload?.crypto || crypto),
    cues,
    correlations: {
      windowDays: correlations.windowDays,
      nEff: correlations.nEff,
      lowSample: correlations.lowSample,
      shrinkageDelta: roundNum(correlations.delta, 4),
      absorptionRatio1: roundNum(correlations.absorptionRatio1, 4),
      absorptionRatio2: roundNum(correlations.absorptionRatio2, 4),
      keys: correlations.keys,
      matrix: Object.fromEntries(correlations.keys.map((k1) => [k1, Object.fromEntries(correlations.keys.map((k2) => [k2, roundNum(correlations.matrix[k1][k2], 3)]))])),
      deltaRho: Object.fromEntries(correlations.keys.map((k1) => [k1, Object.fromEntries(correlations.keys.map((k2) => [k2, roundNum(correlations.deltaRho[k1][k2], 3)]))]))
    },
    backtestSummary: backtest ? {
      version: backtest.version,
      configHash: backtest.configHash,
      dateRange: backtest.dateRange,
      directional1d: backtest.directional1d,
      directional5d: backtest.directional5d,
      volRegime5d: backtest.volRegime5d,
      coverageSpy1d: backtest.coverageSpy1d
    } : null,
    marketDrivers: Object.fromEntries(Object.entries(marketDrivers).map(([k, arr]) => [k, arr.map(({ pubTs, ...d }) => d)])),
    forex: forex || prevPayload?.forex || null,
    astro: finalAstro,
    panchang,
    news: finalNews
  };

  payload.scorecard = await updateForecastLog(payload);

  const jsonOut = JSON.stringify(payload) + '\n';
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, jsonOut, 'utf8');

  console.log(`[fetch-data v2.0.0] Wrote ${OUT_FILE} — US: ${Object.keys(payload.us).length}, India: ${Object.keys(payload.india).length}, Comm: ${Object.keys(payload.commodities).length}, Crypto: ${Object.keys(payload.crypto.assets).length}, Corr nEff: ${payload.correlations.nEff}, AR1: ${payload.correlations.absorptionRatio1}`);
}

main().catch((err) => {
  console.error('[fetch-data v2.0.0] fatal:', err);
  process.exit(1);
});
