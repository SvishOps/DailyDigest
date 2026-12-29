import test from 'node:test';
import assert from 'node:assert/strict';
import opts from '../shared/options.js';

test('Black-Scholes satisfies put-call parity and accurate Greeks', () => {
  const S = 100, K = 100, T = 0.25, r = 0.05, sigma = 0.20;
  const call = opts.bsPrice(S, K, T, r, sigma, 'call');
  const put = opts.bsPrice(S, K, T, r, sigma, 'put');
  const parityDiff = Math.abs((call - put) - (S - K * Math.exp(-r * T)));
  assert.ok(parityDiff < 1e-8, `put-call parity diff ${parityDiff}`);

  const gc = opts.bsGreeks(S, K, T, r, sigma, 'call');
  const gp = opts.bsGreeks(S, K, T, r, sigma, 'put');
  assert.ok(gc.delta > 0.5 && gc.delta < 0.65);
  assert.ok(Math.abs((gc.delta - gp.delta) - 1) < 1e-8);
  assert.ok(Math.abs(gc.gamma - gp.gamma) < 1e-10);
  assert.ok(gc.vega > 0 && gc.theta < 0);
});

test('impliedVolBS round-trips BS price and fails closed outside arbitrage bounds', () => {
  const S = 500, K = 520, T = 45 / 365, r = 0.04, trueSig = 0.32;
  const px = opts.bsPrice(S, K, T, r, trueSig, 'call');
  const solved = opts.impliedVolBS(px, S, K, T, r, 'call');
  assert.ok(Math.abs(solved - trueSig) < 1e-6, `IV ${solved} vs ${trueSig}`);

  // Impossible prices return null
  assert.equal(opts.impliedVolBS(0.01, 500, 400, T, r, 'call'), null);
  assert.equal(opts.impliedVolBS(600, 500, 400, T, r, 'call'), null);
  assert.equal(opts.impliedVolBS(-1, 500, 500, T, r, 'put'), null);
});

test('analyzeOptionChain computes ATM IV, straddle move, skew, P/C ratio, max pain, and GEX', () => {
  const spot = 100;
  const strikes = [85, 90, 95, 100, 105, 110, 115];
  const contracts = [];
  for (const K of strikes) {
    // Put skew: lower strikes have higher IV
    const ivCall = 0.20 + Math.max(0, (K - 100) * 0.002);
    const ivPut = 0.20 + Math.max(0, (100 - K) * 0.006);
    const T = 30 / 365;
    const cPx = opts.bsPrice(spot, K, T, 0.04, ivCall, 'call');
    const pPx = opts.bsPrice(spot, K, T, 0.04, ivPut, 'put');
    contracts.push({ expiry: '2027-01-28', dte: 30, strike: K, type: 'call', bid: cPx * 0.98, ask: cPx * 1.02, mid: cPx, iv: ivCall, oi: K === 110 ? 5000 : 1000, volume: 200 });
    contracts.push({ expiry: '2027-01-28', dte: 30, strike: K, type: 'put', bid: pPx * 0.98, ask: pPx * 1.02, mid: pPx, iv: ivPut, oi: K === 90 ? 6000 : 1200, volume: 250 });
  }
  const summary = opts.analyzeOptionChain({ spot, riskFreeRate: 0.04, contractSize: 100, rv20: 0.16, contracts });
  assert.ok(summary);
  assert.equal(summary.atmStrike, 100);
  assert.ok(Math.abs(summary.atmIv - 0.20) < 0.01);
  assert.ok(summary.straddleMovePct > 0.03 && summary.straddleMovePct < 0.10);
  assert.ok(summary.skew25Delta > 0, `expected positive put skew, got ${summary.skew25Delta}`);
  assert.equal(summary.callWall, 110);
  assert.equal(summary.putWall, 90);
  assert.ok(summary.putCallOiRatio > 1.0);
  assert.ok(Number.isFinite(summary.maxPain));
  assert.ok(Number.isFinite(summary.netGex));
  assert.ok(summary.vrp > 0);
  assert.equal(summary.chain.length, strikes.length);
});
