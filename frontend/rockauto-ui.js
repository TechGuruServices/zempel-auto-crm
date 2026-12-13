/* RockAutoUI v3.7.15 — renderers for the RockAuto catalog flow.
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
    if (!data.parts || !data.parts.length) {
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
    for (const p of data.parts) {
      const num = parseFloat(String(p.price).replace(/[^0-9.]/g,''));
      const price = isFinite(num) && num > 0 ? '$' + num.toFixed(2) : (p.price != null && p.price !== '' ? p.price : '—');
      tbody.appendChild(el('tr', { className: 'rockauto-part-row' }, [
        el('td', { textContent: p.name || 'Unknown' }),
        el('td', { textContent: p.part_number || '—' }),
        el('td', { textContent: p.brand || '—' }),
        el('td', { textContent: String(price), className: 'rockauto-price' }),
        el('td', {}, [el('button', {
          textContent: 'Add', type: 'button', className: 'rockauto-add-btn',
          'data-name': p.name || '', 'data-part-number': p.part_number || '',
          'data-brand': p.brand || '', 'data-price': String(p.price != null ? p.price : ''),
          'aria-label': 'Add ' + (p.name || 'part') + ' to inventory'
        })])
      ]));
    }
    table.appendChild(tbody);
    listView(container, 'Parts (' + data.count + ')', table, data);
  }
  function renderSearchResults(container, data) {
    const results = data.results || [];
    if (!results.length) return showEmpty(container, 'No results for "' + data.query + '".', data);
    const ul = el('ul', { className: 'rockauto-search-list', id: 'rockauto-search-results' });
    for (const r of results) {
      ul.appendChild(el('li', { className: 'rockauto-search-item' }, [
        el('strong', { textContent: r.name || 'Unknown' }),
        r.description ? el('span', { textContent: ' — ' + r.description }) : null
      ]));
    }
    listView(container, 'Search: "' + data.query + '" (' + data.count + ')', ul, data);
  }
  return Object.freeze({
    el, showLoading, showError, showEmpty, renderNoticeBanner: noticeBanner, addNotice,
    renderMakes, renderYears, renderModels, renderEngines, renderCategories,
    renderParts, renderSearchResults
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RockAutoUI;
