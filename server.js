// server.js
// TradePro backend — HYBRID live price proxy for the educational virtual
// trading simulator. Deploy this on Railway. It exposes:
//   GET /api/prices  -> { success, prices: {...}, meta: {...}, source, error }
//   GET /api/health  -> basic status check, useful for debugging on Railway
//
// HOW PRICING WORKS (confirmed by direct testing against NSE, 2026-06-24):
//   - NIFTY 50 / NIFTY BANK are REAL, LIVE prices fetched from NSE's own
//     /api/allIndices endpoint.
//   - Individual stocks (RELIANCE, TCS, HDFC Bank, etc.) are SIMULATED.
//     NSE's /api/quote-equity endpoint returns 403 Forbidden even with a
//     valid session — this is a confirmed structural limitation of NSE's
//     public site, not a bug in this code. There is no free, legal way to
//     get real per-stock LTP without a paid broker/vendor API.
//   - The `meta` field in the /api/prices response tells you, per symbol,
//     whether it's "live" or "simulated" — use this in the frontend to be
//     honest with users about what's real vs. simulated.
//
// IMPORTANT: This app has no user accounts, trades, or money logic — that all
// lives in the frontend's own localStorage simulation. This backend ONLY
// supplies market reference prices.

const express = require('express');
const cors = require('cors');
const { getPrices, getStatus } = require('./priceService');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors()); // allow the frontend (any origin) to call this API
app.use(express.json());

app.get('/api/prices', async (req, res) => {
  try {
    const { prices, meta, source, error } = await getPrices();
    res.json({
      success: Object.keys(prices).length > 0,
      prices,
      meta,     // { symbolId: "live" | "simulated" } — per-symbol honesty
      source,   // "hybrid" | "simulated-only"
      error,    // null unless the last NSE index call failed
    });
  } catch (err) {
    console.error('[/api/prices] Unexpected error:', err);
    res.status(500).json({ success: false, prices: {}, error: 'internal_error' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: getStatus(), time: new Date().toISOString() });
});

// Debug helper: confirms whether we can even establish an NSE session at
// all from this server's network. Useful when /api/prices comes back empty
// and you need to know if NSE is blocking the whole connection, not just
// individual quote calls.
app.get('/api/debug/nse-session', async (req, res) => {
  try {
    const { nseGet } = require('./nseSession');
    const data = await nseGet('/api/allIndices');
    const sample = (data && data.data && data.data.slice(0, 2)) || [];
    res.json({ ok: true, sample });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Debug helper: tests fetching ONE equity quote directly and returns the
// raw error message in the HTTP response (not just server logs), so you
// don't need terminal access to diagnose why equities are failing.
app.get('/api/debug/nse-equity', async (req, res) => {
  const symbol = req.query.symbol || 'RELIANCE';
  try {
    const { nseGet } = require('./nseSession');
    const data = await nseGet(`/api/quote-equity?symbol=${encodeURIComponent(symbol)}`);
    res.json({
      ok: true,
      symbol,
      lastPrice: data && data.priceInfo ? data.priceInfo.lastPrice : null,
      hasPriceInfo: !!(data && data.priceInfo),
      keys: data ? Object.keys(data) : [],
    });
  } catch (err) {
    res.status(500).json({ ok: false, symbol, error: err.message, stack: err.stack });
  }
});

app.get('/', (req, res) => {
  res.send('TradePro backend is running. Try /api/prices or /api/health.');
});

app.listen(PORT, () => {
  console.log(`TradePro backend listening on port ${PORT}`);
});