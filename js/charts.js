// DailyDigest — TradingView chart configuration and rendering
function getTradingViewSymbol(marketKey, tickerKey) {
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
  if (marketKey === 'us') return usMap[tickerKey] || (tickerKey ? tickerKey : null);
  if (marketKey === 'crypto') return cryptoMap[tickerKey] || (tickerKey ? `BINANCE:${tickerKey}USDT` : null);
  if (marketKey === 'commodities') return commMap[tickerKey] || null;
  return null;
}

function getTradingViewTimeframe(tf, isClosed) {
  const map = {
    '1D': { range: isClosed ? '5D' : '1D', interval: isClosed ? '15' : '5', label: isClosed ? 'Last Session' : '1D Live' },
    '1W': { range: '5D', interval: '30', label: '1W' },
    '1M': { range: '1M', interval: '60', label: '1M' },
    '3M': { range: '3M', interval: 'D', label: '3M' },
    '1Y': { range: '12M', interval: 'D', label: '1Y' },
    '2Y': { range: '24M', interval: 'W', label: '2Y' }
  };
  return map[tf] || map['1Y'];
}

window.activeChartOpts = window.activeChartOpts || {
  us: { style: '1', interval: '', ma: false },
  india: { style: '1', interval: '', ma: false },
  crypto: { style: '1', interval: '', ma: false },
  commodities: { style: '1', interval: '', ma: false }
};

function renderTradingViewWidget(container, tvSymbol, tf, marketKey) {
  const mStatus = DailyDigestMetrics.getMarketStatus(marketKey);
  const spec = getTradingViewTimeframe(tf, !mStatus.open);
  const opts = window.activeChartOpts?.[marketKey] || { style: '1', interval: '', ma: false };
  const theme = isLightMode ? 'light' : 'dark';
  const bg = isLightMode ? '#ffffff' : '#121821';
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
  const widgetCfg = {
    autosize: true,
    width: '100%',
    height: '100%',
    symbol: tvSymbol,
    interval: opts.interval || spec.interval || 'D',
    range: spec.range,
    timezone: 'Asia/Kolkata',
    theme,
    style: opts.style || '1',
    locale: 'en',
    backgroundColor: bg,
    gridColor: isLightMode ? 'rgba(61, 56, 50, 0.08)' : 'rgba(148, 163, 184, 0.08)',
    hide_top_toolbar: true,
    hide_side_toolbar: true,
    hide_legend: false,
    withdateranges: false,
    allow_symbol_change: false,
    studies: opts.ma ? ['STD;SMA'] : [],
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com'
  };
  script.textContent = JSON.stringify(widgetCfg);
  wrap.appendChild(widgetDiv);
  wrap.appendChild(script);
  container.appendChild(wrap);
}


function renderInteractiveChart(marketKey, containerId, ohlcId, symbolLabel, basePrice, tf, realCandles, levels, tickerKey) {
  const container = document.getElementById(containerId);
  const ohlcEl = document.getElementById(ohlcId);
  if (!container) return;

  const tvSym = getTradingViewSymbol(marketKey, tickerKey || activeTickers[marketKey]);
  const chartBox = container.closest('.chart-box');
  const chartCard = chartBox && chartBox.parentElement && chartBox.parentElement.classList.contains('terminal-card') ? chartBox.parentElement : chartBox;
  if (!tvSym) {
    delete container.dataset.tvKey;
    container.innerHTML = '';
    if (chartCard) chartCard.classList.add('hidden');
    return;
  }
  if (chartCard) chartCard.classList.remove('hidden');
  if (chartBox) chartBox.classList.remove('hidden');
  if (activeTab !== marketKey) return;
  const mStatus = DailyDigestMetrics.getMarketStatus(marketKey);
  const spec = getTradingViewTimeframe(tf, !mStatus.open);
  const opts = window.activeChartOpts?.[marketKey] || { style: '1', interval: '', ma: false };
  const effInterval = opts.interval || spec.interval || 'D';
  if (ohlcEl) ohlcEl.textContent = `${spec.label} · ${effInterval}`;

  const nextKey = `${tvSym}|${tf || '1M'}|${effInterval}|${opts.style || '1'}|${opts.ma ? '1' : '0'}|${isLightMode ? 'light' : 'dark'}|${mStatus.open ? '1' : '0'}`;
  if (container.dataset.tvKey === nextKey && container.querySelector('.tradingview-widget-container')) {
    return;
  }
  container.dataset.tvKey = nextKey;

  container.innerHTML = '';
  renderTradingViewWidget(container, tvSym, tf, marketKey);
}
