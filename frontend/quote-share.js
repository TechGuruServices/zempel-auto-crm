/* Quote share link (v3.7.27): payload carries the company header
   block from Business Profile (exact Zempel defaults where blank)
   so the printed quote always shows shop name/owner/address/phone. */
(function () {
  "use strict";
  var DEFAULTS = {
    bizName: "ZEMPEL AUTO",
    bizOwner: "Darwin Zempel",
    bizPhone: "(406) 529-8595",
    bizEmail: "darwinzempel@icloud.com",
    bizAddress: "38742 Holt Dr Ravalli, MT 59863",
    bizWebsite: "https://zempelauto.techguruofficial.us/",
  };
  function company() {
    var s = {};
    try {
      s = (typeof window.getAppSettings === "function" && window.getAppSettings()) || {};
    } catch (e) {}
    var out = {};
    for (var k in DEFAULTS) out[k] = String(s[k] || "").trim() ? s[k] : DEFAULTS[k];
    return out;
  }
  function build(id) {
    var db;
    try {
      db = typeof window.getDB === "function" ? window.getDB() : { sales: [], customers: [], vehicles: [] };
    } catch (e) {
      db = { sales: [], customers: [], vehicles: [] };
    }
    var sale = (db.sales || []).find(function (s) { return s.id === id; });
    if (!sale) return null;
    var cust = (db.customers || []).find(function (c) { return c.id === sale.customerId; });
    var veh = (db.vehicles || []).find(function (v) { return v.id === sale.vehicleId; });
    var payload = {
      id: sale.id,
      date: sale.date || new Date().toLocaleDateString(),
      customer: cust ? cust.name : "Valued Customer",
      customerPhone: cust ? cust.phone || "" : "",
      customerAddress: cust ? cust.address || "" : "",
      vehicle: veh ? veh.year + " " + veh.make + " " + veh.model : "",
      items: (sale.lineItems || []).map(function (it) {
        return { name: it.name, qty: it.qty, unitPrice: it.unitPrice, desc: it.desc || "" };
      }),
      labor: Number(sale.laborCost || sale.labor || 0),
      total: Number(sale.total || 0),
      company: company(),
    };
    var encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    return location.origin + location.pathname.replace(/[^/]*$/, "") + "quote#" + encoded;
  }
  window.pcShareQuote = function (id) {
    var url = build(id);
    if (!url) {
      if (typeof window.showToast === "function") window.showToast("Could not build quote link", "danger");
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        function () {
          if (typeof window.showToast === "function")
            window.showToast("Quote link copied! Share it with the customer.", "success");
        },
        function () { prompt("Copy this quote link:", url); }
      );
    } else {
      prompt("Copy this quote link:", url);
    }
  };
  window.pcQuoteCompany = company;
  console.log("[QuoteShare] Initialized");
})();
