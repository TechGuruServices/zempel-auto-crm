/* PriceSync v3.7.29 — eBay-only competitor pricing.
   Refresh calls worker /ebay-prices (eBay Browse API, exact brand+part#
   match, price+shipping). Stats: median avg, low, high, n, date.
   No eBay keys on worker -> connect hint, no prices invented. */
(function(){
'use strict';
function db(){try{return window.getDB()}catch(e){return null}}
function save(d){if(window.saveDB)window.saveDB(d)}
function toast(m,t){if(window.showToast)window.showToast(m,t||'success')}
function brandFor(d,pn){var inv=d&&(d.inventory||[]).find(function(i){return i.partNumber===pn});return inv?(inv.brand||''):''}
async function fetchEbay(pn,brand){
  var tok='';try{tok=localStorage.getItem('partscommand_token')||sessionStorage.getItem('partscommand_token')||''}catch(e){}
  var h={};if(tok)h.Authorization='Bearer '+tok;
  var u='https://parts-command-api.techguruofficial.workers.dev/ebay-prices?partNumber='+encodeURIComponent(pn)+'&refresh=1';
  if(brand)u+='&brand='+encodeURIComponent(brand);
  var r=await fetch(u,{headers:h});
  var data=await r.json().catch(function(){return{}});
  if(!r.ok)throw new Error(data.error||('eBay fetch failed: '+r.status));
  return data;
}
function apply(row,data){
  row.ebayConfigured=!!data.configured;
  if(data.stats){row.ebay=data.stats;row.ebayListings=data.listings||[];row.lastFetched=data.fetchedAt||new Date().toISOString();row.fetchedAt=row.lastFetched;row.source='ebay';return 1}
  if(data.configured){row.ebay=null;row.ebayListings=[];row.lastFetched=data.fetchedAt||new Date().toISOString()}
  return 0;
}
function ebayHint(){
  if(!document.body.textContent.includes('Price Comparison'))return;
  if(document.getElementById('pc-ebay-hint'))return;
  var d=db();if(!d)return;
  var known=(d.retailerPrices||[]).some(function(r){return r.ebayConfigured===true});
  var unknown=(d.retailerPrices||[]).some(function(r){return r.ebayConfigured===false});
  if(known||!unknown)return;
  var table=document.querySelector('table');if(!table)return;
  var div=document.createElement('div');div.id='pc-ebay-hint';
  div.className='glass-card rounded-xl p-3 mb-4 text-xs text-amber-300';
  div.textContent='Connect eBay for live pricing: check the existing eBay keyset secrets on the parts-command-api worker. Until then eBay columns show —.';
  table.closest('.glass-card').parentNode.insertBefore(div,table.closest('.glass-card'));
}
function addRefreshButtons(){
  ebayHint();
  if(!document.body.textContent.includes('Price Comparison'))return;
  var addBtn=document.querySelector('button[onclick*="openAddRetailerPrice"]');
  if(addBtn&&addBtn.parentNode&&!document.getElementById('pc-refresh-all-prices')){
    var b=document.createElement('button');b.id='pc-refresh-all-prices';
    b.className='glass-input px-4 py-2.5 rounded-lg text-sm text-cyan-300 flex items-center gap-2 whitespace-nowrap border border-cyan-400/30 min-h-[44px]';
    b.textContent='Refresh eBay Prices';
    b.onclick=async function(){
      var d=db();if(!d||!(d.retailerPrices||[]).length){toast('No parts to refresh','warning');return}
      b.disabled=true;var updated=0,configured=null;
      for(var i=0;i<d.retailerPrices.length;i++){
        var row=d.retailerPrices[i];b.textContent='Refreshing '+(i+1)+'/'+d.retailerPrices.length;
        try{var data=await fetchEbay(row.partNumber,brandFor(d,row.partNumber));configured=data.configured;if(apply(row,data))updated++}catch(e){toast(e.message,'danger')}
        await new Promise(function(r){setTimeout(r,400)});
      }
      save(d);b.disabled=false;b.textContent='Refresh eBay Prices';
      toast(configured===false?'eBay not connected yet — add worker secrets':updated?('eBay prices updated for '+updated+' part(s)'):'No exact eBay matches found',updated?'success':'warning');
      if(window.renderView)window.renderView();
    };
    addBtn.parentNode.insertBefore(b,addBtn.nextSibling);
  }
  document.querySelectorAll('table tbody tr').forEach(function(tr){
    if(tr.dataset.refreshBtn)return;
    var mono=tr.querySelector('.font-mono');if(!mono)return;
    var pn=mono.textContent.trim();if(!pn)return;
    tr.dataset.refreshBtn='1';
    var btn=document.createElement('button');
    btn.className='ml-2 text-cyan-400 text-xs underline min-h-[44px] px-1';btn.textContent='Refresh';
    btn.title='Refresh eBay prices for '+pn;
    btn.onclick=async function(ev){
      ev.stopPropagation();btn.textContent='...';
      try{
        var d=db(),row=d&&(d.retailerPrices||[]).find(function(x){return x.partNumber===pn});
        if(row){var data=await fetchEbay(pn,brandFor(d,pn));var found=apply(row,data);save(d);
          toast(data.configured===false?'eBay not connected yet':found?('eBay prices updated for '+pn):('No exact eBay match for '+pn),found?'success':'warning');
          if(window.renderView)window.renderView();return}
      }catch(e){toast(e.message||'Fetch failed','danger')}
      btn.textContent='Refresh';
    };
    mono.parentNode.appendChild(btn);
  });
}
function init(){new MutationObserver(function(){clearTimeout(window._pcPriceSyncT);window._pcPriceSyncT=setTimeout(addRefreshButtons,500)}).observe(document.body,{childList:true,subtree:true});addRefreshButtons()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,800)});else setTimeout(init,800);
window.pcFetchEbayPrices=fetchEbay;
})();
