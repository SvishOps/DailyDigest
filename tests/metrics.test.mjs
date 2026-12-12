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

test('computeNextSessionBias returns valid bias and bounded confidence with or without candles', () => {
  const upCandles = Array.from({ length: 25 }, (_, i) => ({ close: 100 + i * 1.2 }));
  const bull = metrics.computeNextSessionBias({ spotPrice: 132, candles: upCandles, vix: 15, fearGreed: 62, changePct: 0.6 });
  assert.equal(bull.bias, 'BULLISH');
  assert.ok(bull.confidence >= 46 && bull.confidence <= 72);
  assert.equal(bull.bullishProb, bull.confidence);
  assert.equal(bull.bullishProb + bull.flatProb + bull.bearishProb, 100);

  const fallback = metrics.computeNextSessionBias({ spotPrice: 100, candles: [], vix: 20, changePct: 0 });
  assert.ok(['BULLISH', 'NEUTRAL', 'BEARISH'].includes(fallback.bias));
  assert.equal(fallback.bullishProb + fallback.flatProb + fallback.bearishProb, 100);
  assert.ok(fallback.label.includes('BULLISH') || fallback.label.includes('NEUTRAL') || fallback.label.includes('BEARISH'));
});

test('computeImpliedVol computes OHLC Garman-Klass vol, ATR14, and 1sigma Bear/Bull bounds', () => {
  const ohlc = Array.from({ length: 28 }, (_, i) => {
    const base = 100 + i * 0.5;
    return { open: base - 0.8, high: base + 2.0, low: base - 2.0, close: base + 0.4 };
  });
  const vol = metrics.computeImpliedVol({ spotPrice: 114, vix: 15, candles: ohlc, tradingDays: 252, currency: '$', decimals: 2 });
  assert.ok(vol.vol1dPct > 1.0, 'OHLC range vol should lift 1D vol above flat VIX baseline');
  assert.ok(vol.atr14Pct > 0);
  assert.equal(vol.base, 114);
  assert.ok(vol.bear < vol.base && vol.base < vol.bull);
  assert.ok(typeof vol.bandCoveragePct === 'number');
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
});
