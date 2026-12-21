(function () {
  const CARD_META = {
    india: { title: 'Indian Markets', icon: '<svg class="w-5 h-3.5 rounded-[2px] border border-black/15" viewBox="0 0 24 16"><rect width="24" height="5.33" fill="#FF9933"/><rect width="24" height="5.34" y="5.33" fill="#FFF"/><rect width="24" height="5.33" y="10.67" fill="#138808"/><circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" stroke-width="0.7"/></svg>', tab: 'india', kicker: 'NSE / BSE • INDIAN MARKETS' },
    us: { title: 'U.S. Markets', icon: '<svg class="w-5 h-3.5 rounded-[2px] border border-black/15" viewBox="0 0 24 16"><rect width="24" height="16" fill="#B22234"/><rect width="24" height="2.28" y="2.28" fill="#FFF"/><rect width="24" height="2.28" y="6.85" fill="#FFF"/><rect width="24" height="2.28" y="11.42" fill="#FFF"/><rect width="10.5" height="9.14" fill="#3C3B6E"/></svg>', tab: 'us', kicker: 'NYSE / NASDAQ • U.S. MARKETS' },
    crypto: { title: 'Crypto Markets', icon: '<svg class="w-5 h-5 shrink-0" viewBox="0 0 32 32" aria-label="Bitcoin"><circle cx="16" cy="16" r="16" fill="#F7931A"/><path fill="#FFF" d="M22.5 14.1c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.6-.4-.7 2.6c-.4-.1-.9-.2-1.3-.3l.7-2.6-1.6-.4-.7 2.7c-.3-.1-.7-.2-1-.2l-2.3-.6-.4 1.7s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.2c0 0 .1 0 .2.1l-.2-.1-1.1 4.5c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.1.5c.4.1.8.2 1.2.3l-.7 2.7 1.6.4.7-2.7c.4.1.9.2 1.3.3l-.7 2.7 1.6.4.7-2.7c2.8.5 4.9.3 5.8-2.2.7-2-.1-3.2-1.5-4 1.1-.2 1.9-1 2.1-2.5zm-3.8 5.3c-.5 2-3.9.9-5 .6l.9-3.6c1.1.3 4.6.8 4.1 3zm.5-5.3c-.5 1.8-3.3.9-4.2.7l.8-3.2c.9.2 3.9.7 3.4 2.5z"/></svg>', tab: 'crypto', kicker: '24/7 GLOBAL SPOT (USD) • CRYPTO MARKETS' },
    commodities: { title: 'Commodities', icon: '🛢️', tab: 'commodities', kicker: 'GLOBAL FUTURES & SPOT • COMMODITIES' },
    astro: { title: 'Astro Daily', icon: '♉', tab: 'astro', kicker: 'ASTRO DAILY • VEDIC & WESTERN' },
    news: { title: 'World News', icon: '🌐', tab: 'intel', kicker: 'WORLD NEWS • GLOBAL, U.S., INDIA & STEM' }
  };

  const FALLBACK_FX = {
    USD: { prefix: '$', value: 1, decimals: 2 },
    INR: { prefix: '₹', value: null, decimals: 2 },
    EUR: { prefix: '€', value: null, decimals: 3 },
    GBP: { prefix: '£', value: null, decimals: 3 },
    JPY: { prefix: '¥', value: null, decimals: 2 },
    AED: { prefix: 'AED ', value: null, decimals: 3 },
    CHF: { prefix: 'Fr ', value: null, decimals: 3 },
    CAD: { prefix: 'C$', value: null, decimals: 3 },
    AUD: { prefix: 'A$', value: null, decimals: 3 }
  };

  const FALLBACK_MARKETS = {
    india: {
      NIFTYBEES: { name: 'Nippon India ETF Nifty 50 BeES', symbol: 'NSE:NIFTYBEES', price: null, decimals: 2, drivers: [] },
      SENSEXIETF: { name: 'ICICI Prudential BSE Sensex ETF', symbol: 'BSE:SENSEXIETF', price: null, decimals: 2, drivers: [] },
      BANKBEES: { name: 'Nippon India ETF Bank BeES', symbol: 'NSE:BANKBEES', price: null, decimals: 2, drivers: [] },
      GOLDBEES: { name: 'Nippon India ETF Gold BeES', symbol: 'NSE:GOLDBEES', price: null, decimals: 2, drivers: [] },
      RELIANCE: { name: 'Reliance Industries Ltd', symbol: 'NSE:RELIANCE', price: null, decimals: 2, drivers: [] },
      HDFCBANK: { name: 'HDFC Bank Ltd', symbol: 'NSE:HDFCBANK', price: null, decimals: 2, drivers: [] },
      TCS: { name: 'Tata Consultancy Services Ltd', symbol: 'NSE:TCS', price: null, decimals: 2, drivers: [] },
      INFY: { name: 'Infosys Ltd', symbol: 'NSE:INFY', price: null, decimals: 2, drivers: [] },
      ICICIBANK: { name: 'ICICI Bank Ltd', symbol: 'NSE:ICICIBANK', price: null, decimals: 2, drivers: [] },
      SBIN: { name: 'State Bank of India', symbol: 'NSE:SBIN', price: null, decimals: 2, drivers: [] },
      ITC: { name: 'ITC Ltd', symbol: 'NSE:ITC', price: null, decimals: 2, drivers: [] }
    },
    us: {
      SPY: { name: 'SPDR S&P 500 ETF Trust', symbol: 'NYSE:SPY', price: null, decimals: 2, drivers: [] },
      QQQ: { name: 'Invesco QQQ Trust', symbol: 'NASDAQ:QQQ', price: null, decimals: 2, drivers: [] },
      DIA: { name: 'SPDR Dow Jones Industrial ETF', symbol: 'NYSE:DIA', price: null, decimals: 2, drivers: [] },
      IWM: { name: 'iShares Russell 2000 ETF', symbol: 'NYSE:IWM', price: null, decimals: 2, drivers: [] },
      NVDA: { name: 'NVIDIA Corporation', symbol: 'NASDAQ:NVDA', price: null, decimals: 2, drivers: [] },
      AAPL: { name: 'Apple Inc.', symbol: 'NASDAQ:AAPL', price: null, decimals: 2, drivers: [] },
      MSFT: { name: 'Microsoft Corporation', symbol: 'NASDAQ:MSFT', price: null, decimals: 2, drivers: [] },
      GOOGL: { name: 'Alphabet Inc.', symbol: 'NASDAQ:GOOGL', price: null, decimals: 2, drivers: [] },
      AMZN: { name: 'Amazon.com Inc.', symbol: 'NASDAQ:AMZN', price: null, decimals: 2, drivers: [] },
      META: { name: 'Meta Platforms Inc.', symbol: 'NASDAQ:META', price: null, decimals: 2, drivers: [] },
      TSLA: { name: 'Tesla Inc.', symbol: 'NASDAQ:TSLA', price: null, decimals: 2, drivers: [] }
    },
    crypto: {
      BTC: { id: 'bitcoin', name: 'Bitcoin (BTC / USD)', symbol: 'BTC / USD', price: null, decimals: 0, drivers: [] },
      ETH: { id: 'ethereum', name: 'Ethereum (ETH / USD)', symbol: 'ETH / USD', price: null, decimals: 0, drivers: [] },
      SOL: { id: 'solana', name: 'Solana (SOL / USD)', symbol: 'SOL / USD', price: null, decimals: 2, drivers: [] },
      BNB: { id: 'binancecoin', name: 'BNB (BNB / USD)', symbol: 'BNB / USD', price: null, decimals: 2, drivers: [] },
      XRP: { id: 'ripple', name: 'XRP (XRP / USD)', symbol: 'XRP / USD', price: null, decimals: 4, drivers: [] },
      DOGE: { id: 'dogecoin', name: 'Dogecoin (DOGE / USD)', symbol: 'DOGE / USD', price: null, decimals: 4, drivers: [] },
      ADA: { id: 'cardano', name: 'Cardano (ADA / USD)', symbol: 'ADA / USD', price: null, decimals: 3, drivers: [] },
      LINK: { id: 'chainlink', name: 'Chainlink (LINK / USD)', symbol: 'LINK / USD', price: null, decimals: 2, drivers: [] }
    },
    commodities: {
      GOLD: { name: 'Gold Spot (XAU / USD)', symbol: 'XAU / USD', price: null, decimals: 2, drivers: [] },
      BRENT: { name: 'Brent Crude Oil (BZ=F)', symbol: 'ICE:BRENT', price: null, decimals: 2, drivers: [] },
      WTI: { name: 'WTI Crude Oil (CL=F)', symbol: 'NYMEX:WTI', price: null, decimals: 2, drivers: [] },
      SILVER: { name: 'Silver Spot (XAG / USD)', symbol: 'XAG / USD', price: null, decimals: 2, drivers: [] },
      NATGAS: { name: 'Natural Gas (NG=F)', symbol: 'NYMEX:NG', price: null, decimals: 3, drivers: [] },
      COPPER: { name: 'High Grade Copper (HG=F)', symbol: 'COMEX:HG', price: null, decimals: 2, drivers: [] }
    }
  };

  const ASTRO_SIGNS = [
    { key: 'ARIES', glyph: '♈', vedic: 'Mesha (Aries)', western: 'Aries' },
    { key: 'TAURUS', glyph: '♉', vedic: 'Vrishabha (Taurus)', western: 'Taurus' },
    { key: 'GEMINI', glyph: '♊', vedic: 'Mithuna (Gemini)', western: 'Gemini' },
    { key: 'CANCER', glyph: '♋', vedic: 'Karka (Cancer)', western: 'Cancer' },
    { key: 'LEO', glyph: '♌', vedic: 'Simha (Leo)', western: 'Leo' },
    { key: 'VIRGO', glyph: '♍', vedic: 'Kanya (Virgo)', western: 'Virgo' },
    { key: 'LIBRA', glyph: '♎', vedic: 'Tula (Libra)', western: 'Libra' },
    { key: 'SCORPIO', glyph: '♏', vedic: 'Vrishchika (Scorpio)', western: 'Scorpio' },
    { key: 'SAGITTARIUS', glyph: '♐', vedic: 'Dhanu (Sagittarius)', western: 'Sagittarius' },
    { key: 'CAPRICORN', glyph: '♑', vedic: 'Makara (Capricorn)', western: 'Capricorn' },
    { key: 'AQUARIUS', glyph: '♒', vedic: 'Kumbha (Aquarius)', western: 'Aquarius' },
    { key: 'PISCES', glyph: '♓', vedic: 'Meena (Pisces)', western: 'Pisces' }
  ];

  const FALLBACK_NEWS = [];

  const DRIVER_HEADERS = [
    { label: 'MACRO & FLOWS', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
    { label: 'CATALYST & POLICY', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
    { label: 'SECTOR & RISK', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
    { label: 'RATES & FX', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
    { label: 'MARKET IMPACT', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' }
  ];

  let activeFx = 'USD';
  let isLight = false;
  let activeTf = '1M';
  const esc = (s) => window.DailyDigestMetrics.escapeHtml(s);
  const safeUrl = (u) => window.DailyDigestMetrics.safeHttpUrl(u);

  function fmtPrice(val, currency, dec = 2) {
    if (val === null || val === undefined || val === '' || !Number.isFinite(Number(val))) return '—';
    if (currency === 'INR') {
      return window.DailyDigestMetrics.formatCurrencyValue(val, '₹', dec);
    }
    return window.DailyDigestMetrics.formatCurrencyValue(Number(val), '$', dec);
  }

  function renderDialSvg(score) {
    const clamped = Math.max(0, Math.min(100, score));
    const angle = -90 + (clamped / 100) * 180;
    const scoreColor = clamped <= 35 ? '#f43f5e' : clamped >= 60 ? '#10b981' : '#f59e0b';
    const label = clamped <= 24 ? 'Extreme Fear' : clamped <= 44 ? 'Fear' : clamped <= 56 ? 'Neutral' : clamped <= 75 ? 'Greed' : 'Extreme Greed';
    return {
      label: `${label} (${clamped}/100)`,
      svg: `
        <svg viewBox="0 0 200 112" class="w-40 h-22 overflow-visible mx-auto">
          <path d="M 20 96 A 80 80 0 0 1 65 24" fill="none" stroke="#f43f5e" stroke-width="12" stroke-linecap="round" opacity="0.85"/>
          <path d="M 71 21 A 80 80 0 0 1 129 21" fill="none" stroke="#f59e0b" stroke-width="12" stroke-linecap="round" opacity="0.85"/>
          <path d="M 135 24 A 80 80 0 0 1 180 96" fill="none" stroke="#10b981" stroke-width="12" stroke-linecap="round" opacity="0.85"/>
          <g transform="translate(100, 96) rotate(${angle})">
            <line x1="0" y1="0" x2="0" y2="-66" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
            <circle cx="0" cy="0" r="5" fill="currentColor" />
          </g>
          <text x="100" y="84" text-anchor="middle" fill="${scoreColor}" font-family="JetBrains Mono, monospace" font-weight="700" font-size="22">${clamped}</text>
          <text x="18" y="114" text-anchor="start" fill="currentColor" fill-opacity="0.65" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="11.5">FEAR</text>
          <text x="182" y="114" text-anchor="end" fill="currentColor" fill-opacity="0.65" font-family="IBM Plex Sans, sans-serif" font-weight="600" font-size="11.5">GREED</text>
        </svg>
      `
    };
  }

  function generateFallbackCandles_REMOVED() {}

  function getTradingViewSymbol(cardKey, tickerKey) {
    const usMap = {
      SPY: 'AMEX:SPY', QQQ: 'NASDAQ:QQQ', DIA: 'AMEX:DIA', IWM: 'AMEX:IWM',
      NVDA: 'NASDAQ:NVDA', AAPL: 'NASDAQ:AAPL', MSFT: 'NASDAQ:MSFT',
      GOOGL: 'NASDAQ:GOOGL', AMZN: 'NASDAQ:AMZN', META: 'NASDAQ:META', TSLA: 'NASDAQ:TSLA'
    };
    const cryptoMap = {
      BTC: 'BINANCE:BTCUSDT', ETH: 'BINANCE:ETHUSDT', SOL: 'BINANCE:SOLUSDT',
      BNB: 'BINANCE:BNBUSDT', XRP: 'BINANCE:XRPUSDT', DOGE: 'BINANCE:DOGEUSDT',
      ADA: 'BINANCE:ADAUSDT', LINK: 'BINANCE:LINKUSDT'
    };
    const commMap = {
      GOLD: 'TVC:GOLD',
      SILVER: 'TVC:SILVER',
      BRENT: 'TVC:UKOIL',
      WTI: 'TVC:USOIL',
      NATGAS: 'NYMEX:NG1!',
      COPPER: 'COMEX:HG1!'
    };
    if (cardKey === 'us') return usMap[tickerKey] || (tickerKey ? tickerKey : null);
    if (cardKey === 'crypto') return cryptoMap[tickerKey] || (tickerKey ? `BINANCE:${tickerKey}USDT` : null);
    if (cardKey === 'commodities') return commMap[tickerKey] || null;
    return null;
  }

  function getTradingViewTimeframe(tf, isClosed) {
    const map = {
      '1D': { range: isClosed ? '5D' : '1D', label: isClosed ? 'Last Session (5D)' : '1D Live' },
      '1W': { range: '5D', label: '1W (5D)' },
      '1M': { range: '1M', label: '1M' },
      '3M': { range: '3M', label: '3M' },
      '1Y': { range: '12M', label: '1Y' }
    };
    return map[tf] || map['1M'];
  }

  function renderTradingViewWidget(container, tvSymbol, tf, cardKey) {
    const mStatus = window.DailyDigestMetrics.getMarketStatus(cardKey);
    const spec = getTradingViewTimeframe(tf, !mStatus.open);
    const theme = isLight ? 'light' : 'dark';
    const bg = isLight ? '#f0e9db' : '#0c121e';
    container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'tradingview-widget-container w-full h-full';
    wrap.style.cssText = 'width:100%;height:100%;';
    const widgetDiv = document.createElement('div');
    widgetDiv.className = 'tradingview-widget-container__widget w-full h-full';
    widgetDiv.style.cssText = 'width:100%;height:100%;';
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.async = true;
    const cfg = {
      autosize: true,
      width: '100%',
      height: '100%',
      symbol: tvSymbol,
      range: spec.range,
      timezone: 'Asia/Kolkata',
      theme,
      style: '1',
      locale: 'en',
      backgroundColor: bg,
      gridColor: isLight ? 'rgba(61, 56, 50, 0.08)' : 'rgba(148, 163, 184, 0.08)',
      hide_top_toolbar: false,
      hide_side_toolbar: false,
      hide_legend: false,
      withdateranges: true,
      allow_symbol_change: true,
      save_image: false,
      calendar: false,
      support_host: 'https://www.tradingview.com'
    };
    script.textContent = JSON.stringify(cfg);
    wrap.appendChild(widgetDiv);
    wrap.appendChild(script);
    container.appendChild(wrap);
  }

  function renderChart(containerId, ohlcId, symbol, basePrice, realCandles, levels, cardKey, tickerKey, useTradingView) {
    const container = document.getElementById(containerId);
    const ohlcEl = document.getElementById(ohlcId);
    if (!container) return;

    const tvSym = useTradingView ? getTradingViewSymbol(cardKey, tickerKey) : null;
    if (tvSym) {
      const mStatus = window.DailyDigestMetrics.getMarketStatus(cardKey);
      const spec = getTradingViewTimeframe(activeTf, !mStatus.open);
      if (ohlcEl) ohlcEl.textContent = `${tvSym} • ${spec.label}`;
      const nextKey = `${tvSym}|${activeTf || '1M'}|${isLight ? 'light' : 'dark'}|${mStatus.open ? '1' : '0'}`;
      if (container.dataset.tvKey === nextKey && container.querySelector('.tradingview-widget-container')) {
        return;
      }
      container.dataset.tvKey = nextKey;
      container.innerHTML = '';
      renderTradingViewWidget(container, tvSym, activeTf, cardKey);
      return;
    }
    delete container.dataset.tvKey;
    container.innerHTML = '';
    if (ohlcEl) ohlcEl.textContent = 'Awaiting live chart data';
  }

  function renderHeader(cardKey) {
    const meta = CARD_META[cardKey] || CARD_META.india;
    document.title = `${meta.title} — Daily Digest`;
    const titleEl = document.getElementById('card-header-title');
    const iconEl = document.getElementById('card-header-icon');
    const hubLink = document.getElementById('card-hub-link');
    if (titleEl) titleEl.textContent = meta.title;
    if (iconEl) iconEl.innerHTML = meta.icon;
    if (hubLink) hubLink.href = `../index.html?tab=${meta.tab}`;

    const clockEl = document.getElementById('live-clock');
    const updateClock = () => {
      if (!clockEl) return;
      try {
        const fmt = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit', hour12: false
        });
        clockEl.textContent = `${fmt.format(new Date()).toUpperCase().replace(',', '')} IST`;
      } catch {}
    };
    updateClock();
    setInterval(updateClock, 30000);
  }

  function setupFxAndTheme(onThemeChange, onFxChange) {
    const savedFx = (() => { try { return localStorage.getItem('dd_fx_target'); } catch { return null; } })();
    if (savedFx && FALLBACK_FX[savedFx]) activeFx = savedFx;
    const fxSel = document.getElementById('fx-target-select');
    const fxVal = document.getElementById('fx-rate-value');
    if (fxSel) fxSel.value = activeFx;
    const renderFx = () => {
      const fx = FALLBACK_FX[activeFx];
      if (fxVal && fx) fxVal.textContent = typeof fx.value === 'number' ? `${fx.prefix}${fx.value.toFixed(fx.decimals)}` : '—';
    };
    const tryFetchLiveFx = async () => {
      let updated = false;
      try {
        const r = await fetch('https://api.frankfurter.app/latest?from=USD', { cache: 'no-store' });
        if (r.ok) {
          const d = await r.json();
          if (d?.rates) {
            Object.keys(FALLBACK_FX).forEach((c) => {
              if (c !== 'USD' && typeof d.rates[c] === 'number') { FALLBACK_FX[c].value = d.rates[c]; updated = true; }
            });
          }
        }
      } catch {}
      try {
        const r2 = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
        if (r2.ok) {
          const d2 = await r2.json();
          if (d2?.rates) {
            Object.keys(FALLBACK_FX).forEach((c) => {
              if (c !== 'USD' && typeof d2.rates[c] === 'number' && (!updated || c === 'AED')) { FALLBACK_FX[c].value = d2.rates[c]; updated = true; }
            });
          }
        }
      } catch {}
      if (updated) {
        renderFx();
        if (onFxChange) onFxChange();
      }
    };
    if (fxSel) fxSel.addEventListener('change', (e) => {
      activeFx = e.target.value;
      try { localStorage.setItem('dd_fx_target', activeFx); } catch {}
      renderFx();
      tryFetchLiveFx();
    });
    renderFx();
    tryFetchLiveFx();
    setInterval(tryFetchLiveFx, 60000);

    const getAutoLight = () => {
      const hr = new Date().getHours();
      return hr >= 6 && hr < 18;
    };
    const applyTheme = (light, skipCb = false) => {
      isLight = light;
      document.documentElement.classList.toggle('dark', !light);
      document.documentElement.classList.toggle('light-beige', light);
      const labelText = light ? 'Switch to Dark Mode' : 'Switch to Beige Mode';
      document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
        btn.setAttribute('aria-label', labelText);
        btn.setAttribute('title', labelText);
      });
      document.querySelectorAll('.theme-icon').forEach((el) => { el.textContent = light ? '☾' : '☀'; });
      if (!skipCb && onThemeChange) onThemeChange();
    };
    const savedTheme = (() => { try { return localStorage.getItem('dd_theme'); } catch { return null; } })();
    applyTheme(savedTheme ? savedTheme === 'light' : getAutoLight(), true);
    setInterval(() => {
      let hasSaved = false;
      try { hasSaved = Boolean(localStorage.getItem('dd_theme')); } catch {}
      if (!hasSaved) {
        const shouldLight = getAutoLight();
        if (shouldLight !== isLight) applyTheme(shouldLight);
      }
    }, 60000);
    document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = !isLight;
        try { localStorage.setItem('dd_theme', next ? 'light' : 'dark'); } catch {}
        applyTheme(next);
      });
    });
    return { renderFx };
  }

  window.initStandaloneCard = async function (cardKey) {
    renderHeader(cardKey);
    const params = new URLSearchParams(window.location.search);
    let brief = null;
    let lastBriefGenAt = null;
    let updatedAt = null;
    const updateFreshness = () => {
      const el = document.getElementById('freshness-pill');
      if (!el) return;
      el.textContent = window.DailyDigestMetrics.formatRelativeFreshness(updatedAt);
      const parsed = updatedAt ? Date.parse(updatedAt) : NaN;
      el.title = Number.isFinite(parsed) ? `Last updated: ${new Date(parsed).toLocaleString()}` : 'Cached fallback';
    };
    const fxTheme = setupFxAndTheme(() => renderCurrent(), () => {
      if (['us', 'crypto', 'commodities'].includes(cardKey)) renderCurrent();
    });

    try {
      let res = await fetch('../data/live-brief.json', { cache: 'no-store' });
      if (!res.ok) res = await fetch('../data/digest.json', { cache: 'no-store' });
      if (res.ok) {
        brief = await res.json();
        lastBriefGenAt = brief.generatedAt || null;
        updatedAt = brief.generatedAt || new Date().toISOString();
      }
    } catch {}
    updateFreshness();
    setInterval(updateFreshness, 15000);

    if (brief?.forex?.rates) {
      Object.keys(FALLBACK_FX).forEach((c) => {
        if (typeof brief.forex.rates[c] === 'number') FALLBACK_FX[c].value = brief.forex.rates[c];
      });
      fxTheme.renderFx();
    }

    const root = document.getElementById('card-root');
    if (!root) return;

    let currentTicker = (params.get('ticker') || '').toUpperCase();
    const savedRashi = (() => { try { return localStorage.getItem('dd_astro_sign'); } catch { return null; } })();
    const rawSign = (params.get('sign') || savedRashi || 'TAURUS').toUpperCase();
    let currentSign = ASTRO_SIGNS.some((s) => s.key === rawSign) ? rawSign : 'TAURUS';
    let currentSys = (params.get('sys') || 'VEDIC').toUpperCase();
    let currentDay = 'TODAY';
    let currentNewsCat = 'ALL';

    function getMarketStatus(market) {
      return window.DailyDigestMetrics.getMarketStatus(market);
    }

    async function tryFetchLiveCrypto() {
      if (cardKey !== 'crypto') return;
      let updated = false;
      try {
        const bMap = { BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT', BNB: 'BNBUSDT', XRP: 'XRPUSDT', DOGE: 'DOGEUSDT', ADA: 'ADAUSDT', LINK: 'LINKUSDT' };
        const syms = encodeURIComponent(JSON.stringify(Object.values(bMap)));
        const r2 = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${syms}`, { cache: 'no-store' });
        if (r2.ok) {
          const rows = await r2.json();
          if (Array.isArray(rows)) {
            if (!brief) brief = {};
            if (!brief.crypto) brief.crypto = {};
            if (!brief.crypto.assets) brief.crypto.assets = {};
            rows.forEach((row) => {
              const k = Object.keys(bMap).find((key) => bMap[key] === row.symbol);
              const p = parseFloat(row.lastPrice);
              const pct = parseFloat(row.priceChangePercent);
              const low = parseFloat(row.lowPrice);
              const high = parseFloat(row.highPrice);
              if (k && Number.isFinite(p)) {
                brief.crypto.assets[k] = {
                  ...(brief.crypto.assets[k] || {}),
                  price: p,
                  changePct: Number.isFinite(pct) ? pct : (brief.crypto.assets[k]?.changePct ?? 0),
                  dayLow: Number.isFinite(low) ? low : brief.crypto.assets[k]?.dayLow,
                  dayHigh: Number.isFinite(high) ? high : brief.crypto.assets[k]?.dayHigh
                };
                updated = true;
              }
            });
          }
        }
      } catch {}
      if (!updated) {
        const cgIds = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', DOGE: 'dogecoin', ADA: 'cardano', LINK: 'chainlink' };
        try {
          const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(cgIds).join(',')}&vs_currencies=usd&include_24hr_change=true`, { cache: 'no-store' });
          if (r.ok) {
            const data = await r.json();
            if (!brief) brief = {};
            if (!brief.crypto) brief.crypto = {};
            if (!brief.crypto.assets) brief.crypto.assets = {};
            Object.keys(cgIds).forEach((k) => {
              const d = data[cgIds[k]];
              if (d?.usd) {
                brief.crypto.assets[k] = {
                  ...(brief.crypto.assets[k] || {}),
                  price: d.usd,
                  changePct: typeof d.usd_24h_change === 'number' ? d.usd_24h_change : (brief.crypto.assets[k]?.changePct ?? 0)
                };
                updated = true;
              }
            });
          }
        } catch {}
      }
      try {
        const fngRes = await fetch('https://api.alternative.me/fng/?limit=1', { cache: 'no-store' });
        if (fngRes.ok) {
          const fngData = await fngRes.json();
          const row = fngData?.data?.[0];
          const val = row ? parseInt(row.value, 10) : NaN;
          if (Number.isFinite(val)) {
            if (!brief) brief = {};
            if (!brief.crypto) brief.crypto = {};
            brief.crypto.fearGreed = {
              value: val,
              classification: row.value_classification || '',
              updatedAt: new Date().toISOString()
            };
            updated = true;
          }
        }
      } catch {}
      if (updated) {
        updatedAt = new Date().toISOString();
        updateFreshness();
        renderCurrent();
      }
    }

    function renderCurrent() {
      if (['india', 'us', 'crypto', 'commodities'].includes(cardKey)) {
        const assets = JSON.parse(JSON.stringify(FALLBACK_MARKETS[cardKey]));
        if (cardKey === 'crypto' && brief?.crypto?.assets) {
          Object.keys(assets).forEach((k) => {
            const q = brief.crypto.assets[k];
            if (q?.price) {
              assets[k].price = q.price;
              assets[k].changePct = q.changePct ?? assets[k].changePct;
              assets[k].dayLow = q.dayLow;
              assets[k].dayHigh = q.dayHigh;
              assets[k].w52Low = q.w52Low;
              assets[k].w52High = q.w52High;
              assets[k].candles = q.candles;
              assets[k].support = q.support;
              assets[k].resistance = q.resistance;
              if (Array.isArray(q.drivers) && q.drivers.length) assets[k].drivers = q.drivers;
            }
          });
        } else if (brief?.[cardKey]) {
          Object.keys(assets).forEach((k) => {
            const q = brief[cardKey][k];
            if (q?.price) {
              const useExt = cardKey === 'us' && !getMarketStatus('us').open && typeof q.extPrice === 'number';
              assets[k].price = useExt ? q.extPrice : q.price;
              assets[k].change = useExt ? (q.extChange ?? 0) : (q.change ?? 0);
              assets[k].changePct = useExt ? (q.extChangePct ?? 0) : (q.changePct ?? 0);
              assets[k].regPrice = q.price;
              assets[k].regChangePct = q.changePct;
              assets[k].dayLow = q.dayLow;
              assets[k].dayHigh = q.dayHigh;
              assets[k].w52Low = q.w52Low;
              assets[k].w52High = q.w52High;
              assets[k].extPrice = useExt ? q.extPrice : null;
              assets[k].extChangePct = q.extChangePct;
              assets[k].extLabel = q.extLabel;
              assets[k].candles = q.candles;
              assets[k].support = q.support;
              assets[k].resistance = q.resistance;
              if (Array.isArray(q.drivers) && q.drivers.length) assets[k].drivers = q.drivers;
            }
          });
        }

        const keys = Object.keys(assets);
        if (!assets[currentTicker]) currentTicker = keys[0];
        const d = assets[currentTicker];
        const cur = cardKey === 'india' ? 'INR' : 'USD';
        const curSym = cur === 'INR' ? '₹' : '$';
        const dec = d.decimals ?? 2;
        const hasPrice = typeof d.price === 'number' && Number.isFinite(d.price) && d.price > 0;
        const pct = d.changePct ?? 0;
        const isPos = pct >= 0;
        const vixVal = cardKey === 'india' ? (brief?.india?.INDIAVIX?.price ?? 16.5) : cardKey === 'crypto' ? 55 : (brief?.us?.VIX?.price ?? 18.0);
        const fgScore = cardKey === 'crypto' && brief?.crypto?.fearGreed?.value != null
          ? brief.crypto.fearGreed.value
          : window.DailyDigestMetrics.computeMarketSentiment(vixVal, pct, cardKey === 'india' ? 16.5 : cardKey === 'crypto' ? 55 : 18.0);

        const marketNews = brief?.news && !Array.isArray(brief.news)
          ? (cardKey === 'india' ? brief.news.india : cardKey === 'us' ? brief.news.us : brief.news.world)
          : null;
        const computed = hasPrice ? window.DailyDigestMetrics.computeAssetMetrics({
          market: cardKey,
          symbol: currentTicker,
          spotPrice: d.price,
          changePct: pct,
          sessionLow: d.dayLow,
          sessionHigh: d.dayHigh,
          candles: d.candles,
          vix: vixVal,
          fearGreed: fgScore,
          cues: brief?.cues?.[cardKey],
          drivers: d.drivers,
          news: marketNews,
          tradingDays: cardKey === 'crypto' ? 365 : 252,
          currency: curSym,
          decimals: dec,
          isCrypto: cardKey === 'crypto'
        }) : null;

        const probs = computed
          ? window.DailyDigestMetrics.resolveRegimeProbs({ ...d, regimeProbabilities: computed.regimeProbabilities }, pct, fgScore)
          : { bullish: 33, flat: 34, bearish: 33, primaryRegime: 'FLAT', primaryProb: 34, driverLine: '' };
        const reg = !hasPrice
          ? { label: '—', cls: 'bg-slate-500/10 text-slate-400 border-slate-500/25' }
          : probs.primaryRegime === 'BULLISH'
            ? { label: `▲ BULLISH ${probs.primaryProb}%`, cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35' }
            : probs.primaryRegime === 'BEARISH'
              ? { label: `▼ BEARISH ${probs.primaryProb}%`, cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35' }
              : { label: `◆ FLAT ${probs.primaryProb}%`, cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35' };
        const changeText = !hasPrice
          ? 'Loading...'
          : cardKey === 'crypto'
            ? `${isPos ? '+' : ''}${pct.toFixed(2)}%`
            : `${isPos ? '+' : '-'}${fmtPrice(Math.abs(d.change || 0), cur, dec)} (${isPos ? '+' : ''}${pct.toFixed(2)}%)`;

        const vol = computed?.vol || {};
        const bearVal = vol.bear ?? null;
        const baseVal = vol.base ?? null;
        const bullVal = vol.bull ?? null;
        const bear = bearVal !== null ? fmtPrice(bearVal, cur, dec) : '—';
        const base = baseVal !== null ? fmtPrice(baseVal, cur, dec) : '—';
        const bull = bullVal !== null ? fmtPrice(bullVal, cur, dec) : '—';
        const fmtExpPct = (t) => {
          if (!hasPrice || t === null) return '—';
          const p = ((t - d.price) / d.price) * 100;
          return `Exp ${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;
        };
        const dayRangeStr = (computed && computed.sessionLow != null && computed.sessionHigh != null)
          ? `${fmtPrice(computed.sessionLow, cur, dec)} – ${fmtPrice(computed.sessionHigh, cur, dec)}`
          : '—';
        const w52RangeStr = d.w52Low && d.w52High ? `${fmtPrice(d.w52Low, cur, dec)} – ${fmtPrice(d.w52High, cur, dec)}` : '—';
        const bandStr = vol.bandLow && vol.bandHigh ? `${fmtPrice(vol.bandLow, cur, dec)} – ${fmtPrice(vol.bandHigh, cur, dec)}` : dayRangeStr;
        const dial = renderDialSvg(fgScore);
        const volPct = vol.vol1dPct || 1.1;
        const volState = volPct >= 1.8
          ? { label: 'HIGH', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35' }
          : volPct <= 0.95
            ? { label: 'LOW', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35' }
            : { label: 'FLAT', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35' };

        const mStatus = getMarketStatus(cardKey);
        const mBadgeCls = mStatus.open
          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
          : mStatus.isPre
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35'
            : 'bg-slate-500/10 text-slate-500 dark:text-slate-400 border-slate-500/25';
        const mDotCls = mStatus.open ? 'bg-emerald-500' : mStatus.isPre ? 'bg-amber-500' : 'bg-slate-400';
        const searchPlaceholder = cardKey === 'commodities' ? 'Search commodity...' : `Search ticker (${keys.slice(0, 3).join(', ')})...`;

        root.innerHTML = `
          <div class="space-y-6">
            <div class="space-y-4 pb-5 border-b divider-line">
              <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs font-mono uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-semibold">${CARD_META[cardKey].kicker}</span>
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-mono font-bold uppercase border ${mBadgeCls}"><span class="w-1.5 h-1.5 rounded-full ${mDotCls}"></span>${mStatus.label}</span>
                  </div>
                  <h2 class="text-lg sm:text-xl font-bold txt-primary mt-0.5">${d.name}</h2>
                </div>
                <div class="relative w-full md:w-72" id="standalone-search-wrap">
                  <form id="standalone-search-form" class="flex items-center">
                    <span class="absolute left-3 txt-muted pointer-events-none">🔍</span>
                    <input id="standalone-search-input" type="text" autocomplete="off" placeholder="${searchPlaceholder}" class="w-full pl-9 pr-14 py-2 rounded-xl text-xs font-mono inner-panel txt-primary focus:outline-none focus:ring-2 focus:ring-emerald-500/50" />
                    <button type="submit" class="absolute right-1.5 px-2.5 py-1 rounded-lg text-[12px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-pointer">GO</button>
                  </form>
                  <div id="standalone-search-dropdown" class="hidden absolute left-0 right-0 mt-1.5 p-1.5 rounded-2xl terminal-card shadow-2xl z-30 max-h-60 overflow-y-auto space-y-0.5"></div>
                </div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${keys.map((k) => {
                  const item = assets[k];
                  const p = item?.regimeProbs || item?.regimeProbabilities?.regimeProbs;
                  let itemReg = 'FLAT';
                  if (p && typeof p.bullish === 'number' && typeof p.flat === 'number' && typeof p.bearish === 'number') {
                    itemReg = (p.bullish >= p.flat && p.bullish >= p.bearish) ? 'BULLISH' : (p.bearish >= p.flat && p.bearish >= p.bullish) ? 'BEARISH' : 'FLAT';
                  } else if (window.DailyDigestMetrics && typeof window.DailyDigestMetrics.computeRegimeProbabilities === 'function' && item) {
                    const volNum = parseFloat(String(item.vol1d || '').replace(/[^0-9.]/g, '')) || 1.1;
                    const res = window.DailyDigestMetrics.computeRegimeProbabilities({
                      spotPrice: item.price,
                      changePct: typeof item.changePct === 'number' ? item.changePct : 0,
                      sessionLow: item.dayLow,
                      sessionHigh: item.dayHigh,
                      fgScore: item.fg,
                      vol1dPct: volNum
                    });
                    itemReg = res?.regimeType || item.regimeType || 'FLAT';
                  } else if (item?.regimeType === 'BULLISH' || item?.regimeType === 'FLAT' || item?.regimeType === 'BEARISH') {
                    itemReg = item.regimeType;
                  }
                  const toneMap = {
                    BULLISH: {
                      active: 'bg-emerald-500/25 border border-emerald-500/70 text-emerald-800 dark:text-emerald-200 font-bold ring-1 ring-emerald-500/50',
                      idle: 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-500/50',
                      dot: 'bg-emerald-500',
                    },
                    FLAT: {
                      active: 'bg-amber-500/25 border border-amber-500/70 text-amber-800 dark:text-amber-200 font-bold ring-1 ring-amber-500/50',
                      idle: 'bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 hover:border-amber-500/50',
                      dot: 'bg-amber-500',
                    },
                    BEARISH: {
                      active: 'bg-rose-500/25 border border-rose-500/70 text-rose-800 dark:text-rose-200 font-bold ring-1 ring-rose-500/50',
                      idle: 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 hover:border-rose-500/50',
                      dot: 'bg-rose-500',
                    },
                  };
                  const t = toneMap[itemReg] || toneMap.FLAT;
                  return `<button type="button" data-tk="${k}" title="${k} (${itemReg})" class="inline-flex items-center gap-1.5 ${k === currentTicker ? t.active : t.idle} px-3 py-1.5 rounded-lg text-xs font-sans font-semibold cursor-pointer transition-colors"><span class="w-1.5 h-1.5 rounded-full ${t.dot} shrink-0"></span>${k}</button>`;
                }).join('')}
              </div>
            </div>

            <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div class="flex flex-wrap items-baseline gap-3">
                <span class="text-3xl sm:text-4xl font-bold font-mono tracking-tight txt-primary tabular-nums">${hasPrice ? fmtPrice(d.price, cur, dec) : '—'}</span>
                <span class="px-2.5 py-1 rounded-lg text-sm font-mono font-bold tabular-nums border ${isPos ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'}">${changeText}</span>
                <span class="px-2.5 py-1 rounded-lg text-xs font-mono font-bold uppercase border ${reg.cls}" title="${probs.driverLine || ''}">${reg.label}<button type="button" class="dd-tip-btn" data-tip="Directional regime (momentum, intraday range, sentiment, and news/driver catalysts)." aria-label="Info">i</button></span>
              </div>
              ${typeof d.extPrice === 'number' && typeof d.regPrice === 'number' ? `<div class="text-xs font-mono txt-muted tabular-nums">${d.extLabel || 'After-Hrs'} Quote • Reg Close: <strong class="txt-primary">${fmtPrice(d.regPrice, cur, dec)}</strong> <span class="${(d.regChangePct || 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">(${(d.regChangePct || 0) >= 0 ? '+' : ''}${Number(d.regChangePct || 0).toFixed(2)}%)</span></div>` : '<div></div>'}
              <div class="flex flex-wrap items-center gap-4 text-xs font-mono txt-muted tabular-nums">
                <span>Day: <strong class="txt-primary">${dayRangeStr}</strong></span>
                <span>52W: <strong class="txt-primary">${w52RangeStr}</strong></span>
              </div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
              <div class="lg:col-span-4 p-4 rounded-xl inner-panel flex flex-col items-center justify-between text-center">
                <div class="w-full flex items-center justify-between text-[12px] font-mono">
                  <span class="uppercase tracking-wider txt-muted font-semibold">Market Sentiment<button type="button" class="dd-tip-btn" data-tip="Composite sentiment gauge (0 = Extreme Fear, 100 = Extreme Greed)." aria-label="Info">i</button></span>
                  <span class="font-bold txt-primary">${dial.label}</span>
                </div>
                ${dial.svg}
              </div>
              <div class="lg:col-span-4 p-4 rounded-xl inner-panel flex flex-col justify-between gap-2">
                <div class="flex items-center justify-between text-[12px] font-mono">
                  <span class="uppercase tracking-wider txt-muted font-semibold">Expected Vol<button type="button" class="dd-tip-btn" data-tip="Implied 1-day and 1-week ±1σ price move derived from VIX / implied volatility." aria-label="Info">i</button></span>
                  <div class="flex items-center gap-1">
                    <span class="px-1.5 py-0.5 rounded text-[12px] font-bold uppercase border ${volState.cls}">${volState.label}</span>
                    <span class="px-1.5 py-0.5 rounded font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">${cardKey === 'india' && brief?.india?.INDIAVIX?.price && ['NIFTYBEES', 'SENSEXIETF', 'BANKBEES'].includes(currentTicker) ? `INDIA VIX ${vixVal.toFixed(2)}` : cardKey === 'us' && brief?.us?.VIX?.price && ['SPY', 'QQQ', 'DIA', 'IWM'].includes(currentTicker) ? `CBOE VIX ${vixVal.toFixed(2)}` : (typeof vol.vix === 'number' ? `IV ${vol.vix.toFixed(1)}` : (d.iv || 'IV ' + vixVal.toFixed(2)))}</span>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <div class="p-2.5 rounded-lg terminal-card">
                    <div class="text-[12px] uppercase txt-muted">1-Day (1σ)</div>
                    <div class="text-base font-bold txt-primary mt-0.5">${vol.vol1dStr || '—'}</div>
                  </div>
                  <div class="p-2.5 rounded-lg terminal-card">
                    <div class="text-[12px] uppercase txt-muted">1-Week (1σ)</div>
                    <div class="text-base font-bold txt-primary mt-0.5">${vol.vol1wStr || '—'}</div>
                  </div>
                </div>
                <div class="text-[12px] font-mono txt-muted flex items-center justify-between">
                  <span>Next Band:</span>
                  <strong class="text-amber-700 dark:text-amber-300 tabular-nums">${bandStr}</strong>
                </div>
              </div>
              <div class="lg:col-span-4 grid grid-cols-1 gap-2 font-mono tabular-nums">
                <div class="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2"><span class="text-xs text-rose-700 dark:text-rose-400 font-bold uppercase">▼ Bear (${probs.bearish}%)</span><span class="text-[12px] text-rose-700/80 dark:text-rose-300/80">${fmtExpPct(bearVal)}</span></div>
                  <span class="text-base sm:text-lg font-bold text-rose-800 dark:text-rose-300">${bear}</span>
                </div>
                <div class="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2"><span class="text-xs text-amber-700 dark:text-amber-400 font-bold uppercase">◆ Base (${probs.flat}%)</span><span class="text-[12px] text-amber-700/80 dark:text-amber-300/80">${fmtExpPct(baseVal)}</span></div>
                  <span class="text-base sm:text-lg font-bold text-amber-800 dark:text-amber-300">${base}</span>
                </div>
                <div class="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2"><span class="text-xs text-emerald-700 dark:text-emerald-400 font-bold uppercase">▲ Bull (${probs.bullish}%)</span><span class="text-[12px] text-emerald-700/80 dark:text-emerald-300/80">${fmtExpPct(bullVal)}</span></div>
                  <span class="text-base sm:text-lg font-bold text-emerald-800 dark:text-emerald-300">${bull}</span>
                </div>
              </div>
            </div>

            ${(() => {
              const cues = brief?.cues?.[cardKey];
              const fmtChg = (pct) => {
                if (pct == null || !Number.isFinite(Number(pct))) return '';
                const n = Number(pct);
                const cls = n > 0
                  ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border-emerald-500/30'
                  : n < 0
                    ? 'text-rose-700 dark:text-rose-400 bg-rose-500/15 border-rose-500/30'
                    : 'txt-muted bg-slate-500/10 border-slate-500/25';
                const arrow = n > 0 ? '▲' : n < 0 ? '▼' : '◆';
                return `<span class="inline-flex items-center justify-center min-w-[4.9rem] px-1.5 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums border ${cls}">${arrow} ${n > 0 ? '+' : ''}${n.toFixed(2)}%</span>`;
              };
              const tile = (lbl, val, chgPct = null, valCls = 'txt-primary') => `<div class="px-2.5 py-1 rounded-lg inner-panel min-w-0 overflow-hidden flex items-center justify-between gap-1.5 flex-wrap"><span class="text-[11px] uppercase tracking-wider txt-muted truncate">${lbl}</span><span class="flex items-center gap-1.5 shrink-0">${fmtChg(chgPct)}${val ? `<span class="text-xs font-bold ${valCls} w-[4.25rem] text-right tabular-nums">${val}</span>` : ''}</span></div>`;
              const list = [];
              if (cardKey === 'us' && cues) {
                if (cues.tnx10y != null) list.push(tile('10Y Yield', `${Number(cues.tnx10y).toFixed(2)}%`, cues.tnxChangePct));
                if (cues.yield2y != null) list.push(tile('2Y Yield', `${Number(cues.yield2y).toFixed(2)}%`, cues.yield2yChangePct));
                if (cues.dxy != null) list.push(tile('DXY', Number(cues.dxy).toFixed(2), cues.dxyChangePct));
                if (cues.brent != null) list.push(tile('Brent', fmtPrice(cues.brent, 'USD', 2), cues.brentChangePct));
                if (cues.gold != null) list.push(tile('Gold', fmtPrice(cues.gold, 'USD', 0), cues.goldChangePct));
                if (cues.futuresDelta != null) list.push(tile('S&amp;P Futures', '', cues.futuresDelta));
              } else if (cardKey === 'india' && cues) {
                if (cues.usdInr != null) list.push(tile('USD/INR', `₹${Number(cues.usdInr).toFixed(2)}`, cues.usdInrChangePct));
                if (cues.brent != null) list.push(tile('Brent', `$${Number(cues.brent).toFixed(2)}`, cues.brentChangePct));
                if (cues.usSpyClose != null) list.push(tile('U.S. SPY', `$${Number(cues.usSpyClose).toFixed(2)}`, cues.usSpyChangePct));
                if (cues.tnx10y != null) list.push(tile('U.S. 10Y', `${Number(cues.tnx10y).toFixed(2)}%`, cues.tnxChangePct));
                if (cues.dxy != null) list.push(tile('DXY', Number(cues.dxy).toFixed(2), cues.dxyChangePct));
                if (cues.gold != null) list.push(tile('Gold', `$${Number(cues.gold).toFixed(0)}`, cues.goldChangePct));
              } else if (cardKey === 'crypto' && cues) {
                const fmtMcap = (v) => v >= 1e12 ? `$${(v / 1e12).toFixed(2)}T` : `$${(v / 1e9).toFixed(0)}B`;
                if (cues.totalMarketCapUsd != null) list.push(tile('MCap', fmtMcap(cues.totalMarketCapUsd), cues.mcapChangePct));
                if (cues.btcDominance != null) list.push(tile('BTC Dom', `${Number(cues.btcDominance).toFixed(1)}%`));
                if (cues.dxy != null) list.push(tile('DXY', Number(cues.dxy).toFixed(2), cues.dxyChangePct));
                if (cues.tnx10y != null) list.push(tile('10Y Yield', `${Number(cues.tnx10y).toFixed(2)}%`, cues.tnxChangePct));
                if (cues.qqq != null) list.push(tile('QQQ', fmtPrice(cues.qqq, 'USD', 0), cues.qqqChangePct));
                if (cues.futuresDelta != null) list.push(tile('S&amp;P Futures', '', cues.futuresDelta));
              } else if (cardKey === 'commodities') {
                const cc = cues || {};
                if (cc.dxy != null) list.push(tile('DXY', Number(cc.dxy).toFixed(2), cc.dxyChangePct));
                if (cc.futuresDelta != null) list.push(tile('S&amp;P Futures', '', cc.futuresDelta));
                if (cc.vix != null) list.push(tile('VIX', Number(cc.vix).toFixed(2), cc.vixChangePct));
                if (cc.eurUsd != null) list.push(tile('EUR/USD', Number(cc.eurUsd).toFixed(4), cc.eurUsdChangePct));
                if (cc.hyg != null) list.push(tile('HYG', `$${Number(cc.hyg).toFixed(2)}`, cc.hygChangePct));
                if (cc.usSpyClose != null) list.push(tile('U.S. SPY', `$${Number(cc.usSpyClose).toFixed(0)}`, cc.usSpyChangePct));
              }
              return list.length ? `<div class="pt-2.5 border-t divider-line space-y-1.5"><div class="text-[12px] font-mono uppercase tracking-wider txt-muted font-bold">Macro &amp; Cross-Asset Indicators<button type="button" class="dd-tip-btn" data-tip="Live cross-market benchmarks influencing this market." aria-label="Info">i</button></div><div class="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono tabular-nums">${list.join('')}</div></div>` : '';
            })()}

            <div class="pt-4 border-t divider-line space-y-2.5">
              <div class="text-xs font-mono uppercase tracking-wider txt-muted font-bold">Key Market Drivers<button type="button" class="dd-tip-btn" data-tip="Top 3 live economic &amp; market catalysts ranked from financial RSS feeds." aria-label="Info">i</button></div>
              <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                ${((d.drivers && d.drivers.length) ? d.drivers : (computed?.drivers || [])).map((drv, idx) => {
                  const hdr = DRIVER_HEADERS[idx % DRIVER_HEADERS.length];
                  const titleTxt = (typeof drv === 'object' && drv.title) ? String(drv.title).replace(/&nbsp;/gi, ' ').trim() : '';
                  const titleHtml = titleTxt ? `<div class="text-sm font-bold txt-primary leading-snug">${esc(titleTxt)}</div>` : '';
                  const rawBody = (typeof drv === 'object' && drv.summary) ? drv.summary : drv;
                  const bodyTxt = String(rawBody || '').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
                  const isDup = Boolean(titleTxt && bodyTxt && bodyTxt.length <= titleTxt.length + 20 && bodyTxt.toLowerCase().startsWith(titleTxt.slice(0, 35).toLowerCase()));
                  const metaSub = (typeof drv === 'object' && drv.time && isDup) ? drv.time : '';
                  return `
                    <li class="p-3.5 rounded-xl inner-panel space-y-2 min-w-0 overflow-hidden break-words">
                      <div class="flex items-center justify-between gap-2">
                        <span class="px-2 py-0.5 rounded-md text-[12px] font-mono font-bold uppercase border ${hdr.cls}">${hdr.label}</span>
                        <span class="text-[12px] font-mono txt-muted">0${idx + 1}</span>
                      </div>
                      ${titleHtml}
                      ${isDup ? (metaSub ? `<p class="text-xs font-mono txt-muted">${esc(metaSub)}</p>` : '') : `<p class="text-sm txt-secondary leading-relaxed">${esc(bodyTxt)}</p>`}
                    </li>
                  `;
                }).join('')}
              </ul>
            </div>

            ${getTradingViewSymbol(cardKey, currentTicker) ? `
            <div class="mt-8 rounded-xl inner-panel overflow-hidden">
              <div class="px-4 py-2.5 border-b divider-line flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div class="flex items-center gap-2">
                  <span class="font-bold txt-primary">${d.symbol}</span>
                  <span id="card-chart-ohlc" class="txt-muted hidden sm:inline">TradingView Live Terminal</span>
                </div>
                <div class="flex items-center gap-1">
                  ${['1D', '1W', '1M', '3M', '1Y'].map((tf) => `<button type="button" data-tf="${tf}" class="seg-btn ${tf === activeTf ? 'active' : ''} px-2.5 py-1 rounded-md cursor-pointer">${tf}</button>`).join('')}
                </div>
              </div>
              <div id="card-chart-container" class="w-full h-[380px] sm:h-[420px]"></div>
            </div>
            ` : ''}
          </div>
        `;

        const sInput = document.getElementById('standalone-search-input');
        const sMenu = document.getElementById('standalone-search-dropdown');
        const populateStandaloneDropdown = (qStr) => {
          if (!sMenu) return;
          const q = (qStr || '').trim().toUpperCase();
          const matches = keys.filter((k) => !q || k.includes(q) || (assets[k].name && assets[k].name.toUpperCase().includes(q)));
          if (!matches.length) {
            sMenu.classList.add('hidden');
            return;
          }
          sMenu.innerHTML = matches.map((k) => `
            <button type="button" data-dd-pick="${k}" class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono hover:bg-emerald-500/10 cursor-pointer text-left">
              <span class="font-bold txt-primary">${k}</span>
              <span class="txt-muted truncate">${assets[k].name}</span>
            </button>
          `).join('');
          sMenu.classList.remove('hidden');
          sMenu.querySelectorAll('[data-dd-pick]').forEach((btn) => {
            btn.addEventListener('click', () => {
              currentTicker = btn.getAttribute('data-dd-pick');
              sMenu.classList.add('hidden');
              renderCurrent();
            });
          });
        };
        sInput?.addEventListener('focus', () => populateStandaloneDropdown(sInput.value));
        sInput?.addEventListener('input', () => populateStandaloneDropdown(sInput.value));
        document.getElementById('standalone-search-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const val = sInput?.value.trim().toUpperCase();
          if (!val) return;
          const match = assets[val]
            ? val
            : keys.find((k) => k.includes(val) || (assets[k].name && assets[k].name.toUpperCase().includes(val)));
          if (match) { currentTicker = match; renderCurrent(); }
        });
        root.querySelectorAll('[data-tk]').forEach((b) => {
          b.addEventListener('click', () => { currentTicker = b.getAttribute('data-tk'); renderCurrent(); });
        });
        root.querySelectorAll('[data-tf]').forEach((b) => {
          b.addEventListener('click', () => { activeTf = b.getAttribute('data-tf'); renderCurrent(); });
        });
        if (getTradingViewSymbol(cardKey, currentTicker)) {
          renderChart('card-chart-container', 'card-chart-ohlc', d.symbol, d.price, d.candles, {
            bear: bearVal,
            base: baseVal,
            bull: bullVal
          }, cardKey, currentTicker, true);
        }
      } else if (cardKey === 'astro') {
        const panchangOverride = brief?.panchang
          ? (currentDay === 'TOMORROW' ? brief.panchang.tomorrow : brief.panchang.today)
          : null;
        const baseAstro = window.DailyDigestMetrics.getAstroBrief(currentSign, currentSys, currentDay, panchangOverride);
        const gs = brief?.astro?.[currentSign.toLowerCase()]?.[currentDay.toLowerCase()];
        const astro = (gs && gs.overall) ? {
          ...baseAstro,
          luckyNum: gs.luckyNumber ?? baseAstro.luckyNum,
          luckyColor: gs.luckyColor || baseAstro.luckyColor,
          swatch: window.DailyDigestMetrics.resolveAstroSwatch(gs.luckyColor, baseAstro.swatch),
          sourceLabel: gs.stale ? 'Source: GaneshaSpeaks (Cached)' : 'Source: GaneshaSpeaks',
          blocks: [
            { title: 'Overall Outlook', tag: gs.date || 'DAILY', color: 'emerald', body: gs.overall },
            { title: 'Career & Work', tag: 'CAREER', color: 'emerald', body: gs.career || gs.overall },
            { title: 'Finance & Markets', tag: 'FINANCE', color: 'amber', body: gs.finance || gs.overall },
            { title: 'Relationships & Health', tag: 'WELLNESS', color: 'emerald', body: [gs.relationships, gs.health].filter(Boolean).join(' ') || gs.overall }
          ],
          footer: `GaneshaSpeaks (${gs.date || currentDay}) • Panchang: ${baseAstro.panchang.tithi} • ${baseAstro.panchang.transitNakshatra} (P${baseAstro.panchang.transitPada})`
        } : { ...baseAstro, sourceLabel: 'Source: Panchang Cache' };
        const signObj = astro.sign;
        const isVedic = currentSys === 'VEDIC';
        const todayShort = (() => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' }).format(new Date()).toUpperCase(); } catch { return 'TODAY'; } })();
        const tomShort = (() => { try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' }).format(new Date(Date.now() + 86400000)).toUpperCase(); } catch { return 'TOMORROW'; } })();
        const badgeMap = {
          emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
          rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
        };
        root.innerHTML = `
          <div class="space-y-6">
            <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b divider-line pb-4">
              <div class="flex items-center gap-3.5">
                <div class="w-12 h-12 rounded-2xl inner-panel flex items-center justify-center text-2xl">${signObj.glyph}</div>
                <div>
                  <span class="text-xs font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400 font-semibold">${astro.kicker}</span>
                  <h2 class="text-lg sm:text-xl font-bold txt-primary">${astro.title}</h2>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-1 rounded-full text-[12px] font-mono font-semibold inner-panel text-amber-600 dark:text-amber-300">${astro.sourceLabel}</span>
                <button type="button" id="standalone-astro-refresh" class="px-2.5 py-1.5 rounded-xl text-xs font-mono font-semibold inner-panel txt-primary hover:opacity-80 cursor-pointer">&#8635; Refresh</button>
                <select id="standalone-astro-sign" class="px-3 py-2 rounded-xl text-xs font-mono inner-panel txt-primary cursor-pointer" style="color-scheme: ${isLight ? 'light' : 'dark'}">
                  ${ASTRO_SIGNS.map((s) => `<option value="${s.key}" ${s.key === currentSign ? 'selected' : ''}>${s.glyph} ${isVedic ? s.vedic : s.western}</option>`).join('')}
                </select>
                <div class="inline-flex rounded-xl pill-track p-1 text-xs font-mono">
                  <button type="button" data-sys="VEDIC" class="seg-btn ${currentSys === 'VEDIC' ? 'active' : ''} px-3 py-1 rounded-lg cursor-pointer">Vedic</button>
                  <button type="button" data-sys="WESTERN" class="seg-btn ${currentSys === 'WESTERN' ? 'active' : ''} px-3 py-1 rounded-lg cursor-pointer">Western</button>
                </div>
                <div class="inline-flex rounded-xl pill-track p-1 text-xs font-mono">
                  <button type="button" data-day="TODAY" class="seg-btn ${currentDay === 'TODAY' ? 'active' : ''} px-3 py-1 rounded-lg cursor-pointer">Today • ${todayShort}</button>
                  <button type="button" data-day="TOMORROW" class="seg-btn ${currentDay === 'TOMORROW' ? 'active' : ''} px-3 py-1 rounded-lg cursor-pointer">Tomorrow • ${tomShort}</button>
                </div>
              </div>
            </div>

            <div class="p-4 rounded-2xl inner-panel grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div><span class="block text-[12px] uppercase txt-muted">${esc(astro.telemetry[0].label)}</span><strong class="txt-primary mt-0.5 block">${esc(astro.telemetry[0].value)}</strong></div>
              <div><span class="block text-[12px] uppercase txt-muted">${esc(astro.telemetry[1].label)}</span><strong class="txt-primary mt-0.5 block">${esc(astro.telemetry[1].value)}</strong></div>
              <div><span class="block text-[12px] uppercase txt-muted">${esc(astro.telemetry[2].label)}</span><strong class="txt-primary mt-0.5 block">${esc(astro.telemetry[2].value)}</strong></div>
              <div><span class="block text-[12px] uppercase txt-muted">Lucky # / Color</span><strong class="txt-primary mt-0.5 flex items-center gap-1.5"><span class="inline-block w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${esc(astro.swatch)}"></span>#${esc(astro.luckyNum)} • ${esc(astro.luckyColor)}</strong></div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${astro.blocks.map((b) => `
                <div class="p-5 rounded-2xl inner-panel space-y-2">
                  <div class="flex items-center justify-between"><h3 class="font-bold txt-primary">${esc(b.title)}</h3><span class="px-2 py-0.5 rounded text-[12px] font-mono font-bold border ${badgeMap[b.color] || badgeMap.amber}">${esc(b.tag)}</span></div>
                  <p class="text-sm txt-secondary leading-relaxed">${esc(b.body)}</p>
                </div>
              `).join('')}
            </div>
            <div class="text-xs font-mono txt-muted pt-2 border-t divider-line">${esc(astro.footer)}</div>
          </div>
        `;
        document.getElementById('standalone-astro-refresh')?.addEventListener('click', async () => {
          try {
            const res = await fetch(`../data/live-brief.json?t=${Date.now()}`, { cache: 'no-store' });
            if (res.ok) {
              brief = await res.json();
              lastBriefGenAt = brief.generatedAt || null;
              updatedAt = brief.generatedAt || new Date().toISOString();
              updateFreshness();
              renderCurrent();
            }
          } catch {}
          tryLiveRefreshAstro();
        });
        document.getElementById('standalone-astro-sign')?.addEventListener('change', (e) => {
          currentSign = e.target.value;
          try { localStorage.setItem('dd_astro_sign', currentSign); } catch {}
          renderCurrent();
          tryLiveRefreshAstro();
        });
        root.querySelectorAll('[data-sys]').forEach((b) => b.addEventListener('click', () => { currentSys = b.getAttribute('data-sys'); renderCurrent(); }));
        root.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { currentDay = b.getAttribute('data-day'); renderCurrent(); }));
      } else if (cardKey === 'news') {
        const buckets = (brief?.news && !Array.isArray(brief.news)) ? brief.news : null;
        const allNews = buckets
          ? [...(buckets.world || []), ...(buckets.us || []), ...(buckets.india || []), ...(buckets.stem || [])]
          : (Array.isArray(brief?.news) && brief.news.length ? brief.news : FALLBACK_NEWS);
        const items = buckets && currentNewsCat !== 'ALL'
          ? (buckets[currentNewsCat.toLowerCase()] || [])
          : (currentNewsCat === 'ALL' ? allNews : allNews.filter((n) => n.cat === currentNewsCat));
        const catColors = {
          WORLD: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
          US: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
          INDIA: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
          STEM: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
        };
        root.innerHTML = `
          <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b divider-line pb-4">
              <div>
                <span class="text-xs font-mono uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-semibold">${CARD_META.news.kicker}</span>
                <h2 class="text-lg sm:text-xl font-bold txt-primary mt-0.5">Global Headlines (${items.length})</h2>
              </div>
              <div class="inline-flex rounded-xl pill-track p-1 text-xs font-mono">
                ${['ALL', 'WORLD', 'US', 'INDIA', 'STEM'].map((c) => `<button type="button" data-nc="${c}" class="seg-btn ${c === currentNewsCat ? 'active' : ''} px-3 py-1 rounded-lg cursor-pointer">${c}</button>`).join('')}
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              ${items.length ? items.map((n) => `
                <article class="p-5 rounded-2xl inner-panel space-y-2">
                  <div class="flex items-center justify-between text-[12px] font-mono">
                    <span class="px-2 py-0.5 rounded-md font-bold border ${catColors[n.cat] || catColors.STEM}">${esc(n.cat)} &bull; ${esc(n.tag)}</span>
                    <span class="txt-muted">${esc(n.time)}</span>
                  </div>
                  <h3 class="text-base font-bold txt-primary leading-snug">${n.link ? `<a href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener noreferrer" class="hover:underline">${esc(n.title)}</a>` : esc(n.title)}</h3>
                  <p class="text-sm txt-secondary leading-relaxed">${esc(n.summary)}</p>
                </article>
              `).join('') : '<p class="text-sm font-mono txt-muted">Fetching live headlines...</p>'}
            </div>
          </div>
        `;
        root.querySelectorAll('[data-nc]').forEach((b) => b.addEventListener('click', () => { currentNewsCat = b.getAttribute('data-nc'); renderCurrent(); }));
      }
    }

    async function tryLiveRefreshAstro() {
      const lr = window.DailyDigestLiveRefresh;
      if (!lr || !lr.hasProxy() || cardKey !== 'astro') return;
      try {
        const res = await lr.fetchLiveAstroSign(currentSign, currentDay);
        if (res) {
          if (!brief) brief = {};
          if (!brief.astro) brief.astro = {};
          const sk = currentSign.toLowerCase();
          if (!brief.astro[sk]) brief.astro[sk] = {};
          brief.astro[sk][currentDay.toLowerCase()] = res;
          updatedAt = new Date().toISOString();
          updateFreshness();
          renderCurrent();
        }
      } catch {}
    }

    async function tryLiveRefreshCard() {
      const lr = window.DailyDigestLiveRefresh;
      if (!lr) return;
      if (['india', 'us', 'commodities'].includes(cardKey)) {
        if (!lr.hasProxy()) return;
        const list = [...(lr.MARKET_SYMBOLS[cardKey] || [])];
        list.sort((a, b) => (a.key === currentTicker ? -1 : b.key === currentTicker ? 1 : 0));
        const usClosed = cardKey === 'us' && !getMarketStatus('us').open;
        let updated = false;
        await lr.runBatched(list, 4, async (item) => {
          try {
            const q = await lr.fetchYahooLiveQuote(item.symbol, usClosed && !item.isIndex, item.decimals || 2);
            if (!brief) brief = {};
            if (!brief[cardKey]) brief[cardKey] = {};
            brief[cardKey][item.key] = { ...(brief[cardKey][item.key] || {}), ...q };
            if (cardKey === 'us' && item.key === 'TNX10Y' && brief.cues?.us) brief.cues.us.tnx10y = q.price;
            if (cardKey === 'us' && item.key === 'ES_FUT' && brief.cues?.us && q.changePct != null) brief.cues.us.futuresDelta = q.changePct;
            if (cardKey === 'india' && item.key === 'NIFTY50' && brief.cues?.india) brief.cues.india.giftNifty = q.price;
            updated = true;
          } catch {}
        });
        if (updated) {
          updatedAt = new Date().toISOString();
          updateFreshness();
          if (document.activeElement?.id !== 'standalone-search-input') renderCurrent();
        }
      } else if (cardKey === 'news') {
        try {
          const buckets = await lr.fetchLiveNewsBuckets();
          if (buckets && (buckets.world.length || buckets.us.length || buckets.india.length || buckets.stem.length)) {
            if (!brief) brief = {};
            const prev = (brief.news && !Array.isArray(brief.news)) ? brief.news : {};
            brief.news = {
              world: buckets.world.length ? buckets.world : (prev.world || []),
              us: buckets.us.length ? buckets.us : (prev.us || []),
              india: buckets.india.length ? buckets.india : (prev.india || []),
              stem: buckets.stem.length ? buckets.stem : (prev.stem || [])
            };
            updatedAt = new Date().toISOString();
            updateFreshness();
            renderCurrent();
          }
        } catch {}
      } else if (cardKey === 'astro') {
        await tryLiveRefreshAstro();
      }
    }

    async function tryFetchLiveFx() {
      let updated = false;
      try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.rates) {
            Object.keys(FALLBACK_FX).forEach((c) => {
              if (c !== 'USD' && typeof data.rates[c] === 'number') {
                FALLBACK_FX[c].value = data.rates[c];
                updated = true;
              }
            });
          }
        }
      } catch {}
      if (!updated) {
        try {
          const res2 = await fetch('https://api.frankfurter.app/latest?from=USD', { cache: 'no-store' });
          if (res2.ok) {
            const data2 = await res2.json();
            if (data2?.rates) {
              Object.keys(FALLBACK_FX).forEach((c) => {
                if (typeof data2.rates[c] === 'number') {
                  FALLBACK_FX[c].value = data2.rates[c];
                  updated = true;
                }
              });
            }
          }
        } catch {}
      }
      if (updated) {
        fxTheme.renderFx();
        if (['us', 'crypto', 'commodities'].includes(cardKey)) renderCurrent();
      }
    }

    renderCurrent();
    tryFetchLiveFx();
    setInterval(tryFetchLiveFx, 60000);
    tryLiveRefreshCard();
    setInterval(tryLiveRefreshCard, 180000);
    document.addEventListener('click', (e) => {
      const sMenu = document.getElementById('standalone-search-dropdown');
      if (sMenu && !e.target.closest('#standalone-search-wrap')) sMenu.classList.add('hidden');
    });
    if (cardKey === 'crypto') {
      tryFetchLiveCrypto();
      setInterval(tryFetchLiveCrypto, 20000);
    }
    if (['india', 'us', 'commodities'].includes(cardKey)) {
      let lastStatusLabel = getMarketStatus(cardKey).label;
      setInterval(() => {
        const nextLabel = getMarketStatus(cardKey).label;
        if (nextLabel !== lastStatusLabel && document.activeElement?.id !== 'standalone-search-input') {
          lastStatusLabel = nextLabel;
          renderCurrent();
        }
      }, 60000);
    }
    const refreshBriefJson = async () => {
      try {
        const qs = `?t=${Date.now()}`;
        let res = await fetch(`../data/live-brief.json${qs}`, { cache: 'no-store' });
        if (!res.ok) res = await fetch(`../data/digest.json${qs}`, { cache: 'no-store' });
        if (res.ok) {
          const fresh = await res.json();
          if (fresh.generatedAt && fresh.generatedAt === lastBriefGenAt) return;
          const freshMs = fresh.generatedAt ? Date.parse(fresh.generatedAt) : NaN;
          const curMs = updatedAt ? Date.parse(updatedAt) : NaN;
          const keepLiveData = Number.isFinite(curMs) && Number.isFinite(freshMs) && curMs > freshMs;
          const prevLiveNews = (keepLiveData && cardKey === 'news') ? brief?.news : null;
          brief = fresh;
          if (prevLiveNews) brief.news = prevLiveNews;
          lastBriefGenAt = fresh.generatedAt || null;
          if (!keepLiveData) {
            updatedAt = fresh.generatedAt || new Date().toISOString();
          }
          updateFreshness();
          renderCurrent();
          if (cardKey === 'crypto') tryFetchLiveCrypto();
        }
      } catch {}
    };
    setInterval(refreshBriefJson, 60000);
    let lastFocusRefresh = 0;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        refreshBriefJson();
        tryFetchLiveFx();
        const now = Date.now();
        if (now - lastFocusRefresh > 60000) {
          lastFocusRefresh = now;
          tryLiveRefreshCard();
        }
      }
    });

    if (!document.getElementById('dd-tip-style')) {
      const st = document.createElement('style');
      st.id = 'dd-tip-style';
      st.textContent = `.dd-tip-btn{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:9999px;font-family:'IBM Plex Sans',sans-serif;font-size:10px;font-weight:700;line-height:1;border:1px solid var(--border-hover, #475569);color:var(--text-muted);cursor:help;vertical-align:middle;margin-left:4px;text-transform:none;letter-spacing:0}.dd-tip-btn:hover,.dd-tip-btn:focus{color:var(--text-primary);border-color:var(--text-secondary);outline:none}#dd-floating-tip{position:fixed;z-index:9999;max-width:260px;padding:8px 10px;border-radius:10px;background-color:var(--bg-card);border:1px solid var(--border-hover, #475569);color:var(--text-secondary);font-family:'IBM Plex Sans',sans-serif;font-size:12px;line-height:1.4;box-shadow:0 12px 28px -8px rgba(0,0,0,.55);pointer-events:none;opacity:0;transition:opacity .12s ease}#dd-floating-tip.visible{opacity:1}`;
      document.head.appendChild(st);
      const tipEl = document.createElement('div');
      tipEl.id = 'dd-floating-tip';
      document.body.appendChild(tipEl);
      let activeTipBtn = null;
      const showTip = (btn) => {
        const txt = btn?.getAttribute('data-tip');
        if (!txt) return;
        activeTipBtn = btn;
        tipEl.textContent = txt;
        tipEl.classList.add('visible');
        const r = btn.getBoundingClientRect();
        const tw = tipEl.offsetWidth || 240;
        const th = tipEl.offsetHeight || 60;
        tipEl.style.left = `${Math.min(window.innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2))}px`;
        tipEl.style.top = `${(r.top - th - 8 > 8) ? (r.top - th - 8) : (r.bottom + 8)}px`;
      };
      const hideTip = () => { activeTipBtn = null; tipEl.classList.remove('visible'); };
      document.addEventListener('mouseover', (e) => { const b = e.target.closest('.dd-tip-btn'); if (b) showTip(b); });
      document.addEventListener('mouseout', (e) => { if (e.target.closest('.dd-tip-btn')) hideTip(); });
      document.addEventListener('focusin', (e) => { const b = e.target.closest('.dd-tip-btn'); if (b) showTip(b); });
      document.addEventListener('focusout', (e) => { if (e.target.closest('.dd-tip-btn')) hideTip(); });
      document.addEventListener('click', (e) => {
        const b = e.target.closest('.dd-tip-btn');
        if (b) { e.stopPropagation(); if (activeTipBtn === b && tipEl.classList.contains('visible')) hideTip(); else showTip(b); }
        else hideTip();
      });
      window.addEventListener('scroll', hideTip, { passive: true });
    }
  };
})();
