(function(){
'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n==null?'':Number(n).toLocaleString('en-KE',{maximumFractionDigits:3});
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const company=()=>window.finsightOnline?.companyId||window.finsightOnline?.company?.id||null;
const db=()=>window.finsightSupabase;
let report=null, token=0;
function notify(msg){const e=byId('fsMoveMessage');if(e)e.textContent=msg;}
async function items(){
 const id=company();if(!db()||!id)throw Error('Select an Accounting company first.');
 let all=[],offset=0;
 do{
   const {data,error}=await db().from('stock_items').select('id,name,unit,is_active').eq('company_id',id).order('name').range(offset,offset+999);
   if(error)throw error;
   const page=data||[];all.push(...page);offset+=page.length;if(page.length<1000)break;
 }while(true);
 return all;
}
function rows(){
 const kind=byId('fsMoveType')?.value||'All';
 return (report?.rows||[]).filter(x=>kind==='All'||x.type===kind);
}
function totals(list){
 return list.reduce((a,r)=>{
  a.in+=Number(r.in)||0;
  a.out+=Number(r.out)||0;
  if(r.type==='Purchase')a.purchases+=Number(r.in)||0;
  if(r.type==='Consumption')a.consumption+=Number(r.out)||0;
  if(r.type==='Stock Take'){
   a.stockTakes++;
   if(r.physical!=null)a.lastPhysical=Number(r.physical);
   if(r.adjustment!=null){
    a.adjustment+=Number(r.adjustment)||0;
    if(Number(r.adjustment)>0)a.adjustmentIn+=Number(r.adjustment);
    if(Number(r.adjustment)<0)a.adjustmentOut+=-Number(r.adjustment);
   }else a.baselines++;
  }
  return a;
 },{in:0,out:0,purchases:0,consumption:0,adjustment:0,adjustmentIn:0,adjustmentOut:0,stockTakes:0,baselines:0,lastPhysical:null});
}
function tableHtml(data){
 const list=rows();
 const unit=esc(data.unit);
 return '<style>#fsMoveTable tbody tr.fs-movement-purchase>td{background:#f0eafd!important}#fsMoveTable tbody tr.fs-movement-stocktake>td{background:#e9f8eb!important}#fsMoveTable tbody tr.fs-movement-purchase:hover>td{background:#e5dbfa!important}#fsMoveTable tbody tr.fs-movement-stocktake:hover>td{background:#d9f0df!important}</style><div style="overflow-x:auto"><table class="inventory-recon-table" id="fsMoveTable" style="width:100%"><thead><tr><th>Date</th><th>Particulars</th><th>Reference</th><th>In ('+unit+')</th><th>Out ('+unit+')</th><th>Balance ('+unit+')</th><th>Physical Count</th><th>Adjustment</th></tr></thead><tbody>'+
 list.map(r=>'<tr class="'+(r.type==='Purchase'?'fs-movement-purchase':r.type==='Stock Take'?'fs-movement-stocktake':'')+'" data-source-id="'+esc(r.source_id||'')+'" data-source-type="'+esc(r.type)+'"><td>'+esc(r.date)+'</td><td><b>'+esc(r.particulars)+'</b><div class="small-note">'+esc(r.details||'')+'</div></td><td>'+esc(r.reference||'')+'</td><td>'+ (r.in>0?fmt(r.in):'') +'</td><td>'+(r.out>0?fmt(r.out):'')+'</td><td>'+(r.balance==null?'—':fmt(r.balance))+'</td><td>'+(r.physical==null?'':fmt(r.physical))+'</td><td>'+(r.adjustment==null?'':fmt(r.adjustment))+'</td></tr>').join('')+
 '<tr style="font-weight:800;background:var(--soft-primary,#f1efff);border-top:2px solid var(--line,#ddd)"><td colspan="3">TOTAL MOVEMENTS ('+list.length+')</td><td>'+fmt(totals(list).in)+'</td><td>'+fmt(totals(list).out)+'</td><td>'+(list.at(-1)?.balance==null?'—':fmt(list.at(-1).balance))+'</td><td>'+(totals(list).lastPhysical==null?'':fmt(totals(list).lastPhysical))+'</td><td>'+fmt(totals(list).adjustment)+'</td></tr></tbody></table></div>';
}
function render(){
 const host=byId('fsMoveResults');if(!host)return;
 if(!report){host.innerHTML='<div class="empty-state">Please select a stock item.</div>';return;}
 const d=report, unit=esc(d.unit),all=totals(d.rows||[]),view=rows(),filtered=byId('fsMoveType')?.value!=='All';
 const amount=(n)=>fmt(n)+' '+unit;
 const card=(name,n)=>'<div class="card kpi"><div class="label">'+name+'</div><div class="value">'+(n==null?'—':amount(n))+'</div></div>';
 host.innerHTML='<div class="grid kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">'+
   card('Opening Stock',d.opening)+card('Purchases',all.purchases)+card('Recipe Consumption',all.consumption)+
   card('Stock Take Adjustments',all.adjustment)+card('Closing Balance',d.closing)+
   card('Last Physical Stock Take',all.lastPhysical)+
   '</div>'+
   '<div class="card panel" style="padding:12px 16px;margin-bottom:12px"><b>Movement reconciliation</b>'+
   '<div style="margin-top:5px">'+(byId('fsMoveStorage')?.value?'Opening + Purchases + Transfers In − Transfers Out − Recipe Consumption − Write-Offs + Stock Take Adjustments = Closing Balance':'Opening + Purchases − Recipe Consumption + Stock Take Adjustments = Closing Balance')+'</div>'+
   '<div class="small-note" style="margin-top:5px">Stock Take is a physical count, not a purchase or consumption transaction. Only the difference between the expected balance and actual count is posted here as an adjustment. Positive adjustments add stock; negative adjustments reduce stock.'+
   (d.opening==null?' This period has no established opening physical balance; amounts before the first stock take cannot be reconciled to a known opening quantity.':'')+
   '</div></div>'+
   '<div class="small-note" style="margin:12px 0">'+esc(d.item)+' · '+esc(d.from)+' to '+esc(d.to)+'. '+
   (filtered?'The totals inside the table reflect visible '+esc(byId('fsMoveType').value)+' rows. The summary above always reflects all movement types.':'Table totals include purchases, recipe consumption and stock take adjustments; physical count is the latest count, not a sum.')+'</div>'+
   (view.length?tableHtml(d):'<div class="empty-state">No movements match the selected item, period and movement type.</div>')+
   '<div class="card panel" style="padding:14px;margin-top:12px"><b>Totals for '+(filtered?'selected movement type':'entire period')+'</b>'+
   '<div style="display:flex;gap:22px;flex-wrap:wrap;margin-top:10px"><div><span class="small-note">Total In</span><div><b>'+amount(totals(view).in)+'</b></div></div>'+
   '<div><span class="small-note">Total Out</span><div><b>'+amount(totals(view).out)+'</b></div></div>'+
   '<div><span class="small-note">Net Movement</span><div><b>'+amount(totals(view).in-totals(view).out)+'</b></div></div>'+
   '<div><span class="small-note">Net Stock Take Adjustment</span><div><b>'+amount(totals(view).adjustment)+'</b></div></div></div></div>';
 byId('fsMovePdf').disabled=!view.length;
 byId('fsMoveExcel').disabled=!view.length;
}
async function refresh(){
 const item=byId('fsMoveItem')?.value;
 if(!item){report=null;render();return;}
 const from=byId('fsMoveFrom').value,to=byId('fsMoveTo').value;
 if(!from||!to){notify('Select From and To dates.');return;}
 if(from>to){notify('From date cannot be after To date.');return;}
 if(!company()||!db()){notify('Company connection unavailable.');return;}
 const my=++token;const button=byId('fsMoveRefresh');
 button.disabled=true;notify('Loading inventory movement…');
 try{
   const storage=byId('fsMoveStorage')?.value||'';
   const {data,error}=await db().rpc(storage?'fs_storage_movement':'get_inventory_movement',
     storage?{p_company:company(),p_storage:storage,p_item:item,p_from:from,p_to:to}
       :{p_company:company(),p_stock_item:item,p_from:from,p_to:to});
   if(error)throw error;
   if(my!==token)return;
   if(storage){
     report={...data,rows:(data.rows||[]).map(r=>({...r,
       type:r.type==='Recipe Consumption'?'Consumption':r.type==='Stock Take Adjustment'?'Stock Take':r.type,
       particulars:r.type,details:data.storage,physical:null,
       adjustment:r.type==='Stock Take Adjustment'?(Number(r.in||0)-Number(r.out||0)):null
     })),count:(data.rows||[]).length};
   }else report=data;
   render();notify((report.count||0)+' movement'+(report.count===1?'':'s')+' loaded.');
 }catch(e){if(my===token){report=null;render();notify('Unable to load movement: '+(e.message||e));}}
 finally{if(my===token)button.disabled=false;}
}
function reportHtml(){
 const d=report;
 const table=byId('fsMoveTable')?.outerHTML||'';const a=totals(d.rows||[]),v=totals(rows());const summary='<p>Purchases: '+fmt(a.purchases)+' | Recipe Consumption: '+fmt(a.consumption)+' | Stock Take Adjustments: '+fmt(a.adjustment)+' | Last Physical Count: '+(a.lastPhysical==null?'—':fmt(a.lastPhysical))+'</p><p>Displayed rows — In: '+fmt(v.in)+' | Out: '+fmt(v.out)+' | Net Adjustment: '+fmt(v.adjustment)+'</p>';
 return '<!doctype html><html><head><meta charset="utf-8"><title>Inventory Movement — '+esc(d.item)+'</title><style>body{font-family:Arial,sans-serif;padding:22px;color:#172033}h2{margin:0 0 6px}p{margin:6px 0 18px;color:#475569}table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eae6fa;color:#242035}td:nth-child(n+4){text-align:right}tr:nth-child(even){background:#faf9ff}#fsMoveTable tr.fs-movement-purchase td{background:#f0eafd!important}#fsMoveTable tr.fs-movement-stocktake td{background:#e9f8eb!important}#fsMoveTable tr.fs-movement-purchase,#fsMoveTable tr.fs-movement-stocktake{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{size:landscape;margin:12mm}</style></head><body><h2>Inventory Movement — '+esc(d.item)+'</h2><p>Period: '+esc(d.from)+' to '+esc(d.to)+' | Unit: '+esc(d.unit)+' | Opening: '+(d.opening==null?'—':fmt(d.opening))+' | Closing: '+(d.closing==null?'—':fmt(d.closing))+'</p>'+summary+table+'</body></html>';
}
function printReport(){
 if(!report||!rows().length)return;
 const win=window.open('','_blank');
 if(!win){notify('Allow pop-ups to print the report.');return;}
 win.document.write(reportHtml().replace('</body></html>','<script>window.onload=()=>window.print()</script></body></html>'));
 win.document.close();
}
function exportExcel(){
 if(!report||!rows().length)return;
 const html=reportHtml(),blob=new Blob(['\ufeff',html],{type:'application/vnd.ms-excel;charset=utf-8'});
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='Inventory_Movement_'+report.item.replace(/[^a-z0-9-]/gi,'_')+'_'+report.from+'_'+report.to+'.xls';
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function open(){
 if(typeof window.openModal!=='function'){alert('Inventory Movement could not open. Please refresh FinSight.');return;}
 const date=today(),month=date.slice(0,8)+'01';
 report=null;token++;
 window.openModal('Inventory Movement','',`
  <div class="card panel" style="padding:16px">
   <div style="display:flex;align-items:end;gap:12px;flex-wrap:wrap">
    <div class="field" style="flex:1 1 200px"><label for="fsMoveStorage">Storage</label><select class="input" id="fsMoveStorage"><option value="">All Storages (Consolidated)</option></select></div>
    <div class="field" style="flex:2 1 260px"><label for="fsMoveItem">Stock Item</label><select class="input" id="fsMoveItem"><option value="">Please select a stock item</option></select></div>
    <div class="field" style="flex:1 1 130px"><label for="fsMoveFrom">From</label><input class="input" type="date" id="fsMoveFrom" value="${month}"></div>
    <div class="field" style="flex:1 1 130px"><label for="fsMoveTo">To</label><input class="input" type="date" id="fsMoveTo" value="${date}"></div>
    <div class="field" style="flex:1 1 135px"><label for="fsMoveType">Movement Type</label><select class="input" id="fsMoveType"><option value="All">All Movements</option><option value="Purchase">Purchases</option><option value="Consumption">Consumption</option><option value="Stock Take">Stock Take</option><option value="Transfer In">Transfer In</option><option value="Transfer Out">Transfer Out</option><option value="Write-Off">Write-Off</option></select></div>
    <button type="button" class="btn primary" id="fsMoveRefresh">Refresh</button>
    <button type="button" class="btn" id="fsMovePdf" disabled>PDF</button>
    <button type="button" class="btn" id="fsMoveExcel" disabled>Excel</button>
   </div>
   <div class="small-note" role="status" id="fsMoveMessage"></div>
  </div><div id="fsMoveResults"><div class="empty-state">Please select a stock item.</div></div>`);
 byId('fsMoveRefresh').onclick=refresh;
 byId('fsMoveItem').onchange=refresh;
 byId('fsMoveStorage').onchange=refresh;
 byId('fsMoveFrom').onchange=refresh;
 byId('fsMoveTo').onchange=refresh;
 byId('fsMoveType').onchange=render;
 byId('fsMovePdf').onclick=printReport;
 byId('fsMoveExcel').onclick=exportExcel;
 notify('Select a stock item to view its purchases, consumption and stock takes.');
 try{
   const [list,storages]=await Promise.all([items(),db().rpc('fs_storage_status',{p_company:company()})]);
   const selector=byId('fsMoveItem');if(!selector)return;
   selector.innerHTML='<option value="">Please select a stock item</option>'+list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.is_active===false?' (Inactive)':'')+'</option>').join('');
   if(!storages.error&&storages.data?.activated){byId('fsMoveStorage').innerHTML='<option value="">All Storages (Consolidated)</option>'+storages.data.storages.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')}
 }catch(e){notify('Unable to load stock items: '+(e.message||e));}
}
window.finsightOpenInventoryMovement=open;
})();