#!/usr/bin/env node
/**
 * Daily Live Data Engine for Markets Daily Brief
 * Zero paid API keys. Runs on Node.js 20+ (and Bun).
 * Fetches quotes, 90-day OHLC candles, Forex, Crypto F&G, and World News RSS,
 * and writes data/live-brief.json.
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

async function fetchText(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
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

async function fetchYahooBatch(items, decimalsFn = () => 2) {
  const out = {};
  const results = await Promise.allSettled(
    items.map(async (item) => {
      const dec = decimalsFn(item.key);
      const quote = await fetchYahooChart(item.symbol, dec);
      return { item, quote };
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
        result.assets[coin.key] = {
          id: coin.id,
          symbol: coin.yahoo,
          price: q.price,
          changePct: q.changePct,
          candles: q.candles,
        };
      } else {
        const clamped = metrics.clampSessionRange(result.assets[coin.key].price, q.dayLow, q.dayHigh);
        result.assets[coin.key].candles = q.candles;
        result.assets[coin.key].dayLow = clamped.low;
        result.assets[coin.key].dayHigh = clamped.high;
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

  return result;
}

async function fetchForex() {
  try {
    const data = await fetchJson('https://open.er-api.com/v6/latest/USD');
    if (data?.rates) {
      const rates = {};
      for (const code of FX_CODES) {
        if (typeof data.rates[code] === 'number') {
          rates[code] = data.rates[code];
        }
      }
      return {
        base: 'USD',
        updatedUtc: data.time_last_update_utc || new Date().toUTCString(),
        rates,
      };
    }
  } catch (err) {
    console.warn(`[warn] Forex primary fetch failed: ${err.message}`);
  }
  try {
    const data2 = await fetchJson('https://api.frankfurter.app/latest?from=USD');
    if (data2?.rates) {
      const rates = {};
      for (const code of FX_CODES) {
        if (typeof data2.rates[code] === 'number') {
          rates[code] = data2.rates[code];
        }
      }
      return {
        base: 'USD',
        updatedUtc: data2.date || new Date().toUTCString(),
        rates,
      };
    }
  } catch (err) {
    console.warn(`[warn] Forex Frankfurter fallback failed: ${err.message}`);
  }
  return null;
}

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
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
    const linkRaw = raw.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '';
    const pubRaw = raw.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
    const sourceRaw = raw.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';

    let title = decodeXmlEntities(titleRaw);
    if (!title || !isEnglishText(title)) continue;
    const tag = decodeXmlEntities(sourceRaw).toUpperCase() || defaultTag;
    let summary = decodeXmlEntities(descRaw);
    if (!summary || summary === title || !isEnglishText(summary)) {
      summary = `${tag} briefing: ${title}`;
    }
    if (summary.length > 200) {
      summary = `${summary.slice(0, 197).trim()}...`;
    }

    const pubDecoded = decodeXmlEntities(pubRaw);
    const pubTs = Date.parse(pubDecoded) || 0;
    const topicCat = cat === 'STEM' ? 'STEM' : metrics.classifyNewsTopic(title, summary);

    items.push({
      cat: topicCat,
      tag: tag.slice(0, 22),
      title,
      summary,
      time: relativeTimeLabel(pubDecoded),
      link: decodeXmlEntities(linkRaw),
      pubTs,
    });
  }
  return items;
}

const BREAKTHROUGH_RE = /\b(breakthrough|discover|quantum|fusion|ai|model|nasa|space|orbit|telescope|vaccine|crispr|gene|cancer|battery|semiconductor|chip|robot|physics|climate|solar|launch|moon|mars|neural|superconduct)\b/gi;
const MACRO_GEO_RE = /\b(tariff|inflation|fed|federal reserve|fomc|rbi|central bank|interest rate|rate cut|rate hike|gdp|cpi|pce|sanction|treaty|summit|election|parliament|budget|fiscal|oil|opec|brent|wti|trade war|trade deal|war|ceasefire|nato|eu|european union|china|ukraine|russia|iran|israel|gaza|middle east|diplomat|treasury|yield|bond|econom|export|import|defense|defence|nuclear|energy|bank|imf|world bank|policy|minister|president|prime minister|semiconductor|currency|rupee|dollar|recession|deficit|geopolitic|stock|market|wall street|nifty|sensex)\b/gi;
const NOISE_NEWS_RE = /\b(poison seller|apologises|tamasha|celebrity|kardashian|wedding|divorce|horoscope|movie|box office|netflix|spotify|murder|serial killer|rapist|football|soccer|cricket|nba|nfl|taylor swift|shoppers|black friday|macy's|dj their art|budget airline)\b/i;

function scoreNewsText(text, re) {
  const matches = text.match(re);
  return matches ? new Set(matches.map((m) => m.toLowerCase())).size : 0;
}

function scoreAndPickNews(pool, scoreRe, limit = 4) {
  const clean = pool.filter((item) => !NOISE_NEWS_RE.test(`${item.title} ${item.summary}`));
  const base = clean.length >= limit ? clean : pool;
  const now = Date.now();
  const recent = base.filter((item) => item.pubTs && (now - item.pubTs) <= 36 * 3600 * 1000);
  const source = recent.length >= limit ? recent : [...base];

  source.sort((a, b) => {
    const ageHrsA = a.pubTs ? Math.max(0, (now - a.pubTs) / 3600000) : 72;
    const ageHrsB = b.pubTs ? Math.max(0, (now - b.pubTs) / 3600000) : 72;
    const rankA = scoreNewsText(`${a.title} ${a.summary}`, scoreRe) * 2 - ageHrsA * 0.5;
    const rankB = scoreNewsText(`${b.title} ${b.summary}`, scoreRe) * 2 - ageHrsB * 0.5;
    if (rankB !== rankA) return rankB - rankA;
    return (b.pubTs || 0) - (a.pubTs || 0);
  });
  const seen = new Set();
  const out = [];
  for (const item of source) {
    if (out.length >= limit) break;
    if (seen.has(item.title)) continue;
    seen.add(item.title);
    const { pubTs, ...rest } = item;
    out.push(rest);
  }
  return out;
}

async function fetchNews() {
  const categoryFeeds = [
    {
      cat: 'WORLD',
      sources: [
        { tag: 'BBC WORLD', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
        { tag: 'BBC BUSINESS', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
        { tag: 'AL JAZEERA', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
        { tag: 'NPR WORLD', url: 'https://feeds.npr.org/1004/rss.xml' },
      ],
    },
    {
      cat: 'US',
      sources: [
        { tag: 'CNBC MARKETS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664' },
        { tag: 'CNBC ECONOMY', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258' },
        { tag: 'CNBC', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114' },
      ],
    },
    {
      cat: 'INDIA',
      sources: [
        { tag: 'ECON TIMES', url: 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms' },
        { tag: 'ET MARKETS', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
        { tag: 'THE HINDU', url: 'https://www.thehindu.com/news/national/feeder/default.rss' },
      ],
    },
  ];

  const allItems = [];
  const rawPool = [];

  for (const group of categoryFeeds) {
    for (const src of group.sources) {
      try {
        const xml = await fetchText(src.url);
        rawPool.push(...parseRssItems(xml, group.cat, src.tag, 12));
      } catch (err) {
        console.warn(`[warn] RSS fetch failed (${src.url}): ${err.message}`);
      }
    }
  }

  const dedupedMacro = metrics.deduplicateNews(rawPool, 0.42);
  for (const topic of ['WORLD', 'U.S.', 'INDIA']) {
    const topicPool = dedupedMacro.filter((item) => item.cat === topic);
    allItems.push(...scoreAndPickNews(topicPool, MACRO_GEO_RE, 4));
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
  const dedupedStem = metrics.deduplicateNews(stemPool, 0.42);
  allItems.push(...scoreAndPickNews(dedupedStem, BREAKTHROUGH_RE, 4));
  return metrics.deduplicateNews(allItems, 0.42);
}

function computeRegimeProbabilities({ changePct, fgScore, vol1dPct }) {
  const res = metrics.computeRegimeProbabilities({ changePct, fgScore, vol1dPct });
  return {
    regimeProbs: res.regimeProbs,
    regimeType: res.regimeType,
  };
}

function enrichAssetMap(assetMap, market, vixVal, fearGreedVal, decimalsFn = () => 2) {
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
      vix: vixVal,
      fearGreed: fearGreedVal,
      tradingDays: isCrypto ? 365 : 252,
      currency,
      decimals: dec,
      isCrypto,
    });
    const regime = computeRegimeProbabilities({
      changePct: q.changePct || 0,
      fgScore: fearGreedVal,
      vol1dPct: computed.vol?.vol1dPct || 1.1,
    });
    out[key] = {
      ...q,
      dayLow: computed.sessionLow,
      dayHigh: computed.sessionHigh,
      regimeType: regime.regimeType,
      regimeProbs: regime.regimeProbs,
      regimeProbabilities: computed.regimeProbabilities,
      vol: computed.vol,
      drivers: computed.drivers,
    };
  }
  return out;
}

async function readExistingBrief() {
  for (const filePath of [OUT_FILE, LEGACY_FILE]) {
    try {
      const raw = await readFile(filePath, 'utf8');
      return JSON.parse(raw);
    } catch {
      // try next fallback
    }
  }
  return null;
}

async function main() {
  console.log('Fetching live markets, crypto, forex, news, and panchang...');
  const prev = await readExistingBrief();

  const [indiaRaw, usRaw, commoditiesRaw, cryptoRaw, forex, news] = await Promise.all([
    fetchYahooBatch(INDIA_SYMBOLS, () => 2),
    fetchYahooBatch(US_SYMBOLS, () => 2),
    fetchYahooBatch(COMMODITY_SYMBOLS, (k) => (k === 'NATGAS' ? 3 : 2)),
    fetchCrypto(),
    fetchForex(),
    fetchNews(),
  ]);

  const indiaSource = Object.keys(indiaRaw).length ? indiaRaw : prev?.india || {};
  const usSource = Object.keys(usRaw).length ? usRaw : prev?.us || {};
  const commSource = Object.keys(commoditiesRaw).length ? commoditiesRaw : prev?.commodities || {};
  const cryptoSource = Object.keys(cryptoRaw.assets).length
    ? cryptoRaw
    : prev?.crypto || { assets: {}, fearGreed: null };

  const indiaVix = indiaSource?.INDIAVIX?.price || 16.5;
  const usVix = usSource?.VIX?.price || 18.0;
  const cryptoFg = cryptoSource?.fearGreed?.value ?? 50;

  const india = enrichAssetMap(indiaSource, 'india', indiaVix, 55, () => 2);
  const us = enrichAssetMap(usSource, 'us', usVix, 45, () => 2);
  const commodities = enrichAssetMap(commSource, 'commodities', usVix, 55, (k) => (k === 'NATGAS' ? 3 : 2));
  const crypto = {
    ...cryptoSource,
    assets: enrichAssetMap(
      cryptoSource.assets,
      'crypto',
      55,
      cryptoFg,
      (k, q) => (['DOGE', 'ADA', 'XRP'].includes(k) || (q.price && q.price < 10) ? 4 : 2)
    ),
  };

  const panchang = {
    today: metrics.computePanchang(new Date()),
    tomorrow: metrics.computePanchang(new Date(Date.now() + 86400000)),
  };

  const payload = {
    generatedAt: new Date().toISOString(),
    india,
    us,
    commodities,
    crypto,
    forex: forex || prev?.forex || null,
    panchang,
    news: news.length ? news : prev?.news || [],
  };

  const jsonOut = JSON.stringify(payload, null, 2) + '\n';
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, jsonOut, 'utf8');
  await writeFile(LEGACY_FILE, jsonOut, 'utf8');

  console.log(
    `Wrote ${OUT_FILE} — India: ${Object.keys(payload.india).length}, US: ${Object.keys(payload.us).length}, Commodities: ${Object.keys(payload.commodities).length}, Crypto: ${Object.keys(payload.crypto.assets).length}, News: ${payload.news.length}`
  );
}

main().catch((err) => {
  console.error('Fatal error in fetch-data.mjs:', err);
  process.exit(1);
});
