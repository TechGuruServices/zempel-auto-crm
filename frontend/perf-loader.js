/* PerfLoader v3.7.28 — lazy module loading.
 * Before: 8 patch modules (~45KB) loaded immediately on DOMContentLoaded and
 * scanner.js (19KB) on every visit, competing with first paint on mobile.
 * Now: view modules load on navigate, scanner.js loads on first scan tap,
 * and the remaining patch modules load at idle (after load + idle callback),
 * so they never block LCP. All entry points keep working: the scan shims
 * below load the unified scanner on demand, then open it. */
(function () {
  'use strict';
  var loaded = {}, pending = {};
  var VIEW_MODULES = {
    dashboard: ['dashboard-analytics.js', 'dashboard-links.js'],
    inventory: ['shop-mode.js', 'barcode-enhancer.js'],
    sales: ['quick-sale.js'],
    customers: [],
    vehicles: ['vehicle-timeline.js'],
    comparison: ['price-sync.js?v=3.7.28'],
    settings: ['db-backup.js'],
    default: ['quote-share.js?v=3.7.28', 'inline-edit.js?v=3.7.28']
  };
  var IDLE_MODULES = ['sync-status.js', 'offline-queue.js', 'error-tracker.js',
    'price-fill.js', 'scanner-fix.js', 'settings-sync-fix.js', 'password-fix.js'];
  function load(src) {
    if (loaded[src]) return Promise.resolve();
    if (document.querySelector('script[src^="' + src + '"]')) { loaded[src] = true; return Promise.resolve(); }
    if (pending[src]) return pending[src];
    pending[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.setAttribute('data-cfasync', 'false');
      s.onload = function () { loaded[src] = true; resolve(); };
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.body.appendChild(s);
    });
    return pending[src];
  }
  function loadForView(view) {
    var mods = (VIEW_MODULES[view] || []).concat(VIEW_MODULES.default);
    return Promise.all(mods.map(load)).catch(function (e) { console.warn('[PerfLoader] Module load failed:', e.message); });
  }
  var scannerLoading = null;
  function ensureScanner() {
    if (window.pcUnifiedScanner) return Promise.resolve(true);
    if (!scannerLoading) {
      scannerLoading = load('scanner.js').then(function () { return !!window.pcUnifiedScanner; })
        .catch(function () { scannerLoading = null; return false; });
    }
    return scannerLoading;
  }
  function wrapScanEntry(name, ctx) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig.__pcLazyScan) return;
    var shim = function () {
      var args = arguments, self = this;
      ensureScanner().then(function (ok) {
        if (ok) window.pcUnifiedScanner.open(ctx);
        else orig.apply(self, args);
      });
    };
    shim.__pcLazyScan = true;
    window[name] = shim;
  }
  var navigateHooked = false;
  function hook() {
    if (!navigateHooked && typeof window.navigate === 'function') {
      var origNav = window.navigate;
      window.navigate = function (view) {
        var r = origNav.call(this, view);
        setTimeout(function () { loadForView(view); }, 100);
        return r;
      };
      navigateHooked = true;
    }
    wrapScanEntry('openBarcodeScanner', undefined);
    wrapScanEntry('toggleAddPartScanner', 'add');
    return navigateHooked;
  }
  var tries = 0;
  var timer = setInterval(function () { tries++; if (hook() || tries > 50) clearInterval(timer); }, 300);
  hook();
  function idleLoad() {
    IDLE_MODULES.forEach(function (m) { load(m).catch(function () {}); });
    loadForView('default');
  }
  var idleDone = false;
  function scheduleIdle() {
    // Enhancement modules must never compete with first paint / LCP:
    // load on first interaction, or 10s after load, whichever comes first.
    var go = function () {
      if (idleDone) return; idleDone = true;
      if ('requestIdleCallback' in window) requestIdleCallback(idleLoad, { timeout: 3000 });
      else idleLoad();
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, go, { once: true, passive: true });
    });
    setTimeout(go, 10000);
  }
  if (document.readyState === 'complete') scheduleIdle();
  else window.addEventListener('load', scheduleIdle);
  window.pcPerfLoader = { load: load, loadForView: loadForView, ensureScanner: ensureScanner };
})();
