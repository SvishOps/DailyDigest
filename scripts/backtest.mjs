/**
 * DailyDigest Walk-Forward Statistical Backtest (scripts/backtest.mjs)
 *
 * Fetches 2 years of daily OHLC candles from Yahoo Finance (no API key needed)
 * across US equities, India, Commodities, Crypto, and cross-asset macro cues.
 * Strictly splits chronologically (60% train / 40% out-of-sample test) to avoid
 * look-ahead bias, fits L2-regularized softmax weights on the training window,
 * and compares Naive Prior vs. Current Heuristic vs. Statistically Fitted weights.
 *
 * Long 1-2Y candles are used ONLY for out-of-sample evaluation & calibration—
 * prediction features remain short-horizon (1d mom, CLV, 1W range, EMA9/20/50,
 * candlestick pattern, and same-day cross-asset macro cues).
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
  DXY: 'DX-Y.NYB',
  VIX: '^VIX',
  INDIAVIX: '^INDIAVIX',
  USDINR: 'INR=X',
  BRENT: 'BZ=F',
  GOLD: 'GC=F',
  SPY: 'SPY',
  QQQ: 'QQQ',
};

const FEATURE_NAMES = ['macro', 'tech', 'mom', 'clv', 'week', 'pattern'];
const HEURISTIC_WEIGHTS = {
  macro: 0.24,
  tech: 0.20,
  mom: 0.18,
  clv: 0.10,
  week: 0.09,
  pattern: 0.06,
};

async function fetchYahooDaily2Y(symbol) {
  const enc = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${enc}?range=2y&interval=1d&includePrePost=false`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DailyDigestBacktest/1.0)' },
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

function pctChangeByDate(candles) {
  const map = new Map();
  for (let i = 1; i < candles.length; i += 1) {
    const prev = candles[i - 1].close;
    const cur = candles[i].close;
    if (prev > 0) map.set(candles[i].time, { price: cur, chgPct: ((cur - prev) / prev) * 100 });
  }
  return map;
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
  return Math.max(0.4, Math.sqrt(variance));
}

function softmax3(b, f, r) {
  const m = Math.max(b, f, r);
  const eb = Math.exp(b - m);
  const ef = Math.exp(f - m);
  const er = Math.exp(r - m);
  const s = eb + ef + er;
  return [eb / s, ef / s, er / s];
}

function evalModel(rows, predictFn) {
  let brier = 0;
  let logLoss = 0;
  let correct3 = 0;
  let dirTotal = 0;
  let dirCorrect = 0;
  for (const row of rows) {
    const p = predictFn(row); // [pBull, pFlat, pBear]
    const y = [row.label === 0 ? 1 : 0, row.label === 1 ? 1 : 0, row.label === 2 ? 1 : 0];
    brier += (p[0] - y[0]) ** 2 + (p[1] - y[1]) ** 2 + (p[2] - y[2]) ** 2;
    const py = Math.max(1e-6, p[row.label]);
    logLoss += -Math.log(py);
    const predIdx = p[0] >= p[1] && p[0] >= p[2] ? 0 : (p[2] >= p[1] && p[2] > p[0] ? 2 : 1);
    if (predIdx === row.label) correct3 += 1;
    // Directional hit rate on non-flat realized days
    if (row.label !== 1) {
      dirTotal += 1;
      const dirPred = p[0] >= p[2] ? 0 : 2;
      if (dirPred === row.label) dirCorrect += 1;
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

function fitSoftmaxWeights(trainRows, l2 = 2.0, lr = 0.08, epochs = 500) {
  // Parameterization matching shared/metrics.js:
  //   dir = sum_j w[j] * x[j]
  //   bullLogit = dir + dirBias
  //   bearLogit = -dir - dirBias
  //   flatLogit = flatBias + vixCoef * vixRatio - absCoef * |dir|
  const w = new Array(FEATURE_NAMES.length).fill(0);
  let flatBias = 0.1;
  let dirBias = 0.0;
  let vixCoef = 0.1;
  const n = trainRows.length;

  for (let ep = 0; ep < epochs; ep += 1) {
    const gw = new Array(FEATURE_NAMES.length).fill(0);
    let gFlat = 0;
    let gDir = 0;
    let gVix = 0;

    for (const row of trainRows) {
      let dir = dirBias;
      for (let j = 0; j < w.length; j += 1) dir += w[j] * row.x[j];
      const logits = [dir, flatBias + vixCoef * row.vixRatio, -dir];
      const p = softmax3(logits[0], logits[1], logits[2]);
      const y = [row.label === 0 ? 1 : 0, row.label === 1 ? 1 : 0, row.label === 2 ? 1 : 0];
      const d0 = p[0] - y[0];
      const d1 = p[1] - y[1];
      const d2 = p[2] - y[2];
      const dDir = d0 - d2;

      for (let j = 0; j < w.length; j += 1) gw[j] += dDir * row.x[j];
      gDir += dDir;
      gFlat += d1;
      gVix += d1 * row.vixRatio;
    }

    for (let j = 0; j < w.length; j += 1) {
      w[j] -= lr * (gw[j] / n + (l2 / n) * w[j]);
    }
    dirBias -= lr * (gDir / n);
    flatBias -= lr * (gFlat / n);
    vixCoef -= lr * (gVix / n + (l2 / n) * vixCoef);
  }

  return { w, flatBias, dirBias, vixCoef };
}

async function main() {
  console.log('[backtest] Fetching 2Y daily OHLC candles from Yahoo Finance...');
  const cueData = {};
  await Promise.all(Object.entries(CUE_SYMBOLS).map(async ([k, sym]) => {
    try {
      const candles = await fetchYahooDaily2Y(sym);
      cueData[k] = pctChangeByDate(candles);
    } catch (err) {
      console.warn(`[warn] cue fetch failed for ${k}: ${err.message}`);
      cueData[k] = new Map();
    }
  }));

  const rows = [];
  const assetStats = {};

  for (const asset of ASSETS) {
    let candles;
    try {
      candles = await fetchYahooDaily2Y(asset.symbol);
    } catch (err) {
      console.warn(`[warn] asset fetch failed for ${asset.key}: ${err.message}`);
      continue;
    }
    let assetRows = 0;
    for (let i = 55; i < candles.length - 1; i += 1) {
      const windowSlice = candles.slice(Math.max(0, i - 60), i + 1);
      const cur = candles[i];
      const prev = candles[i - 1];
      const next = candles[i + 1];
      const dt = cur.time;

      const vol1d = rollingVolPct(candles, i, 20);
      const chgPct = prev.close > 0 ? ((cur.close - prev.close) / prev.close) * 100 : 0;
      const mom = Math.max(-2.5, Math.min(2.5, chgPct / vol1d));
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
        const rsiScore = Math.max(-1, Math.min(1, (techSuite.rsi14 - 50) / 25));
        const macdScore = techSuite.macdHist > 0 ? 0.45 : (techSuite.macdHist < 0 ? -0.45 : 0);
        tech = Math.max(-1, Math.min(1, align * 0.55 + rsiScore * 0.25 + macdScore * 0.20));
      }

      const cues = {
        tnxChangePct: cueData.TNX.get(dt)?.chgPct,
        dxyChangePct: cueData.DXY.get(dt)?.chgPct,
        brentChangePct: cueData.BRENT.get(dt)?.chgPct,
        goldChangePct: cueData.GOLD.get(dt)?.chgPct,
        usdInrChangePct: cueData.USDINR.get(dt)?.chgPct,
        usSpyChangePct: cueData.SPY.get(dt)?.chgPct,
        qqqChangePct: cueData.QQQ.get(dt)?.chgPct,
        vixChangePct: cueData.VIX.get(dt)?.chgPct,
      };
      const macro = metrics.computeMacroSignal(asset.market, cues);

      const vixLevel = asset.market === 'india'
        ? (cueData.INDIAVIX.get(dt)?.price ?? 16.5)
        : (cueData.VIX.get(dt)?.price ?? 18.0);
      const baseVix = asset.market === 'india' ? 16.5 : 18.0;
      const vixRatio = Math.max(-0.5, Math.min(1.5, (vixLevel - baseVix) / baseVix));

      const nextRetPct = cur.close > 0 ? ((next.close - cur.close) / cur.close) * 100 : 0;
      const thr = 0.25 * vol1d;
      const label = nextRetPct > thr ? 0 : (nextRetPct < -thr ? 2 : 1);

      rows.push({
        date: dt,
        asset: asset.key,
        market: asset.market,
        x: [macro, tech, mom, clv, week, pattern],
        vixRatio,
        nextRetPct,
        label,
      });
      assetRows += 1;
    }
    assetStats[asset.key] = { candles: candles.length, samples: assetRows };
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  const uniqueDates = Array.from(new Set(rows.map((r) => r.date))).sort();
  const splitDate = uniqueDates[Math.floor(uniqueDates.length * 0.6)];
  const trainRows = rows.filter((r) => r.date < splitDate);
  const testRows = rows.filter((r) => r.date >= splitDate);

  // Class priors from train set only
  const counts = [0, 0, 0];
  for (const r of trainRows) counts[r.label] += 1;
  const priors = counts.map((c) => c / Math.max(1, trainRows.length));

  // Heuristic model (normalized weights * 1.15 logit scale)
  const hVec = FEATURE_NAMES.map((k) => HEURISTIC_WEIGHTS[k]);
  const hSum = hVec.reduce((a, b) => a + b, 0);
  const heuristicEval = evalModel(testRows, (row) => {
    let dir = 0;
    for (let j = 0; j < hVec.length; j += 1) dir += (hVec[j] / hSum) * row.x[j];
    const vixDamp = Math.max(-0.25, Math.min(0.45, row.vixRatio * 0.45));
    return softmax3(1.15 * dir, 0.45 + vixDamp - 0.85 * Math.abs(dir), -1.15 * dir);
  });

  // Naive prior model
  const naiveEval = evalModel(testRows, () => priors);

  // Statistically fitted L2-regularized softmax (trained strictly on trainRows)
  const fitted = fitSoftmaxWeights(trainRows, 8.0, 0.08, 600);
  const fittedEval = evalModel(testRows, (row) => {
    let dir = fitted.dirBias;
    for (let j = 0; j < fitted.w.length; j += 1) dir += fitted.w[j] * row.x[j];
    return softmax3(dir, fitted.flatBias + fitted.vixCoef * row.vixRatio, -dir);
  });

  // Normalize absolute magnitude of learned weights for reporting & inspection
  const learnedRaw = {};
  const absSum = fitted.w.reduce((a, b) => a + Math.abs(b), 0) || 1;
  const learnedNormalized = {};
  FEATURE_NAMES.forEach((name, idx) => {
    learnedRaw[name] = Number(fitted.w[idx].toFixed(4));
    learnedNormalized[name] = Number((fitted.w[idx] / absSum).toFixed(4));
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    universe: assetStats,
    dateRange: {
      start: uniqueDates[0],
      splitDate,
      end: uniqueDates[uniqueDates.length - 1],
    },
    samples: { total: rows.length, train: trainRows.length, test: testRows.length },
    trainClassPriors: {
      bullish: Number(priors[0].toFixed(4)),
      flat: Number(priors[1].toFixed(4)),
      bearish: Number(priors[2].toFixed(4)),
    },
    outOfSample: {
      naivePrior: naiveEval,
      heuristic: heuristicEval,
      fittedSoftmax: fittedEval,
    },
    fittedParams: {
      rawLogitWeights: learnedRaw,
      normalizedWeights: learnedNormalized,
      flatBias: Number(fitted.flatBias.toFixed(4)),
      dirBias: Number(fitted.dirBias.toFixed(4)),
      vixCoef: Number(fitted.vixCoef.toFixed(4)),
    },
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log('\n=== WALK-FORWARD OUT-OF-SAMPLE BACKTEST RESULTS ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('[backtest] fatal:', err);
  process.exit(1);
});
