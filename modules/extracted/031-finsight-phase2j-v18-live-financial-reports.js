
(function(){
'use strict';
const q=s=>document.querySelector(s);
const money=n=>typeof fmt==='function'?fmt(Number(n||0)):'KSh '+Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const arr=d=>Array.isArray(d)?d:(d?[d]:[]);
const first=d=>arr(d)[0]||{};
const n=(o,...ks)=>{for(const k of ks)if(o&&o[k]!=null&&o[k]!=='')return Number(o[k]||0);return 0};
const v=(o,...ks)=>{for(const k of ks)if(o&&o[k]!=null&&o[k]!=='')return o[k];return ''};
async function rpc(name,args){const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');const {data,error}=await sb.rpc(name,args);if(error)throw error;return data;}
function dates(f,t){const now=new Date(),end=t||now.toISOString().slice(0,10),start=f||new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);return {start,end};}
function hdr(title,start,end){return typeof reportHeader==='function'?reportHeader(title,start,end):`<div class="report-headline"><h3>${esc(title)}</h3><div>${esc(start)} to ${esc(end)}</div></div>`;}
async function pnl(start,end){return Promise.all([rpc('get_profit_and_loss',{p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end}),rpc('get_profit_and_loss_summary',{p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end})]);}
async function paymentTypeRevenue(start,end){
  const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
  if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
  const {data:types,error:typeError}=await sb.from('payment_types').select('id,name').eq('company_id',cid);
  if(typeError)throw typeError;
  const names=new Map((types||[]).map(x=>[String(x.id),String(x.name||'Unspecified')]));
  const amounts=new Map([...names.values()].map(name=>[name,0]));
  const pageSize=1000;
  for(let offset=0;;offset+=pageSize){
    const {data,error}=await sb.from('sales')
      .select('id,payment_type_id,total_amount')
      .eq('company_id',cid).gte('sale_date',start).lte('sale_date',end)
      .order('id',{ascending:true}).range(offset,offset+pageSize-1);
    if(error)throw error;
    for(const sale of data||[]){
      const name=names.get(String(sale.payment_type_id))||'Unspecified';
      amounts.set(name,(amounts.get(name)||0)+Number(sale.total_amount||0));
    }
    if(!data||data.length<pageSize)break;
  }
  return [...amounts].map(([name,amount])=>({name,amount})).filter(row=>Math.abs(row.amount)>0.000001).sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name));
}
function pnlHTML(rows,summary,inventory,inventoryError,periodPosting,postingError,paymentRevenue,paymentRevenueError){
  // Periodic inventory is the management food-cost calculation; purchases alone are NOT food cost.
  // The posted Food Cost account may contain the purchases already booked by supplier bills.
  // Preserve the ledger figures separately and never silently change financial journal entries.
  const s=first(summary), detail=arr(rows);
  const periodPosted=String(periodPosting?.status||'').toLowerCase()==='posted';
  const rev=n(s,'total_revenue','revenue');
  const exclusive=rev/1.18, vat=exclusive*0.16, levy=exclusive*0.02;
  const postedCogs=n(s,'total_cost_of_sales','total_cogs','cost_of_sales');
  const expenses=n(s,'total_expenses','operating_expenses','expenses');
  const hasInventory=inventory && inventory.cost_of_sales != null &&
      Number.isFinite(Number(inventory.cost_of_sales));
  const opening=hasInventory?n(inventory,'opening_stock'):null;
  const purchases=hasInventory?n(inventory,'purchases'):null;
  const closing=hasInventory?n(inventory,'closing_stock'):null;
  const calculated=hasInventory?n(inventory,'cost_of_sales'):null;
  const foodCost=hasInventory?calculated:postedCogs;
  const gross=exclusive-foodCost, net=gross-expenses;
  const pct=x=>exclusive?(Number(x)/exclusive*100).toFixed(1)+'%':'0.0%';
  const tr=(label,value,cls='',percent=true)=>`<tr${cls?' class="'+cls+'"':''}><td>${esc(label)}</td><td>${value==null?'—':money(value)}</td><td>${value==null||!percent?'—':pct(value)}</td></tr>`;
  const heading=label=>`<tr class="section-heading"><td colspan="3">${esc(label)}</td></tr>`;
  const section=label=>detail.filter(r=>String(v(r,'section','account_type')).trim().toLowerCase()===label.toLowerCase());
  const accountRows=rs=>rs.map(r=>tr(v(r,'account_name','name')||'Unnamed account',n(r,'amount','balance'))).join('');
  const paymentRows=paymentRevenueError
    ? accountRows(section('Revenue'))
    : (paymentRevenue||[]).map(x=>tr(x.name,x.amount)).join('');
  const mappedTotal=(paymentRevenue||[]).reduce((sum,x)=>sum+Number(x.amount||0),0);
  const adjustment=rev-mappedTotal;
  const reconciliationRow=!paymentRevenueError&&Math.abs(adjustment)>0.01
    ?tr('Unallocated Posted Revenue / Reconciliation',adjustment):'';
  let body=heading('Revenue')+paymentRows+reconciliationRow+tr('Total Revenue',rev,'subtotal');
  body+=tr('Less: VAT @ 16%',-vat,'',false);
  body+=tr('Less: Catering Levy @ 2%',-levy,'',false);
  body+=tr('Revenue After VAT & Catering Levy',exclusive,'subtotal');
  body+=heading('Cost of Sales — Inventory Consumption');
  if(hasInventory){
    body+=tr('Opening Stock',opening,'',false);
    body+=tr('Add: VAT-Exclusive Inventory Purchases',purchases,'',false);
    body+=tr('Goods Available for Sale',opening+purchases,'',false);
    body+=tr('Less: Closing Stock',-closing,'',false);
    body+=tr('Food Cost (Opening + Purchases − Closing)',foodCost,'subtotal');
  }else{
    body+=`<tr><td colspan="3" class="small-note">Inventory calculation unavailable${inventoryError?': '+esc(inventoryError):''}. Showing posted ledger COGS as fallback.</td></tr>`;
    body+=tr('Food Cost — Ledger Fallback',foodCost,'subtotal');
  }
  body+=tr('Gross Profit / (Loss) — After Tax Deductions'+(!periodPosted&&hasInventory?' (Provisional)':''),gross,'grand');
  body+=heading('Operating Expenses')+accountRows(section('Expenses'))+tr('Total Expenses',expenses,'subtotal')+tr('Net Profit / (Loss) — After Tax Deductions'+(!periodPosted&&hasInventory?' (Provisional)':''),net,'grand');
  return `<table class="live-fin-table pnl-statement"><thead><tr><th>Account</th><th>Amount</th><th>% of Revenue</th></tr></thead><tbody>${body}</tbody></table>`;
}
async function postingForPnl(start,end){
  const sb=window.finsightSupabase,companyId=window.finsightOnline?.companyId;
  if(!sb||!companyId)return {data:null,error:'Company is not selected'};
  try{
    const {data,error}=await sb.from('cogs_period_postings')
      .select('status,period_start,period_end,opening_stock,purchases,closing_stock,calculated_cogs')
      .eq('company_id',companyId).eq('period_start',start).eq('period_end',end)
      .eq('status','Posted').limit(1);
    if(error)throw error;
    return {data:data?.[0]||null,error:null};
  }catch(e){return {data:null,error:e.message||String(e)};}
}
async function inventoryForPnl(start,end){
  try{
    return {data:first(await rpc('get_cogs_period_summary',{
      p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end
    })),error:null};
  }catch(error){return {data:null,error:error.message||String(error)};}
}
async function cash(start,end){return Promise.all([rpc('get_cash_flow',{p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end}),rpc('get_cash_flow_summary',{p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end})]);}
function cashPaymentType(r){
  const ref=String(v(r,'reference','memo')||'').trim();
  const receipt=(state.receipts||[]).find(x=>String(x.reference||'').trim()===ref);
  const sale=receipt?(state.sales||[]).find(x=>x.id===receipt.saleId):null;
  return sale?.paymentType||'Unspecified Payment Type';
}
function groupedCashRows(rows){
  const out=[],groups=new Map();
  for(const r of arr(rows)){
    const source=String(v(r,'source_type','description')||'').trim();
    const inflow=n(r,'inflow','money_in','debit'),outflow=n(r,'outflow','money_out','credit');
    if(/sales?\s*receipt|sales?\s*collection/i.test(source) && inflow>0 && outflow===0){
      const date=String(v(r,'entry_date','date')||''),activity=String(v(r,'activity','cash_flow_class','classification')||'Operating');
      const paymentType=cashPaymentType(r),key=[date,activity,paymentType].join('|');
      if(!groups.has(key)){const g={entry_date:date,activity,source_type:'Sales Collections',reference:paymentType,inflow:0,outflow:0,net_cash_flow:0};groups.set(key,g);out.push(g);}
      const g=groups.get(key);g.inflow+=inflow;g.net_cash_flow+=n(r,'net_cash_flow','net_effect','net')||inflow;
    }else out.push(r);
  }
  return out;
}
function cashHTML(rows,summary){const s=first(summary),op=n(s,'operating_cash_flow','operating_cashflow'),inv=n(s,'investing_cash_flow','investing_cashflow'),fin=n(s,'financing_cash_flow','financing_cashflow'),net=n(s,'net_cash_flow','net_cashflow');const body=groupedCashRows(rows).map(r=>`<tr><td>${esc(v(r,'entry_date','date'))}</td><td>${esc(v(r,'activity','cash_flow_class','classification'))}</td><td>${esc(v(r,'source_type','description'))}</td><td>${esc(v(r,'reference','memo'))}</td><td>${money(n(r,'inflow','money_in','debit'))}</td><td>${money(n(r,'outflow','money_out','credit'))}</td><td>${money(n(r,'net_cash_flow','net_effect','net'))}</td></tr>`).join('');return `<div class="summary-strip"><div class="summary-box"><span>Operating</span><b>${money(op)}</b></div><div class="summary-box"><span>Investing</span><b>${money(inv)}</b></div><div class="summary-box"><span>Financing</span><b>${money(fin)}</b></div><div class="summary-box"><span>Net Cash Flow</span><b>${money(net)}</b></div></div><table class="live-fin-table"><thead><tr><th>Date</th><th>Class</th><th>Transaction</th><th>Payment Type / Reference</th><th>Money In</th><th>Money Out</th><th>Net</th></tr></thead><tbody>${body||'<tr><td colspan="7" class="empty-state">No cash flow activity in this period.</td></tr>'}</tbody></table>`;}
async function balance(asOf){return Promise.all([rpc('get_balance_sheet',{p_company_id:window.finsightOnline.companyId,p_as_of_date:asOf}),rpc('get_balance_sheet_summary',{p_company_id:window.finsightOnline.companyId,p_as_of_date:asOf})]);}
function balanceHTML(rows,summary){const s=first(summary),assets=n(s,'total_assets'),liab=n(s,'total_liabilities'),eq=n(s,'total_equity'),diff=n(s,'balance_difference','difference');let body='';for(const sec of ['Assets','Liabilities','Equity']){const rs=arr(rows).filter(r=>String(v(r,'section','account_type')).toLowerCase()===sec.toLowerCase());if(rs.length)body+=`<tr class="section-row"><td colspan="2">${sec}</td></tr>`+rs.map(r=>`<tr><td>${esc(v(r,'account_name','name'))}</td><td>${money(n(r,'amount','balance'))}</td></tr>`).join('');}body+=`<tr class="subtotal"><td>Total Assets</td><td>${money(assets)}</td></tr><tr class="subtotal"><td>Total Liabilities</td><td>${money(liab)}</td></tr><tr class="subtotal"><td>Total Equity</td><td>${money(eq)}</td></tr><tr class="grand"><td>Balance Difference</td><td>${money(diff)}</td></tr>`;return `<table class="live-fin-table balance-vertical"><thead><tr><th>Account</th><th>Amount</th></tr></thead><tbody>${body}</tbody></table>`;}
async function trial(start,end){return rpc('get_trial_balance',{p_company_id:window.finsightOnline.companyId,p_start_date:start,p_end_date:end});}
function trialHTML(rows){let td=0,tc=0;const body=arr(rows).map(r=>{const deb=n(r,'period_debit','debit','debits'),cred=n(r,'period_credit','credit','credits'),close=n(r,'closing_balance','balance');td+=deb;tc+=cred;return `<tr><td>${esc(v(r,'account_name','name'))}</td><td>${esc(v(r,'account_type','type'))}</td><td>${money(n(r,'opening_balance'))}</td><td>${money(deb)}</td><td>${money(cred)}</td><td>${money(close)}</td></tr>`}).join('');return `<table class="live-fin-table"><thead><tr><th>Account</th><th>Type</th><th>Opening</th><th>Debit</th><th>Credit</th><th>Closing</th></tr></thead><tbody>${body||'<tr><td colspan="6" class="empty-state">No trial balance activity.</td></tr>'}<tr class="grand"><td colspan="3">Period Totals</td><td>${money(td)}</td><td>${money(tc)}</td><td>Difference ${money(td-tc)}</td></tr></tbody></table>`;}
async function renderAccountingLive(){
 const pbox=q('#plBox'),cbox=q('#cfBox');if(!pbox||!cbox)return;
 const pd=dates(q('#plFrom')?.value,q('#plTo')?.value),cd=dates(q('#cfFrom')?.value,q('#cfTo')?.value);
 pbox.innerHTML='<div class="live-fin-loading">Loading live P&amp;L…</div>';
 cbox.innerHTML='<div class="live-fin-loading">Loading live cash flow…</div>';
 try{
  const [pr,cr,inv,posting,ptRevenue]=await Promise.all([pnl(pd.start,pd.end),cash(cd.start,cd.end),inventoryForPnl(pd.start,pd.end),postingForPnl(pd.start,pd.end),paymentTypeRevenue(pd.start,pd.end).then(data=>({data,error:null}),e=>({data:null,error:e.message||String(e)}))]);
  pbox.innerHTML=pnlHTML(pr[0],pr[1],inv.data,inv.error,posting.data,posting.error,ptRevenue.data,ptRevenue.error);
  cbox.innerHTML='<div class="live-fin-note">Live from posted accounting journals.</div>'+cashHTML(cr[0],cr[1]);
 }catch(e){console.error('[FinSight Accounting P&L]',e);const h=`<div class="live-fin-error">${esc(e.message||String(e))}</div>`;pbox.innerHTML=h;cbox.innerHTML=h;}
}
function ensureTrialTab(){if(!q('.report-tab[data-report="trial"]')){const tabs=q('.report-tabs');if(tabs)tabs.insertAdjacentHTML('beforeend','<button class="report-tab" data-report="trial">Trial Balance</button>');const reports=q('#reports');if(reports&&!q('#reportTrial'))reports.insertAdjacentHTML('beforeend','<div class="report-panel hidden" id="reportTrial"></div>');}q('.report-tab[data-report="trial"]')?.addEventListener('click',()=>{document.querySelectorAll('.report-tab').forEach(x=>x.classList.remove('active'));q('.report-tab[data-report="trial"]').classList.add('active');document.querySelectorAll('.report-panel').forEach(x=>{x.classList.add('hidden');x.classList.remove('active')});q('#reportTrial')?.classList.remove('hidden');q('#reportTrial')?.classList.add('active');});}
let financialRenderId=0;
async function renderFinancialReportsLive(){
 const currentRender=++financialRenderId;
 ensureTrialTab();const d=dates(q('#reportFrom')?.value,q('#reportTo')?.value);
 // Return the P&L immediately from the same renderer used in Accounting.
 renderLiveReportPnlOnly();
 const jobs=[
  {id:'reportCashFlow',title:'CASH FLOW',load:()=>cash(d.start,d.end),html:x=>`<div class="live-fin-note">Live from posted accounting journals.</div>${cashHTML(x[0],x[1])}`},
  {id:'reportBalance',title:'BALANCE SHEET',load:()=>balance(d.end),html:x=>balanceHTML(x[0],x[1])},
  {id:'reportTrial',title:'TRIAL BALANCE',load:()=>trial(d.start,d.end),html:x=>trialHTML(x)}
 ];
 jobs.forEach(async job=>{
  const box=q('#'+job.id);if(!box)return;
  box.innerHTML='<div class="report-card"><div class="live-fin-loading">Loading live report…</div></div>';
  try{
   const rows=await job.load();if(currentRender!==financialRenderId)return;
   const datesTitle=job.id==='reportBalance'?hdr(job.title,'As at',d.end):hdr(job.title,d.start,d.end);
   box.innerHTML=`<div class="report-card">${datesTitle}${job.html(rows)}</div>`;
  }catch(e){if(currentRender!==financialRenderId)return;console.error('[FinSight '+job.title+']',e);box.innerHTML=`<div class="report-card"><div class="live-fin-error">${esc(e.message||String(e))}</div></div>`;}
 });
}
let fs109FinancialBound=false;function bind(){ensureTrialTab();if(fs109FinancialBound)return;fs109FinancialBound=true;const ap=q('#applyPlFilter'),ac=q('#applyCfFilter'),rr=q('#refreshReportsBtn');if(ap)ap.onclick=()=>{filters.plFrom=q('#plFrom').value;filters.plTo=q('#plTo').value;renderAccountingLive();};if(ac)ac.onclick=()=>{filters.cfFrom=q('#cfFrom').value;filters.cfTo=q('#cfTo').value;renderAccountingLive();};if(rr){const old=rr.onclick;rr.onclick=()=>{filters.reportFrom=q('#reportFrom').value;filters.reportTo=q('#reportTo').value;if(typeof window.renderReports==='function')window.renderReports();setTimeout(renderFinancialReportsLive,0);if(typeof toast==='function')toast('Live reports refreshed');};}document.addEventListener('click',e=>{const nav=e.target.closest('[data-page]');if(!nav)return;if(nav.dataset.page==='accounting')setTimeout(renderAccountingLive,20);if(nav.dataset.page==='reports')setTimeout(renderFinancialReportsLive,30);});}
// Update the live P&L when its Reports tab is selected or its period changes.
let livePnlOnlySequence=0;
async function renderLiveReportPnlOnly(){
 const token=++livePnlOnlySequence;
 const box=q('#reportPl');if(!box||!window.finsightOnline?.companyId)return;
 const d=dates(q('#reportFrom')?.value,q('#reportTo')?.value);
  box.innerHTML='<div class="report-card"><div class="live-fin-loading">Loading live P&amp;L…</div></div>';
 try{
  const [pr,inv,posting,ptRevenue]=await Promise.all([pnl(d.start,d.end),inventoryForPnl(d.start,d.end),postingForPnl(d.start,d.end),paymentTypeRevenue(d.start,d.end).then(data=>({data,error:null}),e=>({data:null,error:e.message||String(e)}))]);
  if(token!==livePnlOnlySequence)return;
  box.innerHTML=`<div class="report-card">${hdr('PROFIT & LOSS',d.start,d.end)}${pnlHTML(pr[0],pr[1],inv.data,inv.error,posting.data,posting.error,ptRevenue.data,ptRevenue.error)}</div>`;
 }catch(e){if(token===livePnlOnlySequence)box.innerHTML=`<div class="report-card"><div class="live-fin-error">${esc(e.message||String(e))}</div></div>`;}
}
document.addEventListener('click',e=>{if(e.target.closest('.report-tab[data-report="pl"]'))setTimeout(renderLiveReportPnlOnly,40)});
['reportFrom','reportTo'].forEach(id=>q('#'+id)?.addEventListener('change',()=>{if(q('.report-tab[data-report="pl"]')?.classList.contains('active'))renderLiveReportPnlOnly()}));
window.finsightRenderLiveReportPnl=renderLiveReportPnlOnly;
window.finsightRenderLiveAccounting=renderAccountingLive;window.finsightRenderLiveFinancialReports=renderFinancialReportsLive;
document.addEventListener('finsight:cloud-state-loaded',()=>{if(q('#accounting')?.classList.contains('active'))renderAccountingLive();if(q('#reports')?.classList.contains('active'))renderFinancialReportsLive();});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();setTimeout(bind,800);
})();
