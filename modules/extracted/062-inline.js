
/* Index65 targeted fix: Reports > Cost of Sales uses the same live Supabase COGS as Inventory. */
(()=>{
 const $=id=>document.getElementById(id);
 let pending=0,writing=false,lastKey='';
 const safe=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const num=x=>Number(x)||0;
 const cash=x=>num(x).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
 const choose=(x,...keys)=>{for(const k of keys){if(x&&x[k]!==null&&x[k]!==undefined&&x[k]!=='')return num(x[k])}return 0};
 const company=()=>window.finsightOnline?.companyId||(typeof state!=='undefined'?(state.company?.id||state.companyId):null)||null;
 const rpc=async (name,args)=>{const {data,error}=await window.finsightSupabase.rpc(name,args);if(error)throw error;return data};
 async function refresh(){
  const panel=$('reportCogs'),from=$('reportFrom')?.value,to=$('reportTo')?.value,cid=company();
  if(!panel||!from||!to||!cid||!window.finsightSupabase)return;
  const key=[cid,from,to].join('|');const serial=++pending;
  writing=true;panel.dataset.liveKey='loading';panel.innerHTML='<div class="report-card"><div class="empty-state">Loading live Cost of Sales report…</div></div>';writing=false;
  try{
   const [raw,summary]=await Promise.all([
    rpc('get_cogs_report',{p_company_id:cid,p_start_date:from,p_end_date:to}),
    rpc('get_cogs_period_summary',{p_company_id:cid,p_start_date:from,p_end_date:to})
   ]);
   if(serial!==pending)return;
   const rows=(Array.isArray(raw)?raw:(raw?[raw]:[])).slice(),total=Array.isArray(summary)?(summary[0]||{}):(summary||{});
   const value=(r,...keys)=>{for(const k of keys)if(r[k]!=null&&r[k]!=='')return num(r[k]);return 0;};
   rows.sort((a,b)=>value(b,'cogs_value','consumption_value','cost_of_sales')-value(a,'cogs_value','consumption_value','cost_of_sales'));
   const totals={oq:0,opening:0,pq:0,purchases:0,cq:0,closing:0,consumed:0,cogs:0};
   rows.forEach(r=>{
     totals.oq+=value(r,'opening_quantity','opening_qty');
     totals.opening+=value(r,'opening_value','opening_stock_value');
     totals.pq+=value(r,'purchased_quantity','purchase_qty','purchases_qty');
     totals.purchases+=value(r,'purchase_value','purchases');
     totals.cq+=value(r,'closing_quantity','closing_qty');
     totals.closing+=value(r,'closing_value','closing_stock_value');
     totals.consumed+=value(r,'consumption_quantity','consumption_qty');
     totals.cogs+=value(r,'cogs_value','consumption_value','cost_of_sales');
   });
   const out=rows.map(r=>{
     const oq=value(r,'opening_quantity','opening_qty'),oc=value(r,'opening_unit_cost'),ov=value(r,'opening_value');
     const pq=value(r,'purchased_quantity','purchase_qty'),pv=value(r,'purchase_value');
     const cq=value(r,'closing_quantity','closing_qty'),cc=value(r,'closing_unit_cost'),cv=value(r,'closing_value');
     const consumed=value(r,'consumption_quantity','consumption_qty'),cos=value(r,'cogs_value','consumption_value','cost_of_sales');
     return `<tr><td>${safe(r.item_name||r.stock_item_name||r.name||'Stock Item')}</td><td>${oq.toFixed(3)}</td><td>${cash(oc)}</td><td>${cash(ov)}</td><td>${pq.toFixed(3)}</td><td>${cash(pv)}</td><td>${cq.toFixed(3)}</td><td>${cash(cc)}</td><td>${cash(cv)}</td><td>${consumed.toFixed(3)}</td><td>${cash(cos)}</td></tr>`;
   }).join('');
   const summaryOpening=total.opening_stock==null?totals.opening:value(total,'opening_stock');
   const summaryPurchases=total.purchases==null?totals.purchases:value(total,'purchases');
   const summaryClosing=total.closing_stock==null?totals.closing:value(total,'closing_stock');
   const summaryCogs=total.cost_of_sales==null?totals.cogs:value(total,'cost_of_sales');
   const html=`<div class="report-card" data-live-cogs-report="1"><h3>COST OF SALES REPORT</h3><p>${safe(from)} to ${safe(to)}</p><div style="overflow-x:auto"><table class="cogs-report-table"><thead><tr class="fs109-cogs-groups"><th rowspan="2">Item</th><th colspan="3">Opening Stock</th><th colspan="2">Purchases</th><th colspan="3">Closing Stock</th><th>Consumption</th><th>Cost of Sales</th></tr><tr class="fs109-cogs-fields"><th>Units</th><th>Unit Cost</th><th>Value</th><th>Purchased Units</th><th>Purchases Value</th><th>Units</th><th>Unit Cost</th><th>Value</th><th>Consumed Units</th><th>Food Cost Value</th></tr></thead><tbody>${out||'<tr><td colspan="11">No inventory activity for this period.</td></tr>'}</tbody><tfoot><tr><th>Total</th><th>${totals.oq.toFixed(3)}</th><th>—</th><th>${cash(summaryOpening)}</th><th>${totals.pq.toFixed(3)}</th><th>${cash(summaryPurchases)}</th><th>${totals.cq.toFixed(3)}</th><th>—</th><th>${cash(summaryClosing)}</th><th>—</th><th>${cash(summaryCogs)}</th></tr></tfoot></table></div></div>`;
   writing=true;panel.innerHTML=html;panel.dataset.liveKey=key;writing=false;lastKey=key;
  }catch(e){if(serial!==pending)return;writing=true;panel.innerHTML=`<div class="report-card"><h3>COST OF SALES REPORT</h3><div class="empty-state">Unable to load live COGS: ${safe(e.message||e)}</div></div>`;panel.dataset.liveKey='error';writing=false}
 }
 function install(){const panel=$('reportCogs');if(!panel||panel.dataset.liveWatcher65)return;panel.dataset.liveWatcher65='1';new MutationObserver(()=>{if(writing)return;if(panel.dataset.liveKey!=='loading' && panel.dataset.liveKey!=='error' && !panel.querySelector('[data-live-cogs-report]')){refresh()}}).observe(panel,{childList:true});
  document.addEventListener('click',e=>{if(e.target.closest('#refreshReportsBtn,[data-report="cogs"]'))setTimeout(refresh,60)});
  ['reportFrom','reportTo'].forEach(id=>$(id)?.addEventListener('change',()=>setTimeout(refresh,60)));
  if(panel.innerHTML.trim())refresh();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,500));else setTimeout(install,500);
})();
