/**
 * DailyDigest Quantitative Calculation Engine v2.0.0 (shared/metrics.js)
 * Pure, deterministic, zero-dependency UMD module conforming to QUANT_ENGINE_SPEC.md.
 * Used identically by Node.js scripts (fetch-data.mjs, backtest.mjs, tests)
 * and browser clients (index.html & cards/card-app.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DailyDigestMetrics = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ENGINE_VERSION = '2.0.0';

  // =========================================================================
  // 0. CORE GUARDS, SANITIZERS & FORMATTING HELPERS
  // =========================================================================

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
    if (!Number.isFinite(num)) return '—';
    var locale = currency === '₹' ? 'en-IN' : 'en-US';
    return currency + num.toLocaleString(locale, {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function annualizationForClass(assetClass) {
    return assetClass === 'crypto_spot' || assetClass === 'crypto' ? 365 : 252;
  }

  function weeklyHorizonForClass(assetClass) {
    return annualizationForClass(assetClass) === 365 ? 7 : 5;
  }

  function getCandleDate(c) {
    if (!c || typeof c !== 'object') return null;
    if (typeof c.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(c.date)) return c.date.slice(0, 10);
    if (typeof c.time === 'string' && /^\d{4}-\d{2}-\d{2}/.test(c.time)) return c.time.slice(0, 10);
    return null;
  }

  function getCandleClose(c, preferAdjusted) {
    if (!c || typeof c !== 'object') return NaN;
    if (preferAdjusted !== false) {
      var adj = toFiniteNumber(c.adjClose);
      if (Number.isFinite(adj) && adj > 0) return adj;
    }
    var cl = toFiniteNumber(c.close);
    return Number.isFinite(cl) && cl > 0 ? cl : NaN;
  }

  // =========================================================================
  // 1. BASIC STATISTICS, ROBUST Z-SCORES, UNITS & DATA HYGIENE
  // =========================================================================

  function mean(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    var sum = 0;
    var n = 0;
    for (var i = 0; i < arr.length; i += 1) {
      var v = toFiniteNumber(arr[i]);
      if (Number.isFinite(v)) { sum += v; n += 1; }
    }
    return n > 0 ? sum / n : null;
  }

  function variance(arr, ddof) {
    var d = ddof === undefined ? 1 : ddof;
    if (!Array.isArray(arr)) return null;
    var vals = [];
    for (var i = 0; i < arr.length; i += 1) {
      var v = toFiniteNumber(arr[i]);
      if (Number.isFinite(v)) vals.push(v);
    }
    if (vals.length <= d) return null;
    var m = mean(vals);
    var s = 0;
    for (var j = 0; j < vals.length; j += 1) s += (vals[j] - m) * (vals[j] - m);
    return s / (vals.length - d);
  }

  function stdDev(arr, ddof) {
    var v = variance(arr, ddof);
    return v === null ? null : Math.sqrt(Math.max(0, v));
  }

  function median(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    var vals = [];
    for (var i = 0; i < arr.length; i += 1) {
      var v = toFiniteNumber(arr[i]);
      if (Number.isFinite(v)) vals.push(v);
    }
    if (!vals.length) return null;
    vals.sort(function (a, b) { return a - b; });
    var mid = Math.floor(vals.length / 2);
    return vals.length % 2 === 1 ? vals[mid] : 0.5 * (vals[mid - 1] + vals[mid]);
  }

  function rawMad(arr) {
    var med = median(arr);
    if (med === null) return null;
    var devs = [];
    for (var i = 0; i < arr.length; i += 1) {
      var v = toFiniteNumber(arr[i]);
      if (Number.isFinite(v)) devs.push(Math.abs(v - med));
    }
    return median(devs);
  }

  function madSigma(arr) {
    var rm = rawMad(arr);
    return rm === null ? null : 1.4826 * rm;
  }

  function robustZScore(x, history, allowZeroFlat) {
    var xv = toFiniteNumber(x);
    if (!Number.isFinite(xv) || !Array.isArray(history) || history.length < 2) return null;
    var med = median(history);
    var rm = rawMad(history);
    if (med === null || rm === null) return null;
    if (rm === 0) return allowZeroFlat ? 0 : null;
    return (0.6745 * (xv - med)) / rm;
  }

  function rollingPercentileRank(value, window) {
    var x = toFiniteNumber(value);
    if (!Number.isFinite(x) || !Array.isArray(window) || !window.length) return null;
    var valid = [];
    for (var i = 0; i < window.length; i += 1) {
      var v = toFiniteNumber(window[i]);
      if (Number.isFinite(v)) valid.push(v);
    }
    if (!valid.length) return null;
    var lt = 0;
    var eq = 0;
    for (var j = 0; j < valid.length; j += 1) {
      if (valid[j] < x) lt += 1;
      else if (valid[j] === x) eq += 1;
    }
    return (lt + 0.5 * eq) / valid.length;
  }

  function bpsDelta(currYieldPct, prevYieldPct) {
    var c = toFiniteNumber(currYieldPct);
    var p = toFiniteNumber(prevYieldPct);
    if (!Number.isFinite(c) || !Number.isFinite(p)) return null;
    return (c - p) * 100;
  }

  function logReturns(prices) {
    if (!Array.isArray(prices) || prices.length < 2) return [];
    var out = [];
    for (var i = 1; i < prices.length; i += 1) {
      var p0 = toFiniteNumber(prices[i - 1]);
      var p1 = toFiniteNumber(prices[i]);
      if (Number.isFinite(p0) && Number.isFinite(p1) && p0 > 0 && p1 > 0) {
        out.push(Math.log(p1 / p0));
      } else {
        out.push(NaN);
      }
    }
    return out;
  }

  function simpleReturns(prices) {
    if (!Array.isArray(prices) || prices.length < 2) return [];
    var out = [];
    for (var i = 1; i < prices.length; i += 1) {
      var p0 = toFiniteNumber(prices[i - 1]);
      var p1 = toFiniteNumber(prices[i]);
      if (Number.isFinite(p0) && Number.isFinite(p1) && p0 > 0 && p1 > 0) {
        out.push(p1 / p0 - 1);
      } else {
        out.push(NaN);
      }
    }
    return out;
  }

  function huberizeReturns(returns, kSigma) {
    var k = Number.isFinite(toFiniteNumber(kSigma)) && kSigma > 0 ? kSigma : 5;
    if (!Array.isArray(returns) || !returns.length) return [];
    var med = median(returns);
    var sig = madSigma(returns);
    if (med === null || sig === null || sig === 0) return returns.slice();
    var lo = med - k * sig;
    var hi = med + k * sig;
    return returns.map(function (r) {
      var rv = toFiniteNumber(r);
      if (!Number.isFinite(rv)) return NaN;
      return Math.max(lo, Math.min(hi, rv));
    });
  }

  /**
   * Validate OHLC bars per Section 1.3. Minor H/L glitches are repaired and flagged.
   */
  function validateAndRepairOhlc(bars) {
    if (!Array.isArray(bars)) return [];
    var out = [];
    for (var i = 0; i < bars.length; i += 1) {
      var b = bars[i];
      if (!b || typeof b !== 'object') continue;
      var o = toFiniteNumber(b.open);
      var h = toFiniteNumber(b.high);
      var l = toFiniteNumber(b.low);
      var c = toFiniteNumber(b.close);
      if (!Number.isFinite(c) || c <= 0) continue;
      if (!Number.isFinite(o) || o <= 0) o = c;
      var flag = 'ok';
      if (!Number.isFinite(h) || h <= 0) { h = Math.max(o, c); flag = 'repaired_hl'; }
      if (!Number.isFinite(l) || l <= 0) { l = Math.min(o, c); flag = 'repaired_hl'; }
      if (h < l) { var tmp = h; h = l; l = tmp; flag = 'swapped_hl'; }
      var maxOc = Math.max(o, c);
      var minOc = Math.min(o, c);
      if (h < maxOc) {
        if ((maxOc - h) / c <= 0.02) { h = maxOc; flag = 'repaired_hl'; }
        else flag = 'outlier_hl';
      }
      if (l > minOc) {
        if ((l - minOc) / c <= 0.02) { l = minOc; flag = 'repaired_hl'; }
        else flag = 'outlier_hl';
      }
      var vol = toFiniteNumber(b.volume);
      var adj = toFiniteNumber(b.adjClose);
      out.push({
        date: getCandleDate(b),
        time: getCandleDate(b),
        tsUtc: b.tsUtc || null,
        availableAtUtc: b.availableAtUtc || null,
        open: o,
        high: h,
        low: l,
        close: c,
        adjClose: Number.isFinite(adj) && adj > 0 ? adj : c,
        volume: Number.isFinite(vol) && vol >= 0 ? vol : null,
        dataQualityFlag: b.dataQualityFlag && b.dataQualityFlag !== 'ok' ? b.dataQualityFlag : flag
      });
    }
    return out;
  }

  /**
   * Regular-session range clamp ONLY. Callers MUST NOT pass extSpot here.
   */
  function clampSessionRange(regSpot, regLow, regHigh) {
    var spot = toFiniteNumber(regSpot);
    var rawLow = toFiniteNumber(regLow);
    var rawHigh = toFiniteNumber(regHigh);
    if (!Number.isFinite(spot) || spot <= 0) {
      return {
        low: Number.isFinite(rawLow) && rawLow > 0 ? rawLow : null,
        high: Number.isFinite(rawHigh) && rawHigh > 0 ? rawHigh : null
      };
    }
    var low = Number.isFinite(rawLow) && rawLow > 0 ? Math.min(rawLow, spot) : spot;
    var high = Number.isFinite(rawHigh) && rawHigh > 0 ? Math.max(rawHigh, spot) : spot;
    if (low > high) { var t = low; low = high; high = t; }
    return { low: low, high: high };
  }

  /**
   * Strictly exclude observations where availableAtUtc > decisionTsUtc.
   */
  function filterPointInTime(records, decisionTsUtc) {
    if (!Array.isArray(records)) return [];
    var cutoff = typeof decisionTsUtc === 'number' ? decisionTsUtc : Date.parse(decisionTsUtc);
    if (!Number.isFinite(cutoff)) return records.slice();
    return records.filter(function (rec) {
      if (!rec) return false;
      var rawTs = rec.availableAtUtc !== undefined ? rec.availableAtUtc : rec.tsUtc;
      if (rawTs === null || rawTs === undefined) return false;
      var ts = typeof rawTs === 'number' ? rawTs : Date.parse(rawTs);
      return Number.isFinite(ts) && ts <= cutoff;
    });
  }

  /**
   * Inner-join named candle arrays (or {date: value} maps) strictly by UTC YYYY-MM-DD.
   */
  function innerJoinByDate(seriesMap) {
    var keys = Object.keys(seriesMap || {});
    if (!keys.length) return { dates: [], series: {} };
    var maps = {};
    keys.forEach(function (k) {
      var m = Object.create(null);
      var src = seriesMap[k];
      if (Array.isArray(src)) {
        for (var i = 0; i < src.length; i += 1) {
          var dt = getCandleDate(src[i]);
          var val = getCandleClose(src[i], true);
          if (dt && Number.isFinite(val)) m[dt] = val;
        }
      } else if (src && typeof src === 'object') {
        Object.keys(src).forEach(function (d) {
          var v = toFiniteNumber(src[d]);
          if (/^\d{4}-\d{2}-\d{2}/.test(d) && Number.isFinite(v)) m[d.slice(0, 10)] = v;
        });
      }
      maps[k] = m;
    });
    var firstKeys = Object.keys(maps[keys[0]]);
    var common = firstKeys.filter(function (d) {
      for (var i = 1; i < keys.length; i += 1) {
        if (!(d in maps[keys[i]])) return false;
      }
      return true;
    }).sort();
    var series = {};
    keys.forEach(function (k) {
      series[k] = common.map(function (d) { return maps[k][d]; });
    });
    return { dates: common, series: series };
  }

  // =========================================================================
  // 2. PROBABILITY DISTRIBUTIONS (GAUSSIAN, STUDENT-T, CORNISH-FISHER)
  // =========================================================================

  function normPdf(x) {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  }

  function normCdf(x) {
    if (!Number.isFinite(x)) return x > 0 ? 1 : (x < 0 ? 0 : NaN);
    var sign = x < 0 ? -1 : 1;
    var ax = Math.abs(x) / Math.SQRT2;
    var t = 1 / (1 + 0.3275911 * ax);
    var a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429;
    var erf = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
    return 0.5 * (1 + sign * erf);
  }

  // Acklam rational approximation for inverse standard normal CDF
  function normInv(p) {
    if (!Number.isFinite(p) || p <= 0 || p >= 1) return NaN;
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var plow = 0.02425;
    var phigh = 1 - plow;
    var q, r;
    if (p < plow) {
      q = Math.sqrt(-2 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    if (p > phigh) {
      q = Math.sqrt(-2 * Math.log(1 - p));
      return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }

  function lgamma(z) {
    var g = 7;
    var p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    z -= 1;
    var x = p[0];
    for (var i = 1; i < g + 2; i += 1) x += p[i] / (z + i);
    var t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function betacf(a, b, x) {
    var MAXIT = 200;
    var EPS = 3e-12;
    var FPMIN = 1e-30;
    var qab = a + b, qap = a + 1, qam = a - 1;
    var c = 1;
    var d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    var h = d;
    for (var m = 1; m <= MAXIT; m += 1) {
      var m2 = 2 * m;
      var aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c;
      if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      var del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
    return 1 - (bt * betacf(b, a, 1 - x)) / b;
  }

  function chi2Cdf(x, df) {
    if (x <= 0 || df <= 0) return 0;
    // Regularized lower incomplete gamma P(df/2, x/2) via series / CF
    var a = df / 2;
    var z = x / 2;
    var gln = lgamma(a);
    if (z < a + 1) {
      var ap = a;
      var sum = 1 / a;
      var del = sum;
      for (var n = 1; n <= 200; n += 1) {
        ap += 1;
        del *= z / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
      }
      return Math.min(1, Math.max(0, sum * Math.exp(-z + a * Math.log(z) - gln)));
    }
    var b = z + 1 - a;
    var c = 1 / 1e-30;
    var d = 1 / b;
    var h = d;
    for (var i = 1; i <= 200; i += 1) {
      var an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c;
      if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      var dd = d * c;
      h *= dd;
      if (Math.abs(dd - 1) < 1e-12) break;
    }
    return Math.min(1, Math.max(0, 1 - Math.exp(-z + a * Math.log(z) - gln) * h));
  }

  function studentTPdf(x, nu) {
    if (!Number.isFinite(x) || !Number.isFinite(nu) || nu <= 0) return NaN;
    var c = Math.exp(lgamma((nu + 1) / 2) - lgamma(nu / 2)) / Math.sqrt(nu * Math.PI);
    return c * Math.pow(1 + (x * x) / nu, -(nu + 1) / 2);
  }

  function studentTCdf(x, nu) {
    if (!Number.isFinite(x) || !Number.isFinite(nu) || nu <= 0) return NaN;
    if (nu > 1e5) return normCdf(x);
    var t2 = x * x;
    var ib = betai(nu / 2, 0.5, nu / (nu + t2));
    return x >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
  }

  function studentTInv(p, nu) {
    if (!Number.isFinite(p) || p <= 0 || p >= 1 || !Number.isFinite(nu) || nu <= 0) return NaN;
    if (nu > 1e5) return normInv(p);
    var sym = p < 0.5;
    var q = sym ? 1 - p : p;
    var z0 = normInv(q);
    var hi = Math.max(2, z0 * 3 + 4);
    if (nu < 6) hi = Math.max(hi, 30);
    while (studentTCdf(hi, nu) < q && hi < 1e6) hi *= 2;
    var lo = 0;
    for (var i = 0; i < 80; i += 1) {
      var mid = 0.5 * (lo + hi);
      if (studentTCdf(mid, nu) < q) lo = mid;
      else hi = mid;
      if (hi - lo < 1e-9) break;
    }
    var val = 0.5 * (lo + hi);
    return sym ? -val : val;
  }

  function sampleSkewAndExcessKurtosis(arr) {
    var vals = (arr || []).map(toFiniteNumber).filter(Number.isFinite);
    if (vals.length < 10) return { skew: 0, excessKurtosis: 0 };
    var m = mean(vals);
    var m2 = 0, m3 = 0, m4 = 0;
    for (var i = 0; i < vals.length; i += 1) {
      var d = vals[i] - m;
      var d2 = d * d;
      m2 += d2;
      m3 += d2 * d;
      m4 += d2 * d2;
    }
    var n = vals.length;
    m2 /= n; m3 /= n; m4 /= n;
    if (m2 <= 1e-18) return { skew: 0, excessKurtosis: 0 };
    var skew = m3 / Math.pow(m2, 1.5);
    var exKurt = m4 / (m2 * m2) - 3;
    return { skew: skew, excessKurtosis: exKurt };
  }

  function cornishFisherQuantile(alpha, skew, excessKurt) {
    var z = normInv(alpha);
    var S = Math.max(-1.5, Math.min(1.5, Number.isFinite(skew) ? skew : 0));
    var K = Math.max(0, Math.min(6, Number.isFinite(excessKurt) ? excessKurt : 0));
    return z + ((z * z - 1) / 6) * S + ((z * z * z - 3 * z) / 24) * K - ((2 * z * z * z - 5 * z) / 36) * S * S;
  }

  // =========================================================================
  // 3. VOLATILITY, FORWARD DISPERSION, BANDS & TAIL RISK (SECTION 3)
  // =========================================================================

  function realizedVolCC(candles, windowSize, annualizationDays) {
    var W = windowSize || 20;
    var A = annualizationDays || 252;
    if (!Array.isArray(candles) || candles.length < W + 1) return null;
    var slice = candles.slice(-(W + 1));
    var closes = slice.map(function (c) { return getCandleClose(c, true); });
    var rets = logReturns(closes).filter(Number.isFinite);
    if (rets.length < W) return null;
    var v = variance(rets.slice(-W), 1);
    return v === null ? null : Math.sqrt(A * Math.max(0, v));
  }

  function realizedVolYangZhang(candles, windowSize, annualizationDays) {
    var W = windowSize || 20;
    var A = annualizationDays || 252;
    if (!Array.isArray(candles) || candles.length < W + 1 || W < 2) return null;
    var slice = candles.slice(-(W + 1));
    var os = [], cs = [], rs = [];
    for (var i = 1; i < slice.length; i += 1) {
      var prev = slice[i - 1];
      var cur = slice[i];
      var cPrev = toFiniteNumber(prev.close);
      var o = toFiniteNumber(cur.open);
      var h = toFiniteNumber(cur.high);
      var l = toFiniteNumber(cur.low);
      var c = toFiniteNumber(cur.close);
      if (![cPrev, o, h, l, c].every(function (x) { return Number.isFinite(x) && x > 0; })) return null;
      var ot = Math.log(o / cPrev);
      var ct = Math.log(c / o);
      var ut = Math.log(h / o);
      var dt = Math.log(l / o);
      os.push(ot);
      cs.push(ct);
      rs.push(ut * (ut - ct) + dt * (dt - ct));
    }
    var varO = variance(os, 1);
    var varC = variance(cs, 1);
    var varRs = mean(rs);
    if (varO === null || varC === null || varRs === null) return null;
    var k = 0.34 / (1.34 + (W + 1) / (W - 1));
    var totalVar = varO + k * varC + (1 - k) * Math.max(0, varRs);
    return Math.sqrt(A * Math.max(0, totalVar));
  }

  function realizedVolEWMA(candlesOrReturns, lambda, annualizationDays) {
    var lam = Number.isFinite(toFiniteNumber(lambda)) ? lambda : 0.94;
    var A = annualizationDays || 252;
    if (!Array.isArray(candlesOrReturns) || candlesOrReturns.length < 5) return null;
    var rets;
    if (typeof candlesOrReturns[0] === 'number') {
      rets = candlesOrReturns.filter(Number.isFinite);
    } else {
      rets = logReturns(candlesOrReturns.map(function (c) { return getCandleClose(c, true); })).filter(Number.isFinite);
    }
    if (rets.length < 5) return null;
    var seedSlice = rets.slice(0, Math.min(20, rets.length));
    var sig2 = variance(seedSlice, 1);
    if (sig2 === null || sig2 <= 0) sig2 = seedSlice.reduce(function (s, r) { return s + r * r; }, 0) / seedSlice.length;
    for (var i = 0; i < rets.length; i += 1) {
      sig2 = lam * sig2 + (1 - lam) * rets[i] * rets[i];
    }
    return Math.sqrt(A * Math.max(0, sig2));
  }

  function laggedSurprises(candles, lookback) {
    var W = lookback || 20;
    if (!Array.isArray(candles) || candles.length < W + 2) {
      return { zRet: null, zGap: null, zIntra: null, sigma1dLag: null };
    }
    var prevSlice = candles.slice(-(W + 2), -1); // strictly excludes latest bar!
    var cur = candles[candles.length - 1];
    var prev = candles[candles.length - 2];
    var rPrev = logReturns(prevSlice.map(function (c) { return getCandleClose(c, true); })).filter(Number.isFinite);
    var oPrev = [], cPrevArr = [];
    for (var i = 1; i < prevSlice.length; i += 1) {
      var pC = toFiniteNumber(prevSlice[i - 1].close);
      var o = toFiniteNumber(prevSlice[i].open);
      var c = toFiniteNumber(prevSlice[i].close);
      if (pC > 0 && o > 0 && c > 0) {
        oPrev.push(Math.log(o / pC));
        cPrevArr.push(Math.log(c / o));
      }
    }
    var sRet = stdDev(rPrev, 1);
    var sGap = stdDev(oPrev, 1);
    var sIntra = stdDev(cPrevArr, 1);
    var lastC = getCandleClose(cur, true);
    var prevC = getCandleClose(prev, true);
    var curO = toFiniteNumber(cur.open);
    var curC = toFiniteNumber(cur.close);
    var rawPrevC = toFiniteNumber(prev.close);
    var rToday = (lastC > 0 && prevC > 0) ? Math.log(lastC / prevC) : NaN;
    var oToday = (curO > 0 && rawPrevC > 0) ? Math.log(curO / rawPrevC) : NaN;
    var cToday = (curC > 0 && curO > 0) ? Math.log(curC / curO) : NaN;
    return {
      zRet: (sRet && sRet > 0 && Number.isFinite(rToday)) ? rToday / sRet : null,
      zGap: (sGap && sGap > 0 && Number.isFinite(oToday)) ? oToday / sGap : null,
      zIntra: (sIntra && sIntra > 0 && Number.isFinite(cToday)) ? cToday / sIntra : null,
      sigma1dLag: sRet
    };
  }

  /**
   * 3-Tier Asset-Specific Forward Volatility Hierarchy (Section 3.2).
   * directIv is an annualized DECIMAL (e.g., 0.18 for VIX 18).
   */
  function forwardVolEstimate(opts) {
    var candles = opts && Array.isArray(opts.candles) ? opts.candles : [];
    var A = (opts && opts.annualizationDays) || 252;
    var directIv = toFiniteNumber(opts && opts.directIv);
    var harModel = opts && opts.harModel;
    var benchmarkIv = toFiniteNumber(opts && opts.benchmarkIv);
    var beta = toFiniteNumber(opts && opts.beta);
    var sigmaIdio = toFiniteNumber(opts && opts.sigmaIdio);
    var yz20 = realizedVolYangZhang(candles, 20, A);
    var ewma = realizedVolEWMA(candles, 0.94, A);

    // Tier 1: Direct IV + HAR-RV (if fitted on >= 252 bars) else Direct IV
    if (Number.isFinite(directIv) && directIv > 0) {
      if (harModel && Array.isArray(harModel.coef) && harModel.coef.length >= 5 && Number.isFinite(harModel.intercept)) {
        var rv1 = realizedVolCC(candles, 5, A);
        var rv5 = realizedVolYangZhang(candles, 5, A);
        var rv22 = realizedVolYangZhang(candles, 22, A);
        var surp = laggedSurprises(candles, 20);
        if (rv1 > 0 && rv5 > 0 && rv22 > 0) {
          var lev = surp.zRet !== null ? Math.min(0, surp.zRet) : 0;
          var x = [Math.log(rv1 * rv1), Math.log(rv5 * rv5), Math.log(rv22 * rv22), Math.log(directIv * directIv), lev];
          var logRvHat = harModel.intercept;
          for (var i = 0; i < 5; i += 1) logRvHat += harModel.coef[i] * x[i];
          var s2 = Number.isFinite(harModel.residVar) ? harModel.residVar : 0;
          var rvHat = Math.exp(logRvHat + 0.5 * s2);
          var sigmaHat = Math.sqrt(Math.max(1e-8, rvHat));
          return { sigmaAnn: sigmaHat, source: 'direct_iv_har_rv', directIv: directIv, yz20: yz20, ewma: ewma };
        }
      }
      return { sigmaAnn: directIv, source: 'direct_iv', directIv: directIv, yz20: yz20, ewma: ewma };
    }

    // Tier 2: Factor-decomposed vol for single stocks/ETFs linked to IV benchmark
    if (Number.isFinite(benchmarkIv) && benchmarkIv > 0 && Number.isFinite(beta) && Number.isFinite(sigmaIdio) && sigmaIdio >= 0) {
      var sigFactor = Math.sqrt(beta * beta * benchmarkIv * benchmarkIv + sigmaIdio * sigmaIdio);
      return { sigmaAnn: sigFactor, source: 'factor_decomposed', directIv: null, benchmarkIv: benchmarkIv, beta: beta, sigmaIdio: sigmaIdio, yz20: yz20, ewma: ewma };
    }

    // Tier 3: Pure realized blend 0.5 * YZ(20) + 0.5 * EWMA(0.94)
    if (yz20 !== null && ewma !== null) {
      return { sigmaAnn: 0.5 * yz20 + 0.5 * ewma, source: 'realized_blend', directIv: null, yz20: yz20, ewma: ewma };
    }
    if (yz20 !== null) return { sigmaAnn: yz20, source: 'realized_yz20', directIv: null, yz20: yz20, ewma: null };
    if (ewma !== null) return { sigmaAnn: ewma, source: 'realized_ewma', directIv: null, yz20: null, ewma: ewma };
    return { sigmaAnn: null, source: 'unavailable', directIv: null, yz20: null, ewma: null };
  }

  function computeVolDiagnostics(opts) {
    var iv = toFiniteNumber(opts && opts.iv);
    var rv20 = toFiniteNumber(opts && opts.rv20);
    var rvFwd = toFiniteNumber(opts && opts.rvForecast);
    var vix9d = toFiniteNumber(opts && opts.vix9d);
    var vix = toFiniteNumber(opts && opts.vix);
    var vix3m = toFiniteNumber(opts && opts.vix3m);
    var ivHistory = opts && Array.isArray(opts.ivHistory) ? opts.ivHistory.slice(-252) : [];

    var vrp = (Number.isFinite(iv) && Number.isFinite(rvFwd)) ? (iv * iv - rvFwd * rvFwd)
      : ((Number.isFinite(iv) && Number.isFinite(rv20)) ? (iv * iv - rv20 * rv20) : null);
    var volSpread = (Number.isFinite(iv) && Number.isFinite(rv20)) ? (iv - rv20) : null;
    var ts1 = (Number.isFinite(vix9d) && Number.isFinite(vix) && vix > 0) ? (vix9d / vix) : null;
    var ts2 = (Number.isFinite(vix) && Number.isFinite(vix3m) && vix3m > 0) ? (vix / vix3m) : null;
    var ivPctRank252 = (Number.isFinite(iv) && ivHistory.length >= 20) ? rollingPercentileRank(iv, ivHistory) : null;
    var ivRobustZ252 = (Number.isFinite(iv) && ivHistory.length >= 20) ? robustZScore(iv, ivHistory) : null;
    var ivRank252 = null;
    if (Number.isFinite(iv) && ivHistory.length >= 20) {
      var minIv = Math.min.apply(null, ivHistory.filter(Number.isFinite));
      var maxIv = Math.max.apply(null, ivHistory.filter(Number.isFinite));
      if (maxIv > minIv) ivRank252 = Math.max(0, Math.min(1, (iv - minIv) / (maxIv - minIv)));
    }
    return {
      vrp: vrp,
      volSpread: volSpread,
      ts1: ts1,
      ts2: ts2,
      backwardation: ts2 !== null ? ts2 > 1.0 : null,
      ivPctRank252: ivPctRank252,
      ivRank252: ivRank252,
      ivRobustZ252: ivRobustZ252
    };
  }

  /**
   * Lognormal / Cornish-Fisher / Variance-Matched Student-t Quantile Bands & Tail Risk (Section 3.4).
   * Strictly > 0 prices. Grinold drift auto-zeroes when icOos <= 0.
   */
  function computeQuantileBandsAndTailRisk(opts) {
    var spot = toFiniteNumber(opts && opts.spot);
    var sigmaAnn = toFiniteNumber(opts && opts.sigmaAnn);
    var h = Number.isFinite(toFiniteNumber(opts && opts.horizonDays)) && opts.horizonDays > 0 ? opts.horizonDays : 1;
    var A = Number.isFinite(toFiniteNumber(opts && opts.annualizationDays)) && opts.annualizationDays > 0 ? opts.annualizationDays : 252;
    if (!Number.isFinite(spot) || spot <= 0 || !Number.isFinite(sigmaAnn) || sigmaAnn <= 0) return null;

    var sigmaH = sigmaAnn * Math.sqrt(h / A);
    var icOos = toFiniteNumber(opts && opts.icOos);
    var signalZ = toFiniteNumber(opts && opts.signalZ);
    var effIc = Number.isFinite(icOos) && icOos > 0 ? icOos : 0;
    var effZ = Number.isFinite(signalZ) ? signalZ : 0;
    var rHatH = effIc * effZ * sigmaH;
    var muH = rHatH - 0.5 * sigmaH * sigmaH;

    var method = (opts && opts.method) || 'auto';
    var residuals = opts && Array.isArray(opts.residuals) ? opts.residuals.slice(-252) : [];
    var skew = 0, exKurt = 0;
    if (opts && Number.isFinite(toFiniteNumber(opts.skew))) skew = opts.skew;
    if (opts && Number.isFinite(toFiniteNumber(opts.excessKurtosis))) exKurt = opts.excessKurtosis;
    else if (residuals.length >= 30) {
      var mom = sampleSkewAndExcessKurtosis(residuals);
      skew = mom.skew;
      exKurt = mom.excessKurtosis;
    }

    var nuOverride = toFiniteNumber(opts && opts.nu);
    var nu = Number.isFinite(nuOverride) && nuOverride > 2
      ? nuOverride
      : Math.max(4.5, 4 + 6 / Math.max(Math.min(6, Math.max(0, exKurt)), 1e-6));

    var grid = [0.01, 0.025, 0.05, 0.1587, 0.25, 0.5, 0.75, 0.8413, 0.95, 0.975, 0.99];
    var chosenMethod = method;
    if (chosenMethod === 'auto') {
      // With high excess kurtosis (> 2.5), Cornish-Fisher compresses the inner 68% quantile; prefer variance-matched Student-t.
      if (residuals.length >= 30 || Number.isFinite(toFiniteNumber(opts && opts.excessKurtosis))) {
        chosenMethod = exKurt > 2.5 ? 'student_t' : 'cornish_fisher';
      } else {
        chosenMethod = 'gaussian';
      }
    }

    function computeQ(alpha, m) {
      if (m === 'student_t') {
        var scale = Math.sqrt((nu - 2) / nu);
        return studentTInv(alpha, nu) * scale;
      }
      if (m === 'cornish_fisher') return cornishFisherQuantile(alpha, skew, exKurt);
      return normInv(alpha);
    }

    var qGrid = grid.map(function (a) { return computeQ(a, chosenMethod); });
    if (chosenMethod === 'cornish_fisher') {
      var monotonic = true;
      for (var i = 1; i < qGrid.length; i += 1) {
        if (!Number.isFinite(qGrid[i]) || qGrid[i] <= qGrid[i - 1]) { monotonic = false; break; }
      }
      if (!monotonic) {
        chosenMethod = 'student_t';
        qGrid = grid.map(function (a) { return computeQ(a, chosenMethod); });
      }
    }

    var targets = {};
    for (var gi = 0; gi < grid.length; gi += 1) {
      targets[String(grid[gi])] = spot * Math.exp(muH + qGrid[gi] * sigmaH);
    }

    function calcVaR(alpha) {
      var q = computeQ(alpha, chosenMethod);
      return -spot * (Math.exp(muH + q * sigmaH) - 1);
    }

    function calcEsReturn(alpha) {
      if (chosenMethod === 'gaussian' || nu > 1e5) {
        var z = normInv(1 - alpha);
        return (sigmaH * normPdf(z)) / alpha - muH;
      }
      var tAlpha = studentTInv(1 - alpha, nu);
      var fNu = studentTPdf(tAlpha, nu);
      var scale = Math.sqrt((nu - 2) / nu);
      return -muH + sigmaH * scale * (fNu / alpha) * ((nu + tAlpha * tAlpha) / (nu - 1));
    }

    var es95Ret = calcEsReturn(0.05);
    var es99Ret = calcEsReturn(0.01);

    return {
      horizonDays: h,
      sigmaAnn: sigmaAnn,
      sigmaH: sigmaH,
      rHatH: rHatH,
      muH: muH,
      method: chosenMethod,
      nu: chosenMethod === 'gaussian' ? Infinity : nu,
      skew: skew,
      excessKurtosis: exKurt,
      targets: targets,
      low68: targets['0.1587'],
      mid50: targets['0.5'],
      high68: targets['0.8413'],
      low50: targets['0.25'],
      high50: targets['0.75'],
      low95: targets['0.025'],
      high95: targets['0.975'],
      var95: calcVaR(0.05),
      var99: calcVaR(0.01),
      var95Pct: calcVaR(0.05) / spot,
      var99Pct: calcVaR(0.01) / spot,
      es95Pct: es95Ret,
      es99Pct: es99Ret,
      es95: spot * es95Ret,
      es99: spot * es99Ret
    };
  }

  // =========================================================================
  // 4. TECHNICAL, MICROSTRUCTURE, VOLUME PROFILE & RISK METRICS (SECTION 4)
  // =========================================================================

  /**
   * SMA-seeded EMA series. Returns array same length as closes with null before index period-1.
   */
  function calcEmaSeries(closes, period) {
    if (!Array.isArray(closes) || !Number.isInteger(period) || period < 1) return [];
    var out = new Array(closes.length).fill(null);
    if (closes.length < period) return out;
    var sum = 0;
    for (var i = 0; i < period; i += 1) {
      var v = toFiniteNumber(closes[i]);
      if (!Number.isFinite(v)) return out;
      sum += v;
    }
    var emaVal = sum / period;
    out[period - 1] = emaVal;
    var k = 2 / (period + 1);
    for (var j = period; j < closes.length; j += 1) {
      var cv = toFiniteNumber(closes[j]);
      if (!Number.isFinite(cv)) { out[j] = emaVal; continue; }
      emaVal = cv * k + emaVal * (1 - k);
      out[j] = emaVal;
    }
    return out;
  }

  function calcEma(closes, period) {
    if (!Array.isArray(closes) || closes.length < period) return null;
    var series = calcEmaSeries(closes, period);
    return series.length ? series[series.length - 1] : null;
  }

  /**
   * Wilder RSI(14): requires N >= period + 1 (15). Seeds with simple mean of first 14 diffs.
   */
  function wilderRsi(closes, period) {
    var p = period || 14;
    if (!Array.isArray(closes) || closes.length < p + 1) return null;
    var gSum = 0, lSum = 0;
    for (var i = 1; i <= p; i += 1) {
      var c0 = toFiniteNumber(closes[i - 1]);
      var c1 = toFiniteNumber(closes[i]);
      if (!Number.isFinite(c0) || !Number.isFinite(c1)) return null;
      var diff = c1 - c0;
      if (diff >= 0) gSum += diff;
      else lSum += -diff;
    }
    var avgG = gSum / p;
    var avgL = lSum / p;
    for (var j = p + 1; j < closes.length; j += 1) {
      var prev = toFiniteNumber(closes[j - 1]);
      var cur = toFiniteNumber(closes[j]);
      if (!Number.isFinite(prev) || !Number.isFinite(cur)) continue;
      var d = cur - prev;
      var g = d > 0 ? d : 0;
      var l = d < 0 ? -d : 0;
      avgG = ((p - 1) * avgG + g) / p;
      avgL = ((p - 1) * avgL + l) / p;
    }
    if (avgG === 0 && avgL === 0) return 50;
    if (avgL === 0) return 100;
    return 100 - 100 / (1 + avgG / avgL);
  }

  /**
   * Wilder ATR(14) + lagged range expansion ratio TR_t / ATR_{20,t-1}.
   */
  function wilderAtr(candles, period) {
    var p = period || 14;
    if (!Array.isArray(candles) || candles.length < p + 1) return null;
    var trs = [];
    for (var i = 1; i < candles.length; i += 1) {
      var hi = toFiniteNumber(candles[i].high);
      var lo = toFiniteNumber(candles[i].low);
      var pc = toFiniteNumber(candles[i - 1].close);
      if (!Number.isFinite(hi) || !Number.isFinite(lo) || !Number.isFinite(pc)) return null;
      trs.push(Math.max(hi - lo, Math.abs(hi - pc), Math.abs(lo - pc)));
    }
    if (trs.length < p) return null;
    var sum = 0;
    for (var a = 0; a < p; a += 1) sum += trs[a];
    var atr = sum / p;
    for (var b = p; b < trs.length; b += 1) {
      atr = ((p - 1) * atr + trs[b]) / p;
    }
    var lastClose = toFiniteNumber(candles[candles.length - 1].close);
    var latestTr = trs[trs.length - 1];
    var atr20Lag = null;
    if (trs.length >= 21) {
      var prevTrs = trs.slice(-21, -1);
      atr20Lag = mean(prevTrs);
    }
    return {
      atr14: atr,
      atrPct: lastClose > 0 ? atr / lastClose : null,
      latestTr: latestTr,
      atr20Lag: atr20Lag,
      rangeExpansion: (atr20Lag !== null && atr20Lag > 0) ? latestTr / atr20Lag : null
    };
  }

  /**
   * MACD(12, 26, 9): requires N >= 35.
   */
  function calcMacd(closes, fast, slow, signalPeriod, atr14) {
    var f = fast || 12, s = slow || 26, sg = signalPeriod || 9;
    if (!Array.isArray(closes) || closes.length < s + sg) return null;
    var emaF = calcEmaSeries(closes, f);
    var emaS = calcEmaSeries(closes, s);
    var macdValid = [];
    for (var i = s - 1; i < closes.length; i += 1) {
      if (emaF[i] !== null && emaS[i] !== null) macdValid.push(emaF[i] - emaS[i]);
    }
    if (macdValid.length < sg) return null;
    var sigSeries = calcEmaSeries(macdValid, sg);
    var macdVal = macdValid[macdValid.length - 1];
    var sigVal = sigSeries[sigSeries.length - 1];
    var hist = macdVal - sigVal;
    var atr = toFiniteNumber(atr14);
    return {
      macd: macdVal,
      signal: sigVal,
      hist: hist,
      histNorm: Number.isFinite(atr) && atr > 0 ? hist / atr : null
    };
  }

  function tsmom(candles, k, skip) {
    var sk = skip === undefined ? 5 : skip;
    if (!Array.isArray(candles) || candles.length < k + 22 || k <= sk) return null;
    var n = candles.length;
    var cEnd = getCandleClose(candles[n - 1 - sk], true);
    var cStart = getCandleClose(candles[n - 1 - k], true);
    if (!Number.isFinite(cEnd) || !Number.isFinite(cStart) || cEnd <= 0 || cStart <= 0) return null;
    var volSlice = candles.slice(Math.max(0, n - 1 - k - 20), n - k);
    var rets = logReturns(volSlice.map(function (c) { return getCandleClose(c, true); })).filter(Number.isFinite);
    var sig1d = stdDev(rets, 1);
    if (!sig1d || sig1d <= 0) return null;
    return Math.log(cEnd / cStart) / (sig1d * Math.sqrt(k - sk));
  }

  function kaufmanEfficiencyRatio(closes, n) {
    var p = n || 20;
    if (!Array.isArray(closes) || closes.length < p + 1) return null;
    var slice = closes.slice(-(p + 1)).map(toFiniteNumber);
    if (!slice.every(Number.isFinite)) return null;
    var net = Math.abs(slice[p] - slice[0]);
    var pathSum = 0;
    for (var i = 1; i <= p; i += 1) pathSum += Math.abs(slice[i] - slice[i - 1]);
    return pathSum === 0 ? 0 : net / pathSum;
  }

  function varianceRatio(closes, q) {
    var qq = q || 5;
    if (!Array.isArray(closes) || closes.length < qq * 4 + 2) return null;
    var r1 = logReturns(closes).filter(Number.isFinite);
    var rq = [];
    for (var i = qq; i < closes.length; i += 1) {
      var p0 = toFiniteNumber(closes[i - qq]);
      var p1 = toFiniteNumber(closes[i]);
      if (p0 > 0 && p1 > 0) rq.push(Math.log(p1 / p0));
    }
    var v1 = variance(r1, 1);
    var vq = variance(rq, 1);
    if (v1 === null || vq === null || v1 <= 0) return null;
    return vq / (qq * v1);
  }

  /**
   * Regular-Session CLV in [-1, +1]. Returns 0 if H == L.
   */
  function regularSessionClv(candle) {
    if (!candle) return null;
    var h = toFiniteNumber(candle.high);
    var l = toFiniteNumber(candle.low);
    var c = toFiniteNumber(candle.close);
    if (!Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) return null;
    if (h <= l) return 0;
    return ((c - l) - (h - c)) / (h - l);
  }

  function rvol20(candles) {
    if (!Array.isArray(candles) || candles.length < 21) return null;
    var curVol = toFiniteNumber(candles[candles.length - 1].volume);
    if (!Number.isFinite(curVol) || curVol <= 0) return null;
    var prevVols = candles.slice(-21, -1).map(function (c) { return toFiniteNumber(c.volume); }).filter(function (v) { return Number.isFinite(v) && v > 0; });
    if (prevVols.length < 10) return null;
    var medVol = median(prevVols);
    return medVol && medVol > 0 ? curVol / medVol : null;
  }

  function amihudIlliq20(candles) {
    if (!Array.isArray(candles) || candles.length < 21) return null;
    var slice = candles.slice(-21);
    var terms = [];
    for (var i = 1; i < slice.length; i += 1) {
      var c0 = toFiniteNumber(slice[i - 1].close);
      var c1 = toFiniteNumber(slice[i].close);
      var v = toFiniteNumber(slice[i].volume);
      if (c0 > 0 && c1 > 0 && v > 0) {
        var r = Math.abs(Math.log(c1 / c0));
        terms.push(r / (c1 * v));
      }
    }
    return terms.length >= 10 ? mean(terms) : null;
  }

  function donchianPosition(candles, n) {
    var p = n || 20;
    if (!Array.isArray(candles) || candles.length < p) return null;
    var slice = candles.slice(-p);
    var lo = Infinity, hi = -Infinity;
    for (var i = 0; i < slice.length; i += 1) {
      var l = toFiniteNumber(slice[i].low);
      var h = toFiniteNumber(slice[i].high);
      if (Number.isFinite(l) && l < lo) lo = l;
      if (Number.isFinite(h) && h > hi) hi = h;
    }
    var cur = toFiniteNumber(candles[candles.length - 1].close);
    if (!Number.isFinite(cur) || !Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return null;
    return (cur - lo) / (hi - lo);
  }

  /**
   * True 24-bin Volume Profile with range-proportional allocation and CME/Steidlmayer 70% expansion.
   * Falls back to TPO (tpoPoc/tpoVal/tpoVah) when volume is absent/zero.
   */
  function computeVolumeProfile(candles, opts) {
    var bins = (opts && opts.bins) || 24;
    var win = (opts && opts.window) || 30;
    var atr14 = opts && toFiniteNumber(opts.atr14);
    if (!Array.isArray(candles) || candles.length < 5) return null;
    var slice = candles.slice(-Math.min(win, candles.length));
    var minP = Infinity, maxP = -Infinity;
    var hasVolume = false;
    for (var i = 0; i < slice.length; i += 1) {
      var lo = toFiniteNumber(slice[i].low);
      var hi = toFiniteNumber(slice[i].high);
      var v = toFiniteNumber(slice[i].volume);
      if (Number.isFinite(lo) && lo < minP) minP = lo;
      if (Number.isFinite(hi) && hi > maxP) maxP = hi;
      if (Number.isFinite(v) && v > 0) hasVolume = true;
    }
    if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
      var cLast = toFiniteNumber(slice[slice.length - 1].close);
      if (!Number.isFinite(cLast)) return null;
      return hasVolume
        ? { mode: 'volume', poc: cLast, val: cLast, vah: cLast, coverage: 1, distToPocAtr: 0, bins: bins, histogram: [] }
        : { mode: 'tpo', tpoPoc: cLast, tpoVal: cLast, tpoVah: cLast, poc: cLast, val: cLast, vah: cLast, coverage: 1, distToPocAtr: 0, bins: bins, histogram: [] };
    }

    var step = (maxP - minP) / bins;
    var hist = new Array(bins).fill(0);
    var totalWeight = 0;

    for (var j = 0; j < slice.length; j += 1) {
      var bLo = toFiniteNumber(slice[j].low);
      var bHi = toFiniteNumber(slice[j].high);
      var bC = toFiniteNumber(slice[j].close);
      if (!Number.isFinite(bC)) continue;
      if (!Number.isFinite(bLo)) bLo = bC;
      if (!Number.isFinite(bHi)) bHi = bC;
      var weight = hasVolume ? Math.max(0, toFiniteNumber(slice[j].volume) || 0) : 1;
      if (weight <= 0) continue;
      totalWeight += weight;

      if (bHi <= bLo) {
        var idx = Math.min(bins - 1, Math.max(0, Math.floor((bC - minP) / step)));
        hist[idx] += weight;
      } else {
        var rng = bHi - bLo;
        var bStart = Math.max(0, Math.floor((bLo - minP) / step));
        var bEnd = Math.min(bins - 1, Math.floor((bHi - minP) / step));
        for (var bi = bStart; bi <= bEnd; bi += 1) {
          var edgeLo = minP + bi * step;
          var edgeHi = edgeLo + step;
          var overlap = Math.max(0, Math.min(bHi, edgeHi) - Math.max(bLo, edgeLo));
          hist[bi] += weight * (overlap / rng);
        }
      }
    }

    if (totalWeight <= 0) return null;
    var pocIdx = 0;
    for (var m = 1; m < bins; m += 1) if (hist[m] > hist[pocIdx]) pocIdx = m;

    // CME / Steidlmayer 2-bin expansion until cumulative >= 70%
    var loIdx = pocIdx;
    var hiIdx = pocIdx;
    var cum = hist[pocIdx];
    var target = 0.70 * totalWeight;
    while (cum < target && (loIdx > 0 || hiIdx < bins - 1)) {
      var upSum = 0;
      if (hiIdx + 1 < bins) upSum += hist[hiIdx + 1];
      if (hiIdx + 2 < bins) upSum += hist[hiIdx + 2];
      var dnSum = 0;
      if (loIdx - 1 >= 0) dnSum += hist[loIdx - 1];
      if (loIdx - 2 >= 0) dnSum += hist[loIdx - 2];

      if (loIdx === 0 || (hiIdx < bins - 1 && upSum >= dnSum)) {
        hiIdx += 1; cum += hist[hiIdx];
        if (cum < target && hiIdx + 1 < bins) { hiIdx += 1; cum += hist[hiIdx]; }
      } else {
        loIdx -= 1; cum += hist[loIdx];
        if (cum < target && loIdx - 1 >= 0) { loIdx -= 1; cum += hist[loIdx]; }
      }
    }

    var poc = minP + (pocIdx + 0.5) * step;
    var val = minP + loIdx * step;
    var vah = minP + (hiIdx + 1) * step;
    var lastC = toFiniteNumber(slice[slice.length - 1].close);
    var distToPocAtr = (Number.isFinite(atr14) && atr14 > 0 && Number.isFinite(lastC)) ? (lastC - poc) / atr14 : null;

    var res = {
      mode: hasVolume ? 'volume' : 'tpo',
      coverage: cum / totalWeight,
      distToPocAtr: distToPocAtr,
      bins: bins,
      histogram: hist.map(function (v, idx) {
        return { price: roundNum(minP + (idx + 0.5) * step, 4), value: roundNum(v, 2) };
      })
    };
    if (hasVolume) {
      res.poc = poc; res.val = val; res.vah = vah;
    } else {
      res.tpoPoc = poc; res.tpoVal = val; res.tpoVah = vah;
    }
    return res;
  }

  /**
   * Support / Resistance with lagged k=2 fractal swings, prior floor pivots,
   * EMA20/50/200, VAL/POC/VAH, prior D/W/M H/L, deduplicated at 0.35 * ATR(14).
   */
  function computeSupportResistance(candles, spotPrice, atr14, extras) {
    var spot = toFiniteNumber(spotPrice);
    if (!Array.isArray(candles) || candles.length < 3 || !Number.isFinite(spot) || spot <= 0) {
      return { support: [], resistance: [], floorPivots: null };
    }
    var prev = candles[candles.length - 2];
    var pH = toFiniteNumber(prev.high), pL = toFiniteNumber(prev.low), pC = toFiniteNumber(prev.close);
    var fp = null;
    var candidates = [];
    if (Number.isFinite(pH) && Number.isFinite(pL) && Number.isFinite(pC)) {
      var P = (pH + pL + pC) / 3;
      fp = { P: P, R1: 2 * P - pL, S1: 2 * P - pH, R2: P + (pH - pL), S2: P - (pH - pL) };
      candidates.push(fp.P, fp.R1, fp.S1, fp.R2, fp.S2, pH, pL);
    }
    // Lagged k=2 fractal swings (only confirm bars with >= 2 bars after them)
    var k = 2;
    for (var i = k; i < candles.length - k; i += 1) {
      var hi = toFiniteNumber(candles[i].high);
      var lo = toFiniteNumber(candles[i].low);
      if (!Number.isFinite(hi) || !Number.isFinite(lo)) continue;
      var isSwingH = true, isSwingL = true;
      for (var d = 1; d <= k; d += 1) {
        if (toFiniteNumber(candles[i - d].high) >= hi || toFiniteNumber(candles[i + d].high) >= hi) isSwingH = false;
        if (toFiniteNumber(candles[i - d].low) <= lo || toFiniteNumber(candles[i + d].low) <= lo) isSwingL = false;
      }
      if (isSwingH) candidates.push(hi);
      if (isSwingL) candidates.push(lo);
    }
    if (extras && typeof extras === 'object') {
      ['ema20', 'ema50', 'ema200', 'val', 'poc', 'vah', 'tpoVal', 'tpoPoc', 'tpoVah'].forEach(function (key) {
        var v = toFiniteNumber(extras[key]);
        if (Number.isFinite(v) && v > 0) candidates.push(v);
      });
    }
    var wSlice = candles.slice(-6, -1);
    if (wSlice.length) {
      candidates.push(Math.max.apply(null, wSlice.map(function (c) { return toFiniteNumber(c.high); }).filter(Number.isFinite)));
      candidates.push(Math.min.apply(null, wSlice.map(function (c) { return toFiniteNumber(c.low); }).filter(Number.isFinite)));
    }
    var mSlice = candles.slice(-22, -1);
    if (mSlice.length) {
      candidates.push(Math.max.apply(null, mSlice.map(function (c) { return toFiniteNumber(c.high); }).filter(Number.isFinite)));
      candidates.push(Math.min.apply(null, mSlice.map(function (c) { return toFiniteNumber(c.low); }).filter(Number.isFinite)));
    }

    var atrVal = toFiniteNumber(atr14);
    var spacing = (Number.isFinite(atrVal) && atrVal > 0) ? 0.35 * atrVal : spot * 0.005;

    function dedup(arr, limit) {
      var out = [];
      for (var i = 0; i < arr.length; i += 1) {
        var v = arr[i];
        if (!Number.isFinite(v) || v <= 0) continue;
        var ok = true;
        for (var j = 0; j < out.length; j += 1) {
          if (Math.abs(out[j] - v) < spacing) { ok = false; break; }
        }
        if (ok) { out.push(v); if (out.length >= limit) break; }
      }
      return out;
    }

    var below = candidates.filter(function (v) { return Number.isFinite(v) && v > 0 && v < spot; }).sort(function (a, b) { return b - a; });
    var above = candidates.filter(function (v) { return Number.isFinite(v) && v > 0 && v > spot; }).sort(function (a, b) { return a - b; });
    return {
      support: dedup(below, 3),
      resistance: dedup(above, 3),
      floorPivots: fp,
      spacingAtr: spacing
    };
  }

  /**
   * Drawdown & Risk-Adjusted Performance (Section 4).
   */
  function computeDrawdownAndRiskMetrics(candles, rfAnnual, annualizationDays) {
    var A = annualizationDays || 252;
    var rf = Number.isFinite(toFiniteNumber(rfAnnual)) ? rfAnnual : 0;
    if (!Array.isArray(candles) || candles.length < 5) return null;
    var closes = candles.map(function (c) { return getCandleClose(c, true); }).filter(function (v) { return Number.isFinite(v) && v > 0; });
    if (closes.length < 5) return null;

    var peak = closes[0];
    var peakIdx = 0;
    var maxDd = 0;
    var sumDdSq = 0;
    var dds = [];
    for (var i = 0; i < closes.length; i += 1) {
      if (closes[i] >= peak) { peak = closes[i]; peakIdx = i; }
      var dd = closes[i] / peak - 1;
      dds.push(dd);
      if (dd < maxDd) maxDd = dd;
      sumDdSq += (100 * dd) * (100 * dd);
    }
    var curDd = dds[dds.length - 1];
    var daysSincePeak = closes.length - 1 - peakIdx;
    var ulcer = Math.sqrt(sumDdSq / closes.length);

    var rets = simpleReturns(closes).filter(Number.isFinite);
    var rfDaily = rf / A;
    var excess = rets.map(function (r) { return r - rfDaily; });
    var meanEx = mean(excess);
    var stdEx = stdDev(excess, 1);
    var sharpe = (meanEx !== null && stdEx !== null && stdEx > 0) ? (meanEx / stdEx) * Math.sqrt(A) : null;
    var downSq = excess.reduce(function (s, e) { var m = Math.min(e, 0); return s + m * m; }, 0) / excess.length;
    var downStd = Math.sqrt(downSq);
    var sortino = (meanEx !== null && downStd > 0) ? (meanEx / downStd) * Math.sqrt(A) : null;
    var years = rets.length / A;
    var cagr = years > 0 ? Math.pow(closes[closes.length - 1] / closes[0], 1 / years) - 1 : null;
    var calmar = (cagr !== null && Math.abs(maxDd) > 1e-9) ? cagr / Math.abs(maxDd) : null;

    return {
      currentDrawdown: curDd,
      maxDrawdown: maxDd,
      daysSincePeak: daysSincePeak,
      cagr: cagr,
      sharpe: sharpe,
      sortino: sortino,
      calmar: calmar,
      ulcer: ulcer
    };
  }

  /**
   * Full v2 Technical, Microstructure, Profile & Risk Suite.
   * Fail-closed to null whenever bar counts are below each indicator's minimum.
   */
  function computeTechnicalSuite(candles, opts) {
    if (!Array.isArray(candles) || !candles.length) return null;
    var clean = validateAndRepairOhlc(candles);
    if (clean.length < 2) return null;
    var A = (opts && opts.annualizationDays) || 252;
    var rfAnnual = (opts && toFiniteNumber(opts.rfAnnual)) || 0;
    var closes = clean.map(function (c) { return c.adjClose; });
    var last = clean[clean.length - 1];
    var prev = clean[clean.length - 2];

    var ema9 = calcEma(closes, 9);
    var ema20 = calcEma(closes, 20);
    var ema50 = calcEma(closes, 50);
    var ema200 = calcEma(closes, 200);
    var rsi14 = wilderRsi(closes, 14);
    var atrObj = wilderAtr(clean, 14);
    var atr14 = atrObj ? atrObj.atr14 : null;
    var macdObj = calcMacd(closes, 12, 26, 9, atr14);
    var clv = regularSessionClv(last);
    var ker20 = kaufmanEfficiencyRatio(closes, 20);
    var vr5 = varianceRatio(closes, 5);
    var vr10 = varianceRatio(closes, 10);
    var vr21 = varianceRatio(closes, 21);
    var tsmom21 = tsmom(clean, 21, 5);
    var tsmom63 = tsmom(clean, 63, 5);
    var tsmom126 = tsmom(clean, 126, 5);
    var tsmom252 = tsmom(clean, 252, 5);
    var profile = computeVolumeProfile(clean, { bins: 24, window: 30, atr14: atr14 });
    var rvol = rvol20(clean);
    var amihud = amihudIlliq20(clean);
    var pos5 = donchianPosition(clean, 5);
    var pos20 = donchianPosition(clean, 20);
    var pos63 = donchianPosition(clean, 63);
    var pos252 = donchianPosition(clean, 252);
    var risk63 = clean.length >= 63 ? computeDrawdownAndRiskMetrics(clean.slice(-63), rfAnnual, A) : null;
    var risk252 = clean.length >= 252 ? computeDrawdownAndRiskMetrics(clean.slice(-252), rfAnnual, A) : computeDrawdownAndRiskMetrics(clean, rfAnnual, A);

    var trendRegime = 'INSUFFICIENT DATA';
    if (ema9 !== null && ema20 !== null && ema50 !== null) {
      if (last.adjClose > ema9 && ema9 > ema20 && ema20 > ema50) trendRegime = 'BULLISH ALIGNED';
      else if (last.adjClose < ema9 && ema9 < ema20 && ema20 < ema50) trendRegime = 'BEARISH ALIGNED';
      else if (last.adjClose > ema20) trendRegime = 'UPWARD BIAS';
      else if (last.adjClose < ema20) trendRegime = 'DOWNWARD BIAS';
      else trendRegime = 'MEAN REVERTING';
    } else if (ema20 !== null) {
      trendRegime = last.adjClose > ema20 ? 'UPWARD BIAS' : 'DOWNWARD BIAS';
    }

    return {
      barCount: clean.length,
      price: last.close,
      prevClose: prev.close,
      ema9: ema9,
      ema20: ema20,
      ema50: ema50,
      ema200: ema200,
      rsi14: rsi14,
      macd: macdObj ? macdObj.macd : null,
      macdSignal: macdObj ? macdObj.signal : null,
      macdHist: macdObj ? macdObj.hist : null,
      macdHistNorm: macdObj ? macdObj.histNorm : null,
      atr14: atr14,
      atrPct: atrObj ? atrObj.atrPct : null,
      rangeExpansion: atrObj ? atrObj.rangeExpansion : null,
      clv: clv,
      ker20: ker20,
      vr5: vr5,
      vr10: vr10,
      vr21: vr21,
      tsmom21: tsmom21,
      tsmom63: tsmom63,
      tsmom126: tsmom126,
      tsmom252: tsmom252,
      rvol20: rvol,
      amihudIlliq20: amihud,
      donchian5: pos5,
      donchian20: pos20,
      donchian63: pos63,
      donchian252: pos252,
      profileMode: profile ? profile.mode : null,
      poc: profile && profile.mode === 'volume' ? profile.poc : null,
      val: profile && profile.mode === 'volume' ? profile.val : null,
      vah: profile && profile.mode === 'volume' ? profile.vah : null,
      tpoPoc: profile && profile.mode === 'tpo' ? profile.tpoPoc : null,
      tpoVal: profile && profile.mode === 'tpo' ? profile.tpoVal : null,
      tpoVah: profile && profile.mode === 'tpo' ? profile.tpoVah : null,
      profileCoverage: profile ? profile.coverage : null,
      distToPocAtr: profile ? profile.distToPocAtr : null,
      profile: profile,
      risk63: risk63,
      risk252: risk252,
      trendRegime: trendRegime
    };
  }

  // =========================================================================
  // 5. LEDOIT-WOLF COVARIANCE, FACTOR BETA & CORRELATIONS (SECTION 5)
  // =========================================================================

  function jacobiEigenvalues(mat) {
    var n = mat.length;
    if (!n) return [];
    var A = mat.map(function (row) { return row.slice(); });
    for (var iter = 0; iter < 60 * n * n; iter += 1) {
      var maxVal = 0, p = 0, q = 1;
      for (var i = 0; i < n; i += 1) {
        for (var j = i + 1; j < n; j += 1) {
          var v = Math.abs(A[i][j]);
          if (v > maxVal) { maxVal = v; p = i; q = j; }
        }
      }
      if (maxVal < 1e-12) break;
      var diff = A[q][q] - A[p][p];
      var t;
      if (Math.abs(A[p][q]) < Math.abs(diff) * 1e-36) {
        t = A[p][q] / diff;
      } else {
        var phi = diff / (2 * A[p][q]);
        t = 1 / (Math.abs(phi) + Math.sqrt(phi * phi + 1));
        if (phi < 0) t = -t;
      }
      var c = 1 / Math.sqrt(1 + t * t);
      var s = t * c;
      var tau = s / (1 + c);
      var h = t * A[p][q];
      A[p][p] -= h;
      A[q][q] += h;
      A[p][q] = 0;
      A[q][p] = 0;
      for (var r = 0; r < n; r += 1) {
        if (r !== p && r !== q) {
          var arp = A[r][p];
          var arq = A[r][q];
          A[r][p] = arp - s * (arq + arp * tau);
          A[p][r] = A[r][p];
          A[r][q] = arq + s * (arp - arq * tau);
          A[q][r] = A[r][q];
        }
      }
    }
    var vals = [];
    for (var k = 0; k < n; k += 1) vals.push(A[k][k]);
    vals.sort(function (a, b) { return b - a; });
    return vals;
  }

  /**
   * Analytical Ledoit-Wolf (2004) constant-correlation shrinkage covariance.
   * rows: T x N array of returns (Huberized before estimation).
   */
  function ledoitWolfCovariance(rows) {
    if (!Array.isArray(rows) || rows.length < 3) return null;
    var T = rows.length;
    var N = rows[0].length;
    if (!N) return null;

    // Huberize each column independently at ±5 sigma_MAD
    var cols = [];
    for (var j = 0; j < N; j += 1) {
      var col = [];
      for (var i = 0; i < T; i += 1) col.push(rows[i][j]);
      cols.push(huberizeReturns(col, 5));
    }
    var means = cols.map(function (c) { return mean(c) || 0; });
    var X = [];
    for (var ti = 0; ti < T; ti += 1) {
      var row = [];
      for (var nj = 0; nj < N; nj += 1) row.push(cols[nj][ti] - means[nj]);
      X.push(row);
    }

    // Sample covariance S = (X'X) / T
    var S = Array.from({ length: N }, function () { return new Array(N).fill(0); });
    for (var t = 0; t < T; t += 1) {
      for (var a = 0; a < N; a += 1) {
        for (var b = a; b < N; b += 1) {
          S[a][b] += X[t][a] * X[t][b];
        }
      }
    }
    for (var a2 = 0; a2 < N; a2 += 1) {
      for (var b2 = a2; b2 < N; b2 += 1) {
        S[a2][b2] /= T;
        S[b2][a2] = S[a2][b2];
      }
    }

    // Average pairwise correlation rBar
    var rSum = 0, rCount = 0;
    for (var i1 = 0; i1 < N; i1 += 1) {
      for (var j1 = i1 + 1; j1 < N; j1 += 1) {
        var denom = Math.sqrt(Math.max(0, S[i1][i1] * S[j1][j1]));
        if (denom > 1e-18) { rSum += S[i1][j1] / denom; rCount += 1; }
      }
    }
    var rBar = rCount > 0 ? rSum / rCount : 0;

    // Constant-correlation target F
    var F = Array.from({ length: N }, function () { return new Array(N).fill(0); });
    for (var fi = 0; fi < N; fi += 1) {
      for (var fj = 0; fj < N; fj += 1) {
        F[fi][fj] = fi === fj ? S[fi][fi] : rBar * Math.sqrt(Math.max(0, S[fi][fi] * S[fj][fj]));
      }
    }

    // Ledoit-Wolf pi, rho, gamma
    var piHat = 0;
    var rhoHat = 0;
    for (var i2 = 0; i2 < N; i2 += 1) {
      for (var j2 = 0; j2 < N; j2 += 1) {
        var pSum = 0;
        for (var tt = 0; tt < T; tt += 1) {
          var dev = X[tt][i2] * X[tt][j2] - S[i2][j2];
          pSum += dev * dev;
        }
        var piIJ = pSum / T;
        piHat += piIJ;
        if (i2 === j2) {
          rhoHat += piIJ;
        } else {
          var si = S[i2][i2], sj = S[j2][j2];
          if (si > 1e-18 && sj > 1e-18) {
            var thII = 0, thJJ = 0;
            for (var tt2 = 0; tt2 < T; tt2 += 1) {
              thII += (X[tt2][i2] * X[tt2][i2] - si) * (X[tt2][i2] * X[tt2][j2] - S[i2][j2]);
              thJJ += (X[tt2][j2] * X[tt2][j2] - sj) * (X[tt2][i2] * X[tt2][j2] - S[i2][j2]);
            }
            thII /= T; thJJ /= T;
            rhoHat += 0.5 * rBar * (Math.sqrt(sj / si) * thII + Math.sqrt(si / sj) * thJJ);
          }
        }
      }
    }
    var gammaHat = 0;
    for (var gi = 0; gi < N; gi += 1) {
      for (var gj = 0; gj < N; gj += 1) {
        var df = F[gi][gj] - S[gi][gj];
        gammaHat += df * df;
      }
    }
    var kappa = gammaHat > 1e-24 ? (piHat - rhoHat) / gammaHat : 0;
    var delta = Math.max(0, Math.min(1, kappa / T));

    var cov = Array.from({ length: N }, function () { return new Array(N).fill(0); });
    for (var ci = 0; ci < N; ci += 1) {
      for (var cj = 0; cj < N; cj += 1) {
        cov[ci][cj] = (1 - delta) * S[ci][cj] + delta * F[ci][cj];
      }
    }
    var corr = Array.from({ length: N }, function () { return new Array(N).fill(0); });
    for (var ri = 0; ri < N; ri += 1) {
      for (var rj = 0; rj < N; rj += 1) {
        if (ri === rj) corr[ri][rj] = 1.0;
        else {
          var dCorr = Math.sqrt(Math.max(0, cov[ri][ri] * cov[rj][rj]));
          corr[ri][rj] = dCorr > 1e-18 ? Math.max(-1, Math.min(1, cov[ri][rj] / dCorr)) : 0;
        }
      }
    }

    var eigs = jacobiEigenvalues(corr);
    var trace = N;
    var ar1 = trace > 0 && eigs.length >= 1 ? eigs[0] / trace : null;
    var ar2 = trace > 0 && eigs.length >= 2 ? (eigs[0] + eigs[1]) / trace : ar1;

    return {
      cov: cov,
      corr: corr,
      delta: delta,
      rBar: rBar,
      nEff: T,
      lowSample: T < 20,
      eigenvalues: eigs,
      absorptionRatio1: ar1,
      absorptionRatio2: ar2
    };
  }

  /**
   * UTC-date inner-joined Ledoit-Wolf correlation matrix with deltaRho (20D - 120D) & absorption ratio.
   */
  function computeCrossAssetCorrelations(seriesMap, windowDays) {
    var win = Number.isInteger(windowDays) && windowDays >= 10 ? windowDays : 63;
    var inputKeys = Object.keys(seriesMap || {}).filter(function (k) {
      return Array.isArray(seriesMap[k]) && seriesMap[k].length >= 10;
    });
    if (inputKeys.length < 2) {
      return { keys: inputKeys, matrix: {}, deltaRho: {}, windowDays: win, nEff: 0, lowSample: true, delta: null, absorptionRatio1: null, absorptionRatio2: null };
    }
    var joined = innerJoinByDate(
      inputKeys.reduce(function (acc, k) { acc[k] = seriesMap[k]; return acc; }, {})
    );
    var totalReturns = Math.max(0, joined.dates.length - 1);
    if (totalReturns < 8) {
      return { keys: inputKeys, matrix: {}, deltaRho: {}, windowDays: win, nEff: totalReturns, lowSample: true, delta: null, absorptionRatio1: null, absorptionRatio2: null };
    }

    function buildRows(nBars) {
      var startIdx = Math.max(0, joined.dates.length - (nBars + 1));
      var rows = [];
      for (var t = startIdx + 1; t < joined.dates.length; t += 1) {
        var r = [];
        for (var j = 0; j < inputKeys.length; j += 1) {
          var p0 = joined.series[inputKeys[j]][t - 1];
          var p1 = joined.series[inputKeys[j]][t];
          r.push(Math.log(p1 / p0));
        }
        rows.push(r);
      }
      return rows;
    }

    var lw = ledoitWolfCovariance(buildRows(win));
    var lw20 = totalReturns >= 20 ? ledoitWolfCovariance(buildRows(20)) : null;
    var lw120 = totalReturns >= 60 ? ledoitWolfCovariance(buildRows(Math.min(120, totalReturns))) : null;

    var matrix = {};
    var deltaRho = {};
    inputKeys.forEach(function (k1, i) {
      matrix[k1] = {};
      deltaRho[k1] = {};
      inputKeys.forEach(function (k2, j) {
        matrix[k1][k2] = lw ? lw.corr[i][j] : null;
        deltaRho[k1][k2] = (lw20 && lw120) ? (lw20.corr[i][j] - lw120.corr[i][j]) : null;
      });
    });

    return {
      keys: inputKeys,
      matrix: matrix,
      deltaRho: deltaRho,
      windowDays: win,
      nEff: lw ? lw.nEff : 0,
      lowSample: lw ? lw.lowSample : true,
      delta: lw ? lw.delta : null,
      eigenvalues: lw ? lw.eigenvalues : [],
      absorptionRatio1: lw ? lw.absorptionRatio1 : null,
      absorptionRatio2: lw ? lw.absorptionRatio2 : null
    };
  }

  /**
   * Rolling Factor Beta & Idiosyncratic Residual (Section 5.2).
   * Vasicek/Blume shrinkage toward prior=1.0 for single equities.
   */
  function computeFactorBeta(assetCandles, benchCandles, opts) {
    var win = (opts && opts.windowDays) || 63;
    var A = (opts && opts.annualizationDays) || 252;
    var priorBeta = (opts && Number.isFinite(toFiniteNumber(opts.priorBeta))) ? opts.priorBeta : 1.0;
    var priorVar = (opts && Number.isFinite(toFiniteNumber(opts.priorVar))) ? opts.priorVar : 0.25;
    if (!Array.isArray(assetCandles) || !Array.isArray(benchCandles)) return null;
    var joined = innerJoinByDate({ asset: assetCandles, bench: benchCandles });
    if (joined.dates.length < 22) return null;
    var startIdx = Math.max(0, joined.dates.length - (win + 1));
    var rA = [], rM = [];
    for (var i = startIdx + 1; i < joined.dates.length; i += 1) {
      rA.push(Math.log(joined.series.asset[i] / joined.series.asset[i - 1]));
      rM.push(Math.log(joined.series.bench[i] / joined.series.bench[i - 1]));
    }
    var hA = huberizeReturns(rA, 5);
    var hM = huberizeReturns(rM, 5);
    var n = hA.length;
    if (n < 20) return null;

    var mA = mean(hA), mM = mean(hM);
    var cov = 0, varM = 0, varA = 0;
    for (var t = 0; t < n; t += 1) {
      var da = hA[t] - mA, dm = hM[t] - mM;
      cov += da * dm;
      varM += dm * dm;
      varA += da * da;
    }
    cov /= (n - 1); varM /= (n - 1); varA /= (n - 1);
    if (varM <= 1e-18) return null;
    var olsBeta = cov / varM;
    var alpha = mA - olsBeta * mM;

    var resids = [];
    var ssRes = 0;
    for (var k = 0; k < n; k += 1) {
      var e = hA[k] - (alpha + olsBeta * hM[k]);
      resids.push(e);
      ssRes += e * e;
    }
    var residVarDaily = ssRes / Math.max(1, n - 2);
    var betaSe2 = residVarDaily / Math.max(1e-18, varM * (n - 1));
    var wPrior = betaSe2 / (betaSe2 + priorVar);
    var shrunkBeta = wPrior * priorBeta + (1 - wPrior) * olsBeta;
    var r2 = varA > 1e-18 ? Math.max(0, Math.min(1, (cov * cov) / (varA * varM))) : 0;

    // Upside / Downside beta
    function condBeta(pred) {
      var x = [], y = [];
      for (var ii = 0; ii < n; ii += 1) {
        if (pred(hM[ii])) { x.push(hM[ii]); y.push(hA[ii]); }
      }
      if (x.length < 8) return null;
      var mx = mean(x), my = mean(y), c = 0, v = 0;
      for (var jj = 0; jj < x.length; jj += 1) {
        c += (x[jj] - mx) * (y[jj] - my);
        v += (x[jj] - mx) * (x[jj] - mx);
      }
      return v > 1e-18 ? c / v : null;
    }
    var downBeta = condBeta(function (m) { return m < 0; });
    var upBeta = condBeta(function (m) { return m > 0; });
    var sigmaIdioLag = stdDev(resids.slice(0, -1), 1);
    var zIdio = (sigmaIdioLag && sigmaIdioLag > 0) ? resids[resids.length - 1] / sigmaIdioLag : null;

    return {
      nEff: n,
      lowSample: n < 20,
      olsBeta: olsBeta,
      beta: shrunkBeta,
      downBeta: downBeta,
      upBeta: upBeta,
      r2: r2,
      alphaAnn: alpha * A,
      sigmaIdio: Math.sqrt(residVarDaily * A),
      zIdio: zIdio
    };
  }

  // =========================================================================
  // 6. REGIME DETECTION, LINEAR/ORDINAL MODELS & CALIBRATION (SECTION 6)
  // =========================================================================

  function solveLinearSystem(A, b) {
    var n = b.length;
    var M = A.map(function (row, i) { return row.slice().concat([b[i]]); });
    for (var col = 0; col < n; col += 1) {
      var pivotRow = col;
      var maxAbs = Math.abs(M[col][col]);
      for (var r = col + 1; r < n; r += 1) {
        if (Math.abs(M[r][col]) > maxAbs) { maxAbs = Math.abs(M[r][col]); pivotRow = r; }
      }
      if (maxAbs < 1e-14) return new Array(n).fill(0);
      if (pivotRow !== col) { var tmp = M[col]; M[col] = M[pivotRow]; M[pivotRow] = tmp; }
      var piv = M[col][col];
      for (var j = col; j <= n; j += 1) M[col][j] /= piv;
      for (var r2 = 0; r2 < n; r2 += 1) {
        if (r2 === col) continue;
        var f = M[r2][col];
        for (var j2 = col; j2 <= n; j2 += 1) M[r2][j2] -= f * M[col][j2];
      }
    }
    return M.map(function (row) { return row[n]; });
  }

  /**
   * Orthogonalize y against x inside training fold: resid = y - (a + b * x).
   */
  function fitOrthogonalizer(x, y) {
    var mx = mean(x), my = mean(y);
    if (mx === null || my === null) return { intercept: 0, slope: 0 };
    var num = 0, den = 0;
    for (var i = 0; i < x.length; i += 1) {
      var xi = toFiniteNumber(x[i]), yi = toFiniteNumber(y[i]);
      if (!Number.isFinite(xi) || !Number.isFinite(yi)) continue;
      num += (xi - mx) * (yi - my);
      den += (xi - mx) * (xi - mx);
    }
    var slope = den > 1e-18 ? num / den : 0;
    return { intercept: my - slope * mx, slope: slope };
  }

  function applyOrthogonalizer(model, xVal, yVal) {
    var xi = toFiniteNumber(xVal), yi = toFiniteNumber(yVal);
    if (!Number.isFinite(xi) || !Number.isFinite(yi)) return null;
    return yi - (model.intercept + model.slope * xi);
  }

  function fitRidgeRegression(X, y, lambda) {
    var lam = Number.isFinite(toFiniteNumber(lambda)) ? lambda : 1.0;
    if (!Array.isArray(X) || !X.length || X.length !== y.length) return null;
    var n = X.length;
    var p = X[0].length;
    var d = p + 1; // intercept at index 0 (unpenalized)
    var XtX = Array.from({ length: d }, function () { return new Array(d).fill(0); });
    var Xty = new Array(d).fill(0);
    for (var i = 0; i < n; i += 1) {
      var row = [1].concat(X[i]);
      for (var a = 0; a < d; a += 1) {
        Xty[a] += row[a] * y[i];
        for (var b = a; b < d; b += 1) {
          XtX[a][b] += row[a] * row[b];
        }
      }
    }
    for (var a2 = 0; a2 < d; a2 += 1) {
      for (var b2 = 0; b2 < a2; b2 += 1) XtX[a2][b2] = XtX[b2][a2];
      if (a2 > 0) XtX[a2][a2] += lam;
    }
    var coefs = solveLinearSystem(XtX, Xty);
    var intercept = coefs[0];
    var coef = coefs.slice(1);
    var ssRes = 0;
    for (var r = 0; r < n; r += 1) {
      var pred = intercept;
      for (var j = 0; j < p; j += 1) pred += coef[j] * X[r][j];
      ssRes += (y[r] - pred) * (y[r] - pred);
    }
    return { intercept: intercept, coef: coef, residVar: ssRes / Math.max(1, n - d) };
  }

  function sigmoid(z) {
    var c = Math.max(-35, Math.min(35, z));
    return 1 / (1 + Math.exp(-c));
  }

  /**
   * Strongly L2-regularized Cumulative-Link Ordinal Logistic Regression:
   *   logit P(y <= k | x) = alpha_k - beta^T x,   y in {0=BEARISH, 1=FLAT, 2=BULLISH}
   */
  function fitOrdinalLogistic(X, y, lambda, opts) {
    if (!Array.isArray(X) || !X.length || X.length !== y.length) return null;
    var n = X.length;
    var p = X[0].length;
    var lam = Number.isFinite(toFiniteNumber(lambda)) ? lambda : 50;
    var lr = (opts && opts.lr) || 0.08;
    var epochs = (opts && opts.epochs) || 500;

    // Empirical base-rate initialization for thresholds alpha0 < alpha1
    var c0 = 0, c1 = 0, c2 = 0;
    for (var ci = 0; ci < n; ci += 1) {
      if (y[ci] === 0) c0 += 1;
      else if (y[ci] === 1) c1 += 1;
      else c2 += 1;
    }
    var p0Init = Math.max(1e-4, Math.min(1 - 1e-4, c0 / n));
    var p01Init = Math.max(p0Init + 1e-4, Math.min(1 - 1e-4, (c0 + c1) / n));
    var a0 = Math.log(p0Init / (1 - p0Init));
    var gap = Math.log(Math.max(1e-4, Math.log(p01Init / (1 - p01Init)) - a0)); // softplus-like positive gap
    var beta = new Array(p).fill(0);

    for (var ep = 0; ep < epochs; ep += 1) {
      var ga0 = 0, ggap = 0;
      var gb = new Array(p).fill(0);
      var eg = Math.exp(Math.max(-20, Math.min(20, gap)));
      var a1 = a0 + Math.log1p(eg);
      var softplusDeriv = eg / (1 + eg);

      for (var i = 0; i < n; i += 1) {
        var eta = 0;
        var xi = X[i];
        for (var j = 0; j < p; j += 1) eta += beta[j] * xi[j];
        var z0 = a0 - eta;
        var z1 = a1 - eta;
        var F0 = sigmoid(z0);
        var F1 = sigmoid(z1);
        var dF0 = F0 * (1 - F0);
        var dF1 = F1 * (1 - F1);

        var pr0 = Math.max(1e-12, F0);
        var pr1 = Math.max(1e-12, F1 - F0);
        var pr2 = Math.max(1e-12, 1 - F1);

        var dLossDz0 = 0, dLossDz1 = 0;
        if (y[i] === 0) {
          dLossDz0 = -dF0 / pr0;
        } else if (y[i] === 1) {
          dLossDz0 = dF0 / pr1;
          dLossDz1 = -dF1 / pr1;
        } else {
          dLossDz1 = dF1 / pr2;
        }
        ga0 += dLossDz0 + dLossDz1;
        ggap += dLossDz1 * softplusDeriv;
        var dEta = -(dLossDz0 + dLossDz1);
        for (var j2 = 0; j2 < p; j2 += 1) gb[j2] += dEta * xi[j2];
      }
      a0 -= lr * (ga0 / n);
      gap -= lr * (ggap / n);
      for (var j3 = 0; j3 < p; j3 += 1) {
        beta[j3] -= lr * (gb[j3] / n + (lam / n) * beta[j3]);
      }
    }
    var a1Final = a0 + Math.log1p(Math.exp(Math.max(-20, Math.min(20, gap))));
    return {
      alpha: [a0, a1Final],
      beta: beta,
      lambda: lam,
      baseRate: [c0 / n, c1 / n, c2 / n],
      nTrain: n,
      nFeatures: p,
      temperature: 1.0
    };
  }

  function predictOrdinalLogistic(model, x, temperature) {
    if (!model || !Array.isArray(model.alpha) || !Array.isArray(model.beta)) return null;
    var T = Number.isFinite(toFiniteNumber(temperature)) && temperature > 0
      ? temperature
      : (Number.isFinite(toFiniteNumber(model.temperature)) && model.temperature > 0 ? model.temperature : 1.0);
    var eta = 0;
    for (var j = 0; j < model.beta.length; j += 1) {
      var xv = Array.isArray(x) ? toFiniteNumber(x[j]) : 0;
      if (Number.isFinite(xv)) eta += model.beta[j] * xv;
    }
    var F0 = sigmoid((model.alpha[0] - eta) / T);
    var F1 = Math.max(F0, sigmoid((model.alpha[1] - eta) / T));
    var pBear = F0;
    var pFlat = Math.max(0, F1 - F0);
    var pBull = Math.max(0, 1 - F1);
    var s = pBear + pFlat + pBull;
    if (s <= 0) return [1 / 3, 1 / 3, 1 / 3];
    // Order returned: [bearish, flat, bullish]
    return [pBear / s, pFlat / s, pBull / s];
  }

  function fitTemperatureScaling(model, Xcal, yCal) {
    if (!model || !Array.isArray(Xcal) || Xcal.length < 15) return 1.0;
    var bestT = 1.0;
    var bestLoss = Infinity;
    for (var ti = 0.25; ti <= 5.0; ti += 0.05) {
      var loss = 0;
      for (var i = 0; i < Xcal.length; i += 1) {
        var pr = predictOrdinalLogistic(model, Xcal[i], ti);
        loss += -Math.log(Math.max(1e-12, pr[yCal[i]]));
      }
      if (loss < bestLoss) { bestLoss = loss; bestT = ti; }
    }
    return roundNum(bestT, 2);
  }

  /**
   * Trading-day turn-of-month flag: last 1 trading day + first 3 trading days of each month.
   * Never uses calendar day >= 29 || day <= 3!
   */
  function tradingDayTurnOfMonthFlags(dates) {
    if (!Array.isArray(dates) || !dates.length) return [];
    var n = dates.length;
    var ym = dates.map(function (d) { return String(d).slice(0, 7); });
    var flags = new Array(n).fill(0);
    var start = 0;
    while (start < n) {
      var end = start;
      while (end + 1 < n && ym[end + 1] === ym[start]) end += 1;
      // First 3 trading days of this month (skip start === 0 if month might be truncated? No, still mark first 3 visible)
      for (var i = start; i <= Math.min(end, start + 2); i += 1) flags[i] = 1;
      // Last 1 trading day of this month (only if we know the next bar is a different month, or if we inspect full calendar)
      if (end < n - 1) flags[end] = 1;
      start = end + 1;
    }
    return flags;
  }

  /**
   * Largest-remainder integer rounding summing to 100 WITHOUT arbitrary clamping.
   */
  function largestRemainderRound(probs) {
    var total = probs.reduce(function (s, v) { return s + v; }, 0);
    var norm = total > 0 ? probs.map(function (v) { return (v / total) * 100; }) : probs.map(function () { return 100 / probs.length; });
    var floors = norm.map(function (v) { return Math.floor(v); });
    var rem = norm.map(function (v, i) { return { i: i, r: v - floors[i] }; });
    var diff = 100 - floors.reduce(function (s, v) { return s + v; }, 0);
    rem.sort(function (a, b) { return b.r - a.r; });
    for (var k = 0; k < diff && k < rem.length; k += 1) floors[rem[k].i] += 1;
    return floors;
  }

  /**
   * Calibrated, un-clamped directional regime probabilities (Section 6.2).
   * Strictly obeys the skill gate: if no trained model is active or skillActive === false,
   * returns the empirical base rate (never fabricated magic weights/biases/clamps).
   */
  function computeRegimeProbabilities(opts) {
    var model = opts && opts.model;
    var baseRateInput = opts && Array.isArray(opts.baseRate) && opts.baseRate.length === 3
      ? opts.baseRate
      : (model && Array.isArray(model.baseRate) && model.baseRate.length === 3 ? model.baseRate : [1 / 3, 1 / 3, 1 / 3]);
    // Ensure baseRate is [bearish, flat, bullish] summing to 1.0
    var brSum = baseRateInput[0] + baseRateInput[1] + baseRateInput[2];
    var baseProbs = brSum > 0 ? baseRateInput.map(function (v) { return Math.max(0, v) / brSum; }) : [1 / 3, 1 / 3, 1 / 3];

    var skillActive = Boolean(model && model.skillActive === true && Array.isArray(model.beta) && Array.isArray(opts && opts.features));
    var probs = skillActive ? predictOrdinalLogistic(model, opts.features, model.temperature) : baseProbs;
    if (!probs || probs.some(function (v) { return !Number.isFinite(v); })) {
      probs = baseProbs;
      skillActive = false;
    }

    var pBear = probs[0];
    var pFlat = probs[1];
    var pBull = probs[2];
    var ints = largestRemainderRound([pBull, pFlat, pBear]);
    var bullishPct = ints[0];
    var flatPct = ints[1];
    var bearishPct = ints[2];

    var sortedDec = [pBull, pFlat, pBear].sort(function (a, b) { return b - a; });
    var leadMargin = sortedDec[0] - sortedDec[1];
    var dirMargin = Math.abs(pBull - pBear);
    var MIN_LEAD_MARGIN = 0.05; // 5 pp over runner-up
    var MIN_DIR_MARGIN = 0.08;  // 8 pp Bull vs Bear gap

    var primaryRegime, primaryLabel, primaryProb, secondaryText;
    if (!skillActive) {
      primaryRegime = 'FLAT';
      primaryLabel = 'No Edge';
      primaryProb = flatPct;
      secondaryText = 'Bullish: ' + bullishPct + '% | Flat: ' + flatPct + '% | Bearish: ' + bearishPct + '%';
    } else if (leadMargin < MIN_LEAD_MARGIN) {
      primaryRegime = 'FLAT';
      primaryLabel = 'Mixed';
      primaryProb = flatPct;
      secondaryText = 'Bullish: ' + bullishPct + '% | Flat: ' + flatPct + '% | Bearish: ' + bearishPct + '%';
    } else if (pBull > pFlat && pBull > pBear && dirMargin >= MIN_DIR_MARGIN) {
      primaryRegime = 'BULLISH'; primaryLabel = 'Bullish'; primaryProb = bullishPct;
      secondaryText = 'Flat: ' + flatPct + '% | Bearish: ' + bearishPct + '%';
    } else if (pBear > pFlat && pBear > pBull && dirMargin >= MIN_DIR_MARGIN) {
      primaryRegime = 'BEARISH'; primaryLabel = 'Bearish'; primaryProb = bearishPct;
      secondaryText = 'Flat: ' + flatPct + '% | Bullish: ' + bullishPct + '%';
    } else {
      primaryRegime = 'FLAT';
      primaryLabel = pFlat >= pBull && pFlat >= pBear ? 'Flat' : 'Mixed';
      primaryProb = flatPct;
      secondaryText = 'Bullish: ' + bullishPct + '% | Bearish: ' + bearishPct + '%';
    }

    var driverLine = skillActive
      ? 'Calibrated ordinal model (skill gate active, BSS ' + (model.bss !== undefined ? (model.bss * 100).toFixed(2) + '%' : 'positive') + ') • ' + secondaryText
      : 'No positive OOS directional skill — showing empirical base rate (' + secondaryText + ').';

    return {
      // Exact un-clamped decimals summing to 1.0 ± 1e-9
      probs: { bearish: pBear, flat: pFlat, bullish: pBull },
      skillActive: skillActive,
      leadMargin: roundNum(leadMargin, 4),
      // Display-rounded integers summing to 100 (largest remainder)
      regimeProbs: { bullish: bullishPct, flat: flatPct, bearish: bearishPct },
      regimeType: primaryRegime,
      bullishProb: bullishPct,
      flatProb: flatPct,
      bearishProb: bearishPct,
      primaryRegime: primaryRegime,
      primaryLabel: primaryLabel,
      primaryProb: primaryProb,
      secondaryText: secondaryText,
      driverLine: driverLine,
      dirScore: skillActive ? roundNum(pBull - pBear, 4) : 0
    };
  }

  function resolveRegimeProbs(d) {
    var rp = d && d.regimeProbs;
    var rProb = d && d.regimeProbabilities;
    if (rp && Number.isFinite(rp.bullish) && Number.isFinite(rp.flat) && Number.isFinite(rp.bearish) &&
        Math.abs(rp.bullish + rp.flat + rp.bearish - 100) <= 1) {
      var skill = Boolean(rProb && rProb.skillActive);
      var pRegime = (rProb && rProb.primaryRegime) ? rProb.primaryRegime : 'FLAT';
      var pLabel = (rProb && rProb.primaryLabel) ? rProb.primaryLabel : (skill ? pRegime : 'No Edge');
      var pProb = (rProb && Number.isFinite(rProb.primaryProb)) ? rProb.primaryProb : rp.flat;
      if (!skill) { pRegime = 'FLAT'; pLabel = 'No Edge'; }
      return {
        bullish: rp.bullish, flat: rp.flat, bearish: rp.bearish,
        primaryRegime: pRegime,
        primaryLabel: pLabel,
        primaryProb: pProb,
        skillActive: skill,
        driverLine: (rProb && rProb.driverLine) || ''
      };
    }
    return {
      bullish: 33, flat: 34, bearish: 33,
      primaryRegime: 'FLAT', primaryLabel: 'No Edge', primaryProb: 34, skillActive: false,
      driverLine: 'Empirical prior — awaiting validated model.'
    };
  }

  // =========================================================================
  // 7. SENTIMENT, TF-IDF DEDUP, UNIT-SAFE DELTAS & COMPOSITE F&G (SECTION 7)
  // =========================================================================

  var LM_POS = new Set([
    'rally', 'rallies', 'surge', 'surges', 'gain', 'gains', 'rebound', 'rebounds', 'beat', 'beats',
    'dovish', 'inflow', 'inflows', 'boom', 'upgrade', 'upgraded', 'easing', 'truce', 'ceasefire',
    'breakout', 'optimism', 'recovery', 'stimulus', 'soars', 'soar', 'jumps', 'jump', 'strong',
    'growth', 'profit', 'record', 'expansion', 'cut', 'cuts', 'cool', 'cools', 'cooling', 'ease', 'eases'
  ]);
  var LM_NEG = new Set([
    'selloff', 'plunge', 'plunges', 'drop', 'drops', 'fall', 'falls', 'slump', 'slumps', 'sink',
    'sinks', 'hawkish', 'tariff', 'tariffs', 'outflow', 'outflows', 'war', 'conflict', 'recession',
    'downgrade', 'downgraded', 'warning', 'default', 'crash', 'slide', 'slides', 'fear', 'fears',
    'deterioration', 'tumble', 'tumbles', 'spike', 'spikes', 'hike', 'hikes', 'deficit', 'loss', 'losses',
    'miss', 'misses', 'weak', 'slowdown', 'contraction', 'layoffs', 'sanction', 'sanctions'
  ]);
  var NEGATORS = new Set(['not', 'no', 'never', 'less', 'avoid', 'avoids', 'below', 'unlikely', 'without', 'ease', 'eases', 'cool', 'cools', 'easing', 'cooling', 'fade', 'fades']);

  var EVENT_SENSITIVITY = {
    inflation_cool: { us: 1, india: 1, crypto: 1, commodities: -0.2, rates: 1, usd: -1 },
    inflation_hot: { us: -1, india: -1, crypto: -1, commodities: 0.4, rates: -1, usd: 1 },
    oil_spike: { us: -0.6, india: -1, crypto: -0.3, commodities: 1, brent: 1, wti: 1 },
    rate_cut: { us: 1, india: 0.8, crypto: 1, commodities: 0.6, gold: 1, usd: -1 },
    rate_hike: { us: -1, india: -0.8, crypto: -1, commodities: -0.6, gold: -0.8, usd: 1 }
  };

  function computeNewsSentiment(items, opts) {
    if (!Array.isArray(items) || !items.length) return 0;
    var market = (opts && opts.market) || 'us';
    var nowMs = (opts && toFiniteNumber(opts.nowMs)) || Date.now();
    var halfLifeHrs = (opts && toFiniteNumber(opts.halfLifeHrs)) || 8;
    var tau = halfLifeHrs / Math.LN2;
    var wSum = 0, scoreSum = 0;

    for (var i = 0; i < items.length; i += 1) {
      var it = items[i];
      var txt = typeof it === 'string' ? it : ((it && it.title ? it.title : '') + ' ' + (it && it.summary ? it.summary : ''));
      if (!txt.trim()) continue;
      var tokens = txt.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
      var itemScore = 0, hits = 0;
      for (var t = 0; t < tokens.length; t += 1) {
        var tok = tokens[t];
        var pol = LM_POS.has(tok) ? 1 : (LM_NEG.has(tok) ? -1 : 0);
        if (pol === 0) continue;
        // 4-token negation / diminisher scope
        var negated = false;
        for (var back = 1; back <= 4 && t - back >= 0; back += 1) {
          if (NEGATORS.has(tokens[t - back]) && tokens[t - back] !== tok) { negated = true; break; }
        }
        itemScore += negated ? -0.75 * pol : pol;
        hits += 1;
      }
      // Event x asset sensitivity adjustment
      var lc = txt.toLowerCase();
      var sens = 1.0;
      if (/inflation.*(cool|ease|slow|drop|below)/.test(lc) && EVENT_SENSITIVITY.inflation_cool[market] !== undefined) {
        itemScore += EVENT_SENSITIVITY.inflation_cool[market]; hits += 1;
      } else if (/inflation.*(hot|rise|jump|above|reacceler)/.test(lc) && EVENT_SENSITIVITY.inflation_hot[market] !== undefined) {
        itemScore += EVENT_SENSITIVITY.inflation_hot[market]; hits += 1;
      }
      if (/(oil|crude|brent).*(spike|surge|jump)/.test(lc) && EVENT_SENSITIVITY.oil_spike[market] !== undefined) {
        itemScore += EVENT_SENSITIVITY.oil_spike[market]; hits += 1;
      }
      if (/rate cut|cuts? rates?/.test(lc) && EVENT_SENSITIVITY.rate_cut[market] !== undefined) {
        itemScore += EVENT_SENSITIVITY.rate_cut[market]; hits += 1;
      } else if (/rate hike|raises? rates?|hikes? rates?/.test(lc) && EVENT_SENSITIVITY.rate_hike[market] !== undefined) {
        itemScore += EVENT_SENSITIVITY.rate_hike[market]; hits += 1;
      }
      if (hits === 0) continue;
      var ageHrs = 0;
      if (it && typeof it === 'object' && it.pubTs) {
        var ts = typeof it.pubTs === 'number' ? it.pubTs : Date.parse(it.pubTs);
        if (Number.isFinite(ts)) ageHrs = Math.max(0, (nowMs - ts) / 3600000);
      }
      var recencyW = Math.exp(-ageHrs / tau) * sens;
      scoreSum += Math.max(-1, Math.min(1, itemScore / hits)) * recencyW;
      wSum += recencyW;
    }
    return wSum > 0 ? Math.max(-1, Math.min(1, scoreSum / wSum)) : 0;
  }

  var STOP_WORDS = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
    'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has',
    'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can',
    'this', 'that', 'these', 'those', 'it', 'its', 'over', 'after', 'amid', 'new', 'says',
    'say', 'said', 'how', 'why', 'what', 'when', 'who', 'into', 'out', 'up', 'down', 'more'
  ]);

  function tokenizeWords(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) {
      return w.length > 2 && !STOP_WORDS.has(w);
    });
  }

  /**
   * Normalized TF-IDF cosine similarity deduplication (Section 7).
   */
  function deduplicateNews(items, threshold) {
    var limit = typeof threshold === 'number' ? threshold : 0.45;
    if (!Array.isArray(items) || !items.length) return [];
    var docs = items.map(function (it) { return tokenizeWords((it.title || '') + ' ' + (it.summary || '')); });
    var N = docs.length;
    var df = Object.create(null);
    docs.forEach(function (toks) {
      var seen = new Set(toks);
      seen.forEach(function (w) { df[w] = (df[w] || 0) + 1; });
    });
    var vecs = docs.map(function (toks) {
      var tf = Object.create(null);
      toks.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      var v = Object.create(null);
      var norm2 = 0;
      Object.keys(tf).forEach(function (w) {
        var idf = Math.log((N + 1) / ((df[w] || 0) + 1)) + 1;
        var val = (tf[w] / Math.max(1, toks.length)) * idf;
        v[w] = val;
        norm2 += val * val;
      });
      var norm = Math.sqrt(norm2);
      if (norm > 0) Object.keys(v).forEach(function (w) { v[w] /= norm; });
      return v;
    });
    function cosine(a, b) {
      var sum = 0;
      var keys = Object.keys(a);
      for (var i = 0; i < keys.length; i += 1) {
        if (b[keys[i]]) sum += a[keys[i]] * b[keys[i]];
      }
      return sum;
    }
    var kept = [], keptVecs = [];
    for (var i = 0; i < items.length; i += 1) {
      var dup = false;
      for (var j = 0; j < keptVecs.length; j += 1) {
        if (cosine(vecs[i], keptVecs[j]) >= limit) { dup = true; break; }
      }
      if (!dup) { kept.push(items[i]); keptVecs.push(vecs[i]); }
    }
    return kept;
  }

  function formatDriverDeltaValue(num, maxDec) {
    var dec = Math.min(2, Math.max(0, maxDec));
    var fixed = num.toFixed(dec);
    return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  }

  /**
   * Unit-safe numeric delta extractor (Section 7):
   * Percentage-point transitions like "2.3% -> 2.5%" MUST emit "+0.2 pp" & "+20 bps", NEVER "+0.2%".
   */
  function extractDriverDelta(text) {
    if (!text) return null;
    var s = String(text).replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return null;
    var decCount = function (str) {
      var idx = str.indexOf('.');
      return idx === -1 ? 0 : str.length - idx - 1;
    };

    var mToFrom = s.match(/\b(?:climbed|rose|risen|increased|jumped|surged|edged up|moved up|fell|dropped|slipped|declined|decreased|edged down|moved down|eased|changed|to)?\s*to\s+(\d+(?:\.\d+)?)\s*%\s+from\s+(\d+(?:\.\d+)?)\s*%/i);
    if (mToFrom) {
      var toVal = parseFloat(mToFrom[1]), fromVal = parseFloat(mToFrom[2]);
      if (Number.isFinite(toVal) && Number.isFinite(fromVal)) {
        var diff = toVal - fromVal;
        var bps = Math.round(diff * 100);
        var dec = Math.max(decCount(mToFrom[1]), decCount(mToFrom[2]), 1);
        var sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
        return {
          value: roundNum(diff, dec),
          bps: bps,
          unit: 'pp',
          label: sign + formatDriverDeltaValue(Math.abs(diff), dec) + ' pp',
          bpsLabel: (bps > 0 ? '+' : '') + bps + ' bps',
          detail: mToFrom[2] + '% → ' + mToFrom[1] + '%',
          direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
        };
      }
    }

    var mFromTo = s.match(/\bfrom\s+(\d+(?:\.\d+)?)\s*%\s+to\s+(\d+(?:\.\d+)?)\s*%/i);
    if (mFromTo) {
      var fVal = parseFloat(mFromTo[1]), tVal = parseFloat(mFromTo[2]);
      if (Number.isFinite(fVal) && Number.isFinite(tVal)) {
        var d2 = tVal - fVal;
        var bps2 = Math.round(d2 * 100);
        var dec2 = Math.max(decCount(mFromTo[1]), decCount(mFromTo[2]), 1);
        var s2 = d2 > 0 ? '+' : d2 < 0 ? '-' : '';
        return {
          value: roundNum(d2, dec2),
          bps: bps2,
          unit: 'pp',
          label: s2 + formatDriverDeltaValue(Math.abs(d2), dec2) + ' pp',
          bpsLabel: (bps2 > 0 ? '+' : '') + bps2 + ' bps',
          detail: mFromTo[1] + '% → ' + mFromTo[2] + '%',
          direction: d2 > 0 ? 'up' : d2 < 0 ? 'down' : 'flat'
        };
      }
    }

    var mArrow = s.match(/(\d+(?:\.\d+)?)\s*%\s*(?:→|->)\s*(\d+(?:\.\d+)?)\s*%/);
    if (mArrow) {
      var a0 = parseFloat(mArrow[1]), a1 = parseFloat(mArrow[2]);
      if (Number.isFinite(a0) && Number.isFinite(a1)) {
        var da = a1 - a0;
        var bpsA = Math.round(da * 100);
        var decA = Math.max(decCount(mArrow[1]), decCount(mArrow[2]), 1);
        var sa = da > 0 ? '+' : da < 0 ? '-' : '';
        return {
          value: roundNum(da, decA),
          bps: bpsA,
          unit: 'pp',
          label: sa + formatDriverDeltaValue(Math.abs(da), decA) + ' pp',
          bpsLabel: (bpsA > 0 ? '+' : '') + bpsA + ' bps',
          detail: mArrow[1] + '% → ' + mArrow[2] + '%',
          direction: da > 0 ? 'up' : da < 0 ? 'down' : 'flat'
        };
      }
    }

    var upRe = /\b(?:up|rose|risen|gained?|gains?\s+of|rallied|climbed|jumped|surged|soared|added|higher\s+by|increased|advanced)\s+(?:by\s+|about\s+|nearly\s+|over\s+|more\s+than\s+|up\s+to\s+)?(\d+(?:\.\d+)?)\s*%/i;
    var downRe = /\b(?:down|fell|fallen|dropped|slipped|slid|declined|lost|shed|tumbled|plunged|off|lower\s+by|decreased|retreated)\s+(?:by\s+|about\s+|nearly\s+|over\s+|more\s+than\s+|up\s+to\s+)?(\d+(?:\.\d+)?)\s*%/i;
    var mUp = upRe.exec(s);
    var mDown = downRe.exec(s);
    if (mUp && (!mDown || mUp.index <= mDown.index)) {
      var uv = parseFloat(mUp[1]);
      if (Number.isFinite(uv)) return { value: uv, unit: '%', label: '+' + formatDriverDeltaValue(uv, decCount(mUp[1])) + '%', detail: '', direction: 'up' };
    }
    if (mDown) {
      var dv = parseFloat(mDown[1]);
      if (Number.isFinite(dv)) return { value: -dv, unit: '%', label: '-' + formatDriverDeltaValue(dv, decCount(mDown[1])) + '%', detail: '', direction: 'down' };
    }

    var mSigned = s.match(/(^|[\s(])([+-]\d+(?:\.\d+)?)\s*%/);
    if (mSigned) {
      var sv = parseFloat(mSigned[2]);
      if (Number.isFinite(sv)) return { value: sv, unit: '%', label: (sv > 0 ? '+' : sv < 0 ? '-' : '') + formatDriverDeltaValue(Math.abs(sv), decCount(mSigned[2].replace(/^[+-]/, ''))) + '%', detail: '', direction: sv > 0 ? 'up' : sv < 0 ? 'down' : 'flat' };
    }

    var mBps = s.match(/\b(hike[sd]?|raised?|increased?|up|rose|cut|lowered?|decreased?|down|fell)\b(?:\s+[\w'-]+){0,3}\s+(?:by\s+)?(\d{1,4})\s*(?:bps|basis points)\b/i)
      || s.match(/\b(?:by\s+)?(\d{1,4})\s*(?:bps|basis points)\b/i);
    if (mBps) {
      var hasVerb = mBps.length === 3;
      var bpsV = parseInt(hasVerb ? mBps[2] : mBps[1], 10);
      var verb = hasVerb ? (mBps[1] || '').toLowerCase() : '';
      var isDown = /^(cut|lowered?|decreased?|down|fell)$/.test(verb);
      if (Number.isFinite(bpsV) && bpsV > 0) return { value: isDown ? -bpsV : bpsV, bps: isDown ? -bpsV : bpsV, unit: 'bps', label: (isDown ? '-' : '+') + bpsV + ' bps', detail: '', direction: isDown ? 'down' : 'up' };
    }
    return null;
  }

  /**
   * Composite Fear & Greed [0, 100]: equal-weight mean of trailing 252D percentile ranks
   * across orthogonal signals (e.g., [-VIX, -VIX/VIX3M, HYG-IEF, RSP-SPY, TSMOM_21, pos_252D]).
   */
  function computeCompositeFearGreed(percentileRanks) {
    if (!Array.isArray(percentileRanks)) return null;
    var valid = percentileRanks.map(toFiniteNumber).filter(function (v) { return Number.isFinite(v) && v >= 0 && v <= 1; });
    if (!valid.length) return null;
    return Math.round(mean(valid) * 100);
  }

  function getSentimentLabel(score) {
    var parsed = toFiniteNumber(score);
    if (!Number.isFinite(parsed)) return 'Unavailable';
    var s = Math.max(0, Math.min(100, Math.round(parsed)));
    var band = s < 25 ? 'Extreme Fear' : s < 45 ? 'Fear' : s <= 55 ? 'Neutral' : s < 75 ? 'Greed' : 'Extreme Greed';
    return band + ' (' + s + '/100)';
  }

  // Compatibility wrapper when only raw VIX/vol is passed; returns null when missing.
  function computeMarketSentiment(vix, changePct, baselineVix) {
    var v = toFiniteNumber(vix);
    var base = toFiniteNumber(baselineVix);
    if (!Number.isFinite(v) || !Number.isFinite(base) || base <= 0) return null;
    var chg = toFiniteNumber(changePct);
    if (!Number.isFinite(chg)) chg = 0;
    var score = 50 - ((v - base) / base) * 40 + chg * 5;
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  // =========================================================================
  // 8. VALIDATION, BACKTEST & SIGNIFICANCE PROTOCOLS (SECTION 8)
  // =========================================================================

  function purgedEmbargoedSplits(dates, opts) {
    var minTrain = (opts && opts.minTrainDays) || 252;
    var step = (opts && opts.stepDays) || 63;
    var horizon = (opts && opts.horizon) || 1;
    var embargo = (opts && opts.embargoDays) || 5;
    var splits = [];
    var n = dates.length;
    for (var valStart = minTrain + horizon + embargo; valStart + step <= n; valStart += step) {
      var trainEndExclusive = valStart - horizon - embargo;
      if (trainEndExclusive < minTrain) continue;
      splits.push({
        trainStart: 0,
        trainEnd: trainEndExclusive,
        valStart: valStart,
        valEnd: Math.min(n, valStart + step),
        trainStartDate: dates[0],
        trainEndDate: dates[trainEndExclusive - 1],
        valStartDate: dates[valStart],
        valEndDate: dates[Math.min(n, valStart + step) - 1]
      });
    }
    return splits;
  }

  function brierScore(probsList, labels) {
    if (!probsList.length || probsList.length !== labels.length) return null;
    var sum = 0;
    for (var i = 0; i < probsList.length; i += 1) {
      var p = probsList[i];
      if (Array.isArray(p)) {
        for (var k = 0; k < p.length; k += 1) {
          var yk = labels[i] === k ? 1 : 0;
          sum += (p[k] - yk) * (p[k] - yk);
        }
      } else {
        sum += (p - labels[i]) * (p - labels[i]);
      }
    }
    return sum / probsList.length;
  }

  function brierSkillScore(modelBs, priorBs) {
    if (!Number.isFinite(modelBs) || !Number.isFinite(priorBs) || priorBs <= 0) return null;
    return 1 - modelBs / priorBs;
  }

  function logLoss(probsList, labels) {
    if (!probsList.length || probsList.length !== labels.length) return null;
    var sum = 0;
    for (var i = 0; i < probsList.length; i += 1) {
      var p = probsList[i];
      var prob = Array.isArray(p) ? p[labels[i]] : (labels[i] === 1 ? p : 1 - p);
      sum += -Math.log(Math.max(1e-12, Math.min(1, prob)));
    }
    return sum / probsList.length;
  }

  function logLossSkillScore(modelLl, priorLl) {
    if (!Number.isFinite(modelLl) || !Number.isFinite(priorLl) || priorLl <= 0) return null;
    return 1 - modelLl / priorLl;
  }

  function spearmanIC(x, y) {
    if (!Array.isArray(x) || !Array.isArray(y) || x.length < 5 || x.length !== y.length) return null;
    function ranks(arr) {
      var idx = arr.map(function (v, i) { return { v: v, i: i }; }).sort(function (a, b) { return a.v - b.v; });
      var r = new Array(arr.length);
      var i = 0;
      while (i < idx.length) {
        var j = i;
        while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j += 1;
        var avgR = 0.5 * (i + j) + 1;
        for (var k = i; k <= j; k += 1) r[idx[k].i] = avgR;
        i = j + 1;
      }
      return r;
    }
    var rx = ranks(x), ry = ranks(y);
    var mx = mean(rx), my = mean(ry);
    var num = 0, dx = 0, dy = 0;
    for (var i = 0; i < rx.length; i += 1) {
      num += (rx[i] - mx) * (ry[i] - my);
      dx += (rx[i] - mx) * (rx[i] - mx);
      dy += (ry[i] - my) * (ry[i] - my);
    }
    var den = Math.sqrt(dx * dy);
    return den > 0 ? num / den : 0;
  }

  function wilsonCI(successes, total, z) {
    var zz = z || 1.959963984540054;
    if (!total || total <= 0) return { p: null, low: null, high: null };
    var p = successes / total;
    var denom = 1 + (zz * zz) / total;
    var center = (p + (zz * zz) / (2 * total)) / denom;
    var margin = (zz * Math.sqrt((p * (1 - p) + (zz * zz) / (4 * total)) / total)) / denom;
    return { p: p, low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
  }

  function kupiecPOF(exceedances, total, expectedRate) {
    if (!total || expectedRate <= 0 || expectedRate >= 1) return null;
    var x = exceedances;
    var pHat = x / total;
    var eps = 1e-12;
    var lnL0 = (total - x) * Math.log(1 - expectedRate) + x * Math.log(expectedRate);
    var lnL1 = (total - x) * Math.log(Math.max(eps, 1 - pHat)) + x * Math.log(Math.max(eps, pHat));
    var lr = Math.max(0, -2 * (lnL0 - lnL1));
    var pVal = 1 - chi2Cdf(lr, 1);
    return { observedRate: pHat, expectedRate: expectedRate, exceedances: x, total: total, lrStat: lr, pValue: pVal, pass95: pVal >= 0.05 };
  }

  function christoffersenIndependence(breachFlags) {
    if (!Array.isArray(breachFlags) || breachFlags.length < 10) return null;
    var n00 = 0, n01 = 0, n10 = 0, n11 = 0;
    for (var i = 1; i < breachFlags.length; i += 1) {
      var prev = breachFlags[i - 1] ? 1 : 0;
      var cur = breachFlags[i] ? 1 : 0;
      if (prev === 0 && cur === 0) n00 += 1;
      else if (prev === 0 && cur === 1) n01 += 1;
      else if (prev === 1 && cur === 0) n10 += 1;
      else n11 += 1;
    }
    var eps = 1e-12;
    var pi0 = (n00 + n01) > 0 ? n01 / (n00 + n01) : 0;
    var pi1 = (n10 + n11) > 0 ? n11 / (n10 + n11) : 0;
    var pi = (n01 + n11) / Math.max(1, n00 + n01 + n10 + n11);
    var lnL0 = (n00 + n10) * Math.log(Math.max(eps, 1 - pi)) + (n01 + n11) * Math.log(Math.max(eps, pi));
    var lnL1 = n00 * Math.log(Math.max(eps, 1 - pi0)) + n01 * Math.log(Math.max(eps, pi0))
             + n10 * Math.log(Math.max(eps, 1 - pi1)) + n11 * Math.log(Math.max(eps, pi1));
    var lr = Math.max(0, -2 * (lnL0 - lnL1));
    var pVal = 1 - chi2Cdf(lr, 1);
    return { lrStat: lr, pValue: pVal, pass95: pVal >= 0.05, counts: { n00: n00, n01: n01, n10: n10, n11: n11 } };
  }

  /**
   * Diebold-Mariano test with Newey-West HAC variance on loss differentials (d = L_model - L_prior).
   * Negative dmStat means model has LOWER loss than prior.
   */
  function dieboldMarianoHAC(lossModel, lossPrior, lag) {
    if (!Array.isArray(lossModel) || lossModel.length < 10 || lossModel.length !== lossPrior.length) return null;
    var n = lossModel.length;
    var d = lossModel.map(function (v, i) { return v - lossPrior[i]; });
    var dBar = mean(d);
    var L = Number.isInteger(lag) && lag >= 0 ? lag : Math.max(0, Math.floor(Math.pow(n, 1 / 3)) - 1);
    var g0 = 0;
    for (var i = 0; i < n; i += 1) g0 += (d[i] - dBar) * (d[i] - dBar);
    g0 /= n;
    var lrv = g0;
    for (var k = 1; k <= L; k += 1) {
      var gk = 0;
      for (var t = k; t < n; t += 1) gk += (d[t] - dBar) * (d[t - k] - dBar);
      gk /= n;
      var w = 1 - k / (L + 1);
      lrv += 2 * w * gk;
    }
    var se = Math.sqrt(Math.max(1e-24, lrv / n));
    var stat = dBar / se;
    var pTwoSided = 2 * (1 - normCdf(Math.abs(stat)));
    return { meanDiff: dBar, dmStat: stat, pValue: pTwoSided, hacLag: L };
  }

  function stationaryBlockBootstrapCI(values, metricFn, opts) {
    if (!Array.isArray(values) || values.length < 20) return { low: null, high: null, point: null };
    var B = (opts && opts.iterations) || 300;
    var avgBlock = (opts && opts.avgBlock) || 15;
    var pGeom = 1 / avgBlock;
    var n = values.length;
    var seed = (opts && opts.seed) || 42;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    var point = metricFn(values);
    var samples = [];
    for (var b = 0; b < B; b += 1) {
      var draw = new Array(n);
      var idx = Math.floor(rand() * n);
      for (var i = 0; i < n; i += 1) {
        if (i > 0 && rand() < pGeom) idx = Math.floor(rand() * n);
        else idx = (idx + 1) % n;
        draw[i] = values[idx];
      }
      var m = metricFn(draw);
      if (Number.isFinite(m)) samples.push(m);
    }
    if (!samples.length) return { low: null, high: null, point: point };
    samples.sort(function (a, b) { return a - b; });
    return {
      point: point,
      low: samples[Math.floor(0.025 * samples.length)],
      high: samples[Math.min(samples.length - 1, Math.floor(0.975 * samples.length))]
    };
  }

  function deflatedSharpeRatio(sharpeHat, nTrials, nObs, skew, excessKurt) {
    if (!Number.isFinite(sharpeHat) || nObs < 10 || nTrials < 1) return null;
    var gammaEM = 0.5772156649;
    var sr0 = nTrials > 1
      ? ((1 - gammaEM) * normInv(1 - 1 / nTrials) + gammaEM * normInv(1 - 1 / (nTrials * Math.E))) / Math.sqrt(nObs)
      : 0;
    var S = Number.isFinite(skew) ? skew : 0;
    var K = Number.isFinite(excessKurt) ? excessKurt : 0;
    var varSr = (1 - S * sharpeHat + ((K + 2) / 4) * sharpeHat * sharpeHat) / Math.max(1, nObs - 1);
    var z = (sharpeHat - sr0) / Math.sqrt(Math.max(1e-18, varSr));
    return { dsr: normCdf(z), zScore: z, expectedMaxSr: sr0 };
  }

  // =========================================================================
  // 9. MEEUS ELP2000/82 EPHEMERIS & SUNRISE-ANCHORED PANCHANG (SECTION 9)
  // =========================================================================

  var ASTRO_SIGNS = [
    { key: 'ARIES', glyph: '♈', vedic: 'Mesha (Aries)', western: 'Aries', element: 'Fire', ruler: 'Mars (Mangal)', color: 'Coral Red', hex: '#ef4444', num: 9, nakshatras: [{ name: 'Ashwini', padas: [1, 2, 3, 4] }, { name: 'Bharani', padas: [1, 2, 3, 4] }, { name: 'Krittika', padas: [1] }] },
    { key: 'TAURUS', glyph: '♉', vedic: 'Vrishabha (Taurus)', western: 'Taurus', element: 'Earth', ruler: 'Venus (Shukra)', color: 'Light Cream', hex: '#f5f0dc', num: 6, nakshatras: [{ name: 'Krittika', padas: [2, 3, 4] }, { name: 'Rohini', padas: [1, 2, 3, 4] }, { name: 'Mrigashira', padas: [1, 2] }] },
    { key: 'GEMINI', glyph: '♊', vedic: 'Mithuna (Gemini)', western: 'Gemini', element: 'Air', ruler: 'Mercury (Budha)', color: 'Mint Green', hex: '#34d399', num: 5, nakshatras: [{ name: 'Mrigashira', padas: [3, 4] }, { name: 'Ardra', padas: [1, 2, 3, 4] }, { name: 'Punarvasu', padas: [1, 2, 3] }] },
    { key: 'CANCER', glyph: '♋', vedic: 'Karka (Cancer)', western: 'Cancer', element: 'Water', ruler: 'Moon (Chandra)', color: 'Pearl White', hex: '#f1f5f9', num: 2, nakshatras: [{ name: 'Punarvasu', padas: [4] }, { name: 'Pushya', padas: [1, 2, 3, 4] }, { name: 'Ashlesha', padas: [1, 2, 3, 4] }] },
    { key: 'LEO', glyph: '♌', vedic: 'Simha (Leo)', western: 'Leo', element: 'Fire', ruler: 'Sun (Surya)', color: 'Warm Gold', hex: '#f59e0b', num: 1, nakshatras: [{ name: 'Magha', padas: [1, 2, 3, 4] }, { name: 'Purva Phalguni', padas: [1, 2, 3, 4] }, { name: 'Uttara Phalguni', padas: [1] }] },
    { key: 'VIRGO', glyph: '♍', vedic: 'Kanya (Virgo)', western: 'Virgo', element: 'Earth', ruler: 'Mercury (Budha)', color: 'Sage Green', hex: '#84cc16', num: 5, nakshatras: [{ name: 'Uttara Phalguni', padas: [2, 3, 4] }, { name: 'Hasta', padas: [1, 2, 3, 4] }, { name: 'Chitra', padas: [1, 2] }] },
    { key: 'LIBRA', glyph: '♎', vedic: 'Tula (Libra)', western: 'Libra', element: 'Air', ruler: 'Venus (Shukra)', color: 'Sky Blue', hex: '#38bdf8', num: 6, nakshatras: [{ name: 'Chitra', padas: [3, 4] }, { name: 'Swati', padas: [1, 2, 3, 4] }, { name: 'Vishakha', padas: [1, 2, 3] }] },
    { key: 'SCORPIO', glyph: '♏', vedic: 'Vrishchika (Scorpio)', western: 'Scorpio', element: 'Water', ruler: 'Mars (Mangal)', color: 'Deep Crimson', hex: '#be123c', num: 9, nakshatras: [{ name: 'Vishakha', padas: [4] }, { name: 'Anuradha', padas: [1, 2, 3, 4] }, { name: 'Jyeshtha', padas: [1, 2, 3, 4] }] },
    { key: 'SAGITTARIUS', glyph: '♐', vedic: 'Dhanus (Sagittarius)', western: 'Sagittarius', element: 'Fire', ruler: 'Jupiter (Guru)', color: 'Saffron Yellow', hex: '#eab308', num: 3, nakshatras: [{ name: 'Mula', padas: [1, 2, 3, 4] }, { name: 'Purva Ashadha', padas: [1, 2, 3, 4] }, { name: 'Uttara Ashadha', padas: [1] }] },
    { key: 'CAPRICORN', glyph: '♑', vedic: 'Makara (Capricorn)', western: 'Capricorn', element: 'Earth', ruler: 'Saturn (Shani)', color: 'Slate Blue', hex: '#475569', num: 8, nakshatras: [{ name: 'Uttara Ashadha', padas: [2, 3, 4] }, { name: 'Shravana', padas: [1, 2, 3, 4] }, { name: 'Dhanishta', padas: [1, 2] }] },
    { key: 'AQUARIUS', glyph: '♒', vedic: 'Kumbha (Aquarius)', western: 'Aquarius', element: 'Air', ruler: 'Saturn (Shani)', color: 'Electric Indigo', hex: '#6366f1', num: 8, nakshatras: [{ name: 'Dhanishta', padas: [3, 4] }, { name: 'Shatabhisha', padas: [1, 2, 3, 4] }, { name: 'Purva Bhadrapada', padas: [1, 2, 3] }] },
    { key: 'PISCES', glyph: '♓', vedic: 'Meena (Pisces)', western: 'Pisces', element: 'Water', ruler: 'Jupiter (Guru)', color: 'Seafoam', hex: '#2dd4bf', num: 3, nakshatras: [{ name: 'Purva Bhadrapada', padas: [4] }, { name: 'Uttara Bhadrapada', padas: [1, 2, 3, 4] }, { name: 'Revati', padas: [1, 2, 3, 4] }] }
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

  var YOGAS = [
    'Vishkumbha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula',
    'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyan',
    'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti'
  ];

  var KARANA_MOVING = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti'];
  var VARA_LORDS = ['Surya (Sun)', 'Chandra (Moon)', 'Mangala (Mars)', 'Budha (Mercury)', 'Guru (Jupiter)', 'Shukra (Venus)', 'Shani (Saturn)'];

  function degMod360(d) { return ((d % 360) + 360) % 360; }
  function degToRad(d) { return (d * Math.PI) / 180; }

  function julianDay(date) {
    var ms = date instanceof Date ? date.getTime() : (typeof date === 'number' ? date : Date.parse(date));
    return ms / 86400000 + 2440587.5;
  }

  function lahiriAyanamsha(jd) {
    return 23.8531 + 0.0139697 * ((jd - 2451545.0) / 365.25);
  }

  /**
   * Meeus Astronomical Algorithms Ch. 47 truncated ELP2000/82 lunar longitude.
   */
  function meeusMoonLongitude(jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    var Lp = degMod360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000);
    var D = degMod360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000);
    var M = degMod360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000);
    var Mp = degMod360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000);
    var F = degMod360(93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000);
    var E = 1 - 0.002516 * T - 0.0000074 * T2;
    var E2 = E * E;
    var A1 = degMod360(119.75 + 131.849 * T);
    var A2 = degMod360(53.09 + 479264.290 * T);

    // [D, M, Mp, F, coeff (in 1e-6 deg)] — Meeus Table 47.A principal terms
    var terms = [
      [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618],
      [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066],
      [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
      [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980],
      [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
      [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
      [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689],
      [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390], [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236],
      [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
      [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892]
    ];

    var sumL = 0;
    for (var i = 0; i < terms.length; i += 1) {
      var tr = terms[i];
      var arg = degToRad(tr[0] * D + tr[1] * M + tr[2] * Mp + tr[3] * F);
      var mAbs = Math.abs(tr[1]);
      var mult = mAbs === 1 ? E : (mAbs === 2 ? E2 : 1);
      sumL += tr[4] * mult * Math.sin(arg);
    }
    // Additive corrections (Venus, Jupiter, flattening of Earth)
    sumL += 3958 * Math.sin(degToRad(A1)) + 1962 * Math.sin(degToRad(Lp - F)) + 318 * Math.sin(degToRad(A2));
    return degMod360(Lp + sumL / 1e6);
  }

  /**
   * Meeus Ch. 25 solar apparent/true longitude with equation of center.
   */
  function meeusSunLongitude(jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var T2 = T * T;
    var L0 = degMod360(280.46646 + 36000.76983 * T + 0.0003032 * T2);
    var M = degMod360(357.52911 + 35999.05029 * T - 0.0001537 * T2);
    var Mr = degToRad(M);
    var C = (1.914602 - 0.004817 * T - 0.000014 * T2) * Math.sin(Mr)
          + (0.019993 - 0.000101 * T) * Math.sin(2 * Mr)
          + 0.000289 * Math.sin(3 * Mr);
    var omega = degMod360(125.04 - 1934.136 * T);
    var lambdaApp = L0 + C - 0.00569 - 0.00478 * Math.sin(degToRad(omega));
    return degMod360(lambdaApp);
  }

  /**
   * Approximate NOAA sunrise/sunset UTC timestamps for IST reference (Chennai 13.0827N, 80.2707E).
   */
  var REF_LOCATION = { name: 'Chennai, IN', lat: 13.0827, lon: 80.2707, tz: 'Asia/Kolkata' };

  function computeSolarEventUtcMs(istYmd, latDeg, lonDeg, isSunset) {
    var lat = latDeg === undefined ? REF_LOCATION.lat : latDeg;
    var lon = lonDeg === undefined ? REF_LOCATION.lon : lonDeg;
    var parts = istYmd.split('-').map(Number);
    var noonUtc = Date.UTC(parts[0], parts[1] - 1, parts[2], 6, 30, 0); // ~12:00 IST
    var jd0 = Date.UTC(parts[0], 0, 1) / 86400000;
    var dayOfYear = Math.floor(noonUtc / 86400000 - jd0) + 1;
    var gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
    var eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
      - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    var decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
      - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
      - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    var zenith = degToRad(90.833);
    var latR = degToRad(lat);
    var cosHa = (Math.cos(zenith) / (Math.cos(latR) * Math.cos(decl))) - Math.tan(latR) * Math.tan(decl);
    cosHa = Math.max(-1, Math.min(1, cosHa));
    var haDeg = (Math.acos(cosHa) * 180) / Math.PI;
    var minUtc = 720 - 4 * (lon + (isSunset ? -haDeg : haDeg)) - eqtime;
    return Date.UTC(parts[0], parts[1] - 1, parts[2], 0, 0, 0) + minUtc * 60000;
  }

  function computeSunriseUtcMs(istYmd, latDeg, lonDeg) {
    return computeSolarEventUtcMs(istYmd, latDeg, lonDeg, false);
  }

  function computeSunsetUtcMs(istYmd, latDeg, lonDeg) {
    return computeSolarEventUtcMs(istYmd, latDeg, lonDeg, true);
  }

  // JPL Standish J2000 low-precision Keplerian elements [a0,aDot,e0,eDot,I0,IDot,L0,LDot,wBar0,wBarDot,Om0,OmDot]
  var ORBIT_ELEMENTS = {
    mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    venus:   [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    earth:   [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0],
    mars:    [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    saturn:  [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794]
  };

  function helioXYZEcliptic(el, T) {
    var a = el[0] + el[1] * T;
    var e = el[2] + el[3] * T;
    var I = degToRad(el[4] + el[5] * T);
    var L = el[6] + el[7] * T;
    var wBar = el[8] + el[9] * T;
    var Om = degToRad(el[10] + el[11] * T);
    var w = degToRad(wBar - (el[10] + el[11] * T));
    var M = degMod360(L - wBar);
    if (M > 180) M -= 360;
    var Mr = degToRad(M);
    // Solve Kepler's equation E - e*sin(E) = M via Newton-Raphson
    var E = Mr + e * Math.sin(Mr);
    for (var k = 0; k < 6; k += 1) {
      E -= (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
    }
    var xp = a * (Math.cos(E) - e);
    var yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    var cw = Math.cos(w), sw = Math.sin(w);
    var cO = Math.cos(Om), sO = Math.sin(Om);
    var cI = Math.cos(I), sI = Math.sin(I);
    return {
      x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      z: (sw * sI) * xp + (cw * sI) * yp
    };
  }

  function geocentricPlanetLon(key, jd) {
    var T = (jd - 2451545.0) / 36525.0;
    var ePos = helioXYZEcliptic(ORBIT_ELEMENTS.earth, T);
    var pPos = helioXYZEcliptic(ORBIT_ELEMENTS[key], T);
    return degMod360((Math.atan2(pPos.y - ePos.y, pPos.x - ePos.x) * 180) / Math.PI);
  }

  function formatSignDegMin(lon) {
    var norm = degMod360(lon);
    var idx = Math.floor(norm / 30) % 12;
    var inSign = norm - idx * 30;
    var deg = Math.floor(inSign);
    var min = Math.floor((inSign - deg) * 60);
    var sign = ASTRO_SIGNS[idx];
    return {
      signKey: sign.key,
      signName: sign.western,
      signShort: sign.western.slice(0, 3),
      vedicSign: sign.vedic.split(' (')[0],
      deg: deg,
      min: min,
      text: sign.western.slice(0, 3) + ' ' + deg + '°' + (min < 10 ? '0' : '') + min + '′'
    };
  }

  function computePlanetaryPositions(dateOrJd) {
    var jd = typeof dateOrJd === 'number' && dateOrJd > 2000000 ? dateOrJd : julianDay(dateOrJd || new Date());
    var ayan = lahiriAyanamsha(jd);
    var T = (jd - 2451545.0) / 36525.0;
    var rahuTrop = degMod360(125.04452 - 1934.136261 * T + 0.0020708 * T * T);
    var defs = [
      { key: 'sun', name: 'Sun', glyph: '☉', fn: function (j) { return meeusSunLongitude(j); }, alwaysDirect: true },
      { key: 'moon', name: 'Moon', glyph: '☽', fn: function (j) { return meeusMoonLongitude(j); }, alwaysDirect: true },
      { key: 'mercury', name: 'Mercury', glyph: '☿', fn: function (j) { return geocentricPlanetLon('mercury', j); } },
      { key: 'venus', name: 'Venus', glyph: '♀', fn: function (j) { return geocentricPlanetLon('venus', j); } },
      { key: 'mars', name: 'Mars', glyph: '♂', fn: function (j) { return geocentricPlanetLon('mars', j); } },
      { key: 'jupiter', name: 'Jupiter', glyph: '♃', fn: function (j) { return geocentricPlanetLon('jupiter', j); } },
      { key: 'saturn', name: 'Saturn', glyph: '♄', fn: function (j) { return geocentricPlanetLon('saturn', j); } },
      { key: 'rahu', name: 'Rahu', glyph: '☊', fn: function () { return rahuTrop; }, alwaysRetro: true }
    ];
    return defs.map(function (df) {
      var trop = df.fn(jd);
      var sid = degMod360(trop - ayan);
      var speed = 0;
      if (df.alwaysDirect) speed = 1;
      else if (df.alwaysRetro) speed = -0.053;
      else {
        var next = df.fn(jd + 0.5);
        var prev = df.fn(jd - 0.5);
        var diff = next - prev;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        speed = diff;
      }
      return {
        key: df.key,
        name: df.name,
        glyph: df.glyph,
        tropical: roundNum(trop, 2),
        sidereal: roundNum(sid, 2),
        tropPos: formatSignDegMin(trop),
        sidPos: formatSignDegMin(sid),
        retrograde: !df.alwaysDirect && speed < 0
      };
    });
  }

  function findNextElongationUtc(startJd, targetDeg) {
    var diffFn = function (j) {
      var e = degMod360(meeusMoonLongitude(j) - meeusSunLongitude(j)) - targetDeg;
      if (e > 180) e -= 360;
      if (e < -180) e += 360;
      return e;
    };
    var step = 0.5;
    var j0 = startJd;
    var v0 = diffFn(j0);
    for (var i = 0; i < 68; i += 1) {
      var j1 = j0 + step;
      var v1 = diffFn(j1);
      if (v0 < 0 && v1 >= 0) {
        var lo = j0, hi = j1;
        for (var b = 0; b < 16; b += 1) {
          var mid = (lo + hi) * 0.5;
          if (diffFn(mid) < 0) lo = mid; else hi = mid;
        }
        return new Date((((lo + hi) * 0.5) - 2440587.5) * 86400000).toISOString();
      }
      j0 = j1;
      v0 = v1;
    }
    return null;
  }

  function computeNextLunarEvents(dateOrJd) {
    var jd = typeof dateOrJd === 'number' && dateOrJd > 2000000 ? dateOrJd : julianDay(dateOrJd || new Date());
    var nowMs = (jd - 2440587.5) * 86400000;
    var nextNewUtc = findNextElongationUtc(jd, 0);
    var nextFullUtc = findNextElongationUtc(jd, 180);
    return {
      nextNewUtc: nextNewUtc,
      nextFullUtc: nextFullUtc,
      daysToNew: nextNewUtc ? roundNum((Date.parse(nextNewUtc) - nowMs) / 86400000, 1) : null,
      daysToFull: nextFullUtc ? roundNum((Date.parse(nextFullUtc) - nowMs) / 86400000, 1) : null
    };
  }

  // Weekday (0=Sun..6=Sat) 1/8th-of-daylight segment indices (1-based) for Rahu Kalam
  var RAHU_SEGMENT = [8, 2, 7, 5, 6, 4, 3];

  function getKaranaName(karanaIdx) {
    if (karanaIdx === 0) return 'Kimstughna';
    if (karanaIdx === 57) return 'Shakuni';
    if (karanaIdx === 58) return 'Chatushpada';
    if (karanaIdx === 59) return 'Naga';
    return KARANA_MOVING[(karanaIdx - 1) % 7];
  }

  function computePanchang(date) {
    var dt = date instanceof Date ? date : (date ? new Date(date) : new Date());
    if (Number.isNaN(dt.getTime())) dt = new Date();
    var iso = new Intl.DateTimeFormat('en-CA', { timeZone: REF_LOCATION.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
    var dayLabel = new Intl.DateTimeFormat('en-GB', {
      timeZone: REF_LOCATION.tz, weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    }).format(dt);

    // Anchor Vara & daylight windows to Chennai (13.0827N, 80.2707E) sunrise/sunset
    var sunriseMs = computeSunriseUtcMs(iso, REF_LOCATION.lat, REF_LOCATION.lon);
    var sunsetMs = computeSunsetUtcMs(iso, REF_LOCATION.lat, REF_LOCATION.lon);
    var dayLenMs = Math.max(0, sunsetMs - sunriseMs);
    var p = iso.split('-').map(Number);
    var baseWd = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12, 0, 0)).getUTCDay();
    var varaIdx = dt.getTime() < sunriseMs ? (baseWd + 6) % 7 : baseWd;
    var segMs = dayLenMs / 8;
    var rahuIdx = RAHU_SEGMENT[baseWd] - 1;
    var solarNoonMs = sunriseMs + dayLenMs / 2;

    var jd = julianDay(dt);
    var ayan = lahiriAyanamsha(jd);
    var lamMoon = meeusMoonLongitude(jd);
    var lamSun = meeusSunLongitude(jd);
    var moonSid = degMod360(lamMoon - ayan);
    var sunSid = degMod360(lamSun - ayan);

    var elong = degMod360(lamMoon - lamSun);
    var tithiIdx = Math.floor(elong / 12) % 30;
    var karanaIdx = Math.floor(elong / 6) % 60;
    var nakSpan = 40 / 3;
    var nakIdx = Math.floor(moonSid / nakSpan) % 27;
    var pada = Math.floor((moonSid % nakSpan) / (10 / 3)) + 1;
    var rashiIdx = Math.floor(moonSid / 30) % 12;
    var yogaIdx = Math.floor(degMod360(moonSid + sunSid) / nakSpan) % 27;
    var paksha = tithiIdx < 15 ? 'Shukla' : 'Krishna';
    var lunarEvents = computeNextLunarEvents(jd);
    var planets = computePlanetaryPositions(jd);

    return {
      iso: iso,
      dayLabel: dayLabel,
      location: REF_LOCATION.name,
      lat: REF_LOCATION.lat,
      lon: REF_LOCATION.lon,
      sunriseUtc: new Date(sunriseMs).toISOString(),
      sunsetUtc: new Date(sunsetMs).toISOString(),
      dayLengthMin: Math.round(dayLenMs / 60000),
      rahuKalam: {
        startUtc: new Date(sunriseMs + rahuIdx * segMs).toISOString(),
        endUtc: new Date(sunriseMs + (rahuIdx + 1) * segMs).toISOString()
      },
      abhijitMuhurat: {
        startUtc: new Date(solarNoonMs - 24 * 60000).toISOString(),
        endUtc: new Date(solarNoonMs + 24 * 60000).toISOString()
      },
      moonLongitude: roundNum(lamMoon, 4),
      sunLongitude: roundNum(lamSun, 4),
      ayanamsha: roundNum(ayan, 4),
      siderealMoon: roundNum(moonSid, 4),
      siderealSun: roundNum(sunSid, 4),
      elongation: roundNum(elong, 2),
      tithiIdx: tithiIdx,
      tithi: paksha + ' ' + TITHIS[tithiIdx],
      paksha: paksha,
      nakshatraIdx: nakIdx,
      transitNakshatra: NAKSHATRAS[nakIdx],
      transitPada: pada,
      transitRashi: ASTRO_SIGNS[rashiIdx].vedic,
      yogaIdx: yogaIdx,
      yoga: YOGAS[yogaIdx],
      karanaIdx: karanaIdx,
      karana: getKaranaName(karanaIdx),
      varaIdx: varaIdx,
      vara: VARA_LORDS[varaIdx],
      nextNewUtc: lunarEvents.nextNewUtc,
      nextFullUtc: lunarEvents.nextFullUtc,
      daysToNew: lunarEvents.daysToNew,
      daysToFull: lunarEvents.daysToFull,
      planets: planets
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
    var validPadas = [];
    for (var i = 0; i < sign.nakshatras.length; i += 1) {
      var n = sign.nakshatras[i];
      for (var p = 0; p < n.padas.length; p += 1) validPadas.push({ name: n.name, pada: n.padas[p] });
    }
    var h = hashSeed(meta.iso + ':' + sign.key + ':' + sys);
    var pick = function (arr, offset) { return arr[Math.abs(h + (offset || 0) * 7919) % arr.length]; };
    var rashiNak = validPadas[Math.abs(h) % validPadas.length];
    var rashiNakList = sign.nakshatras.map(function (n) { return n.name + ' (P' + n.padas.join(',') + ')'; }).join(' • ');

    var overallPool = [
      { tag: 'STEADY FOCUS', color: 'emerald', body: 'Under ' + rashiNak.name + ' (Pada ' + rashiNak.pada + ') and ' + sign.ruler + ' rulership, methodical execution outpaces rushed action.' },
      { tag: 'CONSTRUCTIVE', color: 'emerald', body: meta.tithi + ' brings grounded clarity for ' + sign.vedic + ' placements. Simplify your schedule and let preparation guide commitments.' },
      { tag: 'MEASURED', color: 'amber', body: 'With transit Moon in ' + meta.transitNakshatra + ' on ' + meta.vara + ', pacing matters—lean on proven routines.' },
      { tag: 'MOMENTUM', color: 'emerald', body: 'Balanced alignment for ' + sign.element + ' energy. Clear communication and steady follow-through serve best.' }
    ];
    var careerPool = [
      { tag: 'HIGH CLARITY', color: 'emerald', body: 'Good window for analytical work, technical problem-solving, and clearing pending deliverables cleanly.' },
      { tag: 'PRODUCTIVE', color: 'emerald', body: 'Structured planning and workflow upgrades pay off. Keep meetings concise and outcome-driven.' },
      { tag: 'STEADY', color: 'amber', body: 'Prioritize quality control and finishing open tasks before taking on new obligations.' }
    ];
    var financePool = [
      { tag: 'DISCIPLINED', color: 'amber', body: 'Favor pre-planned allocations and strict risk limits over reactive intraday moves.' },
      { tag: 'CAUTIOUS', color: 'rose', body: 'Double-check numbers, sizing, and contracts before committing fresh capital.' },
      { tag: 'BALANCED', color: 'emerald', body: 'Useful day to review recurring expenses, rebalance allocations, and preserve liquidity.' }
    ];
    var healthPool = [
      { tag: 'GROUNDED', color: 'emerald', body: 'Prioritize hydration, posture breaks, and a calm screen-free wind-down before sleep.' },
      { tag: 'HARMONIOUS', color: 'emerald', body: 'Patience and active listening strengthen close relationships; light evening movement restores energy.' },
      { tag: 'RESTORATIVE', color: 'amber', body: 'Conserve mental bandwidth by skipping unproductive debates and keeping meals regular.' }
    ];
    var palette = [
      { name: 'Light Cream', hex: '#f5f0dc' }, { name: 'Emerald Green', hex: '#10b981' },
      { name: 'Warm Gold', hex: '#f59e0b' }, { name: 'Sky Blue', hex: '#38bdf8' },
      { name: 'Coral Red', hex: '#ef4444' }, { name: 'Pearl White', hex: '#f1f5f9' }
    ];
    var colObj = pick(palette, 5);
    var luckyNum = ((Math.abs(h) + sign.num) % 9) + 1;
    var isVedic = sys !== 'WESTERN';
    return {
      sign: sign,
      kicker: (isVedic ? 'VEDIC RASHI • ' + rashiNak.name.toUpperCase() + ' (PADA ' + rashiNak.pada + ')' : 'WESTERN SUN • ' + sign.element.toUpperCase() + ' ELEMENT') + ' • ' + meta.dayLabel.toUpperCase(),
      title: isVedic ? sign.vedic + ' Rashi' : sign.western + ' (Sun Sign)',
      rashiNak: rashiNak,
      rashiNakList: rashiNakList,
      panchang: meta,
      luckyNum: luckyNum,
      luckyColor: colObj.name,
      swatch: colObj.hex,
      telemetry: [
        { label: isVedic ? 'Rashi Nakshatra & Pada' : 'Vara (Sunrise)', value: isVedic ? (rashiNak.name + ' (Pada ' + rashiNak.pada + ')') : meta.vara },
        { label: 'Tithi / Yoga / Karana', value: meta.tithi + ' • ' + (meta.yoga || '') + (meta.karana ? ' • ' + meta.karana : '') },
        { label: 'Transit Moon / Ruler', value: meta.transitNakshatra + ' (P' + meta.transitPada + ') • ' + sign.ruler }
      ],
      blocks: [
        Object.assign({ title: 'Overall Outlook' }, pick(overallPool, 1)),
        Object.assign({ title: 'Career & Capital' }, pick(careerPool, 2)),
        Object.assign({ title: 'Finance & Markets' }, pick(financePool, 3)),
        Object.assign({ title: 'Health & Relationships' }, pick(healthPool, 4))
      ],
      footer: (isToday ? 'Daily' : 'Tomorrow') + ' ' + (isVedic ? 'Vedic' : 'Western') + ' Brief • Meeus ELP2000/82 • ' + meta.tithi + ' • ' + (meta.yoga || '') + ' • Transit Moon: ' + meta.transitNakshatra + ' (P' + meta.transitPada + ')'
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

  function getMarketStatus(market, now) {
    if (market === 'crypto') return { open: true, status: '24/7 LIVE', label: '24/7 LIVE', isPre: false };
    var ref = now instanceof Date ? now : (now ? new Date(now) : new Date());
    if (Number.isNaN(ref.getTime())) return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    function getTzParts(tz) {
      var d = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(ref);
      var day = '', hr = 0, min = 0;
      for (var i = 0; i < d.length; i += 1) {
        if (d[i].type === 'weekday') day = d[i].value;
        if (d[i].type === 'hour') hr = parseInt(d[i].value, 10) % 24;
        if (d[i].type === 'minute') min = parseInt(d[i].value, 10);
      }
      return { day: day, mins: hr * 60 + min };
    }
    if (market === 'india') {
      var ind = getTzParts('Asia/Kolkata');
      var iw = ind.day !== 'Sat' && ind.day !== 'Sun';
      if (iw && ind.mins >= 540 && ind.mins < 555) return { open: false, status: 'PRE-MARKET', label: 'PRE-MARKET', isPre: true };
      if (iw && ind.mins >= 555 && ind.mins < 930) return { open: true, status: 'OPEN', label: 'OPEN', isPre: false };
      return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    }
    if (market === 'us') {
      var us = getTzParts('America/New_York');
      var uw = us.day !== 'Sat' && us.day !== 'Sun';
      if (uw && us.mins >= 240 && us.mins < 570) return { open: false, status: 'PRE-MARKET', label: 'PRE-MARKET', isPre: true };
      if (uw && us.mins >= 570 && us.mins < 960) return { open: true, status: 'OPEN', label: 'OPEN', isPre: false };
      return { open: false, status: 'CLOSED', label: 'CLOSED', isPre: false };
    }
    if (market === 'commodities') {
      var cm = getTzParts('America/New_York');
      var closedWeekend = cm.day === 'Sat' || (cm.day === 'Fri' && cm.mins >= 1020) || (cm.day === 'Sun' && cm.mins < 1080);
      var dailyBreak = cm.mins >= 1020 && cm.mins < 1080;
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
    return 'Updated ' + Math.floor(diffHr / 24) + 'd ago';
  }

  /**
   * Unified v2 Asset Analytics Bundle.
   * Uses regular-session spot ONLY for range clamping & CLV.
   * Fails closed to null when inputs are missing/insufficient — ZERO hardcoded IV/biases.
   */
  function computeAssetMetrics(opts) {
    var regSpot = toFiniteNumber(opts && (opts.regSpot !== undefined ? opts.regSpot : opts.spotPrice));
    var market = (opts && opts.market) || 'us';
    var isCrypto = Boolean((opts && opts.isCrypto) || market === 'crypto');
    var assetClass = (opts && opts.assetClass) || (isCrypto ? 'crypto_spot' : (market === 'india' ? 'india_equity' : (market === 'commodities' ? 'commodity_future' : 'us_equity')));
    var A = annualizationForClass(assetClass);
    var Wk = weeklyHorizonForClass(assetClass);
    var currency = (opts && opts.currency) || (market === 'india' ? '₹' : '$');
    var dec = (opts && typeof opts.decimals === 'number' && Number.isInteger(opts.decimals)) ? opts.decimals : 2;
    var candles = opts && Array.isArray(opts.candles) ? validateAndRepairOhlc(opts.candles) : [];

    var clamped = clampSessionRange(regSpot, opts && opts.sessionLow, opts && opts.sessionHigh);
    if (!Number.isFinite(regSpot) || regSpot <= 0) {
      return { spotPrice: null, sessionLow: clamped.low, sessionHigh: clamped.high, dayRangeStr: '—', vol: null, bands: null, tech: null, regimeType: 'FLAT', regimeProbabilities: computeRegimeProbabilities({}), drivers: [] };
    }

    // Direct IV may be passed as decimal (directIv) OR percentage points (ivPct)
    var directIv = toFiniteNumber(opts && opts.directIv);
    if (!Number.isFinite(directIv) && opts && opts.ivPct !== undefined) {
      var ivp = toFiniteNumber(opts.ivPct);
      if (Number.isFinite(ivp) && ivp > 0) directIv = ivp / 100;
    }

    var fwdVol = forwardVolEstimate({
      candles: candles,
      annualizationDays: A,
      directIv: Number.isFinite(directIv) ? directIv : null,
      harModel: opts && opts.harModel,
      benchmarkIv: opts && toFiniteNumber(opts.benchmarkIv),
      beta: opts && toFiniteNumber(opts.beta),
      sigmaIdio: opts && toFiniteNumber(opts.sigmaIdio)
    });

    var tech = computeTechnicalSuite(candles, { annualizationDays: A, rfAnnual: opts && opts.rfAnnual });
    var sr = computeSupportResistance(candles, regSpot, tech ? tech.atr14 : null, tech);

    // Standardized residuals for Cornish-Fisher / Student-t bands
    var stdResids = [];
    if (candles.length >= 40) {
      for (var i = 22; i < candles.length; i += 1) {
        var r = Math.log(candles[i].adjClose / candles[i - 1].adjClose);
        var prevR = logReturns(candles.slice(i - 21, i).map(function (c) { return c.adjClose; })).filter(Number.isFinite);
        var s = stdDev(prevR, 1);
        if (s && s > 0 && Number.isFinite(r)) stdResids.push(r / s);
      }
    }

    var probs = computeRegimeProbabilities({
      model: opts && opts.dirModel,
      features: opts && opts.dirFeatures,
      baseRate: opts && opts.baseRate
    });

    var bands1d = fwdVol.sigmaAnn ? computeQuantileBandsAndTailRisk({ spot: regSpot, sigmaAnn: fwdVol.sigmaAnn, horizonDays: 1, annualizationDays: A, residuals: stdResids, icOos: probs.skillActive ? (opts.dirModel && opts.dirModel.ic) : 0, signalZ: probs.skillActive ? probs.dirScore : 0 }) : null;
    var bands1w = fwdVol.sigmaAnn ? computeQuantileBandsAndTailRisk({ spot: regSpot, sigmaAnn: fwdVol.sigmaAnn, horizonDays: Wk, annualizationDays: A, residuals: stdResids }) : null;
    var bands21d = fwdVol.sigmaAnn ? computeQuantileBandsAndTailRisk({ spot: regSpot, sigmaAnn: fwdVol.sigmaAnn, horizonDays: isCrypto ? 30 : 21, annualizationDays: A, residuals: stdResids }) : null;
    var bands63d = fwdVol.sigmaAnn ? computeQuantileBandsAndTailRisk({ spot: regSpot, sigmaAnn: fwdVol.sigmaAnn, horizonDays: isCrypto ? 90 : 63, annualizationDays: A, residuals: stdResids }) : null;

    var volObj = null;
    if (fwdVol.sigmaAnn && bands1d && bands1w) {
      var vol1dPct = bands1d.sigmaH * 100;
      var vol1wPct = bands1w.sigmaH * 100;
      var move1d = regSpot * 0.5 * (Math.exp(bands1d.sigmaH) - Math.exp(-bands1d.sigmaH));
      var move1w = regSpot * 0.5 * (Math.exp(bands1w.sigmaH) - Math.exp(-bands1w.sigmaH));
      volObj = {
        source: fwdVol.source,
        sigmaAnn: roundNum(fwdVol.sigmaAnn, 6),
        vix: roundNum(fwdVol.sigmaAnn * 100, 2),
        directIvPct: fwdVol.directIv ? roundNum(fwdVol.directIv * 100, 2) : null,
        yz20: fwdVol.yz20 ? roundNum(fwdVol.yz20, 6) : null,
        ewma: fwdVol.ewma ? roundNum(fwdVol.ewma, 6) : null,
        tradingDays: A,
        method: bands1d.method,
        vol1dPct: roundNum(vol1dPct, 2),
        vol1wPct: roundNum(vol1wPct, 2),
        move1d: roundNum(move1d, dec),
        move1w: roundNum(move1w, dec),
        bandLow: roundNum(bands1d.low68, dec),
        bandHigh: roundNum(bands1d.high68, dec),
        band2Low: roundNum(bands1d.low95, dec),
        band2High: roundNum(bands1d.high95, dec),
        bear: roundNum(bands1d.low68, dec),
        base: roundNum(bands1d.mid50, dec),
        bull: roundNum(bands1d.high68, dec),
        vol1dStr: '±' + vol1dPct.toFixed(2) + '%',
        vol1dSub: '±' + formatCurrencyValue(move1d, currency, dec),
        vol1wStr: '±' + vol1wPct.toFixed(2) + '%',
        vol1wSub: '±' + formatCurrencyValue(move1w, currency, dec),
        volBandStr: formatCurrencyValue(bands1d.low68, currency, dec) + ' – ' + formatCurrencyValue(bands1d.high68, currency, dec),
        volBand2Str: formatCurrencyValue(bands1d.low95, currency, dec) + ' – ' + formatCurrencyValue(bands1d.high95, currency, dec),
        bearStr: formatCurrencyValue(bands1d.low68, currency, dec),
        baseStr: formatCurrencyValue(bands1d.mid50, currency, dec),
        bullStr: formatCurrencyValue(bands1d.high68, currency, dec)
      };
    }

    var volSrcLabel = fwdVol.source === 'direct_iv_har_rv' ? 'HAR-RV+IV'
      : fwdVol.source === 'direct_iv' ? 'Direct IV'
      : fwdVol.source === 'factor_decomposed' ? 'Factor Vol'
      : 'YZ/EWMA Vol';
    var drivers = [
      (opts && opts.symbol ? opts.symbol : 'ASSET') + ' regular spot ' + formatCurrencyValue(regSpot, currency, dec) + (volObj ? ' • ' + volSrcLabel + ' ' + volObj.vix.toFixed(2) + '% (1D ' + volObj.vol1dStr + ')' : ' • Vol unavailable'),
      volObj ? '1D ' + (bands1d.method === 'cornish_fisher' ? 'Cornish-Fisher' : bands1d.method === 'student_t' ? 'Student-t' : 'Lognormal') + ' 68% band: ' + volObj.volBandStr + ' | VaR95: ' + (bands1d.var95Pct * 100).toFixed(2) + '%' : 'Insufficient history for dispersion bands.',
      probs.driverLine
    ];

    return {
      spotPrice: roundNum(regSpot, dec),
      sessionLow: clamped.low !== null ? roundNum(clamped.low, dec) : null,
      sessionHigh: clamped.high !== null ? roundNum(clamped.high, dec) : null,
      dayRangeStr: (clamped.low !== null && clamped.high !== null) ? formatCurrencyValue(clamped.low, currency, dec) + ' – ' + formatCurrencyValue(clamped.high, currency, dec) : '—',
      regimeType: probs.primaryRegime,
      regimeProbabilities: probs,
      vol: volObj,
      bands: { d1: bands1d, w1: bands1w, m1: bands21d, q1: bands63d },
      tech: tech,
      support: sr.support.map(function (v) { return roundNum(v, dec); }),
      resistance: sr.resistance.map(function (v) { return roundNum(v, dec); }),
      floorPivots: sr.floorPivots,
      drivers: drivers
    };
  }

  return {
    ENGINE_VERSION: ENGINE_VERSION,
    // Guards & hygiene
    toFiniteNumber: toFiniteNumber,
    escapeHtml: escapeHtml,
    safeHttpUrl: safeHttpUrl,
    roundNum: roundNum,
    formatCurrencyValue: formatCurrencyValue,
    annualizationForClass: annualizationForClass,
    weeklyHorizonForClass: weeklyHorizonForClass,
    mean: mean,
    variance: variance,
    stdDev: stdDev,
    median: median,
    rawMad: rawMad,
    madSigma: madSigma,
    robustZScore: robustZScore,
    rollingPercentileRank: rollingPercentileRank,
    bpsDelta: bpsDelta,
    logReturns: logReturns,
    simpleReturns: simpleReturns,
    huberizeReturns: huberizeReturns,
    validateAndRepairOhlc: validateAndRepairOhlc,
    clampSessionRange: clampSessionRange,
    filterPointInTime: filterPointInTime,
    innerJoinByDate: innerJoinByDate,
    // Distributions
    normPdf: normPdf,
    normCdf: normCdf,
    normInv: normInv,
    studentTPdf: studentTPdf,
    studentTCdf: studentTCdf,
    studentTInv: studentTInv,
    sampleSkewAndExcessKurtosis: sampleSkewAndExcessKurtosis,
    cornishFisherQuantile: cornishFisherQuantile,
    // Volatility & Tail Risk
    realizedVolCC: realizedVolCC,
    realizedVolYangZhang: realizedVolYangZhang,
    realizedVolEWMA: realizedVolEWMA,
    laggedSurprises: laggedSurprises,
    forwardVolEstimate: forwardVolEstimate,
    computeVolDiagnostics: computeVolDiagnostics,
    computeQuantileBandsAndTailRisk: computeQuantileBandsAndTailRisk,
    // Technicals, Profile & Risk
    calcEmaSeries: calcEmaSeries,
    calcEma: calcEma,
    wilderRsi: wilderRsi,
    wilderAtr: wilderAtr,
    calcMacd: calcMacd,
    tsmom: tsmom,
    kaufmanEfficiencyRatio: kaufmanEfficiencyRatio,
    varianceRatio: varianceRatio,
    regularSessionClv: regularSessionClv,
    rvol20: rvol20,
    amihudIlliq20: amihudIlliq20,
    donchianPosition: donchianPosition,
    computeVolumeProfile: computeVolumeProfile,
    computeSupportResistance: computeSupportResistance,
    computeDrawdownAndRiskMetrics: computeDrawdownAndRiskMetrics,
    computeTechnicalSuite: computeTechnicalSuite,
    // Cross-Asset & Beta
    jacobiEigenvalues: jacobiEigenvalues,
    ledoitWolfCovariance: ledoitWolfCovariance,
    computeCrossAssetCorrelations: computeCrossAssetCorrelations,
    computeFactorBeta: computeFactorBeta,
    // Regime Forecasting & Calibration
    fitOrthogonalizer: fitOrthogonalizer,
    applyOrthogonalizer: applyOrthogonalizer,
    fitRidgeRegression: fitRidgeRegression,
    fitOrdinalLogistic: fitOrdinalLogistic,
    predictOrdinalLogistic: predictOrdinalLogistic,
    fitTemperatureScaling: fitTemperatureScaling,
    tradingDayTurnOfMonthFlags: tradingDayTurnOfMonthFlags,
    largestRemainderRound: largestRemainderRound,
    computeRegimeProbabilities: computeRegimeProbabilities,
    resolveRegimeProbs: resolveRegimeProbs,
    // Sentiment & News
    computeNewsSentiment: computeNewsSentiment,
    classifyNewsTopic: classifyNewsTopic,
    deduplicateNews: deduplicateNews,
    extractDriverDelta: extractDriverDelta,
    computeCompositeFearGreed: computeCompositeFearGreed,
    computeMarketSentiment: computeMarketSentiment,
    getSentimentLabel: getSentimentLabel,
    // Validation Stats
    purgedEmbargoedSplits: purgedEmbargoedSplits,
    brierScore: brierScore,
    brierSkillScore: brierSkillScore,
    logLoss: logLoss,
    logLossSkillScore: logLossSkillScore,
    spearmanIC: spearmanIC,
    wilsonCI: wilsonCI,
    kupiecPOF: kupiecPOF,
    christoffersenIndependence: christoffersenIndependence,
    dieboldMarianoHAC: dieboldMarianoHAC,
    stationaryBlockBootstrapCI: stationaryBlockBootstrapCI,
    deflatedSharpeRatio: deflatedSharpeRatio,
    // Ephemeris & Status
    ASTRO_SIGNS: ASTRO_SIGNS,
    julianDay: julianDay,
    lahiriAyanamsha: lahiriAyanamsha,
    meeusMoonLongitude: meeusMoonLongitude,
    meeusSunLongitude: meeusSunLongitude,
    computeSunriseUtcMs: computeSunriseUtcMs,
    computeSunsetUtcMs: computeSunsetUtcMs,
    computePlanetaryPositions: computePlanetaryPositions,
    computeNextLunarEvents: computeNextLunarEvents,
    computePanchang: computePanchang,
    getAstroBrief: getAstroBrief,
    resolveAstroSwatch: resolveAstroSwatch,
    getMarketStatus: getMarketStatus,
    formatRelativeFreshness: formatRelativeFreshness,
    computeAssetMetrics: computeAssetMetrics
  };
});
