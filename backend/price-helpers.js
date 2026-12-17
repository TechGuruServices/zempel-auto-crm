/* eBay-only competitor pricing helpers (v3.7.30).
   Exact match = normalized part number appears in the listing title
   (and brand, when known). No invented prices; no match = null stats. */
export const normPart = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const normText = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const EXCLUDE = /\b(accessory|accessories|cover only|case only|sticker|decal|poster|manual only|empty box|box only|for parts only lot)\b/i;

export function ebayListing(item) {
  const price = Number(item?.price?.value);
  if (!(price > 0) || item?.price?.currency && item.price.currency !== 'USD') return null;
  const ship = Number(item?.shippingOptions?.[0]?.shippingCost?.value);
  const shipping = Number.isFinite(ship) && ship >= 0 ? ship : null;
  return {
    itemId: item.itemId || null,
    title: item.title || '',
    price: Math.round(price * 100) / 100,
    shipping,
    total: Math.round((price + (shipping || 0)) * 100) / 100,
    condition: item.condition || null,
    seller: item.seller?.username || null,
    url: item.itemWebUrl || null,
  };
}

export function exactEbayListings(payload, partNumber, brand) {
  const want = normPart(partNumber);
  const wantBrand = normText(brand);
  if (!want) return [];
  const partMatches = (payload?.itemSummaries || []).filter(it => {
    const title = String(it?.title || '');
    return !EXCLUDE.test(title) && normText(title).includes(want);
  });
  // Brand is a preference, not a hard gate: many exact part-# listings omit
  // the brand from the title (the deployed /v1/market-price query that
  // returned n=25 for 515063 does not require it). Prefer brand matches;
  // fall back to exact part-# matches rather than reporting no match.
  const brandMatches = wantBrand
    ? partMatches.filter(it => normText(it?.title).includes(wantBrand)) : partMatches;
  return (brandMatches.length ? brandMatches : partMatches)
    .map(ebayListing).filter(Boolean)
    .sort((a, b) => a.total - b.total);
}

export function ebayStats(listings, date = new Date()) {
  if (!listings.length) return null;
  const totals = listings.map(l => l.total).sort((a, b) => a - b);
  const mid = Math.floor(totals.length / 2);
  const median = totals.length % 2 ? totals[mid] : (totals[mid - 1] + totals[mid]) / 2;
  const mean = totals.reduce((a, b) => a + b, 0) / totals.length;
  const r2 = (n) => Math.round(n * 100) / 100;
  return {
    avg: r2(median), mean: r2(mean),
    low: totals[0], high: totals[totals.length - 1],
    n: totals.length, date: date.toISOString().slice(0, 10),
    fetchedAt: date.toISOString(),
  };
}
