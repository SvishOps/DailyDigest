#!/usr/bin/env node
/**
 * DailyDigest Options Chain & Implied Volatility Engine v2.0.0 (scripts/fetch-options.mjs)
 * Zero paid API keys. Fetches live/delayed options chains & IV diagnostics across:
 *   - U.S. ETFs & Stocks (SPY, QQQ, DIA, IWM, Mag-7): CBOE delayed JSON
 *   - Crypto (BTC, ETH): Deribit public API (chain + DVOL + perp funding/OI/basis)
 *   - Indian Indices & Stocks (NIFTY, BANKNIFTY, RELIANCE, HDFCBANK, TCS, INFY, ICICIBANK, SBIN, ITC):
 *     best-effort NSE cookie-warmed Option Chain API; fails closed cleanly when IP-blocked
 *   - Commodities (GOLD, WTI, BRENT, SILVER, NATGAS, COPPER): ^GVZ / ^OVX IV index summaries
 *
 * Writes compact, UI-ready data/options.json.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import optionsEngine from '../shared/options.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIGEST_PATH = path.join(ROOT, 'data', 'digest.json');
const OUT_PATH = path.join(ROOT, 'data', 'options.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const US_TICKERS = ['SPY', 'QQQ', 'DIA', 'IWM', 'NVDA', 'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA'];
const CRYPTO_TICKERS = ['BTC', 'ETH'];
const INDIA_INDICES = [
  { key: 'NIFTYBEES', nseSymbol: 'NIFTY', display: 'NIFTY 50 Index Options', lotSize: 75 },
  { key: 'BANKBEES', nseSymbol: 'BANKNIFTY', display: 'BANKNIFTY Index Options', lotSize: 30 }
];
const INDIA_STOCKS = [
  { key: 'RELIANCE', nseSymbol: 'RELIANCE', lotSize: 250 },
  { key: 'HDFCBANK', nseSymbol: 'HDFCBANK', lotSize: 550 },
  { key: 'TCS', nseSymbol: 'TCS', lotSize: 175 },
  { key: 'INFY', nseSymbol: 'INFY', lotSize: 400 },
  { key: 'ICICIBANK', nseSymbol: 'ICICIBANK', lotSize: 700 },
  { key: 'SBIN', nseSymbol: 'SBIN', lotSize: 750 },
  { key: 'ITC', nseSymbol: 'ITC', lotSize: 1600 }
];

function parseOccOption(occ) {
  // e.g. SPY261231C00735000 or NVDA270115P00140000
  const m = String(occ || '').match(/^([A-Z.]+)(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/);
  if (!m) return null;
  const expiry = `20${m[2]}-${m[3]}-${m[4]}`;
  const dte = (Date.parse(expiry + 'T21:00:00Z') - Date.now()) / 86400000;
  return {
    root: m[1],
    expiry,
    dte,
    type: m[5] === 'C' ? 'call' : 'put',
    strike: Number(m[6]) / 1000
  };
}

function parseDeribitOption(name) {
  // e.g. BTC-26MAR27-90000-C
  const m = String(name || '').match(/^([A-Z]+)-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:\.\d+)?)-([CP])$/);
  if (!m) return null;
  const monthMap = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
  const mo = monthMap[m[3]];
  if (!mo) return null;
  const day = m[2].padStart(2, '0');
  const expiry = `20${m[4]}-${mo}-${day}`;
  const dte = (Date.parse(expiry + 'T08:00:00Z') - Date.now()) / 86400000;
  return {
    currency: m[1],
    expiry,
    dte,
    strike: Number(m[5]),
    type: m[6] === 'C' ? 'call' : 'put'
  };
}

async function fetchCboeOptions(symbol, rv20, rfAnnual) {
  const url = `https://cdn.cboe.com/api/global/delayed_quotes/options/${encodeURIComponent(symbol)}.json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: 'https://www.cboe.com/', Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  if (!res.ok) throw new Error(`CBOE HTTP ${res.status} for ${symbol}`);
  const json = await res.json();
  const data = json?.data;
  const spot = Number(data?.current_price);
  const rawOpts = Array.isArray(data?.options) ? data.options : [];
  if (!(spot > 0) || !rawOpts.length) throw new Error(`Empty CBOE chain for ${symbol}`);

  const contracts = [];
  for (const o of rawOpts) {
    const parsed = parseOccOption(o.option);
    if (!parsed || parsed.dte < 0.2 || parsed.dte > 240) continue;
    if (Math.abs(parsed.strike - spot) / spot > 0.35) continue;
    contracts.push({
      expiry: parsed.expiry,
      dte: parsed.dte,
      strike: parsed.strike,
      type: parsed.type,
      bid: Number.isFinite(o.bid) ? o.bid : null,
      ask: Number.isFinite(o.ask) ? o.ask : null,
      mid: Number.isFinite(o.bid) && Number.isFinite(o.ask) && o.ask > 0 ? 0.5 * (o.bid + o.ask) : null,
      last: Number.isFinite(o.last_trade_price) ? o.last_trade_price : null,
      iv: Number.isFinite(o.iv) && o.iv > 0 && o.iv < 5 ? o.iv : null,
      delta: Number.isFinite(o.delta) ? o.delta : null,
      gamma: Number.isFinite(o.gamma) ? o.gamma : null,
      oi: Number.isFinite(o.open_interest) ? o.open_interest : 0,
      volume: Number.isFinite(o.volume) ? o.volume : 0
    });
  }
  const analyzed = optionsEngine.analyzeOptionChain({
    spot,
    riskFreeRate: rfAnnual,
    contractSize: 100,
    rv20,
    contracts
  });
  if (!analyzed) throw new Error(`No analyzable contracts for ${symbol}`);
  return {
    symbol,
    source: 'CBOE Delayed',
    chainAvailable: true,
    spot: Number(spot.toFixed(2)),
    currency: '$',
    timestamp: data?.timestamp || new Date().toISOString(),
    ...analyzed
  };
}

async function fetchDeribitOptions(currency, rv20, ivHistory) {
  const url = `https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${currency}&kind=option`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Deribit HTTP ${res.status} for ${currency}`);
  const json = await res.json();
  const rows = Array.isArray(json?.result) ? json.result : [];
  if (!rows.length) throw new Error(`Empty Deribit chain for ${currency}`);
  const spot = rows.find((r) => Number.isFinite(r.underlying_price) && r.underlying_price > 0)?.underlying_price;
  if (!(spot > 0)) throw new Error(`Missing Deribit underlying price for ${currency}`);

  const contracts = [];
  for (const r of rows) {
    const parsed = parseDeribitOption(r.instrument_name);
    if (!parsed || parsed.dte < 0.2 || parsed.dte > 240) continue;
    const undP = Number.isFinite(r.underlying_price) && r.underlying_price > 0 ? r.underlying_price : spot;
    if (Math.abs(parsed.strike - spot) / spot > 0.45) continue;
    // Deribit prices are quoted in base coin (BTC/ETH) -> convert to USD
    const bidUsd = Number.isFinite(r.bid_price) && r.bid_price > 0 ? r.bid_price * undP : null;
    const askUsd = Number.isFinite(r.ask_price) && r.ask_price > 0 ? r.ask_price * undP : null;
    const markUsd = Number.isFinite(r.mark_price) && r.mark_price > 0 ? r.mark_price * undP : null;
    const ivDec = Number.isFinite(r.mark_iv) && r.mark_iv > 0 ? r.mark_iv / 100 : null;
    contracts.push({
      expiry: parsed.expiry,
      dte: parsed.dte,
      strike: parsed.strike,
      type: parsed.type,
      bid: bidUsd,
      ask: askUsd,
      mid: markUsd || (bidUsd && askUsd ? 0.5 * (bidUsd + askUsd) : null),
      last: Number.isFinite(r.last) && r.last > 0 ? r.last * undP : null,
      iv: ivDec,
      delta: null,
      gamma: null,
      oi: Number.isFinite(r.open_interest) ? r.open_interest : 0,
      volume: Number.isFinite(r.volume) ? r.volume : 0
    });
  }

  const analyzed = optionsEngine.analyzeOptionChain({
    spot,
    riskFreeRate: 0,
    contractSize: 1,
    rv20,
    ivHistory,
    contracts
  });
  if (!analyzed) throw new Error(`No analyzable Deribit contracts for ${currency}`);

  let perp = null;
  try {
    const pRes = await fetch(`https://www.deribit.com/api/v2/public/ticker?instrument_name=${currency}-PERPETUAL`, { signal: AbortSignal.timeout(6000) });
    if (pRes.ok) {
      const pj = (await pRes.json())?.result;
      if (pj) {
        const basis = (Number.isFinite(pj.mark_price) && Number.isFinite(pj.index_price) && pj.index_price > 0)
          ? (pj.mark_price - pj.index_price) / pj.index_price
          : null;
        perp = {
          fundingRate: Number.isFinite(pj.current_funding) ? pj.current_funding : null,
          openInterestUsd: Number.isFinite(pj.open_interest) ? pj.open_interest : null,
          perpBasis: basis
        };
      }
    }
  } catch { /* optional */ }

  return {
    symbol: currency,
    source: 'Deribit Public API',
    chainAvailable: true,
    spot: Number(spot.toFixed(2)),
    currency: '$',
    timestamp: new Date().toISOString(),
    perp,
    ...analyzed
  };
}

async function createNseCookie() {
  try {
    const r0 = await fetch('https://www.nseindia.com/option-chain', {
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(7000)
    });
    const raw = r0.headers.getSetCookie ? r0.headers.getSetCookie() : [r0.headers.get('set-cookie')].filter(Boolean);
    return raw.map((c) => c.split(';')[0]).join('; ');
  } catch {
    return null;
  }
}

async function fetchNseOptionChain(symbol, isIndex, lotSize, cookie, rv20) {
  if (!cookie) throw new Error('NSE cookie warmup blocked/unreachable from host IP');
  const endpoints = [
    `https://www.nseindia.com/api/option-chain-${isIndex ? 'indices' : 'equities'}?symbol=${encodeURIComponent(symbol)}`,
    `https://www.nseindia.com/api/option-chain-v3?type=${isIndex ? 'Indices' : 'Equity'}&symbol=${encodeURIComponent(symbol)}`
  ];
  let data = null;
  let lastErr = null;
  for (const url of endpoints) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://www.nseindia.com/option-chain', Cookie: cookie },
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) { lastErr = new Error(`HTTP ${r.status}`); continue; }
      const json = await r.json();
      if (json?.records?.data?.length) { data = json; break; }
    } catch (e) {
      lastErr = e;
    }
  }
  if (!data) throw lastErr || new Error('Empty NSE option chain');

  const spot = Number(data.records.underlyingValue);
  const contracts = [];
  for (const row of data.records.data) {
    const expRaw = row.expiryDate; // e.g. "28-Jan-2027"
    const parsedTs = Date.parse(expRaw);
    if (!Number.isFinite(parsedTs)) continue;
    const expiry = new Date(parsedTs).toISOString().slice(0, 10);
    const dte = (parsedTs - Date.now()) / 86400000;
    if (dte < 0 || dte > 180) continue;
    const strike = Number(row.strikePrice);
    if (!(strike > 0)) continue;
    for (const [sideKey, type] of [['CE', 'call'], ['PE', 'put']]) {
      const leg = row[sideKey];
      if (!leg) continue;
      const iv = Number(leg.impliedVolatility);
      contracts.push({
        expiry,
        dte,
        strike,
        type,
        bid: Number.isFinite(leg.bidprice) && leg.bidprice > 0 ? leg.bidprice : null,
        ask: Number.isFinite(leg.askPrice) && leg.askPrice > 0 ? leg.askPrice : null,
        mid: null,
        last: Number.isFinite(leg.lastPrice) && leg.lastPrice > 0 ? leg.lastPrice : null,
        iv: Number.isFinite(iv) && iv > 0 ? iv / 100 : null,
        delta: null,
        gamma: null,
        oi: Number.isFinite(leg.openInterest) ? leg.openInterest : 0,
        volume: Number.isFinite(leg.totalTradedVolume) ? leg.totalTradedVolume : 0
      });
    }
  }
  const analyzed = optionsEngine.analyzeOptionChain({
    spot,
    riskFreeRate: 0.065,
    contractSize: lotSize,
    rv20,
    contracts
  });
  if (!analyzed) throw new Error(`No analyzable NSE contracts for ${symbol}`);
  return {
    symbol,
    source: 'NSE Option Chain',
    chainAvailable: true,
    spot: Number(spot.toFixed(2)),
    currency: '₹',
    timestamp: data.records.timestamp || new Date().toISOString(),
    ...analyzed
  };
}

function buildIvOnlyFallback(key, sourceLabel, reason, spot, ivDec, rv20, currency) {
  const vrp = (Number.isFinite(ivDec) && Number.isFinite(rv20)) ? Number((ivDec * ivDec - rv20 * rv20).toFixed(6)) : null;
  return {
    symbol: key,
    source: sourceLabel,
    chainAvailable: false,
    reason,
    spot: Number.isFinite(spot) ? spot : null,
    currency,
    atmIv: Number.isFinite(ivDec) ? Number(ivDec.toFixed(4)) : null,
    vrp,
    regimeNote: Number.isFinite(ivDec)
      ? `${sourceLabel}: ${(ivDec * 100).toFixed(2)}% annualized vol${vrp !== null ? ` • VRP ${vrp >= 0 ? '+' : ''}${(vrp * 10000).toFixed(0)} var-bps` : ''} (strike chain unavailable)`
      : reason
  };
}

async function main() {
  console.log('[options v2.0.0] Loading digest context...');
  let digest = null;
  try {
    digest = JSON.parse(await fs.readFile(DIGEST_PATH, 'utf8'));
  } catch { /* run standalone too */ }

  const rfUs = Number.isFinite(digest?.cues?.us?.us3m) ? digest.cues.us.us3m / 100 : 0.04;
  const out = {
    version: '2.0.0',
    generatedAt: new Date().toISOString(),
    us: {},
    crypto: {},
    india: {},
    commodities: {}
  };

  // 1. U.S. ETFs & Stocks (CBOE Delayed JSON)
  console.log('[options v2.0.0] Fetching U.S. chains from CBOE...');
  await Promise.all(US_TICKERS.map(async (sym) => {
    const d = digest?.us?.[sym];
    const rv20 = d?.vol?.yz20 ?? null;
    try {
      out.us[sym] = await fetchCboeOptions(sym, rv20, rfUs);
      console.log(`  [US] ${sym}: OK (ATM IV ${(out.us[sym].atmIv * 100 || 0).toFixed(1)}%, P/C ${out.us[sym].putCallOiRatio ?? '—'})`);
    } catch (e) {
      console.warn(`  [US] ${sym}: failed (${e.message})`);
      out.us[sym] = buildIvOnlyFallback(
        sym,
        d?.vol?.source === 'direct_iv_har_rv' || d?.vol?.source === 'direct_iv' ? 'Direct IV' : 'Factor-Decomposed Vol',
        e.message,
        d?.price,
        d?.vol?.sigmaAnn,
        rv20,
        '$'
      );
    }
  }));

  // 2. Crypto (Deribit Public API)
  console.log('[options v2.0.0] Fetching Crypto chains from Deribit...');
  await Promise.all(CRYPTO_TICKERS.map(async (cur) => {
    const d = digest?.crypto?.assets?.[cur];
    const rv20 = d?.vol?.yz20 ?? null;
    const ivHist = Array.isArray(d?.ivHistory) ? d.ivHistory : [];
    try {
      out.crypto[cur] = await fetchDeribitOptions(cur, rv20, ivHist);
      console.log(`  [CRYPTO] ${cur}: OK (ATM IV ${(out.crypto[cur].atmIv * 100 || 0).toFixed(1)}%, P/C ${out.crypto[cur].putCallOiRatio ?? '—'})`);
    } catch (e) {
      console.warn(`  [CRYPTO] ${cur}: failed (${e.message})`);
      out.crypto[cur] = buildIvOnlyFallback(cur, 'Deribit unavailable', e.message, d?.price, d?.vol?.sigmaAnn, rv20, '$');
    }
  }));

  // 3. India Indices & Stocks (Best-effort NSE Option Chain + clean fail-closed to India VIX / factor vol)
  console.log('[options v2.0.0] Attempting NSE option chains (indices + stocks)...');
  const nseCookie = await createNseCookie();
  if (!nseCookie) console.warn('  [INDIA] NSE blocked/unreachable from host IP — failing closed to India VIX / Factor Vol.');
  const indiaJobs = [
    ...INDIA_INDICES.map((item) => ({ ...item, isIndex: true })),
    ...INDIA_STOCKS.map((item) => ({ ...item, isIndex: false }))
  ];
  for (const job of indiaJobs) {
    const d = digest?.india?.[job.key];
    const rv20 = d?.vol?.yz20 ?? null;
    if (!nseCookie) {
      out.india[job.key] = buildIvOnlyFallback(
        job.key,
        job.isIndex ? 'India VIX (^INDIAVIX)' : 'Factor-Decomposed Vol (Beta × India VIX + Idio)',
        'NSE option chain blocked/unreachable from host IP (run locally or via residential proxy for live strikes)',
        d?.price,
        d?.vol?.sigmaAnn,
        rv20,
        '₹'
      );
      continue;
    }
    try {
      out.india[job.key] = await fetchNseOptionChain(job.nseSymbol, job.isIndex, job.lotSize, nseCookie, rv20);
      console.log(`  [INDIA] ${job.key}: OK`);
    } catch (e) {
      out.india[job.key] = buildIvOnlyFallback(
        job.key,
        job.isIndex ? 'India VIX (^INDIAVIX)' : 'Factor-Decomposed Vol',
        `NSE chain unavailable: ${e.message}`,
        d?.price,
        d?.vol?.sigmaAnn,
        rv20,
        '₹'
      );
    }
  }
  // Map SENSEXIETF & GOLDBEES to clean IV-only summaries
  for (const extra of ['SENSEXIETF', 'GOLDBEES']) {
    const d = digest?.india?.[extra];
    out.india[extra] = buildIvOnlyFallback(
      extra,
      d?.vol?.source === 'factor_decomposed' ? 'Factor-Decomposed Vol' : 'Realized YZ/EWMA Vol',
      'No liquid public single-ETF option chain feed',
      d?.price,
      d?.vol?.sigmaAnn,
      d?.vol?.yz20 ?? null,
      '₹'
    );
  }

  // 4. Commodities (IV indices only: ^GVZ, ^OVX, realized blend)
  for (const key of ['GOLD', 'BRENT', 'WTI', 'SILVER', 'NATGAS', 'COPPER']) {
    const d = digest?.commodities?.[key];
    const src = key === 'GOLD' ? 'CBOE Gold Vol (^GVZ)' : (key === 'WTI' || key === 'BRENT' ? 'CBOE Oil Vol (^OVX)' : 'Realized YZ/EWMA Blend');
    out.commodities[key] = buildIvOnlyFallback(
      key,
      src,
      'No free public strike-level commodity futures option chain',
      d?.price,
      d?.vol?.sigmaAnn,
      d?.vol?.yz20 ?? null,
      '$'
    );
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(`[options v2.0.0] Wrote ${OUT_PATH}`);
}

main().catch((err) => {
  console.error('[options v2.0.0] fatal:', err);
  process.exit(1);
});
