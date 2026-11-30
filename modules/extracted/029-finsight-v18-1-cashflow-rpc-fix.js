
(function(){
'use strict';
const q=s=>document.querySelector(s);
const money=n=>typeof fmt==='function'?fmt(Number(n||0)):'KSh '+Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const num=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return Number(o[k]||0)}return 0};
const val=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return o[k]}return ''};
const arr=d=>Array.isArray(d)?d:(d?[d]:[]);
function bounds(){
  const now=new Date();
  const end=q('#reportTo')?.value||now.toISOString().slice(0,10);
  const start=q('#reportFrom')?.value||new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);
  return {start,end};
}
async function rpc(name,args){
  const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
  if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
  const {data,error}=await sb.rpc(name,args);
  if(error)throw error;
  return data;
}
function activityName(r){
  const raw=String(val(r,'activity','cash_flow_class','classification')||'Operating').trim();
  if(/^invest/i.test(raw))return 'Investing';
  if(/^financ/i.test(raw))return 'Financing';
  return 'Operating';
}
function detailRows(rows,activity){
  const rs=arr(rows).filter(r=>activityName(r)===activity);
  if(!rs.length)return '<tr><td class="muted">None posted</td><td>'+money(0)+'</td></tr>';

  // Cash Flow Statement is a management summary. Consolidate sales receipts
  // for the selected report period by payment type, while leaving every
  // non-sales cash-flow transaction individually traceable.
  const groupedSales=new Map(), normal=[];
  for(const r of rs){
    const source=String(val(r,'source_type','description')||'Journal Entry').trim();
    const inflow=num(r,'inflow','money_in');
    const outflow=num(r,'outflow','money_out');
    if(/sales?\s*receipt|sales?\s*collection/i.test(source) && inflow>0 && outflow===0){
      const paymentType=String(val(r,'reference','memo')||'Unspecified Payment Type').trim()||'Unspecified Payment Type';
      const key=paymentType.toLowerCase();
      const current=groupedSales.get(key)||{paymentType,amount:0};
      current.amount+=inflow;
      groupedSales.set(key,current);
    }else{
      normal.push(r);
    }
  }

  const salesHtml=[...groupedSales.values()]
    .sort((a,b)=>a.paymentType.localeCompare(b.paymentType))
    .map(g=>`<tr><td>${esc('Sales Receipts — '+g.paymentType)}</td><td>${money(g.amount)}</td></tr>`).join('');

  const normalHtml=normal.map(r=>{
    const inflow=num(r,'inflow','money_in');
    const outflow=num(r,'outflow','money_out');
    const amount=inflow-outflow;
    const label=[val(r,'source_type','description')||'Journal Entry',val(r,'reference','memo')].filter(Boolean).join(' — ');
    return `<tr><td>${esc(label)}</td><td>${amount<0?'('+money(Math.abs(amount))+')':money(amount)}</td></tr>`;
  }).join('');

  return salesHtml+normalHtml;
}
async function renderLiveCashFlow(){
  const box=q('#reportCashFlow');
  if(!box)return;
  const {start,end}=bounds();
  box.innerHTML='<div class="report-card"><div class="empty-state">Loading cash flow…</div></div>';
  try{
    const cid=window.finsightOnline.companyId;
    const [rows,summary]=await Promise.all([
      rpc('get_cash_flow',{p_company_id:cid,p_start_date:start,p_end_date:end}),
      rpc('get_cash_flow_summary',{p_company_id:cid,p_start_date:start,p_end_date:end})
    ]);
    const s=arr(summary)[0]||{};
    const op=num(s,'operating_cash_flow','operating_cashflow');
    const inv=num(s,'investing_cash_flow','investing_cashflow');
    const fin=num(s,'financing_cash_flow','financing_cashflow');
    const net=num(s,'net_cash_flow','net_cashflow');
    const header=typeof reportHeader==='function'?reportHeader('CASH FLOW STATEMENT',start,end):`<div class="report-headline"><h3>CASH FLOW STATEMENT</h3><div>${esc(start)} to ${esc(end)}</div></div>`;
    box.innerHTML=`<div class="report-card">${header}
      <div class="small-note" style="margin-bottom:12px">Live from posted accounting journals.</div>
      <table class="cashflow-statement"><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>
        <tr class="section-heading"><td colspan="2">Cash Flows from Operating Activities</td></tr>
        ${detailRows(rows,'Operating')}
        <tr class="subtotal"><td>Net Cash from Operating Activities</td><td>${money(op)}</td></tr>
        <tr class="section-heading"><td colspan="2">Cash Flows from Investing Activities</td></tr>
        ${detailRows(rows,'Investing')}
        <tr class="subtotal"><td>Net Cash from Investing Activities</td><td>${money(inv)}</td></tr>
        <tr class="section-heading"><td colspan="2">Cash Flows from Financing Activities</td></tr>
        ${detailRows(rows,'Financing')}
        <tr class="subtotal"><td>Net Cash from Financing Activities</td><td>${money(fin)}</td></tr>
        <tr class="grand"><td>Net Increase / (Decrease) in Cash and Cash Equivalents</td><td>${money(net)}</td></tr>
      </tbody></table></div>`;
  }catch(e){
    console.error('[FinSight V18.1 Cash Flow]',e);
    box.innerHTML=`<div class="report-card"><div class="empty-state">Cash Flow could not load: ${esc(e.message||String(e))}</div></div>`;
  }
}
window.finsightRenderLiveCashFlow=renderLiveCashFlow;
document.addEventListener('click',e=>{
  if(e.target.closest('.report-tab[data-report="cashflow"]'))setTimeout(renderLiveCashFlow,300);
  if(e.target.closest('#refreshReportsBtn') && q('.report-tab[data-report="cashflow"]')?.classList.contains('active'))setTimeout(renderLiveCashFlow,300);
});
document.addEventListener('finsight:cloud-state-loaded',()=>{if(q('.report-tab[data-report="cashflow"]')?.classList.contains('active'))setTimeout(renderLiveCashFlow,50)});
})();
