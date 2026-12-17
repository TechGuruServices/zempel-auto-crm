import { test } from 'node:test';
import assert from 'node:assert';
import { exactEbayListings, ebayStats } from '../price-helpers.js';
const item=(title,price,ship=0,extra={})=>({itemId:title,title,price:{value:String(price),currency:'USD'},
 shippingOptions:[{shippingCost:{value:String(ship),currency:'USD'}}],condition:'New',
 seller:{username:'seller1'},itemWebUrl:'https://www.ebay.com/itm/1',...extra});
const payload={itemSummaries:[
 item('MOOG 515063 Wheel Bearing Hub Assembly',88.79,0),
 item('Moog 515063 hub new',79.99,10),
 item('MOOG 515064 different part',50),
 item('515063 sticker decal',3),
 item('Generic 515063 hub',60,5),
 item('MOOG 515063 hub EUR',70,0,{price:{value:'70',currency:'EUR'}})]};
test('exact brand+part filter, shipping in total, sorted',()=>{
 const l=exactEbayListings(payload,'515063','MOOG');
 assert.equal(l.length,2); assert.equal(l[0].total,88.79); assert.equal(l[1].total,89.99);
 assert.equal(l[0].seller,'seller1'); assert.equal(l[0].condition,'New');
});
test('no brand: number-only exact, accessories excluded',()=>{
 assert.equal(exactEbayListings(payload,'515063','').length,3);
 assert.equal(exactEbayListings(payload,'999999','').length,0);
});
test('stats median/mean/range/n/date, empty null',()=>{
 const s=ebayStats(exactEbayListings(payload,'515063','MOOG'),new Date('2026-12-15T12:00:00Z'));
 assert.deepEqual([s.avg,s.low,s.high,s.n,s.date],[89.39,88.79,89.99,2,'2026-12-15']);
 assert.equal(ebayStats([]),null);
});
test('brand omitted from titles: exact part# fallback, not zero (515063 regression)',()=>{
 const p={itemSummaries:[item('515063 Wheel Bearing Hub Assembly',102.45),item('Front Hub 515063 New',123.98)]};
 const l=exactEbayListings(p,'515063','MOOG');
 assert.equal(l.length,2); assert.equal(ebayStats(l).n,2);
});
