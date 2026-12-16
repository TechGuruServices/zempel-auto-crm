/* RockAutoUI v3.7.26 — renderers for the RockAuto catalog flow.
 * v3.7.17: residue seen live cleaned too — part_number "Unknown"
 * (rendered as Number "Unknown" + "#Unknown" under the name) becomes blank,
 * "- Intentionally blank" and dangling "(/Each" scraper fragments and
 * trailing "#CODE" suffixes are stripped from names, so Add prefill can
 * never carry Unknown/intentionally-blank text.
 * Earlier: upstream scraper rows are cleaned defensively before render —
 * embedded prices / "add to cart" / "Out of Stock" text stripped from names
 * (embedded price salvaged when the price field is empty), bare part-number
 * and empty rows dropped, "Unknown" brands hidden, exact duplicates removed,
 * priced parts first. Junk originates upstream (worker proxies the Python
 * catalog service verbatim); the client never renders it raw.
 * Fixes vs minified original: offline-catalog notice is translated to
 * plain language (the worker notice contains deploy instructions meant for
 * developers, not shop staff), parts rows get an Add button wired by the
 * caller via .rockauto-add-btn data attributes, empty parts explain the
 * next step instead of a bare "no results", and all API text is inserted
 * via textContent (never innerHTML). */
const RockAutoUI = (() => {
  'use strict';
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v);
    }
    for (const c of children || []) {
      if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else if (c) node.appendChild(c);
    }
    return node;
  }
  // ── Upstream row cleaning (v3.7.17) ─────────────────────────────────────
  const JUNK_PHRASES = [
    /\badd to cart\b/gi, /\bout of stock\b/gi, /\bnotify me\b/gi,
    /\bin stock\b/gi, /\bchoose\b[^|]*$/gi, /\binfo\b\s*$/gi,
    /\bcore charge\b[^|]*$/gi, /\bprice\b\s*:/gi,
    /[-–—]?\s*\bintentionally blank\b/gi, /#\s*unknown\b/gi,
    /\(\s*\/\s*each\b[^)]*\)?/gi
  ];
  function decodeEntities(s) {
    return String(s == null ? '' : s)
      .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&nbsp;/gi, ' ');
  }
  function parsePrice(v) {
    if (v == null || v === '') return null;
    const m = String(v).replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
    if (!m) return null;
    const n = parseFloat(m[0]);
    return isFinite(n) && n > 0 ? n : null;
  }
  // Returns { name, salvagedPrice } with scraped commerce text removed.
  function cleanName(raw) {
    let s = decodeEntities(raw).replace(/\s+/g, ' ').trim();
    let salvagedPrice = null;
    const priceMatch = s.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/);
    if (priceMatch) salvagedPrice = parsePrice(priceMatch[1]);
    s = s.replace(/\$\s?[\d,]+(?:\.\d{1,2})?/g, ' ');
    for (const re of JUNK_PHRASES) s = s.replace(re, ' ');
    // Trailing "#CODE" is the scraper echoing the part number into the name
    // (the Number column / under-name line already shows it).
    s = s.replace(/\s+#\S+\s*$/, ' ');
    s = s.replace(/[|•·]+/g, ' ').replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—,.:;()\[\]\/]+|[\s\-–—,.:;()\[\]\/]+$/g, '').trim();
    if (/^unknown$/i.test(s)) s = '';
    return { name: s, salvagedPrice };
  }
  function cleanBrand(raw) {
    const b = decodeEntities(raw).replace(/\s+/g, ' ').trim();
    return /^(unknown|n\/?a|none|-|—)$/i.test(b) ? '' : b;
  }
  // "Unknown" part numbers rendered as Number "Unknown" and "#Unknown"
  // under the name on the live site — treat as no part number at all.
  function cleanPartNumber(raw) {
    const n = decodeEntities(raw).replace(/\s+/g, ' ').trim().replace(/^#/, '');
    return /^(unknown|n\/?a|none|intentionally blank|-|—)$/i.test(n) ? '' : n;
  }
  const isBareCode = (name) =>
    !!name && !/\s/.test(name) && /\d/.test(name) && /^[A-Za-z0-9][A-Za-z0-9\-./]*$/.test(name) && name.length >= 4;
  // Clean + dedupe + sort (priced first, stable otherwise).
  // Returns { parts, dropped } — parts carry numeric price or null.
  function cleanParts(rawParts) {
    const rows = [];
    let dropped = 0;
    const namedCodes = new Set();
    for (const p of rawParts || []) {
      const { name } = cleanName(p && p.name);
      const pn = cleanPartNumber(p && p.part_number);
      if (name && !isBareCode(name) && pn) namedCodes.add(pn.toLowerCase());
      if (name && !isBareCode(name)) namedCodes.add(name.toLowerCase());
    }
    for (const p of rawParts || []) {
      if (!p) { dropped++; continue; }
      const { name, salvagedPrice } = cleanName(p.name);
      const brand = cleanBrand(p.brand);
      const partNumber = cleanPartNumber(p.part_number);
      const price = parsePrice(p.price) != null ? parsePrice(p.price) : salvagedPrice;
      if (!name) {
        if (partNumber && (brand || price != null)) {
          rows.push({ name: 'Part ' + partNumber, brand, part_number: partNumber, price });
        } else dropped++;
        continue;
      }
      if (isBareCode(name)) {
        // Bare part-number row: junk duplicate when a named row covers it,
        // or when it carries no price. Keep only a priced, branded code row
        // that nothing else covers — it is still orderable information.
        const covered = namedCodes.has(name.toLowerCase()) ||
          (partNumber && namedCodes.has(partNumber.toLowerCase()));
        if (covered || price == null) { dropped++; continue; }
        rows.push({ name, brand, part_number: partNumber || name, price });
        continue;
      }
      rows.push({ name, brand, part_number: partNumber, price });
    }
    // Dedupe: same name+brand+part number keeps the best row
    // (priced beats unpriced, then lowest price).
    const byKey = new Map();
    for (const r of rows) {
      const key = (r.name + '|' + r.brand + '|' + r.part_number).toLowerCase();
      const prev = byKey.get(key);
      if (!prev) { byKey.set(key, r); continue; }
      dropped++;
      const better = (prev.price == null && r.price != null) ||
        (prev.price != null && r.price != null && r.price < prev.price);
      if (better) byKey.set(key, r);
    }
    const parts = Array.from(byKey.values())
      .map((r, i) => ({ r, i }))
      .sort((a, b) => ((a.r.price == null) - (b.r.price == null)) || (a.i - b.i))
      .map((x) => x.r);
    return { parts, dropped };
  }
  function friendlyNotice(data) {
    const raw = (data && data.notice) || '';
    if (!raw) return '';
    if (/offline catalog/i.test(raw) || (data && data.source === 'offline-catalog')) {
      return 'Live RockAuto pricing is offline right now — vehicle and category lists still work, ' +
        'but parts and prices need the catalog service. You can add parts manually from Inventory.';
    }
    return raw;
  }
  function noticeBanner(data) {
    const text = friendlyNotice(data);
    if (!text) return null;
    return el('div', { className: 'rockauto-notice', id: 'rockauto-notice', role: 'status' },
      [el('strong', { textContent: 'ℹ ' }), el('span', { textContent: text })]);
  }
  function addNotice(container, data) {
    if (!container || container.querySelector('#rockauto-notice')) return;
    const banner = noticeBanner(data);
    if (banner) container.insertBefore(banner, container.firstChild);
  }
  function showEmpty(container, message, data) {
    container.innerHTML = '';
    const banner = noticeBanner(data);
    if (banner) container.appendChild(banner);
    container.appendChild(el('div', { className: 'rockauto-empty', id: 'rockauto-empty' },
      [el('p', { textContent: message || 'No results found.' })]));
  }
  function showLoading(container) {
    container.innerHTML = '';
    container.appendChild(el('div', { className: 'rockauto-loading', id: 'rockauto-loading' },
      [el('div', { className: 'rockauto-spinner' }), el('p', { textContent: 'Loading RockAuto data…' })]));
  }
  function showError(container, message) {
    container.innerHTML = '';
    container.appendChild(el('div', { className: 'rockauto-error', id: 'rockauto-error', role: 'alert' },
      [el('p', { textContent: '⚠ ' + message }),
       el('button', { textContent: 'Retry', id: 'rockauto-retry-btn', className: 'rockauto-retry-btn', type: 'button' })]));
  }
  function listView(container, heading, items, data) {
    container.innerHTML = '';
    addNotice(container, data);
    container.appendChild(el('h3', { textContent: heading }));
    container.appendChild(items);
  }
  function renderMakes(container, makes, data) {
    if (!makes || !makes.length) return showEmpty(container, 'No makes available right now. Check your connection, then reopen the RockAuto tab.', data);
    const ul = el('ul', { className: 'rockauto-makes-list', id: 'rockauto-makes-list' });
    for (const make of makes) {
      ul.appendChild(el('li', { className: 'rockauto-make-item', 'data-make': make },
        [el('button', { textContent: make, className: 'rockauto-make-btn', type: 'button',
          id: 'rockauto-make-' + make.toLowerCase().replace(/\s+/g, '-') })]));
    }
    listView(container, 'Vehicle Makes (' + makes.length + ')', ul, data);
  }
  function renderYears(container, data) {
    if (!data.years || !data.years.length) return showEmpty(container, 'No years for ' + data.make + '.', data);
    const grid = el('div', { className: 'rockauto-years-grid', id: 'rockauto-years-grid' });
    for (const y of data.years) {
      grid.appendChild(el('button', { textContent: String(y), className: 'rockauto-year-btn', type: 'button',
        'data-year': String(y), id: 'rockauto-year-' + y }));
    }
    listView(container, data.make + ' — Years (' + data.count + ')', grid, data);
  }
  function renderModels(container, data) {
    if (!data.models || !data.models.length) return showEmpty(container, 'No models for ' + data.make + ' ' + data.year + '.', data);
    const ul = el('ul', { className: 'rockauto-models-list', id: 'rockauto-models-list' });
    for (const m of data.models) {
      ul.appendChild(el('li', { className: 'rockauto-model-item' },
        [el('button', { textContent: m, className: 'rockauto-model-btn', type: 'button',
          'data-model': m, id: 'rockauto-model-' + m.toLowerCase().replace(/\s+/g, '-') })]));
    }
    listView(container, data.make + ' ' + data.year + ' — Models (' + data.count + ')', ul, data);
  }
  function renderEngines(container, data) {
    if (!data.engines || !data.engines.length) return showEmpty(container, 'No engines found for this model.', data);
    const ul = el('ul', { className: 'rockauto-engines-list', id: 'rockauto-engines-list' });
    for (const e of data.engines) {
      const name = e.description != null ? e.description : (e.engine != null ? e.engine : (e.name != null ? e.name : 'Unknown engine'));
      const carcode = e.carcode != null ? e.carcode : '';
      ul.appendChild(el('li', { className: 'rockauto-engine-item', 'data-carcode': carcode },
        [el('button', { textContent: name, className: 'rockauto-engine-btn', type: 'button', id: 'rockauto-engine-' + carcode })]));
    }
    listView(container, 'Engines (' + data.count + ')', ul, data);
  }
  function renderCategories(container, data) {
    if (!data.categories || !data.categories.length) return showEmpty(container, 'No part categories found.', data);
    const ul = el('ul', { className: 'rockauto-categories-list', id: 'rockauto-categories-list' });
    for (const c of data.categories) {
      const name = typeof c === 'string' ? c : (c.name != null ? c.name : (c.group_name != null ? c.group_name : 'Unknown'));
      const group = typeof c === 'string' ? c : (c.group_name != null ? c.group_name : (c.name != null ? c.name : 'unknown'));
      ul.appendChild(el('li', { className: 'rockauto-category-item', 'data-group-name': group },
        [el('button', { textContent: name, className: 'rockauto-category-btn', type: 'button',
          id: 'rockauto-category-' + String(group).toLowerCase().replace(/[^a-z0-9]+/g, '-') })]));
    }
    listView(container, 'Part Categories (' + data.count + ')', ul, data);
  }
  function renderParts(container, data) {
    const { parts, dropped } = cleanParts(data && data.parts);
    if (!parts.length) {
      return showEmpty(container,
        'No live parts for this selection. ' +
        (data && data.source === 'offline-catalog'
          ? 'Live pricing is offline — add the part manually from Inventory, or pick another category.'
          : 'Try another category, or add the part manually from Inventory.'),
        data);
    }
    const table = el('table', { className: 'rockauto-parts-table', id: 'rockauto-parts-table' });
    table.appendChild(el('thead', {}, [el('tr', {}, [
      el('th', { textContent: 'Part' }), el('th', { textContent: 'Number' }),
      el('th', { textContent: 'Brand' }), el('th', { textContent: 'Price' }),
      el('th', { textContent: '' })
    ])]));
    const tbody = el('tbody');
    for (const p of parts) {
      const nameCell = el('td', {}, [document.createTextNode(p.name)]);
      if (p.part_number) {
        // Number column is hidden on phones; keep it visible under the name.
        nameCell.appendChild(el('div', { className: 'rockauto-part-number', textContent: '#' + p.part_number }));
      }
      tbody.appendChild(el('tr', { className: 'rockauto-part-row' }, [
        nameCell,
        el('td', { textContent: p.part_number || '—' }),
        el('td', { textContent: p.brand || '—' }),
        p.price != null
          ? el('td', { textContent: '$' + p.price.toFixed(2), className: 'rockauto-price' })
          : el('td', { textContent: 'Price unavailable', className: 'rockauto-price-na' }),
        el('td', {}, [el('button', {
          textContent: 'Add', type: 'button', className: 'rockauto-add-btn',
          'data-name': p.name, 'data-part-number': p.part_number || '',
          'data-brand': p.brand || '', 'data-price': p.price != null ? p.price.toFixed(2) : '',
          'aria-label': 'Add ' + p.name + ' to inventory'
        })])
      ]));
    }
    table.appendChild(tbody);
    container.innerHTML = '';
    addNotice(container, data);
    container.appendChild(el('h3', { textContent: 'Parts (' + parts.length + ')' }));
    if (dropped > 0) {
      container.appendChild(el('p', { className: 'rockauto-cleaned-note',
        textContent: dropped + ' duplicate or incomplete listing' + (dropped === 1 ? '' : 's') + ' hidden.' }));
    }
    container.appendChild(table);
  }
  function renderSearchResults(container, data) {
    const { parts: results } = cleanParts((data.results || []).map((r) => ({
      name: r.name, brand: r.brand, part_number: r.part_number, price: r.price
    })));
    if (!results.length) return showEmpty(container, 'No results for "' + data.query + '".', data);
    const ul = el('ul', { className: 'rockauto-search-list', id: 'rockauto-search-results' });
    for (const r of results) {
      const bits = [r.brand, r.part_number ? '#' + r.part_number : '',
        r.price != null ? '$' + r.price.toFixed(2) : ''].filter(Boolean).join(' · ');
      ul.appendChild(el('li', { className: 'rockauto-search-item' }, [
        el('strong', { textContent: r.name }),
        bits ? el('span', { textContent: ' — ' + bits }) : null
      ]));
    }
    listView(container, 'Search: "' + data.query + '" (' + results.length + ')', ul, data);
  }
  return Object.freeze({
    el, showLoading, showError, showEmpty, renderNoticeBanner: noticeBanner, addNotice,
    renderMakes, renderYears, renderModels, renderEngines, renderCategories,
    renderParts, renderSearchResults, cleanParts, cleanName
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RockAutoUI;
