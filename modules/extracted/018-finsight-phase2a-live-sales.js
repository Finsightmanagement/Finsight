
(function(){
  'use strict';
  const q=s=>document.querySelector(s);
  const escOpt=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  async function lookupMaster(table,name){
    const online=window.finsightOnline||{}, sb=window.finsightSupabase;
    if(!sb||!online.companyId) throw new Error('FinSight cloud connection is not ready.');
    const {data,error}=await sb.from(table).select('id,name,is_active').eq('company_id',online.companyId).eq('name',name).eq('is_active',true).limit(1);
    if(error) throw error;
    if(!data?.length) throw new Error(`${name} is not available in the online master list.`);
    return data[0];
  }

  window.openSalesForm=function(){
    const payments=(state.paymentTypes||[]).map(x=>`<option>${escOpt(x)}</option>`).join('');
    const categories=(state.categories||[]).map(x=>`<option>${escOpt(x)}</option>`).join('');
    openModal('Post Sales','',
      `<div class="form-grid">
        <div class="field"><label>Date</label><input id="sDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>Payment Type</label><select id="sPayment" class="input">${payments}</select></div>
        <div class="field"><label>Item</label><input id="sItem" class="input" placeholder="Item sold"></div>
        <div class="field"><label>Category</label><select id="sCategory" class="input">${categories}</select></div>
        <div class="field"><label>Quantity</label><input id="sQty" class="input" type="number" min="0.001" step="0.001" value="1"></div>
        <div class="field"><label>Income Account</label><select id="sIncome" class="input">${accountOpts(['Income'])}</select></div>
        <div class="field"><label>Total Sales</label><input id="sAmount" class="input" type="number" min="0.01" step="0.01"></div>
        <div class="field full"><label>Memo</label><input id="sMemo" class="input"></div>
      </div>
      
      <div class="modal-actions"><button class="btn primary" id="saveSale">Post Sales</button></div>`);

    setTimeout(()=>{
      const btn=q('#saveSale');
      if(!btn)return;
      btn.onclick=async()=>{
        const amount=Number(q('#sAmount')?.value||0), qty=Number(q('#sQty')?.value||0);
        const item=(q('#sItem')?.value||'').trim(), categoryName=q('#sCategory')?.value||'', paymentName=q('#sPayment')?.value||'';
        const incomeId=q('#sIncome')?.value||'', memo=q('#sMemo')?.value||'', saleDate=q('#sDate')?.value||'';
        if(!saleDate)return toast('Choose the sales date');
        if(!paymentName)return toast('Choose a payment type');
        if(!item)return toast('Enter item sold');
        if(!categoryName)return toast('Choose a category');
        if(qty<=0)return toast('Enter a valid quantity');
        if(!incomeId)return toast('Choose an income account');
        if(amount<=0)return toast('Enter total sales');
        const receivable=(state.accounts||[]).find(a=>a.active!==false && a.name==='Sales Receivable');
        if(!receivable)return toast('Sales Receivable account is missing from Chart of Accounts');

        btn.disabled=true; btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const [payment,category]=await Promise.all([
            lookupMaster('payment_types',paymentName),
            lookupMaster('sales_categories',categoryName)
          ]);
          const {data,error}=await sb.rpc('post_sale',{
            p_company_id:online.companyId,
            p_sale_date:saleDate,
            p_payment_type_id:payment.id,
            p_income_account_id:incomeId,
            p_sales_receivable_account_id:receivable.id,
            p_total_amount:amount,
            p_memo:memo,
            p_items:[{
              category_id:category.id,
              item_name:item,
              quantity:qty,
              line_revenue:amount
            }]
          });
          if(error)throw error;
          closeModal();
          if(typeof window.finsightReloadCloudState==='function') await window.finsightReloadCloudState();
          toast('Sales posted online');
        }catch(e){
          console.error('[FinSight Phase 2A] Sales posting failed',e);
          toast(e?.message||'Unable to post sale online.');
          btn.disabled=false; btn.textContent='Post Sales';
        }
      };
    },0);
  };

  const bind=()=>{const b=document.getElementById('postSalesBtn');if(b)b.onclick=window.openSalesForm;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,250);
})();
