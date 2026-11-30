
(function(){
  'use strict';
  const q=s=>document.querySelector(s);
  const money=n=>typeof fmt==='function'?fmt(Number(n||0)):'KSh '+Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:2});
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let lastRecon=null;

  function monthBounds(m){
    if(!m) return null;
    const [y,mo]=m.split('-').map(Number);
    return {start:`${m}-01`,end:new Date(Date.UTC(y,mo,0)).toISOString().slice(0,10)};
  }
  function bankAccount(id){return (state.accounts||[]).find(a=>String(a.id)===String(id));}
  function liveBankRows(){return (state.accounts||[]).filter(a=>String(a.type||'').toLowerCase()==='asset' && String(a.sub||'').toLowerCase()==='bank');}

  function displayChequeLines(rows){
    const chequeMap=new Map((state.cheques||[]).map(c=>[String(c.id),c]));
    const accountName=id=>(state.accounts||[]).find(a=>a.id===id)?.name||'';
    const result=[];
    for(const r of rows){
      const isCheque=String(r.source_type||'').toLowerCase()==='cheque';
      const cheque=isCheque?chequeMap.get(String(r.source_id||'')):null;
      const lines=(cheque?.lines||[]).filter(l=>Number(l.gross||l.rate||0)>0);
      const movement=Number(r.movement??(Number(r.debit||0)-Number(r.credit||0)));
      const sum=lines.reduce((n,l)=>n+Math.round(Number(l.gross||l.rate||0)*100),0)/100;
      // Expand display only when the bank's one posted credit exactly matches all cheque lines.
      if(!cheque||lines.length<2||movement>=0||Math.abs(sum+movement)>.01){
        result.push(r);continue;
      }
      let running=Number(r.running_balance||0)-movement;
      for(const [index,l] of lines.entries()){
        const amount=Math.round(Number(l.gross||l.rate||0)*100)/100;
        running=Math.round((running-amount)*100)/100;
        const detail=[l.desc,l.supplier||accountName(l.accountId)].filter(Boolean).join(' · ');
        result.push({...r,source_type:'Cheque',reference:(r.reference||cheque.no||'—')+' · '+(index+1)+'/'+lines.length+(detail?' · '+detail:''),
          description:detail,memo:detail,debit:0,credit:amount,movement:-amount,
          running_balance:index===lines.length-1?Number(r.running_balance||0):running});
      }
    }
    return result;
  }

  async function loadLedger(){
    const sb=window.finsightSupabase, online=window.finsightOnline||{};
    const id=q('#reconBank')?.value, m=q('#reconMonth')?.value, body=q('#reconTransactions');
    if(!sb||!online.companyId||!id||!m||!body)return;
    const b=monthBounds(m);
    body.innerHTML='<tr><td colspan="6"><div class="empty-state">Loading bank ledger…</div></td></tr>';
    const {data,error}=await sb.rpc('get_bank_ledger',{p_company_id:online.companyId,p_bank_account_id:id,p_start_date:b.start,p_end_date:b.end});
    if(error){body.innerHTML=`<tr><td colspan="6"><div class="empty-state">${esc(error.message)}</div></td></tr>`;return;}
    const rows=displayChequeLines(data||[]);
    const closing=rows.length?Number(rows[rows.length-1].running_balance||0):0;
    q('#reconBook').textContent=money(closing);
    body.innerHTML=rows.length?rows.map(r=>{
      const movement=Number(r.movement??(Number(r.debit||0)-Number(r.credit||0)));
      const moneyIn=movement>0?movement:0, moneyOut=movement<0?-movement:0;
      const label=r.source_type||r.description||'Journal Entry';
      const ref=r.reference||r.memo||r.description||'—';
      return `<tr><td>${esc(r.entry_date||'')}</td><td>${esc(label)}</td><td>${esc(ref)}</td><td class="bank-tx-positive">${moneyIn?money(moneyIn):'—'}</td><td class="bank-tx-negative">${moneyOut?money(moneyOut):'—'}</td><td>${money(r.running_balance||0)}</td></tr>`;
    }).join(''):'<tr><td colspan="6"><div class="empty-state">No posted bank transactions in this month.</div></td></tr>';
    return {rows,closing,bounds:b};
  }

  async function loadHistory(){
    const host=q('#reconHistory'), id=q('#reconBank')?.value, sb=window.finsightSupabase, online=window.finsightOnline||{};
    if(!host||!id||!sb||!online.companyId)return;
    host.innerHTML='<div class="empty-state">Loading reconciliation history…</div>';
    const {data,error}=await sb.rpc('get_bank_reconciliations',{p_company_id:online.companyId,p_bank_account_id:id});
    if(error){host.innerHTML=`<div class="empty-state">${esc(error.message)}</div>`;return;}
    const rows=data||[];
    host.innerHTML=rows.length?`<table><thead><tr><th>As At</th><th>Statement Balance</th><th>Book Balance</th><th>Difference</th><th>Notes</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.reconciliation_month||r.as_of_date||'')}</td><td>${money(r.statement_closing_balance)}</td><td>${money(r.book_closing_balance)}</td><td>${money(r.difference)}</td><td>${esc(r.notes||'—')}</td></tr>`).join('')}</tbody></table>`:'<div class="empty-state">No saved reconciliations for this bank.</div>';
  }

  async function refresh(){
    try{await loadLedger();await loadHistory();}catch(e){toast(e.message||String(e));}
  }

  window.renderBanking=function(){
    const sec=q('#banking'); if(!sec)return;
    sec.innerHTML=`<div class="section-title"><div><h3>Banking & Reconciliation</h3><div class="small-note">Live bank ledger and reconciliation from posted Supabase journals.</div></div></div>
    <div class="card panel"><div class="toolbar">
      <div class="field"><label>Bank Account</label><select class="input" id="reconBank"></select></div>
      <div class="field"><label>Reconciliation Month</label><input class="input" id="reconMonth" type="month"></div>
      <div class="field"><label>Statement Closing Balance</label><input class="input" id="statementBalance" type="number" step="0.01" placeholder="0.00"></div>
      <button class="btn" id="refreshBankLedgerBtn">Refresh Ledger</button><button class="btn primary" id="checkReconBtn">Save Reconciliation</button>
    </div>
    <div class="recon-panel" style="margin-top:16px"><div class="recon-status"><span>Book Closing Balance</span><div class="big" id="reconBook">KSh 0</div><div class="small-note">Calculated from posted journal entries</div></div><div class="recon-status"><span>Difference</span><div class="big" id="reconDifference">KSh 0</div><div class="small-note" id="reconMessage">Enter the statement closing balance to compare.</div></div></div>
    <div class="card table-card" style="box-shadow:none;margin-top:16px"><table class="bank-tx-table"><thead><tr><th>Date</th><th>Transaction</th><th>Reference / Memo</th><th>Money In</th><th>Money Out</th><th>Running Balance</th></tr></thead><tbody id="reconTransactions"></tbody></table></div>
    <div class="modal-actions"><button class="btn" id="downloadReconBtn">Generate Reconciliation PDF</button></div></div>
    <div class="section-title" style="margin-top:18px"><div><h3>Reconciliation History</h3><div class="small-note">Saved reconciliations for the selected bank.</div></div></div><div class="card table-card" id="reconHistory"><div class="empty-state">Loading…</div></div>`;
    const sel=q('#reconBank'); sel.innerHTML=liveBankRows().map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
    q('#reconMonth').value=today().slice(0,7);
    sel.onchange=refresh; q('#reconMonth').onchange=refresh; q('#refreshBankLedgerBtn').onclick=refresh;
    q('#statementBalance').oninput=async()=>{const x=await loadLedger();if(!x)return;const v=q('#statementBalance').value;if(v===''){q('#reconDifference').textContent=money(0);return;}const diff=Number(v)-x.closing;q('#reconDifference').textContent=money(diff);q('#reconMessage').textContent=Math.abs(diff)<.005?'Matched — book and statement balances agree.':'Difference detected — review the ledger before saving.';};
    q('#checkReconBtn').onclick=async()=>{
      const id=sel.value,m=q('#reconMonth').value,v=q('#statementBalance').value,sb=window.finsightSupabase,online=window.finsightOnline||{};
      if(!id||!m)return toast('Choose bank and month'); if(v==='')return toast('Enter statement closing balance');
      const b=monthBounds(m); const btn=q('#checkReconBtn'); btn.disabled=true;btn.textContent='Saving…';
      try{const {data,error}=await sb.rpc('save_bank_reconciliation',{p_company_id:online.companyId,p_bank_account_id:id,p_as_of_date:b.end,p_statement_closing_balance:Number(v),p_notes:'Saved from FinSight Banking & Reconciliation'});if(error)throw error;lastRecon=data;await refresh();const x=await loadLedger();const diff=Number(v)-Number(x?.closing||0);q('#reconDifference').textContent=money(diff);q('#reconMessage').textContent=Math.abs(diff)<.005?'Matched — reconciliation saved.':'Reconciliation saved with a difference of '+money(diff)+'.';toast('Bank reconciliation saved');}catch(e){toast(e.message||String(e));}finally{btn.disabled=false;btn.textContent='Save Reconciliation';}
    };
    q('#downloadReconBtn').onclick=async()=>{const x=await loadLedger();if(!x)return toast('Load a bank ledger first');const bank=bankAccount(sel.value),stmt=q('#statementBalance').value;let runRows=x.rows.map(r=>`<tr><td>${esc(r.entry_date||'')}</td><td>${esc(r.source_type||r.description||'')}</td><td>${esc(r.reference||r.memo||'—')}</td><td>${money(r.debit||0)}</td><td>${money(r.credit||0)}</td><td>${money(r.running_balance||0)}</td></tr>`).join('');let pr=q('#reconPrint');if(!pr){document.body.insertAdjacentHTML('beforeend','<div class="recon-print" id="reconPrint"></div>');pr=q('#reconPrint');}pr.innerHTML=`<h1>Bank Reconciliation Report</h1><div class="meta">${esc(bank?.name||'')} · ${esc(q('#reconMonth').value)}</div><table><tr><th>Closing Book Balance</th><td>${money(x.closing)}</td></tr><tr><th>Statement Closing Balance</th><td>${stmt===''?'Not entered':money(Number(stmt))}</td></tr><tr><th>Difference</th><td>${stmt===''?'—':money(Number(stmt)-x.closing)}</td></tr></table><table><thead><tr><th>Date</th><th>Transaction</th><th>Reference / Memo</th><th>Debit</th><th>Credit</th><th>Running Balance</th></tr></thead><tbody>${runRows}</tbody></table>`;document.body.classList.add('print-recon');window.print();setTimeout(()=>document.body.classList.remove('print-recon'),600);};
    refresh();
  };

  document.addEventListener('finsight:cloud-state-loaded',()=>{try{window.renderBanking()}catch(e){}});
  const oldReload=window.finsightReloadCloudState;
  if(typeof oldReload==='function') window.finsightReloadCloudState=async function(){const r=await oldReload.apply(this,arguments);try{window.renderBanking()}catch(e){}return r;};
  setTimeout(()=>{if(window.finsightOnline?.companyId)try{window.renderBanking()}catch(e){}},1200);
})();
