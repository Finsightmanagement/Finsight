
(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v||0), money=v=>typeof fmt==='function'?fmt(num(v)):'KSh '+num(v).toLocaleString('en-KE',{maximumFractionDigits:2});
const iso=d=>d.toISOString().slice(0,10), addDays=(ds,n)=>{const d=new Date(ds+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const label=ds=>{try{return new Date(ds+'T12:00:00').toLocaleDateString(undefined,{day:'2-digit',month:'short'})}catch(_){return ds}};
const cid=()=>window.finsightOnline?.companyId||null;
async function rpc(name,args){const sb=window.finsightSupabase;if(!sb)throw new Error('Supabase is not connected.');const {data,error}=await sb.rpc(name,args);if(error)throw error;return data}
function activePage(id){return q('#'+id)?.classList.contains('active')}

/* DASHBOARD: From/To controls the whole dashboard; only the line graph is seven days. */
function dashboardBounds(){
  let f=q('#dashboardFrom')?.value||state.dashboardSummary?.latestSalesDate||iso(new Date());
  let t=q('#dashboardTo')?.value||f;
  if(f>t)[f,t]=[t,f];
  if(q('#dashboardFrom')&&!q('#dashboardFrom').value)q('#dashboardFrom').value=f;
  if(q('#dashboardTo')&&!q('#dashboardTo').value)q('#dashboardTo').value=t;
  return {f,t};
}
function sevenDaySales(){const {f}=dashboardBounds(),t=addDays(f,6);return {f,t,sales:(state.sales||[]).filter(x=>x.date>=f&&x.date<=t),items:(state.saleItems||[]).filter(x=>x.date>=f&&x.date<=t)}}
function dashboardPeriodSales(){const {f,t}=dashboardBounds();return {f,t,sales:(state.sales||[]).filter(x=>x.date>=f&&x.date<=t),items:(state.saleItems||[]).filter(x=>x.date>=f&&x.date<=t)}}
function renderSevenDayGraph(){
  const svg=q('#salesSvg'),labels=q('#salesLabels'),title=q('#dashboardDailySalesTitle');if(!svg||!labels)return;
  const {f,t,sales}=sevenDaySales(),days=Array.from({length:7},(_,i)=>addDays(f,i)),vals=days.map(d=>sales.filter(x=>x.date===d).reduce((a,b)=>a+num(b.amount),0)),mx=Math.max(...vals,1),W=720,L=28,R=22,B=188,step=(W-L-R)/6;
  if(title)title.textContent=`Daily Sales · ${label(f)} – ${label(t)}`;
  const pts=vals.map((v,i)=>`${L+i*step},${B-(v/mx)*145}`).join(' ');
  svg.innerHTML=`<svg viewBox="0 0 ${W} 210" preserveAspectRatio="none"><line class="chart-axis" x1="${L}" y1="${B}" x2="${W-R}" y2="${B}"/><polyline class="chart-line" points="${pts}"/>${vals.map((v,i)=>{const x=L+i*step,y=B-(v/mx)*145;return `<circle class="chart-dot" cx="${x}" cy="${y}" r="5"><title>${esc(label(days[i]))}: ${esc(money(v))}</title></circle><text x="${x}" y="${Math.max(14,y-10)}" text-anchor="middle" font-size="10" font-weight="700" fill="#374151">${v?esc(Math.round(v).toLocaleString()):''}</text>`}).join('')}</svg>`;
  labels.style.minWidth='';labels.innerHTML=days.map(d=>`<span>${esc(label(d))}</span>`).join('');
}
function renderPaymentTableV1855(){
  const box=q('#salesAnalysis');if(!box)return;const {f,t,sales}=dashboardPeriodSales();
  const types=[...new Set([...(state.paymentTypes||[]),...sales.map(x=>x.paymentType).filter(Boolean)])];
  const rows=types.map(pt=>({pt,total:sales.filter(x=>x.paymentType===pt).reduce((a,b)=>a+num(b.amount),0)})).filter(x=>x.total!==0),grand=rows.reduce((a,b)=>a+b.total,0);
  box.innerHTML=`<div style="overflow:auto"><table class="payment-v1855"><thead><tr><th>Payment Type</th><th>Sales Amount</th><th>% of Sales</th></tr></thead><tbody>${rows.length?rows.map(r=>`<tr><td><b>${esc(r.pt)}</b></td><td>${money(r.total)}</td><td>${grand?(r.total/grand*100).toFixed(1):'0.0'}%</td></tr>`).join(''):'<tr><td colspan="3"><div class="empty-state">No sales in the selected dashboard period.</div></td></tr>'}<tr class="subtotal"><td>Total Sales</td><td>${money(grand)}</td><td>${grand?'100.0':'0.0'}%</td></tr></tbody></table></div>`;
  if(q('#paymentMixPeriod'))q('#paymentMixPeriod').textContent=`${label(f)} – ${label(t)}`;
}
function renderCategoryFresh(){
  const {f,t,items}=dashboardPeriodSales(),cats={};items.forEach(x=>{const k=String(x.category||'Uncategorised').trim()||'Uncategorised';cats[k]=(cats[k]||0)+num(x.revenue)});
  const rows=Object.entries(cats).sort((a,b)=>b[1]-a[1]),mx=Math.max(...rows.map(x=>x[1]),1),tot=rows.reduce((a,b)=>a+b[1],0);
  let host=q('#categoryBarChart');
  if(!host){const pie=q('#categoryPie'),legend=q('#categoryLegend'),wrap=pie?.parentElement||legend?.parentElement;if(!wrap)return;wrap.classList.remove('pie-wrap');wrap.innerHTML='<div id="categoryBarChart" class="category-bar-chart"></div>';host=q('#categoryBarChart')}
  host.innerHTML=rows.length?rows.map(([name,val])=>`<div class="category-bar-row"><div class="category-bar-name" title="${esc(name)}">${esc(name)}</div><div class="category-bar-track"><div class="category-bar-fill" style="width:${Math.max(1,val/mx*100)}%"></div></div><div class="category-bar-value">${money(val)}<div class="small-note">${tot?(val/tot*100).toFixed(1):'0.0'}%</div></div></div>`).join(''):'<div class="empty-state">No category sales for this company in the selected dashboard period.</div>';
}
let dashPainting=false;
function renderDashboardV1855(){if(dashPainting||!activePage('dashboard'))return;dashPainting=true;try{dashboardBounds();renderSevenDayGraph();renderPaymentTableV1855();renderCategoryFresh()}finally{dashPainting=false}}
function stabilizeDashboard(){
  let paymentHost=q('#salesAnalysis');
  if(paymentHost?.dataset.paymentObserver){const fresh=paymentHost.cloneNode(false);fresh.id='salesAnalysis';paymentHost.replaceWith(fresh);paymentHost=fresh;}
  const from=q('#dashboardFrom'),to=q('#dashboardTo'),month=q('#dashboardMonthBtn');
  if(from){const lab=from.closest('.field')?.querySelector('label');if(lab)lab.textContent='From';}
  if(to){const lab=to.closest('.field')?.querySelector('label');if(lab)lab.textContent='To';to.readOnly=false;to.removeAttribute('title');}
  if(month)month.style.display='';
  const apply=q('#applyDashboardDates');if(apply&&!apply.dataset.v1855){apply.dataset.v1855='1';apply.addEventListener('click',()=>setTimeout(renderDashboardV1855,180),true)}
  const todayBtn=q('#dashboardTodayBtn');if(todayBtn&&!todayBtn.dataset.v1855){todayBtn.dataset.v1855='1';todayBtn.addEventListener('click',()=>{const d=new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(from)from.value=d;if(to)to.value=d;setTimeout(renderDashboardV1855,180)},true)}
  const pay=q('#salesAnalysis');if(pay&&!pay.dataset.v1855observer){pay.dataset.v1855observer='1';new MutationObserver(()=>{if(!dashPainting&&pay.querySelector('.payment-total-grid'))setTimeout(renderPaymentTableV1855,0)}).observe(pay,{childList:true,subtree:true})}
  renderDashboardV1855();
}

/* INVENTORY: arbitrary COGS dates + grouped stock reconciliations. */
const inv={start:'',end:'',detail:[],summary:{},posting:null};
function summaryObj(d){return Array.isArray(d)?(d[0]||{}):(d||{})}
function val(o,...ks){for(const k of ks)if(o&&o[k]!=null&&o[k]!=='')return num(o[k]);return 0}
async function loadCogsPosting(start,end){const {data,error}=await window.finsightSupabase.from('cogs_period_postings').select('*').eq('company_id',cid()).eq('period_start',start).eq('period_end',end).limit(1);if(error)throw error;return data?.[0]||null}
function renderCogsRows(){
  const body=q('#inventoryTable');if(!body)return;
  const number=(r,...keys)=>{for(const key of keys)if(r[key]!=null&&r[key]!=='')return Number(r[key])||0;return 0;};
  const rows=[...(inv.detail||[])].sort((a,b)=>number(b,'cogs_value','consumption_value','cost_of_sales')-number(a,'cogs_value','consumption_value','cost_of_sales'));
  body.innerHTML=rows.length?rows.map(r=>{
    const name=r.item_name||r.stock_item_name||r.name||'Stock Item';
    const oq=number(r,'opening_quantity','opening_qty'),oc=number(r,'opening_unit_cost','opening_cost');
    const pq=number(r,'purchased_quantity','purchase_qty','purchases_qty'),pv=number(r,'purchase_value','purchases');
    const wac=number(r,'average_unit_cost','average_cost','wac'),cq=number(r,'closing_quantity','closing_qty');
    const cc=number(r,'closing_unit_cost','closing_cost');const cv=number(r,'closing_value','closing_stock_value');
    const consumed=number(r,'consumption_quantity','consumption_qty');const cogs=number(r,'cogs_value','consumption_value','cost_of_sales');
    return `<tr><td><b>${esc(name)}</b><div class="small-note">Consumed: ${consumed.toLocaleString('en-KE',{maximumFractionDigits:3})} ${esc(r.unit||'')}</div></td><td>${oq.toFixed(3)}</td><td>${money(oc)}</td><td>${pq.toFixed(3)}</td><td>${money(pv)}</td><td>${money(wac)}</td><td>${cq.toFixed(3)}</td><td>${money(cc)}</td><td>${money(cv)}</td><td><b>${money(cogs)}</b></td></tr>`;
  }).join(''):'<tr><td colspan="10"><div class="empty-state">No inventory activity for this period.</div></td></tr>';
}
function renderCogsStatus(){const h=q('#cogsPostingStatus'),b=q('#postCogsPeriodBtn');if(!h)return;const c=val(inv.summary,'cost_of_sales','calculated_cogs','cogs');if(inv.posting){h.className='cogs-status-card posted';h.innerHTML=`<b>Period already posted</b><div class="small-note">${esc(inv.start)} to ${esc(inv.end)} · Current calculated COGS ${money(c)}</div>`;if(b){b.disabled=true;b.textContent='COGS Already Posted'}}else{h.className='cogs-status-card';h.innerHTML=`<b>Period not posted</b><div class="small-note">Review opening stock, purchases and closing stock for ${esc(inv.start)} to ${esc(inv.end)}.</div>`;if(b){b.disabled=false;b.textContent='Post Period COGS'}}}
async function refreshInventoryV1855(){
  const f=q('#cogsFrom')?.value,t=q('#cogsTo')?.value;if(!cid()||!f||!t)return;if(f>t)return toast('COGS From date cannot be after To date.');inv.start=f;inv.end=t;
  q('#inventoryTable').innerHTML='<tr><td colspan="10"><div class="empty-state">Loading live COGS…</div></td></tr>';
  try{const [d,s,p]=await Promise.all([rpc('get_cogs_report',{p_company_id:cid(),p_start_date:f,p_end_date:t}),rpc('get_cogs_period_summary',{p_company_id:cid(),p_start_date:f,p_end_date:t}),loadCogsPosting(f,t)]);inv.detail=d||[];inv.summary=summaryObj(s);inv.posting=p;q('#openingVal').textContent=money(val(inv.summary,'opening_stock','opening_stock_value'));q('#purchVal').textContent=money(val(inv.summary,'purchases','purchase_value'));q('#closingVal').textContent=money(val(inv.summary,'closing_stock','closing_stock_value'));q('#calcCogs').textContent=money(val(inv.summary,'cost_of_sales','calculated_cogs','cogs'));renderCogsRows();renderCogsStatus();}catch(e){q('#inventoryTable').innerHTML=`<tr><td colspan="10"><div class="empty-state">${esc(e.message||String(e))}</div></td></tr>`;toast(e.message||String(e))}
}
async function postCogsV1855(){if(inv.posting)return toast('This exact COGS period is already posted.');const invAcc=(state.accounts||[]).find(a=>a.active!==false&&String(a.sub||'').toLowerCase()==='inventory'),cogsAcc=(state.accounts||[]).find(a=>a.active!==false&&(['cost of sales','cogs'].includes(String(a.type||'').toLowerCase())||String(a.sub||'').toLowerCase()==='cogs'));if(!invAcc||!cogsAcc)return toast('Inventory and Cost of Sales accounts are required.');if(!confirm(`Post COGS for ${inv.start} to ${inv.end}?`))return;const b=q('#postCogsPeriodBtn');b.disabled=true;try{await rpc('post_cogs_period',{p_company_id:cid(),p_period_start:inv.start,p_period_end:inv.end,p_inventory_account_id:invAcc.id,p_cogs_account_id:cogsAcc.id,p_reference:`COGS ${inv.start} to ${inv.end}`,p_memo:'Posted from FinSight Inventory & COGS'});toast('COGS period posted');await refreshInventoryV1855()}catch(e){toast(e.message||String(e));b.disabled=false}}
function stockItems(){return state.stockItems||[]}
function reconItems(){return state.stockItems||[]}
function reconQty(v){return v==null?'—':num(v).toLocaleString('en-KE',{maximumFractionDigits:3})}
function reconUnit(id){const x=reconItems().find(x=>String(x.id)===String(id))||window.finsightStockItems?.find(x=>String(x.id)===String(id));return x?.unit||'Unit'}
function reconName(id){return reconItems().find(x=>String(x.id)===String(id))?.name||'Stock Item'}
function reconInputLines(tb){return qa('tr',tb).filter(r=>q('.irinclude',r)?.checked!==false).map(r=>{const raw=q('.irq',r).value.trim();return{stock_item_id:q('.iri',r).value,quantity:raw===''?null:Number(raw),explanation:(q('.ire',r)?.value||'').trim()}})}
function addReconInputLine(tb,line={}){
 const items=reconItems();if(!items.length)return;
 const tr=document.createElement('tr');
 tr.innerHTML=`<td style="text-align:center"><input class="irinclude" type="checkbox" ${line.include===false?'':'checked'}></td>
 <td><select class="input iri">${items.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></td>
 <td class="irunit">—</td>
 <td><input class="input irq" type="number" min="0" step="0.001" value="${line.quantity==null?'':esc(line.quantity)}" placeholder="0"></td>
 <td><button class="btn stock-remove-v1855" type="button" title="Remove item">×</button><input type="hidden" class="ire" value="${esc(line.explanation||'')}"></td>`;
 tb.appendChild(tr);
 if(line.stock_item_id)q('.iri',tr).value=line.stock_item_id;
 const sel=q('.iri',tr),unit=q('.irunit',tr),inc=q('.irinclude',tr);
 const sync=(applyDefault=false)=>{
   const it=items.find(x=>String(x.id)===String(sel.value));
   if(unit)unit.textContent=it?.unit||reconUnit(sel.value);
   if(applyDefault&&inc)inc.checked=it?.track_variance!==false;
 };
 sel.onchange=()=>sync(true);
 sync(line.stock_item_id==null);
 q('.stock-remove-v1855',tr).onclick=e=>{e.preventDefault();e.stopPropagation();tr.remove()};
}
async function calculateRecon(date,lines,reconId=null){return await rpc('calculate_inventory_reconciliation',{p_company_id:cid(),p_stock_date:date,p_lines:lines,p_reconciliation_id:reconId})}
function reconExportRows(rows){return (rows||[]).map(r=>({
 item:reconName(r.stock_item_id),unit:reconUnit(r.stock_item_id),baseline:!!r.is_baseline,opening_date:r.opening_date||'',opening:r.opening_qty,purchases:r.purchases_qty,consumption:r.consumption_qty,cost:r.unit_cost,cost_available:!!r.cost_available,expected:r.expected_closing,actual:r.actual_closing,variance:r.variance_qty,variance_pct:r.variance_pct,variance_value:r.variance_value,explanation:r.explanation||''
}))}
function reconCompanyName(){return window.finsightOnline?.company?.name||window.finsightOnline?.companyName||'FinSight Management Intelligence'}
function reconReportTable(rows){return `<table><thead><tr><th>Item</th><th>Opening Stock</th><th>Purchases</th><th>Consumption</th><th>Avg. Unit Cost</th><th>Expected Closing</th><th>Actual Closing</th><th>Variance</th><th>Variance %</th><th>Variance Value</th><th>Explanation</th></tr></thead><tbody>${reconExportRows(rows).map(r=>r.baseline?`<tr><td>${esc(r.item)}</td><td colspan="3">First reconciliation — physical baseline</td><td>${r.cost_available?money(r.cost):'Cost unavailable'}</td><td>—</td><td>${reconQty(r.actual)} ${esc(r.unit)}</td><td>—</td><td>—</td><td>—</td><td>${esc(r.explanation||'—')}</td></tr>`:`<tr><td>${esc(r.item)}${r.opening_date?`<div class="sub">Opening from ${esc(r.opening_date)}</div>`:''}</td><td>${reconQty(r.opening)} ${esc(r.unit)}</td><td>${reconQty(r.purchases)} ${esc(r.unit)}</td><td>${reconQty(r.consumption)} ${esc(r.unit)}</td><td>${r.cost_available?money(r.cost):'Cost unavailable'}</td><td>${reconQty(r.expected)} ${esc(r.unit)}</td><td>${reconQty(r.actual)} ${esc(r.unit)}</td><td>${reconQty(r.variance)} ${esc(r.unit)}</td><td>${r.variance_pct==null?'—':num(r.variance_pct).toFixed(2)+'%'}</td><td>${r.variance_value==null?'—':money(r.variance_value)}</td><td>${esc(r.explanation||'—')}</td></tr>`).join('')}</tbody></table>`}
function exportReconPdf(existing,rows){
 const w=window.open('','_blank');if(!w)return toast('Allow pop-ups to export the PDF.');const title=`Inventory Reconciliation ${existing?.reconciliation_no||''}`.trim(),date=existing?.stock_date||'';
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;color:#111827;padding:28px}h1{font-size:22px;margin:0 0 5px}.meta{color:#64748b;margin-bottom:18px}.note{margin:10px 0 18px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #dbe2ea;padding:7px;text-align:right;vertical-align:top}th{background:#f1f5f9}th:first-child,td:first-child{text-align:left}.sub{font-size:8px;color:#64748b;margin-top:3px}@page{size:landscape;margin:10mm}</style></head><body><h1>${esc(reconCompanyName())}</h1><div class="meta"><b>${esc(title)}</b> · Stock Date: ${esc(date)}</div>${existing?.notes?`<div class="note"><b>Notes:</b> ${esc(existing.notes)}</div>`:''}${reconReportTable(rows)}<script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`);w.document.close();
}
function exportReconExcel(existing,rows){
 const title=`Inventory Reconciliation ${existing?.reconciliation_no||''}`.trim(),date=existing?.stock_date||'',html=`<!doctype html><html><head><meta charset="utf-8"></head><body><table><tr><th colspan="11">${esc(reconCompanyName())}</th></tr><tr><th colspan="11">${esc(title)} | Stock Date: ${esc(date)}</th></tr>${existing?.notes?`<tr><td colspan="11">Notes: ${esc(existing.notes)}</td></tr>`:''}</table>${reconReportTable(rows)}</body></html>`,blob=new Blob(['\ufeff',html],{type:'application/vnd.ms-excel;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${(existing?.reconciliation_no||'Inventory_Reconciliation').replace(/[^a-z0-9_-]+/gi,'_')}_${date||'Report'}.xls`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),800);
}
function renderReconCalculation(host,rows,viewOnly=false){host.innerHTML=`<div style="overflow:auto"><table class="inventory-recon-table"><thead><tr><th>Item</th><th>Opening Stock</th><th>Purchases</th><th>Consumption</th><th>Avg. Unit Cost</th><th>Expected Closing</th><th>Actual Closing</th><th>Variance</th><th>Variance %</th><th>Variance Value</th><th>Explanation</th></tr></thead><tbody>${(rows||[]).map(r=>{const exp=esc(r.explanation||'');if(r.is_baseline)return `<tr data-calc-item="${esc(r.stock_item_id)}"><td><b>${esc(reconName(r.stock_item_id))}</b></td><td colspan="3">Physical baseline</td><td>${r.cost_available?money(r.unit_cost):'Cost unavailable'}</td><td>—</td><td>${reconQty(r.actual_closing)} ${esc(reconUnit(r.stock_item_id))}</td><td>—</td><td>—</td><td>—</td><td>${viewOnly?(exp||'—'):`<input class="input ire-calc" data-exp-item="${esc(r.stock_item_id)}" value="${exp}" placeholder="Optional">`}</td></tr>`;const cls=num(r.variance_qty)<0?'variance-short':num(r.variance_qty)>0?'variance-over':'variance-ok';return `<tr data-calc-item="${esc(r.stock_item_id)}"><td><b>${esc(reconName(r.stock_item_id))}</b><div class="small-note">Opening from ${esc(r.opening_date||'—')}</div></td><td>${reconQty(r.opening_qty)}</td><td>${reconQty(r.purchases_qty)}</td><td>${reconQty(r.consumption_qty)}</td><td>${r.cost_available?money(r.unit_cost):'Cost unavailable'}</td><td>${reconQty(r.expected_closing)}</td><td>${reconQty(r.actual_closing)}</td><td class="${cls}">${reconQty(r.variance_qty)}</td><td class="${cls}">${r.variance_pct==null?'—':num(r.variance_pct).toFixed(2)+'%'}</td><td class="${cls}">${r.variance_value==null?'—':money(r.variance_value)}</td><td>${viewOnly?(exp||'—'):`<input class="input ire-calc" data-exp-item="${esc(r.stock_item_id)}" value="${exp}" placeholder="Optional">`}</td></tr>`}).join('')}</tbody></table></div>`;
 if(!viewOnly)qa('.ire-calc',host).forEach(inp=>inp.oninput=()=>{const id=inp.dataset.expItem;const row=qa('tr',q('#irLines')).find(r=>q('.iri',r)?.value===id);if(row){let hidden=q('.ire',row);if(!hidden){hidden=document.createElement('input');hidden.type='hidden';hidden.className='ire';row.appendChild(hidden)}hidden.value=inp.value}const rr=(rows||[]).find(x=>String(x.stock_item_id)===String(id));if(rr)rr.explanation=inp.value;});
}
async function openReconciliation(existing=null,viewOnly=false){
 const items=reconItems();if(!items.length)return toast('Add a Purchase / Recipe Item first.');
 const editing=!!existing;let lines=[];
 if(existing){
   const {data,error}=await window.finsightSupabase.from('inventory_reconciliation_lines').select('stock_item_id,quantity,explanation').eq('company_id',cid()).eq('reconciliation_id',existing.id).order('created_at');
   if(error)return toast(error.message);
   lines=(data||[]).map(x=>({...x,include:true}));
 }else{
   lines=items.map(x=>({stock_item_id:x.id,quantity:null,explanation:'',include:x.track_variance!==false}));
 }
 openModal(viewOnly?'View Inventory Reconciliation':editing?'Edit Inventory Reconciliation':'New Inventory Reconciliation','',`
 <div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button class="btn" type="button" id="irToggleDetails">Hide Reconciliation</button></div>
 <div id="irPhysicalSection">
   <div class="form-grid">
     <div class="field"><label>Stock Date</label><input class="input" id="irDate" type="date" value="${esc(existing?.stock_date||iso(new Date()))}" ${viewOnly?'disabled':''}></div>
     <div class="field full"><label>Notes</label><input class="input" id="irNotes" value="${esc(existing?.notes||'')}" placeholder="Optional" ${viewOnly?'disabled':''}></div>
   </div>
   <div style="overflow:auto;margin-top:14px">
     <table class="line-table">
       <thead><tr><th>Include</th><th>Stock Item</th><th>Unit</th><th>Physical Quantity</th><th></th></tr></thead>
       <tbody id="irLines"></tbody>
     </table>
   </div>
   ${viewOnly?'':`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
     <button class="btn" type="button" id="irAdd">+ Add Item</button>
     <button class="btn" type="button" id="irStockCsv">Upload Stock Take CSV</button>
   </div>`}
 </div>
 <div id="irCalculation" style="margin-top:16px"></div>
 <div class="modal-actions">
   ${viewOnly?'<button class="btn" type="button" id="irExportPdf" style="display:none">Export PDF</button><button class="btn" type="button" id="irExportExcel" style="display:none">Export Excel</button>':''}
   <button class="btn" type="button" id="irCalculate">${viewOnly?'Refresh Calculation':'Calculate Reconciliation'}</button>
   ${viewOnly?'':'<button class="btn primary" type="button" id="irSave" style="display:none">'+(editing?'Save Changes':'Submit for Approval')+'</button>'}
 </div>`);
 const tb=q('#irLines');
 lines.forEach(x=>addReconInputLine(tb,x));
 const toggle=q('#irToggleDetails'),physical=q('#irPhysicalSection');
 toggle.onclick=()=>{
   const hide=physical.style.display!=='none';
   physical.style.display=hide?'none':'';
   toggle.textContent=hide?'Show Reconciliation':'Hide Reconciliation';
 };
 if(viewOnly){
   qa('input,select,button.stock-remove-v1855',tb).forEach(x=>x.disabled=true);
 }else{
   q('#irAdd').onclick=()=>addReconInputLine(tb,{include:true});
   q('#irStockCsv').onclick=()=>window.finsightUploadStockTakeCsv?.();
 }
 let calculated=null;
 async function doCalc(){
   const date=q('#irDate').value,rows=reconInputLines(tb);
   if(!date)return toast('Choose the stock date.');
   if(!rows.length)return toast('Select at least one stock item.');
   if(new Set(rows.map(x=>x.stock_item_id)).size!==rows.length)return toast('The same stock item cannot appear twice.');
   if(rows.some(x=>x.quantity==null||!Number.isFinite(Number(x.quantity))||x.quantity<0))return toast('Enter a valid Physical Quantity for every included item.');
   const b=q('#irCalculate');b.disabled=true;b.textContent='Calculating…';
   try{
     calculated=await calculateRecon(date,rows,existing?.id||null);
     calculated=(calculated||[]).map(r=>({...r,explanation:(rows.find(x=>String(x.stock_item_id)===String(r.stock_item_id))?.explanation||'')}));
     renderReconCalculation(q('#irCalculation'),calculated,viewOnly);
     if(!viewOnly)q('#irSave').style.display='inline-flex';
     if(viewOnly){q('#irExportPdf').style.display='inline-flex';q('#irExportExcel').style.display='inline-flex'}
   }catch(e){toast(e.message||String(e))}
   finally{b.disabled=false;b.textContent=viewOnly?'Refresh Calculation':'Calculate Reconciliation'}
 }
 q('#irCalculate').onclick=doCalc;
 if(viewOnly){
   q('#irExportPdf').onclick=()=>calculated?exportReconPdf(existing,calculated):toast('Wait for the reconciliation calculation to finish.');
   q('#irExportExcel').onclick=()=>calculated?exportReconExcel(existing,calculated):toast('Wait for the reconciliation calculation to finish.');
   setTimeout(doCalc,0);
 }
 if(!viewOnly)q('#irSave').onclick=async()=>{
   if(!calculated)return toast('Calculate the reconciliation first.');
   const rows=reconInputLines(tb),b=q('#irSave');b.disabled=true;b.textContent='Saving…';
   try{
     await rpc(editing?'save_inventory_reconciliation_v2':'stock_take_save', editing?{p_company_id:cid(),p_reconciliation_id:existing?.id||null,p_stock_date:q('#irDate').value,p_notes:q('#irNotes').value||null,p_lines:rows}:{p_company:cid(),p_stock_date:q('#irDate').value,p_notes:q('#irNotes').value||null,p_lines:rows,p_action:'submit',p_staff_id:null,p_pin:null});
     closeModal();await window.finsightReloadCloudState?.();await refreshInventoryV1855();await loadReconciliations();toast(editing?'Reconciliation updated':'Stock take submitted for approval');
   }catch(e){toast(e.message||String(e))}
   finally{b.disabled=false;b.textContent=editing?'Save Changes':'Submit for Approval'}
 };
}
async function loadReconciliations(){
 const host=q('#inventoryReconHistory');if(!host||!cid())return;const sb=window.finsightSupabase;const {data,error}=await sb.from('inventory_reconciliations').select('id,reconciliation_no,stock_date,notes,created_at,inventory_reconciliation_lines(id,stock_item_id,quantity,unit_cost,explanation)').eq('company_id',cid()).order('stock_date',{ascending:false}).order('created_at',{ascending:false});if(error){host.innerHTML=`<div class="empty-state">${esc(error.message)}</div>`;return}const rows=data||[];
 // Load reconciliation lines independently: embedded relationships may be truncated for large stock takes.
 if(rows.length){
   const groups=new Map(rows.map(r=>[String(r.id),[]]));
   let offset=0;const pageSize=500;
   while(true){
     const resp=await sb.from('inventory_reconciliation_lines').select('reconciliation_id,stock_item_id,quantity,unit_cost').eq('company_id',cid()).order('id').range(offset,offset+pageSize-1);
     if(resp.error){host.innerHTML=`<div class="empty-state">${esc(resp.error.message)}</div>`;return}
     for(const line of resp.data||[]){const list=groups.get(String(line.reconciliation_id));if(list)list.push(line)}
     if((resp.data||[]).length<pageSize)break;
     offset+=pageSize;
   }
   rows.forEach(r=>{r.inventory_reconciliation_lines=groups.get(String(r.id))||[]});
 }
 host.innerHTML=rows.length?`<div style="overflow:auto"><table class="inventory-recon-table"><thead><tr><th>Reconciliation No.</th><th>Date</th><th>Items Counted</th><th>Physical Stock Value</th><th>Notes</th><th>Actions</th></tr></thead><tbody>${rows.map(r=>{const ls=r.inventory_reconciliation_lines||[],total=ls.reduce((a,x)=>a+num(x.quantity)*num(x.unit_cost),0);return `<tr><td><b>${esc(r.reconciliation_no)}</b></td><td>${esc(r.stock_date)}</td><td>${ls.length}</td><td>${money(total)}</td><td>${esc(r.notes||'—')}</td><td><div class="recon-actions"><button class="mini-btn" type="button" data-ir-view="${r.id}">View</button><button class="mini-btn" type="button" data-ir-edit="${r.id}">Edit</button><button class="mini-btn danger" type="button" data-ir-delete="${r.id}">Delete</button></div></td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty-state">No inventory reconciliations posted yet.</div>';
 qa('[data-ir-edit],[data-ir-delete]',host).forEach(b=>b.remove());qa('[data-ir-view]',host).forEach(b=>b.onclick=()=>openReconciliation(rows.find(x=>x.id===b.dataset.irView),true));qa('[data-ir-edit]',host).forEach(b=>b.onclick=()=>openReconciliation(rows.find(x=>x.id===b.dataset.irEdit),false));qa('[data-ir-delete]',host).forEach(b=>b.onclick=async()=>{const r=rows.find(x=>x.id===b.dataset.irDelete);if(!confirm(`Delete ${r?.reconciliation_no||'this reconciliation'}? Later calculations will use the next available earlier physical count.`))return;try{await rpc('delete_inventory_reconciliation_v2',{p_company_id:cid(),p_reconciliation_id:b.dataset.irDelete});await window.finsightReloadCloudState?.();await refreshInventoryV1855();await loadReconciliations();toast('Reconciliation deleted')}catch(e){toast(e.message||String(e))}})
}
window.renderInventory=function(){
 const sec=q('#inventory');if(!sec)return;const now=iso(new Date()),start=now.slice(0,8)+'01';
 sec.innerHTML=`<div class="section-title"><div><h3>Inventory & Cost of Sales</h3><div class="small-note">Physical stock reconciliation with automatic variance, plus period Cost of Sales.</div></div><div class="cogs-actions"><button class="btn" id="stockItemsBtn">Purchase / Recipe Items</button><button class="btn" id="recipeManagerBtn">Menu Items & Recipes</button></div></div><div class="card panel"><div class="cogs-v1855-bar"><div class="field"><label>COGS From</label><input class="input" id="cogsFrom" type="date" value="${start}"></div><div class="field"><label>COGS To</label><input class="input" id="cogsTo" type="date" value="${now}"></div><button class="btn" id="refreshCogsBtn">Refresh COGS</button></div></div><div class="grid kpis" style="margin-top:16px"><div class="card kpi"><div class="label">Opening Stock</div><div class="value" id="openingVal">KSh 0</div></div><div class="card kpi"><div class="label">Inventory Purchases</div><div class="value" id="purchVal">KSh 0</div></div><div class="card kpi"><div class="label">Closing Stock</div><div class="value" id="closingVal">KSh 0</div></div><div class="card kpi"><div class="label">Calculated COGS</div><div class="value" id="calcCogs">KSh 0</div></div></div><div class="section-title" style="margin-top:18px"><div><h3>Inventory Reconciliations</h3></div></div><div class="card table-card" id="inventoryReconHistory"><div class="empty-state">Loading reconciliations…</div></div><table style="display:none"><tbody id="inventoryTable"></tbody></table>`;
 q('#refreshCogsBtn').onclick=refreshInventoryV1855;q('#cogsFrom').onchange=refreshInventoryV1855;q('#cogsTo').onchange=refreshInventoryV1855;q('#stockItemsBtn').onclick=()=>typeof manageSimpleList==='function'?manageSimpleList('stock'):toast('Stock item manager unavailable');q('#recipeManagerBtn').onclick=()=>typeof window.openRecipeManager==='function'?window.openRecipeManager():toast('Recipe manager is unavailable.');refreshInventoryV1855();loadReconciliations();
};

function boot(){stabilizeDashboard();if(activePage('inventory'))setTimeout(()=>window.renderInventory(),120)}
document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(boot,450));
document.addEventListener('click',e=>{if(e.target.closest('[data-page="dashboard"]'))setTimeout(stabilizeDashboard,500);if(e.target.closest('[data-page="inventory"]'))setTimeout(()=>window.renderInventory(),500)});
setTimeout(boot,3000);setTimeout(stabilizeDashboard,3800);
})();
