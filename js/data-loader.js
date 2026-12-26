// DailyDigest — Live brief hydration and market quote refreshers
/**
 * =========================================================================
 * 7. LIVE PUBLIC CRYPTO & FEAR/GREED FETCHERS
 * =========================================================================
 */
async function tryLoadLiveBrief(forceBust = false) {
  try {
    const qs = `?t=${Date.now()}`;
    let res = await fetch(`./data/live-brief.json${qs}`, { cache: 'no-store' });
    if (!res.ok) res = await fetch(`./data/digest.json${qs}`, { cache: 'no-store' });
    if (!res.ok) return;
    const brief = await res.json();
    window.__digestData = brief;

    const briefTs = brief.generatedAt || new Date().toISOString();
    window.__digestGeneratedAt = briefTs;
    if (!window.__tabUpdatedAt) window.__tabUpdatedAt = {};
    ['us', 'india', 'commodities', 'crypto', 'astro', 'intel'].forEach((t) => {
      const prevTs = window.__tabUpdatedAt[t];
      if (!prevTs || Date.parse(briefTs) > Date.parse(prevTs)) {
        window.__tabUpdatedAt[t] = briefTs;
      }
    });
    updateFreshnessPill();
    if (!forceBust && brief.generatedAt && window.__lastBriefGenAt === brief.generatedAt) return;
    window.__lastBriefGenAt = brief.generatedAt;
    if (brief.panchang) window.__panchang = brief.panchang;
    if (brief.astro) window.__astroCache = brief.astro;
    if (brief.cues) window.__cues = brief.cues;

    const fmtInr = (n) => DailyDigestMetrics.formatCurrencyValue(n, '₹', 2);
    const fmtUsdVal = (n, d = 2) => DailyDigestMetrics.formatCurrencyValue(n, '$', d);

    if (brief.forex && brief.forex.rates) {
      Object.keys(USD_FX).forEach((code) => {
        if (code !== 'USD' && typeof brief.forex.rates[code] === 'number') {
          USD_FX[code].value = brief.forex.rates[code];
        }
      });
      renderFxBadge();
    }

    try {
      if (brief.india) {
      const nifty = brief.india.NIFTY50;
      const sensex = brief.india.SENSEX;
      const vixVal = brief.india.INDIAVIX?.price || 16.5;
      window.__indiaFgScore = DailyDigestMetrics.computeMarketSentiment(vixVal, nifty?.changePct, 16.5);
      Object.keys(INDIA_ASSETS).forEach((k) => {
        const q = brief.india[k];
        if (!q || typeof q.price !== 'number') return;
        const d = INDIA_ASSETS[k];
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'india', symbol: q.symbol || k, spotPrice: q.price, changePct: q.changePct || 0,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: window.__indiaFgScore || 56,
              cues: brief.cues?.india, drivers: q.drivers, news: brief.news?.india,
              tradingDays: 252, currency: '₹', decimals: 2
            });
        d.price = q.price;
        d.rawChangePct = q.changePct;
        const sign = q.change >= 0 ? '+' : '-';
        d.isPositive = q.change >= 0;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.changeStr = `${sign}₹${Math.abs(q.change).toFixed(2)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
        d.dayRange = `${fmtInr(computed.sessionLow)} – ${fmtInr(computed.sessionHigh)}`;
        if (q.w52Low && q.w52High) d.w52Range = `${fmtInr(q.w52Low)} – ${fmtInr(q.w52High)}`;
        if (k === 'NIFTYBEES' && nifty?.price) d.indexReadout = `Nifty 50: <strong class="txt-primary">${nifty.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
        if (k === 'SENSEXIETF' && sensex?.price) d.indexReadout = `Sensex: <strong class="txt-primary">${sensex.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
        if (vixVal && ['NIFTYBEES', 'SENSEXIETF', 'BANKBEES'].includes(k)) d.vixBadge = `INDIA VIX ${vixVal.toFixed(2)}`;
        else if (typeof computed.vol?.vix === 'number') d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        const indFg = DailyDigestMetrics.computeMarketSentiment(vixVal, q.changePct, 16.5);
        d.fgScore = indFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(indFg);
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.volBand = computed.vol.volBandStr;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
          d.subprice = `${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] india hydration error:', err); }

    try {
      if (brief.us) {
      const sp500 = brief.us.SP500;
      const vixVal = brief.us.VIX?.price || 18.0;
      window.__usFgScore = DailyDigestMetrics.computeMarketSentiment(vixVal, sp500?.changePct, 18.0);
      const usSt = getMarketStatus('us');
      Object.keys(US_ASSETS).forEach((k) => {
        const q = brief.us[k];
        if (!q || typeof q.price !== 'number') return;
        const d = US_ASSETS[k];
        const useExt = !usSt.open && typeof q.extPrice === 'number';
        const displayPrice = useExt ? q.extPrice : q.price;
        const displayChg = useExt ? (q.extChange ?? 0) : (q.change ?? 0);
        const displayChgPct = useExt ? (q.extChangePct ?? 0) : (q.changePct ?? 0);
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'us', symbol: q.symbol || k, spotPrice: displayPrice, changePct: q.changePct ?? displayChgPct,
              extChangePct: useExt ? q.extChangePct : null, extLabel: useExt ? q.extLabel : null,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: window.__usFgScore || 45,
              cues: brief.cues?.us, drivers: q.drivers, news: brief.news?.us,
              tradingDays: 252, currency: '$', decimals: 2
            });
        d.price = displayPrice;
        d.extPrice = useExt ? q.extPrice : null;
        d.extLabel = q.extLabel;
        d.rawChange = displayChg;
        d.rawChangePct = displayChgPct;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.rawLow = computed.sessionLow;
        d.rawHigh = computed.sessionHigh;
        if (q.w52Low && q.w52High) {
          d.raw52Low = q.w52Low;
          d.raw52High = q.w52High;
          d.w52Range = `${fmtUsdVal(q.w52Low)} – ${fmtUsdVal(q.w52High)}`;
        }
        const sign = displayChg >= 0 ? '+' : '-';
        d.isPositive = displayChg >= 0;
        d.changeStr = `${sign}$${Math.abs(displayChg).toFixed(2)} (${displayChgPct >= 0 ? '+' : ''}${displayChgPct.toFixed(2)}%)`;
        d.range = `${fmtUsdVal(computed.sessionLow)} – ${fmtUsdVal(computed.sessionHigh)}`;
        if (k === 'SPY' && sp500?.price) d.indexReadout = `S&amp;P 500: <strong class="txt-primary">${sp500.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>`;
        if (vixVal && ['SPY', 'QQQ', 'DIA', 'IWM'].includes(k)) d.vixBadge = `CBOE VIX ${vixVal.toFixed(2)}`;
        else if (typeof computed.vol?.vix === 'number') d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        const usItemFg = DailyDigestMetrics.computeMarketSentiment(vixVal, displayChgPct, 18.0);
        d.fgScore = usItemFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(usItemFg);
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.rawMove1d = computed.vol.move1d;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.rawMove1w = computed.vol.move1w;
          d.volBand = computed.vol.volBandStr;
          d.rawBandLow = computed.vol.bandLow;
          d.rawBandHigh = computed.vol.bandHigh;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
          d.rawBear = computed.vol.bear;
          d.rawBase = computed.vol.base;
          d.rawBull = computed.vol.bull;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
          const regLine = useExt
            ? `Reg Close: $${q.price.toFixed(2)} (${q.change >= 0 ? '+' : ''}${Number(q.changePct || 0).toFixed(2)}%) • `
            : '';
          d.subprice = `${regLine}${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] us hydration error:', err); }

    try {
      if (brief.crypto) {
      if (brief.crypto.fearGreed && typeof brief.crypto.fearGreed.value === 'number') {
        window.__cryptoFgScore = brief.crypto.fearGreed.value;
        const lbl = document.getElementById('crypto-fg-label');
        if (lbl) lbl.textContent = `${brief.crypto.fearGreed.classification} (${brief.crypto.fearGreed.value}/100)`;
      }
      if (brief.crypto.assets) {
        const fgVal = window.__cryptoFgScore || 50;
        Object.keys(CRYPTO_ASSETS).forEach((k) => {
          const q = brief.crypto.assets[k];
          if (!q || typeof q.price !== 'number') return;
          const d = CRYPTO_ASSETS[k];
          const dec = d.decimals || 2;
          const computed = DailyDigestMetrics.computeAssetMetrics({
                market: 'crypto', symbol: k, spotPrice: q.price, changePct: q.changePct || 0,
                sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: 55, fearGreed: fgVal,
                cues: brief.cues?.crypto, drivers: q.drivers, news: brief.news?.world,
                tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
              });
          d.usdPrice = q.price;
          d.rawLow = computed.sessionLow;
          d.rawHigh = computed.sessionHigh;
          if (typeof q.changePct === 'number') d.changePct = q.changePct;
          d.regimeType = computed.regimeType;
          d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
          d.regimeProbabilities = computed.regimeProbabilities;
          if (typeof q.marketCap === 'number' && q.marketCap > 0) {
            d.dominance = `$${(q.marketCap / 1e9).toFixed(1)}B`;
          }
          if (computed.vol) {
            if (typeof computed.vol.vix === 'number') d.dvol = `IV ${computed.vol.vix.toFixed(1)}`;
            d.vol1d = computed.vol.vol1dStr;
            d.vol1dSub = computed.vol.vol1dSub;
            d.rawMove1d = computed.vol.move1d;
            d.vol7d = computed.vol.vol1wStr;
            d.vol7dSub = computed.vol.vol1wSub;
            d.rawMove1w = computed.vol.move1w;
            d.band = computed.vol.volBandStr;
            d.bear = computed.vol.bear;
            d.base = computed.vol.base;
            d.bull = computed.vol.bull;
          }
          if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
          if (q.marketTime) {
            const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
            d.novPerf = `${dtStr} Spot${q.volume24h ? ` • 24h Vol: $${(q.volume24h / 1e9).toFixed(2)}B` : ''}`;
          }
          if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
        });
      }
      }
    } catch (err) { console.warn('[DailyDigest] crypto hydration error:', err); }

    try {
      if (brief.commodities) {
      const vixVal = brief.us?.VIX?.price || 18.0;
      Object.keys(COMMODITIES_ASSETS).forEach((k) => {
        const q = brief.commodities[k];
        if (!q || typeof q.price !== 'number') return;
        const d = COMMODITIES_ASSETS[k];
        const dec = d.decimals || 2;
        const computed = DailyDigestMetrics.computeAssetMetrics({
              market: 'commodities', symbol: q.symbol || k, spotPrice: q.price, changePct: q.changePct || 0,
              sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: q.candles, vix: vixVal, fearGreed: d.fgScore || 55,
              cues: brief.cues?.commodities, drivers: q.drivers, news: brief.news?.world,
              tradingDays: 252, currency: '$', decimals: dec
            });
        d.price = q.price;
        d.rawChange = q.change;
        d.rawChangePct = q.changePct;
        d.regimeType = computed.regimeType;
        d.regimeProbs = computed.regimeProbabilities?.regimeProbs || q.regimeProbs;
        d.regimeProbabilities = computed.regimeProbabilities;
        d.rawLow = computed.sessionLow;
        d.rawHigh = computed.sessionHigh;
        if (q.w52Low && q.w52High) {
          d.raw52Low = q.w52Low;
          d.raw52High = q.w52High;
          d.w52Range = `${fmtUsdVal(q.w52Low, dec)} – ${fmtUsdVal(q.w52High, dec)}`;
        }
        const sign = q.change >= 0 ? '+' : '-';
        d.isPositive = q.change >= 0;
        d.changeStr = `${sign}$${Math.abs(q.change).toFixed(dec)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
        d.dayRange = `${fmtUsdVal(computed.sessionLow, dec)} – ${fmtUsdVal(computed.sessionHigh, dec)}`;
        const commFg = DailyDigestMetrics.computeMarketSentiment(vixVal, q.changePct, 18.0);
        d.fgScore = commFg;
        d.fgLabel = DailyDigestMetrics.getSentimentLabel(commFg);
        if (typeof computed.vol?.vix === 'number') {
          d.ivBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        } else {
          d.ivBadge = `CBOE VIX ${vixVal.toFixed(2)}`;
        }
        if (computed.vol) {
          d.vol1d = computed.vol.vol1dStr;
          d.vol1dSub = computed.vol.vol1dSub;
          d.rawMove1d = computed.vol.move1d;
          d.vol1w = computed.vol.vol1wStr;
          d.vol1wSub = computed.vol.vol1wSub;
          d.rawMove1w = computed.vol.move1w;
          d.volBand = computed.vol.volBandStr;
          d.rawBandLow = computed.vol.bandLow;
          d.rawBandHigh = computed.vol.bandHigh;
          d.bear = computed.vol.bearStr;
          d.base = computed.vol.baseStr;
          d.bull = computed.vol.bullStr;
          d.rawBear = computed.vol.bear;
          d.rawBase = computed.vol.base;
          d.rawBull = computed.vol.bull;
        }
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = (Array.isArray(q.drivers) && q.drivers.length) ? q.drivers : computed.drivers;
        if (Array.isArray(q.support)) d.support = q.support;
        if (Array.isArray(q.resistance)) d.resistance = q.resistance;
        if (q.marketTime) {
          const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
          d.subprice = `${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
        }
        if (Array.isArray(q.candles) && q.candles.length) d.candles = q.candles;
      });
      }
    } catch (err) { console.warn('[DailyDigest] commodities hydration error:', err); }

    try {
      if (brief.news && !Array.isArray(brief.news) && (brief.news.world || brief.news.us || brief.news.india || brief.news.stem)) {
        window.__newsBuckets = brief.news;
      } else if (Array.isArray(brief.news) && brief.news.length > 0) {
        window.__newsBuckets = null;
        NEWS_ITEMS.splice(0, NEWS_ITEMS.length, ...brief.news);
      }
    } catch (err) { console.warn('[DailyDigest] news hydration error:', err); }

    try {
      setActiveTab(activeTab);
    } catch (err) { console.warn('[DailyDigest] render error:', err); }
    if (brief.crypto?.assets) tryFetchLiveCrypto();
  } catch (e) { console.warn('[DailyDigest] live brief fetch failed:', e); }
}

function getMarketStatus(market) {
  return DailyDigestMetrics.getMarketStatus(market);
}

function renderMarketBadges() {
  ['india', 'us', 'crypto', 'commodities'].forEach((m) => {
    const el = document.getElementById(`${m}-market-badge`);
    if (!el) return;
    const st = getMarketStatus(m);
    const cls = st.open
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
      : st.isPre
        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35'
        : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/25';
    const dotCls = st.open ? 'bg-emerald-500 pulse-live' : st.isPre ? 'bg-amber-500 pulse-live' : 'bg-slate-400';
    el.className = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-mono font-bold uppercase border ${cls}`;
    el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${dotCls}"></span>${st.label}`;
  });
}

async function tryFetchLiveCrypto() {
  let updated = false;
  // Primary CORS-open live feed: Binance public API
  try {
    const bMap = { BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', BNB: 'BNBUSDT', XRP: 'XRPUSDT', DOGE: 'DOGEUSDT', ADA: 'ADAUSDT', LINK: 'LINKUSDT' };
    const syms = encodeURIComponent(JSON.stringify(Object.values(bMap)));
    const bRes = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${syms}`, { cache: 'no-store' });
    if (bRes.ok) {
      const rows = await bRes.json();
      if (Array.isArray(rows)) {
        rows.forEach((r) => {
          const k = Object.keys(bMap).find((key) => bMap[key] === r.symbol);
          if (k && CRYPTO_ASSETS[k]) {
            const p = parseFloat(r.lastPrice);
            const pct = parseFloat(r.priceChangePercent);
            const low = parseFloat(r.lowPrice);
            const high = parseFloat(r.highPrice);
            if (Number.isFinite(p)) CRYPTO_ASSETS[k].usdPrice = p;
            if (Number.isFinite(pct)) CRYPTO_ASSETS[k].changePct = pct;
            if (Number.isFinite(low)) CRYPTO_ASSETS[k].rawLow = low;
            if (Number.isFinite(high)) CRYPTO_ASSETS[k].rawHigh = high;
            updated = true;
          }
        });
      }
    }
  } catch (e) { /* try CoinGecko fallback */ }

  if (!updated) {
    try {
      const ids = Object.values(CRYPTO_ASSETS).map((c) => c.id).filter(Boolean).join(',');
      const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        Object.keys(CRYPTO_ASSETS).forEach((k) => {
          const id = CRYPTO_ASSETS[k].id;
          if (data[id] && data[id].usd) {
            CRYPTO_ASSETS[k].usdPrice = data[id].usd;
            if (typeof data[id].usd_24h_change === 'number') {
              CRYPTO_ASSETS[k].changePct = data[id].usd_24h_change;
            }
            updated = true;
          }
        });
      }
    } catch (e) { /* retain fallback */ }
  }

  if (updated) {
    const fgVal = window.__cryptoFgScore || 50;
    Object.keys(CRYPTO_ASSETS).forEach((k) => {
      const d = CRYPTO_ASSETS[k];
      if (typeof d.usdPrice !== 'number' || !Number.isFinite(d.usdPrice)) return;
      const dec = d.decimals || 2;
      const computed = DailyDigestMetrics.computeAssetMetrics({
        market: 'crypto', symbol: k, spotPrice: d.usdPrice, changePct: d.changePct || 0,
        sessionLow: d.rawLow, sessionHigh: d.rawHigh, candles: d.candles, vix: 55, fearGreed: fgVal,
        cues: window.__cues?.crypto, drivers: d.catalysts, news: window.__newsBuckets?.world,
        tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
      });
      d.rawLow = computed.sessionLow;
      d.rawHigh = computed.sessionHigh;
      d.regimeType = computed.regimeType;
      d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
      d.regimeProbabilities = computed.regimeProbabilities;
      if (computed.vol) {
        if (typeof computed.vol.vix === 'number') d.dvol = `IV ${computed.vol.vix.toFixed(1)}`;
        d.vol1d = computed.vol.vol1dStr;
        d.vol1dSub = computed.vol.vol1dSub;
        d.rawMove1d = computed.vol.move1d;
        d.vol7d = computed.vol.vol1wStr;
        d.vol7dSub = computed.vol.vol1wSub;
        d.rawMove1w = computed.vol.move1w;
        d.band = computed.vol.volBandStr;
        d.bear = computed.vol.bear;
        d.base = computed.vol.base;
        d.bull = computed.vol.bull;
      }
      if (!Array.isArray(d.catalysts) || !d.catalysts.length) {
        if (Array.isArray(computed.drivers) && computed.drivers.length) d.catalysts = computed.drivers;
      }
    });
    setTabUpdatedAt('crypto');
    if (activeTab === 'crypto') renderCryptoCard(activeTickers.crypto);
  }

  try {
    const fgRes = await fetch('https://api.alternative.me/fng/?limit=1');
    if (fgRes.ok) {
      const fgData = await fgRes.json();
      if (fgData && fgData.data && fgData.data[0]) {
        const val = parseInt(fgData.data[0].value, 10);
        const cls = fgData.data[0].value_classification;
        if (!Number.isNaN(val)) {
          window.__cryptoFgScore = val;
          const lbl = document.getElementById('crypto-fg-label');
          if (lbl) lbl.textContent = `${cls} (${val}/100)`;
          renderFearGreedDial('crypto-fg-dial', val);
          setTabUpdatedAt('crypto');
        }
      }
    }
  } catch (e) { /* retain fallback */ }
}

function applyLiveQuoteToMarket(market, key, q) {
  const fmtInr = (n) => DailyDigestMetrics.formatCurrencyValue(n, '₹', 2);
  const fmtUsdVal = (n, d = 2) => DailyDigestMetrics.formatCurrencyValue(n, '$', d);
  if (market === 'india') {
    if (key === 'NIFTY50' && q.price) {
      if (window.__cues?.india) { window.__cues.india.giftNifty = q.price; window.__cues.india.giftNiftyChangePct = q.changePct; }
      if (INDIA_ASSETS.NIFTYBEES) INDIA_ASSETS.NIFTYBEES.indexReadout = `Nifty 50: <strong class="txt-primary">${q.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'SENSEX' && q.price) {
      if (INDIA_ASSETS.SENSEXIETF) INDIA_ASSETS.SENSEXIETF.indexReadout = `Sensex: <strong class="txt-primary">${q.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'INDIAVIX' && q.price) {
      window.__indiaVixLive = q.price;
      if (window.__cues?.india) { window.__cues.india.indiaVix = q.price; if (q.changePct != null) window.__cues.india.indiaVixChangePct = q.changePct; }
      return;
    }
    if (key === 'USDINR' && q.price) {
      if (window.__cues?.india) { window.__cues.india.usdInr = q.price; if (q.changePct != null) window.__cues.india.usdInrChangePct = q.changePct; }
      return;
    }
    const d = INDIA_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const vixVal = window.__indiaVixLive || 16.5;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'india', symbol: d.symbol || key, spotPrice: q.price, changePct: q.changePct || 0,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: window.__indiaFgScore || 56,
      cues: window.__cues?.india, drivers: d.catalysts, news: window.__newsBuckets?.india, tradingDays: 252, currency: '₹', decimals: 2
    });
    d.price = q.price;
    d.rawChangePct = q.changePct;
    d.isPositive = q.change >= 0;
    d.regimeType = computed.regimeType;
    d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
    d.regimeProbabilities = computed.regimeProbabilities;
    d.changeStr = `${q.change >= 0 ? '+' : '-'}₹${Math.abs(q.change).toFixed(2)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
    d.dayRange = `${fmtInr(computed.sessionLow)} – ${fmtInr(computed.sessionHigh)}`;
    if (q.w52Low && q.w52High) d.w52Range = `${fmtInr(q.w52Low)} – ${fmtInr(q.w52High)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub;
      d.volBand = computed.vol.volBandStr; d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
    }
  } else if (market === 'us') {
    if (key === 'SP500' && q.price) {
      if (US_ASSETS.SPY) US_ASSETS.SPY.indexReadout = `S&amp;P 500: <strong class="txt-primary">${q.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>`;
      return;
    }
    if (key === 'VIX' && q.price) {
      window.__usVixLive = q.price;
      if (window.__cues?.commodities) { window.__cues.commodities.vix = q.price; if (q.changePct != null) window.__cues.commodities.vixChangePct = q.changePct; }
      return;
    }
    if (key === 'TNX10Y' && q.price) {
      if (window.__cues?.us) { window.__cues.us.tnx10y = q.price; if (q.changePct != null) window.__cues.us.tnxChangePct = q.changePct; }
      if (window.__cues?.crypto) { window.__cues.crypto.tnx10y = q.price; if (q.changePct != null) window.__cues.crypto.tnxChangePct = q.changePct; }
      return;
    }
    if (key === 'ES_FUT' && q.changePct != null) {
      if (window.__cues?.us) window.__cues.us.futuresDelta = q.changePct;
      if (window.__cues?.commodities) window.__cues.commodities.futuresDelta = q.changePct;
      return;
    }
    if (key === 'DXY' && q.price) {
      ['us', 'crypto', 'commodities'].forEach((mk) => {
        if (window.__cues?.[mk]) { window.__cues[mk].dxy = q.price; if (q.changePct != null) window.__cues[mk].dxyChangePct = q.changePct; }
      });
      return;
    }
    const d = US_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const vixVal = window.__usVixLive || 18.0;
    const usSt = getMarketStatus('us');
    const useExt = !usSt.open && typeof q.extPrice === 'number';
    const displayPrice = useExt ? q.extPrice : q.price;
    const displayChg = useExt ? (q.extChange ?? 0) : (q.change ?? 0);
    const displayChgPct = useExt ? (q.extChangePct ?? 0) : (q.changePct ?? 0);
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'us', symbol: d.symbol || key, spotPrice: displayPrice, changePct: q.changePct ?? displayChgPct,
      extChangePct: useExt ? q.extChangePct : null, extLabel: useExt ? q.extLabel : null,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: window.__usFgScore || 45,
      cues: window.__cues?.us, drivers: d.catalysts, news: window.__newsBuckets?.us, tradingDays: 252, currency: '$', decimals: 2
    });
    d.price = displayPrice; d.extPrice = useExt ? q.extPrice : null; d.extLabel = q.extLabel;
    d.rawChange = displayChg; d.rawChangePct = displayChgPct; d.isPositive = displayChg >= 0;
    d.regimeType = computed.regimeType; d.regimeProbs = computed.regimeProbabilities?.regimeProbs; d.regimeProbabilities = computed.regimeProbabilities;
    d.rawLow = computed.sessionLow; d.rawHigh = computed.sessionHigh;
    if (q.w52Low && q.w52High) { d.raw52Low = q.w52Low; d.raw52High = q.w52High; d.w52Range = `${fmtUsdVal(q.w52Low)} – ${fmtUsdVal(q.w52High)}`; }
    d.changeStr = `${displayChg >= 0 ? '+' : '-'}$${Math.abs(displayChg).toFixed(2)} (${displayChgPct >= 0 ? '+' : ''}${displayChgPct.toFixed(2)}%)`;
    d.range = `${fmtUsdVal(computed.sessionLow)} – ${fmtUsdVal(computed.sessionHigh)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub; d.rawMove1d = computed.vol.move1d;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub; d.rawMove1w = computed.vol.move1w;
      d.volBand = computed.vol.volBandStr; d.rawBandLow = computed.vol.bandLow; d.rawBandHigh = computed.vol.bandHigh;
      d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
      d.rawBear = computed.vol.bear; d.rawBase = computed.vol.base; d.rawBull = computed.vol.bull;
    }
    if (q.marketTime) {
      const dtStr = new Date(q.marketTime).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'America/New_York' });
      const regLine = useExt
        ? `Reg Close: $${q.price.toFixed(2)} (${q.change >= 0 ? '+' : ''}${Number(q.changePct || 0).toFixed(2)}%) • `
        : '';
      d.subprice = `${regLine}${dtStr} Close${q.volume ? ` • Vol: ${(q.volume / 1e6).toFixed(2)}M` : ''}`;
    }
    if (key === 'SPY' && window.__cues?.india) { window.__cues.india.usSpyClose = q.price; window.__cues.india.usSpyChangePct = q.changePct; }
    if (key === 'QQQ' && window.__cues?.crypto) { window.__cues.crypto.qqq = q.price; if (q.changePct != null) window.__cues.crypto.qqqChangePct = q.changePct; }
  } else if (market === 'commodities') {
    const d = COMMODITIES_ASSETS[key];
    if (!d || typeof q.price !== 'number') return;
    const dec = d.decimals || 2;
    const vixVal = window.__usVixLive || 18.0;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'commodities', symbol: d.symbol || key, spotPrice: q.price, changePct: q.changePct || 0,
      sessionLow: q.dayLow, sessionHigh: q.dayHigh, candles: d.candles, vix: vixVal, fearGreed: d.fgScore || 55,
      cues: window.__cues?.commodities, drivers: d.catalysts, news: window.__newsBuckets?.world, tradingDays: 252, currency: '$', decimals: dec
    });
    d.price = q.price; d.rawChange = q.change; d.rawChangePct = q.changePct; d.isPositive = q.change >= 0;
    d.regimeType = computed.regimeType; d.regimeProbs = computed.regimeProbabilities?.regimeProbs; d.regimeProbabilities = computed.regimeProbabilities;
    d.rawLow = computed.sessionLow; d.rawHigh = computed.sessionHigh;
    if (q.w52Low && q.w52High) { d.raw52Low = q.w52Low; d.raw52High = q.w52High; d.w52Range = `${fmtUsdVal(q.w52Low, dec)} – ${fmtUsdVal(q.w52High, dec)}`; }
    d.changeStr = `${q.change >= 0 ? '+' : '-'}$${Math.abs(q.change).toFixed(dec)} (${q.change >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%)`;
    d.dayRange = `${fmtUsdVal(computed.sessionLow, dec)} – ${fmtUsdVal(computed.sessionHigh, dec)}`;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr; d.vol1dSub = computed.vol.vol1dSub; d.rawMove1d = computed.vol.move1d;
      d.vol1w = computed.vol.vol1wStr; d.vol1wSub = computed.vol.vol1wSub; d.rawMove1w = computed.vol.move1w;
      d.volBand = computed.vol.volBandStr; d.rawBandLow = computed.vol.bandLow; d.rawBandHigh = computed.vol.bandHigh;
      d.bear = computed.vol.bearStr; d.base = computed.vol.baseStr; d.bull = computed.vol.bullStr;
      d.rawBear = computed.vol.bear; d.rawBase = computed.vol.base; d.rawBull = computed.vol.bull;
    }
    if (key === 'BRENT') {
      if (window.__cues?.us) { window.__cues.us.brent = q.price; if (q.changePct != null) window.__cues.us.brentChangePct = q.changePct; }
      if (window.__cues?.india) { window.__cues.india.brent = q.price; if (q.changePct != null) window.__cues.india.brentChangePct = q.changePct; }
    }
  }
}

async function refreshLiveAstro(signKey, dayKey) {
  if (!window.DailyDigestLiveRefresh || !window.DailyDigestLiveRefresh.hasProxy()) return;
  try {
    const res = await DailyDigestLiveRefresh.fetchLiveAstroSign(signKey, dayKey);
    if (res) {
      if (!window.__astroCache) window.__astroCache = {};
      const sk = signKey.toLowerCase();
      if (!window.__astroCache[sk]) window.__astroCache[sk] = {};
      window.__astroCache[sk][dayKey.toLowerCase()] = res;
      setTabUpdatedAt('astro');
      if (activeTab === 'astro') renderAstroCard();
    }
  } catch (e) {}
}

async function tryLiveRefreshAll() {
  const lr = window.DailyDigestLiveRefresh;
  if (!lr || window.__liveRefreshRunning) return;
  window.__liveRefreshRunning = true;
  try {
    const marketOrder = ['us', 'india', 'commodities'].sort((a, b) => (a === activeTab ? -1 : b === activeTab ? 1 : 0));
    const refreshMarket = async (m) => {
      const list = [...(lr.MARKET_SYMBOLS[m] || [])];
      const activeTk = activeTickers[m];
      list.sort((a, b) => (a.key === activeTk ? -1 : b.key === activeTk ? 1 : 0));
      const usClosed = m === 'us' && !getMarketStatus('us').open;
      let anyUpdated = false;
      await lr.runBatched(list, 4, async (item) => {
        try {
          const q = await lr.fetchYahooLiveQuote(item.symbol, usClosed && !item.isIndex, item.decimals || 2);
          applyLiveQuoteToMarket(m, item.key, q);
          anyUpdated = true;
        } catch (e) {}
      });
      if (anyUpdated) {
        setTabUpdatedAt(m);
        if (activeTab === m) setActiveTab(m);
      }
    };

    // Run active market + news + active astro in parallel first, then remaining markets
    const tasks = [
      (async () => {
        try {
          const buckets = await lr.fetchLiveNewsBuckets();
          if (buckets && (buckets.world.length || buckets.us.length || buckets.india.length || buckets.stem.length)) {
            window.__newsBuckets = {
              world: buckets.world.length ? buckets.world : (window.__newsBuckets?.world || []),
              us: buckets.us.length ? buckets.us : (window.__newsBuckets?.us || []),
              india: buckets.india.length ? buckets.india : (window.__newsBuckets?.india || []),
              stem: buckets.stem.length ? buckets.stem : (window.__newsBuckets?.stem || [])
            };
            setTabUpdatedAt('intel');
            if (activeTab === 'intel') renderNewsCard();
          }
        } catch (e) {}
      })()
    ];
    if (lr.hasProxy()) {
      tasks.push(refreshMarket(marketOrder[0]));
      tasks.push(refreshLiveAstro(activeAstroSign, activeAstroDay));
    }
    await Promise.allSettled(tasks);

    if (lr.hasProxy()) {
      for (let i = 1; i < marketOrder.length; i += 1) {
        await refreshMarket(marketOrder[i]);
      }
    }
  } finally {
    window.__liveRefreshRunning = false;
  }
}
