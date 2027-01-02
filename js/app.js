// DailyDigest — Tab switching, theme toggle, clock, and startup wiring
/**
 * =========================================================================
 * 8. TAB SWITCHING, THEME TOGGLE, CLOCK & INITIALIZATION
 * =========================================================================
 */
function setActiveTab(tabKey) {
  if (!TAB_META[tabKey]) tabKey = 'us';
  activeTab = tabKey;
  updateFreshnessPill();
  try { localStorage.setItem('dd_active_tab', tabKey); } catch (e) {}

  const meta = TAB_META[tabKey];
  document.getElementById('header-active-title').textContent = meta.title;
  document.getElementById('header-active-icon').innerHTML = meta.icon;
  document.title = `${meta.title} — The Daily Digest`;

  const fxContainer = document.getElementById('fx-selector-container');
  if (fxContainer) {
    fxContainer.classList.toggle('hidden', tabKey === 'astro' || tabKey === 'intel');
  }
  const tickerBar = document.getElementById('header-ticker-bar');
  if (tickerBar) {
    tickerBar.classList.remove('hidden');
  }

  document.querySelectorAll('[data-card-tab]').forEach((btn) => {
    const match = btn.getAttribute('data-card-tab') === tabKey;
    btn.classList.toggle('active', match);
    btn.setAttribute('aria-selected', match ? 'true' : 'false');
    if (match && typeof updateDdSplashIndicator === 'function') {
      updateDdSplashIndicator(btn);
    }
    if (match && window.innerWidth < 768 && typeof btn.scrollIntoView === 'function') {
      try { btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) {}
    }
  });

  document.querySelectorAll('.card-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabKey}`);
  });

  // Re-render active market chart after panel becomes visible so width calculates properly
  if (tabKey === 'india') renderIndiaCard(activeTickers.india);
  else if (tabKey === 'us') renderUSCard(activeTickers.us);
  else if (tabKey === 'crypto') renderCryptoCard(activeTickers.crypto);
  else if (tabKey === 'commodities') renderCommoditiesCard(activeTickers.commodities);
  else if (tabKey === 'astro') renderAstroCard();
  else if (tabKey === 'intel') renderNewsCard();
}

function getAutoLightMode() {
  const hr = new Date().getHours();
  return hr >= 6 && hr < 18;
}

function applyTheme(light, skipRender = false) {
  isLightMode = light;
  const htmlEl = document.documentElement;
  if (light) {
    htmlEl.classList.remove('dark');
    htmlEl.classList.add('light-beige');
  } else {
    htmlEl.classList.remove('light-beige');
    htmlEl.classList.add('dark');
  }
  const labelText = light ? 'Switch to Dark Mode' : 'Switch to Beige Mode';
  document.querySelectorAll('#theme-toggle-mobile, #theme-toggle-desktop').forEach((btn) => {
    btn.setAttribute('aria-label', labelText);
    btn.setAttribute('title', labelText);
  });
  document.querySelectorAll('.theme-icon').forEach((el) => {
    el.textContent = light ? '☾' : '☀';
  });
  // Refresh visible chart palette
  if (!skipRender && ['india', 'us', 'crypto', 'commodities'].includes(activeTab)) {
    setActiveTab(activeTab);
  }
}

function updateClock() {
  const el = document.getElementById('live-clock');
  if (!el) return;
  try {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
    el.textContent = `${fmt.format(now).toUpperCase().replace(',', '')} IST`;
    const bw = document.getElementById('briefing-window-label');
    if (bw) {
      const dateFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
      });
      bw.textContent = `BRIEFING WINDOW: ${dateFmt.format(now).toUpperCase().replace(',', '')} • KEYS 1–6 SWITCH TABS`;
    }
  } catch (e) { /* keep static fallback */ }
}

async function loadCards() {
  const slots = Array.from(document.querySelectorAll('[data-card-src]'));
  if (!slots.length) return;
  await Promise.all(slots.map(async (slot) => {
    const url = slot.getAttribute('data-card-src');
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.text();
      // Live Server injects its reload <script> right before </svg> in HTML partials, breaking SVG/DOM parsing
      const clean = raw
        .replace(/<!--\s*Code injected by live-server\s*-->[\s\S]*?<\/script>\s*/gi, '')
        .replace(/<!--\s*Code injected by live-server\s*-->/gi, '');
      slot.outerHTML = clean;
    } catch (err) {
      console.error(`[DailyDigest] Failed to load card ${url}:`, err);
      slot.innerHTML = `<div class="terminal-card rounded-xl p-4 text-xs font-mono text-rose-600 dark:text-rose-400">Failed to load ${url}. Serve via Live Server / HTTP (not file://).</div>`;
    }
  }));
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadCards();
  // Populate Astro sign dropdown (restoring saved Rashi from localStorage)
  const savedRashi = (() => { try { return localStorage.getItem('dd_astro_sign'); } catch (e) { return null; } })();
  if (savedRashi && ASTRO_SIGNS.some((s) => s.key === savedRashi)) {
    activeAstroSign = savedRashi;
  }
  const signSelect = document.getElementById('astro-sign-select');
  if (signSelect) {
    signSelect.innerHTML = ASTRO_SIGNS.map((s) =>
      `<option value="${s.key}">${s.glyph} ${s.vedic}</option>`
    ).join('');
    signSelect.value = activeAstroSign;
    signSelect.addEventListener('change', (e) => {
      activeAstroSign = e.target.value;
      try { localStorage.setItem('dd_astro_sign', activeAstroSign); } catch (err) {}
      renderAstroCard();
      refreshLiveAstro(activeAstroSign, activeAstroDay);
    });
  }

  // Astro system & day switches
  document.querySelectorAll('.astro-sys-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAstroSys = btn.getAttribute('data-astro-sys');
      document.querySelectorAll('.astro-sys-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderAstroCard();
    });
  });

  document.querySelectorAll('.astro-day-tab').forEach((btn) => {
    const dayKey = btn.getAttribute('data-astro-day');
    try {
      const dt = new Date(Date.now() + (dayKey === 'TODAY' ? 0 : 86400000));
      const shortDt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' }).format(dt).toUpperCase();
      btn.textContent = `${dayKey} • ${shortDt}`;
    } catch (e) {}
    btn.addEventListener('click', () => {
      activeAstroDay = dayKey;
      document.querySelectorAll('.astro-day-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderAstroCard();
    });
  });

  document.getElementById('astro-refresh-btn')?.addEventListener('click', () => {
    tryLoadLiveBrief(true);
    refreshLiveAstro(activeAstroSign, activeAstroDay);
  });

  // News category tabs
  document.querySelectorAll('.news-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeNewsCat = btn.getAttribute('data-news-cat');
      document.querySelectorAll('.news-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderNewsCard();
    });
  });

  // Main navigation tabs with water-splash sliding pill & ripple
  const ddStrip = document.querySelector('.dd-tab-strip');
  let ddIndicator = null;
  if (ddStrip) {
    ddIndicator = document.createElement('span');
    ddIndicator.className = 'dd-splash-indicator';
    ddIndicator.setAttribute('aria-hidden', 'true');
    ddStrip.prepend(ddIndicator);
  }
  window.updateDdSplashIndicator = (activeBtn) => {
    if (!ddIndicator || !activeBtn || !ddStrip) return;
    ddIndicator.style.width = `${activeBtn.offsetWidth}px`;
    ddIndicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  };
  const triggerRipple = (btn, ev) => {
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'water-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    const cx = (ev && ev.clientX ? ev.clientX - rect.left : rect.width / 2) - size / 2;
    const cy = (ev && ev.clientY ? ev.clientY - rect.top : rect.height / 2) - size / 2;
    ripple.style.left = `${cx}px`;
    ripple.style.top = `${cy}px`;
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 620);
  };
  window.addEventListener('resize', () => {
    const cur = document.querySelector('[data-card-tab].active');
    if (cur) window.updateDdSplashIndicator(cur);
  });
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      const cur = document.querySelector('[data-card-tab].active');
      if (cur) window.updateDdSplashIndicator(cur);
    });
  }
  document.querySelectorAll('[data-card-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveTab(btn.getAttribute('data-card-tab'));
    });
  });

  // Theme toggles (persisted in localStorage, auto-switch by local time unless overridden)
  const savedTheme = (() => { try { return localStorage.getItem('dd_theme'); } catch (e) { return null; } })();
  applyTheme(savedTheme ? savedTheme === 'light' : getAutoLightMode(), true);
  const toggleTheme = () => {
    const next = !isLightMode;
    try { localStorage.setItem('dd_theme', next ? 'light' : 'dark'); } catch (e) {}
    applyTheme(next);
  };
  const mobBtn = document.getElementById('theme-toggle-mobile');
  const deskBtn = document.getElementById('theme-toggle-desktop');
  if (mobBtn) mobBtn.addEventListener('click', toggleTheme);
  if (deskBtn) deskBtn.addEventListener('click', toggleTheme);

  // Forex selector (persisted in localStorage; displays live 1 USD = target rate in header only)
  const savedFx = (() => { try { return localStorage.getItem('dd_fx_target'); } catch (e) { return null; } })();
  if (savedFx && USD_FX[savedFx]) activeFxTarget = savedFx;
  const fxSelect = document.getElementById('fx-target-select');
  if (fxSelect) {
    fxSelect.value = activeFxTarget;
    fxSelect.addEventListener('change', (e) => {
      activeFxTarget = e.target.value;
      try { localStorage.setItem('dd_fx_target', activeFxTarget); } catch (err) {}
      renderFxBadge();
    });
  }

  // Timeframe selectors + native chart controls (style, interval, SMA indicator)
  const rerenderMarket = (market) => {
    if (market === 'india') renderIndiaCard(activeTickers.india);
    else if (market === 'us') renderUSCard(activeTickers.us);
    else if (market === 'crypto') renderCryptoCard(activeTickers.crypto);
    else if (market === 'commodities') renderCommoditiesCard(activeTickers.commodities);
  };
  document.querySelectorAll('[data-tf-group]').forEach((group) => {
    const market = group.getAttribute('data-tf-group');
    group.querySelectorAll('.tf-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTimeframes[market] = btn.getAttribute('data-tf');
        if (window.activeChartOpts?.[market]) window.activeChartOpts[market].interval = '';
        group.querySelectorAll('.tf-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll(`[data-chart-interval-group="${market}"] .tf-btn`).forEach((b) => b.classList.remove('active'));
        rerenderMarket(market);
      });
    });
  });
  document.querySelectorAll('[data-chart-style-group]').forEach((group) => {
    const market = group.getAttribute('data-chart-style-group');
    group.querySelectorAll('[data-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!window.activeChartOpts?.[market]) return;
        window.activeChartOpts[market].style = btn.getAttribute('data-style');
        group.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('active', b === btn));
        rerenderMarket(market);
      });
    });
  });
  document.querySelectorAll('[data-chart-interval-group]').forEach((group) => {
    const market = group.getAttribute('data-chart-interval-group');
    group.querySelectorAll('[data-interval]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!window.activeChartOpts?.[market]) return;
        const val = btn.getAttribute('data-interval');
        const wasActive = btn.classList.contains('active');
        window.activeChartOpts[market].interval = wasActive ? '' : val;
        group.querySelectorAll('[data-interval]').forEach((b) => b.classList.toggle('active', !wasActive && b === btn));
        rerenderMarket(market);
      });
    });
  });
  document.querySelectorAll('[data-chart-ma-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const market = btn.getAttribute('data-chart-ma-btn');
      if (!window.activeChartOpts?.[market]) return;
      const next = !window.activeChartOpts[market].ma;
      window.activeChartOpts[market].ma = next;
      btn.classList.toggle('active', next);
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
      rerenderMarket(market);
    });
  });

  // Search & dropdowns with custom ticker support
  setupSearchDropdown('india', INDIA_ASSETS, renderIndiaCard, (sym, labelName) => {
    INDIA_ASSETS[sym] = {
      symbol: `NSE:${sym}`, name: labelName || `${sym} (NSE Ticker)`,
      price: null, changeStr: 'Live in Chart', isPositive: true, regimeType: 'FLAT',
      indexReadout: 'Exchange: <strong class="txt-primary">NSE India</strong>',
      subprice: 'On-Demand Lookup • Fetching Quote / Live Chart Below',
      dayRange: 'See Chart', w52Range: 'See Chart',
      vixBadge: '—', vol1d: '—', vol1dSub: 'On-Demand', vol1w: '—', vol1wSub: 'On-Demand', volBand: 'See Chart',
      bear: '—', base: '—', bull: '—',
      catalysts: ['Custom NSE symbol loaded on demand.', 'Live price & candles stream inside the TradingView chart.']
    };
    fetchCustomEquityQuote('india', sym, INDIA_ASSETS, renderIndiaCard);
  });

  setupSearchDropdown('us', US_ASSETS, renderUSCard, (sym, labelName) => {
    US_ASSETS[sym] = {
      symbol: `US:${sym}`, name: labelName || `${sym} (U.S. Ticker)`,
      price: null, changeStr: 'Live in Chart', isPositive: true, regimeType: 'FLAT',
      indexReadout: 'Exchange: <strong class="txt-primary">NYSE / Nasdaq</strong>',
      subprice: 'On-Demand Lookup • Live TradingView Chart Below',
      range: 'See Chart',
      vixBadge: '—', vol1d: '—', vol1dSub: 'On-Demand', vol1w: '—', vol1wSub: 'On-Demand', volBand: 'See Chart',
      bear: '—', base: '—', bull: '—',
      catalysts: ['Custom U.S. symbol loaded on demand.', 'Live price & candles stream inside the TradingView chart below.']
    };
    fetchCustomEquityQuote('us', sym, US_ASSETS, renderUSCard);
  });

  setupSearchDropdown('crypto', CRYPTO_ASSETS, renderCryptoCard, (sym, labelName, cgId) => {
    CRYPTO_ASSETS[sym] = {
      id: cgId || sym.toLowerCase(), symbol: `${sym} / USD`, name: labelName || `${sym} (Crypto)`,
      iconSvg: `<span class="font-mono font-bold text-amber-400 text-xs">${sym.slice(0, 4)}</span>`,
      usdPrice: null, changePct: 0, novPerf: 'On-Demand Crypto Lookup',
      band: '—', dominance: 'Global Spot',
      dvol: '—', vol1d: '—', vol1dSub: 'On-Demand', vol7d: '—', vol7dSub: 'On-Demand',
      bear: null, base: null, bull: null, decimals: 2,
      catalysts: ['Custom crypto pair loaded on demand.', 'Awaiting live spot pricing.']
    };
  });

  setupSearchDropdown('comm', COMMODITIES_ASSETS, renderCommoditiesCard, (sym, labelName) => {
    COMMODITIES_ASSETS[sym] = {
      symbol: `FUT:${sym}`, icon: '📦', name: labelName || `${sym} (Commodity)`,
      price: null, changeStr: '—', isPositive: true, regimeType: 'FLAT',
      unitReadout: 'Unit: <strong class="txt-primary">USD Benchmark</strong>',
      subprice: 'On-Demand Commodity Lookup',
      dayRange: '—', w52Range: '—',
      fgScore: null, fgLabel: 'Unavailable',
      ivBadge: '—', vol1d: '—', vol1dSub: 'On-Demand', vol1w: '—', vol1wSub: 'On-Demand', volBand: '—',
      bear: '—', base: '—', bull: '—', decimals: 2,
      catalysts: ['Custom commodity symbol loaded on demand.', 'Awaiting live futures feed.']
    };
  });

  // Close open dropdowns on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-search-wrapper]')) {
      document.querySelectorAll('.dropdown-menu').forEach((m) => m.classList.add('hidden'));
    }
  });

  // Keyboard shortcuts 1–6 (ignored while typing in inputs)
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    const map = { '1': 'us', '2': 'commodities', '3': 'crypto', '4': 'astro', '5': 'intel', '6': 'india' };
    if (map[e.key]) setActiveTab(map[e.key]);
  });

  // Deep-link query params (?tab=crypto&ticker=BTC&sign=TAURUS&sys=VEDIC)
  const params = new URLSearchParams(window.location.search);
  const qTab = params.get('tab');
  const qTicker = params.get('ticker');
  const qSign = params.get('sign');
  const qSys = params.get('sys');
  if (qTicker) {
    const tk = qTicker.toUpperCase();
    if (INDIA_ASSETS[tk]) activeTickers.india = tk;
    if (US_ASSETS[tk]) activeTickers.us = tk;
    if (CRYPTO_ASSETS[tk]) activeTickers.crypto = tk;
    if (COMMODITIES_ASSETS[tk]) activeTickers.commodities = tk;
  }
  if (qSign && ASTRO_SIGNS.some((s) => s.key === qSign.toUpperCase())) {
    activeAstroSign = qSign.toUpperCase();
    if (signSelect) signSelect.value = activeAstroSign;
  }
  if (qSys && ['VEDIC', 'WESTERN'].includes(qSys.toUpperCase())) {
    activeAstroSys = qSys.toUpperCase();
  }

  // Initial renders
  const savedTab = (() => { try { return localStorage.getItem('dd_active_tab'); } catch (e) { return null; } })();
  const initialTab = qTab || (savedTab && TAB_META[savedTab] ? savedTab : 'us');
  renderFxBadge();
  renderMarketBadges();
  updateClock();
  updateFreshnessPill();
  setInterval(() => { updateClock(); renderMarketBadges(); updateFreshnessPill(); }, 15000);
  setActiveTab(initialTab);
  tryLoadLiveBrief().then(() => tryLiveRefreshAll());
  setInterval(tryLoadLiveBrief, 60000);
  setInterval(tryLiveRefreshAll, 180000);
  tryFetchLiveFx();
  setInterval(tryFetchLiveFx, 60000);
  tryFetchLiveCrypto();
  setInterval(tryFetchLiveCrypto, 20000);
  let lastFocusRefresh = 0;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      tryLoadLiveBrief();
      tryFetchLiveFx();
      tryFetchLiveCrypto();
      const now = Date.now();
      if (now - lastFocusRefresh > 60000) {
        lastFocusRefresh = now;
        tryLiveRefreshAll();
      }
    }
  });

  // Floating info tooltip handler (hover, focus, and tap)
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
    const left = Math.min(window.innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2));
    const top = (r.top - th - 8 > 8) ? (r.top - th - 8) : (r.bottom + 8);
    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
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
});
