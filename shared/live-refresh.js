/**
 * DailyDigest Browser Live-Refresh Engine (shared/live-refresh.js)
 * Refreshes Yahoo Finance quotes (with U.S. extended hours), RSS news buckets,
 * and GaneshaSpeaks Astro horoscopes directly in the browser on page load/refresh
 * using CORS-enabled proxies, with digest.json as the instant baseline.
 */
(function (root) {
  'use strict';

  // Optional: Set window.DD_CORS_PROXY to your Cloudflare Worker URL (e.g. 'https://dailydigest-proxy.<your-subdomain>.workers.dev/?url=')
  function getProxies() {
    var custom = (typeof root.DD_CORS_PROXY === 'string' && root.DD_CORS_PROXY) ? root.DD_CORS_PROXY : '';
    return custom ? [function (u) { return custom + encodeURIComponent(u); }] : [];
  }

  function roundNum(n, decimals) {
    if (decimals === undefined) decimals = 2;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    var f = Math.pow(10, decimals);
    return Math.round(n * f) / f;
  }

  async function fetchViaCorsProxy(targetUrl, timeoutMs) {
    var proxies = getProxies();
    if (!proxies.length) {
      throw new Error('No CORS proxy configured');
    }
    var ms = timeoutMs || 6500;
    var lastErr = null;
    for (var i = 0; i < proxies.length; i += 1) {
      var proxyUrl = proxies[i](targetUrl);
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, ms);
      try {
        var res = await fetch(proxyUrl, { signal: ctrl.signal, cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.text();
      } catch (err) {
        lastErr = err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr || new Error('All CORS proxies failed');
  }

  async function fetchJsonViaProxy(targetUrl, timeoutMs) {
    var text = await fetchViaCorsProxy(targetUrl, timeoutMs);
    return JSON.parse(text);
  }

  async function fetchYahooLiveQuote(symbol, includeExtended, decimals) {
    var dec = typeof decimals === 'number' ? decimals : 2;
    var encoded = encodeURIComponent(symbol);
    var url = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encoded + '?range=5d&interval=1d&includePrePost=false';
    var data = await fetchJsonViaProxy(url, 6500);
    var result = data && data.chart && data.chart.result && data.chart.result[0];
    if (!result) throw new Error('Empty Yahoo result for ' + symbol);

    var meta = result.meta || {};
    var quote = (result.indicators && result.indicators.quote && result.indicators.quote[0]) || {};
    var closes = (quote.close || []).filter(function (v) { return typeof v === 'number' && Number.isFinite(v); });
    var highs = (quote.high || []).filter(function (v) { return typeof v === 'number' && Number.isFinite(v); });
    var lows = (quote.low || []).filter(function (v) { return typeof v === 'number' && Number.isFinite(v); });
    var volumes = (quote.volume || []).filter(function (v) { return typeof v === 'number' && Number.isFinite(v); });

    var price = typeof meta.regularMarketPrice === 'number'
      ? meta.regularMarketPrice
      : (closes.length ? closes[closes.length - 1] : null);
    if (price === null) throw new Error('No price for ' + symbol);

    var prevClose = typeof meta.regularMarketPreviousClose === 'number'
      ? meta.regularMarketPreviousClose
      : typeof meta.previousClose === 'number'
        ? meta.previousClose
        : (closes.length >= 2 ? closes[closes.length - 2] : (typeof meta.chartPreviousClose === 'number' ? meta.chartPreviousClose : price));

    var change = price - prevClose;
    var changePct = prevClose ? (change / prevClose) * 100 : 0;

    var rawLow = typeof meta.regularMarketDayLow === 'number'
      ? meta.regularMarketDayLow
      : (lows.length ? lows[lows.length - 1] : price);
    var rawHigh = typeof meta.regularMarketDayHigh === 'number'
      ? meta.regularMarketDayHigh
      : (highs.length ? highs[highs.length - 1] : price);

    var clamped = root.DailyDigestMetrics
      ? root.DailyDigestMetrics.clampSessionRange(price, rawLow, rawHigh)
      : { low: Math.min(rawLow, price), high: Math.max(rawHigh, price) };

    var out = {
      symbol: symbol,
      price: roundNum(price, dec),
      prevClose: roundNum(prevClose, dec),
      change: roundNum(change, dec),
      changePct: roundNum(changePct, 2),
      dayLow: roundNum(clamped.low, dec),
      dayHigh: roundNum(clamped.high, dec),
      w52Low: typeof meta.fiftyTwoWeekLow === 'number' ? roundNum(meta.fiftyTwoWeekLow, dec) : null,
      w52High: typeof meta.fiftyTwoWeekHigh === 'number' ? roundNum(meta.fiftyTwoWeekHigh, dec) : null,
      volume: volumes.length ? volumes[volumes.length - 1] : null,
      marketTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null
    };

    var regSec = (typeof meta.regularMarketTime === 'number' && meta.regularMarketTime > 0) ? meta.regularMarketTime : null;
    if (includeExtended && out.price !== null && regSec !== null) {
      try {
        var extUrl = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encoded + '?range=2d&interval=5m&includePrePost=true';
        var extData = await fetchJsonViaProxy(extUrl, 5500);
        var extRes = extData && extData.chart && extData.chart.result && extData.chart.result[0];
        var ts = (extRes && extRes.timestamp) || [];
        var extCloses = (extRes && extRes.indicators && extRes.indicators.quote && extRes.indicators.quote[0] && extRes.indicators.quote[0].close) || [];
        var lastExt = null;
        var lastTs = 0;
        for (var i = ts.length - 1; i >= 0; i -= 1) {
          if (typeof extCloses[i] === 'number' && Number.isFinite(extCloses[i]) && ts[i] > regSec + 60) {
            lastExt = extCloses[i];
            lastTs = ts[i];
            break;
          }
        }
        if (lastExt !== null && out.price > 0) {
          var extPrice = roundNum(lastExt, dec);
          var etParts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false
          }).formatToParts(new Date(lastTs * 1000));
          var etHr = Number((etParts.find(function (p) { return p.type === 'hour'; }) || {}).value || 0) % 24;
          var etMin = Number((etParts.find(function (p) { return p.type === 'minute'; }) || {}).value || 0);
          var etMins = etHr * 60 + etMin;
          out.extPrice = extPrice;
          out.extChange = roundNum(extPrice - out.price, dec);
          out.extChangePct = roundNum(((extPrice - out.price) / out.price) * 100, 2);
          out.extLabel = (etMins >= 240 && etMins < 570) ? 'Pre-Mkt' : 'After-Hrs';
        }
      } catch (e) { /* extended hours optional */ }
    }

    return out;
  }

  async function runBatched(items, batchSize, worker) {
    for (var i = 0; i < items.length; i += batchSize) {
      var chunk = items.slice(i, i + batchSize);
      await Promise.allSettled(chunk.map(worker));
    }
  }

  var MARKET_SYMBOLS = {
    india: [
      { key: 'NIFTYBEES', symbol: 'NIFTYBEES.NS' },
      { key: 'SENSEXIETF', symbol: 'SENSEXIETF.BO' },
      { key: 'BANKBEES', symbol: 'BANKBEES.NS' },
      { key: 'GOLDBEES', symbol: 'GOLDBEES.NS' },
      { key: 'RELIANCE', symbol: 'RELIANCE.NS' },
      { key: 'HDFCBANK', symbol: 'HDFCBANK.NS' },
      { key: 'TCS', symbol: 'TCS.NS' },
      { key: 'INFY', symbol: 'INFY.NS' },
      { key: 'ICICIBANK', symbol: 'ICICIBANK.NS' },
      { key: 'SBIN', symbol: 'SBIN.NS' },
      { key: 'ITC', symbol: 'ITC.NS' },
      { key: 'NIFTY50', symbol: '^NSEI', isIndex: true },
      { key: 'SENSEX', symbol: '^BSESN', isIndex: true },
      { key: 'INDIAVIX', symbol: '^INDIAVIX', isIndex: true }
    ],
    us: [
      { key: 'SPY', symbol: 'SPY' },
      { key: 'QQQ', symbol: 'QQQ' },
      { key: 'DIA', symbol: 'DIA' },
      { key: 'IWM', symbol: 'IWM' },
      { key: 'NVDA', symbol: 'NVDA' },
      { key: 'AAPL', symbol: 'AAPL' },
      { key: 'MSFT', symbol: 'MSFT' },
      { key: 'GOOGL', symbol: 'GOOGL' },
      { key: 'AMZN', symbol: 'AMZN' },
      { key: 'META', symbol: 'META' },
      { key: 'TSLA', symbol: 'TSLA' },
      { key: 'SP500', symbol: '^GSPC', isIndex: true },
      { key: 'VIX', symbol: '^VIX', isIndex: true },
      { key: 'TNX10Y', symbol: '^TNX', isIndex: true },
      { key: 'ES_FUT', symbol: 'ES=F', isIndex: true }
    ],
    commodities: [
      { key: 'GOLD', symbol: 'GC=F' },
      { key: 'BRENT', symbol: 'BZ=F' },
      { key: 'WTI', symbol: 'CL=F' },
      { key: 'SILVER', symbol: 'SI=F' },
      { key: 'NATGAS', symbol: 'NG=F', decimals: 3 },
      { key: 'COPPER', symbol: 'HG=F' }
    ]
  };

  function relTimeLabel(pubStr) {
    if (!pubStr) return 'Today';
    var ts = Date.parse(pubStr);
    if (Number.isNaN(ts)) return 'Today';
    var diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
    if (diffMin < 60) return diffMin + 'm ago';
    var diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return diffHr + 'h ago';
    return Math.round(diffHr / 24) + 'd ago';
  }

  function stripTags(raw) {
    var str = String(raw || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
    var doc = new DOMParser().parseFromString(str, 'text/html');
    return ((doc.body && doc.body.textContent) || '').replace(/\s+/g, ' ').trim();
  }

  function parseRssXmlBrowser(xmlText, cat, defaultTag, limit) {
    var doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    var nodes = Array.prototype.slice.call(doc.querySelectorAll('item'));
    var out = [];
    for (var i = 0; i < nodes.length && out.length < (limit || 6); i += 1) {
      var item = nodes[i];
      var title = stripTags((item.querySelector('title') || {}).textContent || '');
      if (!title || /[\u0400-\u04FF\u0600-\u06FF\u0900-\u0D7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(title)) continue;
      var desc = stripTags((item.querySelector('description') || {}).textContent || '');
      var linkEl = item.querySelector('link');
      var link = (linkEl && (linkEl.textContent || linkEl.getAttribute('href'))) ? (linkEl.textContent || linkEl.getAttribute('href')).trim() : '';
      var pub = ((item.querySelector('pubDate') || {}).textContent || '').trim();
      var src = stripTags((item.querySelector('source') || {}).textContent || '').toUpperCase() || defaultTag;
      var rel = relTimeLabel(pub);
      var summary = desc && desc !== title && !desc.toLowerCase().startsWith(title.slice(0, 25).toLowerCase())
        ? (desc.length > 175 ? desc.slice(0, 172).trim() + '...' : desc)
        : (src + ' • ' + rel);
      out.push({ cat: cat, tag: src.slice(0, 22), title: title, summary: summary, time: rel, link: link });
    }
    return out;
  }

  function parseRss2JsonItems(data, cat, defaultTag, limit) {
    if (!data || data.status !== 'ok' || !Array.isArray(data.items)) return [];
    var out = [];
    for (var i = 0; i < data.items.length && out.length < (limit || 6); i += 1) {
      var item = data.items[i];
      var title = stripTags(item.title || '');
      if (!title || /[\u0400-\u04FF\u0600-\u06FF\u0900-\u0D7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(title)) continue;
      var desc = stripTags(item.description || item.content || '');
      var link = (item.link || '').trim();
      var rel = relTimeLabel(item.pubDate || '');
      var src = stripTags(item.author || '').toUpperCase() || defaultTag;
      var summary = desc && desc !== title && !desc.toLowerCase().startsWith(title.slice(0, 25).toLowerCase())
        ? (desc.length > 175 ? desc.slice(0, 172).trim() + '...' : desc)
        : (src + ' • ' + rel);
      out.push({ cat: cat, tag: src.slice(0, 22), title: title, summary: summary, time: rel, link: link });
    }
    return out;
  }

  async function fetchLiveNewsBuckets() {
    var feeds = {
      world: [
        { cat: 'WORLD', tag: 'BBC WORLD', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
        { cat: 'WORLD', tag: 'NPR WORLD', url: 'https://feeds.npr.org/1004/rss.xml' }
      ],
      us: [
        { cat: 'US', tag: 'CNBC MARKETS', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664' },
        { cat: 'US', tag: 'CNBC ECONOMY', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258' }
      ],
      india: [
        { cat: 'INDIA', tag: 'ET MARKETS', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
        { cat: 'INDIA', tag: 'LIVEMINT', url: 'https://www.livemint.com/rss/markets' }
      ],
      stem: [
        { cat: 'STEM', tag: 'NASA', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss' },
        { cat: 'STEM', tag: 'ARS SCIENCE', url: 'https://feeds.arstechnica.com/arstechnica/science' }
      ]
    };

    var result = { world: [], us: [], india: [], stem: [] };
    await Promise.all(Object.keys(feeds).map(async function (bucket) {
      var pool = [];
      await Promise.allSettled(feeds[bucket].map(async function (f) {
        var ctrl = new AbortController();
        var timer = setTimeout(function () { ctrl.abort(); }, 6500);
        try {
          var apiUrl = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(f.url);
          var res = await fetch(apiUrl, { signal: ctrl.signal, cache: 'no-store' });
          if (res.ok) {
            var json = await res.json();
            if (json && json.status === 'ok') {
              pool.push.apply(pool, parseRss2JsonItems(json, f.cat, f.tag, 6));
              return;
            }
          }
        } catch (e) {
          // fall through to CORS proxy fallback
        } finally {
          clearTimeout(timer);
        }
        if (getProxies().length) {
          var xml = await fetchViaCorsProxy(f.url, 6500);
          pool.push.apply(pool, parseRssXmlBrowser(xml, f.cat, f.tag, 6));
        }
      }));
      if (pool.length) {
        var dedup = root.DailyDigestMetrics ? root.DailyDigestMetrics.deduplicateNews(pool, 0.42) : pool;
        result[bucket] = dedup.slice(0, 4);
      }
    }));
    return result;
  }

  async function fetchLiveAstroSign(signKey, dayKey) {
    var slug = String(signKey || 'taurus').toLowerCase();
    var isToday = String(dayKey || 'TODAY').toUpperCase() !== 'TOMORROW';
    var pathSeg = isToday ? 'daily-horoscope' : 'tomorrow-horoscope';
    var targetDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date(Date.now() + (isToday ? 0 : 86400000)));
    var url = 'https://www.ganeshaspeaks.com/horoscopes/' + pathSeg + '/' + slug + '/';
    var html = await fetchViaCorsProxy(url, 7000);
    var doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style').forEach(function (el) { el.remove(); });

    var text = (doc.body && doc.body.textContent || '').replace(/\s+/g, ' ');
    var luckyNumMatch = text.match(/Lucky\s*Number\s*[:\-]?\s*(\d{1,2})/i);
    var luckyColMatch = text.match(/Lucky\s*Colou?r\s*[:\-]?\s*([A-Za-z][A-Za-z\s,&/-]{1,28}?)(?=\s+(?:Lucky|Remedy|Today|Tomorrow|Love|Career|Finance|Health|Overall|$))/i);

    var areaMap = {};
    doc.querySelectorAll('.area-list-heading').forEach(function (hEl) {
      var heading = (hEl.textContent || '').toLowerCase();
      var pEl = hEl.nextElementSibling;
      var body = pEl ? (pEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
      if (body.length < 20) return;
      if (/love|relationship/.test(heading)) areaMap.relationships = body;
      else if (/health|well-being|wellness/.test(heading)) areaMap.health = body;
      else if (/money|finance/.test(heading)) areaMap.finance = body;
      else if (/career|business|work|profession/.test(heading)) areaMap.career = body;
    });

    var mainDesc = doc.querySelector('.horoscope-content p, .horoscope-description + p, #horoscope-daily p');
    var overall = mainDesc ? (mainDesc.textContent || '').replace(/\s+/g, ' ').trim() : '';
    if (!overall || overall.length < 25) {
      var paras = Array.prototype.slice.call(doc.querySelectorAll('p')).map(function (p) {
        return (p.textContent || '').replace(/\s+/g, ' ').trim();
      }).filter(function (p) {
        return p.length >= 60 && !/cookie|privacy|subscribe|ganeshaspeaks|copyright/i.test(p);
      });
      overall = paras[0] || '';
    }
    if (!overall && !areaMap.career && !areaMap.finance) return null;

    return {
      source: 'GaneshaSpeaks',
      date: targetDate,
      stale: false,
      fetchedAt: new Date().toISOString(),
      luckyNumber: luckyNumMatch ? parseInt(luckyNumMatch[1], 10) : null,
      luckyColor: luckyColMatch ? luckyColMatch[1].trim() : null,
      overall: overall || areaMap.career || areaMap.finance,
      career: areaMap.career || overall,
      finance: areaMap.finance || overall,
      relationships: areaMap.relationships || overall,
      health: areaMap.health || overall
    };
  }

  root.DailyDigestLiveRefresh = {
    MARKET_SYMBOLS: MARKET_SYMBOLS,
    hasProxy: function () { return getProxies().length > 0; },
    fetchYahooLiveQuote: fetchYahooLiveQuote,
    runBatched: runBatched,
    fetchLiveNewsBuckets: fetchLiveNewsBuckets,
    fetchLiveAstroSign: fetchLiveAstroSign
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
