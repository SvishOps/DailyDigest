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

  function toFiniteNumber(val) {
    if (val === null || val === undefined || typeof val === 'boolean') return NaN;
    if (typeof val === 'string' && val.trim() === '') return NaN;
    var num = Number(val);
    return Number.isFinite(num) ? num : NaN;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHttpUrl(url) {
    var s = String(url == null ? '' : url).trim();
    return /^https?:\/\//i.test(s) ? s : '#';
  }

  function roundNum(n, decimals) {
    if (decimals === undefined) decimals = 2;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    var factor = Math.pow(10, decimals);
    return Math.round(n * factor) / factor;
  }

  function formatCurrencyValue(val, currency, decimals) {
    if (currency === undefined) currency = '$';
    var d = (typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= 20) ? decimals : 2;
    var num = toFiniteNumber(val);
    if (!Number.isFinite(num)) return currency + (0).toFixed(d);
    var locale = currency === '₹' ? 'en-IN' : 'en-US';
    return currency + num.toLocaleString(locale, {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  /**
   * Ensure sessionLow <= spotPrice <= sessionHigh so spot price
   * never falls outside its 24H/session range.
   */
  function clampSessionRange(spotPrice, sessionLow, sessionHigh) {
    var spot = toFiniteNumber(spotPrice);
    if (!Number.isFinite(spot)) {
      return { low: sessionLow ?? null, high: sessionHigh ?? null };
    }
    var rawLow = toFiniteNumber(sessionLow);
    var rawHigh = toFiniteNumber(sessionHigh);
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
   * Uses market VIX / implied volatility directly with tradingDays = 252
   * for equities/commodities, 365 for crypto.
   */
  function computeImpliedVol(opts) {
    var spotPrice = toFiniteNumber(opts && opts.spotPrice);
    var isCrypto = Boolean((opts && opts.isCrypto) || (opts && opts.tradingDays === 365));
    var rawDays = toFiniteNumber(opts && opts.tradingDays);
    var tradingDays = Number.isFinite(rawDays) && rawDays > 0 ? rawDays : (isCrypto ? 365 : 252);
    var defaultVix = isCrypto ? 55 : 18;
    var rawVix = toFiniteNumber(opts && opts.vix);
    var vix = Number.isFinite(rawVix) && rawVix > 0 ? rawVix : defaultVix;
    var currency = (opts && opts.currency) || '$';
    var rawDec = opts && opts.decimals;
    var decimals = (typeof rawDec === 'number' && Number.isInteger(rawDec) && rawDec >= 0 && rawDec <= 20) ? rawDec : 2;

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

    // 1-day ±1σ bounds
    var bear = Math.max(0, spotPrice * (1 - vol1dPct / 100));
    var base = spotPrice;
    var bull = spotPrice * (1 + vol1dPct / 100);

    return {
      vix: roundNum(vix, 2),
      tradingDays: tradingDays,
      vol1dPct: roundNum(vol1dPct, 2),
      vol1wPct: roundNum(vol1wPct, 2),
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
    var rawSpot = toFiniteNumber(opts && opts.spotPrice);
    var spotPrice = Number.isFinite(rawSpot) ? rawSpot : 0;
    var rawChg = toFiniteNumber(opts && opts.changePct);
    var changePct = Number.isFinite(rawChg) ? rawChg : 0;
    var rawVix = toFiniteNumber(opts && opts.vix);
    var vix = Number.isFinite(rawVix) && rawVix > 0 ? rawVix : (market === 'crypto' ? 55 : 18);
    var fearGreed = toFiniteNumber(opts && opts.fearGreed);
    var fgText = Number.isFinite(fearGreed) ? Math.round(fearGreed) + '/100' : 'neutral';
    var currency = (opts && opts.currency) || (market === 'india' ? '₹' : '$');
    var rawDec = opts && opts.decimals;
    var decimals = (typeof rawDec === 'number' && Number.isInteger(rawDec) && rawDec >= 0 && rawDec <= 20) ? rawDec : 2;
    var rawVol1d = toFiniteNumber(opts && opts.vol1dPct);
    var vol1dPct = Number.isFinite(rawVol1d) && rawVol1d > 0 ? rawVol1d : 1.1;
    var rawLow = toFiniteNumber(opts && opts.sessionLow);
    var low = Number.isFinite(rawLow) ? rawLow : spotPrice * 0.99;
    var rawHigh = toFiniteNumber(opts && opts.sessionHigh);
    var high = Number.isFinite(rawHigh) ? rawHigh : spotPrice * 1.01;
    var rawBear = toFiniteNumber(opts && opts.bear);
    var bear = Number.isFinite(rawBear) ? rawBear : spotPrice * (1 - vol1dPct / 100);
    var rawBull = toFiniteNumber(opts && opts.bull);
    var bull = Number.isFinite(rawBull) ? rawBull : spotPrice * (1 + vol1dPct / 100);

    var spotFmt = formatCurrencyValue(spotPrice, currency, decimals);
    var lowFmt = formatCurrencyValue(low, currency, decimals);
    var highFmt = formatCurrencyValue(high, currency, decimals);
    var bearFmt = formatCurrencyValue(bear, currency, decimals);
    var bullFmt = formatCurrencyValue(bull, currency, decimals);
    var bearPct = spotPrice > 0 ? ((bear - spotPrice) / spotPrice) * 100 : -vol1dPct;
    var bullPct = spotPrice > 0 ? ((bull - spotPrice) / spotPrice) * 100 : vol1dPct;
    var bearPctStr = (bearPct >= 0 ? '+' : '') + bearPct.toFixed(2) + '%';
    var bullPctStr = (bullPct >= 0 ? '+' : '') + bullPct.toFixed(2) + '%';
    var chgStr = (changePct >= 0 ? '+' : '') + changePct.toFixed(2) + '%';
    var volLabel = market === 'india' ? 'India VIX' : market === 'crypto' ? 'DVOL' : market === 'commodities' ? 'Implied Vol' : 'CBOE VIX';

    return [
      symbol + ' is trading at ' + spotFmt + ' (' + chgStr + '), with ' + volLabel + ' at ' + vix.toFixed(2) + ' pricing a ±' + vol1dPct.toFixed(2) + '% 1-day implied move.',
      'Sentiment gauge reads ' + fgText + ' as ' + symbol + ' holds inside its ' + lowFmt + ' – ' + highFmt + ' session range.',
      'Technical pivots sit at ' + bearFmt + ' (1σ ' + bearPctStr + ' support) and ' + bullFmt + ' (1σ ' + bullPctStr + ' resistance) around current ' + spotFmt + ' spot.'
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
   * Compute a normalized [-1, +1] macro & cross-asset directional signal
   * from each market's 6 live indicators (yields, DXY, crude, futures, etc.).
   * Positive = tailwind for the market, Negative = headwind.
   */
  function computeMacroSignal(market, cues) {
    if (!cues || typeof cues !== 'object') return 0;
    var weightsByMarket = {
      us: [
        ['futuresDelta', 0.30, 1.0, 1.5],
        ['tnxChangePct', 0.22, -1.0, 2.0],
        ['yield2yChangePct', 0.16, -1.0, 2.0],
        ['dxyChangePct', 0.14, -1.0, 0.8],
        ['brentChangePct', 0.12, -1.0, 2.5],
        ['goldChangePct', 0.06, -1.0, 1.8]
      ],
      india: [
        ['usSpyChangePct', 0.26, 1.0, 1.5],
        ['usdInrChangePct', 0.18, -1.0, 0.6],
        ['brentChangePct', 0.18, -1.0, 2.5],
        ['fiiNetCr', 0.14, 1.0, 2500.0],
        ['diiNetCr', 0.08, 1.0, 2500.0],
        ['tnxChangePct', 0.08, -1.0, 2.0],
        ['dxyChangePct', 0.05, -1.0, 0.8],
        ['goldChangePct', 0.03, -1.0, 1.8]
      ],
      crypto: [
        ['mcapChangePct', 0.32, 1.0, 4.0],
        ['qqqChangePct', 0.20, 1.0, 1.8],
        ['futuresDelta', 0.18, 1.0, 1.5],
        ['dxyChangePct', 0.16, -1.0, 0.8],
        ['tnxChangePct', 0.14, -1.0, 2.0]
      ],
      commodities: [
        ['dxyChangePct', 0.28, -1.0, 0.8],
        ['eurUsdChangePct', 0.16, 1.0, 0.8],
        ['futuresDelta', 0.20, 1.0, 1.5],
        ['hygChangePct', 0.14, 1.0, 1.0],
        ['usSpyChangePct', 0.12, 1.0, 1.5],
        ['vixChangePct', 0.10, -1.0, 8.0]
      ]
    };
    var defs = weightsByMarket[market];
    if (!defs) return 0;
    var weightedSum = 0;
    var totalW = 0;
    for (var i = 0; i < defs.length; i += 1) {
      var key = defs[i][0];
      var w = defs[i][1];
      var dir = defs[i][2];
      var scale = defs[i][3];
      var val = toFiniteNumber(cues[key]);
      if (!Number.isFinite(val)) continue;
      var norm = Math.max(-1, Math.min(1, (val / scale) * dir));
      weightedSum += norm * w;
      totalW += w;
    }
    if (totalW <= 0) return 0;
    return Math.max(-1, Math.min(1, weightedSum / totalW));
  }

  /**
   * Compute position inside the trailing 1-week range (5 trading days, 7 for crypto).
   * Returns { signal: [-1, +1], weekLow, weekHigh } or null when candles are insufficient.
   */
  function computeWeeklyRangeSignal(spotPrice, candles, isCrypto) {
    if (!Array.isArray(candles) || candles.length < 3) return null;
    var lookback = isCrypto ? 7 : 5;
    var slice = candles.slice(-lookback);
    var wLow = Infinity;
    var wHigh = -Infinity;
    for (var i = 0; i < slice.length; i += 1) {
      var c = slice[i];
      if (!c) continue;
      var lo = toFiniteNumber(c.low);
      var hi = toFiniteNumber(c.high);
      if (Number.isFinite(lo) && lo < wLow) wLow = lo;
      if (Number.isFinite(hi) && hi > wHigh) wHigh = hi;
    }
    var sp = toFiniteNumber(spotPrice);
    if (!Number.isFinite(sp) || !Number.isFinite(wLow) || !Number.isFinite(wHigh) || wHigh <= wLow) return null;
    var sig = Math.max(-1, Math.min(1, ((sp - wLow) / (wHigh - wLow) - 0.5) * 2));
    return { signal: roundNum(sig, 2), weekLow: wLow, weekHigh: wHigh };
  }

  /**
   * Lightweight OHLC candlestick & trend pattern detector.
   * Returns { signal: [-1, +1], label: string }.
   */
  function computePatternSignal(candles) {
    if (!Array.isArray(candles) || candles.length < 2) return { signal: 0, label: '' };
    var c0 = candles[candles.length - 1];
    var c1 = candles[candles.length - 2];
    if (!c0 || !c1) return { signal: 0, label: '' };

    var o0 = toFiniteNumber(c0.open), h0 = toFiniteNumber(c0.high), l0 = toFiniteNumber(c0.low), cl0 = toFiniteNumber(c0.close);
    var o1 = toFiniteNumber(c1.open), h1 = toFiniteNumber(c1.high), l1 = toFiniteNumber(c1.low), cl1 = toFiniteNumber(c1.close);
    if (![o0, h0, l0, cl0, o1, h1, l1, cl1].every(Number.isFinite)) return { signal: 0, label: '' };

    var body0 = Math.abs(cl0 - o0);
    var range0 = Math.max(1e-9, h0 - l0);
    var upperWick0 = h0 - Math.max(o0, cl0);
    var lowerWick0 = Math.min(o0, cl0) - l0;
    var isBull0 = cl0 > o0;
    var isBear0 = cl0 < o0;
    var isBull1 = cl1 > o1;
    var isBear1 = cl1 < o1;

    // 1. Engulfing patterns
    if (isBull0 && isBear1 && cl0 >= o1 && o0 <= cl1 && body0 > Math.abs(cl1 - o1)) {
      return { signal: 0.8, label: 'Bullish Engulfing' };
    }
    if (isBear0 && isBull1 && cl0 <= o1 && o0 >= cl1 && body0 > Math.abs(cl1 - o1)) {
      return { signal: -0.8, label: 'Bearish Engulfing' };
    }

    // 2. Hammer / Shooting Star
    if (lowerWick0 >= body0 * 2 && upperWick0 <= body0 * 0.6 && body0 > range0 * 0.08) {
      return { signal: 0.55, label: 'Hammer' };
    }
    if (upperWick0 >= body0 * 2 && lowerWick0 <= body0 * 0.6 && body0 > range0 * 0.08) {
      return { signal: -0.55, label: 'Shooting Star' };
    }

    // 3. 3-candle structure: Higher Highs/Lows vs Lower Highs/Lows
    if (candles.length >= 3) {
      var c2 = candles[candles.length - 3];
      var h2 = c2 && toFiniteNumber(c2.high);
      var l2 = c2 && toFiniteNumber(c2.low);
      var o2 = c2 && toFiniteNumber(c2.open);
      var cl2 = c2 && toFiniteNumber(c2.close);
      if (Number.isFinite(h2) && Number.isFinite(l2)) {
        if (h0 > h1 && h1 > h2 && l0 > l1 && l1 > l2) return { signal: 0.6, label: 'Higher Highs' };
        if (h0 < h1 && h1 < h2 && l0 < l1 && l1 < l2) return { signal: -0.6, label: 'Lower Lows' };
      }
      if (Number.isFinite(o2) && Number.isFinite(cl2)) {
        if (cl0 > o0 && cl1 > o1 && cl2 > o2) return { signal: 0.45, label: '3-Day Uptrend' };
        if (cl0 < o0 && cl1 < o1 && cl2 < o2) return { signal: -0.45, label: '3-Day Downtrend' };
      }
    }

    // 4. Doji / tight consolidation
    if (body0 <= range0 * 0.12) return { signal: 0, label: 'Doji' };
    return { signal: 0, label: '' };
  }

  /**
   * Calibrated softmax probability scoring across Bullish / Flat / Bearish.
   * Integrates momentum, intraday range, 1W range, candle pattern, Fear & Greed,
   * Session/Macro drivers, Macro & Cross-Asset indicators (cues), and VIX damping.
   * Clamps each state to [15, 80] and guarantees integer sum === 100.
   */
  function computeRegimeProbabilities(opts) {
    var market = (opts && opts.market) || 'us';
    var isCrypto = Boolean((opts && opts.isCrypto) || market === 'crypto');
    var spotPrice = toFiniteNumber(opts && opts.spotPrice);
    var rawChg = toFiniteNumber(opts && opts.changePct);
    var changePct = Number.isFinite(rawChg) ? rawChg : 0;
    var rawVol1d = toFiniteNumber(opts && opts.vol1dPct);
    var vol1dPct = Math.max(0.5, Number.isFinite(rawVol1d) && rawVol1d > 0 ? rawVol1d : 1.1);
    var low = toFiniteNumber(opts && opts.sessionLow);
    var high = toFiniteNumber(opts && opts.sessionHigh);
    var rawFg = (opts && opts.fgScore !== undefined) ? opts.fgScore : (opts && opts.fearGreed);
    var fearGreed = toFiniteNumber(rawFg);
    var rawVix = toFiniteNumber(opts && opts.vix);
    var rawExtChg = toFiniteNumber(opts && opts.extChangePct);
    var extLabel = (opts && typeof opts.extLabel === 'string' && opts.extLabel.trim()) ? opts.extLabel.trim() : null;
    var hasExt = Number.isFinite(rawExtChg);
    var extSignal = hasExt ? Math.max(-2.5, Math.min(2.5, rawExtChg / vol1dPct)) : null;
    var candles = opts && Array.isArray(opts.candles) ? opts.candles : null;

    var momRaw = changePct / vol1dPct;
    var momSignal = Math.max(-2.5, Math.min(2.5, momRaw));
    var rangeSignal = (Number.isFinite(spotPrice) && Number.isFinite(low) && Number.isFinite(high) && high > low)
      ? ((spotPrice - low) / (high - low) - 0.5) * 2
      : 0;
    var weekInfo = candles ? computeWeeklyRangeSignal(spotPrice, candles, isCrypto) : null;
    var weekSignal = weekInfo ? weekInfo.signal : null;
    var patternInfo = candles ? computePatternSignal(candles) : { signal: 0, label: '' };
    var fgSignal = Number.isFinite(fearGreed)
      ? Math.max(-1, Math.min(1, (fearGreed - 50) / 50))
      : 0;
    var combinedNews = [];
    if (Array.isArray(opts && opts.news)) combinedNews = combinedNews.concat(opts.news);
    if (Array.isArray(opts && opts.drivers)) combinedNews = combinedNews.concat(opts.drivers);
    var rawNewsSig = (opts && typeof opts.newsSignal === 'number' && Number.isFinite(opts.newsSignal))
      ? Math.max(-1, Math.min(1, opts.newsSignal))
      : computeNewsSentiment(combinedNews);
    var hasMacro = Boolean(opts && opts.cues && typeof opts.cues === 'object');
    var macroSignal = (opts && typeof opts.macroSignal === 'number' && Number.isFinite(opts.macroSignal))
      ? Math.max(-1, Math.min(1, opts.macroSignal))
      : (hasMacro ? computeMacroSignal(market, opts.cues) : 0);

    // Multi-timeframe technical trend & momentum signal (EMA 9/20/50 + RSI14 + MACD)
    var techSuite = candles ? computeTechnicalSuite(candles) : null;
    var techSignal = null;
    if (techSuite) {
      var alignScore = 0;
      if (techSuite.trendRegime === 'BULLISH ALIGNED') alignScore = 1.0;
      else if (techSuite.trendRegime === 'UPWARD BIAS') alignScore = 0.45;
      else if (techSuite.trendRegime === 'BEARISH ALIGNED') alignScore = -1.0;
      else if (techSuite.trendRegime === 'DOWNWARD BIAS') alignScore = -0.45;
      var rsiScore = Math.max(-1, Math.min(1, (techSuite.rsi14 - 50) / 25));
      var macdScore = techSuite.macdHist > 0 ? 0.45 : (techSuite.macdHist < 0 ? -0.45 : 0);
      techSignal = Math.max(-1, Math.min(1, alignScore * 0.55 + rsiScore * 0.25 + macdScore * 0.20));
    }

    // Statistically calibrated weights from 2Y walk-forward backtest
    // (scripts/backtest.mjs, n=3,787 samples, 60/40 chronological split):
    //   macro (+0.1733 raw, 60.7% share) dominates next-day direction;
    //   1W range (-0.0723) shows mild short-term mean reversion;
    //   CLV (+0.0135), tech EMA9/20/50 (+0.0068), mom (+0.0045) are small positive;
    //   candlestick patterns (-0.0150) are slight mean reversion.
    //   Long 1-2Y candles are NOT weighted heavily here.
    //   Non-backtestable real-time inputs (Pre-Mkt/After-Hrs, news, F&G) are kept modest.
    var active = [
      [momSignal, 0.04],
      [rangeSignal, 0.08],
      [fgSignal, 0.05]
    ];
    if (hasMacro) active.push([macroSignal, 0.52]);
    if (techSignal !== null) active.push([techSignal, 0.05]);
    if (extSignal !== null) active.push([extSignal, 0.14]);
    if (weekSignal !== null) active.push([-weekSignal, 0.16]);
    if (rawNewsSig !== 0) active.push([rawNewsSig, 0.06]);
    if (patternInfo.signal !== 0) active.push([-patternInfo.signal, 0.04]);

    var wSum = 0;
    var totalW = 0;
    for (var wi = 0; wi < active.length; wi += 1) {
      wSum += active[wi][0] * active[wi][1];
      totalW += active[wi][1];
    }
    var dirScore = totalW > 0 ? (wSum / totalW) : 0;

    // Backtest-calibrated flat intercept (-0.45 vs old +0.45 which over-predicted Flat
    // and hurt Brier score: 0.7277 -> 0.6481 out-of-sample) + mild VIX adjustment.
    var baseVix = market === 'india' ? 16.5 : (market === 'crypto' ? 55 : 18);
    var vixRatio = (Number.isFinite(rawVix) && rawVix > 0) ? (rawVix - baseVix) / baseVix : 0;
    var vixDamp = Math.max(-0.20, Math.min(0.30, vixRatio * 0.25));

    var bullLogit = 0.85 * dirScore + 0.06;
    var bearLogit = -0.85 * dirScore - 0.06;
    var flatLogit = -0.45 + vixDamp - 0.35 * Math.abs(dirScore);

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
    var patNote = patternInfo.label ? ', ' + patternInfo.label : '';
    var wkNote = weekSignal !== null ? ', 1W pos ' + Math.round((weekSignal + 1) * 50) + '%' : '';
    var macroNote = hasMacro ? ', macro ' + (macroSignal >= 0 ? '+' : '') + macroSignal.toFixed(2) : '';
    var newsNote = rawNewsSig !== 0 ? ', drivers ' + (rawNewsSig >= 0 ? '+' : '') + rawNewsSig.toFixed(2) : '';
    var vixNote = (Number.isFinite(rawVix) && rawVix > 0) ? ', VIX ' + rawVix.toFixed(1) : '';
    var extNote = hasExt ? ', ' + (extLabel || 'Ext') + ' ' + (rawExtChg >= 0 ? '+' : '') + rawExtChg.toFixed(2) + '%' : '';
    var fgNote = Number.isFinite(fearGreed) ? ', F&G ' + Math.round(fearGreed) + '/100' : '';
    var rangeNote = rangeSignal > 0.25 ? 'upper-range' : rangeSignal < -0.25 ? 'lower-range' : 'mid-range';
    var driverLine = 'Move ' + chgLabel + ' (' + momRaw.toFixed(1) + 'σ)' + extNote + ', ' + rangeNote + wkNote + patNote + macroNote + newsNote + vixNote + fgNote + '.';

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
      driverLine: driverLine,
      macroSignal: roundNum(macroSignal, 2),
      extSignal: hasExt ? roundNum(extSignal, 2) : null,
      extLabel: hasExt ? (extLabel || 'Ext') : null,
      newsSignal: roundNum(rawNewsSig, 2),
      patternLabel: patternInfo.label,
      weekSignal: weekSignal,
      dirScore: roundNum(dirScore, 3)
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
      market: opts && opts.market,
      isCrypto: isCrypto,
      spotPrice: spotPrice,
      changePct: changePct,
      vol1dPct: vol ? vol.vol1dPct : 1.1,
      vix: vol ? vol.vix : (opts && opts.vix),
      sessionLow: clamped.low,
      sessionHigh: clamped.high,
      candles: opts && opts.candles,
      fearGreed: opts && opts.fearGreed,
      cues: opts && opts.cues,
      extChangePct: opts && opts.extChangePct,
      extLabel: opts && opts.extLabel,
      newsSignal: opts && opts.newsSignal,
      news: opts && opts.news,
      drivers: opts && opts.drivers
    });
    var regimeType = probs.primaryRegime;

    // Tilt Bear / Base / Bull price targets using the combined directional score
    // so expected % moves reflect momentum, macro, 1W/intraday range, patterns, F&G, VIX, and drivers.
    if (vol && Number.isFinite(probs.dirScore)) {
      var driftRatio = Math.max(-0.55, Math.min(0.55, probs.dirScore * 0.45));
      var driftPct = driftRatio * vol.vol1dPct;
      var tiltedBase = Math.max(0, spotPrice * (1 + driftPct / 100));
      var tiltedBear = Math.max(0, tiltedBase * (1 - vol.vol1dPct / 100));
      var tiltedBull = tiltedBase * (1 + vol.vol1dPct / 100);
      vol.driftPct = roundNum(driftPct, 2);
      vol.bear = roundNum(tiltedBear, decimals);
      vol.base = roundNum(tiltedBase, decimals);
      vol.bull = roundNum(tiltedBull, decimals);
      vol.bearStr = formatCurrencyValue(vol.bear, currency, decimals);
      vol.baseStr = formatCurrencyValue(vol.base, currency, decimals);
      vol.bullStr = formatCurrencyValue(vol.bull, currency, decimals);
    }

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
    var ref = now instanceof Date ? now : (now ? new Date(now) : new Date());
    if (Number.isNaN(ref.getTime())) {
      return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    }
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
    if (isoTimestamp === null || isoTimestamp === undefined || isoTimestamp === '') return 'Cached fallback';
    var ts = typeof isoTimestamp === 'number' ? isoTimestamp : Date.parse(isoTimestamp);
    if (!Number.isFinite(ts)) return 'Cached fallback';
    var refNow = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
    var diffSec = Math.max(0, Math.floor((refNow - ts) / 1000));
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
  var US_TOPIC_RE = /\b(u\.s\.|us|united states|america|american|wall street|fed|federal reserve|fomc|powell|treasury|white house|congress|senate|nasdaq|s&p 500|dow jones|nyse|washington|pentagon|dollar|cpi|pce|sec|nvidia|apple|microsoft|alphabet|amazon|tesla|meta)\b/i;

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
    var parsed = toFiniteNumber(score);
    var s = Math.max(0, Math.min(100, Math.round(Number.isFinite(parsed) ? parsed : 50)));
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

  function formatDriverDeltaValue(num, maxDec) {
    var dec = Math.min(2, Math.max(0, maxDec));
    var fixed = num.toFixed(dec);
    return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  /**
   * Extract the most relevant numeric change/increase mentioned in a driver headline/summary.
   * Returns { label, detail, direction, value } or null if no clear change is mentioned.
   */
  function extractDriverDelta(text) {
    if (!text) return null;
    var s = String(text).replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return null;

    var decCount = function (str) {
      var idx = str.indexOf('.');
      return idx === -1 ? 0 : str.length - idx - 1;
    };

    // 1. "to Y% from X%" or "from X% to Y%"
    var mToFrom = s.match(/\b(?:climbed|rose|risen|increased|jumped|surged|edged up|moved up|fell|dropped|slipped|declined|decreased|edged down|moved down|changed|to)?\s*to\s+(\d+(?:\.\d+)?)\s*%\s+from\s+(\d+(?:\.\d+)?)\s*%/i);
    if (mToFrom) {
      var toVal = parseFloat(mToFrom[1]);
      var fromVal = parseFloat(mToFrom[2]);
      if (Number.isFinite(toVal) && Number.isFinite(fromVal)) {
        var diff = toVal - fromVal;
        var dec = Math.max(decCount(mToFrom[1]), decCount(mToFrom[2]), 1);
        var sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
        return {
          value: roundNum(diff, dec),
          label: sign + formatDriverDeltaValue(Math.abs(diff), dec) + '%',
          detail: mToFrom[2] + '% → ' + mToFrom[1] + '%',
          direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
        };
      }
    }

    var mFromTo = s.match(/\bfrom\s+(\d+(?:\.\d+)?)\s*%\s+to\s+(\d+(?:\.\d+)?)\s*%/i);
    if (mFromTo) {
      var fVal = parseFloat(mFromTo[1]);
      var tVal = parseFloat(mFromTo[2]);
      if (Number.isFinite(fVal) && Number.isFinite(tVal)) {
        var d2 = tVal - fVal;
        var dec2 = Math.max(decCount(mFromTo[1]), decCount(mFromTo[2]), 1);
        var s2 = d2 > 0 ? '+' : d2 < 0 ? '-' : '';
        return {
          value: roundNum(d2, dec2),
          label: s2 + formatDriverDeltaValue(Math.abs(d2), dec2) + '%',
          detail: mFromTo[1] + '% → ' + mFromTo[2] + '%',
          direction: d2 > 0 ? 'up' : d2 < 0 ? 'down' : 'flat'
        };
      }
    }

    // 2. Explicit directional % move (increase / decrease)
    var upRe = /\b(?:up|rose|risen|gained?|gains?\s+of|rallied|climbed|jumped|surged|soared|added|higher\s+by|increased|advanced)\s+(?:by\s+|about\s+|nearly\s+|over\s+|more\s+than\s+|up\s+to\s+)?(\d+(?:\.\d+)?)\s*%/i;
    var downRe = /\b(?:down|fell|fallen|dropped|slipped|slid|declined|lost|shed|tumbled|plunged|off|lower\s+by|decreased|retreated)\s+(?:by\s+|about\s+|nearly\s+|over\s+|more\s+than\s+|up\s+to\s+)?(\d+(?:\.\d+)?)\s*%/i;
    var mUp = upRe.exec(s);
    var mDown = downRe.exec(s);
    if (mUp && (!mDown || mUp.index <= mDown.index)) {
      var uv = parseFloat(mUp[1]);
      if (Number.isFinite(uv)) {
        var uDec = decCount(mUp[1]);
        return {
          value: uv,
          label: '+' + formatDriverDeltaValue(uv, uDec) + '%',
          detail: '',
          direction: 'up'
        };
      }
    }
    if (mDown) {
      var dv = parseFloat(mDown[1]);
      if (Number.isFinite(dv)) {
        var dDec = decCount(mDown[1]);
        return {
          value: -dv,
          label: '-' + formatDriverDeltaValue(dv, dDec) + '%',
          detail: '',
          direction: 'down'
        };
      }
    }

    // 3. Explicit signed % (e.g., +2.4%, -1.5%)
    var mSigned = s.match(/(^|[\s(])([+-]\d+(?:\.\d+)?)\s*%/);
    if (mSigned) {
      var sv = parseFloat(mSigned[2]);
      if (Number.isFinite(sv)) {
        var sDec = decCount(mSigned[2].replace(/^[+-]/, ''));
        return {
          value: sv,
          label: (sv > 0 ? '+' : sv < 0 ? '-' : '') + formatDriverDeltaValue(Math.abs(sv), sDec) + '%',
          detail: '',
          direction: sv > 0 ? 'up' : sv < 0 ? 'down' : 'flat'
        };
      }
    }

    // 4. Basis points move (e.g., "cut rates by 25 bps", "hiked 50 basis points")
    var mBps = s.match(/\b(hike[sd]?|raised?|increased?|up|rose|cut|lowered?|decreased?|down|fell)\b(?:\s+[\w'-]+){0,3}\s+(?:by\s+)?(\d{1,3})\s*(?:bps|basis points)\b/i)
      || s.match(/\b(?:by\s+)?(\d{1,3})\s*(?:bps|basis points)\b/i);
    if (mBps) {
      var hasVerb = mBps.length === 3;
      var bps = parseInt(hasVerb ? mBps[2] : mBps[1], 10);
      var verb = hasVerb ? (mBps[1] || '').toLowerCase() : '';
      var isDown = /^(cut|lowered?|decreased?|down|fell)$/.test(verb);
      if (Number.isFinite(bps) && bps > 0) {
        return {
          value: isDown ? -bps : bps,
          label: (isDown ? '-' : '+') + bps + ' bps',
          detail: '',
          direction: isDown ? 'down' : 'up'
        };
      }
    }

    return null;
  }

  /**
   * Compute Wall Street technical & volatility suite from OHLC candles.
   * Returns EMA 9/20/50, RSI(14), MACD(12,26,9) hist, ATR(14), CLV%,
   * 20D range expansion ratio, Value Area (POC/VAH/VAL), and trend alignment.
   */
  function computeTechnicalSuite(candles) {
    if (!Array.isArray(candles) || candles.length < 5) {
      return null;
    }
    var valid = candles.filter(function (c) {
      return c && typeof c.close === 'number' && Number.isFinite(c.close) && c.close > 0;
    });
    if (valid.length < 5) return null;

    var closes = valid.map(function (c) { return c.close; });
    var n = closes.length;
    var last = valid[n - 1];
    var prev = valid[n - 2];

    function calcEma(arr, period) {
      if (!arr.length) return null;
      var k = 2 / (period + 1);
      var ema = arr[0];
      for (var i = 1; i < arr.length; i += 1) {
        ema = arr[i] * k + ema * (1 - k);
      }
      return ema;
    }

    function calcEmaSeries(arr, period) {
      var k = 2 / (period + 1);
      var out = [arr[0]];
      for (var i = 1; i < arr.length; i += 1) {
        out.push(arr[i] * k + out[i - 1] * (1 - k));
      }
      return out;
    }

    var ema9 = calcEma(closes, 9);
    var ema20 = calcEma(closes, 20);
    var ema50 = calcEma(closes, 50);

    // RSI(14)
    var rsiPeriod = Math.min(14, n - 1);
    var gains = 0;
    var losses = 0;
    for (var r = n - rsiPeriod; r < n; r += 1) {
      var diff = closes[r] - closes[r - 1];
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }
    var avgGain = gains / rsiPeriod;
    var avgLoss = losses / rsiPeriod;
    var rsi14 = avgLoss === 0 ? (avgGain > 0 ? 100 : 50) : 100 - (100 / (1 + avgGain / avgLoss));

    // MACD(12,26,9)
    var ema12Arr = calcEmaSeries(closes, 12);
    var ema26Arr = calcEmaSeries(closes, 26);
    var macdLine = ema12Arr.map(function (v, idx) { return v - ema26Arr[idx]; });
    var signalArr = calcEmaSeries(macdLine, 9);
    var macdHist = macdLine[n - 1] - signalArr[n - 1];

    // ATR(14) & 20D range expansion (RVOL/Range proxy)
    var trs = [];
    for (var t = 1; t < n; t += 1) {
      var hi = typeof valid[t].high === 'number' ? valid[t].high : valid[t].close;
      var lo = typeof valid[t].low === 'number' ? valid[t].low : valid[t].close;
      var pc = valid[t - 1].close;
      trs.push(Math.max(hi - lo, Math.abs(hi - pc), Math.abs(lo - pc)));
    }
    var atrSlice = trs.slice(-Math.min(14, trs.length));
    var atr14 = atrSlice.length ? atrSlice.reduce(function (a, b) { return a + b; }, 0) / atrSlice.length : 0;
    var atrPct = last.close > 0 ? (atr14 / last.close) * 100 : 0;

    var tr20 = trs.slice(-Math.min(20, trs.length));
    var avgTr20 = tr20.length ? tr20.reduce(function (a, b) { return a + b; }, 0) / tr20.length : 1;
    var latestTr = trs.length ? trs[trs.length - 1] : avgTr20;
    var rangeExpansion = avgTr20 > 0 ? latestTr / avgTr20 : 1;

    // Closing Location Value (CLV): 0% at day low, 100% at day high
    var dHi = typeof last.high === 'number' ? last.high : last.close;
    var dLo = typeof last.low === 'number' ? last.low : last.close;
    var clv = (dHi > dLo) ? ((last.close - dLo) / (dHi - dLo)) * 100 : 50;

    // Price Profile (POC / VAH / VAL) over last 30 sessions
    var profSlice = valid.slice(-Math.min(30, n));
    var minP = Infinity;
    var maxP = -Infinity;
    profSlice.forEach(function (c) {
      var lo = typeof c.low === 'number' ? c.low : c.close;
      var hi = typeof c.high === 'number' ? c.high : c.close;
      if (lo < minP) minP = lo;
      if (hi > maxP) maxP = hi;
    });
    var poc = last.close;
    var val = minP;
    var vah = maxP;
    if (maxP > minP) {
      var bins = 12;
      var step = (maxP - minP) / bins;
      var counts = new Array(bins).fill(0);
      profSlice.forEach(function (c) {
        var idx = Math.min(bins - 1, Math.max(0, Math.floor((c.close - minP) / step)));
        counts[idx] += 1;
      });
      var maxBin = 0;
      for (var b = 1; b < bins; b += 1) {
        if (counts[b] > counts[maxBin]) maxBin = b;
      }
      poc = minP + (maxBin + 0.5) * step;
      val = Math.max(minP, poc - 2 * step);
      vah = Math.min(maxP, poc + 2 * step);
    }

    var trendRegime = 'MEAN REVERTING';
    if (last.close > ema9 && ema9 > ema20 && ema20 > ema50) {
      trendRegime = 'BULLISH ALIGNED';
    } else if (last.close < ema9 && ema9 < ema20 && ema20 < ema50) {
      trendRegime = 'BEARISH ALIGNED';
    } else if (last.close > ema20) {
      trendRegime = 'UPWARD BIAS';
    } else if (last.close < ema20) {
      trendRegime = 'DOWNWARD BIAS';
    }

    var distToPocAtr = atr14 > 0 ? (last.close - poc) / atr14 : 0;

    return {
      price: roundNum(last.close, 2),
      prevClose: roundNum(prev.close, 2),
      ema9: roundNum(ema9, 2),
      ema20: roundNum(ema20, 2),
      ema50: roundNum(ema50, 2),
      rsi14: roundNum(rsi14, 1),
      macdHist: roundNum(macdHist, 3),
      atr14: roundNum(atr14, 2),
      atrPct: roundNum(atrPct, 2),
      clv: roundNum(clv, 1),
      rangeExpansion: roundNum(rangeExpansion, 2),
      poc: roundNum(poc, 2),
      vah: roundNum(vah, 2),
      val: roundNum(val, 2),
      distToPocAtr: roundNum(distToPocAtr, 2),
      trendRegime: trendRegime
    };
  }

  /**
   * Compute rolling N-day Pearson correlation matrix from named candle arrays.
   */
  function computeCrossAssetCorrelations(seriesMap, windowDays) {
    var win = typeof windowDays === 'number' && windowDays >= 10 ? windowDays : 30;
    var keys = Object.keys(seriesMap || {}).filter(function (k) {
      return Array.isArray(seriesMap[k]) && seriesMap[k].length >= 12;
    });
    var returnsByKey = {};
    keys.forEach(function (k) {
      var arr = seriesMap[k];
      var rets = [];
      for (var i = 1; i < arr.length; i += 1) {
        var c0 = arr[i - 1] && arr[i - 1].close;
        var c1 = arr[i] && arr[i].close;
        if (typeof c0 === 'number' && typeof c1 === 'number' && c0 > 0) {
          rets.push((c1 - c0) / c0);
        }
      }
      returnsByKey[k] = rets.slice(-win);
    });

    function pearson(a, b) {
      var len = Math.min(a.length, b.length);
      if (len < 8) return null;
      var ax = a.slice(-len);
      var bx = b.slice(-len);
      var ma = ax.reduce(function (s, v) { return s + v; }, 0) / len;
      var mb = bx.reduce(function (s, v) { return s + v; }, 0) / len;
      var num = 0;
      var da = 0;
      var db = 0;
      for (var i = 0; i < len; i += 1) {
        var xa = ax[i] - ma;
        var xb = bx[i] - mb;
        num += xa * xb;
        da += xa * xa;
        db += xb * xb;
      }
      var denom = Math.sqrt(da * db);
      return denom > 0 ? roundNum(num / denom, 2) : 0;
    }

    var matrix = {};
    keys.forEach(function (k1) {
      matrix[k1] = {};
      keys.forEach(function (k2) {
        matrix[k1][k2] = k1 === k2 ? 1.0 : pearson(returnsByKey[k1], returnsByKey[k2]);
      });
    });

    return { keys: keys, matrix: matrix, windowDays: win };
  }

  /**
   * Compute synodic lunar phase & volatility clustering window.
   */
  function computeLunarCycle(dateInput) {
    var d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var synodicMonth = 29.53058867;
    var refNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
    var daysSince = (d.getTime() - refNewMoon) / 86400000;
    var age = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth;
    var phaseRatio = age / synodicMonth;
    var illumination = roundNum((1 - Math.cos(2 * Math.PI * phaseRatio)) * 50, 1);

    var phaseName = 'Waxing Crescent';
    if (age < 1.8 || age > 27.7) phaseName = 'New Moon';
    else if (age < 6.4) phaseName = 'Waxing Crescent';
    else if (age < 8.4) phaseName = 'First Quarter';
    else if (age < 13.0) phaseName = 'Waxing Gibbous';
    else if (age < 16.5) phaseName = 'Full Moon';
    else if (age < 21.1) phaseName = 'Waning Gibbous';
    else if (age < 23.1) phaseName = 'Last Quarter';
    else phaseName = 'Waning Crescent';

    var volWindow = (age < 2.2 || age > 27.3)
      ? 'New Moon Volatility Cluster'
      : ((age > 12.8 && age < 16.8) ? 'Full Moon Inflection Window' : 'Mid-Cycle Dispersion');

    return {
      ageDays: roundNum(age, 1),
      illuminationPct: illumination,
      phaseName: phaseName,
      volWindow: volWindow
    };
  }

  /**
   * 5-day volatility-expansion forecast (out-of-sample validated in scripts/backtest.mjs:
   * Brier 0.2159 vs 0.2173 naive prior, 68.0% accuracy using VIX/VIX3M, VVIX, MOVE, |mom|).
   */
  function computeVolRegimeForecast(opts) {
    var vix = toFiniteNumber(opts && opts.vix);
    var vix3m = toFiniteNumber(opts && opts.vix3m);
    var vvix = toFiniteNumber(opts && opts.vvix);
    var move = toFiniteNumber(opts && opts.move);
    var absMom = Math.abs(toFiniteNumber(opts && opts.momSigma));
    if (!Number.isFinite(absMom)) absMom = 0;

    var vixRatio = Number.isFinite(vix) && vix > 0 ? Math.max(-0.5, Math.min(1.5, (vix - 18) / 18)) : 0;
    var vixTerm = (Number.isFinite(vix) && Number.isFinite(vix3m) && vix3m > 0)
      ? Math.max(-1.5, Math.min(1.5, ((vix / vix3m) - 0.90) / 0.15))
      : 0;
    var vvixZ = Number.isFinite(vvix) && vvix > 0 ? Math.max(-1.5, Math.min(1.5, (vvix - 92) / 20)) : 0;
    var moveZ = Number.isFinite(move) && move > 0 ? Math.max(-1.5, Math.min(1.5, (move - 100) / 25)) : 0;
    var momClamped = Math.max(0, Math.min(2.5, absMom));

    // Fitted weights from 2Y walk-forward backtest (train log-odds intercept ≈ -0.70 -> ~33% base rate)
    var z = -0.70 + 0.0177 * vixRatio + 0.1543 * vixTerm + 0.3457 * vvixZ - 0.0988 * moveZ + 0.1417 * momClamped;
    var probHighVol = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
    var pct = Math.round(probHighVol * 100);
    var label = pct >= 55 ? 'EXPANDING VOL' : (pct <= 35 ? 'CALM / COMPRESSED' : 'NORMAL VOL');
    return {
      probHighVolPct: pct,
      label: label,
      vixTermRatio: (Number.isFinite(vix) && Number.isFinite(vix3m) && vix3m > 0) ? roundNum(vix / vix3m, 2) : null
    };
  }

  return {
    escapeHtml: escapeHtml,
    safeHttpUrl: safeHttpUrl,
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
    computeMacroSignal: computeMacroSignal,
    computeWeeklyRangeSignal: computeWeeklyRangeSignal,
    computePatternSignal: computePatternSignal,
    computeTechnicalSuite: computeTechnicalSuite,
    computeCrossAssetCorrelations: computeCrossAssetCorrelations,
    computeLunarCycle: computeLunarCycle,
    computeVolRegimeForecast: computeVolRegimeForecast,
    ASTRO_SIGNS: ASTRO_SIGNS,
    computePanchang: computePanchang,
    getAstroBrief: getAstroBrief,
    resolveAstroSwatch: resolveAstroSwatch,
    classifyNewsTopic: classifyNewsTopic,
    deduplicateNews: deduplicateNews,
    extractDriverDelta: extractDriverDelta
  };
});
