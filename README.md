# TradePro Backend — Live Price Proxy (NSE Direct)

This is a Node/Express backend that fetches **real, live spot prices**
directly from NSE India's own public website (no third-party API, no API
key, no Yahoo Finance — Yahoo's free quote API has been shut off for
everyone as of mid-2026) and serves them at `/api/prices` for the frontend
to poll.

It does **not** handle trades, accounts, or money — all of that logic stays
in the frontend (TradePro.html), which already simulates everything locally.
This backend's only job is: *fetch real market numbers, hand them to the UI.*

## How it works

NSE's website (`nseindia.com`) blocks plain requests without valid session
cookies and browser-like headers. `nseSession.js` handles this the same way
every working open-source NSE scraper does:

1. Visit the NSE homepage first → capture the session cookies NSE sets
2. Reuse those cookies (plus a realistic User-Agent) on every API call
3. Refresh the session every ~4 minutes since NSE cookies expire
4. On a 401/403, refresh once and retry automatically

Two NSE endpoints are used:
- `/api/allIndices` — one call gets both NIFTY 50 and NIFTY BANK
- `/api/quote-equity?symbol=XXX` — one call per stock (NSE has no bulk
  equity endpoint), fetched in small batches of 10 with pauses between
  batches so we don't get flagged as a bot

A full refresh cycle takes roughly 15-20 seconds for ~38 symbols. That's
fine because results are cached for 30 seconds and the frontend doesn't
need anything faster than that.

## What it can and can't give you

- ✅ Real live **spot/cash prices** for NIFTY 50, NIFTY BANK, and ~36 NSE
  stocks (Reliance, TCS, HDFC Bank, etc.) — straight from NSE itself.
- ❌ **Not** real NSE F&O futures contract prices — those require a paid
  broker/data-vendor API (Zerodha Kite Connect, TrueData, etc.) with NSE/
  SEBI approval, and most vendors explicitly disallow use for virtual
  trading/simulation apps like this one. The spot price is used as the
  best free, real stand-in — same approach your app already used with
  static `base` prices, just live now instead of static.
- ⚠️ **No guarantees.** This is an unofficial scrape of NSE's own site.
  NSE can change their anti-bot rules, endpoint shapes, or block ranges of
  IPs (including cloud-hosting ranges like Railway's) at any time, with no
  notice. If `/api/prices` starts returning `"source": "stale-cache"` with
  an error consistently, check `/api/debug/nse-session` first — see below.
- Some symbols (FINNIFTY, MIDCPNIFTY, BAJAJ-AUTO, M&M) are intentionally
  left out of `symbolMap.js` because they don't resolve cleanly through
  these endpoints. The frontend keeps using its static fallback price for
  those — expected, not a bug.

## Deploying to Railway

1. Push this folder to a new GitHub repo (or upload directly in Railway's UI).
2. In Railway: **New Project → Deploy from GitHub repo** → select this repo.
3. Railway auto-detects Node from `package.json` and runs `npm start`.
4. No environment variables are required.
5. Once deployed, Railway gives you a public URL like
   `https://your-app-name.up.railway.app`.
6. Test `/api/prices` and `/api/debug/nse-session` directly in your browser.
7. In your frontend HTML, set:
   ```js
   var API_URL = 'https://your-app-name.up.railway.app';
   ```

## Local testing

```bash
npm install
npm start
# then visit:
#   http://localhost:3000/api/prices
#   http://localhost:3000/api/health
#   http://localhost:3000/api/debug/nse-session
```

## Debugging

- **`/api/debug/nse-session`** — tests ONLY whether this server can
  establish an NSE session and read `/api/allIndices` at all. If this
  fails, NSE is blocking the connection entirely (e.g. blocking Railway's
  IP range) — no amount of code changes will fix that, it means NSE has
  decided to block that network, and you'd need a different free source or
  to self-host the proxy somewhere NSE doesn't block.sss
- **`/api/health`** — shows cache age, last error, and how many symbols are
  currently cached.
- If `source` in `/api/prices` is `"stale-cache"` repeatedly with an error,
  but `/api/debug/nse-session` succeeds, the issue is likely with individual
  equity calls being rate-limited — try increasing `BATCH_DELAY_MS` in
  `priceService.js`.