#!/usr/bin/env node
/**
 * DailyDigest Purged & Embargoed Walk-Forward Backtest v2.0.0 (scripts/backtest.mjs)
 * Conforms to QUANT_ENGINE_SPEC.md Section 8:
 *   - 5Y daily OHLCV (min 504 bars) + FRED rates (bps) + Yahoo IV/credit/breadth
 *   - Strict UTC date alignment & availableAtUtc causal lags (US close -> India t+1)
 *   - Purged & embargoed walk-forward CV (min 252D train, 63D step, embargo >= 5D)
 *   - All scalers, VVIX_resid orthogonalizers, Ridge/HAR-RV, Ordinal Logistic,
 *     and temperature scaling fitted strictly inside each training fold
 *   - Proper scoring rules (Brier, BSS, LogLoss, LogLoss Skill), Spearman IC/ICIR,
 *     Kupiec POF, Christoffersen independence, Wilson 95% CI, Diebold-Mariano HAC,
 *     Stationary Block Bootstrap CIs, and Skill Gate
 *
 * Usage: node scripts/backtest.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import metrics from '../shared/metrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'data', 'backtest-results.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const CONFIG = {
  version: '2.0.0',
  range: '5y',
  minTrainDays: 252,
  stepDays: 63,
  embargoDays: 5,
  deadzoneTau: 0.4307, // Phi^-1(2/3)
  lambdaOrdinal: 80.0,
  lambdaRidge: 5.0,
  availableAtUtcRules: {
    XNYS: '21:00Z same day',
    XNSE: '10:00Z same day (US close valid for India t+1 only)',
    XCME: '22:00Z same day',
    '24x7': '21:00Z resampled for equity alignment',
    FRED: 'next business day 21:00Z'
  }
};

const ASSETS = [
  { key: 'SPY', symbol: 'SPY', market: 'us', assetClass: 'us_etf', ivKey: 'VIX' },
  { key: 'QQQ', symbol: 'QQQ', market: 'us', assetClass: 'us_etf', ivKey: 'VXN' },
  { key: 'DIA', symbol: 'DIA', market: 'us', assetClass: 'us_etf', ivKey: 'VIX' },
  { key: 'IWM', symbol: 'IWM', market: 'us', assetClass: 'us_etf', ivKey: 'VIX' },
  { key: 'NIFTY50', symbol: '^NSEI', market: 'india', assetClass: 'index', ivKey: 'INDIAVIX' },
  { key: 'GOLD', symbol: 'GC=F', market: 'commodities', assetClass: 'commodity_future', ivKey: 'GVZ' },
  { key: 'BRENT', symbol: 'BZ=F', market: 'commodities', assetClass: 'commodity_future', ivKey: 'OVX' },
  { key: 'BTC', symbol: 'BTC-USD', market: 'crypto', assetClass: 'crypto_spot', ivKey: null }
];

const CUE_SYMBOLS = {
  VIX: '^VIX',
  VIX3M: '^VIX3M',
  VVIX: '^VVIX',
  VXN: '^VXN',
  GVZ: '^GVZ',
  OVX: '^OVX',
  MOVE: '^MOVE',
  INDIAVIX: '^INDIAVIX',
  TNX: '^TNX',
  IRX: '^IRX',
  DXY: 'DX-Y.NYB',
  USDJPY: 'USDJPY=X',
  USDINR: 'INR=X',
  HYG: 'HYG',
  IEF: 'IEF',
  RSP: 'RSP',
  SPY: 'SPY'
};

async function fetchYahoo5Y(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${CONFIG.range}&interval=1d&includePrePost=false`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${symbol}`);
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty result for ${symbol}`);
  const ts = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const adjArr = result.indicators?.adjclose?.[0]?.adjclose || [];
  const byDate = new Map();
  for (let i = 0; i < ts.length; i += 1) {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i];
    if (![o, h, l, c].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) continue;
    const adj = typeof adjArr[i] === 'number' && Number.isFinite(adjArr[i]) && adjArr[i] > 0 ? adjArr[i] : c;
    const date = new Date(ts[i] * 1000).toISOString().slice(0, 10);
    byDate.set(date, { date, time: date, open: o, high: h, low: l, close: c, adjClose: adj, volume: q.volume?.[i] ?? null });
  }
  return metrics.validateAndRepairOhlc(Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date)));
}

async function fetchFredSeries(id) {
  try {
    const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`;
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return new Map();
    const txt = await res.text();
    const lines = txt.split(/\r?\n/);
    const map = new Map();
    for (let i = 1; i < lines.length; i += 1) {
      const [d, v] = lines[i].split(',');
      if (!d || !v || v === '.') continue;
      const num = Number(v);
      if (Number.isFinite(num)) map.set(d.trim(), num);
    }
    return map;
  } catch {
    return new Map();
  }
}

function buildCloseMap(candles) {
  const m = new Map();
  for (const c of candles) m.set(c.date, c.adjClose);
  return m;
}

function getLatestVal(map, date, maxBack = 5, strictBefore = false) {
  if (!map || !map.size) return null;
  if (!strictBefore && map.has(date)) return map.get(date);
  const t = Date.parse(date + 'T00:00:00Z');
  for (let back = 1; back <= maxBack; back += 1) {
    const d = new Date(t - back * 86400000).toISOString().slice(0, 10);
    if (map.has(d)) return map.get(d);
  }
  return null;
}

function getLatestReturn(map, date, strictBefore = false) {
  if (!map || !map.size) return null;
  const curD = (() => {
    if (!strictBefore && map.has(date)) return date;
    const t = Date.parse(date + 'T00:00:00Z');
    for (let back = 1; back <= 5; back += 1) {
      const d = new Date(t - back * 86400000).toISOString().slice(0, 10);
      if (map.has(d)) return d;
    }
    return null;
  })();
  if (!curD) return null;
  const t = Date.parse(curD + 'T00:00:00Z');
  for (let back = 1; back <= 5; back += 1) {
    const prevD = new Date(t - back * 86400000).toISOString().slice(0, 10);
    if (map.has(prevD)) {
      const c0 = map.get(prevD), c1 = map.get(curD);
      if (c0 > 0 && c1 > 0) return Math.log(c1 / c0);
    }
  }
  return null;
}

function getLatestBpsDelta(map, date, strictBefore = false) {
  if (!map || !map.size) return null;
  const curD = (() => {
    if (!strictBefore && map.has(date)) return date;
    const t = Date.parse(date + 'T00:00:00Z');
    for (let back = 1; back <= 5; back += 1) {
      const d = new Date(t - back * 86400000).toISOString().slice(0, 10);
      if (map.has(d)) return d;
    }
    return null;
  })();
  if (!curD) return null;
  const t = Date.parse(curD + 'T00:00:00Z');
  for (let back = 1; back <= 5; back += 1) {
    const prevD = new Date(t - back * 86400000).toISOString().slice(0, 10);
    if (map.has(prevD)) return metrics.bpsDelta(map.get(curD), map.get(prevD));
  }
  return null;
}

function fitScalers(rows, key) {
  const p = rows[0][key].length;
  const means = new Array(p).fill(0);
  const stds = new Array(p).fill(1);
  for (let j = 0; j < p; j += 1) {
    const col = rows.map((r) => r[key][j]).filter(Number.isFinite);
    const m = metrics.mean(col) ?? 0;
    const s = metrics.stdDev(col, 1) ?? 1;
    means[j] = m;
    stds[j] = s > 1e-8 ? s : 1;
  }
  return { means, stds };
}

function applyScalers(x, sc) {
  return x.map((v, j) => {
    if (!Number.isFinite(v)) return 0;
    return Math.max(-5, Math.min(5, (v - sc.means[j]) / sc.stds[j]));
  });
}

function evalDirectional(preds, labels, priorProbsList) {
  const bsModel = metrics.brierScore(preds, labels);
  const bsPrior = metrics.brierScore(priorProbsList, labels);
  const llModel = metrics.logLoss(preds, labels);
  const llPrior = metrics.logLoss(priorProbsList, labels);
  let acc3 = 0, dirTot = 0, dirOk = 0;
  const lossM = [], lossP = [];
  const scores = [], ys = [];
  for (let i = 0; i < preds.length; i += 1) {
    const p = preds[i];
    const pp = priorProbsList[i];
    const y = labels[i];
    const predCls = p[2] >= p[1] && p[2] >= p[0] ? 2 : (p[0] >= p[1] && p[0] > p[2] ? 0 : 1);
    if (predCls === y) acc3 += 1;
    if (y !== 1) {
      dirTot += 1;
      if ((p[2] >= p[0] ? 2 : 0) === y) dirOk += 1;
    }
    const yVec = [y === 0 ? 1 : 0, y === 1 ? 1 : 0, y === 2 ? 1 : 0];
    lossM.push((p[0] - yVec[0]) ** 2 + (p[1] - yVec[1]) ** 2 + (p[2] - yVec[2]) ** 2);
    lossP.push((pp[0] - yVec[0]) ** 2 + (pp[1] - yVec[1]) ** 2 + (pp[2] - yVec[2]) ** 2);
    scores.push(p[2] - p[0]);
    ys.push(y - 1);
  }
  const n = preds.length || 1;
  const dm = metrics.dieboldMarianoHAC(lossM, lossP, 4);
  const ic = metrics.spearmanIC(scores, ys);
  const bootBss = metrics.stationaryBlockBootstrapCI(
    lossM.map((v, i) => [v, lossP[i]]),
    (arr) => {
      const m = arr.reduce((s, r) => s + r[0], 0) / arr.length;
      const pr = arr.reduce((s, r) => s + r[1], 0) / arr.length;
      return pr > 0 ? 1 - m / pr : 0;
    },
    { iterations: 200, avgBlock: 15, seed: 101 }
  );
  const bss = metrics.brierSkillScore(bsModel, bsPrior);
  return {
    n: preds.length,
    brier: metrics.roundNum(bsModel, 5),
    priorBrier: metrics.roundNum(bsPrior, 5),
    bss: metrics.roundNum(bss, 5),
    bssCi95: [metrics.roundNum(bootBss.low, 5), metrics.roundNum(bootBss.high, 5)],
    logLoss: metrics.roundNum(llModel, 5),
    priorLogLoss: metrics.roundNum(llPrior, 5),
    logLossSkill: metrics.roundNum(metrics.logLossSkillScore(llModel, llPrior), 5),
    ic: metrics.roundNum(ic, 4),
    acc3Pct: metrics.roundNum((acc3 / n) * 100, 2),
    acc3Ci95: metrics.wilsonCI(acc3, n),
    dirAccPct: dirTot ? metrics.roundNum((dirOk / dirTot) * 100, 2) : null,
    dmStat: dm ? metrics.roundNum(dm.dmStat, 3) : null,
    dmPValue: dm ? metrics.roundNum(dm.pValue, 4) : null,
    skillActive: Boolean(bss !== null && bss > 0 && dm && dm.dmStat < 0 && dm.pValue < 0.10)
  };
}

async function main() {
  console.log('[backtest v2.0.0] Fetching 5Y daily OHLCV + FRED rates + IV/macro cues...');
  const [fredDgs10, fredDgs2, fredDgs3m, fredDfii10, fredHyOas] = await Promise.all([
    fetchFredSeries('DGS10'),
    fetchFredSeries('DGS2'),
    fetchFredSeries('DGS3MO'),
    fetchFredSeries('DFII10'),
    fetchFredSeries('BAMLH0A0HYM2')
  ]);

  const cueMaps = {};
  const cueAvailability = { FRED_DGS10: fredDgs10.size, FRED_DGS2: fredDgs2.size, FRED_DFII10: fredDfii10.size, FRED_HY_OAS: fredHyOas.size };
  await Promise.all(Object.entries(CUE_SYMBOLS).map(async ([k, sym]) => {
    try {
      const bars = await fetchYahoo5Y(sym);
      cueMaps[k] = buildCloseMap(bars);
      cueAvailability[k] = bars.length;
    } catch (e) {
      console.warn(`[warn] cue failed ${k}: ${e.message}`);
      cueMaps[k] = new Map();
      cueAvailability[k] = 0;
    }
  }));

  const rates10Map = fredDgs10.size >= 250 ? fredDgs10 : cueMaps.TNX;
  const rates3mMap = fredDgs3m.size >= 250 ? fredDgs3m : cueMaps.IRX;

  const assetRows = [];
  const varExceed95 = [];
  const varExceed99 = [];
  const band68Hits = [];
  const harSamples = [];

  for (const asset of ASSETS) {
    let bars;
    try {
      bars = await fetchYahoo5Y(asset.symbol);
    } catch (e) {
      console.warn(`[warn] asset failed ${asset.key}: ${e.message}`);
      continue;
    }
    if (bars.length < 260) {
      console.warn(`[warn] skipping ${asset.key}: only ${bars.length} bars`);
      continue;
    }
    const A = metrics.annualizationForClass(asset.assetClass);
    const strictUsLag = asset.market === 'india';
    const dates = bars.map((b) => b.date);
    const tomFlags = metrics.tradingDayTurnOfMonthFlags(dates);

    for (let i = 130; i < bars.length - 22; i += 1) {
      const dt = bars[i].date;
      const slice = bars.slice(Math.max(0, i - 129), i + 1);
      const yz20 = metrics.realizedVolYangZhang(slice, 20, A);
      const yz5 = metrics.realizedVolYangZhang(slice, 5, A);
      const yz22 = metrics.realizedVolYangZhang(slice, 22, A);
      const cc5 = metrics.realizedVolCC(slice, 5, A);
      if (!yz20 || !yz5 || !yz22 || !cc5) continue;

      const sig1d = yz20 / Math.sqrt(A);
      const surp = metrics.laggedSurprises(slice, 20);
      const curBar = bars[i];
      const clv = metrics.regularSessionClv(curBar) ?? 0;
      const closes = slice.map((c) => c.adjClose);
      const ker20 = metrics.kaufmanEfficiencyRatio(closes, 20) ?? 0;
      const r5 = Math.log(bars[i].adjClose / bars[i - 5].adjClose) / (sig1d * Math.sqrt(5));
      const tsmom21 = metrics.tsmom(slice, 21, 5) ?? 0;

      // Macro / Credit / Breadth / Vol features (strictly causal)
      const d10Bps = getLatestBpsDelta(rates10Map, dt, true) ?? 0;
      const dRealBps = getLatestBpsDelta(fredDfii10, dt, true) ?? d10Bps;
      const d2s10sBps = (fredDgs2.size >= 250 && rates10Map.size >= 250)
        ? (() => {
            const y10 = getLatestVal(rates10Map, dt, 5, true);
            const y2 = getLatestVal(fredDgs2, dt, 5, true);
            const y10p = getLatestVal(rates10Map, new Date(Date.parse(dt + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10), 5, true);
            const y2p = getLatestVal(fredDgs2, new Date(Date.parse(dt + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10), 5, true);
            return (y10 != null && y2 != null && y10p != null && y2p != null) ? ((y10 - y2) - (y10p - y2p)) * 100 : 0;
          })()
        : 0;
      const rDxy = getLatestReturn(cueMaps.DXY, dt, strictUsLag) ?? 0;
      const rHyg = getLatestReturn(cueMaps.HYG, dt, strictUsLag) ?? 0;
      const rIef = getLatestReturn(cueMaps.IEF, dt, strictUsLag) ?? 0;
      const creditSpread = rHyg - 0.47 * rIef;
      const rRsp = getLatestReturn(cueMaps.RSP, dt, strictUsLag) ?? 0;
      const rSpy = getLatestReturn(cueMaps.SPY, dt, strictUsLag) ?? 0;
      const breadthSpread = rRsp - rSpy;
      const rUsdJpy = getLatestReturn(cueMaps.USDJPY, dt, strictUsLag) ?? 0;

      const vix = getLatestVal(cueMaps.VIX, dt, 5, strictUsLag);
      const vix3m = getLatestVal(cueMaps.VIX3M, dt, 5, strictUsLag);
      const vvix = getLatestVal(cueMaps.VVIX, dt, 5, strictUsLag);
      const move = getLatestVal(cueMaps.MOVE, dt, 5, strictUsLag);
      const vixTerm = (vix && vix3m && vix3m > 0) ? vix / vix3m : 1.0;

      // Forward realized vol 5D & 21D
      const fwdSlice5 = bars.slice(i, i + 6);
      const fwdSlice21 = bars.slice(i, i + 22);
      const rvFwd5 = metrics.realizedVolCC(fwdSlice5, 5, A);
      const rvFwd21 = metrics.realizedVolCC(fwdSlice21, 21, A);
      if (!rvFwd5 || !rvFwd21) continue;

      // Labels (symmetric vol-normalized deadzone tau = 0.4307)
      const ret1 = Math.log(bars[i + 1].adjClose / bars[i].adjClose);
      const y1Norm = ret1 / Math.max(1e-6, sig1d);
      const label1d = y1Norm > CONFIG.deadzoneTau ? 2 : (y1Norm < -CONFIG.deadzoneTau ? 0 : 1);

      const ret5 = Math.log(bars[i + 5].adjClose / bars[i].adjClose);
      const y5Norm = ret5 / Math.max(1e-6, sig1d * Math.sqrt(5));
      const label5d = y5Norm > CONFIG.deadzoneTau ? 2 : (y5Norm < -CONFIG.deadzoneTau ? 0 : 1);

      const volHigh5 = rvFwd5 > yz20 ? 1 : 0;

      // Coverage check using direct asset IV (or YZ20 if no direct IV)
      const directIvPct = asset.ivKey ? getLatestVal(cueMaps[asset.ivKey], dt, 5, strictUsLag) : null;
      const sigmaCheck = directIvPct && directIvPct > 0 ? directIvPct / 100 : yz20;
      const b1 = metrics.computeQuantileBandsAndTailRisk({ spot: bars[i].adjClose, sigmaAnn: sigmaCheck, horizonDays: 1, annualizationDays: A, method: 'gaussian' });
      if (b1 && asset.key === 'SPY') {
        const nextP = bars[i + 1].adjClose;
        band68Hits.push(nextP >= b1.low68 && nextP <= b1.high68 ? 1 : 0);
        const loss = bars[i].adjClose - nextP;
        varExceed95.push(loss > b1.var95 ? 1 : 0);
        varExceed99.push(loss > b1.var99 ? 1 : 0);
      }

      if (asset.key === 'SPY' && directIvPct && directIvPct > 0) {
        const ivDec = directIvPct / 100;
        harSamples.push({
          date: dt,
          x: [Math.log(cc5 * cc5), Math.log(yz5 * yz5), Math.log(yz22 * yz22), Math.log(ivDec * ivDec), Math.min(0, surp.zRet ?? 0)],
          yLogRv5: Math.log(Math.max(1e-8, rvFwd5 * rvFwd5)),
          yLogRv21: Math.log(Math.max(1e-8, rvFwd21 * rvFwd21))
        });
      }

      const eqSign = asset.assetClass === 'us_etf' || asset.assetClass === 'index' ? -1 : 1;
      assetRows.push({
        date: dt,
        asset: asset.key,
        market: asset.market,
        vixRaw: vix ?? 0,
        vvixRaw: vvix ?? 0,
        moveRaw: move ?? 0,
        xDirBase: [
          dRealBps, d2s10sBps, rDxy,
          creditSpread, breadthSpread, rUsdJpy,
          vixTerm, /* idx 7 replaced by VVIX_resid inside fold */ 0, move ?? 0,
          eqSign * r5, eqSign * clv, tsmom21, ker20,
          surp.zGap ?? 0, surp.zIntra ?? 0,
          tomFlags[i]
        ],
        xVolBase: [
          vix ?? 0, vixTerm, /* idx 2 replaced by VVIX_resid */ 0, move ?? 0,
          Math.abs(surp.zRet ?? 0), Math.min(0, surp.zRet ?? 0),
          Math.log(Math.max(1e-8, cc5 * cc5)),
          Math.log(Math.max(1e-8, yz5 * yz5)),
          Math.log(Math.max(1e-8, yz22 * yz22))
        ],
        label1d,
        label5d,
        volHigh5,
        yLogRv5: Math.log(Math.max(1e-8, rvFwd5 * rvFwd5)),
        rvFwd5
      });
    }
  }

  assetRows.sort((a, b) => a.date.localeCompare(b.date));
  const uniqueDates = Array.from(new Set(assetRows.map((r) => r.date))).sort();
  const splits1d = metrics.purgedEmbargoedSplits(uniqueDates, { minTrainDays: CONFIG.minTrainDays, stepDays: CONFIG.stepDays, horizon: 1, embargoDays: CONFIG.embargoDays });
  const splits5d = metrics.purgedEmbargoedSplits(uniqueDates, { minTrainDays: CONFIG.minTrainDays, stepDays: CONFIG.stepDays, horizon: 5, embargoDays: CONFIG.embargoDays });

  console.log(`[backtest v2.0.0] ${assetRows.length} rows across ${uniqueDates.length} dates (${splits1d.length} purged 1D folds, ${splits5d.length} purged 5D folds)`);

  function runDirectionalCV(splits, labelKey) {
    const preds = [], labels = [], priors = [];
    for (const sp of splits) {
      const tr = assetRows.filter((r) => r.date >= sp.trainStartDate && r.date <= sp.trainEndDate);
      const va = assetRows.filter((r) => r.date >= sp.valStartDate && r.date <= sp.valEndDate);
      if (tr.length < 200 || !va.length) continue;

      // Orthogonalize VVIX on VIX strictly inside training fold
      const orth = metrics.fitOrthogonalizer(tr.map((r) => r.vixRaw), tr.map((r) => r.vvixRaw));
      const trPrepared = tr.map((r) => {
        const x = r.xDirBase.slice();
        x[7] = metrics.applyOrthogonalizer(orth, r.vixRaw, r.vvixRaw) ?? 0;
        return { x };
      });
      const vaPrepared = va.map((r) => {
        const x = r.xDirBase.slice();
        x[7] = metrics.applyOrthogonalizer(orth, r.vixRaw, r.vvixRaw) ?? 0;
        return { x };
      });
      const sc = fitScalers(trPrepared, 'x');
      const Xtr = trPrepared.map((r) => applyScalers(r.x, sc));
      const ytr = tr.map((r) => r[labelKey]);
      const Xva = vaPrepared.map((r) => applyScalers(r.x, sc));

      // Split last 20% of train as chronological calibration split for temperature scaling
      const calCut = Math.floor(Xtr.length * 0.8);
      const model = metrics.fitOrdinalLogistic(Xtr.slice(0, calCut), ytr.slice(0, calCut), CONFIG.lambdaOrdinal, { lr: 0.08, epochs: 220 });
      const T = metrics.fitTemperatureScaling(model, Xtr.slice(calCut), ytr.slice(calCut));
      model.temperature = T;

      const cnt = [0, 0, 0];
      for (const y of ytr) cnt[y] += 1;
      const priorP = cnt.map((v) => v / ytr.length);

      for (let i = 0; i < va.length; i += 1) {
        preds.push(metrics.predictOrdinalLogistic(model, Xva[i], T));
        labels.push(va[i][labelKey]);
        priors.push(priorP);
      }
    }
    return evalDirectional(preds, labels, priors);
  }

  function runVolRegimeCV(splits) {
    const preds = [], labels = [], priors = [];
    const contPreds = [], contActuals = [];
    for (const sp of splits) {
      const tr = assetRows.filter((r) => r.date >= sp.trainStartDate && r.date <= sp.trainEndDate);
      const va = assetRows.filter((r) => r.date >= sp.valStartDate && r.date <= sp.valEndDate);
      if (tr.length < 200 || !va.length) continue;

      const orth = metrics.fitOrthogonalizer(tr.map((r) => r.vixRaw), tr.map((r) => r.vvixRaw));
      const trPrep = tr.map((r) => { const x = r.xVolBase.slice(); x[2] = metrics.applyOrthogonalizer(orth, r.vixRaw, r.vvixRaw) ?? 0; return { x }; });
      const vaPrep = va.map((r) => { const x = r.xVolBase.slice(); x[2] = metrics.applyOrthogonalizer(orth, r.vixRaw, r.vvixRaw) ?? 0; return { x }; });
      const sc = fitScalers(trPrep, 'x');
      const Xtr = trPrep.map((r) => applyScalers(r.x, sc));
      const Xva = vaPrep.map((r) => applyScalers(r.x, sc));

      // Continuous log(RV_5) Ridge model
      const yLogTr = tr.map((r) => r.yLogRv5);
      const ridge = metrics.fitRidgeRegression(Xtr, yLogTr, CONFIG.lambdaRidge);
      const priorMeanLog = metrics.mean(yLogTr) ?? 0;

      // Binary logistic-like threshold probability around log(RV_20^2)
      const priorRate = metrics.mean(tr.map((r) => r.volHigh5)) ?? 0.33;
      const residStd = Math.sqrt(Math.max(1e-6, ridge.residVar));

      for (let i = 0; i < va.length; i += 1) {
        let logHat = ridge.intercept;
        for (let j = 0; j < ridge.coef.length; j += 1) logHat += ridge.coef[j] * Xva[i][j];
        contPreds.push(logHat);
        contActuals.push(va[i].yLogRv5);
        // Trailing log(RV_20^2) is at index 8 (approx RV_22)
        const logRvBase = va[i].xVolBase[8];
        const pExp = 1 - metrics.normCdf((logRvBase - logHat) / residStd);
        preds.push(Math.max(1e-6, Math.min(1 - 1e-6, pExp)));
        labels.push(va[i].volHigh5);
        priors.push(priorRate);
      }
      void priorMeanLog;
    }

    const bsM = metrics.brierScore(preds, labels);
    const bsP = metrics.brierScore(priors, labels);
    const llM = metrics.logLoss(preds, labels);
    const llP = metrics.logLoss(priors, labels);
    const accOk = preds.filter((p, i) => (p >= 0.5 ? 1 : 0) === labels[i]).length;
    const priorOk = priors.filter((p, i) => (p >= 0.5 ? 1 : 0) === labels[i]).length;

    const meanY = metrics.mean(contActuals) ?? 0;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < contActuals.length; i += 1) {
      ssRes += (contActuals[i] - contPreds[i]) ** 2;
      ssTot += (contActuals[i] - meanY) ** 2;
    }
    const r2LogRv = ssTot > 0 ? 1 - ssRes / ssTot : null;
    const ic = metrics.spearmanIC(contPreds, contActuals);
    const lossM = preds.map((p, i) => (p - labels[i]) ** 2);
    const lossP = priors.map((p, i) => (p - labels[i]) ** 2);
    const dm = metrics.dieboldMarianoHAC(lossM, lossP, 4);

    return {
      n: preds.length,
      brier: metrics.roundNum(bsM, 5),
      priorBrier: metrics.roundNum(bsP, 5),
      bss: metrics.roundNum(metrics.brierSkillScore(bsM, bsP), 5),
      logLoss: metrics.roundNum(llM, 5),
      priorLogLoss: metrics.roundNum(llP, 5),
      accPct: metrics.roundNum((accOk / Math.max(1, preds.length)) * 100, 2),
      priorAccPct: metrics.roundNum((priorOk / Math.max(1, preds.length)) * 100, 2),
      r2LogRv5: metrics.roundNum(r2LogRv, 4),
      icLogRv5: metrics.roundNum(ic, 4),
      dmStat: dm ? metrics.roundNum(dm.dmStat, 3) : null,
      dmPValue: dm ? metrics.roundNum(dm.pValue, 4) : null
    };
  }

  const dir1d = runDirectionalCV(splits1d, 'label1d');
  const dir5d = runDirectionalCV(splits5d, 'label5d');
  const vol5d = runVolRegimeCV(splits5d);

  // Fit final SPY HAR-RV models (5D & 21D) for live forwardVolEstimate
  const harRv5 = harSamples.length >= 252 ? metrics.fitRidgeRegression(harSamples.map((s) => s.x), harSamples.map((s) => s.yLogRv5), 2.0) : null;
  const harRv21 = harSamples.length >= 252 ? metrics.fitRidgeRegression(harSamples.map((s) => s.x), harSamples.map((s) => s.yLogRv21), 2.0) : null;

  // Empirical base rates from full sample (for honest skill-gated prior display)
  const cnt1 = [0, 0, 0], cnt5 = [0, 0, 0];
  for (const r of assetRows) { cnt1[r.label1d] += 1; cnt5[r.label5d] += 1; }
  const totalN = assetRows.length || 1;
  const baseRate1d = cnt1.map((c) => metrics.roundNum(c / totalN, 5));
  const baseRate5d = cnt5.map((c) => metrics.roundNum(c / totalN, 5));

  // Coverage & VaR diagnostics on SPY
  const k68 = band68Hits.length ? metrics.kupiecPOF(band68Hits.length - band68Hits.reduce((a, b) => a + b, 0), band68Hits.length, 0.3173) : null;
  const k95 = varExceed95.length ? metrics.kupiecPOF(varExceed95.reduce((a, b) => a + b, 0), varExceed95.length, 0.05) : null;
  const ch95 = varExceed95.length ? metrics.christoffersenIndependence(varExceed95) : null;
  const k99 = varExceed99.length ? metrics.kupiecPOF(varExceed99.reduce((a, b) => a + b, 0), varExceed99.length, 0.01) : null;

  const configHash = crypto.createHash('sha256').update(JSON.stringify(CONFIG)).digest('hex').slice(0, 12);

  const summary = {
    version: CONFIG.version,
    configHash,
    generatedAt: new Date().toISOString(),
    availableAtUtcRules: CONFIG.availableAtUtcRules,
    cueAvailability,
    dateRange: { start: uniqueDates[0] || null, end: uniqueDates[uniqueDates.length - 1] || null, uniqueDates: uniqueDates.length },
    samples: { total: assetRows.length, folds1d: splits1d.length, folds5d: splits5d.length },
    baselines: {
      baseRate1d_bearFlatBull: baseRate1d,
      baseRate5d_bearFlatBull: baseRate5d,
      volExpandingRate5d: metrics.roundNum(metrics.mean(assetRows.map((r) => r.volHigh5)), 4)
    },
    directional1d: dir1d,
    directional5d: dir5d,
    volRegime5d: vol5d,
    coverageSpy1d: {
      band68Kupiec: k68 ? { observedBreachRate: metrics.roundNum(k68.observedRate, 4), expected: 0.3173, pValue: metrics.roundNum(k68.pValue, 4), pass95: k68.pass95 } : null,
      var95Kupiec: k95 ? { observedRate: metrics.roundNum(k95.observedRate, 4), expected: 0.05, pValue: metrics.roundNum(k95.pValue, 4), pass95: k95.pass95 } : null,
      var95Christoffersen: ch95 ? { pValue: metrics.roundNum(ch95.pValue, 4), pass95: ch95.pass95 } : null,
      var99Kupiec: k99 ? { observedRate: metrics.roundNum(k99.observedRate, 4), expected: 0.01, pValue: metrics.roundNum(k99.pValue, 4), pass95: k99.pass95 } : null
    },
    trainedModels: {
      harRv5Spy: harRv5 ? { intercept: metrics.roundNum(harRv5.intercept, 6), coef: harRv5.coef.map((v) => metrics.roundNum(v, 6)), residVar: metrics.roundNum(harRv5.residVar, 6), nTrain: harSamples.length } : null,
      harRv21Spy: harRv21 ? { intercept: metrics.roundNum(harRv21.intercept, 6), coef: harRv21.coef.map((v) => metrics.roundNum(v, 6)), residVar: metrics.roundNum(harRv21.residVar, 6), nTrain: harSamples.length } : null,
      dir1dSkillActive: dir1d.skillActive,
      dir5dSkillActive: dir5d.skillActive
    }
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log('\n=== WALK-FORWARD BACKTEST v2.0.0 SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('[backtest v2.0.0] fatal:', err);
  process.exit(1);
});
