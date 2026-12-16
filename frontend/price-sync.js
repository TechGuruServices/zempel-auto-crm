/* PriceSync v3.7.28 — live competitor refresh.
   Real prices only: a fetched value is stored only when > 0 and not the
   known $2.00 placeholder the old NAPA parser produced. O'Reilly/Carquest
   have no live source in the /prices endpoint, so they are never written
   here (manual entry only). */
(function(){
'use strict';
var RETAILERS=['rockauto','napa','autozone','advance'];
function db(){try{return window.getDB()}catch(e){return null}}
function save(d){if(window.saveDB)window.saveDB(d)}
function toast(m,t){if(window.showToast)window.showToast(m,t||'success')}
function clean(v,manual){v=Number(v)||0;if(v<=0)return 0;if(v===2&&!manual)return 0;return v}
async function fetchPrices(pn){
  var tok='';try{tok=localStorage.getItem('partscommand_token')||sessionStorage.getItem('partscommand_token')||''}catch(e){}
  var h={};if(tok)h.Authorization='Bearer '+tok;
  var r=await fetch('https://parts-command-api.techguruofficial.workers.dev/prices?partNumber='+encodeURIComponent(pn),{headers:h});
  if(!r.ok)throw new Error('Price fetch failed: '+r.status);
  return r.json();
}
function apply(row,data){
  var found=0;
  RETAILERS.forEach(function(k){var v=clean(data[k],row.manualPrices);if(v>0){row[k]=v;found++}});
  if(found){row.lastFetched=new Date().toISOString();row.fetchedAt=row.lastFetched;row.source='live'}
  return found;
}
function enhanceAddForm(){
  if(typeof window.openAddRetailerPrice!=='function'){setTimeout(enhanceAddForm,2000);return}
  if(window.openAddRetailerPrice.__pcSync)return;
  var orig=window.openAddRetailerPrice;
  window.openAddRetailerPrice=function(){
    orig.call(this);
    setTimeout(function(){
      var sel=document.querySelector('select[name="partNumber"]');
      if(!sel||sel.dataset.liveBound)return;sel.dataset.liveBound='1';
      var b=document.createElement('button');b.type='button';
      b.className='mt-2 w-full py-2.5 rounded-lg text-sm font-medium text-cyan-400 border border-cyan-400/30 min-h-[44px]';
      b.textContent='Fetch Live Prices (RockAuto/NAPA/AutoZone/Advance)';
      b.onclick=async function(){
        if(!sel.value){toast('Select a part first','warning');return}
        b.disabled=true;b.textContent='Fetching...';
        try{
          var data=await fetchPrices(sel.value),form=sel.closest('form'),c=0;
          RETAILERS.forEach(function(k){var inp=form&&form.querySelector('input[name="'+k+'"]');var v=clean(data[k],false);if(inp&&v>0){inp.value=v.toFixed(2);c++}});
          toast(c?('Found '+c+' live price'+(c>1?'s':'')+' for '+sel.value):'No live prices found — enter prices manually',c?'success':'warning');
        }catch(e){toast('Failed to fetch prices','danger')}
        b.disabled=false;b.textContent='Fetch Live Prices (RockAuto/NAPA/AutoZone/Advance)';
      };
      sel.parentNode.appendChild(b);
    },300);
  };
  window.openAddRetailerPrice.__pcSync=true;
}
function addRefreshButtons(){
  if(!document.body.textContent.includes('Price Comparison'))return;
  var addBtn=document.querySelector('button[onclick*="openAddRetailerPrice"]');
  if(addBtn&&addBtn.parentNode&&!document.getElementById('pc-refresh-all-prices')){
    var b=document.createElement('button');b.id='pc-refresh-all-prices';
    b.className='glass-input px-4 py-2.5 rounded-lg text-sm text-cyan-300 flex items-center gap-2 whitespace-nowrap border border-cyan-400/30 min-h-[44px]';
    b.textContent='Refresh All Live';
    b.onclick=async function(){
      var d=db();if(!d||!(d.retailerPrices||[]).length){toast('No parts to refresh','warning');return}
      b.disabled=true;var updated=0;
      for(var i=0;i<d.retailerPrices.length;i++){
        var row=d.retailerPrices[i];b.textContent='Refreshing '+(i+1)+'/'+d.retailerPrices.length;
        try{if(apply(row,await fetchPrices(row.partNumber)))updated++}catch(e){}
        await new Promise(function(r){setTimeout(r,400)});
      }
      save(d);b.disabled=false;b.textContent='Refresh All Live';
      toast(updated?('Updated live prices for '+updated+' part(s)'):'No live prices found — prices unchanged',updated?'success':'warning');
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
    btn.title='Refresh live prices for '+pn;
    btn.onclick=async function(ev){
      ev.stopPropagation();btn.textContent='...';
      try{
        var d=db(),row=d&&(d.retailerPrices||[]).find(function(x){return x.partNumber===pn});
        if(row){var found=apply(row,await fetchPrices(pn));save(d);
          toast(found?('Prices updated for '+pn):('No live prices found for '+pn),found?'success':'warning');
          if(window.renderView)window.renderView();return}
      }catch(e){toast('Fetch failed','danger')}
      btn.textContent='Refresh';
    };
    mono.parentNode.appendChild(btn);
  });
}
function init(){enhanceAddForm();new MutationObserver(function(){clearTimeout(window._pcPriceSyncT);window._pcPriceSyncT=setTimeout(addRefreshButtons,500)}).observe(document.body,{childList:true,subtree:true});addRefreshButtons()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,800)});else setTimeout(init,800);
window.pcFetchLivePrices=fetchPrices;
})();
