function _invGenId() {
  return "INV" + Date.now() + "-" + Math.random().toString(36).substr(2, 6);
}
function _invNextNumber(e) {
  const t = (e.invoices || [])
      .map((e) => parseInt(String(e.number || "").replace("INV-", ""), 10))
      .filter((e) => !isNaN(e)),
    n = (t.length ? Math.max(...t) : 1e3) + 1;
  return "INV-" + String(n);
}
function _invEsc(e) {
  return null == e
    ? ""
    : String(e)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
function escId(e) {
  return String(null == e ? "" : e)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
function _invLaborItems(e) {
  if (Array.isArray(e.laborItems)) return e.laborItems;
  const t = Number(e.laborHours) || 0;
  return t > 0
    ? [{ description: "Labor", hours: t, rate: Number(e.laborRate) || 0 }]
    : [];
}
function _invTotals(e) {
  const t = (e.lineItems || []).reduce(
      (e, t) => e + (Number(t.qty) || 0) * (Number(t.unitPrice) || 0),
      0,
    ),
    n = _invLaborItems(e).reduce(
      (e, t) => e + (Number(t.hours) || 0) * (Number(t.rate) || 0),
      0,
    ),
    i = t + n,
    o = Math.max(0, i - (Number(e.discount) || 0));
  // Montana has 0% sales tax (v3.7.27): stored taxRate is preserved
  // on old records for compatibility but never added or displayed.
  return { subtotal: t, laborTotal: n, preTax: i, tax: 0, total: o };
}
function _invMoney(e) {
  return (Number(e) || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function _invNum(e) {
  const t = Number(e) || 0;
  return Number.isInteger(t) ? String(t) : String(Math.round(100 * t) / 100);
}
function _invSplitAddress(e) {
  const t = String(e || "").trim();
  if (!t) return ["", ""];
  const n = t.indexOf(",");
  return n < 0 ? [t, ""] : [t.slice(0, n).trim(), t.slice(n + 1).trim()];
}
function _invStatusBadge(e) {
  const t = {
    draft: "bg-slate-500/20 text-slate-300",
    sent: "bg-blue-400/20 text-blue-400",
    paid: "bg-green-400/20 text-green-400",
    overdue: "bg-red-400/20 text-red-400",
    void: "bg-slate-600/20 text-slate-500",
  };
  return `<span class="badge ${t[e] || t.draft}">${(e || "draft").charAt(0).toUpperCase() + (e || "draft").slice(1)}</span>`;
}
/* Invoice dates (v3.7.27): invoiceDate = date received/issued,
   dueDate, paidAt = date paid. Stored as local YYYY-MM-DD so the
   calendar day never shifts across timezones; legacy paidAt ISO
   timestamps are read as their local calendar day. */
function _invDateOnly(e) {
  if (!e) return "";
  const str = String(e).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && (str.length === 10 || str[10] === " " )) {
    const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3]
      ? m[1] + "-" + m[2] + "-" + m[3]
      : "";
  }
  const d = new Date(str);
  if (isNaN(d)) return "";
  const pad = (v) => String(v).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function _invToday() {
  const d = new Date();
  const pad = (v) => String(v).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function _invAddDays(dateOnly, days) {
  const base = _invDateOnly(dateOnly) || _invToday();
  const parts = base.split("-").map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12);
  d.setDate(d.getDate() + (Number(days) || 0));
  const pad = (v) => String(v).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
function _invFmtDate(e, long) {
  const only = _invDateOnly(e);
  if (!only) return "—";
  const parts = only.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString(
    "en-US",
    long ? { year: "numeric", month: "long", day: "numeric" } : undefined,
  );
}
/* ---- Payment method (v3.7.27) ----
   Stored as invoice.paymentMethod (string) + invoice.paidAt (YYYY-MM-DD).
   Backend stores invoices as passthrough JSONB, so the field syncs
   without a schema change. Empty string = not recorded. */
const INV_PAYMENT_GROUPS = [
  { label: "Cash", options: ["Cash"] },
  { label: "Cards", options: ["Visa", "Mastercard", "American Express", "Discover"] },
  { label: "Apps & other", options: ["Cash App", "Venmo", "PayPal", "Zelle", "Check", "Other"] },
];
const INV_PAYMENT_METHODS = INV_PAYMENT_GROUPS.flatMap((g) => g.options);
function _invPaymentLabel(e) {
  const m = e && typeof e === "object" ? e.paymentMethod : e;
  return INV_PAYMENT_METHODS.includes(m) ? m : "";
}
function _invPaymentOptionsHtml(selected) {
  return (
    `<option value="">Select payment method…</option>` +
    INV_PAYMENT_GROUPS.map(
      (g) =>
        `<optgroup label="${g.label}">` +
        g.options
          .map(
            (m) =>
              `<option value="${m}" ${selected === m ? "selected" : ""}>${m}</option>`,
          )
          .join("") +
        `</optgroup>`,
    ).join("")
  );
}
let _invPayPicker = null;
function _invOpenPaymentPicker(opts) {
  _invClosePaymentPicker(true);
  _invPayPicker = opts || {};
  const wrap = document.createElement("div");
  wrap.id = "invPayOverlay";
  wrap.className = "inv-blank-overlay inv-pay-overlay";
  wrap.innerHTML = `
    <div class="inv-blank-sheet inv-pay-sheet" role="dialog" aria-modal="true" aria-labelledby="invPayTitle">
      <div class="inv-blank-head">
        <div>
          <h3 id="invPayTitle" class="inv-blank-title">${_invEsc(_invPayPicker.title || "How was this paid?")}</h3>
          <p class="inv-blank-sub">${_invEsc(_invPayPicker.sub || "Pick the payment method to close out this invoice as Paid.")}</p>
        </div>
        <button type="button" class="inv-close-btn" aria-label="Cancel" onclick="_invCancelPaymentPicker()"><span aria-hidden="true">&times;</span></button>
      </div>
      <div class="inv-field">
        <label class="inv-label" for="inv_pay_method">Payment method</label>
        <select id="inv_pay_method" class="glass-input inv-input inv-pay-select">${_invPaymentOptionsHtml(_invPayPicker.initial || "")}</select>
        <p class="inv-hint" id="invPayHint">Cash, card, Cash App, Venmo, PayPal, Zelle, check or other.</p>
      </div>
      <div class="inv-field inv-pay-date-field">
        <label class="inv-label" for="inv_pay_date">Paid date</label>
        <input id="inv_pay_date" type="date" value="${_invEsc(_invDateOnly(_invPayPicker.initialPaidDate) || _invToday())}" class="glass-input inv-input">
        <p class="inv-hint">Defaults to today — change it if they paid on another day, or clear it to leave the paid date not recorded.</p>
      </div>
      <div class="inv-pay-actions">
        <button type="button" class="glass-input inv-action-btn inv-pay-cancel" onclick="_invCancelPaymentPicker()">Cancel</button>
        <button type="button" class="btn-primary inv-action-btn inv-pay-confirm" onclick="_invConfirmPaymentPicker()"><i class="ph-bold ph-check-circle"></i> ${_invEsc(_invPayPicker.confirmLabel || "Mark paid")}</button>
      </div>
    </div>`;
  wrap.addEventListener("click", (ev) => {
    if (ev.target === wrap) _invCancelPaymentPicker();
  });
  document.body.appendChild(wrap);
  const sel = document.getElementById("inv_pay_method");
  if (sel) sel.focus();
}
function _invClosePaymentPicker(silent) {
  const el = document.getElementById("invPayOverlay");
  if (el) el.remove();
  if (!silent) _invPayPicker = null;
}
function _invCancelPaymentPicker() {
  const cb = _invPayPicker && _invPayPicker.onCancel;
  _invClosePaymentPicker();
  if (cb) cb();
}
function _invConfirmPaymentPicker() {
  const sel = document.getElementById("inv_pay_method");
  const method = sel ? sel.value : "";
  if (!INV_PAYMENT_METHODS.includes(method)) {
    const hint = document.getElementById("invPayHint");
    if (hint) {
      hint.textContent = "Choose a payment method first — Cash, a card, or an app like Cash App, Venmo, PayPal or Zelle.";
      hint.classList.add("inv-pay-hint-error");
    }
    if (sel) sel.focus();
    return;
  }
  const dateEl = document.getElementById("inv_pay_date");
  const paidDate = dateEl ? _invDateOnly(dateEl.value) : _invToday();
  const cb = _invPayPicker && _invPayPicker.onConfirm;
  _invClosePaymentPicker();
  if (cb) cb(method, paidDate || null);
}
/* Close-out used by list, detail and dashboard-style quick actions. */
function markInvoicePaid(id) {
  const db = getDB();
  const inv = (db.invoices || []).find((e) => e.id === id);
  if (!inv) return;
  const alreadyPaid = inv.status === "paid";
  _invOpenPaymentPicker({
    title: alreadyPaid
      ? inv.paymentMethod
        ? "Change payment method"
        : "Add payment method"
      : "Close out " + (inv.number || "invoice"),
    sub: alreadyPaid
      ? "Record how " + (inv.number || "this invoice") + " was paid."
      : "Pick how " + (inv.number || "this invoice") + " was paid to mark it Paid.",
    initial: _invPaymentLabel(inv),
    initialPaidDate: _invDateOnly(inv.paidAt) || _invToday(),
    confirmLabel: alreadyPaid ? "Save payment method" : "Mark paid",
    onConfirm: (method, paidDate) => {
      const n = getDB();
      const i = n.invoices.find((e) => e.id === id);
      if (!i) return;
      const wasPaid = i.status === "paid";
      i.status = "paid";
      i.paymentMethod = method;
      i.paidAt = paidDate || null;
      i.updatedAt = new Date().toISOString();
      n.auditLogs = n.auditLogs || [];
      n.auditLogs.unshift({
        id: "LOG" + Date.now(),
        timestamp: new Date().toISOString(),
        action: wasPaid ? "INVOICE_PAYMENT_METHOD" : "INVOICE_STATUS_CHANGED",
        detail: wasPaid
          ? `${i.number} payment method set to ${method}${paidDate ? " on " + paidDate : ""}`
          : `${i.number} marked paid via ${method}${paidDate ? " on " + paidDate : ""}`,
        user: "Admin",
      });
      saveDB(n);
      showToast(`${i.number} paid via ${method}`, "success");
      if (typeof currentView !== "undefined" && currentView === "dashboard") {
        renderView();
      } else {
        if (typeof currentView !== "undefined" && currentView === "invoices")
          renderView();
        openInvoiceDetail(id);
      }
    },
  });
}
function sanitizeInvoices(e) {
  e.invoices
    ? e.invoices.forEach((e) => {
        ((e.laborHours = Number(e.laborHours) || 0),
          (e.laborRate = Number(e.laborRate) || 0),
          (e.discount = Number(e.discount) || 0),
          (e.taxRate = Number(e.taxRate) || 0),
          (e.paymentMethod = _invPaymentLabel(e)),
          (e.invoiceDate = _invDateOnly(e.invoiceDate) || e.invoiceDate || ""),
          (e.dueDate = _invDateOnly(e.dueDate) || e.dueDate || ""),
          (e.paidAt = _invDateOnly(e.paidAt) || null),
          Array.isArray(e.laborItems)
            ? e.laborItems.forEach((e) => {
                ((e.description = e.description || ""),
                  (e.hours = Number(e.hours) || 0),
                  (e.rate = Number(e.rate) || 0));
              })
            : (e.laborItems =
                e.laborHours > 0
                  ? [
                      {
                        description: "Labor",
                        hours: e.laborHours,
                        rate: e.laborRate,
                      },
                    ]
                  : []),
          e.lineItems &&
            e.lineItems.forEach((e) => {
              ((e.qty = Number(e.qty) || 0),
                (e.unitPrice = Number(e.unitPrice) || 0));
            }));
      })
    : (e.invoices = []);
}
function renderInvoices(e) {
  const t = getDB().invoices || [],
    n = ("undefined" != typeof searchQuery ? searchQuery : "").toLowerCase(),
    i = n
      ? t.filter(
          (e) =>
            (e.customerName || "").toLowerCase().includes(n) ||
            (e.number || "").toLowerCase().includes(n),
        )
      : t,
    o = (void 0 !== _invActiveFilter && _invActiveFilter) || "all",
    s = "all" === o ? i : i.filter((e) => e.status === o),
    a = t.reduce((e, t) => e + _invTotals(t).total, 0),
    l = t.filter((e) => "paid" === e.status).length,
    r = t.filter(
      (e) =>
        "paid" !== e.status &&
        "void" !== e.status &&
        _invDateOnly(e.dueDate) &&
        _invDateOnly(e.dueDate) < _invToday(),
    ).length;
  e.innerHTML = `\n    <div class="animate-slide-in">\n      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">\n        <div>\n          <h2 class="text-2xl font-bold text-white">Invoices</h2>\n          <p class="text-sm text-slate-400">${t.length} total &middot; create, print, email, or text invoices to clients</p>\n        </div>\n        <div class="inv-list-actions">\n          <button onclick="printBlankInvoice()" class="glass-input inv-list-btn text-slate-200"><i class="ph-bold ph-printer"></i> Print blank invoice</button>\n          <button onclick="openInvoiceEditor(null)" class="btn-primary inv-list-btn text-white"><i class="ph-bold ph-plus"></i> New Invoice</button>\n        </div>\n      </div>\n\n      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">\n        <div class="glass-card rounded-xl p-4">\n          <p class="text-xs text-slate-400">Total Invoices</p>\n          <p class="text-xl font-bold text-blue-400">${t.length}</p>\n        </div>\n        <div class="glass-card rounded-xl p-4">\n          <p class="text-xs text-slate-400">Total Value</p>\n          <p class="text-xl font-bold text-green-400">$${a.toFixed(2)}</p>\n        </div>\n        <div class="glass-card rounded-xl p-4">\n          <p class="text-xs text-slate-400">Paid</p>\n          <p class="text-xl font-bold text-green-400">${l}</p>\n        </div>\n        <div class="glass-card rounded-xl p-4">\n          <p class="text-xs text-slate-400">Overdue</p>\n          <p class="text-xl font-bold text-red-400">${r}</p>\n        </div>\n      </div>\n\n      <div class="seg mb-4" role="group" aria-label="Filter invoices by status">\n        ${["all", "draft", "sent", "paid", "overdue", "void"].map((e) => `\n          <button onclick="_invSetFilter('${e}')" class="seg-btn${o === e ? " active" : ""}" aria-pressed="${o === e}">${e}</button>\n        `).join("")}\n      </div>\n\n      <div class="space-y-3">\n        ${
    0 === s.length
      ? '<p class="text-center text-slate-500 py-12">No invoices' +
        ("all" !== o
          ? " with status: " + o
          : " yet — create your first one above") +
        "</p>"
      : s
          .slice()
          .reverse()
          .map((e) => {
            const { total: t } = _invTotals(e);
            return `\n            <div class="glass-card rounded-xl p-4 cursor-pointer hover:border-blue-500/30 transition-all" onclick="openInvoiceDetail('${escId(e.id)}')">\n              <div class="flex items-center justify-between mb-2">\n                <div class="flex items-center gap-3">\n                  <span class="text-xs font-mono text-blue-400">${e.number}</span>\n                  ${_invStatusBadge(e.status)}\n                </div>\n                <span class="text-xs text-slate-500">Received ${_invFmtDate(e.invoiceDate)} &middot; due ${_invFmtDate(e.dueDate)}</span>\n              </div>\n              <div class="flex items-center justify-between">\n                <div>\n                  <p class="text-sm font-medium text-white">${_invEsc(e.customerName) || "Unnamed customer"}</p>\n                  <p class="text-xs text-slate-400">${_invEsc(e.vehicleInfo)}</p>\n                </div>\n                <p class="text-lg font-bold text-green-400">$${t.toFixed(2)}</p>\n              </div>\n              ${"paid" === e.status ? `<p class="text-xs mt-2 ${e.paymentMethod ? "text-green-400" : "text-slate-500"}"><i class="ph-bold ph-check-circle"></i> Paid${e.paymentMethod ? " via " + _invEsc(e.paymentMethod) : " · payment method not recorded"}${_invDateOnly(e.paidAt) ? " · " + _invFmtDate(e.paidAt) : " · paid date not recorded"}</p>` : "void" !== e.status ? `<div class="flex justify-end mt-3"><button type="button" class="btn-primary inv-mark-paid-btn" onclick="event.stopPropagation();markInvoicePaid('${escId(e.id)}')"><i class="ph-bold ph-check-circle"></i> Mark paid</button></div>` : ""}\n            </div>\n          `;
          })
          .join("")
  }\n      </div>\n    </div>\n  `;
}
let _invActiveFilter = "all";
function _invSetFilter(e) {
  ((_invActiveFilter = e),
    renderInvoices(document.getElementById("mainContent")));
}
function openInvoiceDetail(e) {
  const t = getDB().invoices.find((t) => t.id === e);
  if (!t) return;
  const {
      subtotal: n,
      laborTotal: i,
      preTax: o,
      tax: s,
      total: a,
    } = _invTotals(t),
    l = _invLaborItems(t),
    r = document.getElementById("modalContainer"),
    c = document.getElementById("modalContent");
  (r.classList.remove("hidden"),
    c.classList.add("inv-modal-opaque"),
    (c.innerHTML = `\n    <div class="inv-detail p-6 overflow-y-auto max-h-[85vh]">\n      <div class="flex items-center justify-between mb-5">\n        <div>\n          <h3 class="text-lg font-bold text-white">${t.number}</h3>\n          <p class="text-sm text-slate-400">Received ${_invFmtDate(t.invoiceDate)} ${_invStatusBadge(t.status)}</p>\n        </div>\n        <button onclick="closeModal()" class="p-2 text-slate-400 hover:text-white"><i class="ph ph-x text-xl"></i></button>\n      </div>\n\n      <div class="glass-card rounded-lg p-3 mb-4">\n        <p class="text-xs text-slate-400 mb-1">Bill To</p>\n        <p class="text-sm text-white font-medium">${_invEsc(t.customerName) || "Unnamed customer"}</p>\n        <p class="text-xs text-slate-400">${_invEsc(t.customerEmail)} ${t.customerPhone ? "&middot; " + _invEsc(t.customerPhone) : ""}</p>\n        <p class="text-xs text-slate-400">${_invEsc(t.customerAddress)}${t.customerCityStateZip ? ", " + _invEsc(t.customerCityStateZip) : ""}</p>\n        ${t.vehicleInfo ? `<p class="text-xs text-blue-400 mt-1">${_invEsc(t.vehicleInfo)}</p>` : ""}\n      </div>\n\n      <div class="glass-card rounded-lg p-3 mb-4">
        <div class="flex items-center justify-between gap-3 mb-2">
          <p class="text-xs text-slate-400">Invoice dates</p>
          <button type="button" class="glass-input inv-pay-change-btn" onclick="openInvoiceEditor('${escId(t.id)}')">Edit dates</button>
        </div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div><p class="text-[11px] text-slate-500">Received</p><p class="text-sm font-semibold text-white">${_invFmtDate(t.invoiceDate)}</p></div>
          <div><p class="text-[11px] text-slate-500">Due</p><p class="text-sm font-semibold text-white">${_invFmtDate(t.dueDate)}</p></div>
          <div><p class="text-[11px] text-slate-500">Paid</p><p class="text-sm font-semibold ${"paid" === t.status ? "text-green-400" : "text-slate-500"}">${"paid" === t.status ? (_invDateOnly(t.paidAt) ? _invFmtDate(t.paidAt) : "Not recorded") : "—"}</p></div>
        </div>
      </div>

      <p class="text-[11px] font-bold tracking-wider text-slate-400 mb-2">PARTS</p>\n      <div class="space-y-2 mb-2">\n        ${(t.lineItems || []).length ? (t.lineItems || []).map((e) => `\n          <div class="glass-card rounded-lg p-3 flex items-center justify-between">\n            <div>\n              <p class="text-sm text-white">${_invEsc(e.description) || "Item"}</p>\n              ${e.partNumber ? `<p class="text-xs text-slate-500 font-mono">${_invEsc(e.partNumber)}</p>` : ""}\n            </div>\n            <div class="text-right">\n              <p class="text-xs text-slate-400">${e.qty} &times; $${Number(e.unitPrice).toFixed(2)}</p>\n              <p class="text-sm font-bold text-white">$${(e.qty * e.unitPrice).toFixed(2)}</p>\n            </div>\n          </div>\n        `).join("") : '<p class="text-sm text-slate-500 px-1 py-2">No parts added yet — edit to add them anytime.</p>'}\n      </div>\n      <div class="flex justify-between px-3 mb-4"><span class="text-xs text-slate-400">Total Products</span><span class="text-sm text-white">$${n.toFixed(2)}</span></div>\n\n      ${l.length ? `\n      <p class="text-[11px] font-bold tracking-wider text-slate-400 mb-2">LABOR</p>\n      <div class="space-y-2 mb-2">\n        ${l.map((e) => `\n          <div class="glass-card rounded-lg p-3 flex items-center justify-between">\n            <p class="text-sm text-white">${_invEsc(e.description) || "Labor"}</p>\n            <div class="text-right">\n              <p class="text-xs text-slate-400">${_invNum(e.hours)}h &times; $${Number(e.rate).toFixed(2)}/hr</p>\n              <p class="text-sm font-bold text-white">$${((Number(e.hours) || 0) * (Number(e.rate) || 0)).toFixed(2)}</p>\n            </div>\n          </div>\n        `).join("")}\n      </div>\n      <div class="flex justify-between px-3 mb-4"><span class="text-xs text-slate-400">Total Labor</span><span class="text-sm text-white">$${i.toFixed(2)}</span></div>` : ""}\n\n      <div class="glass-card rounded-lg p-4 space-y-2 mb-5">\n        <div class="flex justify-between"><span class="text-sm text-slate-400">Subtotal</span><span class="text-sm text-white">$${o.toFixed(2)}</span></div>\n        ${t.discount > 0 ? `<div class="flex justify-between"><span class="text-sm text-slate-400">Discount</span><span class="text-sm text-red-400">-$${Number(t.discount).toFixed(2)}</span></div>` : ""}\n        <div class="border-t border-slate-700 pt-2 flex justify-between"><span class="text-lg font-bold text-white">Total</span><span class="text-xl font-bold text-green-400">$${a.toFixed(2)}</span></div>\n        ${"paid" === t.status ? `<div class="flex justify-between items-center gap-3 pt-1"><span class="text-sm text-slate-400">Payment method</span><span class="flex items-center gap-2"><strong class="text-sm ${t.paymentMethod ? "text-green-400" : "text-slate-500"}">${t.paymentMethod ? _invEsc(t.paymentMethod) : "Not recorded"}${_invDateOnly(t.paidAt) ? " · " + _invFmtDate(t.paidAt) : ""}</strong><button type="button" class="glass-input inv-pay-change-btn" onclick="markInvoicePaid('${escId(t.id)}')">${t.paymentMethod ? "Change" : "Add"}</button></span></div>` : ""}\n      </div>\n\n      ${"paid" !== t.status && "void" !== t.status ? `<button onclick="markInvoicePaid('${escId(t.id)}')" class="btn-primary w-full py-3 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 mb-2"><i class="ph-bold ph-check-circle"></i> Mark paid — close out</button>` : ""}\n\n      <button id="invShareBtn-${escId(t.id)}" onclick="shareInvoiceRecord('${escId(t.id)}')" class="btn-primary w-full py-2.5 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 mb-2">\n        <i class="ph-bold ph-share-network"></i> Share Invoice\n      </button>\n      <div class="grid grid-cols-2 gap-2 mb-2">\n        <button onclick="generateInvoicePDF('${escId(t.id)}', false)" class="glass-input py-2.5 rounded-lg text-sm text-slate-200 flex items-center justify-center gap-2"><i class="ph-bold ph-download"></i> Download PDF</button>\n        <button onclick="generateInvoicePDF('${escId(t.id)}', true)" class="glass-input py-2.5 rounded-lg text-sm text-slate-200 flex items-center justify-center gap-2"><i class="ph-bold ph-printer"></i> Print</button>\n        <button onclick="emailInvoiceRecord('${escId(t.id)}')" class="glass-input py-2.5 rounded-lg text-sm text-slate-200 flex items-center justify-center gap-2"><i class="ph-bold ph-envelope"></i> Email</button>\n        <button onclick="smsInvoiceRecord('${escId(t.id)}')" class="glass-input py-2.5 rounded-lg text-sm text-slate-200 flex items-center justify-center gap-2"><i class="ph-bold ph-chat-circle-text"></i> Text</button>\n      </div>\n      <div class="flex gap-2">\n        <button onclick="openInvoiceEditor('${escId(t.id)}')" class="btn-primary flex-1 py-2.5 rounded-lg text-sm font-semibold text-white">\n          <i class="ph-bold ph-pencil-simple"></i> Edit\n        </button>\n        <select aria-label="Invoice status" onchange="updateInvoiceStatus('${escId(t.id)}', this.value, this)" class="glass-input px-3 py-2.5 rounded-lg text-sm text-white">\n          ${["draft", "sent", "paid", "overdue", "void"].map((e) => `<option value="${e}" ${t.status === e ? "selected" : ""}>${e.charAt(0).toUpperCase() + e.slice(1)}</option>`).join("")}\n        </select>\n        <button onclick="deleteInvoiceRecord('${escId(t.id)}')" class="btn-danger px-4 py-2.5 rounded-lg text-sm font-semibold text-white">\n          <i class="ph-bold ph-trash"></i>\n        </button>\n      </div>\n    </div>\n  `));
}
function updateInvoiceStatus(e, t, el) {
  const n0 = getDB(),
    i0 = n0.invoices.find((x) => x.id === e);
  if (!i0) return;
  if ("paid" === t && "paid" !== i0.status) {
    const prev = i0.status || "draft";
    _invOpenPaymentPicker({
      title: "Close out " + (i0.number || "invoice"),
      sub: "Pick how " + (i0.number || "this invoice") + " was paid to mark it Paid.",
      initial: _invPaymentLabel(i0),
      initialPaidDate: _invDateOnly(i0.paidAt) || _invToday(),
      confirmLabel: "Mark paid",
      onCancel: () => {
        if (el) el.value = prev;
      },
      onConfirm: (method, paidDate) => {
        const n = getDB(),
          i = n.invoices.find((x) => x.id === e);
        if (!i) return;
        i.status = "paid";
        i.paymentMethod = method;
        i.paidAt = paidDate || null;
        i.updatedAt = new Date().toISOString();
        n.auditLogs = n.auditLogs || [];
        n.auditLogs.unshift({
          id: "LOG" + Date.now(),
          timestamp: new Date().toISOString(),
          action: "INVOICE_STATUS_CHANGED",
          detail: `${i.number} marked paid via ${method}`,
          user: "Admin",
        });
        saveDB(n);
        showToast(`${i.number} paid via ${method}`, "success");
        if (typeof currentView !== "undefined" && currentView === "invoices")
          renderView();
        openInvoiceDetail(e);
      },
    });
    return;
  }
  const n = getDB(),
    i = n.invoices.find((t) => t.id === e);
  i &&
    ((i.status = t),
    (i.updatedAt = new Date().toISOString()),
    n.auditLogs.unshift({
      id: "LOG" + Date.now(),
      timestamp: new Date().toISOString(),
      action: "INVOICE_STATUS_CHANGED",
      detail: `${i.number} marked ${t}`,
      user: "Admin",
    }),
    saveDB(n),
    showToast(`${i.number} marked ${t}`, "success"),
    openInvoiceDetail(e));
}
function deleteInvoiceRecord(e) {
  if (!confirm("Delete this invoice? This cannot be undone.")) return;
  const t = getDB(),
    n = t.invoices.find((t) => t.id === e);
  ((t.invoices = t.invoices.filter((t) => t.id !== e)),
    n &&
      t.auditLogs.unshift({
        id: "LOG" + Date.now(),
        timestamp: new Date().toISOString(),
        action: "INVOICE_DELETED",
        detail: `${n.number} deleted`,
        user: "Admin",
      }),
    saveDB(t),
    closeModal(),
    showToast("Invoice deleted", "info"),
    "undefined" != typeof currentView &&
      "invoices" === currentView &&
      renderView());
}
let _invRowSeq = 0;
function _invRowId(prefix) {
  _invRowSeq += 1;
  return prefix + "-" + Date.now().toString(36) + "-" + _invRowSeq;
}
function _invField(label, controlHtml, hint) {
  return `<div class="inv-field"><label class="inv-label" for="${controlHtml.match(/id="([^"]+)"/)[1]}">${label}</label>${controlHtml}${hint ? `<p class="inv-hint">${hint}</p>` : ""}</div>`;
}
function openInvoiceEditor(e) {
  const t = getDB(),
    n = getAppSettings(),
    i = e ? t.invoices.find((t) => t.id === e) : null,
    o = i || {
      id: null,
      customerId: null,
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      customerAddress: "",
      customerCityStateZip: "",
      vehicleInfo: "",
      poNumber: "",
      invoiceDate: _invToday(),
      dueDate: _invAddDays(_invToday(), Number(n.invoiceDueDays) || 30),
      status: "draft",
      paymentMethod: "",
      paidAt: null,
      lineItems: [{ description: "", partNumber: "", qty: 1, unitPrice: "" }],
      laborItems: [
        { description: "", hours: "", rate: n.defaultLaborRate || 95 },
      ],
      taxRate: 0,
      discount: 0,
      notes: n.invoiceNotes || "Thank you for your business!",
      terms: n.invoiceTerms || "Payment due within 30 days of invoice date.",
    },
    s = i ? _invLaborItems(i) : o.laborItems,
    a = document.getElementById("modalContainer"),
    l = document.getElementById("modalContent");
  a.classList.remove("hidden");
  l.classList.add("inv-modal-opaque");
  const r = t.customers
    .map(
      (e) =>
        `<option value="${_invEsc(e.id)}" ${o.customerId === e.id ? "selected" : ""}>${_invEsc(e.name)}</option>`,
    )
    .join("");
  const partRows =
    o.lineItems && o.lineItems.length
      ? o.lineItems
      : [{ description: "", partNumber: "", qty: 1, unitPrice: "" }];
  const laborRows =
    s && s.length
      ? s
      : [{ description: "", hours: "", rate: n.defaultLaborRate || 95 }];
  const showDraftBtn = !i || o.status === "draft" || o.status === "sent";
  l.innerHTML = `
    <div class="inv-editor">
      <div class="inv-editor-head">
        <div>
          <h3 class="text-lg font-bold text-white">${i ? "Edit " + _invEsc(i.number) : "New Invoice"}</h3>
          <p class="inv-editor-sub">Mechanic shop invoice — every field is optional.</p>
        </div>
        <button type="button" onclick="closeModal()" aria-label="Close invoice form" class="inv-close-btn"><span aria-hidden="true">&times;</span></button>
      </div>
      <form id="invoiceForm" novalidate onsubmit="saveInvoiceForm(event, '${o.id || ""}')" class="inv-form">
        <div class="inv-form-scroll">
          <p class="inv-save-note"><strong>Save anytime.</strong> Fill in what you have now and finish the rest later — nothing has to be completed to save.</p>
          ${_invField(
            'Link to existing customer <span class="inv-optional">(optional)</span>',
            `<select id="inv_customerId" onchange="_invFillFromCustomer(this.value)" class="glass-input inv-input"><option value="">Custom / one-off — type details below</option>${r}</select>`,
            "Picking a customer auto-fills their contact info and vehicle. You can still change anything after.",
          )}
          <div class="inv-grid inv-grid-2">
            ${_invField("Customer name", `<input id="inv_customerName" autocomplete="name" placeholder="e.g. Jane Smith" value="${_invEsc(o.customerName)}" class="glass-input inv-input">`)}
            ${_invField("Email", `<input id="inv_customerEmail" type="text" inputmode="email" autocomplete="email" placeholder="name@example.com" value="${_invEsc(o.customerEmail)}" class="glass-input inv-input">`)}
            ${_invField("Phone", `<input id="inv_customerPhone" type="tel" autocomplete="tel" placeholder="(406) 555-0123" value="${_invEsc(o.customerPhone)}" class="glass-input inv-input">`)}
            ${_invField("Vehicle", `<input id="inv_vehicleInfo" placeholder="Year make model engine — e.g. 2010 Honda Pilot 3.5L V6" value="${_invEsc(o.vehicleInfo)}" class="glass-input inv-input">`)}
            ${_invField("Street address", `<input id="inv_customerAddress" autocomplete="street-address" placeholder="Street address" value="${_invEsc(o.customerAddress)}" class="glass-input inv-input">`)}
            ${_invField("City, State, ZIP", `<input id="inv_customerCSZ" placeholder="City, ST ZIP" value="${_invEsc(o.customerCityStateZip)}" class="glass-input inv-input">`)}
          </div>
          <div class="inv-grid inv-grid-3">
            ${_invField(
              "Status",
              `<select id="inv_status" onchange="_invEditorStatusChanged(this)" class="glass-input inv-input">${["draft", "sent", "paid", "overdue", "void"].map((e) => `<option value="${e}" ${o.status === e ? "selected" : ""}>${e.charAt(0).toUpperCase() + e.slice(1)}</option>`).join("")}</select>`,
            )}
            ${_invField("Invoice received date", `<input id="inv_invoiceDate" type="date" value="${_invEsc(_invDateOnly(o.invoiceDate))}" class="glass-input inv-input">`, "Date the invoice was received / issued.")}
            ${_invField("Due date", `<input id="inv_dueDate" type="date" value="${_invEsc(_invDateOnly(o.dueDate))}" class="glass-input inv-input">`)}
          </div>
          <div class="inv-pay-field-wrap${o.status === "paid" ? " is-paid" : ""}" id="invPayFieldWrap">
            ${_invField(
              "Payment method",
              `<select id="inv_paymentMethod" onchange="_invSyncPaidDateField()" class="glass-input inv-input">${_invPaymentOptionsHtml(_invPaymentLabel(o))}</select>`,
              "How they paid — Cash, Visa, Mastercard, Amex, Discover, Cash App, Venmo, PayPal, Zelle, check or other. Needed to close out as Paid; optional for drafts.",
            )}
            ${_invField(
              "Paid date",
              `<input id="inv_paidDate" type="date" value="${_invEsc(_invDateOnly(o.paidAt))}" class="glass-input inv-input">`,
              "Date payment was received. Clear it to leave the paid date not recorded.",
            )}
          </div>

          <section class="inv-section" aria-labelledby="invPartsHeading">
            <div class="inv-section-head">
              <div>
                <h4 id="invPartsHeading" class="inv-section-title">Parts</h4>
                <p class="inv-hint">Type a description or part # to search inventory, or just type it in.</p>
              </div>
              <button type="button" onclick="_invAddLine()" class="inv-add-btn"><i class="ph-bold ph-plus"></i> Add part</button>
            </div>
            <div id="invLineItems" class="inv-rows">
              ${partRows.map((e) => _invLineRowHtml(e)).join("")}
            </div>
          </section>

          <section class="inv-section" aria-labelledby="invLaborHeading">
            <div class="inv-section-head">
              <div>
                <h4 id="invLaborHeading" class="inv-section-title">Labor</h4>
                <p class="inv-hint">What the work was, how many hours, and your rate per hour.</p>
              </div>
              <button type="button" onclick="_invAddLabor()" class="inv-add-btn"><i class="ph-bold ph-plus"></i> Add labor</button>
            </div>
            <div id="invLaborItems" class="inv-rows">
              ${laborRows.map((e) => _invLaborRowHtml(e)).join("")}
            </div>
          </section>

          <div class="inv-grid inv-grid-2">
            ${_invField("Discount ($)", `<input id="inv_discount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${o.discount ?? ""}" class="glass-input inv-input">`)}
          </div>

          <div class="inv-totals" aria-live="polite" aria-label="Invoice totals">
            <div class="inv-total-row"><span>Parts subtotal</span><strong id="invTotalParts">$0.00</strong></div>
            <div class="inv-total-row"><span>Labor subtotal</span><strong id="invTotalLabor">$0.00</strong></div>
            <div class="inv-total-row"><span>Subtotal</span><strong id="invTotalSubtotal">$0.00</strong></div>
            <div class="inv-total-row"><span>Discount</span><strong id="invTotalDiscount">-$0.00</strong></div>
            <div class="inv-total-row inv-total-grand"><span>Total</span><strong id="invTotalGrand">$0.00</strong></div>
          </div>

          ${_invField("Notes to customer", `<textarea id="inv_notes" rows="3" placeholder="Anything the customer should know about the work" class="glass-input inv-input inv-textarea">${_invEsc(o.notes)}</textarea>`)}
          ${_invField("Terms", `<textarea id="inv_terms" rows="3" placeholder="Payment terms" class="glass-input inv-input inv-textarea">${_invEsc(o.terms)}</textarea>`)}
        </div>
        <div class="inv-actions">
          <button type="button" onclick="printBlankInvoice()" class="glass-input inv-action-btn inv-action-print"><i class="ph-bold ph-printer"></i> Print blank invoice</button>
          ${showDraftBtn ? `<button type="button" onclick="saveInvoiceForm(event, '${o.id || ""}', 'draft')" class="glass-input inv-action-btn inv-action-draft"><i class="ph-bold ph-floppy-disk"></i> Save draft</button>` : ""}
          <button type="submit" class="btn-primary inv-action-btn inv-action-save"><i class="ph-bold ph-check-circle"></i> Save invoice</button>
          <button type="button" onclick="closeModal()" class="glass-input inv-action-btn inv-action-cancel">Cancel</button>
        </div>
      </form>
    </div>
  `;
  _invEditorPrevStatus = o.status || "draft";
  _invSyncPaidDateField();
  _invUpdateTotals();
}
let _invEditorPrevStatus = "draft";
function _invSyncPaidDateField() {
  const status = document.getElementById("inv_status");
  const pay = document.getElementById("inv_paymentMethod");
  const date = document.getElementById("inv_paidDate");
  if (!date) return;
  const active =
    (status && status.value === "paid") ||
    (pay && INV_PAYMENT_METHODS.includes(pay.value));
  date.disabled = !active;
  date.closest(".inv-field")?.classList.toggle("inv-field-disabled", !active);
}
function _invEditorStatusChanged(sel) {
  const wrap = document.getElementById("invPayFieldWrap");
  if (wrap) wrap.classList.toggle("is-paid", sel.value === "paid");
  _invSyncPaidDateField();
  if (sel.value !== "paid") {
    _invEditorPrevStatus = sel.value;
    return;
  }
  const pay = document.getElementById("inv_paymentMethod");
  if (pay && INV_PAYMENT_METHODS.includes(pay.value)) {
    const d = document.getElementById("inv_paidDate");
    if (d && !d.value) d.value = _invToday();
    _invSyncPaidDateField();
    _invEditorPrevStatus = "paid";
    return;
  }
  const prev = _invEditorPrevStatus || "draft";
  _invOpenPaymentPicker({
    title: "How was this paid?",
    sub: "Pick the payment method to close out this invoice as Paid.",
    initial: pay ? pay.value : "",
    initialPaidDate:
      (document.getElementById("inv_paidDate") || {}).value || _invToday(),
    confirmLabel: "Use this payment method",
    onCancel: () => {
      sel.value = prev;
      if (wrap) wrap.classList.toggle("is-paid", prev === "paid");
      _invSyncPaidDateField();
    },
    onConfirm: (method, paidDate) => {
      if (pay) pay.value = method;
      const d = document.getElementById("inv_paidDate");
      if (d) d.value = paidDate || "";
      _invSyncPaidDateField();
      _invEditorPrevStatus = "paid";
      if (wrap) wrap.classList.add("is-paid");
    },
  });
}
function _invLineRowHtml(e) {
  e = e || { description: "", partNumber: "", qty: 1, unitPrice: "" };
  const id = _invRowId("inv-part");
  return `
    <div class="inv-line-row inv-row-card">
      <div class="inv-row-head">
        <span class="inv-row-title">Part</span>
        <button type="button" onclick="_invRemoveRow(this)" class="inv-remove-btn" aria-label="Remove this part line"><i class="ph ph-trash"></i> Remove</button>
      </div>
      <div class="inv-row-grid inv-part-grid">
        ${_invField("Part description", `<input id="${id}-desc" class="inv-li-desc glass-input inv-input" placeholder="Type to search inventory, or describe the part" autocomplete="off" value="${_invEsc(e.description)}">`)}
        ${_invField("Part #", `<input id="${id}-part" class="inv-li-part glass-input inv-input" placeholder="Part number" autocomplete="off" value="${_invEsc(e.partNumber)}">`)}
        ${_invField("Quantity (Qty)", `<input id="${id}-qty" class="inv-li-qty glass-input inv-input" type="number" inputmode="decimal" step="any" min="0" placeholder="1" value="${e.qty ?? 1}">`)}
        ${_invField("Unit price ($)", `<input id="${id}-price" class="inv-li-price glass-input inv-input" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${e.unitPrice ?? ""}">`)}
        <div class="inv-field inv-line-total-field">
          <span class="inv-label">Line total</span>
          <output class="inv-line-total inv-li-total" aria-label="Part line total">$0.00</output>
        </div>
      </div>
    </div>
  `;
}
function _invAddLine() {
  const e = document.getElementById("invLineItems"),
    t = document.createElement("div");
  t.innerHTML = _invLineRowHtml(null);
  const row = t.firstElementChild;
  e.appendChild(row);
  _invUpdateTotals();
  const desc = row.querySelector(".inv-li-desc");
  if (desc) desc.focus();
}
function _invLaborRowHtml(e) {
  const t =
    ("function" == typeof getAppSettings &&
      getAppSettings().defaultLaborRate) ||
    95;
  e = e || { description: "", hours: "", rate: t };
  const id = _invRowId("inv-labor");
  const rate = e.rate === 0 || e.rate ? e.rate : t;
  return `
    <div class="inv-labor-row inv-row-card">
      <div class="inv-row-head">
        <span class="inv-row-title">Labor</span>
        <button type="button" onclick="_invRemoveRow(this)" class="inv-remove-btn" aria-label="Remove this labor line"><i class="ph ph-trash"></i> Remove</button>
      </div>
      <div class="inv-row-grid inv-labor-grid">
        ${_invField("Labor description", `<input id="${id}-desc" class="inv-lb-desc glass-input inv-input" placeholder="e.g. Brake pad install" autocomplete="off" value="${_invEsc(e.description)}">`)}
        ${_invField("Hours", `<input id="${id}-hours" class="inv-lb-hours glass-input inv-input" type="number" inputmode="decimal" step="0.25" min="0" placeholder="0" value="${e.hours ?? ""}">`)}
        ${_invField("Rate ($/hr)", `<input id="${id}-rate" class="inv-lb-rate glass-input inv-input" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.00" value="${rate}">`)}
        <div class="inv-field inv-line-total-field">
          <span class="inv-label">Line total</span>
          <output class="inv-line-total inv-lb-total" aria-label="Labor line total">$0.00</output>
        </div>
      </div>
    </div>
  `;
}
function _invAddLabor() {
  const e = document.getElementById("invLaborItems"),
    t = document.createElement("div");
  t.innerHTML = _invLaborRowHtml(null);
  const row = t.firstElementChild;
  e.appendChild(row);
  _invUpdateTotals();
  const desc = row.querySelector(".inv-lb-desc");
  if (desc) desc.focus();
}
function _invRemoveRow(btn) {
  const row = btn.closest(".inv-line-row, .inv-labor-row");
  if (row) row.remove();
  if (typeof _invLookupHide === "function") _invLookupHide();
  _invUpdateTotals();
}
function _invReadFormLines() {
  const parts = Array.from(
    document.querySelectorAll("#invLineItems .inv-line-row"),
  ).map((row) => ({
    description: row.querySelector(".inv-li-desc").value.trim(),
    partNumber: row.querySelector(".inv-li-part").value.trim(),
    qty: Math.max(0, Number(row.querySelector(".inv-li-qty").value) || 0),
    unitPrice: Math.max(
      0,
      Number(row.querySelector(".inv-li-price").value) || 0,
    ),
  }));
  const labor = Array.from(
    document.querySelectorAll("#invLaborItems .inv-labor-row"),
  ).map((row) => ({
    description: row.querySelector(".inv-lb-desc").value.trim(),
    hours: Math.max(0, Number(row.querySelector(".inv-lb-hours").value) || 0),
    rate: Math.max(0, Number(row.querySelector(".inv-lb-rate").value) || 0),
  }));
  return { parts, labor };
}
function _invUpdateTotals() {
  const form = document.getElementById("invoiceForm");
  if (!form) return;
  document
    .querySelectorAll("#invLineItems .inv-line-row")
    .forEach((row, idx) => {
      const title = row.querySelector(".inv-row-title");
      if (title) title.textContent = "Part " + (idx + 1);
      const qty = Math.max(
        0,
        Number(row.querySelector(".inv-li-qty").value) || 0,
      );
      const price = Math.max(
        0,
        Number(row.querySelector(".inv-li-price").value) || 0,
      );
      const out = row.querySelector(".inv-li-total");
      if (out) out.textContent = "$" + _invMoney(qty * price);
    });
  document
    .querySelectorAll("#invLaborItems .inv-labor-row")
    .forEach((row, idx) => {
      const title = row.querySelector(".inv-row-title");
      if (title) title.textContent = "Labor " + (idx + 1);
      const hours = Math.max(
        0,
        Number(row.querySelector(".inv-lb-hours").value) || 0,
      );
      const rate = Math.max(
        0,
        Number(row.querySelector(".inv-lb-rate").value) || 0,
      );
      const out = row.querySelector(".inv-lb-total");
      if (out) out.textContent = "$" + _invMoney(hours * rate);
    });
  const { parts, labor } = _invReadFormLines();
  const discount = Math.max(
    0,
    Number((document.getElementById("inv_discount") || {}).value) || 0,
  );
  const totals = _invTotals({
    lineItems: parts,
    laborItems: labor,
    taxRate: 0,
    discount,
  });
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  set("invTotalParts", "$" + _invMoney(totals.subtotal));
  set("invTotalLabor", "$" + _invMoney(totals.laborTotal));
  set("invTotalSubtotal", "$" + _invMoney(totals.preTax));
  set("invTotalDiscount", "-$" + _invMoney(Math.min(discount, totals.preTax)));
  set("invTotalGrand", "$" + _invMoney(totals.total));
}
function _invFillFromCustomer(e) {
  if (!e) return;
  const t = getDB(),
    n = t.customers.find((t) => t.id === e);
  if (!n) return;
  ((document.getElementById("inv_customerName").value = n.name || ""),
    (document.getElementById("inv_customerEmail").value = n.email || ""),
    (document.getElementById("inv_customerPhone").value = n.phone || ""));
  const [i, o] = _invSplitAddress(n.address);
  ((document.getElementById("inv_customerAddress").value = i),
    (document.getElementById("inv_customerCSZ").value = o));
  const s = t.vehicles.find((t) => t.customerId === e);
  s &&
    (document.getElementById("inv_vehicleInfo").value =
      `${s.year} ${s.make} ${s.model}`);
}
function saveInvoiceForm(e, t, mode) {
  if (e && e.preventDefault) e.preventDefault();
  const _statusEl = document.getElementById("inv_status");
  const _payEl = document.getElementById("inv_paymentMethod");
  if (
    mode !== "draft" &&
    _statusEl &&
    _statusEl.value === "paid" &&
    (!_payEl || !INV_PAYMENT_METHODS.includes(_payEl.value))
  ) {
    _invOpenPaymentPicker({
      title: "How was this paid?",
      sub: "Pick the payment method to close out this invoice as Paid.",
      initial: _payEl ? _payEl.value : "",
      initialPaidDate:
        (document.getElementById("inv_paidDate") || {}).value || _invToday(),
      confirmLabel: "Mark paid & save",
      onConfirm: (method, paidDate) => {
        if (_payEl) _payEl.value = method;
        const d = document.getElementById("inv_paidDate");
        if (d) d.value = paidDate || "";
        _invSyncPaidDateField();
        saveInvoiceForm(null, t, mode);
      },
    });
    return null;
  }
  const n = getDB(),
    settings = getAppSettings(),
    { parts, labor } = _invReadFormLines(),
    // Keep any line the user actually started. An untouched blank row
    // (default qty 1 / default labor rate alone) is not stored, so a
    // completely blank invoice saves cleanly with no fake lines.
    i = parts.filter((p) => p.description || p.partNumber || p.unitPrice > 0),
    o = labor.filter((l) => l.description || l.hours > 0),
    val = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : "";
    },
    today = _invToday(),
    invoiceDate = _invDateOnly(val("inv_invoiceDate")) || today,
    dueDays = Number(settings.invoiceDueDays) || 30,
    dueDate = _invDateOnly(val("inv_dueDate")) || _invAddDays(invoiceDate, dueDays),
    paidAt = _invDateOnly(val("inv_paidDate")) || null,
    s = o.reduce((e, t) => e + t.hours, 0),
    a = o.reduce((e, t) => e + t.hours * t.rate, 0),
    l = {
      customerId: val("inv_customerId") || null,
      customerName: val("inv_customerName").trim(),
      customerEmail: val("inv_customerEmail").trim(),
      customerPhone: val("inv_customerPhone").trim(),
      customerAddress: val("inv_customerAddress").trim(),
      customerCityStateZip: val("inv_customerCSZ").trim(),
      vehicleInfo: val("inv_vehicleInfo").trim(),
      // Saving is never blocked by missing information. "Save draft"
      // parks it as a draft; "Save invoice" keeps the chosen status.
      status: mode === "draft" ? "draft" : val("inv_status") || "draft",
      paymentMethod: _invPaymentLabel(val("inv_paymentMethod")),
      paidAt,
      invoiceDate,
      dueDate,
      lineItems: i,
      laborItems: o,
      laborHours: s,
      laborRate: s ? Math.round((a / s) * 100) / 100 : 0,
      taxRate: 0,
      discount: Math.max(0, Number(val("inv_discount")) || 0),
      notes: val("inv_notes"),
      terms: val("inv_terms"),
    };
  n.invoices || (n.invoices = []);
  n.auditLogs || (n.auditLogs = []);
  let saved = null;
  if (t) {
    const idx = n.invoices.findIndex((e) => e.id === t);
    if (idx >= 0) {
      n.invoices[idx] = Object.assign({}, n.invoices[idx], l, {
        updatedAt: new Date().toISOString(),
      });
      saved = n.invoices[idx];
      n.auditLogs.unshift({
        id: "LOG" + Date.now(),
        timestamp: new Date().toISOString(),
        action: "INVOICE_UPDATED",
        detail: `${saved.number} updated`,
        user: "Admin",
      });
    }
  }
  if (!saved) {
    saved = Object.assign({}, l, {
      id: _invGenId(),
      number: _invNextNumber(n),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    n.invoices.push(saved);
    n.auditLogs.unshift({
      id: "LOG" + Date.now(),
      timestamp: new Date().toISOString(),
      action: "INVOICE_CREATED",
      detail: saved.customerName
        ? `${saved.number} created for ${saved.customerName}`
        : `${saved.number} created`,
      user: "Admin",
    });
  }
  saveDB(n);
  closeModal();
  showToast(
    mode === "draft"
      ? `${saved.number} saved as draft — finish it anytime`
      : t
        ? "Invoice updated"
        : "Invoice created",
    "success",
  );
  if ("undefined" != typeof currentView && "invoices" === currentView)
    renderView();
  return saved;
}

function createInvoiceFromSale(e) {
  const t = getDB(),
    n = t.sales.find((t) => t.id === e);
  if (!n) return;
  const i = t.customers.find((e) => e.id === n.customerId),
    o = t.vehicles.find((e) => e.id === n.vehicleId),
    s = getAppSettings(),
    a = {
      id: null,
      customerId: n.customerId,
      customerName: i ? i.name : "",
      customerEmail: i ? i.email : "",
      customerPhone: i ? i.phone : "",
      customerAddress: i ? _invSplitAddress(i.address)[0] : "",
      customerCityStateZip: i ? _invSplitAddress(i.address)[1] : "",
      vehicleInfo: o ? `${o.year} ${o.make} ${o.model}` : "",
      poNumber: n.id,
      invoiceDate: _invToday(),
      dueDate: _invAddDays(_invToday(), Number(s.invoiceDueDays) || 30),
      paidAt: "Completed" === n.status ? _invDateOnly(n.date) || _invToday() : null,
      status: "Completed" === n.status ? "paid" : "draft",
      paymentMethod: _invPaymentLabel(n.paymentMethod || ""),
      lineItems: (n.lineItems || []).map((e) => ({
        description: e.name,
        partNumber: e.partNumber,
        qty: e.qty,
        unitPrice: e.unitPrice,
      })),
      laborItems:
        (Number(n.laborHours) || 0) > 0
          ? [
              {
                description: "Labor",
                hours: Number(n.laborHours),
                rate: Number(n.laborRate) || s.defaultLaborRate || 95,
              },
            ]
          : [],
      taxRate: 0,
      discount: 0,
      notes: s.invoiceNotes || "Thank you for your business!",
      terms: s.invoiceTerms || "Payment due within 30 days of invoice date.",
    };
  ((_invPendingPrefill = a), closeModal(), openInvoiceEditor(null));
}
let _invPendingPrefill = null;
!(function () {
  const e = openInvoiceEditor;
  openInvoiceEditor = function (t) {
    if ((e(t), !t && _invPendingPrefill)) {
      const e = _invPendingPrefill;
      ((_invPendingPrefill = null),
        (document.getElementById("inv_customerName").value =
          e.customerName || ""),
        (document.getElementById("inv_customerEmail").value =
          e.customerEmail || ""),
        (document.getElementById("inv_customerPhone").value =
          e.customerPhone || ""),
        (document.getElementById("inv_customerAddress").value =
          e.customerAddress || ""),
        (document.getElementById("inv_customerCSZ").value =
          e.customerCityStateZip || ""),
        (document.getElementById("inv_vehicleInfo").value =
          e.vehicleInfo || ""),
        (document.getElementById("inv_status").value = e.status || "draft"),
        (document.getElementById("inv_paymentMethod").value =
          e.paymentMethod || ""),
        (document.getElementById("inv_invoiceDate").value =
          _invDateOnly(e.invoiceDate) || _invToday()),
        (document.getElementById("inv_dueDate").value =
          _invDateOnly(e.dueDate) || ""),
        (document.getElementById("inv_paidDate").value =
          _invDateOnly(e.paidAt) || ""),
        (_invEditorPrevStatus = e.status || "draft"),
        _invSyncPaidDateField());
      document.getElementById("invLaborItems").innerHTML = (
        e.laborItems && e.laborItems.length ? e.laborItems : [null]
      )
        .map((e) => _invLaborRowHtml(e))
        .join("");
      ((document.getElementById("invLineItems").innerHTML = (
        e.lineItems && e.lineItems.length ? e.lineItems : [null]
      )
        .map((e) => _invLineRowHtml(e))
        .join("")),
        e.customerId &&
          (document.getElementById("inv_customerId").value = e.customerId),
        _invUpdateTotals());
    }
  };
})();
const INV_PDF = {
  black: [14, 16, 15],
  accent: [32, 84, 114],
  accentLt: [96, 160, 198],
  tint: [221, 232, 239],
  ink: [38, 42, 46],
  grid: [140, 150, 158],
  zebra: [236, 240, 243],
  muted: [110, 116, 122],
};
/* Company header block (v3.7.27): Business Profile at print time,
   exact Zempel defaults only where a profile field is blank. */
const _INV_COMPANY_DEFAULTS = {
  bizName: "ZEMPEL AUTO",
  bizOwner: "Darwin Zempel",
  bizPhone: "(406) 529-8595",
  bizEmail: "darwinzempel@icloud.com",
  bizAddress: "38742 Holt Dr Ravalli, MT 59863",
  bizWebsite: "https://zempelauto.techguruofficial.us/",
};
function _invCompany(settings) {
  const src = settings || (typeof getAppSettings === "function" ? getAppSettings() : {});
  const out = Object.assign({}, src);
  for (const k in _INV_COMPANY_DEFAULTS)
    if (!String(out[k] || "").trim()) out[k] = _INV_COMPANY_DEFAULTS[k];
  return out;
}
/* Draw name/owner/address/phone/email/website in the black band,
   between the logo and the INVOICE title. cx..rx is the free span. */
function _invDrawCompanyBlock(doc, co, cx, rx, topY, bandH) {
  const w = rx - cx;
  const lines = [
    [String(co.bizName || "").toUpperCase(), "bold", 12.5, [255, 255, 255]],
    ["Owner: " + co.bizOwner, "normal", 8.8, [226, 232, 240]],
    [co.bizAddress, "normal", 8.8, [226, 232, 240]],
    [co.bizPhone, "bold", 9.2, [255, 255, 255]],
    [[co.bizEmail, co.bizWebsite].filter(Boolean).join("  |  "), "normal", 7.4, [170, 182, 196]],
  ].filter((l) => String(l[0] || "").trim());
  const step = Math.min(4.6, (bandH - 4) / Math.max(1, lines.length - 0.4));
  let ly = topY + Math.max(5.2, (bandH - step * (lines.length - 1)) / 2 + 1.2);
  lines.forEach(([txt, style, size, color]) => {
    doc.setFont("helvetica", style);
    _invFitText(doc, String(txt), w, size, 6);
    doc.setTextColor(...color);
    doc.text(String(txt), cx, ly);
    ly += step;
  });
}
function _invFitText(e, t, n, i, o) {
  for (e.setFontSize(i); i > o && e.getTextWidth(t) > n;)
    ((i -= 0.5), e.setFontSize(i));
  return i;
}
/* ---- Filled invoice print (v3.7.27): roomy itemized US Letter layout.
   Blank handwriting styles keep their original geometry below. ---- */
function _invBuildFilledPDFDoc(e) {
  const t = INV_PDF;
  const totals = _invTotals(e);
  const settings = _invCompany();
  const doc = new (0, window.jspdf.jsPDF)({ unit: "mm", format: "letter" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const X = 14;
  const W = PW - X * 2;
  const R = X + W;
  const FOOT = PH - 16;
  const bizName = settings.bizName;
  const status = String(e.status || "draft").toLowerCase();
  const paid = status === "paid";
  const method = _invPaymentLabel(e);
  const money = (v) => "$" + _invMoney(v);
  let y = 10;

  const setFont = (style, size, color) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...(color || t.ink));
  };
  const contHeader = () => {
    setFont("bold", 9.5, t.muted);
    doc.text(
      bizName + "  ·  " + (e.number || "Invoice") + "  (continued)",
      X,
      11,
    );
    doc.setDrawColor(...t.accent);
    doc.setLineWidth(0.5);
    doc.line(X, 13.5, R, 13.5);
  };
  const newPage = () => {
    doc.addPage();
    contHeader();
    y = 19;
  };
  const ensure = (h) => {
    if (y + h > FOOT) newPage();
  };

  /* Header band */
  const bandH = 29;
  doc.setFillColor(...t.black);
  doc.rect(X, y, W, bandH, "F");
  doc.setFillColor(...t.accent);
  doc.rect(X, y + bandH, W, 1.8, "F");
  let drewLogo = false;
  const logo = window.ZEMPEL_LOGO_PNG;
  if (logo) {
    try {
      const lh = 21;
      doc.addImage(logo.data, "PNG", X + 5, y + 3, (lh * logo.w) / logo.h, lh);
      drewLogo = true;
    } catch (err) {
      console.warn("Invoice logo failed:", err);
    }
  }
  const logoW = drewLogo ? (21 * logo.w) / logo.h : 0;
  _invDrawCompanyBlock(doc, settings, X + 8 + logoW, R - 52, y, bandH);
  setFont("bold", 25, [255, 255, 255]);
  doc.text("INVOICE", R - 5, y + 14, { align: "right" });
  setFont("normal", 10, [205, 210, 214]);
  doc.text(
    [e.number || "", "Received " + _invFmtDate(e.invoiceDate)].filter(Boolean).join("   ·   "),
    R - 5,
    y + 22,
    { align: "right" },
  );
  y += bandH + 6;

  /* Bill to / vehicle / summary columns */
  const colW = [62, 62, W - 124];
  const colX = [X, X + colW[0] + 4, X + colW[0] + colW[1] + 8];
  const label = (txt, cx) => {
    setFont("bold", 9, t.accent);
    doc.text(txt.toUpperCase(), cx, y);
  };
  const lines = (arr, cx, w, size, boldFirst) => {
    let ly = y + 6;
    arr.filter(Boolean).forEach((ln, idx) => {
      setFont(boldFirst && idx === 0 ? "bold" : "normal", size || 10);
      doc.splitTextToSize(String(ln), w - 4).forEach((part) => {
        doc.text(part, cx, ly);
        ly += 4.7;
      });
    });
    return ly;
  };
  label("Bill to", colX[0]);
  label("Vehicle", colX[1]);
  label(paid ? "Total paid" : "Amount due", colX[2]);
  let addr = e.customerAddress || "";
  let csz = e.customerCityStateZip || "";
  if (!csz && addr) {
    const sp = _invSplitAddress(addr);
    addr = sp[0];
    csz = sp[1];
  }
  const y1 = lines(
    [e.customerName || "Unnamed customer", addr, csz, e.customerPhone, e.customerEmail],
    colX[0],
    colW[0],
    10,
    true,
  );
  const y2 = lines(
    [e.vehicleInfo || "—", e.poNumber ? "Ref: " + e.poNumber : ""],
    colX[1],
    colW[1],
    10,
    false,
  );
  setFont("bold", 20);
  _invFitText(doc, money(totals.total), colW[2] - 2, 20, 12);
  doc.text(money(totals.total), colX[2], y + 11);
  setFont("normal", 9.5, t.muted);
  doc.text(
    paid
      ? (method ? "Paid via " + method : "Paid") +
        (_invDateOnly(e.paidAt) ? " · " + _invFmtDate(e.paidAt) : "")
      : "Due " + _invFmtDate(e.dueDate),
    colX[2],
    y + 17,
  );
  y = Math.max(y1, y2, y + 20) + 2;
  doc.setDrawColor(...t.grid);
  doc.setLineWidth(0.3);
  doc.line(X, y, R, y);
  y += 6;

  const sectionTitle = (txt) => {
    ensure(16);
    setFont("bold", 12);
    doc.text(txt, X, y);
    y += 3;
  };
  const table = (head, body, colStyles) => {
    doc.autoTable({
      startY: y,
      margin: { left: X, right: X, top: 18, bottom: 18 },
      tableWidth: W,
      head: [head],
      body,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 9.5,
        textColor: t.ink,
        lineColor: t.grid,
        lineWidth: 0.2,
        cellPadding: { top: 1.6, bottom: 1.6, left: 2.2, right: 2.2 },
        minCellHeight: 6.8,
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: t.accent,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 9.5,
        halign: "center",
        minCellHeight: 7.4,
      },
      columnStyles: colStyles,
      didParseCell: (data) => {
        if (data.section === "body")
          data.cell.styles.fillColor =
            data.row.index % 2 ? t.zebra : [255, 255, 255];
      },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) contHeader();
      },
    });
    y = doc.lastAutoTable.finalY + 5;
  };

  /* Parts — itemized */
  sectionTitle("Parts");
  const partRows = (e.lineItems || [])
    .filter((i) => i && (i.description || i.partNumber || Number(i.qty)))
    .map((i) => {
      const qty = Number(i.qty) || 0;
      const unit = Number(i.unitPrice) || 0;
      return [
        i.description || "Part",
        i.partNumber || "—",
        _invNum(qty),
        money(unit),
        money(qty * unit),
      ];
    });
  table(
    ["Part description", "Part #", "Qty", "Unit price", "Line total"],
    partRows.length ? partRows : [["No parts on this invoice", "—", "—", "—", "—"]],
    {
      0: { cellWidth: 76 },
      1: { cellWidth: 34 },
      2: { cellWidth: 16, halign: "center" },
      3: { cellWidth: 30, halign: "right" },
      4: { cellWidth: W - 156, halign: "right" },
    },
  );

  /* Labor — itemized */
  sectionTitle("Labor");
  const laborRows = _invLaborItems(e)
    .filter((i) => i && (i.description || Number(i.hours)))
    .map((i) => {
      const hrs = Number(i.hours) || 0;
      const rate = Number(i.rate) || 0;
      return [i.description || "Labor", _invNum(hrs), money(rate), money(hrs * rate)];
    });
  table(
    ["Labor description", "Hours", "Rate / hr", "Line total"],
    laborRows.length ? laborRows : [["No labor on this invoice", "—", "—", "—"]],
    {
      0: { cellWidth: 96 },
      1: { cellWidth: 20, halign: "center" },
      2: { cellWidth: 34, halign: "right" },
      3: { cellWidth: W - 150, halign: "right" },
    },
  );

  /* Totals */
  const discount = Number(e.discount) || 0;
  const totalRows = [
    ["Parts subtotal", money(totals.subtotal), false],
    ["Labor subtotal", money(totals.laborTotal), false],
    ["Subtotal", money(totals.preTax), false],
  ];
  if (discount > 0) totalRows.push(["Discount", "-" + money(discount), false]);
  totalRows.push([paid ? "TOTAL PAID" : "TOTAL DUE", money(totals.total), true]);
  const rowH = 6.6;
  ensure(totalRows.length * rowH + 26);
  const tx = R - 78;
  totalRows.forEach(([name, val, strong]) => {
    if (strong) {
      doc.setFillColor(...t.black);
      doc.rect(tx, y, 78, rowH + 1.5, "F");
      setFont("bold", 11, [255, 255, 255]);
    } else {
      doc.setFillColor(...t.tint);
      doc.setDrawColor(...t.grid);
      doc.setLineWidth(0.2);
      doc.rect(tx, y, 78, rowH, "FD");
      setFont("normal", 10);
    }
    doc.text(name, tx + 3, y + rowH / 2 + 1.6);
    doc.text(val, R - 3, y + rowH / 2 + 1.6, { align: "right" });
    y += strong ? rowH + 1.5 : rowH;
  });
  y += 6;

  /* Payment — at the end */
  ensure(24);
  doc.setFillColor(...(paid ? [226, 242, 233] : t.tint));
  doc.setDrawColor(...t.accent);
  doc.setLineWidth(0.4);
  const payTitle = paid
    ? method
      ? "PAID — " + method
      : "PAID"
    : "Amount due: " + money(totals.total);
  const paidDate = _invDateOnly(e.paidAt) ? _invFmtDate(e.paidAt, true) : "";
  const paySub = paid
    ? (paidDate ? "Paid on " + paidDate + ".  " : "") + "Thank you for your business!"
    : "Due " +
      _invFmtDate(e.dueDate) +
      ".  Payment options: Cash, Visa, Mastercard, American Express, Discover, Cash App, Venmo, PayPal, Zelle, Check.";
  setFont("normal", 9.5);
  const subLines = doc.splitTextToSize(paySub, W - 10);
  const boxH = 12.5 + subLines.length * 5;
  if (y + boxH > FOOT) newPage();
  doc.rect(X, y, W, boxH, "FD");
  setFont("bold", 12.5);
  doc.text(payTitle, X + 5, y + 8);
  setFont("normal", 9.5);
  doc.text(subLines, X + 5, y + 15.5);
  y += boxH + 6;

  /* Notes + terms, flowing across pages */
  const flowText = (heading, body) => {
    if (!body || !String(body).trim()) return;
    setFont("normal", 9.5);
    const wrapped = doc.splitTextToSize(String(body).trim(), W);
    ensure(5.5 + wrapped.length * 5 + 2);
    setFont("bold", 10.5);
    doc.text(heading, X, y);
    y += 5.5;
    setFont("normal", 9.5);
    wrapped.forEach((ln) => {
      if (y > FOOT) newPage();
      doc.text(ln, X, y);
      y += 5;
    });
    y += 3;
  };
  flowText("Notes", e.notes);
  flowText("Terms", e.terms);

  /* Footer + page numbers on every page */
  const pages = doc.getNumberOfPages();
  const foot = [bizName, "Owner: " + settings.bizOwner, settings.bizAddress, settings.bizPhone, settings.bizEmail, settings.bizWebsite]
    .filter(Boolean)
    .join("   |   ");
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    doc.setFillColor(...t.accent);
    doc.rect(X, PH - 13, W, 0.6, "F");
    setFont("normal", 8.5, t.muted);
    _invFitText(doc, foot, W, 8.5, 6);
    doc.text(foot, PW / 2, PH - 8.5, { align: "center" });
    doc.text(
      (e.number ? e.number + "  ·  " : "") + "Page " + n + " of " + pages,
      PW / 2,
      PH - 4.8,
      { align: "center" },
    );
  }
  return doc;
}
function _invBuildPDFDoc(e, opts) {
  if (!(opts && opts.blank)) return _invBuildFilledPDFDoc(e);
  const blank = true,
    amt = (v) => (blank ? "" : "$" + _invMoney(v)),
    t = INV_PDF,
    { subtotal: n, laborTotal: i, preTax: o, tax: s, total: a } = _invTotals(e),
    l = _invCompany(),
    r = new (0, window.jspdf.jsPDF)({ unit: "mm", format: "letter" }),
    c = r.internal.pageSize.getWidth(),
    u = r.internal.pageSize.getHeight(),
    d = 10,
    m = c - 20,
    p = [33.5, 95.5, 32, m - 33.5 - 95.5 - 32],
    v = d + p[0] + p[1],
    x = 5.5;
  // Blank handwriting copies use a more compact header (black band
  // 38mm -> 29mm, Bill To box 52mm -> 41mm) so the page can carry
  // 10 part rows + 4 labor rows. Filled invoices keep the original
  // geometry exactly.
  const headerH = blank ? 29 : 38,
    headerY = blank ? 8 : 9,
    billY = blank ? 41.3 : 52.2,
    billH = blank ? 41 : 52,
    totalsH = blank ? 5.2 : x;
  (r.setFont("helvetica", "normal"), r.setTextColor(...t.ink));
  (r.setFillColor(...t.black),
    r.rect(d, headerY, m, headerH, "F"),
    r.setFillColor(...t.accent),
    r.rect(d, headerY + headerH, m, blank ? 1.8 : 2.2, "F"));
  const b = l.bizName,
    g = window.ZEMPEL_LOGO_PNG;
  let h = !1;
  if (g) {
    const e = blank ? 22 : 29,
      t = (e * g.w) / g.h;
    try {
      (r.addImage(g.data, "PNG", 17, headerY + (headerH - e) / 2, t, e),
        (h = !0));
    } catch (e) {
      console.warn("Invoice logo failed:", e);
    }
  }
  _invDrawCompanyBlock(
    r,
    l,
    h ? 17 + ((blank ? 22 : 29) * g.w) / g.h + 4 : 17,
    d + m - 52,
    headerY,
    headerH,
  );
  const f = d + m - 7;
  (r.setFont("helvetica", "bold"),
    r.setFontSize(blank ? 22 : 28),
    r.setTextColor(255, 255, 255),
    r.text("INVOICE", f, blank ? 18.5 : 23.5, { align: "right" }),
    r.setFillColor(...t.accentLt),
    r.rect(f - (blank ? 24 : 30), blank ? 21 : 26.5, blank ? 24 : 30, 0.7, "F"),
    r.setFont("helvetica", "normal"),
    r.setFontSize(blank ? 7.5 : 8.5),
    r.setTextColor(205, 210, 214));
  if (l.bizFax)
    r.text("Fax " + l.bizFax, f, blank ? 33.5 : 42.5, { align: "right" });
  const y = billY;
  (r.setDrawColor(...t.accent), r.setLineWidth(0.9), r.rect(d, y, m, billH, "S"));
  const _ = (e) => (blank ? 48.3 + 7.4 * e : 61.2 + 9.5 * e),
    w = 48.5,
    I = (e, n, i, o, s, a) => {
      (r.setFont("helvetica", "normal"),
        r.setFontSize(blank ? 8 : 8.5),
        r.setTextColor(...t.ink),
        r.text(e, i, s));
      const l = r.getTextWidth(e) + 1.5;
      (n &&
        (r.setFontSize(9.5),
        _invFitText(r, String(n), o - l, 9.5, 6.5),
        r.text(String(n), i + l, s)),
        a &&
          (r.setDrawColor(...t.ink),
          r.setLineWidth(0.25),
          r.line(i, s + 1.9, i + o, s + 1.9)));
    };
  (r.setFont("helvetica", "bold"),
    r.setFontSize(blank ? 10.5 : 12),
    r.setTextColor(...t.ink),
    r.text("BILL TO", 14, _(0)),
    I("Invoice Number:", e.number, 14, w, _(1), !0),
    I("Date Received:", blank ? "" : _invFmtDate(e.invoiceDate), 14, w, _(2), !0),
    I("Due Date:", blank ? "" : _invFmtDate(e.dueDate), 14, w, _(3), !0),
    I(
      "Status:",
      blank ? "" : (e.status || "draft").toUpperCase(),
      14,
      w,
      _(4),
      blank,
    ));
  let $ = e.customerAddress || "",
    k = e.customerCityStateZip || "";
  if (!k) {
    const e = _invSplitAddress($);
    (($ = e[0]), (k = e[1]));
  }
  (I("Name:", e.customerName || "", 69, 84, _(0), !0),
    I("Street:", $, 69, 84, _(1), !0),
    I("City, State, ZIP:", k, 69, 84, _(2), !0),
    I("Phone:", e.customerPhone || "", 69, 84, _(3), !0),
    I("Vehicle:", e.vehicleInfo || "", 69, 84, _(4), blank));
  const S = 157.5,
    L = m - 147.5 - 4;
  (r.setFont("helvetica", "normal"),
    r.setFontSize(blank ? 10.5 : 12),
    r.setTextColor(...t.ink),
    r.text("INVOICE TOTAL", S + L / 2, _(0), { align: "center" }),
    r.setDrawColor(...t.accent),
    r.setLineWidth(0.5),
    r.rect(S, blank ? 51.8 : 65.2, L, blank ? 27 : 34, "S"));
  const D = amt(a);
  if (D) {
    _invFitText(r, D, L - 4, 24, 11);
    r.text(D, S + L / 2, 86.2, { align: "center" });
  }
  const N = (e, n) => {
      (r.setFont("helvetica", "bold"),
        r.setFontSize(11),
        r.setTextColor(...t.ink),
        r.text(e, c / 2, n, { align: "center" }));
    },
    E = (e) => Array.from({ length: Math.max(0, e) }, () => ["", "", "", ""]),
    T = (e, n, i) => (
      r.autoTable({
        startY: i,
        margin: { left: d, right: d, top: 12, bottom: 15 },
        tableWidth: m,
        head: [e],
        body: n,
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 9,
          textColor: t.ink,
          lineColor: t.grid,
          lineWidth: 0.2,
          cellPadding: {
            top: blank ? 1 : 1.2,
            bottom: blank ? 1 : 1.2,
            left: 2,
            right: 2,
          },
          // 6.5mm (~1/4") keeps blank rows handwriting-friendly.
          minCellHeight: blank ? 6.5 : x,
          valign: "middle",
        },
        headStyles: {
          fillColor: t.accent,
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: blank ? 9 : 9.5,
          halign: "center",
        },
        columnStyles: {
          0: { cellWidth: p[0], halign: "center" },
          1: { cellWidth: p[1] },
          2: { cellWidth: p[2], halign: "right" },
          3: { cellWidth: p[3], halign: "right" },
        },
        didParseCell: (e) => {
          "body" === e.section &&
            (e.cell.styles.fillColor =
              e.row.index % 2 ? t.zebra : [255, 255, 255]);
        },
      }),
      r.lastAutoTable.finalY
    ),
    F = (e, n, i, o) => {
      const s = o ? t.black : t.tint;
      return (
        r.setFillColor(...s),
        r.setDrawColor(...t.grid),
        r.setLineWidth(0.2),
        r.rect(v, e, p[2], totalsH, "FD"),
        r.rect(v + p[2], e, p[3], totalsH, "FD"),
        r.setFont("helvetica", o ? "bold" : "normal"),
        r.setFontSize(o ? 10 : 9.5),
        r.setTextColor(...(o ? [255, 255, 255] : t.ink)),
        r.text(n, v + p[2] / 2, e + totalsH / 2 + 1.3, { align: "center" }),
        r.text(i, v + p[2] + p[3] - 2, e + totalsH / 2 + 1.3, {
          align: "right",
        }),
        r.setTextColor(...t.ink),
        e + totalsH
      );
    },
    P = (e, t) => (e + t > u - 15 ? (r.addPage(), 14) : e),
    C = (e.lineItems || []).map((e) => {
      const t =
          (e.description || "") +
          (e.partNumber
            ? (e.description ? "   " : "") + "#" + e.partNumber
            : ""),
        n = Number(e.qty) || 0,
        i = Number(e.unitPrice) || 0;
      return [_invNum(n), t, "$" + _invMoney(i), "$" + _invMoney(n * i)];
    });
  let A = blank ? 89.3 : 111.2;
  (N("PARTS", A),
    (A = T(
      ["Quantity", "Part Description", "Unit Price", "Amount"],
      C.concat(E((blank ? 10 : 5) - C.length)),
      A + 2,
    )),
    (A = P(A, totalsH)),
    (A = F(A, "Total Products", amt(n), !1)));
  const B = _invLaborItems(e).map((e) => {
    const t = Number(e.hours) || 0,
      n = Number(e.rate) || 0;
    return [
      _invNum(t),
      e.description || "",
      "$" + _invMoney(n),
      "$" + _invMoney(t * n),
    ];
  });
  ((A = P(A + (blank ? 4 : 6), 24.5)),
    N("LABOR", A),
    (A = T(
      ["Hour", "Description", "$ / Hour", "Amount"],
      B.concat(E((blank ? 4 : 5) - B.length)),
      A + 2,
    )));
  const R = Number(e.discount) || 0;
  ((A = P(A, totalsH * (3 + (blank || R > 0 ? 1 : 0)))),
    (A = F(A, "Total Labor", amt(i), !1)),
    (A = F(A, "Subtotal", amt(o), !1)),
    (blank || R > 0) &&
      (A = F(A, "Discount", blank ? "" : "-$" + _invMoney(R), !1)),
    (A = F(A, "TOTAL", amt(a), !0)));
  let j = Number(l.invoiceDueDays) || 30;
  if (e.invoiceDate && e.dueDate) {
    const t = Math.round(
      (new Date(e.dueDate + "T00:00:00") -
        new Date(e.invoiceDate + "T00:00:00")) /
        864e5,
    );
    !isNaN(t) && t >= 0 && (j = t);
  }
  const z =
    e.terms && !/^payment due within \d+ days/i.test(e.terms.trim())
      ? e.terms
      : "";
  (r.setFont("helvetica", "normal"), r.setFontSize(10));
  const O = "Comments or Special Instructions:",
    H = 12 + r.getTextWidth(O) + 2,
    M = r.splitTextToSize(e.notes || "", d + m - H).slice(0, 1)[0] || "",
    q = e.notes
      ? r.splitTextToSize(e.notes.slice(M.length).trim(), m - 4).filter(Boolean)
      : [],
    U = z ? r.splitTextToSize("Terms: " + z, m - 4) : [],
    V =
      7 +
      5.5 * Math.max(1, q.length) +
      (U.length ? 3 + 3.5 * U.length : 0) +
      (e.poNumber ? 6 : 0) +
      2;
  ((A += blank ? 3.2 : 5),
    A + V > u - 15 && (r.addPage(), (A = 16)),
    r.setTextColor(...t.ink),
    r.text(
      !blank && "paid" === e.status && _invPaymentLabel(e)
        ? `Paid via ${_invPaymentLabel(e)}. Thank you!`
        : j > 0
          ? `Payment is due within ${j} days.`
          : "Payment is due upon receipt.",
      12,
      A,
    ),
    r.setDrawColor(...t.ink),
    r.setLineWidth(0.25),
    r.line(d, A + 2, v, A + 2),
    (A += blank ? 5.2 : 7),
    r.text(O, 12, A),
    r.text(M, H, A),
    r.line(H, A + 1.9, d + m, A + 1.9),
    q.forEach((e) => {
      ((A += 5.5), r.text(e, 12, A), r.line(d, A + 1.9, d + m, A + 1.9));
    }),
    q.length ||
      ((A += blank ? 4.8 : 5.5), r.line(d, A + 1.9, d + m, A + 1.9)),
    r.setFontSize(7.5),
    r.setTextColor(...t.muted),
    U.length && ((A += 6), r.text(U, 12, A), (A += 3.5 * (U.length - 1))),
    e.poNumber && ((A += 6), r.text("Ref: " + e.poNumber, 12, A)));
  if (blank) {
    A += 6;
    if (A + 9 > u - 15) {
      r.addPage();
      A = 20;
    }
    r.setFont("helvetica", "normal");
    r.setFontSize(9);
    r.setTextColor(...t.ink);
    r.setDrawColor(...t.ink);
    r.setLineWidth(0.25);
    r.text("Customer signature:", 12, A);
    r.line(45, A + 1.9, 105, A + 1.9);
    r.text("Date:", 110, A);
    r.line(121, A + 1.9, d + m, A + 1.9);
    A += 7;
    r.text("Shop signature:", 12, A);
    r.line(45, A + 1.9, 105, A + 1.9);
    r.text("Date:", 110, A);
    r.line(121, A + 1.9, d + m, A + 1.9);
  }
  const Z = r.getNumberOfPages(),
    W = [b, "Owner: " + l.bizOwner, l.bizAddress, l.bizPhone, l.bizEmail, l.bizWebsite]
      .filter(Boolean)
      .join("   |   ");
  for (let n = 1; n <= Z; n++)
    (r.setPage(n),
      r.setFillColor(...t.accent),
      r.rect(d, u - 12.5, m, 0.6, "F"),
      r.setFont("helvetica", "normal"),
      r.setTextColor(...t.muted),
      _invFitText(r, W, m, 7.5, 5.5),
      r.text(W, c / 2, u - 8, { align: "center" }),
      Z > 1 &&
        r.text(
          `${e.number ? e.number + "  -  " : ""}Page ${n} of ${Z}`,
          c / 2,
          u - 4.5,
          {
            align: "center",
          },
        ));
  return r;
}
function generateInvoicePDF(e, t) {
  window.PCLib.load("jspdf").then(function () {
    const n = getDB().invoices.find((t) => t.id === e);
    if (!n) return;
    const i = _invBuildPDFDoc(n);
    i &&
      (t
        ? (i.autoPrint(), window.open(i.output("bloburl"), "_blank"))
        : (i.save(n.number + ".pdf"),
          showToast("Invoice PDF downloaded", "success")));
  });
}
/* ---------- Printable blank invoices: 3 shop styles ----------
   A Shop Work Order (default), B Clean Customer Copy, C Parts Counter.
   All blank/handwriting, one letter page, exact Zempel branding.
   Company header (name/owner/address/phone/email/website) comes
   from Business Profile settings with exact Zempel defaults where a
   field is blank (v3.7.27). No sales tax line:
   Montana is 0% (v3.7.27). */
const INV_BLANK_STYLES = [
  {
    id: "work-order",
    name: "Shop Work Order",
    badge: "Recommended",
    desc: "Vehicle, concern, 8 parts, 4 labor",
    file: "blank-invoice-shop-work-order.pdf",
  },
  {
    id: "customer-copy",
    name: "Clean Customer Copy",
    badge: "",
    desc: "Simple, big total due, 8 parts, 4 labor",
    file: "blank-invoice-clean-customer-copy.pdf",
  },
  {
    id: "parts-counter",
    name: "Parts Counter",
    badge: "",
    desc: "14 part lines, core/deposit",
    file: "blank-invoice-parts-counter.pdf",
  },
];
const INV_BLANK_STYLE_KEY = "pc_blank_invoice_style";
function _invBlankStyleMeta(id) {
  return INV_BLANK_STYLES.find((s) => s.id === id) || INV_BLANK_STYLES[0];
}
function _invSavedBlankStyle() {
  try {
    const saved = localStorage.getItem(INV_BLANK_STYLE_KEY);
    if (saved && INV_BLANK_STYLES.some((s) => s.id === saved)) return saved;
  } catch (e) {}
  return null;
}
function _invLastBlankStyle() {
  return _invSavedBlankStyle() || INV_BLANK_STYLES[0].id;
}
function _invRememberBlankStyle(id) {
  try {
    localStorage.setItem(INV_BLANK_STYLE_KEY, id);
  } catch (e) {}
}
function _invBuildBlankPDFDoc(styleId) {
  const settings = _invCompany();
  const terms =
    settings.invoiceTerms || "Payment is due within 30 days.";
  const bizName = settings.bizName;
  const C = {
    ...INV_PDF,
    white: [255, 255, 255],
    panel: [244, 247, 249],
  };
  const X = 10,
    W = 195.9,
    R = X + W;
  const d = new (0, window.jspdf.jsPDF)({ unit: "mm", format: "letter" });
  d.setFont("helvetica", "normal");
  d.setTextColor(...C.ink);
  const header = (h, label, titleSize) => {
    const y = 8;
    d.setFillColor(...C.black);
    d.rect(X, y, W, h, "F");
    d.setFillColor(...C.accent);
    d.rect(X, y + h, W, 1.8, "F");
    const g = window.ZEMPEL_LOGO_PNG;
    let drewLogo = false;
    if (g) {
      const lh = h - 6,
        lw = (lh * g.w) / g.h;
      try {
        d.addImage(g.data, "PNG", 16, y + 3, lw, lh);
        drewLogo = true;
      } catch (e) {
        console.warn("Invoice logo failed:", e);
      }
    }
    _invDrawCompanyBlock(
      d,
      settings,
      drewLogo ? 16 + ((h - 6) * g.w) / g.h + 4 : 16,
      R - 50,
      y,
      h,
    );
    d.setFont("helvetica", "bold");
    d.setFontSize(titleSize || 22);
    d.setTextColor(...C.white);
    d.text("INVOICE", R - 7, y + h / 2 + 1, { align: "right" });
    d.setFillColor(...C.accentLt);
    d.rect(R - 7 - 26, y + h / 2 + 3.4, 26, 0.7, "F");
    if (label) {
      d.setFontSize(8);
      d.setTextColor(...C.accentLt);
      d.text(label.toUpperCase(), R - 7, y + h - 3.2, { align: "right" });
    }
    d.setTextColor(...C.ink);
    return y + h + 1.8;
  };
  const footer = () => {
    d.setFillColor(...C.accent);
    d.rect(X, 267.5, W, 0.6, "F");
    d.setFont("helvetica", "normal");
    d.setTextColor(...C.muted);
    const line = [bizName, "Owner: " + settings.bizOwner, settings.bizAddress, settings.bizPhone, settings.bizEmail, settings.bizWebsite]
      .filter(Boolean)
      .join("   |   ");
    _invFitText(d, line, W, 7.5, 5.5);
    d.text(line, X + W / 2, 272, { align: "center" });
    d.setTextColor(...C.ink);
  };
  const field = (label, x, y, w, size) => {
    d.setFont("helvetica", "normal");
    d.setFontSize(size || 8.5);
    d.setTextColor(...C.ink);
    d.text(label, x, y);
    const lw = d.getTextWidth(label) + 1.6;
    d.setDrawColor(...C.ink);
    d.setLineWidth(0.25);
    d.line(x + lw, y + 1.7, x + w, y + 1.7);
  };
  const box = (x, y, w, h, title) => {
    d.setDrawColor(...C.accent);
    d.setLineWidth(0.7);
    d.rect(x, y, w, h, "S");
    if (title) {
      d.setFont("helvetica", "bold");
      d.setFontSize(9.5);
      d.setTextColor(...C.accent);
      d.text(title.toUpperCase(), x + 3.5, y + 6);
      d.setTextColor(...C.ink);
    }
  };
  const sectionTitle = (text, y) => {
    d.setFont("helvetica", "bold");
    d.setFontSize(11);
    d.setTextColor(...C.ink);
    d.text(text, X, y);
  };
  const table = (cols, rows, y, opts) => {
    const o = opts || {},
      rowH = o.rowH || 6.5,
      headH = o.headH || 6.5,
      font = o.font || 8.5;
    let cx = X;
    d.setFillColor(...C.accent);
    d.setDrawColor(...C.grid);
    d.setLineWidth(0.2);
    for (const c of cols) {
      d.rect(cx, y, c.w, headH, "FD");
      cx += c.w;
    }
    d.setFont("helvetica", "bold");
    d.setFontSize(font);
    d.setTextColor(...C.white);
    cx = X;
    for (const c of cols) {
      d.text(c.t, cx + c.w / 2, y + headH / 2 + 1.4, { align: "center" });
      cx += c.w;
    }
    d.setTextColor(...C.ink);
    let ry = y + headH;
    for (let i = 0; i < rows; i++) {
      cx = X;
      d.setFillColor(...(i % 2 ? C.zebra : C.white));
      for (const c of cols) {
        d.rect(cx, ry, c.w, rowH, "FD");
        cx += c.w;
      }
      ry += rowH;
    }
    return ry;
  };
  const totalRow = (label, y, opts) => {
    const o = opts || {},
      x = o.x || 139.9,
      w = o.w || 66,
      h = o.h || 5.6,
      bold = !!o.bold,
      lw = 34;
    d.setFillColor(...(bold ? C.black : C.tint));
    d.setDrawColor(...C.grid);
    d.setLineWidth(0.2);
    d.rect(x, y, lw, h, "FD");
    d.rect(x + lw, y, w - lw, h, "FD");
    d.setFont("helvetica", bold ? "bold" : "normal");
    d.setFontSize(bold ? 10 : 9);
    d.setTextColor(...(bold ? C.white : C.ink));
    d.text(label, x + lw / 2, y + h / 2 + 1.3, { align: "center" });
    d.setTextColor(...C.ink);
    return y + h;
  };
  const checkbox = (label, x, y, size) => {
    d.setDrawColor(...C.ink);
    d.setLineWidth(0.3);
    d.rect(x, y - 3.4, 3.6, 3.6, "S");
    d.setFont("helvetica", "normal");
    d.setFontSize(size || 9);
    d.setTextColor(...C.ink);
    d.text(label, x + 5.2, y);
    return x + 5.2 + d.getTextWidth(label);
  };
  const signatures = (y) => {
    d.setFont("helvetica", "normal");
    d.setFontSize(9);
    d.setTextColor(...C.ink);
    d.setDrawColor(...C.ink);
    d.setLineWidth(0.25);
    d.text("Customer signature:", X + 2, y);
    d.line(X + 2 + d.getTextWidth("Customer signature:") + 2, y + 1.7, 105, y + 1.7);
    d.text("Date:", 110, y);
    d.line(121, y + 1.7, R, y + 1.7);
    const y2 = y + 7.5;
    d.text("Shop signature:", X + 2, y2);
    d.line(X + 2 + d.getTextWidth("Shop signature:") + 2, y2 + 1.7, 105, y2 + 1.7);
    d.text("Date:", 110, y2);
    d.line(121, y2 + 1.7, R, y2 + 1.7);
    return y2;
  };
  const termsLine = (x, y, maxW) => {
    d.setFont("helvetica", "normal");
    d.setTextColor(...C.muted);
    let size = 8.5,
      text = terms;
    d.setFontSize(size);
    while (size > 6.5 && d.getTextWidth(text) > maxW) {
      size -= 0.5;
      d.setFontSize(size);
    }
    while (text.length > 4 && d.getTextWidth(text) > maxW) {
      text = text.slice(0, -2).trimEnd() + "…";
    }
    d.text(text, x, y);
    d.setTextColor(...C.ink);
  };
  const paymentBlock = (ty, paidLabel) => {
    d.setFont("helvetica", "bold");
    d.setFontSize(9.5);
    d.setTextColor(...C.accent);
    d.text("PAYMENT", X, ty + 5);
    let px = X;
    px = checkbox("Cash", px, ty + 12) + 6;
    px = checkbox("Card", px, ty + 12) + 6;
    checkbox("Check #", px, ty + 12);
    field(paidLabel, X, ty + 20, 58);
    field("Balance due:", X + 64, ty + 20, 60);
    termsLine(X, ty + 27, 124);
  };

  if (styleId === "customer-copy") {
    /* B. Clean Customer Copy */
    let y = header(28, "Customer Copy", 24) + 4;
    const bh = 40;
    box(X, y, 76, bh, "Bill To");
    box(X + 80, y, 68, bh, "Vehicle");
    const tx = X + 152,
      tw = W - 152;
    d.setFillColor(...C.accent);
    d.rect(tx, y, tw, bh, "F");
    d.setFont("helvetica", "bold");
    d.setFontSize(10);
    d.setTextColor(...C.white);
    d.text("TOTAL DUE", tx + tw / 2, y + 9, { align: "center" });
    d.setFillColor(...C.white);
    d.rect(tx + 4, y + 12, tw - 8, 18, "F");
    d.setFont("helvetica", "normal");
    d.setFontSize(8);
    d.setTextColor(...C.white);
    d.text("Thank you for", tx + tw / 2, y + 34.5, { align: "center" });
    d.text("your business!", tx + tw / 2, y + 38.5, { align: "center" });
    d.setTextColor(...C.ink);
    const ly = (i) => y + 13.5 + i * 8.0;
    field("Name:", X + 3.5, ly(0), 69, 9);
    field("Phone:", X + 3.5, ly(1), 69, 9);
    field("Street:", X + 3.5, ly(2), 69, 9);
    field("City, State, ZIP:", X + 3.5, ly(3), 69, 9);
    const vx = X + 83.5;
    field("Year / Make / Model:", vx, ly(0), 61, 9);
    field("Engine:", vx, ly(1), 61, 9);
    field("Plate:", vx, ly(2), 61, 9);
    field("Mileage:", vx, ly(3), 61, 9);
    y += bh + 5;
    field("Invoice #:", X, y, 58, 9);
    field("Date issued:", X + 64, y, 58, 9);
    field("Due date:", X + 128, y, W - 128, 9);
    y += 7;
    sectionTitle("Parts", y + 3.5);
    y += 6;
    y = table(
      [
        { t: "Qty", w: 18 },
        { t: "Description", w: 109.9 },
        { t: "Unit Price", w: 32 },
        { t: "Amount", w: 36 },
      ],
      8,
      y,
      { rowH: 7, headH: 7, font: 9 },
    );
    y = totalRow("Total Parts", y, { h: 5.6 });
    y += 5;
    sectionTitle("Labor", y + 3.5);
    y += 6;
    y = table(
      [
        { t: "Hours", w: 18 },
        { t: "Description", w: 109.9 },
        { t: "$ / Hour", w: 32 },
        { t: "Amount", w: 36 },
      ],
      4,
      y,
      { rowH: 7, headH: 7, font: 9 },
    );
    const ty = y;
    let tyy = totalRow("Total Labor", ty, { h: 5.6 });
    tyy = totalRow("Subtotal", tyy, { h: 5.6 });
    tyy = totalRow("Discount", tyy, { h: 5.6 });
    tyy = totalRow("TOTAL", tyy, { h: 6, bold: true });
    d.setFont("helvetica", "normal");
    d.setFontSize(9);
    d.setTextColor(...C.ink);
    d.text("Notes:", X, ty + 6);
    d.setDrawColor(...C.grid);
    d.setLineWidth(0.25);
    d.line(X + 14, ty + 7.7, 132, ty + 7.7);
    d.line(X, ty + 15.7, 132, ty + 15.7);
    d.text("Next service due:", X, ty + 24);
    d.line(X + 32, ty + 25.7, 132, ty + 25.7);
    const fy = Math.max(tyy + 5, ty + 30);
    termsLine(X, fy, 124);
    signatures(fy + 6.5);
    footer();
    return d;
  }

  if (styleId === "parts-counter") {
    /* C. Parts Counter */
    let y = header(25, "Parts Counter") + 4;
    const bh = 27;
    box(X, y, W, bh, null);
    const ly = (i) => y + 8.5 + i * 8.2;
    field("Bill to (name):", X + 3.5, ly(0), 92);
    field("Phone:", X + 100, ly(0), 46);
    field("Invoice #:", X + 150, ly(0), W - 153.5);
    field("Vehicle (Year / Make / Model / Engine):", X + 3.5, ly(1), 110);
    field("Date:", X + 118, ly(1), 36);
    field("Due date:", X + 158, ly(1), W - 161.5);
    let px = X + 3.5;
    px = checkbox("Walk-in", px, ly(2)) + 7;
    px = checkbox("Special order", px, ly(2)) + 7;
    px = checkbox("Core charge applies", px, ly(2)) + 7;
    checkbox("Deposit taken", px, ly(2));
    y += bh + 5.5;
    sectionTitle("PARTS", y + 3.5);
    y += 5.5;
    y = table(
      [
        { t: "Qty", w: 14 },
        { t: "Part #", w: 38 },
        { t: "Part Description", w: 75.9 },
        { t: "Unit Price", w: 32 },
        { t: "Amount", w: 36 },
      ],
      14,
      y,
      { rowH: 6.8 },
    );
    y = totalRow("Total Parts", y);
    y += 5;
    sectionTitle("LABOR (if any)", y + 3.5);
    y += 5.5;
    y = table(
      [
        { t: "Labor / Operation", w: 99.9 },
        { t: "Hours", w: 28 },
        { t: "Rate ($/hr)", w: 32 },
        { t: "Amount", w: 36 },
      ],
      2,
      y,
      { rowH: 6.5 },
    );
    const ty = y;
    let tyy = totalRow("Total Labor", ty);
    tyy = totalRow("Subtotal", tyy);
    tyy = totalRow("Core / Deposit", tyy);
    tyy = totalRow("TOTAL", tyy, { bold: true });
    paymentBlock(ty, "Deposit paid:");
    signatures(Math.max(tyy + 7, ty + 34));
    footer();
    return d;
  }

  /* A. Shop Work Order (default) */
  let y = header(24, "Shop Work Order") + 3.5;
  const bh = 36;
  box(X, y, 94, bh, "Bill To");
  box(X + 98, y, W - 98, bh, "Vehicle");
  const ly = (i) => y + 12 + i * 7.0;
  field("Name:", X + 3.5, ly(0), 87);
  field("Phone:", X + 3.5, ly(1), 87);
  field("Street:", X + 3.5, ly(2), 87);
  field("City, State, ZIP:", X + 3.5, ly(3), 87);
  const vx = X + 101.5,
    vw = W - 105;
  field("Year / Make / Model / Engine:", vx, ly(0), vw);
  field("VIN:", vx, ly(1), 58);
  field("Plate:", vx + 61, ly(1), vw - 61);
  field("Odometer in:", vx, ly(2), 44);
  field("Odometer out:", vx + 47, ly(2), vw - 47);
  field("Date in:", vx, ly(3), 44);
  field("Date out:", vx + 47, ly(3), vw - 47);
  y += bh + 3;
  const ch = 14.5;
  box(X, y, 94, ch, "Customer concern");
  box(X + 98, y, W - 98, ch, "Work performed");
  d.setDrawColor(...C.grid);
  d.setLineWidth(0.25);
  for (const bx of [X, X + 98]) {
    const bw = bx === X ? 94 : W - 98;
    d.line(bx + 3.5, y + 10, bx + bw - 3.5, y + 10);
    d.line(bx + 3.5, y + 13.2, bx + bw - 3.5, y + 13.2);
  }
  y += ch + 4.5;
  field("Invoice #:", X, y, 55);
  field("Date issued:", X + 60, y, 55);
  field("Due date:", X + 120, y, W - 120);
  y += 5;
  sectionTitle("PARTS", y + 3.5);
  y += 5.5;
  y = table(
    [
      { t: "Qty", w: 14 },
      { t: "Part #", w: 34 },
      { t: "Part Description", w: 79.9 },
      { t: "Unit Price", w: 32 },
      { t: "Amount", w: 36 },
    ],
    8,
    y,
    { rowH: 6.5 },
  );
  y = totalRow("Total Parts", y, { h: 5.2 });
  y += 4;
  sectionTitle("LABOR", y + 3.5);
  y += 5.5;
  y = table(
    [
      { t: "Labor / Operation", w: 79.9 },
      { t: "Tech", w: 20 },
      { t: "Hours", w: 28 },
      { t: "Rate ($/hr)", w: 32 },
      { t: "Amount", w: 36 },
    ],
    4,
    y,
    { rowH: 6.5 },
  );
  const ty = y;
  let tyy = totalRow("Total Labor", ty, { h: 5.2 });
  tyy = totalRow("Subtotal", tyy, { h: 5.2 });
  tyy = totalRow("Discount", tyy, { h: 5.2 });
  tyy = totalRow("TOTAL", tyy, { h: 5.6, bold: true });
  paymentBlock(ty, "Amount paid:");
  y = Math.max(tyy + 4.5, ty + 32);
  d.setFont("helvetica", "normal");
  d.setFontSize(8);
  d.setTextColor(...C.muted);
  d.text(
    "Customer authorization: signature below approves the work and charges listed above.",
    X + 2,
    y,
  );
  d.setTextColor(...C.ink);
  signatures(y + 6.5);
  footer();
  return d;
}

/* Chooser sheet: sits above the editor modal so any in-progress
   invoice edits underneath are untouched. */
let _invBlankChooserReturnFocus = null;
function _invCloseBlankChooser() {
  const el = document.getElementById("invBlankChooser");
  if (el) el.remove();
  document.removeEventListener("keydown", _invBlankChooserKeys, true);
  if (
    _invBlankChooserReturnFocus &&
    document.contains(_invBlankChooserReturnFocus)
  ) {
    _invBlankChooserReturnFocus.focus();
  }
  _invBlankChooserReturnFocus = null;
}
function _invBlankChooserKeys(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    _invCloseBlankChooser();
    return;
  }
  if (e.key !== "Tab") return;
  const el = document.getElementById("invBlankChooser");
  if (!el) return;
  const focusables = Array.from(
    el.querySelectorAll("button:not([disabled])"),
  );
  if (!focusables.length) return;
  const first = focusables[0],
    last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
function printBlankInvoice() {
  _invCloseBlankChooser();
  _invBlankChooserReturnFocus = document.activeElement;
  const savedStyle = _invSavedBlankStyle();
  const last = savedStyle || INV_BLANK_STYLES[0].id;
  const overlay = document.createElement("div");
  overlay.id = "invBlankChooser";
  overlay.className = "inv-blank-overlay";
  overlay.innerHTML = `
    <div class="inv-blank-sheet" role="dialog" aria-modal="true" aria-labelledby="invBlankTitle">
      <div class="inv-blank-head">
        <div>
          <h3 id="invBlankTitle" class="inv-blank-title">Print blank invoice</h3>
          <p class="inv-blank-sub">Pick a style — it prints blank for handwriting and saves nothing.</p>
        </div>
        <button type="button" class="inv-close-btn" data-inv-blank-close aria-label="Close print style chooser"><span aria-hidden="true">&times;</span></button>
      </div>
      <div class="inv-blank-options">
        ${INV_BLANK_STYLES.map(
          (s) => `
          <button type="button" class="inv-blank-option${s.id === last ? " is-last" : ""}" data-inv-blank-style="${s.id}" aria-label="Print blank invoice: ${s.name} — ${s.desc}">
            <span class="inv-blank-option-main">
              <span class="inv-blank-option-name">${s.name}${s.badge ? ` <span class="inv-blank-badge">${s.badge}</span>` : ""}${s.id === savedStyle ? ` <span class="inv-blank-badge inv-blank-badge-last">Last used</span>` : ""}</span>
              <span class="inv-blank-option-desc">${s.desc}</span>
            </span>
            <span class="inv-blank-option-print" aria-hidden="true"><i class="ph-bold ph-printer"></i> Print</span>
          </button>`,
        ).join("")}
      </div>
      <button type="button" class="inv-blank-cancel" data-inv-blank-close>Cancel</button>
    </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest("[data-inv-blank-close]")) {
      _invCloseBlankChooser();
      return;
    }
    const btn = e.target.closest("[data-inv-blank-style]");
    if (btn) _invPrintBlankStyle(btn.getAttribute("data-inv-blank-style"));
  });
  document.addEventListener("keydown", _invBlankChooserKeys, true);
  const initial =
    overlay.querySelector(`[data-inv-blank-style="${last}"]`) ||
    overlay.querySelector("[data-inv-blank-style]");
  if (initial) initial.focus();
}
function _invPrintBlankStyle(styleId) {
  const meta = _invBlankStyleMeta(styleId);
  _invRememberBlankStyle(meta.id);
  _invCloseBlankChooser();
  // Open the tab inside the click handler so popup blockers allow it,
  // then point it at the PDF once the library has loaded. This never
  // creates or saves a record.
  const printWindow = window.open("", "_blank");
  window.PCLib.load("jspdf")
    .then(function () {
      const doc = _invBuildBlankPDFDoc(meta.id);
      if (!doc) {
        if (printWindow) printWindow.close();
        return;
      }
      doc.autoPrint();
      const url = doc.output("bloburl");
      if (printWindow) {
        printWindow.location.href = url;
      } else {
        // Popup blocked: fall back to downloading the blank PDF.
        doc.save(meta.file);
        showToast(
          "Blank invoice PDF downloaded — print it and fill it in by hand",
          "success",
        );
      }
    })
    .catch(function (err) {
      if (printWindow) printWindow.close();
      console.error("[printBlankInvoice]", err);
      showToast(
        "Couldn't build the blank invoice — check connection",
        "danger",
      );
    });
}

async function shareInvoiceRecord(e) {
  await window.PCLib.load("jspdf");
  const t = getDB().invoices.find((t) => t.id === e);
  if (!t) return;
  const { total: n } = _invTotals(t),
    i = getAppSettings(),
    o = `Invoice ${t.number} from ${i.bizName || "Zempel Auto"} — $${n.toFixed(2)}, due ${_invFmtDate(t.dueDate)}.`;
  if (!(!navigator.share || !navigator.canShare)) {
    const e = _invBuildPDFDoc(t);
    if (e)
      try {
        const n = e.output("blob"),
          i = new File([n], `${t.number}.pdf`, { type: "application/pdf" });
        if (navigator.canShare({ files: [i] }))
          return (
            await navigator.share({
              title: `Invoice ${t.number}`,
              text: o,
              files: [i],
            }),
            void showToast("Invoice shared", "success")
          );
      } catch (e) {
        if (e && "AbortError" === e.name) return;
        console.warn(
          "[shareInvoiceRecord] navigator.share failed, falling back:",
          e,
        );
      }
  }
  (generateInvoicePDF(e, !1),
    showToast(
      "Sharing not supported here — PDF downloaded. Use Email or Text below to send it.",
      "info",
    ));
}
function emailInvoiceRecord(e) {
  const t = getDB().invoices.find((t) => t.id === e);
  if (!t) return;
  const { total: n } = _invTotals(t),
    i = getAppSettings(),
    o = encodeURIComponent(
      `Invoice ${t.number} from ${i.bizName || "Zempel Auto"}`,
    ),
    s = encodeURIComponent(
      `Hi ${t.customerName || ""},\n\nYour invoice ${t.number} for $${n.toFixed(2)} is ready. Due ${_invFmtDate(t.dueDate)}.\n\n${t.notes || ""}\n\n${i.bizName || "Zempel Auto"}\n${i.bizPhone || ""} ${i.bizEmail || ""}`,
    );
  (generateInvoicePDF(e, !1),
    showToast(
      "PDF downloaded — attach it in the email that just opened",
      "info",
    ),
    (window.location.href = `mailto:${t.customerEmail || ""}?subject=${o}&body=${s}`));
}
function smsInvoiceRecord(e) {
  const t = getDB().invoices.find((t) => t.id === e);
  if (!t) return;
  const { total: n } = _invTotals(t),
    i = getAppSettings(),
    o = encodeURIComponent(
      `${i.bizName || "Zempel Auto"}: Invoice ${t.number} for $${n.toFixed(2)} is ready, due ${_invFmtDate(t.dueDate)}. Questions? ${i.bizPhone || i.bizEmail || ""}`,
    );
  window.location.href = `sms:${t.customerPhone || ""}?body=${o}`;
}
const _invLookup = {
  menu: null,
  input: null,
  items: [],
  active: -1,
  token: 0,
  timer: null,
  abort: null,
};
function _invNorm(e) {
  return String(null == e ? "" : e)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
function _invSearchLocal(e) {
  const t = getDB(),
    n = e.toLowerCase().split(/\s+/).filter(Boolean),
    i = _invNorm(e),
    o = (e) =>
      n.every((t) => e.includes(t)) ||
      (i.length >= 3 && _invNorm(e).includes(i)),
    s = (e) => {
      const t = _invNorm(e);
      return t && t === i ? 0 : t && t.startsWith(i) ? 1 : 2;
    },
    a = [],
    l = new Set();
  return (
    (t.inventory || []).forEach((e) => {
      const t = [e.partNumber, e.name, e.brand, e.barcode, e.category]
        .join(" ")
        .toLowerCase();
      o(t) &&
        (l.add(_invNorm(e.partNumber)),
        a.push({
          src: "Inventory",
          rank: s(e.partNumber),
          description: e.name || "",
          partNumber: e.partNumber || "",
          brand: e.brand || "",
          price: Number(e.price) || 0,
          stock: Number(e.stock),
        }));
    }),
    (t.retailerPrices || []).forEach((e) => {
      if (!e || l.has(_invNorm(e.partNumber))) return;
      if (!o([e.partNumber, e.name].join(" ").toLowerCase())) return;
      const t = [
        e.rockauto,
        e.oreilly,
        e.napa,
        e.autozone,
        e.advance,
        e.carquest,
      ]
        .map(Number)
        .filter((e) => e > 0);
      a.push({
        src: "Price book",
        rank: s(e.partNumber) + 0.5,
        description: e.name || "",
        partNumber: e.partNumber || "",
        brand: "",
        price: Number(e.ourPrice) || 0,
        marketLow: t.length ? Math.min.apply(null, t) : 0,
      });
    }),
    a.sort((e, t) => e.rank - t.rank || (t.stock > 0) - (e.stock > 0)),
    a.slice(0, 8)
  );
}
function _invExternalEnabled() {
  try {
    return !!getAppSettings().partsLookupEnabled;
  } catch (e) {
    return !1;
  }
}
async function _invSearchExternal(e, t) {
  return [];
  const n =
    window.__PARTS_LOOKUP_URL ||
    ("undefined" != typeof RockAutoFetch && RockAutoFetch.CONFIG.baseUrl);
  if (!n) return [];
  const i = await fetch(
    new URL("/v1/parts/search", n).toString() + "?q=" + encodeURIComponent(e),
    { signal: t, headers: { Accept: "application/json" }, credentials: "omit" },
  );
  if (!i.ok) return [];
  const o = await i.json();
  return (Array.isArray(o.results) ? o.results : []).slice(0, 8).map((e) => ({
    src: String(e.supplier || "Supplier"),
    description: String(e.description || ""),
    partNumber: String(e.partNumber || ""),
    brand: String(e.brand || ""),
    price: Number(e.price) || 0,
    available: e.available,
  }));
}
function _invLookupHide() {
  (_invLookup.menu && (_invLookup.menu.remove(), (_invLookup.menu = null)),
    (_invLookup.items = []),
    (_invLookup.active = -1),
    _invLookup.token++,
    _invLookup.abort && (_invLookup.abort.abort(), (_invLookup.abort = null)));
}
function _invLookupRender(e, t, n) {
  if (!_invLookup.menu) {
    const t = document.createElement("div");
    ((t.id = "invLookupMenu"),
      t.setAttribute("role", "listbox"),
      (t.style.cssText =
        "position:absolute;left:0;right:0;top:100%;z-index:80;margin-top:4px;max-height:260px;overflow-y:auto;background:#0f172a;border:1px solid #334155;border-radius:10px;box-shadow:0 12px 28px rgba(0,0,0,.55)"),
      t.addEventListener("mousedown", (e) => {
        const t = e.target.closest("[data-i]");
        t && (e.preventDefault(), _invLookupPick(Number(t.dataset.i)));
      }),
      (e.style.position = "relative"),
      e.appendChild(t),
      (_invLookup.menu = t));
  }
  const i = _invLookup.menu;
  if (
    ((i.textContent = ""),
    (_invLookup.items = t),
    t.forEach((e, t) => {
      const n = document.createElement("div");
      ((n.dataset.i = t),
        n.setAttribute("role", "option"),
        (n.style.cssText =
          "padding:8px 10px;cursor:pointer;border-bottom:1px solid #1e293b;" +
          (t === _invLookup.active ? "background:#1e293b;" : "")));
      const o = document.createElement("div");
      o.style.cssText =
        "display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#fff";
      const s = document.createElement("span");
      s.textContent = e.description || e.partNumber || "Part";
      const a = document.createElement("span");
      ((a.style.cssText = "color:#4ade80;font-weight:600;white-space:nowrap"),
        (a.textContent = e.price > 0 ? "$" + e.price.toFixed(2) : ""),
        o.append(s, a));
      const l = document.createElement("div");
      l.style.cssText = "font-size:11px;color:#94a3b8;margin-top:2px";
      const r = [e.partNumber, e.brand, e.src];
      ("Inventory" === e.src &&
        isFinite(e.stock) &&
        r.push(e.stock > 0 ? e.stock + " in stock" : "OUT OF STOCK"),
        e.marketLow && r.push("market low $" + e.marketLow.toFixed(2)),
        !1 === e.available && r.push("unavailable"),
        (l.textContent = r.filter(Boolean).join("  ·  ")),
        "Inventory" === e.src &&
          isFinite(e.stock) &&
          e.stock <= 0 &&
          (l.style.color = "#f87171"),
        n.append(o, l),
        i.appendChild(n));
    }),
    n)
  ) {
    const e = document.createElement("div");
    ((e.style.cssText = "padding:7px 10px;font-size:11px;color:#64748b"),
      (e.textContent = n),
      i.appendChild(e));
  }
  t.length || n || _invLookupHide();
}
function _invLookupPick(e) {
  const t = _invLookup.items[e],
    n = _invLookup.input;
  if (!t || !n) return;
  const i = n.closest(".inv-line-row");
  if ((_invLookupHide(), !i)) return;
  ((i.querySelector(".inv-li-desc").value = t.description),
    (i.querySelector(".inv-li-part").value = t.partNumber),
    t.price > 0 &&
      (i.querySelector(".inv-li-price").value = t.price.toFixed(2)));
  const o = i.querySelector(".inv-li-qty");
  (Number(o.value) || (o.value = 1),
    "Inventory" === t.src &&
      isFinite(t.stock) &&
      t.stock <= 0 &&
      showToast(t.partNumber + " shows 0 in stock", "warning"),
    o.focus(),
    o.select(),
    _invUpdateTotals());
}
async function _invLookupRun(e) {
  const t = e.closest(".inv-line-row"),
    n = e.value.trim();
  if (!t || n.length < 2) return void _invLookupHide();
  _invLookup.input = e;
  const i = ++_invLookup.token;
  _invLookup.abort && (_invLookup.abort.abort(), (_invLookup.abort = null));
  const o = _invSearchLocal(n);
  _invLookup.active = -1;
  const s = _invExternalEnabled();
  if (
    (_invLookupRender(
      t,
      o,
      s
        ? "Searching supplier catalog…"
        : o.length
          ? ""
          : "No match in inventory — keep typing to enter it manually",
    ),
    !s)
  )
    return;
  const a = new AbortController();
  _invLookup.abort = a;
  try {
    const e = await _invSearchExternal(n, a.signal);
    if (i !== _invLookup.token) return;
    _invLookupRender(t, o.concat(e), e.length ? "" : "No supplier results");
  } catch (e) {
    if (i !== _invLookup.token || (e && "AbortError" === e.name)) return;
    _invLookupRender(t, o, "Supplier catalog unavailable");
  }
}
function invoiceSettingsCardHtml() {
  const e = getAppSettings();
  return `\n    <div class="glass-card rounded-2xl p-6">\n      <h3 class="text-base font-bold text-white mb-5 flex items-center gap-2">\n        <i class="ph-bold ph-receipt text-cyan-400"></i> Invoicing\n      </h3>\n      <div class="space-y-3">\n        <div>\n          <label class="text-xs text-slate-400 mb-1 block">Default due period (days)</label>\n          <input id="inv_set_dueDays" type="number" min="1" value="${e.invoiceDueDays || 30}" class="glass-input w-full px-3 py-2.5 rounded-lg text-sm text-white">\n        </div>\n        <div>\n          <label class="text-xs text-slate-400 mb-1 block">Default notes to customer</label>\n          <textarea id="inv_set_notes" rows="2" class="glass-input w-full px-3 py-2.5 rounded-lg text-sm text-white">${e.invoiceNotes || "Thank you for your business!"}</textarea>\n        </div>\n        <div>\n          <label class="text-xs text-slate-400 mb-1 block">Default terms</label>\n          <textarea id="inv_set_terms" rows="2" class="glass-input w-full px-3 py-2.5 rounded-lg text-sm text-white">${e.invoiceTerms || "Payment due within 30 days of invoice date."}</textarea>\n        </div>\n        <p class="text-[11px] text-slate-500">Business name, logo, phone, email, and address come from your Business Profile above — invoices reuse those automatically.</p>\n        <button onclick="saveInvoiceSettings()" class="btn-primary w-full py-2.5 rounded-lg text-sm font-semibold text-white mt-1">Save Invoice Defaults</button>\n      </div>\n    </div>\n  `;
}
function saveInvoiceSettings() {
  (saveAppSettings({
    invoiceDueDays:
      parseInt(document.getElementById("inv_set_dueDays").value) || 30,
    invoiceNotes: document.getElementById("inv_set_notes").value,
    invoiceTerms: document.getElementById("inv_set_terms").value,
  }),
    showToast("Invoice defaults saved", "success"));
}
!(function () {
  if ("undefined" == typeof document || document.__invLookupBound) return;
  document.__invLookupBound = !0;
  const e = (e) => e && e.matches && e.matches(".inv-li-desc, .inv-li-part");
  (document.addEventListener("input", (t) => {
    if (t.target && t.target.closest && t.target.closest("#invoiceForm"))
      _invUpdateTotals();
    if (!e(t.target)) return;
    clearTimeout(_invLookup.timer);
    const n = _invExternalEnabled() ? 300 : 80;
    _invLookup.timer = setTimeout(() => _invLookupRun(t.target), n);
  }),
    document.addEventListener(
      "keydown",
      (t) => {
        if (!_invLookup.menu || !e(t.target)) return;
        const n = _invLookup.items.length;
        if ("ArrowDown" === t.key || "ArrowUp" === t.key) {
          if (!n) return;
          (t.preventDefault(),
            (_invLookup.active =
              "ArrowDown" === t.key
                ? Math.min(n - 1, _invLookup.active + 1)
                : Math.max(0, _invLookup.active - 1)),
            Array.from(_invLookup.menu.querySelectorAll("[data-i]")).forEach(
              (e, t) => {
                ((e.style.background =
                  t === _invLookup.active ? "#1e293b" : ""),
                  t === _invLookup.active &&
                    e.scrollIntoView({ block: "nearest" }));
              },
            ));
        } else
          "Enter" === t.key && _invLookup.active >= 0
            ? (t.preventDefault(), _invLookupPick(_invLookup.active))
            : "Escape" === t.key && (t.stopPropagation(), _invLookupHide());
      },
      !0,
    ),
    document.addEventListener("mousedown", (t) => {
      !_invLookup.menu ||
        _invLookup.menu.contains(t.target) ||
        e(t.target) ||
        _invLookupHide();
    }));
})();
