/* RockAutoFetch v3.7.27 — client for /v1/rockauto/* on the API worker.
 * Contract (backend/worker.js): public catalog proxy, origin-restricted,
 * no login required; we still send the app JWT when present so the worker
 * can rate-limit per user later. Upstream Python catalog service when
 * configured, otherwise a built-in offline catalog with `notice`.
 * Fixes vs minified original: category names are decoded before encoding
 * (group_name arrives as "belts+%26+cooling" and was double-encoded),
 * 503/timeout/network errors return plain-language messages, retries only
 * on 5xx/network (not 4xx), and a hung request always times out. */
const RockAutoFetch = (() => {
  'use strict';
  const CONFIG = Object.freeze({
    get baseUrl() {
      return (typeof window !== 'undefined' && window.__ROCKAUTO_PROXY_URL) ||
        'https://parts-command-api.techguruofficial.workers.dev';
    },
    timeoutMs: 12000,
    maxRetries: 2,
    baseRetryDelayMs: 500
  });
  const inflight = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const enc = (v) => encodeURIComponent(String(v).trim());
  // group_name values are pre-encoded ("belts+%26+cooling"); normalize to the
  // plain category name, then encode once for the path segment.
  const encCategory = (v) => {
    let s = String(v || '');
    try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { s = s.replace(/\+/g, ' '); }
    return encodeURIComponent(s.trim());
  };
  function authHeaders() {
    const h = { Accept: 'application/json' };
    try {
      const t = localStorage.getItem('partscommand_token');
      if (t) h.Authorization = 'Bearer ' + t;
    } catch (e) {}
    return h;
  }
  async function request(path, opts) {
    opts = opts || {};
    const url = new URL(path, CONFIG.baseUrl);
    if (opts.params) {
      for (const [k, v] of Object.entries(opts.params)) {
        if (v != null && v !== '') url.searchParams.set(k, String(v));
      }
    }
    const key = url.toString();
    if (inflight.has(key)) return inflight.get(key);
    const promise = (async () => {
      let lastError = 'Catalog unavailable — check your connection and tap Retry.';
      for (let attempt = 0; attempt <= CONFIG.maxRetries; attempt++) {
        if (opts.signal && opts.signal.aborted) {
          return { ok: false, data: null, error: 'Aborted', status: 0 };
        }
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), CONFIG.timeoutMs);
        if (opts.signal) opts.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
        try {
          const res = await fetch(url.toString(), {
            method: 'GET', headers: authHeaders(), signal: ctrl.signal, credentials: 'omit'
          });
          clearTimeout(timer);
          if (res.status === 429) {
            const wait = parseInt(res.headers.get('Retry-After') || '5', 10);
            if (attempt < CONFIG.maxRetries) { await sleep(1000 * wait); continue; }
            return { ok: false, data: null, error: 'Too many catalog requests — wait a few seconds and tap Retry.', status: 429 };
          }
          if (res.status >= 500) {
            lastError = 'RockAuto catalog is temporarily unavailable (' + res.status + '). Tap Retry, or add the part manually from Inventory.';
            if (attempt < CONFIG.maxRetries) { await sleep(CONFIG.baseRetryDelayMs * Math.pow(2, attempt)); continue; }
            return { ok: false, data: null, error: lastError, status: res.status };
          }
          if (!res.ok) {
            let msg = 'Catalog request failed (' + res.status + ').';
            try { const j = await res.json(); msg = j.error || j.detail || msg; } catch (e) {}
            return { ok: false, data: null, error: msg, status: res.status };
          }
          return { ok: true, data: await res.json(), error: null, status: res.status };
        } catch (err) {
          clearTimeout(timer);
          lastError = err && err.name === 'AbortError'
            ? 'Catalog timed out — check your connection and tap Retry.'
            : 'Network error reaching the catalog — check your connection and tap Retry.';
          if (attempt < CONFIG.maxRetries) await sleep(CONFIG.baseRetryDelayMs * Math.pow(2, attempt));
        }
      }
      return { ok: false, data: null, error: lastError, status: 0 };
    })();
    inflight.set(key, promise);
    try { return await promise; } finally { inflight.delete(key); }
  }
  const need = (ok, msg) => ok ? null : Promise.resolve({ ok: false, data: null, error: msg, status: 400 });
  return Object.freeze({
    request, CONFIG,
    getMakes: () => request('/v1/rockauto/makes'),
    getYears: (make) => need(make, 'make required') || request('/v1/rockauto/years/' + enc(make)),
    getModels: (make, year) => need(make && year, 'make+year required') ||
      request('/v1/rockauto/models/' + enc(make) + '/' + enc(year)),
    getEngines: (make, year, model) => need(make && year && model, 'make+year+model required') ||
      request('/v1/rockauto/engines/' + enc(make) + '/' + enc(year) + '/' + enc(model)),
    getCategories: (make, year, model, carcode) => need(make && year && model && carcode, 'make+year+model+carcode required') ||
      request('/v1/rockauto/categories/' + enc(make) + '/' + enc(year) + '/' + enc(model) + '/' + enc(carcode)),
    getParts: (make, year, model, carcode, category) => need(make && year && model && carcode && category, 'make+year+model+carcode+category required') ||
      request('/v1/rockauto/parts/' + enc(make) + '/' + enc(year) + '/' + enc(model) + '/' + enc(carcode) + '/' + encCategory(category)),
    searchParts: (q) => need(q && q.length >= 2, 'query 2+ chars') ||
      request('/v1/rockauto/search', { params: { q: q } })
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RockAutoFetch;
