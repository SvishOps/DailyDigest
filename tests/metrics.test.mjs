import test from 'node:test';
import assert from 'node:assert/strict';
import metrics from '../shared/metrics.js';

function makeCandles(closes, opts = {}) {
  const startMs = Date.UTC(2024, 0, 2);
  let dayOffset = 0;
  const out = [];
  for (let i = 0; i < closes.length; i += 1) {
    let dt = new Date(startMs + dayOffset * 86400000);
    while (!opts.includeWeekends && (dt.getUTCDay() === 0 || dt.getUTCDay() === 6)) {
      dayOffset += 1;
      dt = new Date(startMs + dayOffset * 86400000);
    }
    const ymd = dt.toISOString().slice(0, 10);
    const c = closes[i];
    const o = i > 0 ? closes[i - 1] * (1 + (opts.gap || 0)) : c;
    const wick = opts.wick ?? 0.01;
    const h = Math.max(o, c) * (1 + wick);
    const l = Math.min(o, c) * (1 - wick);
    out.push({
      date: ymd,
      time: ymd,
      tsUtc: `${ymd}T21:00:00Z`,
      availableAtUtc: `${ymd}T21:00:00Z`,
      open: o,
      high: h,
      low: l,
      close: c,
      adjClose: c,
      volume: opts.zeroVolume ? 0 : (opts.volume ?? 1000000)
    });
    dayOffset += 1;
  }
  return out;
}

// 1. Temporal causality
test('Section 10.1: filterPointInTime strictly excludes future availableAtUtc observations', () => {
  const records = [
    { date: '2026-12-01', availableAtUtc: '2026-12-01T10:00:00Z', value: 100 },
    { date: '2026-12-01', availableAtUtc: '2026-12-01T21:00:00Z', value: 999 }, // US close not yet valid for India 10:00Z
    { date: '2026-12-02', availableAtUtc: '2026-12-02T10:00:00Z', value: 5000 }
  ];
  const cutoff = '2026-12-01T10:00:00Z';
  const filteredA = metrics.filterPointInTime(records, cutoff);
  const mutated = records.map((r, i) => (i > 0 ? { ...r, value: r.value * 777 } : r));
  const filteredB = metrics.filterPointInTime(mutated, cutoff);
  assert.equal(filteredA.length, 1);
  assert.deepEqual(filteredA, filteredB);
});

// 2. Date alignment & PSD correlation matrix
test('Section 10.2: UTC-date inner join prevents weekend/holiday shift and Ledoit-Wolf corr is symmetric PSD', () => {
  const base = [];
  for (let i = 0; i < 60; i += 1) base.push(100 * Math.exp(0.001 * i + 0.02 * Math.sin(i * 0.7)));
  const a = makeCandles(base);
  const b = makeCandles(base.map((v) => v * 2));
  // Insert weekend crypto rows into c — must NOT shift pairing with a/b
  const c = [...a];
  c.splice(10, 0, { date: '2024-01-06', time: '2024-01-06', open: 999, high: 1005, low: 995, close: 999, adjClose: 999, volume: 100 });
  c.splice(20, 0, { date: '2024-01-13', time: '2024-01-13', open: 1, high: 2, low: 0.5, close: 1, adjClose: 1, volume: 100 });

  const corr = metrics.computeCrossAssetCorrelations({ A: a, B: b, C: c }, 40);
  assert.equal(corr.matrix.A.A, 1);
  assert.ok(Math.abs(corr.matrix.A.B - 1) < 1e-6);
  assert.ok(Math.abs(corr.matrix.A.C - 1) < 1e-6, `weekend rows shifted alignment: ${corr.matrix.A.C}`);
  assert.equal(corr.matrix.A.B, corr.matrix.B.A);
  for (const eig of corr.eigenvalues) {
    assert.ok(eig >= -1e-9, `negative eigenvalue ${eig}`);
  }
  assert.ok(corr.nEff >= 30 && corr.lowSample === false);
});

// 3. Volatility accuracy, positivity & Student-t ES convergence
test('Section 10.3: Yang-Zhang matches exact reference, bands stay > 0 at extreme vol, ES converges to Gaussian', () => {
  // Constant OHLC bars -> zero Yang-Zhang vol
  const flat = makeCandles(new Array(25).fill(100), { wick: 0 });
  assert.equal(metrics.realizedVolYangZhang(flat, 20, 252), 0);

  // Hand-verified 5-bar Yang-Zhang vector
  const bars = [
    { open: 100, high: 102, low: 99, close: 101 },
    { open: 102, high: 104, low: 101, close: 103 },
    { open: 102.5, high: 105, low: 101.5, close: 102 },
    { open: 101, high: 103, low: 100, close: 102.8 },
    { open: 103.5, high: 106, low: 102.5, close: 105 },
    { open: 104, high: 105.5, low: 103, close: 103.5 }
  ];
  const W = 5, A = 252;
  const os = [], cs = [], rs = [];
  for (let i = 1; i <= W; i += 1) {
    const o = Math.log(bars[i].open / bars[i - 1].close);
    const c = Math.log(bars[i].close / bars[i].open);
    const u = Math.log(bars[i].high / bars[i].open);
    const d = Math.log(bars[i].low / bars[i].open);
    os.push(o); cs.push(c); rs.push(u * (u - c) + d * (d - c));
  }
  const mO = os.reduce((a, b) => a + b) / W;
  const mC = cs.reduce((a, b) => a + b) / W;
  const vO = os.reduce((s, x) => s + (x - mO) ** 2, 0) / (W - 1);
  const vC = cs.reduce((s, x) => s + (x - mC) ** 2, 0) / (W - 1);
  const vR = rs.reduce((a, b) => a + b) / W;
  const k = 0.34 / (1.34 + (W + 1) / (W - 1));
  const expectedYz = Math.sqrt(A * (vO + k * vC + (1 - k) * vR));
  assert.ok(Math.abs(metrics.realizedVolYangZhang(bars, W, A) - expectedYz) < 1e-6);

  // Extreme crypto volatility -> all quantile targets strictly > 0
  const extreme = metrics.computeQuantileBandsAndTailRisk({
    spot: 100000, sigmaAnn: 2.5, horizonDays: 30, annualizationDays: 365, method: 'cornish_fisher', skew: -1.4, excessKurtosis: 5.5
  });
  for (const px of Object.values(extreme.targets)) {
    assert.ok(Number.isFinite(px) && px > 0, `non-positive target: ${px}`);
  }

  // Student-t ES converges to Gaussian ES (2.0627 * sigma_h at alpha = 0.05) as nu -> infinity
  const sigAnn = 0.20 * Math.sqrt(252);
  const g = metrics.computeQuantileBandsAndTailRisk({ spot: 100, sigmaAnn: sigAnn, horizonDays: 1, annualizationDays: 252, method: 'student_t', nu: 1e6 });
  const expectedEsCoeff = metrics.normPdf(metrics.normInv(0.95)) / 0.05; // ~2.06271
  // Add back 0.5*sigma^2 drift offset since muH = -0.5*sigma^2
  const actualCoeff = (g.es95Pct + g.muH) / g.sigmaH;
  assert.ok(Math.abs(actualCoeff - expectedEsCoeff) < 1e-3, `ES coeff ${actualCoeff} vs ${expectedEsCoeff}`);
});

// 4. Standard technicals & Volume Profile / TPO fallback
test('Section 10.4: EMA null guard, Wilder RSI/ATR, and 70% Volume Profile / TPO fallback', () => {
  const shortBars = makeCandles([100, 101, 102, 103, 104, 105, 106, 107, 108, 109]);
  assert.equal(metrics.calcEma(shortBars.map((c) => c.close), 50), null);
  assert.equal(metrics.wilderRsi(shortBars.map((c) => c.close), 14), null);
  assert.equal(metrics.wilderAtr(shortBars, 14), null);
  assert.equal(metrics.calcMacd(shortBars.map((c) => c.close)), null);

  // SMA-seeded EMA(3) on [1, 2, 3, 4]: seed = (1+2+3)/3 = 2; next = 4*0.5 + 2*0.5 = 3
  assert.equal(metrics.calcEma([1, 2, 3, 4], 3), 3);

  // Strictly rising 20 bars -> Wilder RSI(14) = 100
  const rising = Array.from({ length: 20 }, (_, i) => 100 + i);
  assert.equal(metrics.wilderRsi(rising, 14), 100);

  // Flat bars -> Wilder RSI(14) = 50
  assert.equal(metrics.wilderRsi(new Array(20).fill(100), 14), 50);

  // Volume profile covers >= 70% of total volume; zero volume falls back to tpo* labels
  const vpBars = makeCandles(Array.from({ length: 35 }, (_, i) => 100 + 5 * Math.sin(i * 0.4)));
  const vp = metrics.computeVolumeProfile(vpBars, { bins: 24, window: 30 });
  assert.equal(vp.mode, 'volume');
  assert.ok(vp.coverage >= 0.70);
  assert.ok(vp.val <= vp.poc && vp.poc <= vp.vah);

  const zeroVolBars = makeCandles(Array.from({ length: 35 }, (_, i) => 100 + 5 * Math.sin(i * 0.4)), { zeroVolume: true });
  const tpo = metrics.computeVolumeProfile(zeroVolBars, { bins: 24, window: 30 });
  assert.equal(tpo.mode, 'tpo');
  assert.ok(tpo.tpoPoc !== undefined && tpo.poc === undefined);
  assert.ok(tpo.coverage >= 0.70);
});

// 5. Unit correctness (bps yields, pp/bps delta extractor, extSpot isolation)
test('Section 10.5: Yield changes in bps, "2.3% -> 2.5%" = +0.2 pp / +20 bps, extSpot does not mutate regLow/regHigh', () => {
  assert.ok(Math.abs(metrics.bpsDelta(4.55, 4.30) - 25) < 1e-9);
  assert.ok(Math.abs(metrics.bpsDelta(4.10, 4.25) + 15) < 1e-9);

  const infl = metrics.extractDriverDelta('Headline inflation climbed to 2.5% from 2.3% in November');
  assert.equal(infl.label, '+0.2 pp');
  assert.equal(infl.bps, 20);
  assert.equal(infl.unit, 'pp');

  const arrow = metrics.extractDriverDelta('Core PCE moved 2.3% → 2.5%');
  assert.equal(arrow.label, '+0.2 pp');
  assert.equal(arrow.bps, 20);

  const drop = metrics.extractDriverDelta('Rates eased from 3.1% to 2.8%');
  assert.equal(drop.label, '-0.3 pp');
  assert.equal(drop.bps, -30);

  // Regular-session CLV & range separation
  const c = { open: 100, high: 104, low: 96, close: 104 };
  assert.equal(metrics.regularSessionClv(c), 1);
  assert.equal(metrics.regularSessionClv({ open: 100, high: 100, low: 100, close: 100 }), 0);
  const regClamped = metrics.clampSessionRange(100, 96, 104); // caller passes regSpot ONLY
  assert.deepEqual(regClamped, { low: 96, high: 104 });
});

// 6. Un-clamped probabilities & skill gate
test('Section 10.6: Un-clamped probabilities sum to 1.0 ± 1e-9 and skill gate shrinks noise to base rate', () => {
  const model = {
    alpha: [-0.8, 0.8],
    beta: [3.0, 2.0],
    baseRate: [0.3, 0.4, 0.3],
    temperature: 1.0,
    skillActive: true,
    bss: 0.02
  };
  const extreme = metrics.computeRegimeProbabilities({ model, features: [5, 5] });
  const sumDec = extreme.probs.bearish + extreme.probs.flat + extreme.probs.bullish;
  assert.ok(Math.abs(sumDec - 1.0) < 1e-9);
  assert.ok(extreme.probs.bullish > 0.99, `expected un-clamped > 0.99, got ${extreme.probs.bullish}`);
  assert.equal(extreme.bullishProb + extreme.flatProb + extreme.bearishProb, 100);

  // Pure random noise -> skillActive: false, returns exact base rate AND never labels BULLISH/BEARISH
  const inactive = metrics.computeRegimeProbabilities({
    model: { ...model, skillActive: false },
    features: [5, 5],
    baseRate: [0.28, 0.42, 0.30]
  });
  assert.equal(inactive.skillActive, false);
  assert.equal(inactive.primaryRegime, 'FLAT');
  assert.equal(inactive.primaryLabel, 'No Edge');
  assert.ok(Math.abs(inactive.probs.bearish - 0.28) < 1e-9);
  assert.ok(Math.abs(inactive.probs.flat - 0.42) < 1e-9);
  assert.ok(Math.abs(inactive.probs.bullish - 0.30) < 1e-9);

  // Even with skillActive: true, a 3-way tie or razor-thin margin MUST label Mixed/Flat, never Bullish
  const tie = metrics.computeRegimeProbabilities({
    model: { alpha: [-0.693147, 0.693147], beta: [0], baseRate: [1 / 3, 1 / 3, 1 / 3], temperature: 1, skillActive: true },
    features: [0]
  });
  assert.equal(tie.primaryRegime, 'FLAT');
  assert.equal(tie.primaryLabel, 'Mixed');
});

// 7. Trading-day turn-of-month & Meeus ephemeris accuracy
test('Section 10.7: Trading-day turn-of-month handles Feb/weekends; Meeus Moon agrees with J2000 reference', () => {
  const dates = [
    '2026-01-29', '2026-01-30', // Jan 30 is Fri (last trading day of Jan)
    '2026-02-02', '2026-02-03', '2026-02-04', '2026-02-05', // first 3 trading days of Feb
    '2026-02-26', '2026-02-27', // Feb 27 is Fri (last trading day of Feb — NOT day >= 29!)
    '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05'
  ];
  const flags = metrics.tradingDayTurnOfMonthFlags(dates);
  assert.equal(flags[1], 1, 'Jan 30 last trading day');
  assert.equal(flags[2], 1, 'Feb 2 1st trading day');
  assert.equal(flags[4], 1, 'Feb 4 3rd trading day');
  assert.equal(flags[5], 0, 'Feb 5 4th trading day');
  assert.equal(flags[7], 1, 'Feb 27 last trading day of Feb');

  // Known full moon: 2000-01-21T04:40Z (elongation ~180 deg)
  const jdFull = metrics.julianDay('2000-01-21T04:40:00Z');
  const elongFull = ((metrics.meeusMoonLongitude(jdFull) - metrics.meeusSunLongitude(jdFull)) % 360 + 360) % 360;
  assert.ok(Math.abs(elongFull - 180) < 0.15, `Full moon elongation error: ${elongFull}`);

  // Known new moon: 2026-12-09T00:52Z (elongation ~0 deg)
  const jdNew = metrics.julianDay('2026-12-09T00:52:00Z');
  let elongNew = ((metrics.meeusMoonLongitude(jdNew) - metrics.meeusSunLongitude(jdNew)) % 360 + 360) % 360;
  if (elongNew > 180) elongNew -= 360;
  assert.ok(Math.abs(elongNew) < 0.15, `New moon elongation error: ${elongNew}`);

  const p = metrics.computePanchang(new Date('2026-12-29T12:00:00Z'));
  assert.ok(p.tithi && p.transitNakshatra && p.yoga && p.karana && p.vara && p.sunriseUtc);
  // Pre-sunrise IST (00:30 UTC = 06:00 IST on Tue Dec 29 2026, before ~07:13 IST sunrise) -> Monday (Chandra)
  const preRise = metrics.computePanchang(new Date('2026-12-29T00:30:00Z'));
  assert.equal(preRise.vara, 'Chandra (Moon)');
  const postRise = metrics.computePanchang(new Date('2026-12-29T06:00:00Z'));
  assert.equal(postRise.vara, 'Mangala (Mars)');
});

// 8. Missing/edge data safety
test('Section 10.8: Handles null, empty, NaN, Infinity, booleans, H=L, constant series without throwing', () => {
  for (const bad of [null, undefined, '', '   ', NaN, Infinity, -Infinity, true, false]) {
    assert.ok(Number.isNaN(metrics.toFiniteNumber(bad)));
  }
  assert.equal(metrics.robustZScore(100, [100, 100, 100, 100]), null);
  assert.equal(metrics.donchianPosition(makeCandles(new Array(25).fill(50), { wick: 0 }), 20), null);
  assert.equal(metrics.computeAssetMetrics({ spotPrice: null, candles: [] }).vol, null);
  assert.equal(metrics.computeAssetMetrics({ spotPrice: NaN, candles: [] }).spotPrice, null);
  assert.equal(metrics.getMarketStatus('us', new Date('invalid')).status, 'CLOSED');
  assert.equal(metrics.escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(metrics.safeHttpUrl('javascript:alert(1)'), '#');
  assert.equal(metrics.formatRelativeFreshness('bad-date'), 'Cached fallback');
});
