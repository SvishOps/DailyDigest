// DailyDigest — Ticker search catalog and dropdown lookup
const EXTRA_TICKER_CATALOG = {
  india: [
    ['TATAMOTORS', 'Tata Motors Ltd'], ['BAJFINANCE', 'Bajaj Finance Ltd'], ['LT', 'Larsen & Toubro Ltd'],
    ['MARUTI', 'Maruti Suzuki India'], ['TITAN', 'Titan Company Ltd'], ['ADANIENT', 'Adani Enterprises Ltd'],
    ['WIPRO', 'Wipro Ltd'], ['HCLTECH', 'HCL Technologies Ltd'], ['SUNPHARMA', 'Sun Pharmaceutical'],
    ['AXISBANK', 'Axis Bank Ltd'], ['KOTAKBANK', 'Kotak Mahindra Bank'], ['ASIANPAINT', 'Asian Paints Ltd'],
    ['ULTRACEMCO', 'UltraTech Cement Ltd'], ['NTPC', 'NTPC Ltd'], ['ONGC', 'Oil & Natural Gas Corp'],
    ['JSWSTEEL', 'JSW Steel Ltd'], ['DMART', 'Avenue Supermarts (DMart)'], ['TRENT', 'Trent Ltd'],
    ['ZOMATO', 'Eternal (Zomato)'], ['BAJAJFINSV', 'Bajaj Finserv Ltd']
  ],
  us: [
    ['AMD', 'Advanced Micro Devices'], ['NFLX', 'Netflix Inc.'], ['AVGO', 'Broadcom Inc.'],
    ['PLTR', 'Palantir Technologies'], ['CRM', 'Salesforce Inc.'], ['ORCL', 'Oracle Corporation'],
    ['INTC', 'Intel Corporation'], ['MU', 'Micron Technology'], ['UBER', 'Uber Technologies'],
    ['COIN', 'Coinbase Global'], ['MSTR', 'Strategy (MicroStrategy)'], ['ARM', 'Arm Holdings'],
    ['SMCI', 'Super Micro Computer'], ['JPM', 'JPMorgan Chase & Co.'], ['V', 'Visa Inc.'],
    ['MA', 'Mastercard Inc.'], ['LLY', 'Eli Lilly & Co.'], ['XOM', 'Exxon Mobil Corp.'],
    ['COST', 'Costco Wholesale'], ['DIS', 'Walt Disney Co.'], ['TLT', 'iShares 20+ Yr Treasury ETF'],
    ['GLD', 'SPDR Gold Shares ETF'], ['SLV', 'iShares Silver Trust ETF'], ['TQQQ', 'ProShares UltraPro QQQ'],
    ['SOXL', 'Direxion Daily Semicond Bull 3X']
  ],
  crypto: [
    ['AVAX', 'Avalanche', 'avalanche-2'], ['TON', 'Toncoin', 'the-open-network'], ['SUI', 'Sui', 'sui'],
    ['DOT', 'Polkadot', 'polkadot'], ['NEAR', 'NEAR Protocol', 'near'], ['ARB', 'Arbitrum', 'arbitrum'],
    ['OP', 'Optimism', 'optimism'], ['APT', 'Aptos', 'aptos'], ['INJ', 'Injective', 'injective-protocol'],
    ['UNI', 'Uniswap', 'uniswap'], ['AAVE', 'Aave', 'aave'], ['LTC', 'Litecoin', 'litecoin'],
    ['BCH', 'Bitcoin Cash', 'bitcoin-cash'], ['PEPE', 'Pepe', 'pepe'], ['SHIB', 'Shiba Inu', 'shiba-inu']
  ],
  comm: [
    ['COPPER', 'Copper Futures (HG=F)'], ['PLATINUM', 'Platinum Spot (XPT/USD)'],
    ['PALLADIUM', 'Palladium Spot (XPD/USD)'], ['WHEAT', 'CBOT Wheat Futures'],
    ['CORN', 'CBOT Corn Futures'], ['COFFEE', 'ICE Coffee Futures']
  ]
};

async function fetchSingleCoinGeckoPrice(sym, cgId) {
  if (!CRYPTO_ASSETS[sym]) return;
  try {
    let resolvedId = cgId || CRYPTO_ASSETS[sym].id;
    if (!resolvedId || resolvedId === sym.toLowerCase()) {
      const sRes = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(sym)}`, { cache: 'no-store' });
      if (sRes.ok) {
        const sData = await sRes.json();
        const exact = (sData?.coins || []).find((c) => c.symbol?.toUpperCase() === sym) || sData?.coins?.[0];
        if (exact?.id) {
          resolvedId = exact.id;
          CRYPTO_ASSETS[sym].id = resolvedId;
          CRYPTO_ASSETS[sym].name = exact.name || CRYPTO_ASSETS[sym].name;
        }
      }
    }
    if (!resolvedId) return;
    const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(resolvedId)}&vs_currencies=usd&include_24hr_change=true`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const row = data?.[resolvedId];
    if (!row || typeof row.usd !== 'number') return;
    const d = CRYPTO_ASSETS[sym];
    const dec = row.usd < 1 ? 4 : 2;
    d.usdPrice = row.usd;
    d.decimals = dec;
    if (typeof row.usd_24h_change === 'number') d.changePct = row.usd_24h_change;
    const computed = DailyDigestMetrics.computeAssetMetrics({
      market: 'crypto', symbol: sym, spotPrice: row.usd, changePct: d.changePct || 0,
      vix: 55, fearGreed: window.__cryptoFgScore || 50, tradingDays: 365, currency: '$', decimals: dec, isCrypto: true
    });
    d.regimeType = computed.regimeType;
    d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
    d.regimeProbabilities = computed.regimeProbabilities;
    if (computed.vol) {
      d.vol1d = computed.vol.vol1dStr;
      d.vol1dSub = computed.vol.vol1dSub;
      d.vol7d = computed.vol.vol1wStr;
      d.vol7dSub = computed.vol.vol1wSub;
      d.band = computed.vol.volBandStr;
      d.bear = computed.vol.bear;
      d.base = computed.vol.base;
      d.bull = computed.vol.bull;
    }
    d.novPerf = 'Live CoinGecko Spot';
    if (activeTab === 'crypto' && activeTickers.crypto === sym) renderCryptoCard(sym);
  } catch (e) {}
}

async function fetchCustomEquityQuote(marketKey, sym, assetsObj, renderFn) {
  const commYahooMap = { PLATINUM: 'PL=F', PALLADIUM: 'PA=F', WHEAT: 'ZW=F', CORN: 'ZC=F', COFFEE: 'KC=F' };
  const ySym = marketKey === 'india' ? `${sym}.NS` : (marketKey === 'comm' ? (commYahooMap[sym] || `${sym}=F`) : sym);
  const target = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=1d&interval=1d`;
  const proxies = window.DD_CORS_PROXY
    ? [`${window.DD_CORS_PROXY}${encodeURIComponent(target)}`]
    : [`https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`];
  for (const url of proxies) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!res.ok) continue;
      const json = await res.json();
      const meta = json?.chart?.result?.[0]?.meta;
      if (!meta || typeof meta.regularMarketPrice !== 'number') continue;
      const price = meta.regularMarketPrice;
      const prev = meta.chartPreviousClose || meta.previousClose || price;
      const chg = price - prev;
      const chgPct = prev ? (chg / prev) * 100 : 0;
      const cur = marketKey === 'india' ? '₹' : '$';
      const d = assetsObj[sym];
      if (!d) return;
      const computed = DailyDigestMetrics.computeAssetMetrics({
        market: marketKey === 'comm' ? 'commodities' : marketKey,
        symbol: ySym, spotPrice: price, changePct: chgPct,
        sessionLow: meta.regularMarketDayLow || price * 0.99,
        sessionHigh: meta.regularMarketDayHigh || price * 1.01,
        vix: marketKey === 'india' ? 16.5 : 20, fearGreed: 50,
        tradingDays: 252, currency: cur, decimals: 2
      });
      d.price = price;
      d.rawChange = chg;
      d.rawChangePct = chgPct;
      d.isPositive = chg >= 0;
      d.rawLow = computed.sessionLow;
      d.rawHigh = computed.sessionHigh;
      d.dayRange = `${cur}${computed.sessionLow.toFixed(2)} – ${cur}${computed.sessionHigh.toFixed(2)}`;
      if (typeof meta.fiftyTwoWeekLow === 'number' && typeof meta.fiftyTwoWeekHigh === 'number') {
        d.raw52Low = meta.fiftyTwoWeekLow;
        d.raw52High = meta.fiftyTwoWeekHigh;
        d.w52Range = `${cur}${meta.fiftyTwoWeekLow.toFixed(2)} – ${cur}${meta.fiftyTwoWeekHigh.toFixed(2)}`;
      }
      if (typeof computed.vol?.vix === 'number') {
        d.vixBadge = `IV ${computed.vol.vix.toFixed(1)}`;
        d.ivBadge = `IV ${computed.vol.vix.toFixed(1)}`;
      }
      d.regimeType = computed.regimeType;
      d.regimeProbs = computed.regimeProbabilities?.regimeProbs;
      d.regimeProbabilities = computed.regimeProbabilities;
      const sign = chg >= 0 ? '+' : '-';
      d.changeStr = `${sign}${cur}${Math.abs(chg).toFixed(2)} (${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%)`;
      d.subprice = 'Live Yahoo Quote • On-Demand';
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
      renderFn(sym);
      return;
    } catch (e) {}
  }
}

function setupSearchDropdown(marketKey, assetsObj, onSelect, createCustom) {
  const form = document.getElementById(`${marketKey}-search-form`);
  const input = document.getElementById(`${marketKey}-search-input`);
  const toggleBtn = document.getElementById(`${marketKey}-dropdown-toggle`);
  const menu = document.getElementById(`${marketKey}-dropdown-menu`);
  if (!form || !input || !toggleBtn || !menu) return;

  let cgTimer = null;
  let cgSeq = 0;

  const bindMenuClicks = () => {
    menu.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-pick');
        input.value = '';
        menu.classList.add('hidden');
        onSelect(picked);
      });
    });
    menu.querySelectorAll('[data-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-extra');
        const name = btn.getAttribute('data-name') || sym;
        const cgId = btn.getAttribute('data-cg') || '';
        if (!assetsObj[sym]) createCustom(sym, name, cgId);
        input.value = '';
        menu.classList.add('hidden');
        onSelect(sym);
        if (marketKey === 'crypto' && cgId) fetchSingleCoinGeckoPrice(sym, cgId);
      });
    });
    menu.querySelectorAll('[data-custom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-custom');
        if (!assetsObj[sym]) createCustom(sym);
        input.value = '';
        menu.classList.add('hidden');
        onSelect(sym);
      });
    });
  };

  const renderMenu = (filterText = '', remoteCrypto = null) => {
    const q = filterText.trim().toUpperCase();
    const pinnedEntries = Object.entries(assetsObj).filter(([k, v]) =>
      !q || k.includes(q) || (v.name && v.name.toUpperCase().includes(q))
    );
    const extras = (EXTRA_TICKER_CATALOG[marketKey] || []).filter(([sym, name]) =>
      !assetsObj[sym] && (!q || sym.includes(q) || name.toUpperCase().includes(q))
    );

    let html = '';
    if (pinnedEntries.length) {
      html += `<div class="px-2.5 py-1 text-[11.5px] uppercase tracking-wider txt-muted">Pinned</div>`;
      html += pinnedEntries.map(([k, v]) => `
        <button type="button" data-pick="${k}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
          <span class="font-bold txt-primary">${k}</span>
          <span class="txt-muted truncate">${v.name}</span>
        </button>
      `).join('');
    }
    if (extras.length) {
      html += `<div class="px-2.5 pt-2 pb-1 text-[11.5px] uppercase tracking-wider txt-muted border-t divider-line mt-1">More Tickers (${marketKey === 'crypto' ? 'CoinGecko Live' : 'TradingView'})</div>`;
      html += extras.slice(0, 12).map(([sym, name, cgId]) => `
        <button type="button" data-extra="${sym}" data-name="${name}" data-cg="${cgId || ''}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
          <span class="font-bold text-emerald-600 dark:text-emerald-400">${sym}</span>
          <span class="txt-muted truncate">${name}</span>
        </button>
      `).join('');
    }
    if (marketKey === 'crypto' && Array.isArray(remoteCrypto) && remoteCrypto.length) {
      const seen = new Set([...pinnedEntries.map(([k]) => k), ...extras.map(([s]) => s)]);
      const liveHits = remoteCrypto.filter((c) => c.symbol && !seen.has(c.symbol.toUpperCase())).slice(0, 8);
      if (liveHits.length) {
        html += `<div class="px-2.5 pt-2 pb-1 text-[11.5px] uppercase tracking-wider txt-muted border-t divider-line mt-1">CoinGecko Live Results</div>`;
        html += liveHits.map((c) => {
          const sym = DailyDigestMetrics.escapeHtml(c.symbol.toUpperCase());
          const nameEsc = DailyDigestMetrics.escapeHtml(c.name || '');
          const idEsc = DailyDigestMetrics.escapeHtml(c.id || '');
          return `
            <button type="button" data-extra="${sym}" data-name="${nameEsc}" data-cg="${idEsc}" class="dropdown-item w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono cursor-pointer">
              <span class="font-bold text-sky-600 dark:text-sky-400">${sym}</span>
              <span class="txt-muted truncate">${nameEsc}</span>
            </button>
          `;
        }).join('');
      }
    }
    if (q && !assetsObj[q]) {
      const qEsc = DailyDigestMetrics.escapeHtml(q);
      html += `<button type="button" data-custom="${qEsc}" class="dropdown-item w-full text-left px-3 py-2 rounded-xl text-xs font-mono text-emerald-600 dark:text-emerald-400 cursor-pointer border-t divider-line mt-1 pt-2">+ Load custom ticker: <strong>${qEsc}</strong></button>`;
    }
    menu.innerHTML = html;
    bindMenuClicks();
  };

  const populate = (filterText = '') => {
    renderMenu(filterText, null);
    if (marketKey === 'crypto') {
      const qRaw = filterText.trim();
      clearTimeout(cgTimer);
      if (qRaw.length >= 2) {
        const seq = ++cgSeq;
        cgTimer = setTimeout(async () => {
          try {
            const res = await fetch(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(qRaw)}`, { cache: 'no-store' });
            if (!res.ok || seq !== cgSeq) return;
            const data = await res.json();
            renderMenu(filterText, data?.coins || []);
          } catch (e) {}
        }, 220);
      }
    }
  };

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    populate(input.value);
    menu.classList.toggle('hidden');
  });

  input.addEventListener('focus', () => {
    populate(input.value);
    menu.classList.remove('hidden');
  });

  input.addEventListener('input', () => {
    populate(input.value);
    menu.classList.remove('hidden');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim().toUpperCase();
    if (!q) return;
    if (!assetsObj[q]) createCustom(q);
    input.value = '';
    menu.classList.add('hidden');
    onSelect(q);
    if (marketKey === 'crypto') fetchSingleCoinGeckoPrice(q, assetsObj[q]?.id);
  });
}
