/**
 * DailyDigest Walk-Forward Statistical Backtest v2 (scripts/backtest.mjs)
 *
 * Tests 2 years of daily OHLC candles across US, India, Commodities, and Crypto
 * with free Yahoo Finance macro, volatility term-structure, credit, breadth,
 * yield-curve, carry, and growth proxies:
 *   - ^VIX / ^VIX3M (term structure), ^VVIX, ^MOVE (bond vol)
 *   - HYG / IEF (credit risk appetite)
 *   - ^TNX - ^IRX (10Y-3M yield curve slope)
 *   - RSP / SPY (equal-weight vs cap-weight breadth)
 *   - USDJPY=X (yen carry stress)
 *   - HG=F / GC=F (copper/gold growth ratio)
 *   - Turn-of-month calendar flag
 *
 * Evaluates strictly out-of-sample (60% train / 40% chronological test):
 *   1. 1-day direction (Naive Prior vs Global v1 vs Global v2 vs Per-Asset-Class)
 *   2. 5-day (1-week) direction
 *   3. 5-day Volatility Regime (higher vs lower than trailing 20d realized vol)
 *
 * Usage: node scripts/backtest.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metrics from '../shared/metrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'data', 'backtest-results.json');

const ASSETS = [
  { key: 'SPY', symbol: 'SPY', market: 'us', isCrypto: false },
  { key: 'QQQ', symbol: 'QQQ', market: 'us', isCrypto: false },
  { key: 'DIA', symbol: 'DIA', market: 'us', isCrypto: false },
  { key: 'IWM', symbol: 'IWM', market: 'us', isCrypto: false },
  { key: 'NIFTY50', symbol: '^NSEI', market: 'india', isCrypto: false },
  { key: 'GOLD', symbol: 'GC=F', market: 'commodities', isCrypto: false },
  { key: 'BRENT', symbol: 'BZ=F', market: 'commodities', isCrypto: false },
  { key: 'BTC', symbol: 'BTC-USD', market: 'crypto', isCrypto: true },
];

const CUE_SYMBOLS = {
  TNX: '^TNX',
  IRX: '^IRX',
  DXY: 'DX-Y.NYB',
  VIX: '^VIX',
  VIX3M: '^VIX3M',
  VVIX: '^VVIX',
  MOVE: '^MOVE',
  INDIAVIX: '^INDIAVIX',
  USDINR: 'INR=X',
  USDJPY: 'USDJPY=X',
  BRENT: 'BZ=F',
  GOLD: 'GC=F',
  COPPER: 'HG=F',
  SPY: 'SPY',
  QQQ: 'QQQ',
  RSP: 'RSP',
  HYG: 'HYG',
  IEF: 'IEF',
};

const V1_FEATURES = ['macro', 'tech', 'mom', 'clv', 'week', 'pattern'];
const V2_FEATURES = [
  'macro', 'tech', 'mom', 'clv', 'week', 'pattern',
  'vixTerm', 'vvix', 'move', 'creditRatio', 'curveSlope',
  'breadthRatio', 'yenCarry', 'copperGold', 'turnOfMonth',
];

async function fetchYahooDaily2Y(symbol) {
  const enc = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?range=2y&interval=1d&includePrePost=false`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DailyDigestBacktest/2.0)' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${symbol}`);
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty result for ${symbol}`);
  const ts = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const byDate = new Map();
  for (let i = 0; i < ts.length; i += 1) {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if (![o, h, l, c].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) continue;
    const date = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    byDate.set(date, { time: date, open: o, high: h, low: l, close: c });
  }
  return Array.from(byDate.values()).sort((a, b) => a.time.localeCompare(b.time));
}

function seriesMapByDate(candles) {
  const map = new Map();
  for (let i = 0; i < candles.length; i += 1) {
    const cur = candles[i];
    const prev = i > 0 ? candles[i - 1] : null;
    const chgPct = prev && prev.close > 0 ? ((cur.close - prev.close) / prev.close) * 100 : null;
    map.set(cur.time, { price: cur.close, chgPct });
  }
  return map;
}

function ratioChgMap(numCandles, denCandles) {
  const denMap = new Map(denCandles.map((c) => [c.time, c.close]));
  const joined = [];
  for (const c of numCandles) {
    const d = denMap.get(c.time);
    if (d && d > 0) joined.push({ time: c.time, close: c.close / d });
  }
  return seriesMapByDate(joined);
}

function getLatest(map, date, maxBack = 5) {
  if (map.has(date)) return map.get(date);
  const t = Date.parse(date + 'T00:00:00Z');
  for (let back = 1; back <= maxBack; back += 1) {
    const d = new Date(t - back * 86400000).toISOString().slice(0, 10);
    if (map.has(d)) return map.get(d);
  }
  return null;
}

function clamp(v, lo = -2, hi = 2) {
  if (!Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}

function isTurnOfMonth(dateStr) {
  const day = Number(dateStr.slice(8, 10));
  return (day >= 29 || day <= 3) ? 1 : 0;
}

function rollingVolPct(candles, idx, lookback = 20) {
  if (idx < lookback) return 1.1;
  const rets = [];
  for (let i = idx - lookback + 1; i <= idx; i += 1) {
    const prev = candles[i - 1].close;
    const cur = candles[i].close;
    if (prev > 0) rets.push(((cur - prev) / prev) * 100);
  }
  if (rets.length < 5) return 1.1;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
  return Math.max(0.35, Math.sqrt(variance));
}

function forwardVolPct(candles, idx, horizon = 5) {
  const rets = [];
  for (let i = idx + 1; i <= idx + horizon && i < candles.length; i += 1) {
    const prev = candles[i - 1].close;
    const cur = candles[i].close;
    if (prev > 0) rets.push(((cur - prev) / prev) * 100);
  }
  if (rets.length < 3) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length;
  return Math.sqrt(variance);
}

function softmax3(b, f, r) {
  const m = Math.max(b, f, r);
  const eb = Math.exp(b - m);
  const ef = Math.exp(f - m);
  const er = Math.exp(r - m);
  const s = eb + ef + er;
  return [eb / s, ef / s, er / s];
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

function eval3(rows, labelKey, predictFn) {
  let brier = 0;
  let logLoss = 0;
  let correct3 = 0;
  let dirTotal = 0;
  let dirCorrect = 0;
  for (const row of rows) {
    const label = row[labelKey];
    const p = predictFn(row);
    const y = [label === 0 ? 1 : 0, label === 1 ? 1 : 0, label === 2 ? 1 : 0];
    brier += (p[0] - y[0]) ** 2 + (p[1] - y[1]) ** 2 + (p[2] - y[2]) ** 2;
    logLoss += -Math.log(Math.max(1e-6, p[label]));
    const predIdx = p[0] >= p[1] && p[0] >= p[2] ? 0 : (p[2] >= p[1] && p[2] > p[0] ? 2 : 1);
    if (predIdx === label) correct3 += 1;
    if (label !== 1) {
      dirTotal += 1;
      const dirPred = p[0] >= p[2] ? 0 : 2;
      if (dirPred === label) dirCorrect += 1;
    }
  }
  const n = rows.length || 1;
  return {
    n: rows.length,
    brier: Number((brier / n).toFixed(4)),
    logLoss: Number((logLoss / n).toFixed(4)),
    acc3Pct: Number(((correct3 / n) * 100).toFixed(2)),
    dirAccPct: dirTotal ? Number(((dirCorrect / dirTotal) * 100).toFixed(2)) : 0,
  };
}

function fitSoftmax(trainRows, featKey, labelKey, nFeat, l2 = 12.0, lr = 0.08, epochs = 600) {
  const w = new Array(nFeat).fill(0);
  let flatBias = -0.3;
  let dirBias = 0;
  let vixCoef = 0;
  const n = trainRows.length || 1;
  for (let ep = 0; ep < epochs; ep += 1) {
    const gw = new Array(nFeat).fill(0);
    let gFlat = 0;
    let gDir = 0;
    let gVix = 0;
    for (const row of trainRows) {
      const x = row[featKey];
      const label = row[labelKey];
      let dir = dirBias;
      for (let j = 0; j < nFeat; j += 1) dir += w[j] * x[j];
      const p = softmax3(dir, flatBias + vixCoef * row.vixRatio, -dir);
      const y0 = label === 0 ? 1 : 0;
      const y1 = label === 1 ? 1 : 0;
      const y2 = label === 2 ? 1 : 0;
      const dDir = (p[0] - y0) - (p[2] - y2);
      const dFlat = p[1] - y1;
      for (let j = 0; j < nFeat; j += 1) gw[j] += dDir * x[j];
      gDir += dDir;
      gFlat += dFlat;
      gVix += dFlat * row.vixRatio;
    }
    for (let j = 0; j < nFeat; j += 1) w[j] -= lr * (gw[j] / n + (l2 / n) * w[j]);
    dirBias -= lr * (gDir / n);
    flatBias -= lr * (gFlat / n);
    vixCoef -= lr * (gVix / n + (l2 / n) * vixCoef);
  }
  return { w, flatBias, dirBias, vixCoef };
}

function predictSoftmax(model, row, featKey) {
  const x = row[featKey];
  let dir = model.dirBias;
  for (let j = 0; j < model.w.length; j += 1) dir += model.w[j] * x[j];
  return softmax3(dir, model.flatBias + model.vixCoef * row.vixRatio, -dir);
}

function fitVolBinary(trainRows, l2 = 8.0, lr = 0.08, epochs = 500) {
  // Features: [vixRatio, vixTerm, vvix, move, absMom]
  const nFeat = 5;
  const w = new Array(nFeat).fill(0);
  let b = 0;
  const n = trainRows.length || 1;
  for (let ep = 0; ep < epochs; ep += 1) {
    const gw = new Array(nFeat).fill(0);
    let gb = 0;
    for (const row of trainRows) {
      let z = b;
      for (let j = 0; j < nFeat; j += 1) z += w[j] * row.xVol[j];
      const d = sigmoid(z) - row.volHigh;
      for (let j = 0; j < nFeat; j += 1) gw[j] += d * row.xVol[j];
      gb += d;
    }
    for (let j = 0; j < nFeat; j += 1) w[j] -= lr * (gw[j] / n + (l2 / n) * w[j]);
    b -= lr * (gb / n);
  }
  return { w, b };
}

function evalBinary(rows, predictFn) {
  let brier = 0;
  let correct = 0;
  for (const row of rows) {
    const p = predictFn(row);
    brier += (p - row.volHigh) ** 2;
    if ((p >= 0.5 ? 1 : 0) === row.volHigh) correct += 1;
  }
  const n = rows.length || 1;
  return {
    n: rows.length,
    brier: Number((brier / n).toFixed(4)),
    accPct: Number(((correct / n) * 100).toFixed(2)),
  };
}

function namedWeights(names, w) {
  const out = {};
  names.forEach((k, i) => { out[k] = Number(w[i].toFixed(4)); });
  return out;
}

async function main() {
  console.log('[backtest v2] Fetching 2Y daily OHLC for 8 assets + 18 macro/vol/credit/breadth cues...');
  const rawCues = {};
  const cueData = {};
  await Promise.all(Object.entries(CUE_SYMBOLS).map(async ([k, sym]) => {
    try {
      const candles = await fetchYahooDaily2Y(sym);
      rawCues[k] = candles;
      cueData[k] = seriesMapByDate(candles);
    } catch (err) {
      console.warn(`[warn] cue fetch failed for ${k}: ${err.message}`);
      rawCues[k] = [];
      cueData[k] = new Map();
    }
  }));

  const creditRatioMap = ratioChgMap(rawCues.HYG || [], rawCues.IEF || []);
  const breadthRatioMap = ratioChgMap(rawCues.RSP || [], rawCues.SPY || []);
  const copperGoldMap = ratioChgMap(rawCues.COPPER || [], rawCues.GOLD || []);

  const cueAvailability = {};
  Object.entries(rawCues).forEach(([k, arr]) => { cueAvailability[k] = arr.length; });

  const rows = [];
  for (const asset of ASSETS) {
    let candles;
    try {
      candles = await fetchYahooDaily2Y(asset.symbol);
    } catch (err) {
      console.warn(`[warn] asset fetch failed for ${asset.key}: ${err.message}`);
      continue;
    }
    for (let i = 55; i < candles.length - 5; i += 1) {
      const windowSlice = candles.slice(Math.max(0, i - 60), i + 1);
      const cur = candles[i];
      const prev = candles[i - 1];
      const next1 = candles[i + 1];
      const next5 = candles[i + 5];
      const dt = cur.time;

      const vol1d = rollingVolPct(candles, i, 20);
      const chgPct = prev.close > 0 ? ((cur.close - prev.close) / prev.close) * 100 : 0;
      const mom = clamp(chgPct / vol1d, -2.5, 2.5);
      const clv = cur.high > cur.low ? ((cur.close - cur.low) / (cur.high - cur.low) - 0.5) * 2 : 0;
      const wkInfo = metrics.computeWeeklyRangeSignal(cur.close, windowSlice, asset.isCrypto);
      const week = wkInfo ? wkInfo.signal : 0;
      const patInfo = metrics.computePatternSignal(windowSlice);
      const pattern = patInfo ? patInfo.signal : 0;

      const techSuite = metrics.computeTechnicalSuite(windowSlice);
      let tech = 0;
      if (techSuite) {
        let align = 0;
        if (techSuite.trendRegime === 'BULLISH ALIGNED') align = 1.0;
        else if (techSuite.trendRegime === 'UPWARD BIAS') align = 0.45;
        else if (techSuite.trendRegime === 'BEARISH ALIGNED') align = -1.0;
        else if (techSuite.trendRegime === 'DOWNWARD BIAS') align = -0.45;
        const rsiScore = clamp((techSuite.rsi14 - 50) / 25, -1, 1);
        const macdScore = techSuite.macdHist > 0 ? 0.45 : (techSuite.macdHist < 0 ? -0.45 : 0);
        tech = clamp(align * 0.55 + rsiScore * 0.25 + macdScore * 0.20, -1, 1);
      }

      const tnx = getLatest(cueData.TNX, dt);
      const irx = getLatest(cueData.IRX, dt);
      const dxy = getLatest(cueData.DXY, dt);
      const vix = getLatest(cueData.VIX, dt);
      const vix3m = getLatest(cueData.VIX3M, dt);
      const vvix = getLatest(cueData.VVIX, dt);
      const move = getLatest(cueData.MOVE, dt);
      const indVix = getLatest(cueData.INDIAVIX, dt);
      const usdinr = getLatest(cueData.USDINR, dt);
      const usdjpy = getLatest(cueData.USDJPY, dt);
      const brent = getLatest(cueData.BRENT, dt);
      const gold = getLatest(cueData.GOLD, dt);
      const spy = getLatest(cueData.SPY, dt);
      const qqq = getLatest(cueData.QQQ, dt);
      const credit = getLatest(creditRatioMap, dt);
      const breadth = getLatest(breadthRatioMap, dt);
      const cg = getLatest(copperGoldMap, dt);

      const macro = metrics.computeMacroSignal(asset.market, {
        tnxChangePct: tnx?.chgPct,
        dxyChangePct: dxy?.chgPct,
        brentChangePct: brent?.chgPct,
        goldChangePct: gold?.chgPct,
        usdInrChangePct: usdinr?.chgPct,
        usSpyChangePct: spy?.chgPct,
        qqqChangePct: qqq?.chgPct,
        vixChangePct: vix?.chgPct,
      });

      // New institutional free proxies (normalized ~[-1, 1])
      // VIX term structure: >1 means backwardation (fear/stress), <1 contango (calm)
      const vixTerm = (vix?.price && vix3m?.price && vix3m.price > 0)
        ? clamp(((vix.price / vix3m.price) - 0.90) / 0.15, -1.5, 1.5)
        : 0;
      const vvixZ = vvix?.price ? clamp((vvix.price - 92) / 20, -1.5, 1.5) : 0;
      const moveZ = move?.price ? clamp((move.price - 100) / 25, -1.5, 1.5) : 0;
      const creditSig = credit?.chgPct != null ? clamp(credit.chgPct / 0.5, -1.5, 1.5) : 0;
      const curveSlope = (tnx?.price != null && irx?.price != null)
        ? clamp((tnx.price - irx.price) / 1.5, -1.5, 1.5)
        : 0;
      const breadthSig = breadth?.chgPct != null ? clamp(breadth.chgPct / 0.5, -1.5, 1.5) : 0;
      const yenCarry = usdjpy?.chgPct != null ? clamp(usdjpy.chgPct / 0.8, -1.5, 1.5) : 0;
      const copperGoldSig = cg?.chgPct != null ? clamp(cg.chgPct / 1.5, -1.5, 1.5) : 0;
      const tom = isTurnOfMonth(dt);

      const vixLevel = asset.market === 'india' ? (indVix?.price ?? 16.5) : (vix?.price ?? 18.0);
      const baseVix = asset.market === 'india' ? 16.5 : 18.0;
      const vixRatio = clamp((vixLevel - baseVix) / baseVix, -0.5, 1.5);

      const ret1 = cur.close > 0 ? ((next1.close - cur.close) / cur.close) * 100 : 0;
      const thr1 = 0.25 * vol1d;
      const label1d = ret1 > thr1 ? 0 : (ret1 < -thr1 ? 2 : 1);

      const ret5 = cur.close > 0 ? ((next5.close - cur.close) / cur.close) * 100 : 0;
      const thr5 = 0.25 * vol1d * Math.sqrt(5);
      const label5d = ret5 > thr5 ? 0 : (ret5 < -thr5 ? 2 : 1);

      const fVol5 = forwardVolPct(candles, i, 5);
      if (fVol5 === null) continue;
      const volHigh = fVol5 > vol1d ? 1 : 0;

      rows.push({
        date: dt,
        asset: asset.key,
        market: asset.market,
        xV1: [macro, tech, mom, clv, week, pattern],
        xV2: [
          macro, tech, mom, clv, week, pattern,
          vixTerm, vvixZ, moveZ, creditSig, curveSlope,
          breadthSig, yenCarry, copperGoldSig, tom,
        ],
        xVol: [vixRatio, vixTerm, vvixZ, moveZ, Math.abs(mom)],
        vixRatio,
        label1d,
        label5d,
        volHigh,
      });
    }
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  const uniqueDates = Array.from(new Set(rows.map((r) => r.date))).sort();
  const splitDate = uniqueDates[Math.floor(uniqueDates.length * 0.6)];
  const train = rows.filter((r) => r.date < splitDate);
  const test = rows.filter((r) => r.date >= splitDate);

  const priors = (arr, k) => {
    const c = [0, 0, 0];
    for (const r of arr) c[r[k]] += 1;
    return c.map((v) => v / Math.max(1, arr.length));
  };

  // --- 1-DAY HORIZON ---
  const p1 = priors(train, 'label1d');
  const m1V1 = fitSoftmax(train, 'xV1', 'label1d', V1_FEATURES.length, 10.0);
  const m1V2 = fitSoftmax(train, 'xV2', 'label1d', V2_FEATURES.length, 20.0);
  const m1ByMarket = {};
  for (const mk of ['us', 'india', 'commodities', 'crypto']) {
    m1ByMarket[mk] = fitSoftmax(train.filter((r) => r.market === mk), 'xV2', 'label1d', V2_FEATURES.length, 20.0);
  }

  // --- 5-DAY HORIZON ---
  const p5 = priors(train, 'label5d');
  const m5V2 = fitSoftmax(train, 'xV2', 'label5d', V2_FEATURES.length, 20.0);
  const m5ByMarket = {};
  for (const mk of ['us', 'india', 'commodities', 'crypto']) {
    m5ByMarket[mk] = fitSoftmax(train.filter((r) => r.market === mk), 'xV2', 'label5d', V2_FEATURES.length, 20.0);
  }

  // --- 5-DAY VOLATILITY REGIME ---
  const volPrior = train.reduce((a, r) => a + r.volHigh, 0) / Math.max(1, train.length);
  const volModel = fitVolBinary(train, 10.0);

  const summary = {
    generatedAt: new Date().toISOString(),
    cueAvailability,
    dateRange: { start: uniqueDates[0], splitDate, end: uniqueDates[uniqueDates.length - 1] },
    samples: { total: rows.length, train: train.length, test: test.length },
    horizon1d: {
      naivePrior: eval3(test, 'label1d', () => p1),
      globalV1: eval3(test, 'label1d', (r) => predictSoftmax(m1V1, r, 'xV1')),
      globalV2: eval3(test, 'label1d', (r) => predictSoftmax(m1V2, r, 'xV2')),
      perAssetClassV2: eval3(test, 'label1d', (r) => predictSoftmax(m1ByMarket[r.market] || m1V2, r, 'xV2')),
      globalV2Weights: namedWeights(V2_FEATURES, m1V2.w),
      globalV2Bias: { flatBias: Number(m1V2.flatBias.toFixed(4)), dirBias: Number(m1V2.dirBias.toFixed(4)), vixCoef: Number(m1V2.vixCoef.toFixed(4)) },
      perAssetClassWeights: Object.fromEntries(
        Object.entries(m1ByMarket).map(([mk, m]) => [mk, namedWeights(V2_FEATURES, m.w)])
      ),
    },
    horizon5d: {
      naivePrior: eval3(test, 'label5d', () => p5),
      globalV2: eval3(test, 'label5d', (r) => predictSoftmax(m5V2, r, 'xV2')),
      perAssetClassV2: eval3(test, 'label5d', (r) => predictSoftmax(m5ByMarket[r.market] || m5V2, r, 'xV2')),
      globalV2Weights: namedWeights(V2_FEATURES, m5V2.w),
    },
    volRegime5d: {
      naivePriorRate: Number(volPrior.toFixed(4)),
      naivePrior: evalBinary(test, () => volPrior),
      model: evalBinary(test, (r) => {
        let z = volModel.b;
        for (let j = 0; j < volModel.w.length; j += 1) z += volModel.w[j] * r.xVol[j];
        return sigmoid(z);
      }),
      weights: namedWeights(['vixRatio', 'vixTerm', 'vvix', 'move', 'absMom'], volModel.w),
    },
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log('\n=== WALK-FORWARD BACKTEST v2 RESULTS ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('[backtest v2] fatal:', err);
  process.exit(1);
});
