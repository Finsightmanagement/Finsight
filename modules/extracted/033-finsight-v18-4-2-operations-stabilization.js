
(function(){
'use strict';

const q=(sel,root=document)=>root.querySelector(sel);
const qa=(sel,root=document)=>[...root.querySelectorAll(sel)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

const cloud=()=>({
  sb:window.finsightSupabase,
  cid:window.finsightOnline?.companyId
});

function isMoneyAccount(a){
  if(!a || a.active===false || a.type!=='Asset') return false;
  const sub=String(a.sub||a.sub_type||'').trim().toLowerCase();
  const name=String(a.name||'').trim().toLowerCase();
  return sub==='bank' || sub==='cash' ||
         name.includes('bank') || name==='cash on hand' ||
         name==='petty cash' || name==='cash';
}

function moneyAccounts(){
  return (state.accounts||[]).filter(isMoneyAccount);
}

function moneyOptions(){
  return moneyAccounts().map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
}

function activeExpenseAccounts(){
  return (state.accounts||[]).filter(a=>a.active!==false &&
    (a.type==='Expense'||a.type==='Cost of Sales'));
}

async function reloadCloud(){
  if(typeof window.finsightReloadCloudState==='function'){
    await window.finsightReloadCloudState();
  }
}

async function manageCloudSuppliers(){
  const {sb,cid}=cloud();
  if(!sb||!cid) return toast('FinSight cloud connection is not ready.');

  openModal('Suppliers','Suppliers are saved to this company and available when posting bills.',
    `<div class="inline-add">
       <input class="input" id="cloudSupplierName" placeholder="Add supplier">
       <button class="btn primary" id="cloudSupplierAdd" type="button">Add</button>
     </div>
     <div class="manage-list" id="cloudSupplierList" style="margin-top:14px"></div>`);

  const draw=()=>{
    const arr=state.suppliers||[];
    q('#cloudSupplierList').innerHTML=arr.length
      ? arr.map((name,i)=>`<div class="manage-row">
          <span>${esc(typeof name==='string'?name:name.name)}</span>
          <button class="mini-btn danger cloudSupplierDelete" data-i="${i}" type="button">Delete</button>
        </div>`).join('')
      : '<div class="empty-state">No suppliers yet.</div>';

    qa('.cloudSupplierDelete').forEach(btn=>btn.onclick=async()=>{
      const item=(state.suppliers||[])[Number(btn.dataset.i)];
      const name=typeof item==='string'?item:item?.name;
      if(!name)return;
      if(!confirm(`Delete supplier "${name}"?`))return;
      btn.disabled=true;
      try{
        const {data,error}=await sb.from('suppliers')
          .select('id')
          .eq('company_id',cid)
          .eq('name',name)
          .limit(1);
        if(error)throw error;
        if(!data?.[0]?.id)throw new Error('Supplier was not found in the online supplier list.');
        const del=await sb.from('suppliers').delete()
          .eq('company_id',cid).eq('id',data[0].id);
        if(del.error)throw del.error;
        await reloadCloud();
        draw();
        toast('Supplier deleted');
      }catch(e){
        toast(e?.message||'Unable to delete supplier. It may already be used by a posted bill.');
      }finally{btn.disabled=false}
    });
  };

  q('#cloudSupplierAdd').onclick=async()=>{
    const input=q('#cloudSupplierName');
    const name=input.value.trim();
    if(!name)return toast('Enter supplier name');
    if((state.suppliers||[]).some(x=>String(typeof x==='string'?x:x.name).trim().toLowerCase()===name.toLowerCase()))
      return toast('Supplier already exists');

    const btn=q('#cloudSupplierAdd');
    btn.disabled=true; btn.textContent='Adding…';
    try{
      const {data,error}=await sb.from('suppliers')
        .insert({company_id:cid,name,is_active:true})
        .select('id,name,is_active')
        .single();
      if(error)throw error;
      await reloadCloud();
      input.value='';
      draw();
      toast(`${data.name} added to suppliers`);
    }catch(e){
      toast(e?.message||'Unable to add supplier online.');
    }finally{
      btn.disabled=false;btn.textContent='Add';
    }
  };
  draw();
}

async function manageRecipeItems(){
  const {sb,cid}=cloud();
  if(!sb||!cid)return toast('FinSight cloud connection is not ready.');

  openModal('Purchase / Recipe Items',
    'These are ingredients and purchased stock used on supplier invoices. They are separate from menu items recorded in Sales.',
    `<div class="inline-add">
       <input class="input" id="recipeItemName" placeholder="e.g. Chicken Fillet, Burger Bun, Cheese">
       <button class="btn primary" id="recipeItemAdd" type="button">Add</button>
     </div>
     <div class="manage-list" id="recipeItemList" style="margin-top:14px"></div>`);

  const draw=()=>{
    const arr=state.stockItems||[];
    q('#recipeItemList').innerHTML=arr.length
      ? arr.map(x=>`<div class="manage-row">
          <span>${esc(x.name)}</span>
          <button class="mini-btn danger recipeItemDelete" data-id="${esc(x.id)}" type="button">Delete</button>
        </div>`).join('')
      : '<div class="empty-state">No purchase / recipe items yet.</div>';

    qa('.recipeItemDelete').forEach(btn=>btn.onclick=async()=>{
      if(!confirm('Delete this purchase / recipe item?'))return;
      btn.disabled=true;
      try{
        const {error}=await sb.from('stock_items').delete()
          .eq('company_id',cid).eq('id',btn.dataset.id);
        if(error)throw error;
        await reloadCloud();
        draw();
        toast('Purchase / recipe item deleted');
      }catch(e){
        toast(e?.message||'Unable to delete this item. It may already be used in transactions.');
      }finally{btn.disabled=false}
    });
  };

  q('#recipeItemAdd').onclick=async()=>{
    const input=q('#recipeItemName'), name=input.value.trim();
    if(!name)return toast('Enter an ingredient / recipe item');
    if((state.stockItems||[]).some(x=>String(x.name||'').trim().toLowerCase()===name.toLowerCase()))
      return toast('Purchase / recipe item already exists');

    const btn=q('#recipeItemAdd');
    btn.disabled=true;btn.textContent='Adding…';
    try{
      const {data,error}=await sb.from('stock_items')
        .insert({company_id:cid,name,unit:'Unit',is_active:true})
        .select('id,name,unit,is_active,track_variance').single();
      if(error)throw error;
      await reloadCloud();
      input.value='';
      draw();
      toast(`${data.name} added to purchase / recipe items`);
    }catch(e){
      toast(e?.message||'Unable to add purchase / recipe item.');
    }finally{btn.disabled=false;btn.textContent='Add'}
  };
  draw();
}

function rebindMasterButtons(){
  const suppliers=q('#manageSuppliersBtn');
  if(suppliers)suppliers.onclick=manageCloudSuppliers;
  const stock=q('#stockItemsBtn');
  if(stock){
    stock.textContent='Purchase / Recipe Items';
    stock.onclick=manageRecipeItems;
  }
}

function patchMoneySelect(select){
  if(!select)return;
  const current=select.value;
  select.innerHTML=moneyOptions();
  if(current && [...select.options].some(o=>o.value===current))select.value=current;
}

function patchOpenForms(){
  // Receive cash / collections: Bank + Cash only.
  const oldReceive=window.openReceiveSales;
  if(typeof oldReceive==='function'&&!oldReceive.__cashPatched){
    const wrapped=function(){
      const r=oldReceive.apply(this,arguments);
      setTimeout(()=>patchMoneySelect(q('#dcAccount')),20);
      return r;
    };
    wrapped.__cashPatched=true;
    window.openReceiveSales=wrapped;
  }

  // Supplier bill payment: Bank + Cash only.
  const oldPay=window.payBill;
  if(typeof oldPay==='function'&&!oldPay.__cashPatched){
    const wrapped=function(){
      const r=oldPay.apply(this,arguments);
      setTimeout(()=>patchMoneySelect(q('#pbBank')),20);
      return r;
    };
    wrapped.__cashPatched=true;
    window.payBill=wrapped;
  }

  // Cheque: Bank + Cash only.
  const oldCheque=window.openCheque;
  if(typeof oldCheque==='function'&&!oldCheque.__cashPatched){
    const wrapped=function(){
      const r=oldCheque.apply(this,arguments);
      setTimeout(()=>patchMoneySelect(q('#cBank')),20);
      return r;
    };
    wrapped.__cashPatched=true;
    window.openCheque=wrapped;
  }

  // Transfers: both ends must be Bank/Cash.
  const oldTransfer=window.openFundTransfer;
  if(typeof oldTransfer==='function'&&!oldTransfer.__cashPatched){
    const wrapped=function(){
      const r=oldTransfer.apply(this,arguments);
      setTimeout(()=>{
        patchMoneySelect(q('#ftFrom')); patchMoneySelect(q('#ftTo'));
        if(q('#ftTo')?.options.length>1)q('#ftTo').selectedIndex=1;
      },20);
      return r;
    };
    wrapped.__cashPatched=true;
    window.openFundTransfer=wrapped;
  }

  // Deposits: destination must be Bank/Cash; source remains any valid ledger account.
  const oldDeposit=window.openFundDeposit;
  if(typeof oldDeposit==='function'&&!oldDeposit.__cashPatched){
    const wrapped=function(){
      const r=oldDeposit.apply(this,arguments);
      setTimeout(()=>patchMoneySelect(q('#fdTo')),20);
      return r;
    };
    wrapped.__cashPatched=true;
    window.openFundDeposit=wrapped;
  }

  // Rebind static action buttons to the latest wrappers.
  const receipt=q('#receiveSalesBtn'); if(receipt&&window.openReceiveSales)receipt.onclick=window.openReceiveSales;
  const cheque=q('#writeChequeBtn'); if(cheque&&window.openCheque)cheque.onclick=window.openCheque;
  const transfer=q('#newFundTransferBtn'); if(transfer&&window.openFundTransfer)transfer.onclick=window.openFundTransfer;
  const deposit=q('#newFundDepositBtn'); if(deposit&&window.openFundDeposit)deposit.onclick=window.openFundDeposit;
}

function clarifyPurchaseInvoiceUI(){
  // Supplier invoices use stock_items (ingredients / recipe inputs), never Sales item_name values.
  const oldBill=window.openBill;
  if(typeof oldBill==='function'&&!oldBill.__recipePatched){
    const wrapped=function(){
      const r=oldBill.apply(this,arguments);
      setTimeout(()=>{
        const modal=q('#appModal');
        if(!modal)return;
        const subtitle=q('#modalSub');
        if(subtitle)subtitle.textContent='Post supplier invoices using purchased ingredients / recipe items, or direct expenditure accounts.';
        qa('th',modal).forEach(th=>{
          if(th.textContent.trim()==='Purchase Item')th.textContent='Purchase / Recipe Item';
        });
      },20);
      return r;
    };
    wrapped.__recipePatched=true;
    window.openBill=wrapped;
    const bill=q('#newBillBtn');if(bill)bill.onclick=window.openBill;
  }
}

function apply(){
  rebindMasterButtons();
  patchOpenForms();
  clarifyPurchaseInvoiceUI();
}

document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(apply,20));
document.addEventListener('DOMContentLoaded',()=>setTimeout(apply,50));
setTimeout(apply,800);
setTimeout(apply,1800);
})();
