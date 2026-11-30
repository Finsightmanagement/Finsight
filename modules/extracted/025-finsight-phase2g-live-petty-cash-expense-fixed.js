
(function(){
  "use strict";
  function pettyAccount(){
    return (state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&String(a.name||'').trim().toLowerCase()==='petty cash') ||
           (state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&a.sub==='Cash'&&String(a.name||'').toLowerCase().includes('petty'));
  }
  function expenseOptions(){
    return (state.accounts||[]).filter(a=>a.active!==false&&(a.type==='Expense'||a.type==='Cost of Sales'))
      .map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  }
  window.openPettyCashExpense=function(){
    const pc=pettyAccount(), opts=expenseOptions();
    if(!pc)return toast('No active Petty Cash asset account was found');
    if(!opts)return toast('Add an active Expense or Cost of Sales account first');
    openModal('Petty Cash Expense',`Post an expense paid directly from ${pc.name}.`,
      `<div class="form-grid">
        <div class="field"><label>Transaction Date</label><input id="pcxDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>Paid From</label><input class="input" value="${pc.name}" disabled></div>
        <div class="field full"><label>Expense / COGS Account</label><select id="pcxExpense" class="input">${opts}</select></div>
        <div class="field"><label>Amount</label><input id="pcxAmount" class="input" type="number" min="0.01" step="0.01"></div>
        <div class="field"><label>Reference (Optional)</label><input id="pcxRef" class="input"></div>
        <div class="field full"><label>Memo</label><input id="pcxMemo" class="input"></div>
      </div>
      <div class="modal-actions"><button class="btn primary" id="savePettyCashExpense">Post Petty Cash Expense Online</button></div>`);
    setTimeout(()=>{
      const btn=document.getElementById('savePettyCashExpense'); if(!btn)return;
      btn.onclick=async()=>{
        const date=document.getElementById('pcxDate').value;
        const expenseId=document.getElementById('pcxExpense').value;
        const amount=Number(document.getElementById('pcxAmount').value||0);
        const reference=document.getElementById('pcxRef').value.trim();
        const memo=document.getElementById('pcxMemo').value.trim();
        if(!date)return toast('Choose transaction date');
        if(!expenseId)return toast('Choose an expense account');
        if(amount<=0)return toast('Enter a valid expense amount');
        btn.disabled=true;btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const {data,error}=await sb.rpc('post_petty_cash_expense',{
            p_company_id:online.companyId,
            p_transaction_date:date,
            p_petty_cash_account_id:pc.id,
            p_expense_account_id:expenseId,
            p_amount:amount,
            p_reference:reference||null,
            p_memo:memo||null
          });
          if(error)throw error;
          closeModal();
          if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
          const nav=document.querySelector('.nav-item[data-page="petty"]'); if(nav)nav.click();
          if(typeof window.renderPettyCash==='function')window.renderPettyCash();
          toast('Petty cash expense posted online');
        }catch(e){
          console.error('[FinSight Phase 2G] Petty cash expense failed',e);
          toast(e?.message||'Unable to post petty cash expense online.');
          btn.disabled=false;btn.textContent='Post Petty Cash Expense Online';
        }
      };
    },0);
  };
  function bind(){
    const b=document.getElementById('newPettyCashExpenseBtn');
    if(b)b.onclick=window.openPettyCashExpense;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,400);
})();
