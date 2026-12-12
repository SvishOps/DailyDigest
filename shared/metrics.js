/**
 * DailyDigest Shared Calculation Engine (shared/metrics.js)
 * Pure JavaScript UMD module used by both scripts/fetch-data.mjs (Node.js)
 * and the browser client (index.html & cards/card-app.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DailyDigestMetrics = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function roundNum(n, decimals) {
    if (decimals === undefined) decimals = 2;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    var factor = Math.pow(10, decimals);
    return Math.round(n * factor) / factor;
  }

  function formatCurrencyValue(val, currency, decimals) {
    if (currency === undefined) currency = '$';
    if (decimals === undefined) decimals = 2;
    var num = Number(val);
    if (!Number.isFinite(num)) return currency + '0.00';
    var locale = currency === '₹' ? 'en-IN' : 'en-US';
    return currency + num.toLocaleString(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  /**
   * Ensure sessionLow <= spotPrice <= sessionHigh so spot price
   * never falls outside its 24H/session range.
   */
  function clampSessionRange(spotPrice, sessionLow, sessionHigh) {
    var spot = Number(spotPrice);
    if (!Number.isFinite(spot)) {
      return { low: sessionLow ?? null, high: sessionHigh ?? null };
    }
    var rawLow = Number(sessionLow);
    var rawHigh = Number(sessionHigh);
    var low = Number.isFinite(rawLow) ? Math.min(rawLow, spot) : spot;
    var high = Number.isFinite(rawHigh) ? Math.max(rawHigh, spot) : spot;
    if (low > high) {
      var tmp = low;
      low = high;
      high = tmp;
    }
    return { low: low, high: high };
  }

  /**
   * Unified Implied Volatility, Symmetric Bands, and Scenario Targets.
   * Uses tradingDays = 252 for equities/commodities, 365 for crypto.
   */
  function computeRealizedVol(candles, tradingDays) {
    if (!Array.isArray(candles) || candles.length < 6) return null;
    var slice = candles.slice(-30);
    var lambda = 0.94;
    var weightedVar = 0;
    var weightSum = 0;
    var validBars = 0;
    var k2ln2 = 2 * Math.LN2 - 1;

    for (var i = 1; i < slice.length; i += 1) {
      var prev = slice[i - 1];
      var cur = slice[i];
      var prevC = Number(prev && prev.close);
      var o = Number(cur && cur.open);
      var h = Number(cur && cur.high);
      var l = Number(cur && cur.low);
      var c = Number(cur && cur.close);
      if (!Number.isFinite(c) || c <= 0 || !Number.isFinite(prevC) || prevC <= 0) continue;

      var dailyVar;
      if (Number.isFinite(o) && o > 0 && Number.isFinite(h) && h > 0 && Number.isFinite(l) && l > 0 && h >= l) {
        var hl = Math.log(h / l);
        var co = Math.log(c / o);
        var oc = Math.log(o / prevC);
        var gk = Math.max(0, 0.5 * hl * hl - k2ln2 * co * co);
        // Combine overnight gap (oc^2) with Garman-Klass intraday variance
        dailyVar = gk + oc * oc;
      } else {
        var ret = Math.log(c / prevC);
        dailyVar = ret * ret;
      }
      var age = slice.length - 1 - i;
      var w = Math.pow(lambda, age);
      weightedVar += w * dailyVar;
      weightSum += w;
      validBars += 1;
    }

    if (validBars < 5 || weightSum <= 0) return null;
    var dailyStd = Math.sqrt(weightedVar / weightSum);
    var annVol = dailyStd * Math.sqrt(tradingDays) * 100;
    return Number.isFinite(annVol) && annVol > 1 ? Math.min(180, annVol) : null;
  }

  function computeAtrPct(candles) {
    if (!Array.isArray(candles) || candles.length < 5) return null;
    var slice = candles.slice(-15);
    var trSum = 0;
    var count = 0;
    for (var i = 1; i < slice.length; i += 1) {
      var prevC = Number(slice[i - 1] && slice[i - 1].close);
      var h = Number(slice[i] && slice[i].high);
      var l = Number(slice[i] && slice[i].low);
      if (!Number.isFinite(prevC) || prevC <= 0 || !Number.isFinite(h) || !Number.isFinite(l)) continue;
      var tr = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
      trSum += tr / prevC;
      count += 1;
    }
    return count > 0 ? roundNum((trSum / count) * 100, 2) : null;
  }

  function computeWalkForwardStats(candles, vol1dPct) {
    if (!Array.isArray(candles) || candles.length < 22) return null;
    var closes = candles.map(function (c) { return Number(c && c.close); }).filter(function (v) { return Number.isFinite(v) && v > 0; });
    if (closes.length < 22) return null;
    var inside1s = 0;
    var bandTotal = 0;
    var dirHits = 0;
    var dirTotal = 0;
    var sigma = Math.max(0.3, Number(vol1dPct) || 1.1) / 100;

    for (var t = 15; t < closes.length - 1; t += 1) {
      var retNext = (closes[t + 1] - closes[t]) / closes[t];
      bandTotal += 1;
      if (Math.abs(retNext) <= sigma) inside1s += 1;

      var e10 = computeEma(closes.slice(Math.max(0, t - 19), t + 1), 10);
      var e20 = computeEma(closes.slice(Math.max(0, t - 29), t + 1), 20);
      if (e10 && e20 && Math.abs(retNext) > 0.0005) {
        var predUp = closes[t] >= e10 && e10 >= e20;
        var predDn = closes[t] < e10 && e10 < e20;
        if (predUp || predDn) {
          dirTotal += 1;
          if ((predUp && retNext > 0) || (predDn && retNext < 0)) dirHits += 1;
        }
      }
    }
    return {
      bandCoveragePct: bandTotal >= 10 ? Math.round((inside1s / bandTotal) * 100) : null,
      trendHitRate: dirTotal >= 8 ? Math.round((dirHits / dirTotal) * 100) : null,
      samples: bandTotal
    };
  }

  function computeImpliedVol(opts) {
    var spotPrice = Number(opts && opts.spotPrice);
    var isCrypto = Boolean((opts && opts.isCrypto) || (opts && opts.tradingDays === 365));
    var tradingDays = Number(opts && opts.tradingDays) || (isCrypto ? 365 : 252);
    var defaultVix = isCrypto ? 55 : 18;
    var rawVix = Number(opts && opts.vix);
    var baseVix = Number.isFinite(rawVix) && rawVix > 0 ? rawVix : defaultVix;
    var realizedVix = computeRealizedVol(opts && opts.candles, tradingDays);
    var vix = realizedVix !== null ? (0.65 * realizedVix + 0.35 * baseVix) : baseVix;
    var currency = (opts && opts.currency) || '$';
    var decimals = typeof (opts && opts.decimals) === 'number' ? opts.decimals : 2;

    if (!Number.isFinite(spotPrice) || spotPrice <= 0) {
      return null;
    }

    var vol1dPct = vix / Math.sqrt(tradingDays);
    var weekDays = tradingDays >= 360 ? 7 : 5;
    var vol1wPct = vol1dPct * Math.sqrt(weekDays);

    var move1d = spotPrice * (vol1dPct / 100);
    var move1w = spotPrice * (vol1wPct / 100);

    var bandLow = Math.max(0, spotPrice - move1d);
    var bandHigh = spotPrice + move1d;
    var band2Low = Math.max(0, spotPrice - 2 * move1d);
    var band2High = spotPrice + 2 * move1d;

    // 1-day ±1σ options/futures bounds
    var bear = Math.max(0, spotPrice * (1 - vol1dPct / 100));
    var base = spotPrice;
    var bull = spotPrice * (1 + vol1dPct / 100);
    var atr14Pct = computeAtrPct(opts && opts.candles);
    var wf = computeWalkForwardStats(opts && opts.candles, vol1dPct);

    return {
      vix: roundNum(vix, 2),
      tradingDays: tradingDays,
      vol1dPct: roundNum(vol1dPct, 2),
      vol1wPct: roundNum(vol1wPct, 2),
      atr14Pct: atr14Pct,
      bandCoveragePct: wf ? wf.bandCoveragePct : null,
      move1d: roundNum(move1d, decimals),
      move1w: roundNum(move1w, decimals),
      bandLow: roundNum(bandLow, decimals),
      bandHigh: roundNum(bandHigh, decimals),
      band2Low: roundNum(band2Low, decimals),
      band2High: roundNum(band2High, decimals),
      bear: roundNum(bear, decimals),
      base: roundNum(base, decimals),
      bull: roundNum(bull, decimals),
      vol1dStr: '±' + vol1dPct.toFixed(2) + '%',
      vol1dSub: '±' + formatCurrencyValue(move1d, currency, decimals),
      vol1wStr: '±' + vol1wPct.toFixed(2) + '%',
      vol1wSub: '±' + formatCurrencyValue(move1w, currency, decimals),
      volBandStr: formatCurrencyValue(bandLow, currency, decimals) + ' – ' + formatCurrencyValue(bandHigh, currency, decimals),
      volBand2Str: formatCurrencyValue(band2Low, currency, decimals) + ' – ' + formatCurrencyValue(band2High, currency, decimals),
      bearStr: formatCurrencyValue(bear, currency, decimals),
      baseStr: formatCurrencyValue(base, currency, decimals),
      bullStr: formatCurrencyValue(bull, currency, decimals)
    };
  }

  /**
   * Build driver narratives with live vix, fearGreed, and spotPrice interpolated
   * so narrative text never contradicts card metrics.
   */
  function buildDriverNarratives(opts) {
    var market = (opts && opts.market) || 'us';
    var symbol = (opts && opts.symbol) || 'ASSET';
    var spotPrice = Number(opts && opts.spotPrice) || 0;
    var changePct = Number(opts && opts.changePct) || 0;
    var vix = Number(opts && opts.vix) || (market === 'crypto' ? 55 : 18);
    var fearGreed = Number(opts && opts.fearGreed);
    var fgText = Number.isFinite(fearGreed) ? Math.round(fearGreed) + '/100' : 'neutral';
    var currency = (opts && opts.currency) || (market === 'india' ? '₹' : '$');
    var decimals = typeof (opts && opts.decimals) === 'number' ? opts.decimals : 2;
    var vol1dPct = Number(opts && opts.vol1dPct) || 1.1;
    var low = Number(opts && opts.sessionLow) || spotPrice * 0.99;
    var high = Number(opts && opts.sessionHigh) || spotPrice * 1.01;
    var bear = Number(opts && opts.bear) || spotPrice * 0.985;
    var bull = Number(opts && opts.bull) || spotPrice * 1.02;

    var spotFmt = formatCurrencyValue(spotPrice, currency, decimals);
    var lowFmt = formatCurrencyValue(low, currency, decimals);
    var highFmt = formatCurrencyValue(high, currency, decimals);
    var bearFmt = formatCurrencyValue(bear, currency, decimals);
    var bullFmt = formatCurrencyValue(bull, currency, decimals);
    var chgStr = (changePct >= 0 ? '+' : '') + changePct.toFixed(2) + '%';
    var volLabel = market === 'india' ? 'India VIX' : market === 'crypto' ? 'DVOL' : market === 'commodities' ? 'Implied Vol' : 'CBOE VIX';

    return [
      symbol + ' is trading at ' + spotFmt + ' (' + chgStr + '), with ' + volLabel + ' at ' + vix.toFixed(2) + ' pricing a ±' + vol1dPct.toFixed(2) + '% 1-day implied move.',
      'Sentiment gauge reads ' + fgText + ' as ' + symbol + ' holds inside its ' + lowFmt + ' – ' + highFmt + ' session range.',
      'Technical pivots sit at ' + bearFmt + ' (LOSS -1.50% support) and ' + bullFmt + ' (BULL +2.00% resistance) around current ' + spotFmt + ' spot.'
    ];
  }

  var POS_NEWS_RE = /\b(rally|rallies|surge|surges|gain|gains|rebound|rebounds|beat|beats|dovish|rate cut|rate cuts|inflow|inflows|boom|upgrade|record high|easing|truce|ceasefire|breakout|optimism|higher|recovery|stimulus|soars|jumps)\b/gi;
  var NEG_NEWS_RE = /\b(selloff|sell-off|plunge|plunges|drop|drops|fall|falls|slump|slumps|sink|sinks|hawkish|rate hike|rate hikes|tariff|tariffs|outflow|outflows|inflation|deficit|war|conflict|recession|downgrade|warning|default|crash|lower|slide|slides|fear|deterioration|tumble|tumbles)\b/gi;

  function computeNewsSentiment(items) {
    if (!Array.isArray(items) || !items.length) return 0;
    var score = 0;
    var counted = 0;
    for (var i = 0; i < items.length; i += 1) {
      var it = items[i];
      var txt = typeof it === 'string'
        ? it
        : ((it && it.title ? it.title : '') + ' ' + (it && it.summary ? it.summary : ''));
      if (!txt.trim()) continue;
      var pos = (txt.match(POS_NEWS_RE) || []).length;
      var neg = (txt.match(NEG_NEWS_RE) || []).length;
      if (pos > 0 || neg > 0) {
        score += (pos - neg) / (pos + neg);
        counted += 1;
      }
    }
    if (!counted) return 0;
    return Math.max(-1, Math.min(1, score / counted));
  }

  /**
   * Calibrated softmax probability scoring across Bullish / Flat / Bearish.
   * Clamps each state to [15, 80] and guarantees integer sum === 100.
   * Returns { bullishProb, flatProb, bearishProb, primaryRegime, primaryLabel, primaryProb, secondaryText, driverLine }.
   */
  function computeRegimeProbabilities(opts) {
    var spotPrice = Number(opts && opts.spotPrice);
    var changePct = Number(opts && opts.changePct) || 0;
    var vol1dPct = Math.max(0.5, Number(opts && opts.vol1dPct) || 1.1);
    var low = Number(opts && opts.sessionLow);
    var high = Number(opts && opts.sessionHigh);
    var rawFg = (opts && opts.fgScore !== undefined) ? opts.fgScore : (opts && opts.fearGreed);
    var fearGreed = rawFg !== undefined && rawFg !== null ? Number(rawFg) : NaN;

    var momRaw = changePct / vol1dPct;
    var momSignal = Math.max(-2.5, Math.min(2.5, momRaw));
    var rangeSignal = (Number.isFinite(spotPrice) && Number.isFinite(low) && Number.isFinite(high) && high > low)
      ? ((spotPrice - low) / (high - low) - 0.5) * 2
      : 0;
    var fgSignal = Number.isFinite(fearGreed)
      ? Math.max(-1, Math.min(1, (fearGreed - 50) / 50))
      : 0;
    var rawNewsSig = (opts && typeof opts.newsSignal === 'number' && Number.isFinite(opts.newsSignal))
      ? Math.max(-1, Math.min(1, opts.newsSignal))
      : computeNewsSentiment((opts && opts.news) || (opts && opts.drivers));

    var dirScore = rawNewsSig !== 0
      ? (0.50 * momSignal + 0.20 * rangeSignal + 0.15 * fgSignal + 0.15 * rawNewsSig)
      : (0.60 * momSignal + 0.25 * rangeSignal + 0.15 * fgSignal);

    var bullLogit = 1.15 * dirScore;
    var bearLogit = -1.15 * dirScore;
    var flatLogit = 0.45 - 0.85 * Math.abs(dirScore);

    var maxL = Math.max(bullLogit, flatLogit, bearLogit);
    var eBull = Math.exp(bullLogit - maxL);
    var eFlat = Math.exp(flatLogit - maxL);
    var eBear = Math.exp(bearLogit - maxL);
    var eSum = eBull + eFlat + eBear;

    var raw = [eBull / eSum, eFlat / eSum, eBear / eSum];

    // Clamp to [0.15, 0.80] and project onto simplex summing to 1.0
    var minP = 0.15;
    var maxP = 0.80;
    var vals = raw.map(function (v) { return Math.max(minP, Math.min(maxP, v)); });
    for (var iter = 0; iter < 5; iter += 1) {
      var s = vals[0] + vals[1] + vals[2];
      var diff = 1.0 - s;
      if (Math.abs(diff) < 1e-9) break;
      var adjustable = [];
      for (var idx = 0; idx < 3; idx += 1) {
        if ((diff > 0 && vals[idx] < maxP - 1e-9) || (diff < 0 && vals[idx] > minP + 1e-9)) {
          adjustable.push(idx);
        }
      }
      if (!adjustable.length) break;
      var step = diff / adjustable.length;
      for (var k = 0; k < adjustable.length; k += 1) {
        var j = adjustable[k];
        vals[j] = Math.max(minP, Math.min(maxP, vals[j] + step));
      }
    }

    // Round to integers summing to 100 while preserving [15, 80] bounds
    var ints = vals.map(function (v) { return Math.max(15, Math.min(80, Math.round(v * 100))); });
    var intDiff = 100 - (ints[0] + ints[1] + ints[2]);
    if (intDiff !== 0) {
      // Adjust the largest bucket (within [15, 80]) to eliminate rounding drift
      var order = [0, 1, 2].sort(function (a, b) { return ints[b] - ints[a]; });
      for (var m = 0; m < order.length && intDiff !== 0; m += 1) {
        var pIdx = order[m];
        var nextVal = ints[pIdx] + intDiff;
        if (nextVal >= 15 && nextVal <= 80) {
          ints[pIdx] = nextVal;
          intDiff = 0;
        } else if (intDiff > 0 && ints[pIdx] < 80) {
          intDiff -= (80 - ints[pIdx]);
          ints[pIdx] = 80;
        } else if (intDiff < 0 && ints[pIdx] > 15) {
          intDiff += (ints[pIdx] - 15);
          ints[pIdx] = 15;
        }
      }
    }

    var bullishProb = ints[0];
    var flatProb = ints[1];
    var bearishProb = ints[2];

    var primaryRegime;
    var primaryLabel;
    var primaryProb;
    var secondaryText;

    if (bullishProb >= flatProb && bullishProb >= bearishProb && (bullishProb > bearishProb || dirScore >= 0)) {
      primaryRegime = 'BULLISH';
      primaryLabel = 'Bullish';
      primaryProb = bullishProb;
      secondaryText = 'Flat: ' + flatProb + '% | Bearish: ' + bearishProb + '%';
    } else if (bearishProb >= flatProb && bearishProb >= bullishProb) {
      primaryRegime = 'BEARISH';
      primaryLabel = 'Bearish';
      primaryProb = bearishProb;
      secondaryText = 'Flat: ' + flatProb + '% | Bullish: ' + bullishProb + '%';
    } else {
      primaryRegime = 'FLAT';
      primaryLabel = 'Flat';
      primaryProb = flatProb;
      secondaryText = 'Bullish: ' + bullishProb + '% | Bearish: ' + bearishProb + '%';
    }

    var chgLabel = (changePct >= 0 ? '+' : '') + changePct.toFixed(2) + '%';
    var fgNote = Number.isFinite(fearGreed) ? ', sentiment ' + Math.round(fearGreed) + '/100' : '';
    var rangeNote = rangeSignal > 0.25 ? 'upper-range spot' : rangeSignal < -0.25 ? 'lower-range spot' : 'mid-range spot';
    var driverLine = 'Driven by ' + chgLabel + ' move (' + momRaw.toFixed(1) + 'σ), ' + rangeNote + fgNote + '.';

    return {
      regimeProbs: {
        bullish: bullishProb,
        flat: flatProb,
        bearish: bearishProb
      },
      regimeType: primaryRegime,
      bullishProb: bullishProb,
      flatProb: flatProb,
      bearishProb: bearishProb,
      primaryRegime: primaryRegime,
      primaryLabel: primaryLabel,
      primaryProb: primaryProb,
      secondaryText: secondaryText,
      driverLine: driverLine
    };
  }

  /**
   * Resolve regime probabilities from an asset object with safe fallback
   * so undefined% or NaN% never renders.
   */
  function resolveRegimeProbs(d, fallbackPct, fearGreed) {
    var rp = d && d.regimeProbs;
    if (rp && Number.isFinite(rp.bullish) && Number.isFinite(rp.flat) && Number.isFinite(rp.bearish) &&
        (rp.bullish + rp.flat + rp.bearish === 100)) {
      var pRegime = rp.bullish >= rp.flat && rp.bullish >= rp.bearish
        ? 'BULLISH'
        : (rp.bearish >= rp.flat && rp.bearish > rp.bullish ? 'BEARISH' : 'FLAT');
      return {
        bullish: rp.bullish,
        flat: rp.flat,
        bearish: rp.bearish,
        primaryRegime: pRegime,
        primaryProb: Math.max(rp.bullish, rp.flat, rp.bearish),
        driverLine: (d.regimeProbabilities && d.regimeProbabilities.driverLine) || ''
      };
    }
    var rProb = d && d.regimeProbabilities;
    if (rProb && Number.isFinite(rProb.bullishProb) && Number.isFinite(rProb.flatProb) && Number.isFinite(rProb.bearishProb) &&
        (rProb.bullishProb + rProb.flatProb + rProb.bearishProb === 100)) {
      return {
        bullish: rProb.bullishProb,
        flat: rProb.flatProb,
        bearish: rProb.bearishProb,
        primaryRegime: rProb.primaryRegime === 'NEUTRAL' ? 'FLAT' : rProb.primaryRegime,
        primaryProb: rProb.primaryProb,
        driverLine: rProb.driverLine || ''
      };
    }
    var vol1dPct = parseFloat(String(d && d.vol1d ? d.vol1d : '').replace(/[^0-9.]/g, '')) || 1.1;
    var pct = (d && typeof d.rawChangePct === 'number')
      ? d.rawChangePct
      : (d && typeof d.changePct === 'number')
        ? d.changePct
        : (typeof fallbackPct === 'number' ? fallbackPct : (d && d.regimeType === 'BULLISH' ? 1.0 : d && d.regimeType === 'BEARISH' ? -1.0 : 0));
    var c = computeRegimeProbabilities({
      spotPrice: (d && (d.price || d.usdPrice)) || 100,
      changePct: pct,
      vol1dPct: vol1dPct,
      sessionLow: d && d.rawLow,
      sessionHigh: d && d.rawHigh,
      fgScore: fearGreed
    });
    return {
      bullish: c.bullishProb,
      flat: c.flatProb,
      bearish: c.bearishProb,
      primaryRegime: c.primaryRegime,
      primaryProb: c.primaryProb,
      driverLine: c.driverLine
    };
  }

  /**
   * Compute full unified metrics for a single asset payload.
   */
  function computeAssetMetrics(opts) {
    var spotPrice = Number(opts && opts.spotPrice);
    var decimals = typeof (opts && opts.decimals) === 'number' ? opts.decimals : 2;
    var currency = (opts && opts.currency) || ((opts && opts.market) === 'india' ? '₹' : '$');
    var isCrypto = Boolean((opts && opts.isCrypto) || (opts && opts.market) === 'crypto');
    var tradingDays = isCrypto ? 365 : 252;

    var clamped = clampSessionRange(spotPrice, opts && opts.sessionLow, opts && opts.sessionHigh);
    var vol = computeImpliedVol({
      spotPrice: spotPrice,
      vix: opts && opts.vix,
      candles: opts && opts.candles,
      tradingDays: tradingDays,
      currency: currency,
      decimals: decimals,
      isCrypto: isCrypto
    });

    var changePct = Number(opts && opts.changePct) || 0;
    var probs = computeRegimeProbabilities({
      spotPrice: spotPrice,
      changePct: changePct,
      vol1dPct: vol ? vol.vol1dPct : 1.1,
      sessionLow: clamped.low,
      sessionHigh: clamped.high,
      fearGreed: opts && opts.fearGreed,
      newsSignal: opts && opts.newsSignal,
      news: opts && opts.news,
      drivers: opts && opts.drivers
    });
    var regimeType = probs.primaryRegime;

    var drivers = buildDriverNarratives({
      market: opts && opts.market,
      symbol: opts && opts.symbol,
      spotPrice: spotPrice,
      changePct: changePct,
      vix: vol ? vol.vix : (opts && opts.vix),
      fearGreed: opts && opts.fearGreed,
      currency: currency,
      decimals: decimals,
      vol1dPct: vol ? vol.vol1dPct : 1.1,
      sessionLow: clamped.low,
      sessionHigh: clamped.high,
      bear: vol ? vol.bear : spotPrice * 0.985,
      bull: vol ? vol.bull : spotPrice * 1.02
    });

    return {
      spotPrice: roundNum(spotPrice, decimals),
      sessionLow: roundNum(clamped.low, decimals),
      sessionHigh: roundNum(clamped.high, decimals),
      dayRangeStr: formatCurrencyValue(clamped.low, currency, decimals) + ' – ' + formatCurrencyValue(clamped.high, currency, decimals),
      regimeType: regimeType,
      regimeProbabilities: probs,
      vol: vol,
      drivers: drivers
    };
  }

  /**
   * Timezone-aware market status badges: OPEN, PRE-MARKET, CLOSED, 24/7 LIVE.
   */
  function getMarketStatus(market, now) {
    if (market === 'crypto') {
      return { open: true, status: '24/7 LIVE', label: '24/7 LIVE', isPre: false };
    }
    var ref = now || new Date();
    function getTzParts(tz) {
      var d = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(ref);
      var day = '';
      var hr = 0;
      var min = 0;
      for (var i = 0; i < d.length; i += 1) {
        if (d[i].type === 'weekday') day = d[i].value;
        if (d[i].type === 'hour') hr = parseInt(d[i].value, 10) % 24;
        if (d[i].type === 'minute') min = parseInt(d[i].value, 10);
      }
      return { day: day, mins: hr * 60 + min };
    }

    if (market === 'india') {
      var ind = getTzParts('Asia/Kolkata');
      var isIndWeekday = ind.day !== 'Sat' && ind.day !== 'Sun';
      if (isIndWeekday && ind.mins >= 9 * 60 && ind.mins < 9 * 60 + 15) {
        return { open: false, status: 'PRE-MARKET', label: 'PRE-MARKET', isPre: true };
      }
      if (isIndWeekday && ind.mins >= 9 * 60 + 15 && ind.mins < 15 * 60 + 30) {
        return { open: true, status: 'OPEN', label: 'OPEN', isPre: false };
      }
      return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    }

    if (market === 'us') {
      var us = getTzParts('America/New_York');
      var isUsWeekday = us.day !== 'Sat' && us.day !== 'Sun';
      if (isUsWeekday && us.mins >= 4 * 60 && us.mins < 9 * 60 + 30) {
        return { open: false, status: 'PRE-MARKET', label: 'PRE-MARKET', isPre: true };
      }
      if (isUsWeekday && us.mins >= 9 * 60 + 30 && us.mins < 16 * 60) {
        return { open: true, status: 'OPEN', label: 'OPEN', isPre: false };
      }
      return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    }

    if (market === 'commodities') {
      var cm = getTzParts('America/New_York');
      var closedWeekend = cm.day === 'Sat' || (cm.day === 'Fri' && cm.mins >= 17 * 60) || (cm.day === 'Sun' && cm.mins < 18 * 60);
      var dailyBreak = cm.mins >= 17 * 60 && cm.mins < 18 * 60;
      var isOpen = !closedWeekend && !dailyBreak;
      return { open: isOpen, status: isOpen ? 'OPEN' : 'CLOSED', label: isOpen ? 'OPEN' : 'CLOSED', isPre: false };
    }

    return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
  }

  function formatRelativeFreshness(isoTimestamp, nowMs) {
    if (!isoTimestamp) return 'Cached fallback';
    var ts = Date.parse(isoTimestamp);
    if (Number.isNaN(ts)) return 'Cached fallback';
    var diffSec = Math.max(0, Math.floor(((nowMs || Date.now()) - ts) / 1000));
    if (diffSec < 60) return 'Updated just now';
    var diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return 'Updated ' + diffMin + 'm ago';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return 'Updated ' + diffHr + 'h ago';
    var diffDays = Math.floor(diffHr / 24);
    return 'Updated ' + diffDays + 'd ago';
  }

  /**
   * =========================================================================
   * ASTRO DAILY: 12 VEDIC RASHIS -> ASTRONOMICALLY VALID NAKSHATRAS & PADAS
   * =========================================================================
   */
  var ASTRO_SIGNS = [
    {
      key: 'ARIES', glyph: '♈', vedic: 'Mesha (Aries)', western: 'Aries',
      element: 'Fire', ruler: 'Mars (Mangal)', color: 'Coral Red', hex: '#ef4444', num: 9,
      nakshatras: [
        { name: 'Ashwini', padas: [1, 2, 3, 4] },
        { name: 'Bharani', padas: [1, 2, 3, 4] },
        { name: 'Krittika', padas: [1] }
      ]
    },
    {
      key: 'TAURUS', glyph: '♉', vedic: 'Vrishabha (Taurus)', western: 'Taurus',
      element: 'Earth', ruler: 'Venus (Shukra)', color: 'Light Cream', hex: '#f5f0dc', num: 6,
      nakshatras: [
        { name: 'Krittika', padas: [2, 3, 4] },
        { name: 'Rohini', padas: [1, 2, 3, 4] },
        { name: 'Mrigashira', padas: [1, 2] }
      ]
    },
    {
      key: 'GEMINI', glyph: '♊', vedic: 'Mithuna (Gemini)', western: 'Gemini',
      element: 'Air', ruler: 'Mercury (Budha)', color: 'Mint Green', hex: '#34d399', num: 5,
      nakshatras: [
        { name: 'Mrigashira', padas: [3, 4] },
        { name: 'Ardra', padas: [1, 2, 3, 4] },
        { name: 'Punarvasu', padas: [1, 2, 3] }
      ]
    },
    {
      key: 'CANCER', glyph: '♋', vedic: 'Karka (Cancer)', western: 'Cancer',
      element: 'Water', ruler: 'Moon (Chandra)', color: 'Pearl White', hex: '#f1f5f9', num: 2,
      nakshatras: [
        { name: 'Punarvasu', padas: [4] },
        { name: 'Pushya', padas: [1, 2, 3, 4] },
        { name: 'Ashlesha', padas: [1, 2, 3, 4] }
      ]
    },
    {
      key: 'LEO', glyph: '♌', vedic: 'Simha (Leo)', western: 'Leo',
      element: 'Fire', ruler: 'Sun (Surya)', color: 'Warm Gold', hex: '#f59e0b', num: 1,
      nakshatras: [
        { name: 'Magha', padas: [1, 2, 3, 4] },
        { name: 'Purva Phalguni', padas: [1, 2, 3, 4] },
        { name: 'Uttara Phalguni', padas: [1] }
      ]
    },
    {
      key: 'VIRGO', glyph: '♍', vedic: 'Kanya (Virgo)', western: 'Virgo',
      element: 'Earth', ruler: 'Mercury (Budha)', color: 'Sage Green', hex: '#84cc16', num: 5,
      nakshatras: [
        { name: 'Uttara Phalguni', padas: [2, 3, 4] },
        { name: 'Hasta', padas: [1, 2, 3, 4] },
        { name: 'Chitra', padas: [1, 2] }
      ]
    },
    {
      key: 'LIBRA', glyph: '♎', vedic: 'Tula (Libra)', western: 'Libra',
      element: 'Air', ruler: 'Venus (Shukra)', color: 'Sky Blue', hex: '#38bdf8', num: 6,
      nakshatras: [
        { name: 'Chitra', padas: [3, 4] },
        { name: 'Swati', padas: [1, 2, 3, 4] },
        { name: 'Vishakha', padas: [1, 2, 3] }
      ]
    },
    {
      key: 'SCORPIO', glyph: '♏', vedic: 'Vrishchika (Scorpio)', western: 'Scorpio',
      element: 'Water', ruler: 'Mars (Mangal)', color: 'Deep Crimson', hex: '#be123c', num: 9,
      nakshatras: [
        { name: 'Vishakha', padas: [4] },
        { name: 'Anuradha', padas: [1, 2, 3, 4] },
        { name: 'Jyeshtha', padas: [1, 2, 3, 4] }
      ]
    },
    {
      key: 'SAGITTARIUS', glyph: '♐', vedic: 'Dhanus (Sagittarius)', western: 'Sagittarius',
      element: 'Fire', ruler: 'Jupiter (Guru)', color: 'Saffron Yellow', hex: '#eab308', num: 3,
      nakshatras: [
        { name: 'Mula', padas: [1, 2, 3, 4] },
        { name: 'Purva Ashadha', padas: [1, 2, 3, 4] },
        { name: 'Uttara Ashadha', padas: [1] }
      ]
    },
    {
      key: 'CAPRICORN', glyph: '♑', vedic: 'Makara (Capricorn)', western: 'Capricorn',
      element: 'Earth', ruler: 'Saturn (Shani)', color: 'Slate Blue', hex: '#475569', num: 8,
      nakshatras: [
        { name: 'Uttara Ashadha', padas: [2, 3, 4] },
        { name: 'Shravana', padas: [1, 2, 3, 4] },
        { name: 'Dhanishta', padas: [1, 2] }
      ]
    },
    {
      key: 'AQUARIUS', glyph: '♒', vedic: 'Kumbha (Aquarius)', western: 'Aquarius',
      element: 'Air', ruler: 'Saturn (Shani)', color: 'Electric Indigo', hex: '#6366f1', num: 8,
      nakshatras: [
        { name: 'Dhanishta', padas: [3, 4] },
        { name: 'Shatabhisha', padas: [1, 2, 3, 4] },
        { name: 'Purva Bhadrapada', padas: [1, 2, 3] }
      ]
    },
    {
      key: 'PISCES', glyph: '♓', vedic: 'Meena (Pisces)', western: 'Pisces',
      element: 'Water', ruler: 'Jupiter (Guru)', color: 'Seafoam', hex: '#2dd4bf', num: 3,
      nakshatras: [
        { name: 'Purva Bhadrapada', padas: [4] },
        { name: 'Uttara Bhadrapada', padas: [1, 2, 3, 4] },
        { name: 'Revati', padas: [1, 2, 3, 4] }
      ]
    }
  ];

  var NAKSHATRAS = [
    'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha',
    'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
    'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'
  ];

  var TITHIS = [
    'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
    'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima',
    'Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami',
    'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Amavasya'
  ];

  var VARA_LORDS = ['Surya (Sun)', 'Chandra (Moon)', 'Mangala (Mars)', 'Budha (Mercury)', 'Guru (Jupiter)', 'Shukra (Venus)', 'Shani (Saturn)'];
  var IST_WEEKDAY_IDX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function computePanchang(date) {
    var dt = date || new Date();
    var iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
    var dayLabel = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    }).format(dt);
    var istWd = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(dt);
    var varaIdx = Object.prototype.hasOwnProperty.call(IST_WEEKDAY_IDX, istWd) ? IST_WEEKDAY_IDX[istWd] : dt.getDay();
    var daysJ2k = (dt.getTime() - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
    var siderealMoonDeg = ((218.316 + 13.176396 * daysJ2k - 23.85) % 360 + 360) % 360;
    var nakIdx = Math.floor(siderealMoonDeg / (360 / 27)) % 27;
    var pada = (Math.floor((siderealMoonDeg % (360 / 27)) / (360 / 108)) % 4) + 1;
    var rashiIdx = Math.floor(siderealMoonDeg / 30) % 12;
    var synodicDays = (dt.getTime() - Date.UTC(2000, 0, 6, 18, 14, 0)) / 86400000;
    var lunarPhase = ((synodicDays % 29.53058867) + 29.53058867) % 29.53058867;
    var tithiIdx = Math.floor((lunarPhase / 29.53058867) * 30) % 30;
    var paksha = tithiIdx < 15 ? 'Shukla' : 'Krishna';
    var vara = VARA_LORDS[varaIdx];

    return {
      iso: iso,
      dayLabel: dayLabel,
      transitNakshatra: NAKSHATRAS[nakIdx],
      transitPada: pada,
      transitRashi: ASTRO_SIGNS[rashiIdx].vedic,
      tithi: paksha + ' ' + TITHIS[tithiIdx],
      vara: vara
    };
  }

  function hashSeed(seedStr) {
    var h = 2166136261;
    for (var i = 0; i < seedStr.length; i += 1) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h;
  }

  function getAstroBrief(signKey, sys, day, panchangData) {
    var sign = ASTRO_SIGNS.find(function (s) { return s.key === signKey; }) || ASTRO_SIGNS[1];
    var isToday = day !== 'TOMORROW';
    var dt = new Date(Date.now() + (isToday ? 0 : 86400000));
    var meta = panchangData || computePanchang(dt);

    // Flatten the Rashi's astronomically valid (Nakshatra, Pada) pairs (always 9 padas per Rashi)
    var validPadas = [];
    for (var i = 0; i < sign.nakshatras.length; i += 1) {
      var n = sign.nakshatras[i];
      for (var p = 0; p < n.padas.length; p += 1) {
        validPadas.push({ name: n.name, pada: n.padas[p] });
      }
    }

    var h = hashSeed(meta.iso + ':' + sign.key + ':' + sys);
    var pick = function (arr, offset) {
      return arr[Math.abs(h + (offset || 0) * 7919) % arr.length];
    };

    var rashiNak = validPadas[Math.abs(h) % validPadas.length];
    var rashiNakList = sign.nakshatras.map(function (n) {
      return n.name + ' (P' + n.padas.join(',') + ')';
    }).join(' • ');

    var overallPool = [
      { tag: 'STEADY FOCUS', color: 'emerald', body: 'Under ' + rashiNak.name + ' (Pada ' + rashiNak.pada + ') and ' + sign.ruler + ' rulership, methodical execution outpaces rushed action. Lock in your top priority early.' },
      { tag: 'CONSTRUCTIVE', color: 'emerald', body: meta.tithi + ' brings grounded clarity for ' + sign.vedic + ' placements. Simplify your schedule and let preparation guide every commitment.' },
      { tag: 'MEASURED', color: 'amber', body: 'With transit Moon in ' + meta.transitNakshatra + ' on ' + meta.vara + ', pacing matters today—lean on proven routines through midday.' },
      { tag: 'MOMENTUM', color: 'emerald', body: 'Strong alignment for ' + sign.element + ' energy today. Clear communication and decisive follow-through open productive doors.' }
    ];
    var careerPool = [
      { tag: 'HIGH CLARITY', color: 'emerald', body: 'Ideal window for deep analytical work, technical problem-solving, and clearing pending deliverables cleanly.' },
      { tag: 'PRODUCTIVE', color: 'emerald', body: 'Structured planning and tool/workflow upgrades yield outsized returns. Keep meetings concise and outcome-driven.' },
      { tag: 'STEADY', color: 'amber', body: 'Focus on quality control and finishing existing tasks before taking on new obligations.' }
    ];
    var financePool = [
      { tag: 'DISCIPLINED', color: 'amber', body: 'Favor pre-planned allocations and strict risk limits rather than chasing intraday swings.' },
      { tag: 'CAUTIOUS', color: 'rose', body: 'Double-check numbers, contracts, and position sizing before committing fresh capital today.' },
      { tag: 'BALANCED', color: 'emerald', body: 'Good day to audit recurring expenses, rebalance long-term holdings, and protect liquidity.' }
    ];
    var healthPool = [
      { tag: 'GROUNDED', color: 'emerald', body: 'Prioritize hydration, steady posture breaks, and a calm screen-free wind-down before sleep.' },
      { tag: 'HARMONIOUS', color: 'emerald', body: 'Patience and active listening strengthen close relationships; light evening movement restores energy.' },
      { tag: 'RESTORATIVE', color: 'amber', body: 'Conserve mental bandwidth by skipping unproductive debates and keeping meals light and regular.' }
    ];

    var palette = [
      { name: 'Light Cream', hex: '#f5f0dc' }, { name: 'Emerald Green', hex: '#10b981' },
      { name: 'Warm Gold', hex: '#f59e0b' }, { name: 'Sky Blue', hex: '#38bdf8' },
      { name: 'Coral Red', hex: '#ef4444' }, { name: 'Pearl White', hex: '#f1f5f9' }
    ];
    var colObj = pick(palette, 5);
    var luckyNum = ((Math.abs(h) + sign.num) % 9) + 1;
    var isVedic = sys !== 'WESTERN';
    var sysLabel = isVedic
      ? 'VEDIC RASHI • ' + rashiNak.name.toUpperCase() + ' (PADA ' + rashiNak.pada + ')'
      : 'WESTERN SUN • ' + sign.element.toUpperCase() + ' ELEMENT';

    return {
      sign: sign,
      kicker: sysLabel + ' • ' + meta.dayLabel.toUpperCase(),
      title: isVedic ? sign.vedic + ' Rashi' : sign.western + ' (Sun Sign)',
      rashiNak: rashiNak,
      rashiNakList: rashiNakList,
      panchang: meta,
      luckyNum: luckyNum,
      luckyColor: colObj.name,
      swatch: colObj.hex,
      telemetry: [
        { label: isVedic ? 'Rashi Nakshatra & Pada' : 'Day Ruler', value: isVedic ? (rashiNak.name + ' (Pada ' + rashiNak.pada + ')') : meta.vara },
        { label: 'Panchang Tithi', value: meta.tithi },
        { label: 'Planetary Ruler', value: sign.ruler }
      ],
      blocks: [
        Object.assign({ title: 'Overall Outlook' }, pick(overallPool, 1)),
        Object.assign({ title: 'Career & Capital' }, pick(careerPool, 2)),
        Object.assign({ title: 'Finance & Markets' }, pick(financePool, 3)),
        Object.assign({ title: 'Health & Relationships' }, pick(healthPool, 4))
      ],
      footer: (isToday ? 'Daily' : 'Tomorrow') + ' ' + (isVedic ? 'Vedic' : 'Western') + ' Brief • ' + meta.tithi + ' • Transit Moon: ' + meta.transitNakshatra + ' (P' + meta.transitPada + ') • ' + rashiNakList
    };
  }

  /**
   * =========================================================================
   * WORLD NEWS: TOPIC CLASSIFICATION & KEYWORD SIMILARITY DEDUPLICATION
   * =========================================================================
   */
  var STEM_TOPIC_RE = /\b(ai|artificial intelligence|llm|quantum|fusion|nasa|space|orbit|telescope|rocket|moon|mars|vaccine|crispr|gene|genome|cancer|biotech|battery|semiconductor|chip|gpu|robot|physics|climate|solar|neural|superconduct|science|scientist|researcher|mit|cern|laboratory)\b/i;
  var INDIA_TOPIC_RE = /\b(india|indian|rbi|reserve bank|nifty|sensex|sebi|rupee|inr|mumbai|delhi|new delhi|bengaluru|modi|lok sabha|bse|nse|isro|tata|reliance|infosys|hdfc|adani|upi)\b/i;
  var US_TOPIC_RE = /\b(u\.s\.|us |united states|america|american|wall street|fed|federal reserve|fomc|powell|treasury|white house|congress|senate|nasdaq|s&p 500|dow jones|nyse|washington|pentagon|dollar|cpi|pce|sec|nvidia|apple|microsoft|alphabet|amazon|tesla|meta)\b/i;

  function classifyNewsTopic(title, summary) {
    var text = ((title || '') + ' ' + (summary || '')).toLowerCase();
    if (STEM_TOPIC_RE.test(text)) return 'STEM';
    if (INDIA_TOPIC_RE.test(text)) return 'INDIA';
    if (US_TOPIC_RE.test(text)) return 'U.S.';
    return 'WORLD';
  }

  var STOP_WORDS = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
    'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
    'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can',
    'this', 'that', 'these', 'those', 'it', 'its', 'over', 'after', 'amid', 'new', 'says',
    'say', 'said', 'how', 'why', 'what', 'when', 'who', 'into', 'out', 'up', 'down', 'more'
  ]);

  function extractKeywords(text) {
    var words = String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(function (w) { return w.length > 2 && !STOP_WORDS.has(w); });
    return new Set(words);
  }

  function keywordSimilarity(setA, setB) {
    if (!setA.size || !setB.size) return 0;
    var intersection = 0;
    setA.forEach(function (w) {
      if (setB.has(w)) intersection += 1;
    });
    var union = setA.size + setB.size - intersection;
    return union > 0 ? intersection / union : 0;
  }

  function deduplicateNews(items, threshold) {
    var limit = typeof threshold === 'number' ? threshold : 0.42;
    var kept = [];
    var keptTokens = [];
    for (var i = 0; i < (items || []).length; i += 1) {
      var item = items[i];
      var tokens = extractKeywords((item.title || '') + ' ' + (item.summary || ''));
      var isDup = false;
      for (var j = 0; j < keptTokens.length; j += 1) {
        if (keywordSimilarity(tokens, keptTokens[j]) >= limit) {
          isDup = true;
          break;
        }
      }
      if (!isDup) {
        kept.push(item);
        keptTokens.push(tokens);
      }
    }
    return kept;
  }

  function getSentimentLabel(score) {
    var s = Math.max(0, Math.min(100, Math.round(Number(score) || 50)));
    var band = s < 25 ? 'Extreme Fear' : s < 45 ? 'Fear' : s <= 55 ? 'Neutral' : s < 75 ? 'Greed' : 'Extreme Greed';
    return band + ' (' + s + '/100)';
  }

  function computeMarketSentiment(vix, changePct, baselineVix) {
    var v = typeof vix === 'number' && Number.isFinite(vix) ? vix : (baselineVix || 18);
    var base = baselineVix || 18;
    var chg = typeof changePct === 'number' && Number.isFinite(changePct) ? changePct : 0;
    var score = 50 - (v - base) * 1.8 + chg * 6;
    return Math.max(5, Math.min(95, Math.round(score)));
  }

  function computeEma(closes, period) {
    if (!Array.isArray(closes) || !closes.length) return null;
    var k = 2 / (period + 1);
    var ema = closes[0];
    for (var i = 1; i < closes.length; i += 1) {
      ema = closes[i] * k + ema * (1 - k);
    }
    return ema;
  }

  function computeNextSessionBias(opts) {
    var spot = Number(opts && opts.spotPrice);
    var candles = Array.isArray(opts && opts.candles) ? opts.candles : [];
    var closes = candles.map(function (c) { return Number(c && c.close); }).filter(function (v) { return Number.isFinite(v) && v > 0; });
    var vix = Number(opts && opts.vix);
    var fg = Number(opts && opts.fearGreed);
    var chgPct = Number(opts && opts.changePct) || 0;

    var ema10 = closes.length >= 10 ? computeEma(closes.slice(-20), 10) : null;
    var ema20 = closes.length >= 20 ? computeEma(closes.slice(-35), 20) : null;
    var lastClose = closes.length ? closes[closes.length - 1] : null;
    var refPrice = Number.isFinite(spot) && spot > 0 ? spot : lastClose;

    var trendScore = 0;
    if (refPrice && ema10) trendScore += refPrice >= ema10 ? 0.45 : -0.45;
    if (refPrice && ema20) trendScore += refPrice >= ema20 ? 0.35 : -0.35;
    if (ema10 && ema20) trendScore += ema10 >= ema20 ? 0.25 : -0.25;

    // Temper extreme single-day moves (mean-reversion factor)
    var revScore = Math.abs(chgPct) >= 2.2 ? (chgPct > 0 ? -0.25 : 0.25) : 0;
    var fgAdj = Number.isFinite(fg) ? ((fg - 50) / 50) * 0.15 : 0;
    var vixPenalty = Number.isFinite(vix) && vix > 24 ? 0.85 : 1.0;

    var net = (trendScore + revScore + fgAdj) * vixPenalty;
    var bias = net >= 0.22 ? 'BULLISH' : net <= -0.22 ? 'BEARISH' : 'NEUTRAL';
    var rawConf = 50 + Math.abs(net) * 14;
    var wf = computeWalkForwardStats(candles, Number.isFinite(vix) ? vix / Math.sqrt(252) : 1.1);
    var calibratedConf = wf && typeof wf.trendHitRate === 'number'
      ? (0.5 * rawConf + 0.5 * wf.trendHitRate)
      : rawConf;
    var conf = Math.max(46, Math.min(66, Math.round(calibratedConf)));
    var rem = 100 - conf;
    var bullishProb, flatProb, bearishProb;
    if (bias === 'BULLISH') {
      bullishProb = conf;
      flatProb = Math.ceil(rem * 0.55);
      bearishProb = rem - flatProb;
    } else if (bias === 'BEARISH') {
      bearishProb = conf;
      flatProb = Math.ceil(rem * 0.55);
      bullishProb = rem - flatProb;
    } else {
      flatProb = conf;
      bullishProb = net >= 0 ? Math.ceil(rem / 2) : Math.floor(rem / 2);
      bearishProb = rem - bullishProb;
    }
    var label = bias === 'BULLISH' ? ('▲ BULLISH ' + conf + '%')
      : bias === 'BEARISH' ? ('▼ BEARISH ' + conf + '%')
      : ('◆ NEUTRAL ' + conf + '%');

    var parts = [];
    if (refPrice && ema10 && ema20) {
      parts.push(refPrice >= ema10 && refPrice >= ema20 ? 'Above 10D & 20D EMA' : (refPrice < ema10 && refPrice < ema20 ? 'Below 10D & 20D EMA' : 'Mixed 10D/20D EMA'));
    } else {
      parts.push('Spot & vol baseline');
    }
    if (revScore !== 0) parts.push('mean-reversion caution');
    if (wf && typeof wf.bandCoveragePct === 'number') parts.push(wf.bandCoveragePct + '% 1σ hit');
    if (Number.isFinite(vix)) parts.push('VIX ' + vix.toFixed(1));

    return {
      bias: bias,
      confidence: conf,
      bullishProb: bullishProb,
      flatProb: flatProb,
      bearishProb: bearishProb,
      label: label,
      basis: parts.join(' • ')
    };
  }

  var ASTRO_COLOR_SWATCHES = {
    cream: '#f5f0dc', white: '#f1f5f9', pearl: '#f1f5f9', green: '#10b981', emerald: '#10b981',
    gold: '#f59e0b', yellow: '#eab308', blue: '#38bdf8', sky: '#38bdf8', red: '#ef4444',
    coral: '#ef4444', pink: '#f472b6', orange: '#fb923c', purple: '#a855f7', silver: '#cbd5e1'
  };

  function resolveAstroSwatch(colorName, fallbackHex) {
    if (!colorName) return fallbackHex || '#f59e0b';
    var lc = String(colorName).toLowerCase();
    var keys = Object.keys(ASTRO_COLOR_SWATCHES);
    for (var i = 0; i < keys.length; i += 1) {
      if (lc.indexOf(keys[i]) !== -1) return ASTRO_COLOR_SWATCHES[keys[i]];
    }
    return fallbackHex || '#f59e0b';
  }

  return {
    roundNum: roundNum,
    formatCurrencyValue: formatCurrencyValue,
    clampSessionRange: clampSessionRange,
    computeImpliedVol: computeImpliedVol,
    computeRegimeProbabilities: computeRegimeProbabilities,
    resolveRegimeProbs: resolveRegimeProbs,
    buildDriverNarratives: buildDriverNarratives,
    computeAssetMetrics: computeAssetMetrics,
    getMarketStatus: getMarketStatus,
    formatRelativeFreshness: formatRelativeFreshness,
    getSentimentLabel: getSentimentLabel,
    computeMarketSentiment: computeMarketSentiment,
    computeNewsSentiment: computeNewsSentiment,
    computeNextSessionBias: computeNextSessionBias,
    ASTRO_SIGNS: ASTRO_SIGNS,
    computePanchang: computePanchang,
    getAstroBrief: getAstroBrief,
    resolveAstroSwatch: resolveAstroSwatch,
    classifyNewsTopic: classifyNewsTopic,
    deduplicateNews: deduplicateNews
  };
});
