#!/usr/bin/env node
/**
 * Daily Live Data Engine for Markets Daily Brief
 * Zero paid API keys. Runs on Node.js 20+ (and Bun).
 * Fetches quotes, 90-day OHLC candles, Forex, Crypto F&G, and World News RSS,
 * and writes data/digest.json and data/live-brief.json.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metrics from '../shared/metrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT_DIR, 'data', 'digest.json');
const LEGACY_FILE = path.join(ROOT_DIR, 'data', 'live-brief.json');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const INDIA_SYMBOLS = [
  { key: 'NIFTYBEES', symbol: 'NIFTYBEES.NS' },
  { key: 'SENSEXIETF', symbol: 'SENSEXIETF.BO' },
  { key: 'BANKBEES', symbol: 'BANKBEES.NS' },
  { key: 'GOLDBEES', symbol: 'GOLDBEES.NS' },
  { key: 'RELIANCE', symbol: 'RELIANCE.NS' },
  { key: 'HDFCBANK', symbol: 'HDFCBANK.NS' },
  { key: 'TCS', symbol: 'TCS.NS' },
  { key: 'INFY', symbol: 'INFY.NS' },
  { key: 'ICICIBANK', symbol: 'ICICIBANK.NS' },
  { key: 'SBIN', symbol: 'SBIN.NS' },
  { key: 'ITC', symbol: 'ITC.NS' },
  { key: 'NIFTY50', symbol: '^NSEI', isIndex: true },
  { key: 'SENSEX', symbol: '^BSESN', isIndex: true },
  { key: 'INDIAVIX', symbol: '^INDIAVIX', isIndex: true },
  { key: 'USDINR', symbol: 'INR=X', isIndex: true },
];

const US_SYMBOLS = [
  { key: 'SPY', symbol: 'SPY' },
  { key: 'QQQ', symbol: 'QQQ' },
  { key: 'DIA', symbol: 'DIA' },
  { key: 'IWM', symbol: 'IWM' },
  { key: 'NVDA', symbol: 'NVDA' },
  { key: 'AAPL', symbol: 'AAPL' },
  { key: 'MSFT', symbol: 'MSFT' },
  { key: 'GOOGL', symbol: 'GOOGL' },
  { key: 'AMZN', symbol: 'AMZN' },
  { key: 'META', symbol: 'META' },
  { key: 'TSLA', symbol: 'TSLA' },
  { key: 'SP500', symbol: '^GSPC', isIndex: true },
  { key: 'VIX', symbol: '^VIX', isIndex: true },
  { key: 'VIX3M', symbol: '^VIX3M', isIndex: true },
  { key: 'VVIX', symbol: '^VVIX', isIndex: true },
  { key: 'MOVE', symbol: '^MOVE', isIndex: true },
  { key: 'TNX10Y', symbol: '^TNX', isIndex: true },
  { key: 'YIELD2Y', symbol: '2YY=F', isIndex: true },
  { key: 'ES_FUT', symbol: 'ES=F', isIndex: true },
  { key: 'DXY', symbol: 'DX-Y.NYB', isIndex: true },
  { key: 'HYG', symbol: 'HYG' },
  { key: 'EURUSD', symbol: 'EURUSD=X', isIndex: true },
];

const COMMODITY_SYMBOLS = [
  { key: 'GOLD', symbol: 'GC=F' },
  { key: 'BRENT', symbol: 'BZ=F' },
  { key: 'WTI', symbol: 'CL=F' },
  { key: 'SILVER', symbol: 'SI=F' },
  { key: 'NATGAS', symbol: 'NG=F' },
  { key: 'COPPER', symbol: 'HG=F' },
];

const CRYPTO_COINS = [
  { key: 'BTC', id: 'bitcoin', yahoo: 'BTC-USD' },
  { key: 'ETH', id: 'ethereum', yahoo: 'ETH-USD' },
  { key: 'SOL', id: 'solana', yahoo: 'SOL-USD' },
  { key: 'BNB', id: 'binancecoin', yahoo: 'BNB-USD' },
  { key: 'XRP', id: 'ripple', yahoo: 'XRP-USD' },
  { key: 'DOGE', id: 'dogecoin', yahoo: 'DOGE-USD' },
  { key: 'ADA', id: 'cardano', yahoo: 'ADA-USD' },
  { key: 'LINK', id: 'chainlink', yahoo: 'LINK-USD' },
];

const FX_CODES = ['INR', 'EUR', 'GBP', 'JPY', 'AED', 'CHF', 'CAD', 'AUD'];

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/plain, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithMeta(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'en-US,en;q=0.9',
      Accept: 'text/html,application/xhtml+xml,application/rss+xml,application/xml,text/xml,*/*',
    };
    if (url.includes('ganeshaspeaks.com')) {
      headers.Referer = 'https://www.ganeshaspeaks.com/';
      headers['Cache-Control'] = 'no-cache';
      headers.Pragma = 'no-cache';
    }
    const res = await fetch(url, {
      signal: controller.signal,
      headers,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return { status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeoutMs = 12000) {
  const { text } = await fetchTextWithMeta(url, timeoutMs);
  return text;
}

async function fetchTextWithRetry(url, maxAttempts = 3, timeoutMs = 12000) {
  const delays = [2000, 5000];
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fetchTextWithMeta(url, timeoutMs);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        const waitMs = delays[attempt - 1] ?? 5000;
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }
  throw lastErr;
}

function roundNum(n, decimals = 2) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const factor = 10 ** decimals;
  return Math.round(n * factor) / factor;
}

function formatDateYmd(unixSeconds) {
  const d = new Date(unixSeconds * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Fetch Yahoo Finance 90-day daily chart + quote metadata.
 */
async function fetchYahooChart(symbol, decimals = 2) {
  const encoded = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=3mo&interval=1d&includePrePost=false`;
  const data = await fetchJson(url);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty Yahoo chart result for ${symbol}`);

  const meta = result.meta || {};
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const opens = quote.open || [];
  const highs = quote.high || [];
  const lows = quote.low || [];
  const closes = quote.close || [];
  const volumes = quote.volume || [];

  const candlesMap = new Map();
  for (let i = 0; i < timestamps.length; i += 1) {
    const o = opens[i];
    const h = highs[i];
    const l = lows[i];
    const c = closes[i];
    if (
      typeof o !== 'number' ||
      typeof h !== 'number' ||
      typeof l !== 'number' ||
      typeof c !== 'number'
    ) {
      continue;
    }
    const time = formatDateYmd(timestamps[i]);
    candlesMap.set(time, {
      time,
      open: roundNum(o, decimals),
      high: roundNum(h, decimals),
      low: roundNum(l, decimals),
      close: roundNum(c, decimals),
    });
  }

  const candles = Array.from(candlesMap.values()).slice(-90);
  const lastCandle = candles[candles.length - 1];
  const prevCandle = candles[candles.length - 2];

  const price =
    typeof meta.regularMarketPrice === 'number'
      ? meta.regularMarketPrice
      : lastCandle?.close ?? null;
  const prevClose =
    typeof meta.chartPreviousClose === 'number' && candles.length <= 1
      ? meta.chartPreviousClose
      : typeof meta.regularMarketPreviousClose === 'number'
        ? meta.regularMarketPreviousClose
        : typeof meta.previousClose === 'number'
          ? meta.previousClose
          : prevCandle?.close ?? price;

  const change = price !== null && prevClose !== null ? price - prevClose : 0;
  const changePct =
    prevClose && prevClose !== 0 ? (change / prevClose) * 100 : 0;

  const rawDayLow =
    typeof meta.regularMarketDayLow === 'number'
      ? meta.regularMarketDayLow
      : lastCandle?.low ?? price;
  const rawDayHigh =
    typeof meta.regularMarketDayHigh === 'number'
      ? meta.regularMarketDayHigh
      : lastCandle?.high ?? price;

  const clamped = metrics.clampSessionRange(price, rawDayLow, rawDayHigh);
  const dayLow = clamped.low;
  const dayHigh = clamped.high;

  const w52Low =
    typeof meta.fiftyTwoWeekLow === 'number'
      ? meta.fiftyTwoWeekLow
      : candles.length
        ? Math.min(...candles.map((c) => c.low))
        : price;
  const w52High =
    typeof meta.fiftyTwoWeekHigh === 'number'
      ? meta.fiftyTwoWeekHigh
      : candles.length
        ? Math.max(...candles.map((c) => c.high))
        : price;

  const lastVol = volumes.filter((v) => typeof v === 'number').slice(-1)[0] ?? null;

  return {
    symbol,
    currency: meta.currency || 'USD',
    price: roundNum(price, decimals),
    prevClose: roundNum(prevClose, decimals),
    change: roundNum(change, decimals),
    changePct: roundNum(changePct, 2),
    dayLow: roundNum(dayLow, decimals),
    dayHigh: roundNum(dayHigh, decimals),
    w52Low: roundNum(w52Low, decimals),
    w52High: roundNum(w52High, decimals),
    volume: lastVol,
    marketTime: meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
      : null,
    candles,
  };
}

async function fetchYahooExtendedQuote(symbol, regularPrice, regularMarketTimeIso, decimals = 2) {
  if (!regularMarketTimeIso) return null;
  const regSec = Math.floor(Date.parse(regularMarketTimeIso) / 1000);
  if (!Number.isFinite(regSec) || regSec <= 0) return null;
  try {
    const encoded = encodeURIComponent(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=2d&interval=5m&includePrePost=true`;
    const data = await fetchJson(url, 7000);
    const result = data?.chart?.result?.[0];
    const ts = result?.timestamp || [];
    const closes = result?.indicators?.quote?.[0]?.close || [];

    let lastExtPrice = null;
    let lastExtTs = 0;
    for (let i = ts.length - 1; i >= 0; i -= 1) {
      if (typeof closes[i] === 'number' && Number.isFinite(closes[i]) && ts[i] > regSec + 60) {
        lastExtPrice = closes[i];
        lastExtTs = ts[i];
        break;
      }
    }
    if (lastExtPrice === null || !regularPrice) return null;

    const extPrice = roundNum(lastExtPrice, decimals);
    const extChange = roundNum(extPrice - regularPrice, decimals);
    const extChangePct = roundNum(((extPrice - regularPrice) / regularPrice) * 100, 2);
    const etParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(lastExtTs * 1000));
    const etHour = Number(etParts.find((p) => p.type === 'hour')?.value || 0) % 24;
    const etMin = Number(etParts.find((p) => p.type === 'minute')?.value || 0);
    const etMins = etHour * 60 + etMin;
    const extLabel = etMins >= 4 * 60 && etMins < 9 * 60 + 30 ? 'Pre-Mkt' : 'After-Hrs';

    return {
      extPrice,
      extChange,
      extChangePct,
      extLabel,
      extTime: new Date(lastExtTs * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchYahooBatch(items, decimalsFn = () => 2, includeExtended = false) {
  const out = {};
  const results = await Promise.allSettled(
    items.map(async (item) => {
      const dec = decimalsFn(item.key);
      const quote = await fetchYahooChart(item.symbol, dec);
      let ext = null;
      if (includeExtended && !item.isIndex && quote?.price != null) {
        ext = await fetchYahooExtendedQuote(item.symbol, quote.price, quote.marketTime, dec);
      }
      return { item, quote: ext ? { ...quote, ...ext } : quote };
    })
  );

  for (const r of results) {
    if (r.status === 'fulfilled') {
      out[r.value.item.key] = {
        ...r.value.quote,
        isIndex: Boolean(r.value.item.isIndex),
      };
    } else {
      console.warn(`[warn] Yahoo fetch failed: ${r.reason?.message || r.reason}`);
    }
  }

  // If SENSEXIETF.BO has sparse candles (< 10), scale ^BSESN candles to SENSEXIETF price
  if (out.SENSEXIETF && out.SENSEXIETF.candles.length < 10 && out.SENSEX && out.SENSEX.candles.length >= 10 && out.SENSEX.price) {
    const ratio = out.SENSEXIETF.price / out.SENSEX.price;
    out.SENSEXIETF.candles = out.SENSEX.candles.map((c) => ({
      time: c.time,
      open: roundNum(c.open * ratio, 2),
      high: roundNum(c.high * ratio, 2),
      low: roundNum(c.low * ratio, 2),
      close: roundNum(c.close * ratio, 2),
    }));
  }
  return out;
}

async function fetchCrypto() {
  const result = {
    assets: {},
    fearGreed: null,
  };

  // 1. CoinGecko spot prices
  try {
    const ids = CRYPTO_COINS.map((c) => c.id).join(',');
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`;
    const cg = await fetchJson(url);
    for (const coin of CRYPTO_COINS) {
      const row = cg[coin.id];
      if (row && typeof row.usd === 'number') {
        const decimals = row.usd >= 100 ? 2 : row.usd >= 1 ? 3 : 4;
        result.assets[coin.key] = {
          id: coin.id,
          symbol: coin.yahoo,
          price: roundNum(row.usd, decimals),
          changePct: roundNum(row.usd_24h_change ?? 0, 2),
          marketCap: row.usd_market_cap ?? null,
          volume24h: row.usd_24h_vol ?? null,
          candles: [],
        };
      }
    }
  } catch (err) {
    console.warn(`[warn] CoinGecko spot failed: ${err.message}`);
  }

  // 2. 90-day OHLC candles from Yahoo Finance (*-USD) so we don't hit CoinGecko rate limits
  const candleResults = await Promise.allSettled(
    CRYPTO_COINS.map(async (coin) => {
      const dec = ['DOGE', 'ADA', 'XRP'].includes(coin.key) ? 4 : 2;
      const q = await fetchYahooChart(coin.yahoo, dec);
      return { coin, q };
    })
  );

  for (const r of candleResults) {
    if (r.status === 'fulfilled') {
      const { coin, q } = r.value;
      if (!result.assets[coin.key]) {
        const clamped = metrics.clampSessionRange(q.price, q.dayLow, q.dayHigh);
        result.assets[coin.key] = {
          id: coin.id,
          symbol: coin.yahoo,
          price: q.price,
          changePct: q.changePct,
          dayLow: clamped.low,
          dayHigh: clamped.high,
          w52Low: q.w52Low ?? null,
          w52High: q.w52High ?? null,
          marketTime: q.marketTime ?? null,
          candles: q.candles,
        };
      } else {
        const clamped = metrics.clampSessionRange(result.assets[coin.key].price, q.dayLow, q.dayHigh);
        result.assets[coin.key].candles = q.candles;
        result.assets[coin.key].dayLow = clamped.low;
        result.assets[coin.key].dayHigh = clamped.high;
        result.assets[coin.key].w52Low = q.w52Low ?? null;
        result.assets[coin.key].w52High = q.w52High ?? null;
        result.assets[coin.key].marketTime = q.marketTime ?? null;
      }
    }
  }

  // 3. Crypto Fear & Greed Index
  try {
    const fng = await fetchJson('https://api.alternative.me/fng/?limit=1');
    const row = fng?.data?.[0];
    if (row) {
      result.fearGreed = {
        value: parseInt(row.value, 10),
        classification: row.value_classification,
        timestamp: row.timestamp ? new Date(Number(row.timestamp) * 1000).toISOString() : null,
      };
    }
  } catch (err) {
    console.warn(`[warn] Fear & Greed fetch failed: ${err.message}`);
  }

  // 4. CoinGecko Global Market Cap & BTC Dominance
  try {
    const cg = await fetchJson('https://api.coingecko.com/api/v3/global', 9000);
    const g = cg?.data;
    if (g && g.total_market_cap?.usd) {
      result.global = {
        totalMarketCapUsd: Math.round(g.total_market_cap.usd),
        mcapChangePct: typeof g.market_cap_change_percentage_24h_usd === 'number'
          ? metrics.roundNum(g.market_cap_change_percentage_24h_usd, 2)
          : null,
        btcDominance: typeof g.market_cap_percentage?.btc === 'number'
          ? metrics.roundNum(g.market_cap_percentage.btc, 1)
          : null,
      };
    }
  } catch (err) {
    console.warn(`[warn] CoinGecko global fetch failed: ${err.message}`);
  }

  return result;
}

async function fetchForex() {
  const rates = {};
  let latestMs = 0;
  try {
    const settled = await Promise.allSettled(
      FX_CODES.map(async (code) => {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(code + '=X')}?range=1d&interval=5m`;
        const data = await fetchJson(url, 8000);
        const meta = data?.chart?.result?.[0]?.meta;
        const price = meta?.regularMarketPrice;
        if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
          throw new Error(`Invalid FX price for ${code}`);
        }
        const tsMs = typeof meta?.regularMarketTime === 'number' ? meta.regularMarketTime * 1000 : 0;
        return { code, price, tsMs };
      })
    );
    for (const r of settled) {
      if (r.status === 'fulfilled') {
        rates[r.value.code] = metrics.roundNum(r.value.price, r.value.code === 'JPY' ? 3 : 4);
        if (r.value.tsMs > latestMs) latestMs = r.value.tsMs;
      }
    }
    if (Object.keys(rates).length === FX_CODES.length) {
      return {
        base: 'USD',
        source: 'Yahoo Finance (live)',
        updatedUtc: latestMs > 0 ? new Date(latestMs).toUTCString() : new Date().toUTCString(),
        rates,
      };
    }
  } catch (err) {
    console.warn(`[warn] Forex live Yahoo fetch failed: ${err.message}`);
  }
  try {
    const data = await fetchJson('https://open.er-api.com/v6/latest/USD');
    if (data?.rates) {
      for (const code of FX_CODES) {
        if (rates[code] === undefined && typeof data.rates[code] === 'number') {
          rates[code] = data.rates[code];
        }
      }
      if (Object.keys(rates).length > 0) {
        return {
          base: 'USD',
          source: latestMs > 0 ? 'Yahoo Finance + open.er-api.com' : 'open.er-api.com',
          updatedUtc: latestMs > 0 ? new Date(latestMs).toUTCString() : (data.time_last_update_utc || new Date().toUTCString()),
          rates,
        };
      }
    }
  } catch (err) {
    console.warn(`[warn] Forex primary fallback failed: ${err.message}`);
  }
  try {
    const data2 = await fetchJson('https://api.frankfurter.app/latest?from=USD');
    if (data2?.rates) {
      for (const code of FX_CODES) {
        if (rates[code] === undefined && typeof data2.rates[code] === 'number') {
          rates[code] = data2.rates[code];
        }
      }
      if (Object.keys(rates).length > 0) {
        return {
          base: 'USD',
          source: latestMs > 0 ? 'Yahoo Finance + Frankfurter' : 'Frankfurter',
          updatedUtc: latestMs > 0 ? new Date(latestMs).toUTCString() : (data2.date || new Date().toUTCString()),
          rates,
        };
      }
    }
  } catch (err) {
    console.warn(`[warn] Forex Frankfurter fallback failed: ${err.message}`);
  }
  return Object.keys(rates).length > 0
    ? { base: 'USD', source: 'Yahoo Finance (partial)', updatedUtc: latestMs > 0 ? new Date(latestMs).toUTCString() : new Date().toUTCString(), rates }
    : null;
}

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&rsquo;/gi, '’')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rdquo;/gi, '”')
    .replace(/&ldquo;/gi, '“')
    .replace(/&hellip;/gi, '...')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function relativeTimeLabel(pubDateStr) {
  if (!pubDateStr) return 'Today';
  const ts = Date.parse(pubDateStr);
  if (Number.isNaN(ts)) return 'Today';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  return `${diffDays}d ago`;
}

function isEnglishText(str = '') {
  // Reject strings containing non-Latin scripts (Devanagari, Arabic, CJK, Cyrillic, Tamil, etc.)
  return !/[\u0400-\u04FF\u0600-\u06FF\u0900-\u0D7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(str);
}

function parseRssItems(xmlText, cat, defaultTag, limit = 4) {
  const items = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const raw of itemMatches) {
    if (items.length >= limit) break;
    const titleRaw = raw.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
    const descRaw = raw.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
    const linkRaw = raw.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1]
      || raw.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1]
      || '';
    const pubRaw = raw.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
    const sourceRaw = raw.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';

    let title = decodeXmlEntities(titleRaw);
    if (!title || !isEnglishText(title)) continue;
    const tag = decodeXmlEntities(sourceRaw).toUpperCase() || defaultTag;
    const pubDecoded = decodeXmlEntities(pubRaw);
    const pubTs = Date.parse(pubDecoded) || 0;
    const relTime = relativeTimeLabel(pubDecoded);

    let summary = decodeXmlEntities(descRaw);
    const titlePrefix = title.slice(0, 35).toLowerCase();
    const hasRealSummary = Boolean(summary && summary !== title && !(titlePrefix.length >= 15 && summary.toLowerCase().startsWith(titlePrefix)) && isEnglishText(summary));
    if (!hasRealSummary) {
      summary = `${tag} • ${relTime}`;
    } else if (summary.length > 175) {
      const firstSentenceEnd = summary.search(/[.!?]\s+[A-Z0-9"']/);
      if (firstSentenceEnd >= 45 && firstSentenceEnd <= 175) {
        summary = summary.slice(0, firstSentenceEnd + 1).trim();
      } else {
        const cut = summary.slice(0, 172);
        const lastPeriod = cut.lastIndexOf('. ');
        const lastSpace = cut.lastIndexOf(' ');
        summary = lastPeriod >= 60
          ? cut.slice(0, lastPeriod + 1).trim()
          : `${(lastSpace >= 60 ? cut.slice(0, lastSpace) : cut).trim()}...`;
      }
    }

    items.push({
      cat,
      tag: tag.slice(0, 22),
      title,
      summary,
      hasRealSummary,
      time: relTime,
      link: decodeXmlEntities(linkRaw),
      pubTs,
    });
  }
  return items;
}

const BREAKTHROUGH_RE = /\b(breakthrough|discover|quantum|fusion|ai|model|nasa|space|orbit|telescope|vaccine|crispr|gene|cancer|battery|semiconductor|chip|robot|physics|climate|solar|launch|moon|mars|neural|superconduct)\b/gi;
const MACRO_GEO_RE = /\b(tariff|inflation|fed|federal reserve|fomc|rbi|central bank|interest rate|rate cut|rate hike|gdp|cpi|pce|sanction|treaty|summit|election|parliament|budget|fiscal|oil|opec|brent|wti|trade war|trade deal|war|ceasefire|nato|eu|european union|china|ukraine|russia|iran|israel|gaza|middle east|diplomat|treasury|yield|bond|econom|export|import|defense|defence|nuclear|energy|bank|imf|world bank|policy|minister|president|prime minister|semiconductor|currency|rupee|dollar|recession|deficit|geopolitic|stock|market|wall street|nifty|sensex)\b/gi;
const US_CATALYST_RE = /\b(fed|federal reserve|fomc|powell|warsh|waller|goolsbee|nonfarm|payroll|jobs report|adp|unemployment|inflation|cpi|pce|ppi|gdp|treasury|yield|tariff|sanction|rate cut|rate hike|interest rate|s&p 500|wall street|nasdaq|dow jones|nyse|recession|etf|sec|dollar|stimulus|earnings call|earnings|eps|revenue|guidance|outlook|forecast|buyback|dividend|merger|acquisition|m&a|capex|ai|semiconductor|tech|bank|volatility|vix|bond|credit)\b/gi;
const US_EXCLUDE_RE = /\b(india|indian|rbi|mpc|repo rate|nifty|sensex|sebi|rupee|inr|mumbai|new delhi|bengaluru|lok sabha|adani|reliance|infosys)\b/i;
const CRYPTO_CATALYST_RE = /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|etf|sec|stablecoin|fed|fomc|liquidity|defi|binance|coinbase|xrp|ripple|halving|whale|inflow|outflow|volatility)\b/gi;
const ECON_CATALYST_RE = /\b(fed|fomc|powell|nonfarm|payroll|jobs report|adp|unemployment|inflation|cpi|pce|ppi|gdp|treasury|yield|tariff|rate cut|rate hike|interest rate|central bank|rbi|mpc|repo rate|s&p 500|wall street|nasdaq|nifty|sensex|recession|oil|brent|opec|bitcoin|etf|sec|dollar|rupee|fii|dii|stimulus)\b/gi;
const INDIA_ANCHOR_RE = /\b(india|indian|rbi|mpc|nifty|sensex|gift nifty|rupee|inr|sebi|nse|bse|fii|dii|dalal street|mumbai|new delhi)\b/i;
const INDIA_CATALYST_RE = /\b(rbi|mpc|repo rate|basis points|bps|rate hike|rate cut|monetary policy|sanjay malhotra|nifty|sensex|gift nifty|fii|dii|rupee|sebi|pmi|nse|bse|earnings|q[1-4]|results|profit|revenue|guidance|dividend|buyback|acquisition|merger|capex|india.*gdp|india.*inflation|india.*cpi|indian.*market|indian.*economy)\b/gi;
const COMMODITY_CATALYST_RE = /\b(gold|silver|bullion|oil|brent|wti|crude|opec|natural gas|lng|copper|metals|energy|refinery|pipeline|hormuz|tariff|dollar)\b/gi;
const COMMODITY_EXCLUDE_RE = /\b(prediction market|cftc|kalshi|polymarket)\b/i;

const DRIVER_MACRO_RE = /\b(macro|inflation|cpi|pce|ppi|gdp|payroll|nonfarm|jobs|unemployment|pmi|deficit|recession|fed|federal reserve|fomc|powell|rbi|mpc|central bank|rate cut|rate hike|repo rate|interest rate|basis points|bps)\b/i;
const DRIVER_POLICY_RE = /\b(tariff|sanction|geopolitic|iran|israel|middle east|hormuz|russia|ukraine|china|japan|boj|ecb|boe|europe|trade deal|trade pact|trade war|export control|white house|congress|senate|sec|sebi|regulation|stimulus|opec|fiscal)\b/i;
const DRIVER_EARNINGS_RE = /\b(earnings call|earnings|eps|revenue|guidance|forward guidance|outlook|forecast|beats? estimates|misses? estimates|profit|margin|free cash flow|fcf|buyback|dividend|merger|acquisition|m&a|capex|q[1-4]\s+(?:results|earnings|profit)|conference call)\b/i;
const DRIVER_RATES_RE = /\b(yield|treasury|bond|dollar|dxy|rupee|inr|yen|euro|fx|currency|10-year|2-year|30-year|curve|spread|oas|credit|default|debt ceiling|auction|bid-to-cover)\b/i;
const DRIVER_RISK_RE = /\b(etf|flow|inflow|outflow|liquidity|fii|dii|vix|volatility|oil|brent|wti|crude|gold|silver|copper|bitcoin|btc|eth|crypto|funding|open interest|selloff|rally|risk-off|risk-on)\b/i;

function routeDriversToSlots(candidates, count = 5) {
  if (!Array.isArray(candidates) || !candidates.length) return [];
  const slotRegexes = [DRIVER_MACRO_RE, DRIVER_POLICY_RE, DRIVER_EARNINGS_RE, DRIVER_RATES_RE, DRIVER_RISK_RE].slice(0, count);
  const used = new Set();
  const routed = new Array(count).fill(null);

  // First pass: assign best unused candidate matching each slot's topic
  for (let slot = 0; slot < count; slot += 1) {
    const idx = candidates.findIndex((c, i) => !used.has(i) && slotRegexes[slot].test(`${c.title} ${c.summary}`));
    if (idx !== -1) {
      routed[slot] = candidates[idx];
      used.add(idx);
    }
  }
  // Second pass: fill any remaining empty slot with next highest-ranked candidate
  for (let slot = 0; slot < count; slot += 1) {
    if (!routed[slot]) {
      const idx = candidates.findIndex((_, i) => !used.has(i));
      if (idx !== -1) {
        routed[slot] = candidates[idx];
        used.add(idx);
      }
    }
  }
  return routed.filter(Boolean);
}
const NOISE_NEWS_RE = /\b(poison seller|apologises|tamasha|celebrity|kardashian|wedding|divorce|horoscope|movie|box office|netflix|spotify|murder|serial killer|rapist|slapped|bystander|football|soccer|cricket|nba|nfl|taylor swift|shoppers|black friday|macy's|dj their art|budget airline|best growth stocks|stocks to buy|motley fool|insider monkey|rsi trending|white marubozu|black marubozu|closed above vwap|above their 200 dma|golden cross|death cross|top stocks to watch|stocks to watch today|stocks in focus|stock recommendations|which .* stock to buy|here['’]s what happened in crypto today|what happened in crypto today|daily market roundup)\b/i;
const STEM_NOISE_RE = /\b(apod|astronomy picture of the day|photo of the day|q&a|interview with|meet the|profile:|appointed|named dean|wins award|honored|obituary|remembering|in memoriam|fellowship|podcast|video:|watch:|slideshow|archive submissions|solstice:)\b/i;

const DRIVER_TIER1_RE = /\b(fomc|rate cut|rate hike|raises? rates?|cuts? rates?|holds? rates?|interest rate|cpi|pce|ppi|inflation|nonfarm|payroll|jobs report|unemployment|gdp|treasury yield|10-year|2-year|bond yield|tariff|recession|rbi|mpc|repo rate|opec|brent|wti|crude oil|strait of hormuz|etf inflow|etf outflow|sec approv|senate confirms|basis points|bps|default|debt ceiling|boj|ecb|bank of japan|european central bank|bear market|bull market|trade pact|trade deal|sanction|earnings call|earnings|eps|guidance|buyback|dividend|merger|acquisition|m&a|capex|q[1-4] results|geopolitic|exploit|hack)\b/gi;
const DRIVER_ACTION_RE = /\b(raises? rates?|cuts? rates?|hikes?|plunges?|surges?|soars?|tumbles?|rallies|slumps?|jumps?|gains? (?:more than )?\d|drops? \d|falls? \d|loses? over \$|confirms|approves|seals \d+ trade|minutes show|record losing streak|record high|record low|most hikes since|31-year high)\b/gi;
const DRIVER_LOW_VALUE_RE = /\b(what could replace|what to know|here['’]s why|how to|opinion|column|analysis:|podcast|watch:|slideshow|newsletter|explainer|dot plot|told cnbc in a live interview|could .* replace|in 2027\?|should be .* in 2027|can .* outperform|experts weigh in)\b/i;
const DRIVER_JUNK_RE = /\b(keeps me awake|life savings|empty my bank|rogue ai|serial liar|buy or sell\?|in focus on (?:mon|tue|wed|thu|fri)|helping criminals|fight against financial crime|what['’]s in focus|personal finance|credit card|mortgage tips|retirement|how much money|millionaire|told senators|i asked an ai|here['’]s what happened|make my phone calls|in three charts|weekly winners|concurrent gainers|these \d+ .* stocks)\b/i;
const DRIVER_HARD_NUM_RE = /(\d+(?:\.\d+)?\s*%|\b\d{1,3}\s*(?:bps|basis points)\b|\$\d+(?:\.\d+)?\s*(?:billion|trillion|b|t|million|m)?\b)/i;

function scoreHighImpactDriver(text, baseRe) {
  const tier1 = text.match(DRIVER_TIER1_RE);
  const tier1Score = tier1 ? new Set(tier1.map((m) => m.toLowerCase())).size * 5 : 0;
  const actions = text.match(DRIVER_ACTION_RE);
  const actionScore = actions ? new Set(actions.map((m) => m.toLowerCase())).size * 4 : 0;
  const baseScore = scoreNewsText(text, baseRe) * 1.5;
  const numBonus = DRIVER_HARD_NUM_RE.test(text) ? 3 : 0;
  const fluffPenalty = DRIVER_LOW_VALUE_RE.test(text) ? -6 : 0;
  return tier1Score + actionScore + baseScore + numBonus + fluffPenalty;
}

function scoreNewsText(text, re) {
  const matches = text.match(re);
  return matches ? new Set(matches.map((m) => m.toLowerCase())).size : 0;
}

function scoreAndPickNews(pool, scoreRe, limit = 4, maxAgeHrs = 36, scorer = null) {
  const clean = pool.filter((item) => !NOISE_NEWS_RE.test(`${item.title} ${item.summary}`));
  const base = clean.length >= limit ? clean : pool;
  const now = Date.now();
  const recent = base.filter((item) => item.pubTs && (now - item.pubTs) <= maxAgeHrs * 3600 * 1000);
  const source = recent.length >= limit ? recent : [...base];

  source.sort((a, b) => {
    const ageHrsA = a.pubTs ? Math.max(0, (now - a.pubTs) / 3600000) : 72;
    const ageHrsB = b.pubTs ? Math.max(0, (now - b.pubTs) / 3600000) : 72;
    const txtA = `${a.title} ${a.summary}`;
    const txtB = `${b.title} ${b.summary}`;
    const contentA = scorer ? scorer(txtA, scoreRe) : scoreNewsText(txtA, scoreRe) * 2;
    const contentB = scorer ? scorer(txtB, scoreRe) : scoreNewsText(txtB, scoreRe) * 2;
    const rankA = (a.hasRealSummary === false ? -10 : 0) + contentA - ageHrsA * 0.35;
    const rankB = (b.hasRealSummary === false ? -10 : 0) + contentB - ageHrsB * 0.35;
    if (rankB !== rankA) return rankB - rankA;
    return (b.pubTs || 0) - (a.pubTs || 0);
  });
  const seen = new Set();
  const tagCounts = new Map();
  const out = [];
  for (const item of source) {
    if (out.length >= limit) break;
    if (seen.has(item.title)) continue;
    const count = tagCounts.get(item.tag) || 0;
    if (count >= 2) continue;
    seen.add(item.title);
    tagCounts.set(item.tag, count + 1);
    const { pubTs, hasRealSummary, ...rest } = item;
    out.push(rest);
  }
  if (out.length < limit) {
    for (const item of source) {
      if (out.length >= limit) break;
      if (seen.has(item.title)) continue;
      seen.add(item.title);
      const { pubTs, hasRealSummary, ...rest } = item;
      out.push(rest);
    }
  }
  return out;
}

async function fetchNews() {
  const categoryFeeds = [
    {
      bucket: 'world',
      cat: 'WORLD',
      sources: [
        { tag: 'BBC WORLD', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
        { tag: 'BBC BUSINESS', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
        { tag: 'AL JAZEERA', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
        { tag: 'NPR WORLD', url: 'https://feeds.npr.org/1004/rss.xml' },
      ],
    },
    {
      bucket: 'us',
      cat: 'US',
      sources: [
        { tag: 'CNBC MARKETS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664' },
        { tag: 'CNBC ECONOMY', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258' },
        { tag: 'NPR US', url: 'https://feeds.npr.org/1003/rss.xml' },
        { tag: 'CNBC', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114' },
      ],
    },
    {
      bucket: 'india',
      cat: 'INDIA',
      sources: [
        { tag: 'ECON TIMES', url: 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms' },
        { tag: 'ET MARKETS', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
        { tag: 'THE HINDU', url: 'https://www.thehindu.com/news/national/feeder/default.rss' },
        { tag: 'LIVEMINT', url: 'https://www.livemint.com/rss/markets' },
      ],
    },
  ];

  const buckets = { world: [], us: [], india: [], stem: [] };

  for (const group of categoryFeeds) {
    const pool = [];
    for (const src of group.sources) {
      try {
        const xml = await fetchText(src.url);
        pool.push(...parseRssItems(xml, group.cat, src.tag, 12));
      } catch (err) {
        console.warn(`[warn] RSS fetch failed (${src.url}): ${err.message}`);
      }
    }
    buckets[group.bucket] = scoreAndPickNews(metrics.deduplicateNews(pool, 0.42), MACRO_GEO_RE, 4);
  }

  // STEM: MIT News Research, NASA Breaking News, Ars Technica Science, ScienceDaily
  const stemFeeds = [
    { tag: 'MIT RESEARCH', url: 'https://news.mit.edu/rss/research' },
    { tag: 'NASA', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss' },
    { tag: 'ARS SCIENCE', url: 'https://feeds.arstechnica.com/arstechnica/science' },
    { tag: 'SCIENCEDAILY', url: 'https://www.sciencedaily.com/rss/top/technology.xml' },
  ];
  const stemPool = [];
  for (const sf of stemFeeds) {
    try {
      const xml = await fetchText(sf.url);
      stemPool.push(...parseRssItems(xml, 'STEM', sf.tag, 6));
    } catch (err) {
      console.warn(`[warn] STEM RSS fetch failed (${sf.url}): ${err.message}`);
    }
  }
  const stemClean = stemPool.filter((item) => !STEM_NOISE_RE.test(`${item.title} ${item.summary}`));
  const stemBase = stemClean.length >= 4 ? stemClean : stemPool;
  const stemDedup = metrics.deduplicateNews(stemBase, 0.30);
  const stemCandidates = stemDedup.length >= 4 ? stemDedup : metrics.deduplicateNews(stemBase, 0.42);
  buckets.stem = scoreAndPickNews(stemCandidates, BREAKTHROUGH_RE, 4);
  return buckets;
}

async function fetchMarketDrivers() {
  const sources = {
    us: [
      { cat: 'US', tag: 'CNBC ECONOMY', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258' },
      { cat: 'US', tag: 'CNBC MARKETS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664' },
      { cat: 'US', tag: 'CNBC EARNINGS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135' },
      { cat: 'US', tag: 'CNBC WORLD', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362' },
      { cat: 'US', tag: 'BBC BUSINESS', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
      { cat: 'US', tag: 'MARKETWATCH', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories' },
    ],
    india: [
      { cat: 'INDIA', tag: 'LIVEMINT', url: 'https://www.livemint.com/rss/markets' },
      { cat: 'INDIA', tag: 'LIVEMINT ECONOMY', url: 'https://www.livemint.com/rss/economy' },
      { cat: 'INDIA', tag: 'ECONOMIC TIMES', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
    ],
    crypto: [
      { cat: 'CRYPTO', tag: 'THE BLOCK', url: 'https://www.theblock.co/rss.xml' },
      { cat: 'CRYPTO', tag: 'COINTELEGRAPH', url: 'https://cointelegraph.com/rss' },
    ],
    commodities: [
      { cat: 'COMMODITIES', tag: 'CNBC ENERGY', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19836768' },
      { cat: 'COMMODITIES', tag: 'CNBC MARKETS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664' },
    ],
  };
  const out = {};
  await Promise.all(Object.entries(sources).map(async ([k, feeds]) => {
    const pool = [];
    for (const cfg of feeds) {
      try {
        const xml = await fetchText(cfg.url, 10000);
        pool.push(...parseRssItems(xml, cfg.cat, cfg.tag, 15));
      } catch (err) {
        console.warn(`[warn] Market drivers RSS failed (${k}/${cfg.tag}): ${err.message}`);
      }
    }
    const scoreRe = k === 'us'
      ? US_CATALYST_RE
      : k === 'india'
        ? INDIA_CATALYST_RE
        : k === 'commodities'
          ? COMMODITY_CATALYST_RE
          : k === 'crypto'
            ? CRYPTO_CATALYST_RE
            : ECON_CATALYST_RE;
    let marketFiltered = pool;
    if (k === 'us') {
      marketFiltered = pool.filter((item) => !US_EXCLUDE_RE.test(`${item.title} ${item.summary}`));
    } else if (k === 'india') {
      const anchored = pool.filter((item) => INDIA_ANCHOR_RE.test(`${item.title} ${item.summary}`));
      if (anchored.length >= 3) marketFiltered = anchored;
    } else if (k === 'commodities') {
      const cleanComm = pool.filter((item) => !COMMODITY_EXCLUDE_RE.test(`${item.title} ${item.summary}`));
      if (cleanComm.length >= 3) marketFiltered = cleanComm;
    }
    const deduped = metrics.deduplicateNews(marketFiltered.length >= 3 ? marketFiltered : pool, 0.42);
    const noJunk = deduped.filter((item) => !DRIVER_JUNK_RE.test(`${item.title} ${item.summary}`));
    const cleanPool = noJunk.length >= 5 ? noJunk : deduped;
    const relevant = cleanPool.filter((item) => scoreNewsText(`${item.title} ${item.summary}`, scoreRe) > 0);
    const candidatePool = relevant.length >= 5 ? relevant : cleanPool;
    const ranked = scoreAndPickNews(candidatePool, scoreRe, 20, 96, scoreHighImpactDriver);
    const picked = routeDriversToSlots(ranked, 5);
    out[k] = picked.map((p) => ({ title: p.title, summary: p.summary, link: p.link, time: p.time }));
  }));
  return out;
}

const ASTRO_SIGN_SLUGS = [
  { key: 'aries', upper: 'ARIES', slug: 'aries' },
  { key: 'taurus', upper: 'TAURUS', slug: 'taurus' },
  { key: 'gemini', upper: 'GEMINI', slug: 'gemini' },
  { key: 'cancer', upper: 'CANCER', slug: 'cancer' },
  { key: 'leo', upper: 'LEO', slug: 'leo' },
  { key: 'virgo', upper: 'VIRGO', slug: 'virgo' },
  { key: 'libra', upper: 'LIBRA', slug: 'libra' },
  { key: 'scorpio', upper: 'SCORPIO', slug: 'scorpio' },
  { key: 'sagittarius', upper: 'SAGITTARIUS', slug: 'sagittarius' },
  { key: 'capricorn', upper: 'CAPRICORN', slug: 'capricorn' },
  { key: 'aquarius', upper: 'AQUARIUS', slug: 'aquarius' },
  { key: 'pisces', upper: 'PISCES', slug: 'pisces' },
];

function getIstDateYmd(offsetDays = 0) {
  const dt = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

function stripHtmlClean(raw = '') {
  return decodeXmlEntities(
    raw
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
  );
}

function parseGaneshaSpeaksHtml(html, targetDate) {
  const cleanHtml = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ');

  const text = stripHtmlClean(cleanHtml);
  const luckyNumDom = cleanHtml.match(/Lucky\s*Number[\s\S]{0,120}?<span[^>]*>\s*(\d{1,2})\s*<\/span>/i);
  const luckyColDom = cleanHtml.match(/Lucky\s*Colou?r[\s\S]{0,120}?<span[^>]*>\s*([^<]{1,32}?)\s*<\/span>/i);
  const luckyNumMatch = luckyNumDom || text.match(/Lucky\s*Number\s*[:\-]?\s*(\d{1,2})/i);
  const luckyColMatch = luckyColDom || text.match(/Lucky\s*Colou?r\s*[:\-]?\s*([A-Za-z][A-Za-z\s,&/-]{1,28}?)(?=\s+(?:Lucky|Remedy|Today|Tomorrow|Love|Career|Finance|Health|Overall|Taurus|Aries|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces|$))/i);

  // Primary GaneshaSpeaks DOM: .horoscope-content main block + .area-list-content cards
  let domOverall = null;
  const mainBlockMatch = cleanHtml.match(/<div[^>]*class="[^"]*horoscope-description[^"]*"[^>]*>[\s\S]*?<\/div>\s*([\s\S]*?)(?=<div[^>]*class="[^"]*(?:horoscope-strip|lucky-color-number|daily-horoscopes-by-areas-of-life-block)[^"]*")/i);
  if (mainBlockMatch && mainBlockMatch[1]) {
    const cleaned = stripHtmlClean(mainBlockMatch[1]);
    if (cleaned.length >= 25) domOverall = cleaned;
  }

  const areaMap = {};
  for (const m of cleanHtml.matchAll(/<div[^>]*class="[^"]*area-list-heading[^"]*"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const heading = stripHtmlClean(m[1]).toLowerCase();
    const body = stripHtmlClean(m[2]);
    if (body.length < 20) continue;
    if (/love|relationship/.test(heading)) areaMap.relationships = body;
    else if (/health|well-being|wellness/.test(heading)) areaMap.health = body;
    else if (/money|finance/.test(heading)) areaMap.finance = body;
    else if (/career|business|work|profession/.test(heading)) areaMap.career = body;
  }

  const extractSection = (patterns) => {
    for (const pat of patterns) {
      const m = cleanHtml.match(pat);
      if (m && m[1]) {
        const cleaned = stripHtmlClean(m[1]);
        if (cleaned.length >= 25) return cleaned;
      }
    }
    return null;
  };

  const overall = domOverall || extractSection([
    /<p[^>]*class="[^"]*horoscope[^"]*"[^>]*>([\s\S]*?)<\/p>/i,
    /(?:General|Daily|Overall)\s*(?:Horoscope|Prediction|Outlook)?\s*<\/h[1-6]>\s*(?:<[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i,
    /<div[^>]*id="[^"]*horoscope[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i,
  ]);
  const career = areaMap.career || extractSection([
    /(?:Career|Profession|Work|Business)[^<]{0,30}<\/h[1-6]>\s*(?:<[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i,
    /<strong[^>]*>\s*(?:Career|Work)[^<]*<\/strong>\s*[:\-]?\s*([\s\S]{25,600}?)(?:<\/p>|<br|<\/div>)/i,
  ]);
  const finance = areaMap.finance || extractSection([
    /(?:Finance|Money|Wealth)[^<]{0,30}<\/h[1-6]>\s*(?:<[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i,
    /<strong[^>]*>\s*(?:Finance|Money)[^<]*<\/strong>\s*[:\-]?\s*([\s\S]{25,600}?)(?:<\/p>|<br|<\/div>)/i,
  ]);
  const relationships = areaMap.relationships || extractSection([
    /(?:Love|Relationship|Relationships|Romance)[^<]{0,30}<\/h[1-6]>\s*(?:<[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i,
    /<strong[^>]*>\s*(?:Love|Relationship)[^<]*<\/strong>\s*[:\-]?\s*([\s\S]{25,600}?)(?:<\/p>|<br|<\/div>)/i,
  ]);
  const health = areaMap.health || extractSection([
    /(?:Health|Wellness|Fitness)[^<]{0,30}<\/h[1-6]>\s*(?:<[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i,
    /<strong[^>]*>\s*(?:Health|Wellness)[^<]*<\/strong>\s*[:\-]?\s*([\s\S]{25,600}?)(?:<\/p>|<br|<\/div>)/i,
  ]);

  // Fallback paragraph scan if structured headings vary
  let fallbackPara = overall;
  if (!fallbackPara) {
    const paras = [...cleanHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtmlClean(m[1]))
      .filter((p) => p.length >= 60 && !/cookie|privacy|subscribe|ganeshaspeaks|copyright/i.test(p));
    fallbackPara = paras[0] || null;
  }

  if (!fallbackPara && !career && !finance) {
    return null;
  }

  return {
    source: 'GaneshaSpeaks',
    date: targetDate,
    stale: false,
    fetchedAt: new Date().toISOString(),
    luckyNumber: luckyNumMatch ? parseInt(luckyNumMatch[1], 10) : null,
    luckyColor: luckyColMatch ? stripHtmlClean(luckyColMatch[1]) || null : null,
    overall: fallbackPara || career || finance,
    career: career || fallbackPara,
    finance: finance || fallbackPara,
    relationships: relationships || fallbackPara,
    health: health || fallbackPara,
  };
}

async function fetchGaneshaSignDay(signObj, dayKey) {
  const isToday = dayKey === 'today';
  const targetDate = getIstDateYmd(isToday ? 0 : 1);
  const pathSeg = isToday ? 'daily-horoscope' : 'tomorrow-horoscope';
  const url = `https://www.ganeshaspeaks.com/horoscopes/${pathSeg}/${signObj.slug}/`;

  try {
    const { status, text: html } = await fetchTextWithRetry(url, 3, 12000);
    const parsed = parseGaneshaSpeaksHtml(html, targetDate);
    if (parsed) {
      if (signObj.key === 'taurus') {
        console.log(`[astro] taurus/${dayKey}: HTTP ${status}, source=${parsed.source}, luckyNumber=${parsed.luckyNumber}, luckyColor=${parsed.luckyColor}`);
      }
      return parsed;
    }
    throw new Error(`HTTP ${status} but unable to parse GaneshaSpeaks blocks`);
  } catch (err) {
    console.warn(`[warn] GaneshaSpeaks fetch failed (${signObj.slug}/${dayKey}): ${err.message}`);
    return null;
  }
}

async function fetchAllAstro() {
  const astro = {};
  for (const s of ASTRO_SIGN_SLUGS) {
    const [todayData, tomorrowData] = await Promise.all([
      fetchGaneshaSignDay(s, 'today'),
      fetchGaneshaSignDay(s, 'tomorrow'),
    ]);
    astro[s.key] = {
      today: todayData,
      tomorrow: tomorrowData,
    };
  }
  return astro;
}

function computeSupportResistance(candles, spotPrice, decimals = 2) {
  const round = (v) => metrics.roundNum(v, decimals);
  if (!Array.isArray(candles) || candles.length < 3 || !Number.isFinite(spotPrice)) {
    return {
      support: [round(spotPrice * 0.985), round(spotPrice * 0.97), round(spotPrice * 0.95)],
      resistance: [round(spotPrice * 1.015), round(spotPrice * 1.03), round(spotPrice * 1.05)],
    };
  }
  const recent = candles.slice(-20);
  const sma20 = recent.reduce((acc, c) => acc + c.close, 0) / recent.length;
  const last = recent[recent.length - 1];
  const pivot = (last.high + last.low + last.close) / 3;

  const below = [pivot, sma20, ...recent.map((c) => c.low)]
    .filter((v) => Number.isFinite(v) && v < spotPrice * 0.999)
    .sort((a, b) => b - a);
  const above = [pivot, sma20, ...recent.map((c) => c.high)]
    .filter((v) => Number.isFinite(v) && v > spotPrice * 1.001)
    .sort((a, b) => a - b);

  const pickDistinct = (arr, fallbacks) => {
    const out = [];
    for (const v of arr) {
      if (out.every((existing) => Math.abs(existing - v) / Math.max(1e-6, spotPrice) >= 0.004)) {
        out.push(round(v));
      }
      if (out.length === 3) break;
    }
    let idx = 0;
    while (out.length < 3 && idx < fallbacks.length) {
      out.push(round(fallbacks[idx]));
      idx += 1;
    }
    return out;
  };

  return {
    support: pickDistinct(below, [spotPrice * 0.985, spotPrice * 0.97, spotPrice * 0.95]),
    resistance: pickDistinct(above, [spotPrice * 1.015, spotPrice * 1.03, spotPrice * 1.05]),
  };
}

function computeRegimeProbabilities({ changePct, fgScore, vol1dPct }) {
  const res = metrics.computeRegimeProbabilities({ changePct, fgScore, vol1dPct });
  return {
    regimeProbs: res.regimeProbs,
    regimeType: res.regimeType,
  };
}

function enrichAssetMap(assetMap, market, vixVal, fearGreedVal, decimalsFn = () => 2, marketDriversList = null, cuesObj = null) {
  if (!assetMap || typeof assetMap !== 'object') return {};
  const currency = market === 'india' ? '₹' : '$';
  const isCrypto = market === 'crypto';
  const out = {};
  for (const [key, q] of Object.entries(assetMap)) {
    if (!q || typeof q.price !== 'number') {
      out[key] = q;
      continue;
    }
    const dec = decimalsFn(key, q);
    const computed = metrics.computeAssetMetrics({
      market,
      key,
      symbol: q.symbol || key,
      spotPrice: q.price,
      changePct: q.changePct || 0,
      sessionLow: q.dayLow,
      sessionHigh: q.dayHigh,
      candles: q.candles,
      vix: vixVal,
      fearGreed: fearGreedVal,
      cues: cuesObj,
      drivers: marketDriversList,
      tradingDays: isCrypto ? 365 : 252,
      currency,
      decimals: dec,
      isCrypto,
    });
    const regime = {
      regimeProbs: computed.regimeProbabilities.regimeProbs,
      regimeType: computed.regimeType,
    };
    const sr = computeSupportResistance(q.candles, q.price, dec);
    const fallbackDrivers = computed.drivers.map((txt, idx) => ({
      title: ['Macro & Flows', 'Catalyst & Policy', 'Risk & Volatility'][idx] || 'Market Driver',
      summary: txt,
    }));
    const newsDrivers = Array.isArray(marketDriversList) ? marketDriversList.slice(0, 5).map((d) => ({ title: d.title, summary: d.summary })) : [];
    const structuredDrivers = newsDrivers.length >= 3
      ? newsDrivers
      : [
          newsDrivers[0] || fallbackDrivers[0],
          newsDrivers[1] || fallbackDrivers[1],
          newsDrivers[2] || fallbackDrivers[2],
        ].filter(Boolean);
    out[key] = {
      ...q,
      dayLow: computed.sessionLow,
      dayHigh: computed.sessionHigh,
      regimeType: regime.regimeType,
      regimeProbs: regime.regimeProbs,
      regimeProbabilities: computed.regimeProbabilities,
      support: sr.support,
      resistance: sr.resistance,
      vol: computed.vol,
      drivers: structuredDrivers,
    };
  }
  return out;
}

async function fetchNseFiiDii() {
  try {
    const res = await fetch('https://www.nseindia.com/api/fiidiiTradeReact', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
        Referer: 'https://www.nseindia.com/',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    const fii = rows.find((r) => /fii|fpi/i.test(String(r?.category || '')));
    const dii = rows.find((r) => /dii/i.test(String(r?.category || '')));
    const parseNum = (v) => {
      const n = Number(String(v ?? '').replace(/,/g, ''));
      return Number.isFinite(n) ? n : null;
    };
    return {
      date: fii?.date || dii?.date || null,
      fiiNetCr: parseNum(fii?.netValue),
      fiiBuyCr: parseNum(fii?.buyValue),
      fiiSellCr: parseNum(fii?.sellValue),
      diiNetCr: parseNum(dii?.netValue),
      diiBuyCr: parseNum(dii?.buyValue),
      diiSellCr: parseNum(dii?.sellValue),
    };
  } catch (err) {
    console.warn(`[warn] NSE FII/DII fetch failed: ${err.message}`);
    return null;
  }
}

async function main() {
  console.log('Fetching live markets, crypto, forex, FII/DII, news, astro, and panchang...');

  const [indiaSource, usSource, commSource, cryptoSource, forex, fiiDii, newsBuckets, marketDrivers, astro] = await Promise.all([
    fetchYahooBatch(INDIA_SYMBOLS, () => 2),
    fetchYahooBatch(US_SYMBOLS, () => 2, true),
    fetchYahooBatch(COMMODITY_SYMBOLS, (k) => (k === 'NATGAS' ? 3 : 2), true),
    fetchCrypto(),
    fetchForex(),
    fetchNseFiiDii(),
    fetchNews(),
    fetchMarketDrivers(),
    fetchAllAstro(),
  ]);

  const indiaVix = indiaSource?.INDIAVIX?.price ?? null;
  const usVix = usSource?.VIX?.price ?? null;
  const cryptoFg = cryptoSource?.fearGreed?.value ?? null;
  const usdInr = indiaSource?.USDINR?.price ?? forex?.rates?.INR ?? null;
  const btcUsd = cryptoSource?.assets?.BTC?.price ?? null;

  const cues = {
    us: {
      tnx10y: usSource?.TNX10Y?.price ?? null,
      tnxChangePct: usSource?.TNX10Y?.changePct ?? null,
      yield2y: usSource?.YIELD2Y?.price ?? null,
      yield2yChangePct: usSource?.YIELD2Y?.changePct ?? null,
      dxy: usSource?.DXY?.price ?? null,
      dxyChangePct: usSource?.DXY?.changePct ?? null,
      brent: commSource?.BRENT?.price ?? null,
      brentChangePct: commSource?.BRENT?.changePct ?? null,
      gold: commSource?.GOLD?.price ?? null,
      goldChangePct: commSource?.GOLD?.changePct ?? null,
      futuresDelta: usSource?.ES_FUT?.changePct ?? usSource?.SPY?.changePct ?? null,
      vix3m: usSource?.VIX3M?.price ?? null,
      vvix: usSource?.VVIX?.price ?? null,
      move: usSource?.MOVE?.price ?? null,
    },
    india: {
      giftNifty: indiaSource?.NIFTY50?.price ?? null,
      giftNiftyChangePct: indiaSource?.NIFTY50?.changePct ?? null,
      usdInr: usdInr != null ? metrics.roundNum(usdInr, 2) : null,
      usdInrChangePct: indiaSource?.USDINR?.changePct ?? null,
      brent: commSource?.BRENT?.price ?? null,
      brentChangePct: commSource?.BRENT?.changePct ?? null,
      usSpyClose: usSource?.SPY?.price ?? null,
      usSpyChangePct: usSource?.SPY?.changePct ?? null,
      tnx10y: usSource?.TNX10Y?.price ?? null,
      tnxChangePct: usSource?.TNX10Y?.changePct ?? null,
      dxy: usSource?.DXY?.price ?? null,
      dxyChangePct: usSource?.DXY?.changePct ?? null,
      gold: commSource?.GOLD?.price ?? null,
      goldChangePct: commSource?.GOLD?.changePct ?? null,
      fiiNetCr: fiiDii?.fiiNetCr ?? null,
      diiNetCr: fiiDii?.diiNetCr ?? null,
      fiiDiiDate: fiiDii?.date ?? null,
    },
    crypto: {
      usdInr: usdInr != null ? metrics.roundNum(usdInr, 2) : null,
      btcInr: btcUsd != null && usdInr != null ? metrics.roundNum(btcUsd * usdInr, 0) : null,
      btcChangePct: cryptoSource?.assets?.BTC?.changePct ?? null,
      totalMarketCapUsd: cryptoSource?.global?.totalMarketCapUsd ?? null,
      mcapChangePct: cryptoSource?.global?.mcapChangePct ?? null,
      btcDominance: cryptoSource?.global?.btcDominance ?? null,
      dxy: usSource?.DXY?.price ?? null,
      dxyChangePct: usSource?.DXY?.changePct ?? null,
      tnx10y: usSource?.TNX10Y?.price ?? null,
      tnxChangePct: usSource?.TNX10Y?.changePct ?? null,
      qqq: usSource?.QQQ?.price ?? null,
      qqqChangePct: usSource?.QQQ?.changePct ?? null,
      futuresDelta: usSource?.ES_FUT?.changePct ?? usSource?.SPY?.changePct ?? null,
      fearGreed: cryptoSource?.fearGreed ?? null,
    },
    commodities: {
      dxy: usSource?.DXY?.price ?? null,
      dxyChangePct: usSource?.DXY?.changePct ?? null,
      futuresDelta: usSource?.ES_FUT?.changePct ?? usSource?.SPY?.changePct ?? null,
      vix: usSource?.VIX?.price ?? null,
      vixChangePct: usSource?.VIX?.changePct ?? null,
      eurUsd: usSource?.EURUSD?.price ?? null,
      eurUsdChangePct: usSource?.EURUSD?.changePct ?? null,
      hyg: usSource?.HYG?.price ?? null,
      hygChangePct: usSource?.HYG?.changePct ?? null,
      usSpyClose: usSource?.SPY?.price ?? null,
      usSpyChangePct: usSource?.SPY?.changePct ?? null,
    },
  };

  const india = enrichAssetMap(
    indiaSource,
    'india',
    indiaVix,
    indiaVix != null ? metrics.computeMarketSentiment(indiaVix, indiaSource?.NIFTY50?.changePct ?? 0, 16.5) : null,
    () => 2,
    marketDrivers.india,
    cues.india
  );
  const us = enrichAssetMap(
    usSource,
    'us',
    usVix,
    usVix != null ? metrics.computeMarketSentiment(usVix, usSource?.SP500?.changePct ?? 0, 18.0) : null,
    () => 2,
    marketDrivers.us,
    cues.us
  );
  const commodities = enrichAssetMap(
    commSource,
    'commodities',
    usVix,
    usVix != null ? metrics.computeMarketSentiment(usVix, 0, 18.0) : null,
    (k) => (k === 'NATGAS' ? 3 : 2),
    marketDrivers.commodities,
    cues.commodities
  );
  const crypto = {
    ...cryptoSource,
    assets: enrichAssetMap(
      cryptoSource.assets,
      'crypto',
      55,
      cryptoFg,
      (k, q) => (['DOGE', 'ADA', 'XRP'].includes(k) || (q.price && q.price < 10) ? 4 : 2),
      marketDrivers.crypto,
      cues.crypto
    ),
  };

  const panchang = {
    today: metrics.computePanchang(new Date()),
    tomorrow: metrics.computePanchang(new Date(Date.now() + 86400000)),
  };

  let prevPayload = null;
  try {
    prevPayload = JSON.parse(await readFile(OUT_FILE, 'utf8'));
  } catch {
    // No prior digest.json to fall back on
  }

  const finalIndia = Object.keys(india).length ? india : (prevPayload?.india || india);
  const finalUs = Object.keys(us).length ? us : (prevPayload?.us || us);
  const finalCommodities = Object.keys(commodities).length ? commodities : (prevPayload?.commodities || commodities);
  const finalCryptoAssets = Object.keys(crypto.assets).length ? crypto.assets : (prevPayload?.crypto?.assets || crypto.assets);
  const finalCrypto = {
    ...crypto,
    assets: finalCryptoAssets,
    fearGreed: crypto.fearGreed || prevPayload?.crypto?.fearGreed || null,
  };
  const finalForex = forex || prevPayload?.forex || null;
  const hasAnyNews = newsBuckets && (newsBuckets.world?.length || newsBuckets.us?.length || newsBuckets.india?.length || newsBuckets.stem?.length);
  const finalNews = hasAnyNews ? newsBuckets : (prevPayload?.news || { world: [], us: [], india: [], stem: [] });
  const hasAnyAstro = astro && Object.values(astro).some((s) => s && (s.today || s.tomorrow));
  const finalAstro = hasAnyAstro ? astro : (prevPayload?.astro || astro);

  if (!Object.keys(finalIndia).length && !Object.keys(finalUs).length && !Object.keys(finalCommodities).length && !Object.keys(finalCryptoAssets).length) {
    throw new Error('All upstream market fetches failed and no cached digest.json was available');
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    india: finalIndia,
    us: finalUs,
    commodities: finalCommodities,
    crypto: finalCrypto,
    cues,
    marketDrivers,
    forex: finalForex,
    astro: finalAstro,
    panchang,
    news: finalNews,
  };

  const jsonOut = JSON.stringify(payload, null, 2) + '\n';
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, jsonOut, 'utf8');
  await writeFile(LEGACY_FILE, jsonOut, 'utf8');

  const newsCount = Array.isArray(payload.news)
    ? payload.news.length
    : (payload.news.world.length + payload.news.us.length + payload.news.india.length + payload.news.stem.length);
  console.log(
    `Wrote ${OUT_FILE} — India: ${Object.keys(payload.india).length}, US: ${Object.keys(payload.us).length}, Commodities: ${Object.keys(payload.commodities).length}, Crypto: ${Object.keys(payload.crypto.assets).length}, Astro: ${Object.keys(payload.astro).length}, News: ${newsCount}`
  );
}

main().catch((err) => {
  console.error('Fatal error in fetch-data.mjs:', err);
  process.exit(1);
});
