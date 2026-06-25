// nseSession.js
// Manages a browser-like session with NSE India's website.
//
// NSE's public site (nseindia.com) blocks any request that doesn't carry
// valid session cookies AND realistic browser headers. The trick — used by
// every working open-source NSE client — is:
//   1. GET the homepage first (no cookies) -> NSE responds with Set-Cookie
//   2. Store those cookies
//   3. Send them back on every subsequent API call, along with a real
//      User-Agent / Accept / Referer, so NSE treats us like a browser tab
//   4. Refresh the cookies periodically, since NSE sessions expire
//
// This is unofficial and can break if NSE changes their anti-bot rules —
// there is no SLA or guarantee, which is true of every free NSE scraper.

const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Referer': 'https://www.nseindia.com/',
  'Connection': 'keep-alive',
};

let cookieJar = '';
let cookieFetchedAt = 0;
const COOKIE_TTL_MS = 4 * 60 * 1000; // refresh every 4 minutes to be safe

function parseCookies(setCookieHeaders) {
  if (!setCookieHeaders) return '';
  // setCookieHeaders can be a single string or an array depending on runtime
  const arr = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

async function refreshSession() {
  const res = await fetch('https://www.nseindia.com/', {
    headers: BASE_HEADERS,
  });
  // Node's fetch exposes multiple Set-Cookie values via getSetCookie() on newer versions,
  // fall back to a single header read for older runtimes.
  let setCookie;
  if (typeof res.headers.getSetCookie === 'function') {
    setCookie = res.headers.getSetCookie();
  } else {
    setCookie = res.headers.get('set-cookie');
  }
  const cookies = parseCookies(setCookie);
  if (!cookies) {
    throw new Error('NSE did not return any session cookies');
  }
  cookieJar = cookies;
  cookieFetchedAt = Date.now();
  return cookieJar;
}

async function getCookies() {
  const stale = Date.now() - cookieFetchedAt > COOKIE_TTL_MS;
  if (!cookieJar || stale) {
    await refreshSession();
  }
  return cookieJar;
}

// Performs a GET against an NSE API path, handling cookies automatically.
// On a 401/403 (likely an expired/invalid session), refreshes once and retries.
async function nseGet(path) {
  const url = `https://www.nseindia.com${path}`;
  let cookies = await getCookies();

  let res = await fetch(url, {
    headers: { ...BASE_HEADERS, Cookie: cookies },
  });

  if (res.status === 401 || res.status === 403) {
    // Session likely expired — refresh once and retry
    cookies = await refreshSession();
    res = await fetch(url, {
      headers: { ...BASE_HEADERS, Cookie: cookies },
    });
  }

  if (!res.ok) {
    throw new Error(`NSE responded ${res.status} for ${path}`);
  }

  return res.json();
}

module.exports = { nseGet };