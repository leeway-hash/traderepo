// symbolMap.js
// Maps TradePro's internal scrip IDs (from the frontend SCRIPTS array) to
// real NSE India symbols, split into two groups because NSE exposes them
// through two different endpoints:
//   - INDEX_SYMBOLS  -> fetched via /api/allIndices
//   - EQUITY_SYMBOLS -> fetched via /api/quote-equity?symbol=XXX (one call each)
//
// NOTE: NSE F&O *futures* prices specifically require a paid broker/vendor
// API (Zerodha Kite Connect, TrueData, etc.) — not available for free.
// What we fetch here is the live CASH/SPOT price of the underlying index or
// stock, used as a stand-in for the future's LTP. This is the standard
// approach for an educational/virtual simulator and matches what the
// frontend was already doing with static `base` prices.
//
// Symbols with special characters (BAJAJ-AUTO, M&M) and FINNIFTY/MIDCPNIFTY
// are left out — NSE's public index list doesn't reliably expose them under
// a clean key, so the frontend just keeps its static fallback for those.

const INDEX_SYMBOLS = {
  n1: 'NIFTY 50',
  n2: 'NIFTY BANK',
};

const EQUITY_SYMBOLS = {
  b1: 'HDFCBANK',
  b2: 'ICICIBANK',
  b3: 'SBIN',
  b4: 'AXISBANK',
  b5: 'KOTAKBANK',
  b6: 'BANDHANBNK',

  t1: 'TCS',
  t2: 'INFY',
  t3: 'WIPRO',
  t4: 'HCLTECH',
  t5: 'TECHM',

  o1: 'RELIANCE',
  o2: 'ONGC',
  o3: 'BPCL',

  a1: 'TATAMOTORS',
  a2: 'MARUTI',

  f1: 'BAJFINANCE',
  f2: 'BAJAJFINSV',
  f3: 'HDFCLIFE',
  f4: 'SBILIFE',

  p1: 'SUNPHARMA',
  p2: 'DRREDDY',
  p3: 'CIPLA',

  m1: 'TATASTEEL',
  m2: 'HINDALCO',
  m3: 'JSWSTEEL',

  g1: 'HINDUNILVR',
  g2: 'ITC',
  g3: 'NESTLEIND',

  i1: 'LT',
  i2: 'ADANIPORTS',
  i3: 'NTPC',
  i4: 'POWERGRID',

  x1: 'TITAN',
  x2: 'ASIANPAINT',
  x3: 'ZOMATO',
  x4: 'IGL',
  x5: 'GRASIM',
};

module.exports = { INDEX_SYMBOLS, EQUITY_SYMBOLS };