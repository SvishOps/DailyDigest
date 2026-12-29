/**
 * DailyDigest Options Pricing, Greeks & Chain Analytics Engine v2.0.0 (shared/options.js)
 * Pure, deterministic, zero-dependency UMD module supporting U.S. (CBOE), Crypto (Deribit),
 * Indian indices/stocks (NSE), and IV-only commodity summaries.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DailyDigestOptions = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var OPTIONS_ENGINE_VERSION = '2.0.0';

  function normPdf(x) {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  }

  function normCdf(x) {
    if (!Number.isFinite(x)) return x > 0 ? 1 : (x < 0 ? 0 : NaN);
    var sign = x < 0 ? -1 : 1;
    var ax = Math.abs(x) / Math.SQRT2;
    var t = 1 / (1 + 0.3275911 * ax);
    var erf = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax));
    return 0.5 * (1 + sign * erf);
  }

  function bsPrice(S, K, T, r, sigma, type) {
    if (!(S > 0 && K > 0 && T > 0 && sigma > 0) || !Number.isFinite(r)) return null;
    var isCall = String(type || 'call').toLowerCase().startsWith('c');
    var sqrtT = Math.sqrt(T);
    var d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
    var d2 = d1 - sigma * sqrtT;
    var df = Math.exp(-r * T);
    if (isCall) return S * normCdf(d1) - K * df * normCdf(d2);
    return K * df * normCdf(-d2) - S * normCdf(-d1);
  }

  function bsGreeks(S, K, T, r, sigma, type) {
    if (!(S > 0 && K > 0 && T > 0 && sigma > 0) || !Number.isFinite(r)) return null;
    var isCall = String(type || 'call').toLowerCase().startsWith('c');
    var sqrtT = Math.sqrt(T);
    var d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
    var d2 = d1 - sigma * sqrtT;
    var pdf = normPdf(d1);
    var df = Math.exp(-r * T);

    var delta = isCall ? normCdf(d1) : normCdf(d1) - 1;
    var gamma = pdf / (S * sigma * sqrtT);
    var vega = S * pdf * sqrtT * 0.01; // per +1 vol point (0.01)
    var thetaAnnual = isCall
      ? -(S * pdf * sigma) / (2 * sqrtT) - r * K * df * normCdf(d2)
      : -(S * pdf * sigma) / (2 * sqrtT) + r * K * df * normCdf(-d2);
    var theta = thetaAnnual / 365;
    var rho = isCall ? K * T * df * normCdf(d2) * 0.01 : -K * T * df * normCdf(-d2) * 0.01;

    return {
      price: bsPrice(S, K, T, r, sigma, type),
      delta: delta,
      gamma: gamma,
      vega: vega,
      theta: theta,
      rho: rho,
      d1: d1,
      d2: d2
    };
  }

  /**
   * Solve implied volatility (annualized decimal) via safeguarded Newton + bisection.
   * Returns null if price violates no-arbitrage bounds.
   */
  function impliedVolBS(marketPrice, S, K, T, r, type) {
    if (!(marketPrice > 0 && S > 0 && K > 0 && T > 0) || !Number.isFinite(r)) return null;
    var isCall = String(type || 'call').toLowerCase().startsWith('c');
    var df = Math.exp(-r * T);
    var intrinsic = isCall ? Math.max(0, S - K * df) : Math.max(0, K * df - S);
    var upper = isCall ? S : K * df;
    if (marketPrice < intrinsic - 1e-6 || marketPrice > upper) return null;

    var lo = 1e-4, hi = 5.0;
    var sigma = 0.25;
    for (var i = 0; i < 60; i += 1) {
      var p = bsPrice(S, K, T, r, sigma, type);
      var diff = p - marketPrice;
      if (Math.abs(diff) < 1e-7) return sigma;
      if (diff > 0) hi = sigma;
      else lo = sigma;
      var sqrtT = Math.sqrt(T);
      var d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
      var vegaRaw = S * normPdf(d1) * sqrtT;
      var next = vegaRaw > 1e-10 ? sigma - diff / vegaRaw : 0.5 * (lo + hi);
      if (next <= lo || next >= hi || !Number.isFinite(next)) next = 0.5 * (lo + hi);
      sigma = next;
      if (hi - lo < 1e-7) return sigma;
    }
    return 0.5 * (lo + hi);
  }

  function computeMaxPain(strikeRows) {
    if (!Array.isArray(strikeRows) || !strikeRows.length) return null;
    var bestStrike = null;
    var minPain = Infinity;
    for (var i = 0; i < strikeRows.length; i += 1) {
      var settle = strikeRows[i].strike;
      var pain = 0;
      for (var j = 0; j < strikeRows.length; j += 1) {
        var r = strikeRows[j];
        var cOi = r.callOi || 0;
        var pOi = r.putOi || 0;
        if (settle > r.strike) pain += (settle - r.strike) * cOi;
        if (settle < r.strike) pain += (r.strike - settle) * pOi;
      }
      if (pain < minPain) { minPain = pain; bestStrike = settle; }
    }
    return bestStrike;
  }

  function pickIvAtDelta(rows, side, targetDeltaAbs) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < rows.length; i += 1) {
      var r = rows[i];
      var d = side === 'call' ? r.callDelta : r.putDelta;
      var iv = side === 'call' ? r.callIv : r.putIv;
      if (!Number.isFinite(d) || !Number.isFinite(iv) || iv <= 0) continue;
      var dist = Math.abs(Math.abs(d) - targetDeltaAbs);
      if (dist < bestDist) { bestDist = dist; best = iv; }
    }
    return bestDist <= 0.18 ? best : null;
  }

  /**
   * Build neutral, honest volatility-regime commentary (no alpha promises).
   */
  function buildRegimeNote(summary) {
    var parts = [];
    if (Number.isFinite(summary.ivRank252)) {
      var pct = Math.round(summary.ivRank252 * 100);
      if (pct >= 70) parts.push('Elevated IV Rank (' + pct + '%)');
      else if (pct <= 30) parts.push('Compressed IV Rank (' + pct + '%)');
      else parts.push('Mid-range IV Rank (' + pct + '%)');
    }
    if (Number.isFinite(summary.vrp)) {
      if (summary.vrp > 0.005) parts.push('positive VRP (implied > realized)');
      else if (summary.vrp < -0.005) parts.push('negative VRP (realized > implied)');
    }
    if (Number.isFinite(summary.skew25Delta)) {
      if (summary.skew25Delta > 0.03) parts.push('put skew bid (downside hedge demand)');
      else if (summary.skew25Delta < -0.03) parts.push('call skew bid (upside chasing)');
    }
    if (Number.isFinite(summary.netGex)) {
      parts.push(summary.netGex >= 0 ? 'net +GEX (mean-reversion/pin bias)' : 'net −GEX (amplified swing risk)');
    }
    if (!parts.length) return 'Insufficient history for regime note.';
    return parts.join(' • ');
  }

  /**
   * Analyze a normalized option chain across expiries.
   * contracts: Array<{ expiry: 'YYYY-MM-DD', dte: number, strike: number, type: 'call'|'put',
   *                    bid: number|null, ask: number|null, mid: number|null, last: number|null,
   *                    iv: number|null (decimal), oi: number, volume: number, delta: number|null, gamma: number|null }>
   */
  function analyzeOptionChain(input) {
    var spot = Number(input && input.spot);
    var r = Number.isFinite(Number(input && input.riskFreeRate)) ? Number(input.riskFreeRate) : 0.04;
    var contractSize = Number.isFinite(Number(input && input.contractSize)) && input.contractSize > 0 ? Number(input.contractSize) : 100;
    var rv20 = Number.isFinite(Number(input && input.rv20)) && input.rv20 > 0 ? Number(input.rv20) : null;
    var ivHistory = Array.isArray(input && input.ivHistory) ? input.ivHistory.filter(Number.isFinite) : [];
    var contracts = Array.isArray(input && input.contracts) ? input.contracts : [];
    if (!(spot > 0) || !contracts.length) return null;

    // Group by expiry
    var byExpiry = Object.create(null);
    for (var i = 0; i < contracts.length; i += 1) {
      var c = contracts[i];
      if (!c || !c.expiry || !(c.strike > 0) || !(c.dte >= 0)) continue;
      if (!byExpiry[c.expiry]) byExpiry[c.expiry] = { expiry: c.expiry, dte: c.dte, strikes: Object.create(null) };
      var bucket = byExpiry[c.expiry];
      if (!bucket.strikes[c.strike]) {
        bucket.strikes[c.strike] = {
          strike: c.strike,
          callBid: null, callAsk: null, callMid: null, callIv: null, callDelta: null, callGamma: null, callOi: 0, callVol: 0,
          putBid: null, putAsk: null, putMid: null, putIv: null, putDelta: null, putGamma: null, putOi: 0, putVol: 0
        };
      }
      var row = bucket.strikes[c.strike];
      var isCall = String(c.type || '').toLowerCase().startsWith('c');
      var mid = (Number.isFinite(c.mid) && c.mid > 0) ? c.mid
        : ((Number.isFinite(c.bid) && Number.isFinite(c.ask) && c.ask > 0) ? 0.5 * (c.bid + c.ask)
          : (Number.isFinite(c.last) && c.last > 0 ? c.last : null));
      var T = Math.max(c.dte, 0.5) / 365;
      var iv = (Number.isFinite(c.iv) && c.iv > 0 && c.iv < 5) ? c.iv : (mid ? impliedVolBS(mid, spot, c.strike, T, r, isCall ? 'call' : 'put') : null);
      var greeks = (iv && iv > 0) ? bsGreeks(spot, c.strike, T, r, iv, isCall ? 'call' : 'put') : null;
      var delta = Number.isFinite(c.delta) ? c.delta : (greeks ? greeks.delta : null);
      var gamma = Number.isFinite(c.gamma) ? c.gamma : (greeks ? greeks.gamma : null);

      if (isCall) {
        row.callBid = Number.isFinite(c.bid) ? c.bid : null;
        row.callAsk = Number.isFinite(c.ask) ? c.ask : null;
        row.callMid = mid;
        row.callIv = iv;
        row.callDelta = delta;
        row.callGamma = gamma;
        row.callOi += Number.isFinite(c.oi) && c.oi > 0 ? c.oi : 0;
        row.callVol += Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0;
      } else {
        row.putBid = Number.isFinite(c.bid) ? c.bid : null;
        row.putAsk = Number.isFinite(c.ask) ? c.ask : null;
        row.putMid = mid;
        row.putIv = iv;
        row.putDelta = delta;
        row.putGamma = gamma;
        row.putOi += Number.isFinite(c.oi) && c.oi > 0 ? c.oi : 0;
        row.putVol += Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0;
      }
    }

    var expiries = Object.keys(byExpiry).map(function (k) { return byExpiry[k]; }).sort(function (a, b) { return a.dte - b.dte; });
    if (!expiries.length) return null;

    function summarizeExpiry(expObj) {
      var rows = Object.keys(expObj.strikes).map(function (k) { return expObj.strikes[k]; }).sort(function (a, b) { return a.strike - b.strike; });
      var atm = rows[0];
      var minDiff = Infinity;
      for (var j = 0; j < rows.length; j += 1) {
        var diff = Math.abs(rows[j].strike - spot);
        if (diff < minDiff) { minDiff = diff; atm = rows[j]; }
      }
      var atmIvs = [atm.callIv, atm.putIv].filter(function (v) { return Number.isFinite(v) && v > 0; });
      var atmIv = atmIvs.length ? atmIvs.reduce(function (s, v) { return s + v; }, 0) / atmIvs.length : null;
      var straddle = (Number.isFinite(atm.callMid) && Number.isFinite(atm.putMid)) ? atm.callMid + atm.putMid : null;
      var totalCallOi = 0, totalPutOi = 0, totalCallVol = 0, totalPutVol = 0;
      var callWall = null, maxCallOi = -1, putWall = null, maxPutOi = -1;
      var netGex = 0;
      rows.forEach(function (rw) {
        totalCallOi += rw.callOi;
        totalPutOi += rw.putOi;
        totalCallVol += rw.callVol;
        totalPutVol += rw.putVol;
        if (rw.callOi > maxCallOi) { maxCallOi = rw.callOi; callWall = rw.strike; }
        if (rw.putOi > maxPutOi) { maxPutOi = rw.putOi; putWall = rw.strike; }
        var cGex = (rw.callGamma && rw.callOi > 0) ? rw.callOi * contractSize * rw.callGamma * spot * spot * 0.01 : 0;
        var pGex = (rw.putGamma && rw.putOi > 0) ? -rw.putOi * contractSize * rw.putGamma * spot * spot * 0.01 : 0;
        rw.netGex = cGex + pGex;
        netGex += rw.netGex;
      });
      return {
        expiry: expObj.expiry,
        dte: Math.round(expObj.dte * 10) / 10,
        atmStrike: atm.strike,
        atmIv: atmIv,
        straddlePrice: straddle,
        straddleMovePct: straddle !== null ? straddle / spot : null,
        totalCallOi: totalCallOi,
        totalPutOi: totalPutOi,
        totalCallVol: totalCallVol,
        totalPutVol: totalPutVol,
        callWall: maxCallOi > 0 ? callWall : null,
        putWall: maxPutOi > 0 ? putWall : null,
        netGex: netGex,
        rows: rows
      };
    }

    var allSummaries = expiries.map(summarizeExpiry).filter(function (s) { return s.rows.length >= 3; });
    if (!allSummaries.length) return null;

    // Pick primary expiry: nearest liquid expiry with DTE >= 3 and finite atmIv (else nearest)
    var primary = allSummaries.find(function (s) { return s.dte >= 3 && s.atmIv !== null && (s.totalCallOi + s.totalPutOi) > 0; })
      || allSummaries.find(function (s) { return s.atmIv !== null; })
      || allSummaries[0];

    // Term structure (up to 8 expiries with finite ATM IV)
    var termStructure = allSummaries.filter(function (s) { return s.atmIv !== null; }).slice(0, 8).map(function (s) {
      return {
        expiry: s.expiry,
        dte: s.dte,
        atmIv: Number(s.atmIv.toFixed(4)),
        straddleMovePct: s.straddleMovePct !== null ? Number(s.straddleMovePct.toFixed(4)) : null
      };
    });

    // Aggregate OI/Vol/GEX across front 4 expiries for cleaner walls & P/C ratio
    var aggCallOi = 0, aggPutOi = 0, aggCallVol = 0, aggPutVol = 0, aggNetGex = 0;
    var aggByStrike = Object.create(null);
    allSummaries.slice(0, 4).forEach(function (s) {
      aggCallOi += s.totalCallOi;
      aggPutOi += s.totalPutOi;
      aggCallVol += s.totalCallVol;
      aggPutVol += s.totalPutVol;
      aggNetGex += s.netGex;
      s.rows.forEach(function (rw) {
        if (!aggByStrike[rw.strike]) aggByStrike[rw.strike] = { strike: rw.strike, callOi: 0, putOi: 0, netGex: 0 };
        aggByStrike[rw.strike].callOi += rw.callOi;
        aggByStrike[rw.strike].putOi += rw.putOi;
        aggByStrike[rw.strike].netGex += rw.netGex;
      });
    });

    var iv25Call = pickIvAtDelta(primary.rows, 'call', 0.25);
    var iv25Put = pickIvAtDelta(primary.rows, 'put', 0.25);
    var skew25 = (iv25Put !== null && iv25Call !== null) ? iv25Put - iv25Call : null;
    var maxPain = computeMaxPain(primary.rows);

    var ivRank252 = null, ivPct252 = null;
    if (primary.atmIv !== null && ivHistory.length >= 20) {
      var minH = Math.min.apply(null, ivHistory);
      var maxH = Math.max.apply(null, ivHistory);
      if (maxH > minH) ivRank252 = Math.max(0, Math.min(1, (primary.atmIv - minH) / (maxH - minH)));
      var lt = ivHistory.filter(function (v) { return v < primary.atmIv; }).length;
      ivPct252 = lt / ivHistory.length;
    }
    var vrp = (primary.atmIv !== null && rv20 !== null) ? (primary.atmIv * primary.atmIv - rv20 * rv20) : null;

    // Compact NTM slice (±12% of spot, max 25 strikes) for UI tables & charts
    var ntmRows = primary.rows.filter(function (rw) { return Math.abs(rw.strike - spot) / spot <= 0.12; });
    if (ntmRows.length < 7) ntmRows = primary.rows.slice(Math.max(0, Math.floor(primary.rows.length / 2) - 10), Math.floor(primary.rows.length / 2) + 11);
    if (ntmRows.length > 25) {
      var center = ntmRows.reduce(function (best, rw, idx) {
        return Math.abs(rw.strike - spot) < Math.abs(ntmRows[best].strike - spot) ? idx : best;
      }, 0);
      var lo = Math.max(0, center - 12);
      ntmRows = ntmRows.slice(lo, lo + 25);
    }

    var smile = ntmRows.filter(function (rw) { return rw.callIv !== null || rw.putIv !== null; }).map(function (rw) {
      return {
        strike: rw.strike,
        callIv: rw.callIv !== null ? Number(rw.callIv.toFixed(4)) : null,
        putIv: rw.putIv !== null ? Number(rw.putIv.toFixed(4)) : null,
        callOi: rw.callOi,
        putOi: rw.putOi,
        netGex: Math.round(rw.netGex)
      };
    });

    // Gamma flip strike estimate (nearest strike crossing netGex sign near spot)
    var gammaFlip = null;
    var sortedAgg = Object.keys(aggByStrike).map(function (k) { return aggByStrike[k]; })
      .filter(function (r) { return Math.abs(r.strike - spot) / spot <= 0.15; })
      .sort(function (a, b) { return a.strike - b.strike; });
    for (var gi = 1; gi < sortedAgg.length; gi += 1) {
      if ((sortedAgg[gi - 1].netGex <= 0 && sortedAgg[gi].netGex > 0) || (sortedAgg[gi - 1].netGex >= 0 && sortedAgg[gi].netGex < 0)) {
        gammaFlip = sortedAgg[gi].strike;
        break;
      }
    }

    var compactChain = ntmRows.map(function (rw) {
      return {
        strike: rw.strike,
        callBid: rw.callBid !== null ? Number(rw.callBid.toFixed(2)) : null,
        callAsk: rw.callAsk !== null ? Number(rw.callAsk.toFixed(2)) : null,
        callIv: rw.callIv !== null ? Number(rw.callIv.toFixed(4)) : null,
        callDelta: rw.callDelta !== null ? Number(rw.callDelta.toFixed(3)) : null,
        callOi: Math.round(rw.callOi),
        callVol: Math.round(rw.callVol),
        putBid: rw.putBid !== null ? Number(rw.putBid.toFixed(2)) : null,
        putAsk: rw.putAsk !== null ? Number(rw.putAsk.toFixed(2)) : null,
        putIv: rw.putIv !== null ? Number(rw.putIv.toFixed(4)) : null,
        putDelta: rw.putDelta !== null ? Number(rw.putDelta.toFixed(3)) : null,
        putOi: Math.round(rw.putOi),
        putVol: Math.round(rw.putVol),
        netGex: Math.round(rw.netGex)
      };
    });

    var summary = {
      primaryExpiry: primary.expiry,
      dte: primary.dte,
      atmStrike: primary.atmStrike,
      atmIv: primary.atmIv !== null ? Number(primary.atmIv.toFixed(4)) : null,
      ivRank252: ivRank252 !== null ? Number(ivRank252.toFixed(4)) : null,
      ivPct252: ivPct252 !== null ? Number(ivPct252.toFixed(4)) : null,
      vrp: vrp !== null ? Number(vrp.toFixed(6)) : null,
      straddlePrice: primary.straddlePrice !== null ? Number(primary.straddlePrice.toFixed(2)) : null,
      straddleMovePct: primary.straddleMovePct !== null ? Number(primary.straddleMovePct.toFixed(4)) : null,
      iv25Call: iv25Call !== null ? Number(iv25Call.toFixed(4)) : null,
      iv25Put: iv25Put !== null ? Number(iv25Put.toFixed(4)) : null,
      skew25Delta: skew25 !== null ? Number(skew25.toFixed(4)) : null,
      putCallOiRatio: aggCallOi > 0 ? Number((aggPutOi / aggCallOi).toFixed(3)) : null,
      putCallVolRatio: aggCallVol > 0 ? Number((aggPutVol / aggCallVol).toFixed(3)) : null,
      totalCallOi: Math.round(aggCallOi),
      totalPutOi: Math.round(aggPutOi),
      maxPain: maxPain,
      callWall: primary.callWall,
      putWall: primary.putWall,
      netGex: Math.round(aggNetGex),
      gammaFlip: gammaFlip,
      termStructure: termStructure,
      smile: smile,
      chain: compactChain
    };
    summary.regimeNote = buildRegimeNote(summary);
    return summary;
  }

  return {
    OPTIONS_ENGINE_VERSION: OPTIONS_ENGINE_VERSION,
    normPdf: normPdf,
    normCdf: normCdf,
    bsPrice: bsPrice,
    bsGreeks: bsGreeks,
    impliedVolBS: impliedVolBS,
    computeMaxPain: computeMaxPain,
    analyzeOptionChain: analyzeOptionChain
  };
});
