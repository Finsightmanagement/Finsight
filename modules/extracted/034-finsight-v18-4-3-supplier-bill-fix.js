
(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function addSupplierFromBill(){
  const sb=window.finsightSupabase, cid=window.finsightOnline?.companyId;
  if(!sb||!cid)return toast('FinSight cloud connection is not ready.');

  const billDraft=window.finsightBillCaptureDraft?.();
  closeModal();
  openModal('Add Supplier','This supplier will be saved online and will be immediately available on supplier invoices.',
    `<div class="field"><label>Supplier Name</label>
       <input id="billCloudSupplierName" class="input" placeholder="e.g. Naivas">
     </div>
     <div id="billCloudSupplierMsg" class="small-note" style="margin-top:10px"></div>
     <div class="modal-actions">
       <button class="btn" id="billCloudSupplierCancel" type="button">Cancel</button>
       <button class="btn primary" id="billCloudSupplierSave" type="button">Add Supplier</button>
     </div>`);

  q('#billCloudSupplierCancel').onclick=()=>{closeModal();window.openBill?.();window.finsightBillRestoreDraft?.(billDraft)};
  q('#billCloudSupplierSave').onclick=async()=>{
    const input=q('#billCloudSupplierName');
    const name=input.value.trim();
    if(!name)return toast('Enter supplier name');
    const btn=q('#billCloudSupplierSave'),msg=q('#billCloudSupplierMsg');
    btn.disabled=true;btn.textContent='Adding…';msg.textContent='';

    try{
      // First check the actual online supplier table for a normalized match.
      const {data:existing,error:readErr}=await sb.from('suppliers')
        .select('id,name,is_active')
        .eq('company_id',cid);
      if(readErr)throw readErr;

      const found=(existing||[]).find(x=>
        String(x.name||'').trim().toLowerCase()===name.toLowerCase()
      );

      if(found){
        // If it already exists but was inactive, reactivate it.
        if(found.is_active===false){
          const {error:updateErr}=await sb.from('suppliers')
            .update({is_active:true})
            .eq('company_id',cid).eq('id',found.id);
          if(updateErr)throw updateErr;
        }
      }else{
        const {error:insertErr}=await sb.from('suppliers')
          .insert({company_id:cid,name,is_active:true});
        if(insertErr)throw insertErr;
      }

      if(typeof window.finsightReloadCloudState==='function'){
        await window.finsightReloadCloudState();
      }

      closeModal();
      window.openBill?.();
      window.finsightBillRestoreDraft?.(billDraft,name);

      // Select the supplier we just added after the form is rebuilt.
      setTimeout(()=>{
        const select=q('#bSupplier');
        if(!select)return;
        const option=[...select.options].find(o=>
          String(o.textContent||o.value).trim().toLowerCase()===name.toLowerCase()
        );
        if(option)select.value=option.value;
      },80);

      toast(`${name} is ready for supplier invoices`);
    }catch(e){
      console.error('[FinSight] Supplier add from bill failed',e);
      msg.textContent=e?.message||'Unable to add supplier online.';
      msg.style.color='#b91c1c';
      btn.disabled=false;btn.textContent='Add Supplier';
    }
  };
}

function patchBillForm(){
  const add=q('#bAddSupplier');
  if(add && !add.dataset.cloudBound){
    add.dataset.cloudBound='1';
    add.onclick=(e)=>{e.preventDefault();addSupplierFromBill()};
  }
}

document.addEventListener('click',e=>{
  if(e.target.closest('#newBillBtn'))setTimeout(patchBillForm,30);
});
document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(patchBillForm,30));

const oldOpenBill=window.openBill;
if(typeof oldOpenBill==='function'){
  window.openBill=function(){
    const out=oldOpenBill.apply(this,arguments);
    setTimeout(patchBillForm,30);
    return out;
  };
  const b=q('#newBillBtn');if(b)b.onclick=window.openBill;
}
setTimeout(patchBillForm,800);
})();
