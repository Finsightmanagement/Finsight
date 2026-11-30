
(function(){
'use strict';
const q=s=>document.querySelector(s);
const qa=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>typeof fmt==='function'?fmt(Number(n||0)):'KSh '+Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:2});
const num=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return Number(o[k]||0)}return 0};
const val=(o,...ks)=>{for(const k of ks){if(o&&o[k]!=null&&o[k]!=='')return o[k]}return ''};
function bounds(){
  const now=new Date();
  const end=q('#reportTo')?.value||now.toISOString().slice(0,10);
  const start=q('#reportFrom')?.value||new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);
  return {start,end};
}
function splitBalance(r,prefix){
  let d=num(r,prefix+'_debit',prefix+'Debit');
  let c=num(r,prefix+'_credit',prefix+'Credit');
  if(!d&&!c){
    const b=num(r,prefix+'_balance',prefix+'Balance');
    if(b>=0)d=b;else c=Math.abs(b);
  }
  return {d,c};
}
async function renderTrial(){
  const box=q('#reportTrial'); if(!box)return;
  const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
  if(!sb||!cid){box.innerHTML='<div class="report-card"><div class="empty-state">FinSight cloud connection is not ready.</div></div>';return;}
  const {start,end}=bounds();
  box.innerHTML='<div class="report-card"><div class="empty-state">Loading trial balance…</div></div>';
  try{
    const {data,error}=await sb.rpc('get_trial_balance',{p_company_id:cid,p_start_date:start,p_end_date:end});
    if(error)throw error;
    const rows=Array.isArray(data)?data:(data?[data]:[]);
    let od=0,oc=0,pd=0,pc=0,cd=0,cc=0;
    const body=rows.map(r=>{
      const ob=splitBalance(r,'opening');
      const cb=splitBalance(r,'closing');
      const deb=num(r,'period_debit','period_debits','debit','debits');
      const cred=num(r,'period_credit','period_credits','credit','credits');
      od+=ob.d; oc+=ob.c; pd+=deb; pc+=cred; cd+=cb.d; cc+=cb.c;
      return `<tr><td>${esc(val(r,'account_name','name'))}</td><td>${esc(val(r,'account_type','type'))}</td><td>${esc(val(r,'sub_type','account_sub_type'))}</td><td>${money(ob.d)}</td><td>${money(ob.c)}</td><td>${money(deb)}</td><td>${money(cred)}</td><td>${money(cb.d)}</td><td>${money(cb.c)}</td></tr>`;
    }).join('');
    const header=typeof reportHeader==='function'?reportHeader('TRIAL BALANCE',start,end):`<div class="report-headline"><h3>TRIAL BALANCE</h3><div>${esc(start)} to ${esc(end)}</div></div>`;
    box.innerHTML=`<div class="report-card">${header}<div class="small-note" style="margin-bottom:12px">Live from posted accounting journals.</div>
      <div class="summary-strip">
        <div class="summary-box"><span>Period Debits</span><b>${money(pd)}</b></div>
        <div class="summary-box"><span>Period Credits</span><b>${money(pc)}</b></div>
        <div class="summary-box"><span>Period Difference</span><b>${money(pd-pc)}</b></div>
        <div class="summary-box"><span>Closing Difference</span><b>${money(cd-cc)}</b></div>
      </div>
      <div style="overflow:auto"><table class="live-fin-table" style="min-width:1050px"><thead><tr><th>Account</th><th>Type</th><th>Sub-Type</th><th>Opening Debit</th><th>Opening Credit</th><th>Period Debit</th><th>Period Credit</th><th>Closing Debit</th><th>Closing Credit</th></tr></thead><tbody>
      ${body||'<tr><td colspan="9" class="empty-state">No trial balance activity in this period.</td></tr>'}
      <tr class="grand"><td colspan="3">Totals</td><td>${money(od)}</td><td>${money(oc)}</td><td>${money(pd)}</td><td>${money(pc)}</td><td>${money(cd)}</td><td>${money(cc)}</td></tr>
      </tbody></table></div></div>`;
  }catch(e){
    console.error('[FinSight V18.3 Trial Balance]',e);
    box.innerHTML=`<div class="report-card"><div class="empty-state">Trial Balance could not load: ${esc(e.message||String(e))}</div></div>`;
  }
}
function activateTrial(){
  qa('.report-tab').forEach(x=>x.classList.remove('active'));
  const b=q('.report-tab[data-report="trial"]'); if(b)b.classList.add('active');
  qa('.report-panel').forEach(x=>{x.classList.add('hidden');x.classList.remove('active')});
  const p=q('#reportTrial'); if(p){p.classList.remove('hidden');p.classList.add('active')}
  renderTrial();
}
function bind(){
  const b=q('.report-tab[data-report="trial"]');
  if(b)b.onclick=(e)=>{e.preventDefault();e.stopPropagation();activateTrial();};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
setTimeout(bind,1000);
document.addEventListener('click',e=>{
  if(e.target.closest('#refreshReportsBtn')&&q('.report-tab[data-report="trial"]')?.classList.contains('active'))setTimeout(renderTrial,80);
});
document.addEventListener('finsight:cloud-state-loaded',()=>{if(q('.report-tab[data-report="trial"]')?.classList.contains('active'))setTimeout(renderTrial,80)});
window.finsightRenderTrialBalance=renderTrial;
})();
