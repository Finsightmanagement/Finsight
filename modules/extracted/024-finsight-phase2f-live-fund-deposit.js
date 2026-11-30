
(function(){
  "use strict";
  function activeAccounts(){ return (state.accounts||[]).filter(a=>a.active!==false); }
  function accountOptions(list){ return list.map(a=>`<option value="${a.id}">${a.name}</option>`).join(''); }
  window.openFundDeposit=function(){
    const accounts=activeAccounts();
    const destinations=accounts.filter(a=>a.type==='Asset');
    if(!destinations.length)return toast('Add an active Asset account first');
    if(!accounts.length)return toast('Add active accounts first');
    openModal('Fund Deposit','Record funds received from a non-sales source. Choose the destination and source ledger accounts.',
      `<div class="form-grid">
        <div class="field"><label>Deposit Date</label><input id="fdDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>Deposit To</label><select id="fdTo" class="input">${accountOptions(destinations)}</select></div>
        <div class="field full"><label>Source Account</label><select id="fdSource" class="input">${accountOptions(accounts)}</select><div class="small-note" id="fdCF" style="margin-top:6px"></div></div>
        <div class="field"><label>Amount</label><input id="fdAmount" class="input" type="number" min="0.01" step="0.01"></div>
        <div class="field"><label>Reference (Optional)</label><input id="fdRef" class="input"></div>
        <div class="field full"><label>Memo</label><input id="fdMemo" class="input"></div>
      </div>
      <div class="modal-actions"><button class="btn primary" id="saveFundDeposit">Deposit Funds Online</button></div>`);
    setTimeout(()=>{
      const to=document.getElementById('fdTo'), source=document.getElementById('fdSource'), cfNote=document.getElementById('fdCF');
      const showCF=()=>{
        const a=(state.accounts||[]).find(x=>x.id===source.value);
        if(cfNote) cfNote.textContent=`Cash Flow classification: ${a?.cashFlowClass||a?.cash_flow_class||a?.cf||'determined by account setup'}`;
      };
      if(source){
        if(source.options.length>1 && source.value===to?.value) source.selectedIndex=1;
        source.onchange=showCF; showCF();
      }
      const btn=document.getElementById('saveFundDeposit');
      if(!btn)return;
      btn.onclick=async()=>{
        const date=document.getElementById('fdDate').value;
        const toId=to.value, sourceId=source.value;
        const amount=Number(document.getElementById('fdAmount').value||0);
        const reference=document.getElementById('fdRef').value.trim();
        const memo=document.getElementById('fdMemo').value.trim();
        if(!date)return toast('Choose deposit date');
        if(!toId||!sourceId)return toast('Choose the destination and source accounts');
        if(toId===sourceId)return toast('Deposit To and Source Account must be different');
        if(amount<=0)return toast('Enter a valid deposit amount');
        btn.disabled=true;btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const {data,error}=await sb.rpc('post_fund_deposit',{
            p_company_id:online.companyId,
            p_deposit_date:date,
            p_deposit_to_account_id:toId,
            p_source_account_id:sourceId,
            p_amount:amount,
            p_reference:reference||null,
            p_memo:memo||null
          });
          if(error)throw error;
          closeModal();
          if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
          const nav=document.querySelector('.nav-item[data-page="fund-deposit"]');
          if(nav)nav.click();
          toast('Fund deposit posted online');
        }catch(e){
          console.error('[FinSight Phase 2F] Fund deposit failed',e);
          toast(e?.message||'Unable to post fund deposit online.');
          btn.disabled=false;btn.textContent='Deposit Funds Online';
        }
      };
    },0);
  };
  const bind=()=>{const b=document.getElementById('newFundDepositBtn');if(b)b.onclick=window.openFundDeposit;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,400);
})();
