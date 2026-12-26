import test from 'node:test';
import assert from 'node:assert/strict';
import metrics from '../shared/metrics.js';

const SCENARIOS = [
  { name: 'Strong Bullish', spotPrice: 605, changePct: 2.4, vol1dPct: 1.1, sessionLow: 595, sessionHigh: 606, fearGreed: 78 },
  { name: 'Moderate Bullish', spotPrice: 598, changePct: 0.9, vol1dPct: 1.1, sessionLow: 592, sessionHigh: 600, fearGreed: 62 },
  { name: 'Flat / Choppy', spotPrice: 500, changePct: 0.05, vol1dPct: 1.2, sessionLow: 497, sessionHigh: 503, fearGreed: 50 },
  { name: 'Moderate Bearish', spotPrice: 292, changePct: -1.13, vol1dPct: 0.9, sessionLow: 291.75, sessionHigh: 295.44, fearGreed: 38 },
  { name: 'Extreme Bearish', spotPrice: 60000, changePct: -8.5, vol1dPct: 3.0, sessionLow: 59800, sessionHigh: 65500, fearGreed: 12 },
  { name: 'Extreme Bullish (Clamped)', spotPrice: 150, changePct: 12.0, vol1dPct: 1.5, sessionLow: 132, sessionHigh: 150, fearGreed: 95 },
  { name: 'Missing Sentiment', spotPrice: 100, changePct: -0.4, vol1dPct: 1.0, sessionLow: 99, sessionHigh: 101 }
];

test('computeRegimeProbabilities always sums to 100, stays within [15, 80], and matches top regime', () => {
  for (const s of SCENARIOS) {
    const res = metrics.computeRegimeProbabilities(s);
    assert.ok(res.regimeProbs && typeof res.regimeProbs.bullish === 'number');
    assert.equal(res.regimeProbs.bullish + res.regimeProbs.flat + res.regimeProbs.bearish, 100);
    assert.ok(['BULLISH', 'FLAT', 'BEARISH'].includes(res.regimeType));
    const sum = res.bullishProb + res.flatProb + res.bearishProb;
    assert.equal(sum, 100, `${s.name}: sum was ${sum}`);

    for (const [label, val] of [['bullish', res.bullishProb], ['flat', res.flatProb], ['bearish', res.bearishProb]]) {
      assert.ok(Number.isInteger(val), `${s.name}: ${label} should be integer, got ${val}`);
      assert.ok(val >= 15 && val <= 80, `${s.name}: ${label} (${val}%) out of [15, 80] bounds`);
    }

    const maxProb = Math.max(res.bullishProb, res.flatProb, res.bearishProb);
    assert.equal(res.primaryProb, maxProb, `${s.name}: primaryProb ${res.primaryProb} != max ${maxProb}`);

    if (res.primaryRegime === 'BULLISH') {
      assert.equal(res.primaryProb, res.bullishProb);
      assert.equal(res.primaryLabel, 'Bullish');
    } else if (res.primaryRegime === 'BEARISH') {
      assert.equal(res.primaryProb, res.bearishProb);
      assert.equal(res.primaryLabel, 'Bearish');
    } else {
      assert.equal(res.primaryProb, res.flatProb);
      assert.equal(res.primaryLabel, 'Flat');
    }

    assert.ok(res.secondaryText.includes('%'), `${s.name}: missing secondary breakdown`);
    assert.ok(res.driverLine.length > 10, `${s.name}: missing driver line`);
  }
});

test('computeAssetMetrics clamps session range and attaches calibrated regimeProbabilities', () => {
  const asset = metrics.computeAssetMetrics({
    market: 'us',
    symbol: 'SPY',
    spotPrice: 602.5,
    changePct: 1.35,
    sessionLow: 603.0, // intentionally above spot to test clamping
    sessionHigh: 601.0, // intentionally below spot to test clamping
    vix: 18.0,
    fearGreed: 66,
    tradingDays: 252,
    currency: '$',
    decimals: 2
  });

  assert.ok(asset.sessionLow <= asset.spotPrice && asset.spotPrice <= asset.sessionHigh);
  assert.equal(asset.regimeType, asset.regimeProbabilities.primaryRegime);
  assert.equal(
    asset.regimeProbabilities.bullishProb + asset.regimeProbabilities.flatProb + asset.regimeProbabilities.bearishProb,
    100
  );
});

test('computeImpliedVol computes VIX-based 1D/1W vol and 1sigma Bear/Bull bounds', () => {
  const vol = metrics.computeImpliedVol({ spotPrice: 100, vix: 18, tradingDays: 252, currency: '$', decimals: 2 });
  assert.equal(vol.vix, 18);
  assert.equal(vol.vol1dPct, Number((18 / Math.sqrt(252)).toFixed(2)));
  assert.equal(vol.base, 100);
  assert.ok(vol.bear < vol.base && vol.base < vol.bull);
  assert.equal(vol.bearStr, '$' + vol.bear.toFixed(2));
  assert.equal(vol.bullStr, '$' + vol.bull.toFixed(2));
});

test('computeNewsSentiment scores headlines and nudges computeRegimeProbabilities safely', () => {
  const bullSig = metrics.computeNewsSentiment([
    { title: 'Stocks rally on dovish Fed rate cut optimism and strong inflows', summary: 'Broad recovery continues.' }
  ]);
  const bearSig = metrics.computeNewsSentiment([
    { title: 'Markets plunge on tariff warning and inflation selloff', summary: 'Heavy outflows and recession fear.' }
  ]);
  assert.ok(bullSig > 0 && bullSig <= 1);
  assert.ok(bearSig < 0 && bearSig >= -1);

  const pBull = metrics.computeRegimeProbabilities({ spotPrice: 100, changePct: 0.2, vol1dPct: 1.0, newsSignal: bullSig });
  const pBear = metrics.computeRegimeProbabilities({ spotPrice: 100, changePct: 0.2, vol1dPct: 1.0, newsSignal: bearSig });
  assert.ok(pBull.bullishProb > pBear.bullishProb);
  assert.equal(pBull.bullishProb + pBull.flatProb + pBull.bearishProb, 100);
  assert.equal(pBear.bullishProb + pBear.flatProb + pBear.bearishProb, 100);
});

test('computeRegimeProbabilities tie-breaks consistently and never picks smallest bucket', () => {
  const res = metrics.computeRegimeProbabilities({
    spotPrice: 100,
    changePct: -0.01,
    vol1dPct: 1.0,
    sessionLow: 99,
    sessionHigh: 101
  });
  const maxProb = Math.max(res.bullishProb, res.flatProb, res.bearishProb);
  assert.equal(res.primaryProb, maxProb);
  assert.equal(res.bullishProb + res.flatProb + res.bearishProb, 100);
});

test('getMarketStatus returns accurate OPEN, PRE-MARKET, CLOSED, and 24/7 LIVE badges', () => {
  assert.equal(metrics.getMarketStatus('crypto', new Date('2026-12-12T10:00:00Z')).status, '24/7 LIVE');

  // India: Mon 09:05 IST (03:35 UTC) -> PRE-MARKET; Mon 10:00 IST (04:30 UTC) -> OPEN; Sat -> CLOSED
  assert.equal(metrics.getMarketStatus('india', new Date('2026-12-14T03:35:00Z')).status, 'PRE-MARKET');
  assert.equal(metrics.getMarketStatus('india', new Date('2026-12-14T04:30:00Z')).status, 'OPEN');
  assert.equal(metrics.getMarketStatus('india', new Date('2026-12-12T04:30:00Z')).status, 'CLOSED');

  // U.S. (EST = UTC-5 in Dec): Mon 08:00 ET (13:00 UTC) -> PRE-MARKET; Mon 10:00 ET (15:00 UTC) -> OPEN; Mon 17:00 ET (22:00 UTC) -> CLOSED
  assert.equal(metrics.getMarketStatus('us', new Date('2026-12-14T13:00:00Z')).status, 'PRE-MARKET');
  assert.equal(metrics.getMarketStatus('us', new Date('2026-12-14T15:00:00Z')).status, 'OPEN');
  assert.equal(metrics.getMarketStatus('us', new Date('2026-12-14T22:00:00Z')).status, 'CLOSED');

  // Commodities (CME Globex): Mon 17:30 ET (22:30 UTC) -> CLOSED (daily break); Mon 18:30 ET (23:30 UTC) -> OPEN
  assert.equal(metrics.getMarketStatus('commodities', new Date('2026-12-14T22:30:00Z')).status, 'CLOSED');
  assert.equal(metrics.getMarketStatus('commodities', new Date('2026-12-14T23:30:00Z')).status, 'OPEN');
  // Invalid Date should not throw
  assert.equal(metrics.getMarketStatus('us', new Date('invalid')).status, 'CLOSED');
});

test('escapeHtml and safeHttpUrl sanitize XSS vectors', () => {
  assert.equal(metrics.escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(metrics.safeHttpUrl('https://example.com/news?a=1'), 'https://example.com/news?a=1');
  assert.equal(metrics.safeHttpUrl('javascript:alert(1)'), '#');
  assert.equal(metrics.safeHttpUrl('  data:text/html,<script>  '), '#');
});

test('getSentimentLabel, clampSessionRange, and computeRegimeProbabilities handle 0, null, and empty strings', () => {
  assert.equal(metrics.getSentimentLabel(0), 'Extreme Fear (0/100)');
  assert.equal(metrics.getSentimentLabel(null), 'Neutral (50/100)');
  assert.equal(metrics.getSentimentLabel(80), 'Extreme Greed (80/100)');

  const clamped = metrics.clampSessionRange(100, null, '');
  assert.deepEqual(clamped, { low: 100, high: 100 });

  const regNullLow = metrics.computeRegimeProbabilities({ spotPrice: 100, changePct: 0, sessionLow: null, sessionHigh: 105, fgScore: '' });
  assert.equal(regNullLow.bullishProb + regNullLow.flatProb + regNullLow.bearishProb, 100);
  assert.ok(!regNullLow.driverLine.includes('sentiment 0/100'));
});

test('buildDriverNarratives uses dynamic 1sigma percentages and formatRelativeFreshness handles epoch/0', () => {
  const drivers = metrics.buildDriverNarratives({
    market: 'us',
    symbol: 'SPY',
    spotPrice: 100,
    changePct: 0.5,
    vix: 18,
    vol1dPct: 1.13,
    bear: 98.87,
    bull: 101.13
  });
  assert.ok(drivers[2].includes('-1.13% support') && drivers[2].includes('+1.13% resistance'));
  assert.ok(!drivers[2].includes('-1.50%') && !drivers[2].includes('+2.00%'));

  assert.equal(metrics.formatRelativeFreshness(1000, 1000), 'Updated just now');
  assert.equal(metrics.formatRelativeFreshness('1970-01-01T00:00:00.000Z', 0), 'Updated just now');
  assert.equal(metrics.formatRelativeFreshness('bad-date'), 'Cached fallback');
});

test('classifyNewsTopic, deduplicateNews, and computePanchang work as expected', () => {
  assert.equal(metrics.classifyNewsTopic('Stocks rally in us, led by banks', ''), 'U.S.');
  assert.equal(metrics.classifyNewsTopic('Nifty hits record high in Mumbai', ''), 'INDIA');
  assert.equal(metrics.classifyNewsTopic('NASA launches new Mars telescope', ''), 'STEM');

  const deduped = metrics.deduplicateNews([
    { title: 'Fed signals rate cut amid cooling inflation', summary: 'Markets rally.' },
    { title: 'Fed signals rate cut amid cooling inflation today', summary: 'Markets rally.' },
    { title: 'Oil prices climb on supply concerns', summary: 'Brent rises.' }
  ]);
  assert.equal(deduped.length, 2);

  const p = metrics.computePanchang(new Date('2026-12-15T12:00:00Z'));
  assert.ok(p && p.tithi && p.transitNakshatra);
});

test('extractDriverDelta parses from-to, directional %, signed %, and bps moves', () => {
  const infl = metrics.extractDriverDelta('Headline inflation climbed to 2.5% from 2.3% in November');
  assert.deepEqual(infl, { value: 0.2, label: '+0.2%', detail: '2.3% → 2.5%', direction: 'up' });

  const drop = metrics.extractDriverDelta('Core PCE eased from 3.1% to 2.8%');
  assert.deepEqual(drop, { value: -0.3, label: '-0.3%', detail: '3.1% → 2.8%', direction: 'down' });

  const rally = metrics.extractDriverDelta('Sun Pharma rallied up to 16% in a month');
  assert.deepEqual(rally, { value: 16, label: '+16%', detail: '', direction: 'up' });

  const weekly = metrics.extractDriverDelta('Oil remained on track for weekly gains of more than 5%');
  assert.deepEqual(weekly, { value: 5, label: '+5%', detail: '', direction: 'up' });

  const down = metrics.extractDriverDelta('Nifty 50 down 0.75% as crude rises');
  assert.deepEqual(down, { value: -0.75, label: '-0.75%', detail: '', direction: 'down' });

  const bpsCut = metrics.extractDriverDelta('Central bank cut rates by 25 bps');
  assert.deepEqual(bpsCut, { value: -25, label: '-25 bps', detail: '', direction: 'down' });

  const bpsHike = metrics.extractDriverDelta('Fed hiked 50 basis points');
  assert.deepEqual(bpsHike, { value: 50, label: '+50 bps', detail: '', direction: 'up' });

  assert.equal(metrics.extractDriverDelta('The central bank dot plot faces an uncertain future.'), null);
});

test('computeMacroSignal and VIX/cues-aware computeRegimeProbabilities work accurately', () => {
  const bullUs = metrics.computeMacroSignal('us', {
    futuresDelta: 1.5, tnxChangePct: -1.5, yield2yChangePct: -1.2, dxyChangePct: -0.6, brentChangePct: -2.0, goldChangePct: -0.5
  });
  const bearUs = metrics.computeMacroSignal('us', {
    futuresDelta: -1.5, tnxChangePct: 2.0, yield2yChangePct: 2.0, dxyChangePct: 0.8, brentChangePct: 2.5, goldChangePct: 1.5
  });
  assert.ok(bullUs > 0.5, `expected bullish US macro signal, got ${bullUs}`);
  assert.ok(bearUs < -0.5, `expected bearish US macro signal, got ${bearUs}`);

  const bullCrypto = metrics.computeMacroSignal('crypto', {
    mcapChangePct: 4.5, qqqChangePct: 1.8, futuresDelta: 1.2, dxyChangePct: -0.5, tnxChangePct: -1.0
  });
  assert.ok(bullCrypto > 0.5);

  const pBull = metrics.computeRegimeProbabilities({
    market: 'us', spotPrice: 100, changePct: 0.1, vol1dPct: 1.1, vix: 15, fearGreed: 55,
    cues: { futuresDelta: 2.0, tnxChangePct: -2.0, dxyChangePct: -0.8, brentChangePct: -2.0 },
    drivers: ['Stocks rally sharply on dovish Fed rate cut optimism']
  });
  const pBear = metrics.computeRegimeProbabilities({
    market: 'us', spotPrice: 100, changePct: 0.1, vol1dPct: 1.1, vix: 30, fearGreed: 35,
    cues: { futuresDelta: -2.0, tnxChangePct: 2.5, dxyChangePct: 0.9, brentChangePct: 3.0 },
    drivers: ['Stocks plunge on hawkish inflation warning and tariff fears']
  });
  assert.equal(pBull.bullishProb + pBull.flatProb + pBull.bearishProb, 100);
  assert.equal(pBear.bullishProb + pBear.flatProb + pBear.bearishProb, 100);
  assert.ok(pBull.bullishProb > pBear.bullishProb);
  assert.ok(pBull.driverLine.includes('macro +') && pBull.driverLine.includes('VIX 15.0'));
});

test('computeWeeklyRangeSignal and computePatternSignal detect range position and candle patterns', () => {
  const wk = metrics.computeWeeklyRangeSignal(109, [
    { open: 100, high: 102, low: 98, close: 101 },
    { open: 101, high: 105, low: 100, close: 104 },
    { open: 104, high: 107, low: 103, close: 106 },
    { open: 106, high: 108, low: 104, close: 107 },
    { open: 107, high: 110, low: 105, close: 109 }
  ], false);
  assert.ok(wk && wk.signal > 0.7 && wk.weekLow === 98 && wk.weekHigh === 110);

  const engulf = metrics.computePatternSignal([
    { open: 105, high: 106, low: 101, close: 102 },
    { open: 101, high: 108, low: 100, close: 107 }
  ]);
  assert.equal(engulf.label, 'Bullish Engulfing');
  assert.ok(engulf.signal > 0.5);

  const hh = metrics.computePatternSignal([
    { open: 100, high: 102, low: 99, close: 101 },
    { open: 101, high: 105, low: 100, close: 104 },
    { open: 104, high: 108, low: 103, close: 107 }
  ]);
  assert.equal(hh.label, 'Higher Highs');
  assert.ok(hh.signal > 0.4);

  const bullAsset = metrics.computeAssetMetrics({
    market: 'us', symbol: 'SPY', spotPrice: 100, changePct: 1.2, sessionLow: 98.5, sessionHigh: 100.1,
    vix: 18, fearGreed: 65,
    cues: { futuresDelta: 1.5, tnxChangePct: -1.5, dxyChangePct: -0.6 },
    candles: [
      { open: 97, high: 98, low: 96, close: 98 },
      { open: 98, high: 99, low: 97.5, close: 99 },
      { open: 99, high: 100.1, low: 98.5, close: 100 }
    ],
    drivers: ['Stocks rally sharply on dovish Fed rate cut']
  });
  const bearAsset = metrics.computeAssetMetrics({
    market: 'us', symbol: 'SPY', spotPrice: 100, changePct: -1.2, sessionLow: 99.9, sessionHigh: 102,
    vix: 24, fearGreed: 30,
    cues: { futuresDelta: -1.5, tnxChangePct: 2.0, dxyChangePct: 0.8 },
    candles: [
      { open: 103, high: 103.5, low: 101.5, close: 102 },
      { open: 102, high: 102.5, low: 100.5, close: 101 },
      { open: 101, high: 101.5, low: 99.9, close: 100 }
    ],
    drivers: ['Stocks plunge on hawkish inflation warning']
  });
  assert.ok(bullAsset.vol.base > 100, `expected bullish base > 100, got ${bullAsset.vol.base}`);
  assert.ok(bearAsset.vol.base < 100, `expected bearish base < 100, got ${bearAsset.vol.base}`);
  assert.ok(bullAsset.vol.bull > bearAsset.vol.bull);
  assert.ok(bullAsset.vol.bear > bearAsset.vol.bear);
});

test('computeTechnicalSuite, computeCrossAssetCorrelations, and computeLunarCycle work accurately', () => {
  const candles = [];
  let p = 100;
  let invP = 100;
  for (let i = 0; i < 40; i += 1) {
    const r = (i % 3 === 0) ? 0.018 : (i % 2 === 0 ? 0.012 : -0.008);
    p = p * (1 + r);
    invP = invP * (1 - r);
    candles.push({ open: p * 0.995, high: p * 1.01, low: p * 0.99, close: p });
  }
  const tech = metrics.computeTechnicalSuite(candles);
  assert.ok(tech);
  assert.equal(tech.trendRegime, 'BULLISH ALIGNED');
  assert.ok(tech.ema9 > tech.ema20 && tech.ema20 > tech.ema50);
  assert.ok(tech.rsi14 > 50 && tech.rsi14 <= 100);
  assert.ok(tech.clv >= 0 && tech.clv <= 100);
  assert.ok(tech.val <= tech.poc && tech.poc <= tech.vah);

  const invCandles = [];
  let q = 100;
  for (let i = 0; i < 40; i += 1) {
    const r = (i % 3 === 0) ? 0.018 : (i % 2 === 0 ? 0.012 : -0.008);
    q = q * (1 - r);
    invCandles.push({ open: q * 1.005, high: q * 1.01, low: q * 0.99, close: q });
  }
  const corr = metrics.computeCrossAssetCorrelations({ A: candles, B: candles, C: invCandles }, 30);
  assert.deepEqual(corr.keys, ['A', 'B', 'C']);
  assert.equal(corr.matrix.A.A, 1);
  assert.ok(corr.matrix.A.B > 0.95);
  assert.ok(corr.matrix.A.C < -0.95);

  const lunar = metrics.computeLunarCycle('2026-12-25T12:00:00Z');
  assert.ok(lunar.ageDays >= 0 && lunar.ageDays < 29.6);
  assert.ok(lunar.illuminationPct >= 0 && lunar.illuminationPct <= 100);
  assert.ok(lunar.phaseName.length > 0);
});

test('computeRegimeProbabilities incorporates extended-hours (Pre-Mkt / After-Hrs) repricing', () => {
  const base = { market: 'us', spotPrice: 500, changePct: 0.1, vol1dPct: 1.0, sessionLow: 498, sessionHigh: 502, fearGreed: 50 };
  const preBull = metrics.computeRegimeProbabilities({ ...base, extChangePct: 1.8, extLabel: 'Pre-Mkt' });
  const preBear = metrics.computeRegimeProbabilities({ ...base, extChangePct: -1.8, extLabel: 'After-Hrs' });
  assert.equal(preBull.bullishProb + preBull.flatProb + preBull.bearishProb, 100);
  assert.equal(preBear.bullishProb + preBear.flatProb + preBear.bearishProb, 100);
  assert.ok(preBull.bullishProb > preBear.bullishProb);
  assert.ok(preBull.extSignal > 0 && preBull.driverLine.includes('Pre-Mkt +1.80%'));
  assert.ok(preBear.extSignal < 0 && preBear.driverLine.includes('After-Hrs -1.80%'));
});

test('computeVolRegimeForecast scores expanding vs calm 5-day volatility regimes', () => {
  const calm = metrics.computeVolRegimeForecast({ vix: 13, vix3m: 16, vvix: 78, move: 85, momSigma: 0.2 });
  const stress = metrics.computeVolRegimeForecast({ vix: 28, vix3m: 24, vvix: 125, move: 115, momSigma: 2.0 });
  assert.ok(stress.probHighVolPct > calm.probHighVolPct);
  assert.ok(calm.probHighVolPct >= 0 && calm.probHighVolPct <= 100);
  assert.ok(stress.probHighVolPct >= 0 && stress.probHighVolPct <= 100);
  assert.equal(stress.label, 'EXPANDING VOL');
  assert.ok(stress.vixTermRatio > 1);
  assert.ok(calm.vixTermRatio < 1);
});
