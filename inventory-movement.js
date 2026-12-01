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
function tableHtml(data){
 const list=rows();
 const unit=esc(data.unit);
 return '<div style="overflow-x:auto"><table class="inventory-recon-table" id="fsMoveTable" style="width:100%"><thead><tr><th>Date</th><th>Particulars</th><th>Reference</th><th>In ('+unit+')</th><th>Out ('+unit+')</th><th>Balance ('+unit+')</th><th>Physical Count</th><th>Adjustment</th></tr></thead><tbody>'+
 list.map(r=>'<tr data-source-id="'+esc(r.source_id||'')+'" data-source-type="'+esc(r.type)+'"><td>'+esc(r.date)+'</td><td><b>'+esc(r.particulars)+'</b><div class="small-note">'+esc(r.details||'')+'</div></td><td>'+esc(r.reference||'')+'</td><td>'+ (r.in>0?fmt(r.in):'') +'</td><td>'+(r.out>0?fmt(r.out):'')+'</td><td>'+(r.balance==null?'—':fmt(r.balance))+'</td><td>'+(r.physical==null?'':fmt(r.physical))+'</td><td>'+(r.adjustment==null?'':fmt(r.adjustment))+'</td></tr>').join('')+
 '</tbody></table></div>';
}
function render(){
 const host=byId('fsMoveResults');if(!host)return;
 if(!report){host.innerHTML='<div class="empty-state">Please select a stock item.</div>';return;}
 const d=report;const unit=esc(d.unit);
 host.innerHTML='<div class="grid kpis" style="margin:12px 0;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">'+
 [['Opening Stock',d.opening],['Purchases / In',d.total_in],['Consumption / Out',d.total_out],['Closing Stock',d.closing]].map(x=>'<div class="card kpi"><div class="label">'+x[0]+'</div><div class="value">'+(x[1]==null?'—':fmt(x[1]))+' '+unit+'</div></div>').join('')+'</div>'+
 '<div class="small-note" style="margin:12px 0">'+esc(d.item)+' · '+esc(d.from)+' to '+esc(d.to)+'. Quantities are reconciled to physical stock takes. An unavailable opening balance is shown as — until the first physical baseline.'+(byId('fsMoveType')?.value!=='All'?' Movement-type filter only hides rows; running balances and totals still include all movements.':'')+'</div>'+
 (rows().length?tableHtml(d):'<div class="empty-state">No movements match the selected item, period and movement type.</div>');
 byId('fsMovePdf').disabled=!rows().length;
 byId('fsMoveExcel').disabled=!rows().length;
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
   const {data,error}=await db().rpc('get_inventory_movement',{p_company:company(),p_stock_item:item,p_from:from,p_to:to});
   if(error)throw error;
   if(my!==token)return;
   report=data;render();notify((data.count||0)+' movement'+(data.count===1?'':'s')+' loaded.');
 }catch(e){if(my===token){report=null;render();notify('Unable to load movement: '+(e.message||e));}}
 finally{if(my===token)button.disabled=false;}
}
function reportHtml(){
 const d=report;
 const table=byId('fsMoveTable')?.outerHTML||'';
 return '<!doctype html><html><head><meta charset="utf-8"><title>Inventory Movement — '+esc(d.item)+'</title><style>body{font-family:Arial,sans-serif;padding:22px;color:#172033}h2{margin:0 0 6px}p{margin:6px 0 18px;color:#475569}table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eae6fa;color:#242035}td:nth-child(n+4){text-align:right}tr:nth-child(even){background:#faf9ff}@page{size:landscape;margin:12mm}</style></head><body><h2>Inventory Movement — '+esc(d.item)+'</h2><p>Period: '+esc(d.from)+' to '+esc(d.to)+' | Unit: '+esc(d.unit)+' | Opening: '+(d.opening==null?'—':fmt(d.opening))+' | Closing: '+(d.closing==null?'—':fmt(d.closing))+'</p>'+table+'</body></html>';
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
    <div class="field" style="flex:2 1 260px"><label for="fsMoveItem">Stock Item</label><select class="input" id="fsMoveItem"><option value="">Please select a stock item</option></select></div>
    <div class="field" style="flex:1 1 130px"><label for="fsMoveFrom">From</label><input class="input" type="date" id="fsMoveFrom" value="${month}"></div>
    <div class="field" style="flex:1 1 130px"><label for="fsMoveTo">To</label><input class="input" type="date" id="fsMoveTo" value="${date}"></div>
    <div class="field" style="flex:1 1 135px"><label for="fsMoveType">Movement Type</label><select class="input" id="fsMoveType"><option value="All">All Movements</option><option value="Purchase">Purchases</option><option value="Consumption">Consumption</option><option value="Stock Take">Stock Take</option></select></div>
    <button type="button" class="btn primary" id="fsMoveRefresh">Refresh</button>
    <button type="button" class="btn" id="fsMovePdf" disabled>PDF</button>
    <button type="button" class="btn" id="fsMoveExcel" disabled>Excel</button>
   </div>
   <div class="small-note" role="status" id="fsMoveMessage"></div>
  </div><div id="fsMoveResults"><div class="empty-state">Please select a stock item.</div></div>`);
 byId('fsMoveRefresh').onclick=refresh;
 byId('fsMoveItem').onchange=refresh;
 byId('fsMoveFrom').onchange=refresh;
 byId('fsMoveTo').onchange=refresh;
 byId('fsMoveType').onchange=render;
 byId('fsMovePdf').onclick=printReport;
 byId('fsMoveExcel').onclick=exportExcel;
 notify('Select a stock item to view its purchases, consumption and stock takes.');
 try{
   const list=await items();
   const selector=byId('fsMoveItem');if(!selector)return;
   selector.innerHTML='<option value="">Please select a stock item</option>'+list.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.is_active===false?' (Inactive)':'')+'</option>').join('');
 }catch(e){notify('Unable to load stock items: '+(e.message||e));}
}
window.finsightOpenInventoryMovement=open;
})();