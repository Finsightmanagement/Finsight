
(function(){
'use strict';
const q=s=>document.querySelector(s);
const money=n=>typeof fmt==='function'?fmt(Number(n||0)):'KSh '+Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));
const arr=d=>Array.isArray(d)?d:(d?[d]:[]);
const num=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return Number(o[k]||0)}return 0};
const val=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return o[k]}return ''};
function asAt(){return q('#reportTo')?.value||new Date().toISOString().slice(0,10)}
async function rpc(name,args){
 const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
 if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
 for(let attempt=0;attempt<2;attempt++){
  const {data,error}=await sb.rpc(name,args);
  if(!error)return data;
  if(attempt===1||!/statement timeout|57014|timed out|timeout/i.test(String(error.message||'')))throw error;
 }
}
function sectionOf(r){const x=String(val(r,'section','account_type')||'').toLowerCase();if(x.includes('asset'))return 'Assets';if(x.includes('liabil'))return 'Liabilities';if(x.includes('equity'))return 'Equity';return '';}
function subtypeOf(r){return String(val(r,'sub_type','account_sub_type')||'').toLowerCase();}
function rowsHtml(rows,empty){return rows.length?rows.map(r=>`<tr><td>${esc(val(r,'account_name','name')||'Account')}</td><td>${money(num(r,'amount','balance'))}</td></tr>`).join(''):`<tr><td class="muted">${esc(empty)}</td><td>${money(0)}</td></tr>`;}
async function renderLiveBalanceSheet(){
 const box=q('#reportBalance'); if(!box)return;
 const date=asAt(); box.innerHTML='<div class="report-card"><div class="empty-state">Loading balance sheet…</div></div>';
 try{
  const cid=window.finsightOnline.companyId;
  const [detail,summary]=await Promise.all([rpc('get_balance_sheet',{p_company_id:cid,p_as_of_date:date}),rpc('get_balance_sheet_summary',{p_company_id:cid,p_as_of_date:date})]);
  const rows=arr(detail),s=arr(summary)[0]||{};
  const assets=rows.filter(r=>sectionOf(r)==='Assets'), liabilities=rows.filter(r=>sectionOf(r)==='Liabilities'), equity=rows.filter(r=>sectionOf(r)==='Equity');
  const currentAssets=assets.filter(r=>!/(non[- ]?current|fixed|property|plant|equipment|ppe|long[- ]?term)/i.test(subtypeOf(r)));
  const nonCurrentAssets=assets.filter(r=>/(non[- ]?current|fixed|property|plant|equipment|ppe|long[- ]?term)/i.test(subtypeOf(r)));
  const currentLiabilities=liabilities.filter(r=>!/(non[- ]?current|long[- ]?term)/i.test(subtypeOf(r)));
  const nonCurrentLiabilities=liabilities.filter(r=>/(non[- ]?current|long[- ]?term)/i.test(subtypeOf(r)));
  const sum=a=>a.reduce((t,r)=>t+num(r,'amount','balance'),0);
  const ta=num(s,'total_assets')||sum(assets), tl=num(s,'total_liabilities')||sum(liabilities), te=(s.total_equity!=null?Number(s.total_equity):sum(equity)), diff=num(s,'balance_difference','difference');
  const header=typeof reportHeader==='function'?reportHeader('BALANCE SHEET','',date):`<div class="report-headline"><h3>BALANCE SHEET</h3><div>As at ${esc(date)}</div></div>`;
  box.innerHTML=`<div class="report-card">${header}<div class="small-note" style="margin-bottom:12px">Live from posted accounting journals.</div><table class="balance-vertical"><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>
  <tr class="section-heading"><td colspan="2">Assets</td></tr><tr class="section-heading"><td colspan="2">Current Assets</td></tr>${rowsHtml(currentAssets,'No current assets posted')}<tr class="subtotal"><td>Total Current Assets</td><td>${money(sum(currentAssets))}</td></tr>
  <tr class="section-heading"><td colspan="2">Non-Current Assets</td></tr>${rowsHtml(nonCurrentAssets,'No non-current assets posted')}<tr class="subtotal"><td>Total Non-Current Assets</td><td>${money(sum(nonCurrentAssets))}</td></tr><tr class="grand"><td>Total Assets</td><td>${money(ta)}</td></tr>
  <tr class="section-heading"><td colspan="2">Liabilities</td></tr><tr class="section-heading"><td colspan="2">Current Liabilities</td></tr>${rowsHtml(currentLiabilities,'No current liabilities posted')}<tr class="subtotal"><td>Total Current Liabilities</td><td>${money(sum(currentLiabilities))}</td></tr>
  <tr class="section-heading"><td colspan="2">Non-Current Liabilities</td></tr>${rowsHtml(nonCurrentLiabilities,'No non-current liabilities posted')}<tr class="subtotal"><td>Total Non-Current Liabilities</td><td>${money(sum(nonCurrentLiabilities))}</td></tr><tr class="grand"><td>Total Liabilities</td><td>${money(tl)}</td></tr>
  <tr class="section-heading"><td colspan="2">Equity</td></tr>${rowsHtml(equity,'No equity posted')}<tr class="subtotal"><td>Total Equity</td><td>${money(te)}</td></tr><tr class="grand"><td>Total Liabilities &amp; Equity</td><td>${money(tl+te)}</td></tr><tr class="grand"><td>Balance Difference</td><td>${money(diff)}</td></tr>
  </tbody></table></div>`;
 }catch(e){console.error('[FinSight V18.2 Balance Sheet]',e);box.innerHTML=`<div class="report-card"><div class="empty-state">Balance Sheet could not load: ${esc(e.message||String(e))}</div></div>`;}
}
window.finsightRenderLiveBalanceSheet=renderLiveBalanceSheet;
document.addEventListener('click',e=>{if(e.target.closest('.report-tab[data-report="balance"]'))setTimeout(renderLiveBalanceSheet,350);if(e.target.closest('#refreshReportsBtn')&&q('.report-tab[data-report="balance"]')?.classList.contains('active'))setTimeout(renderLiveBalanceSheet,350);});
document.addEventListener('finsight:cloud-state-loaded',()=>{if(q('.report-tab[data-report="balance"]')?.classList.contains('active'))setTimeout(renderLiveBalanceSheet,80)});
})();
