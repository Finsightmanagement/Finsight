
(function(){
  "use strict";
  function assetOptions(){
    return (state.accounts||[])
      .filter(a=>a.active!==false && a.type==='Asset')
      .map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  }
  window.openFundTransfer=function(){
    const opts=assetOptions();
    if(!opts)return toast('Add active Asset accounts first');
    openModal('Fund Transfer','Move money between your own asset accounts. Internal transfers do not affect income or expenses.',
      `<div class="form-grid">
        <div class="field"><label>Transfer Date</label><input id="ftDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>From Account</label><select id="ftFrom" class="input">${opts}</select></div>
        <div class="field"><label>To Account</label><select id="ftTo" class="input">${opts}</select></div>
        <div class="field"><label>Amount</label><input id="ftAmount" class="input" type="number" min="0.01" step="0.01"></div>
        <div class="field"><label>Reference (Optional)</label><input id="ftRef" class="input"></div>
        <div class="field full"><label>Memo</label><input id="ftMemo" class="input"></div>
      </div>
      <div class="modal-actions"><button class="btn primary" id="saveFundTransfer">Post Transfer Online</button></div>`);
    setTimeout(()=>{
      const from=document.getElementById('ftFrom'), to=document.getElementById('ftTo');
      if(to && to.options.length>1)to.selectedIndex=1;
      const btn=document.getElementById('saveFundTransfer');
      if(!btn)return;
      btn.onclick=async()=>{
        const date=document.getElementById('ftDate').value;
        const fromId=from.value, toId=to.value;
        const amount=Number(document.getElementById('ftAmount').value||0);
        const reference=document.getElementById('ftRef').value.trim();
        const memo=document.getElementById('ftMemo').value.trim();
        if(!date)return toast('Choose transfer date');
        if(!fromId||!toId)return toast('Choose both transfer accounts');
        if(fromId===toId)return toast('From Account and To Account must be different');
        if(amount<=0)return toast('Enter a valid transfer amount');
        btn.disabled=true;btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const {data,error}=await sb.rpc('post_fund_transfer',{
            p_company_id:online.companyId,
            p_transfer_date:date,
            p_from_account_id:fromId,
            p_to_account_id:toId,
            p_amount:amount,
            p_reference:reference||null,
            p_memo:memo||null
          });
          if(error)throw error;
          closeModal();
          if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
          // The legacy Fund Transfer table has its own renderer outside renderAll().
          // Re-trigger the current page after cloud reload so the newly posted transfer appears immediately.
          const fundTransferNav=document.querySelector('.nav-item[data-page="fund-transfer"]');
          if(fundTransferNav) fundTransferNav.click();
          toast('Fund transfer posted online');
        }catch(e){
          console.error('[FinSight Phase 2E] Fund transfer failed',e);
          toast(e?.message||'Unable to post fund transfer online.');
          btn.disabled=false;btn.textContent='Post Transfer Online';
        }
      };
    },0);
  };
  const bind=()=>{const b=document.getElementById('newFundTransferBtn');if(b)b.onclick=window.openFundTransfer;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,400);
})();
