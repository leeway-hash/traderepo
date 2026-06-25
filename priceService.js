// priceService.js
// HYBRID price source, confirmed by direct testing against NSE:
//
//   - NIFTY 50 / NIFTY BANK -> REAL, LIVE prices from NSE's /api/allIndices
//     endpoint. Confirmed working (tested 2026-06-24).
//
//   - Individual stocks (RELIANCE, TCS, HDFC Bank, etc.) -> SIMULATED.
//     NSE's /api/quote-equity endpoint returns 403 Forbidden even with a
//     valid session and correct browser headers — this is a confirmed,
//     documented limitation of NSE's public site (even mature open-source
//     NSE client libraries hit this and fall back rather than "fix" it;
//     there is no free, legal way around it). Equities are simulated with
//     a random walk that is loosely correlated to the real NIFTY movement,
//     so the whole market watch still feels coherent rather than random
//     noise moving independently of the index.
//
// The /api/prices response always tells the frontend which symbols are
// "live" vs "simulated" per-symbol, so the UI can be honest about it
// (see the `meta` field) rather than presenting simulated numbers as real.

const { nseGet } = require('./nseSession');
const { INDEX_SYMBOLS, EQUITY_SYMBOLS } = require('./symbolMap');

const CACHE_MS = 15000; // how often we refresh the real index price

// Static base prices used to seed and bound the equity simulation.
// (Matches the `base` values already in the frontend's SCRIPTS array.)
const EQUITY_BASE = {
  b1: 1618, b2: 1087, b3: 809, b4: 1130, b5: 1789, b6: 189,
  t1: 3808, t2: 1541, t3: 450, t4: 1520, t5: 1350,
  o1: 2940, o2: 256, o3: 298,
  a1: 965, a2: 11540,
  f1: 7140, f2: 1620, f3: 620, f4: 1420,
  p1: 1680, p2: 5450, p3: 1490,
  m1: 142, m2: 598, m3: 890,
  g1: 2380, g2: 428, g3: 22400,
  i1: 3240, i2: 1245, i3: 352, i4: 298,
  x1: 3380, x2: 2420, x3: 218, x4: 312, x5: 2380,
};

let indexCache = {};      // { n1: price, n2: price } — real
let lastFetchTime = 0;
let lastError = null;

let equitySim = {};       // { id: currentPrice } — simulated, persists across calls
let niftyRefForSim = null; // last known NIFTY level, used to correlate stock drift

function seedEquitySim() {
  Object.entries(EQUITY_BASE).forEach(([id, base]) => {
    if (equitySim[id] == null) {
      // start with a small random offset so it doesn't look perfectly static
      equitySim[id] = base * (1 + (Math.random() - 0.5) * 0.01);
    }
  });
}
seedEquitySim();

async function fetchRealIndices() {
  const data = await nseGet('/api/allIndices');
  const list = (data && data.data) || [];
  const byName = {};
  list.forEach((idx) => {
    if (idx && idx.index && typeof idx.last === 'number') {
      byName[idx.index] = idx.last;
    }
  });

  const mapped = {};
  for (const [internalId, nseName] of Object.entries(INDEX_SYMBOLS)) {
    if (byName[nseName] != null) {
      mapped[internalId] = byName[nseName];
    }
  }
  return mapped;
}

// Advances the simulated equity prices by one small random step each,
// gently nudged in the same direction as the real NIFTY move (so a day
// where NIFTY is up tends to nudge simulated stocks up too, loosely).
function stepEquitySimulation(currentNifty) {
  let niftyDriftPct = 0;
  if (niftyRefForSim != null && currentNifty != null) {
    niftyDriftPct = (currentNifty - niftyRefForSim) / niftyRefForSim;
  }
  if (currentNifty != null) {
    niftyRefForSim = currentNifty;
  }

  Object.entries(EQUITY_BASE).forEach(([id, base]) => {
    const prev = equitySim[id] ?? base;
    const idiosyncratic = (Math.random() - 0.5) * 0.004; // ±0.2% random step
    const correlated = niftyDriftPct * 0.5;               // half-beta to the index
    let next = prev * (1 + idiosyncratic + correlated);

    // keep it within a sane band of the base price so it never drifts wild
    const floor = base * 0.85;
    const ceiling = base * 1.15;
    next = Math.max(floor, Math.min(ceiling, next));

    equitySim[id] = next;
  });
}

// Public: get the latest prices. Real indices refresh from NSE on a cache
// timer; simulated equities advance by one step on every call (cheap, no
// network cost, always available).
async function getPrices() {
  const now = Date.now();
  const stale = now - lastFetchTime > CACHE_MS;

  if (stale) {
    try {
      const fresh = await fetchRealIndices();
      if (Object.keys(fresh).length > 0) {
        indexCache = { ...indexCache, ...fresh };
        lastFetchTime = now;
        lastError = null;
      } else {
        throw new Error('NSE returned no usable index quotes this cycle');
      }
    } catch (err) {
      lastError = err.message;
      console.error('[priceService] index refresh failed:', err.message);
      // keep serving last known indexCache — never break the frontend
    }
  }

  stepEquitySimulation(indexCache.n1);

  const prices = { ...indexCache, ...equitySim };

  // Per-symbol metadata so the frontend can be honest about what's real.
  const meta = {};
  Object.keys(INDEX_SYMBOLS).forEach((id) => { meta[id] = 'live'; });
  Object.keys(EQUITY_BASE).forEach((id) => { meta[id] = 'simulated'; });

  return {
    prices,
    meta,
    source: Object.keys(indexCache).length > 0 ? 'hybrid' : 'simulated-only',
    error: lastError,
  };
}

function getStatus() {
  return {
    lastFetchTime,
    lastError,
    liveIndexSymbols: Object.keys(indexCache).length,
    simulatedEquitySymbols: Object.keys(equitySim).length,
    ageMs: lastFetchTime ? Date.now() - lastFetchTime : null,
  };
}

module.exports = { getPrices, getStatus };