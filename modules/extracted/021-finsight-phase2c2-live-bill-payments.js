
(function(){
  "use strict";
  function byName(name){return (state.accounts||[]).find(a=>String(a.name||'').trim().toLowerCase()===String(name||'').trim().toLowerCase())?.id||null;}
  function assetOptions(){
    return (state.accounts||[]).filter(a=>a.active!==false&&a.type==='Asset').map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  }
  window.payBill=function(billId){
    const bill=(state.bills||[]).find(b=>b.id===billId);
    if(!bill)return toast('Supplier bill not found.');
    const paid=paidOnBill(billId), balance=Number(bill.total||0)-paid;
    if(balance<=.005)return toast('Bill is already paid');
    openModal('Pay Bill',`${bill.supplier} · ${bill.invoice||'Invoice'} · Outstanding ${fmt(balance)}`,
      `<div class="form-grid">
        <div class="field"><label>Payment Date</label><input id="pbDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>Pay From</label><select id="pbBank" class="input">${assetOptions()}</select></div>
        <div class="field"><label>Amount</label><input id="pbAmount" class="input" type="number" min="0.01" step="0.01" value="${balance.toFixed(2)}" max="${balance.toFixed(2)}"></div>
        <div class="field"><label>Reference / Cheque No. (Optional)</label><input id="pbReference" class="input"></div>
        <div class="field full"><label>Memo</label><input id="pbMemo" class="input" placeholder="Supplier bill payment"></div>
      </div>
      <div class="modal-actions"><button class="btn primary" id="saveBillPayment">Pay Bill Online</button></div>`);
    setTimeout(()=>{
      const btn=document.getElementById('saveBillPayment');
      if(!btn)return;
      btn.onclick=async()=>{
        const amount=Number(document.getElementById('pbAmount').value||0);
        const paymentDate=document.getElementById('pbDate').value;
        const paymentAccount=document.getElementById('pbBank').value;
        const reference=document.getElementById('pbReference').value.trim();
        const memo=document.getElementById('pbMemo').value.trim();
        if(!paymentDate)return toast('Choose a payment date');
        if(!paymentAccount)return toast('Choose the account to pay from');
        if(amount<=0||amount>balance+.01)return toast('Invalid payment amount');
        const ap=byName('Accounts Payable');
        if(!ap)return toast('Accounts Payable account is missing from Chart of Accounts');
        btn.disabled=true;btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const {data,error}=await sb.rpc('post_supplier_bill_payment',{
            p_company_id:online.companyId,
            p_bill_id:bill.id,
            p_payment_date:paymentDate,
            p_payment_account_id:paymentAccount,
            p_accounts_payable_account_id:ap,
            p_amount:amount,
            p_reference:reference||null,
            p_memo:memo||null
          });
          if(error)throw error;
          closeModal();
          if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
          toast('Supplier bill payment posted online');
        }catch(e){
          console.error('[FinSight Phase 2C.2] Supplier bill payment failed',e);
          toast(e?.message||'Unable to post supplier bill payment online.');
          btn.disabled=false;btn.textContent='Pay Bill Online';
        }
      };
    },0);
  };
  function rebind(){document.querySelectorAll('.payBill').forEach(b=>b.onclick=()=>window.payBill(b.dataset.id));}
  const oldRender=window.renderTables||renderTables;
  if(typeof oldRender==='function'){
    window.renderTables=function(){const out=oldRender.apply(this,arguments);rebind();return out;};
    try{renderTables=window.renderTables;}catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',rebind);else rebind();
  setTimeout(rebind,400);
})();
