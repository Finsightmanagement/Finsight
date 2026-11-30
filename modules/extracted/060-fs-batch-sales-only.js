
(function(){
'use strict';
const el=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalized=v=>String(v??'').trim().toLowerCase();
const money=n=>Number(n||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
function ensureBinding(){const b=document.getElementById('fsBatchSalesBtn');if(b)b.onclick=openBatchSales;}
async function openBatchSales(){
 const sb=window.finsightSupabase,companyId=window.finsightOnline?.companyId;
 if(!sb||!companyId)return toast('Please sign in first.');
 const [menuRes,payRes]=await Promise.all([
  sb.from('menu_items').select('id,name,category_id,income_account_id,is_active').eq('company_id',companyId).eq('is_active',true).order('name'),
  sb.from('payment_types').select('id,name,is_active').eq('company_id',companyId).eq('is_active',true).order('name')
 ]);
 if(menuRes.error||payRes.error)return toast(menuRes.error?.message||payRes.error?.message);
 const menu=menuRes.data||[],pays=payRes.data||[];
 if(!menu.length||!pays.length)return toast('Add Menu Items and Payment Types before posting sales.');
 const categories=new Map((window.finsightRecipeData?.categories||[]).map(x=>[x.id,x.name]));
 const accountMap=new Map((state.accounts||[]).map(x=>[x.id,x]));
 const receivable=(state.accounts||[]).find(a=>a.active!==false&&normalized(a.name)==='sales receivable');
 if(!receivable)return toast('Sales Receivable account is missing.');
 const menuOpt=menu.map(m=>`<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
 const payOpt=pays.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
 openModal('Batch Sales','',`<div class="form-grid"><div class="field"><label>Payment Type</label><select class="input" id="fsBatchPayment">${payOpt}</select></div><div class="field full"><label>Memo</label><input class="input" id="fsBatchMemo"></div></div>
 <div style="overflow:auto;margin-top:14px"><table class="line-table"><thead><tr><th>Sales Date</th><th>Menu Item</th><th>Category</th><th>Quantity Sold</th><th>Income Account</th><th>Sales Amount</th><th></th></tr></thead><tbody id="fsBatchRows"></tbody></table></div>
 <div class="modal-actions" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><button class="btn" id="fsBatchAdd">+ Add Item</button><strong id="fsBatchTotal">Total: KSh 0.00</strong></div>
 <div id="fsBatchStatus" role="status"></div>
 <div class="modal-actions"><button class="btn primary" id="fsBatchPost">Post Batch Sales</button></div>`);
 const rows=el('#fsBatchRows'),status=el('#fsBatchStatus'),btn=el('#fsBatchPost');
 const manualBatchKey='manual_'+crypto.randomUUID();
 function refresh(){let sum=0;for(const tr of rows.children){const m=menu.find(x=>x.id===el('.fs-item',tr).value);el('.fs-cat',tr).value=categories.get(m?.category_id)||'';el('.fs-inc',tr).value=accountMap.get(m?.income_account_id)?.name||'';sum+=Number(el('.fs-amount',tr).value)||0;}el('#fsBatchTotal').textContent='Total: KSh '+money(sum)}
 function addRow(){const defaultDate=rows.lastElementChild?el('.fs-date',rows.lastElementChild).value:(typeof today==='function'?today():new Date().toISOString().slice(0,10));const tr=document.createElement('tr');tr.innerHTML=`<td><input class="fs-date input" type="date" required value="${esc(defaultDate)}"></td><td><select class="fs-item input">${menuOpt}</select></td><td><input class="fs-cat input" readonly></td><td><input class="fs-qty input" type="number" min="0.001" step="0.001" value="1"></td><td><input class="fs-inc input" readonly></td><td><input class="fs-amount input" type="text" inputmode="decimal" placeholder="0.00"></td><td><button type="button" class="btn fs-remove">Remove</button></td>`;rows.appendChild(tr);el('.fs-item',tr).onchange=refresh;el('.fs-amount',tr).oninput=refresh;el('.fs-remove',tr).onclick=()=>{if(rows.children.length===1)return toast('At least one item is required.');tr.remove();refresh()};refresh()}
 el('#fsBatchAdd').onclick=addRow;addRow();
 btn.onclick=async()=>{
  const paymentId=el('#fsBatchPayment').value,memo=el('#fsBatchMemo').value.trim();
  const parsed=[];
  for(const [i,tr] of [...rows.children].entries()){
   const date=el('.fs-date',tr).value,m=menu.find(x=>x.id===el('.fs-item',tr).value),qty=Number(el('.fs-qty',tr).value),amount=Number(el('.fs-amount',tr).value);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!el('.fs-date',tr).validity.valid)return toast('Enter a valid sales date on row '+(i+1));
   if(!m||!m.category_id||!m.income_account_id||!Number.isFinite(qty)||qty<=0||!Number.isFinite(amount)||amount<=0)return toast('Check item, quantity and amount on row '+(i+1));
   parsed.push({date,m,qty,amount});
  }
  const entries=parsed.map(({date,m,qty,amount})=>({
   date,payment_type_id:paymentId,income_account_id:m.income_account_id,
   receivable_account_id:receivable.id,amount,memo:memo||null,
   items:[{category_id:m.category_id,item_name:m.name,quantity:qty,line_revenue:amount}]
  }));
  btn.disabled=true;el('#fsBatchAdd').disabled=true;status.textContent='Posting complete sales batch…';
  try{
   const {data,error}=await sb.rpc('fs_post_sales_batch',{p_company_id:companyId,p_batch_key:manualBatchKey,p_rows:entries});
   if(error)throw error;
   status.textContent=data?.already_posted?'This batch was already posted; no duplicates created.':'Successfully posted '+entries.length+' sales items.';
   btn.textContent='Finish';btn.disabled=false;
   btn.onclick=async()=>{closeModal();await window.finsightReloadCloudState?.()};
  }catch(e){
   status.textContent='Batch not confirmed: '+(e.message||e)+'. Rejected batches roll back completely. If the network disconnected, retrying this form is protected from duplicate posting.';
   btn.textContent='Retry Batch';btn.disabled=false;
   el('#fsBatchAdd').disabled=false;
  }
 };
}
window.openFinSightBatchSales=openBatchSales;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensureBinding);else ensureBinding();
})();
