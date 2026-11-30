
(function(){
'use strict';
const el=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').trim().toLowerCase();
const currentSupplierNames=()=>[...new Set((state.bills||[]).map(b=>b.supplier).filter(Boolean))].sort();
const payable=b=>Math.max(0,+(Number(b.total||0)-paidOnBill(b.id)).toFixed(2));
function bankOptions(){return (state.accounts||[]).filter(a=>a.active!==false&&a.type==='Asset'&&(norm(a.subtype||a.sub_type||'').includes('bank')||a.is_bank===true||a.isBank===true)).map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}
function allAssetOptions(){return (state.accounts||[]).filter(a=>a.active!==false&&a.type==='Asset').map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}
const money=n=>typeof fmt==='function'?fmt(n):Number(n).toFixed(2);
function statementRows(supplier){
 const arr=[];
 (state.bills||[]).filter(b=>b.supplier===supplier).forEach(b=>{
  arr.push({date:b.date||'',type:'Bill',ref:b.invoice||'',debit:Number(b.total||0),credit:0});
  (state.billPayments||[]).filter(p=>p.billId===b.id).forEach(p=>arr.push({date:p.date||'',type:'Payment',ref:p.chequeNo||p.reference||'',debit:0,credit:Number(p.amount||0)}));
 });
 (state.supplierBankCredits||[]).filter(p=>p.supplier===supplier).forEach(p=>arr.push({date:p.date||'',type:'Bank Payment / Credit',ref:p.reference||'',debit:0,credit:Number(p.amount||0)}));
 arr.push(...(window.fsSupplierChequeCredits?.(supplier)||[]));
 arr.sort((a,b)=>a.date.localeCompare(b.date)||((a.type==='Bill'?0:1)-(b.type==='Bill'?0:1)));
 let running=0;return arr.map(r=>({...r,balance:(running+=r.debit-r.credit)}));
}
function csvCell(v){let s=String(v??'');return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
function exportStatementCsv(supplier){
 const rows=statementRows(supplier);const lines=[['Date','Type','Reference','Bill / Debit','Payment / Credit','Running Balance'],...rows.map(r=>[r.date,r.type,r.ref,r.debit||'',r.credit||'',r.balance])];
 const blob=new Blob(['\ufeff'+lines.map(line=>line.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Supplier_Statement_'+supplier.replace(/[^a-z\d_-]+/gi,'_')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function printStatement(supplier){
 const rows=statementRows(supplier);const win=window.open('','_blank');if(!win){toast('Allow pop-ups to export PDF');return}
 win.document.write('<!doctype html><html><head><title>Supplier Statement</title><style>body{font:13px Arial;margin:32px}table{border-collapse:collapse;width:100%}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}h2{margin-bottom:4px}td:last-child,th:last-child{text-align:right}</style></head><body><h2>Supplier Statement</h2><p>'+esc(supplier)+'</p><table><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Bill / Debit</th><th>Payment / Credit</th><th>Balance</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.date)+'</td><td>'+esc(r.type)+'</td><td>'+esc(r.ref)+'</td><td>'+money(r.debit||0)+'</td><td>'+money(r.credit||0)+'</td><td>'+money(r.balance)+'</td></tr>').join('')+'</tbody></table></body></html>');win.document.close();setTimeout(()=>win.print(),400);
}
function attachStatements(){
 const body=el('modalBody');if(!body||!el('modalBackdrop')?.classList.contains('show'))return;
 const title=el('modalTitle')?.textContent||'';
 if(!/Supplier Statements?|Supplier Statement/i.test(title))return;
 if(el('fsStatementExports'))return;
 const tools=document.createElement('div');tools.id='fsStatementExports';tools.className='modal-actions';
 tools.innerHTML='<button type="button" class="btn" id="fsSupplierExcel">Export Excel CSV</button><button type="button" class="btn" id="fsSupplierPdf">Export PDF</button>';
 body.appendChild(tools);
 const selected=()=>el('v7StmtSupplier')?.value||el('stmtSupplier')?.value||el('modalSub')?.textContent||'';
 el('fsSupplierExcel').onclick=()=>exportStatementCsv(selected());
 el('fsSupplierPdf').onclick=()=>printStatement(selected());
}
let paymentBusy=false;
function payBills(selectedBill){
 const initial=(state.bills||[]).find(b=>b.id===selectedBill);
 const supplier=initial?.supplier||currentSupplierNames()[0]||'';
 openModal('Pay Bills','',`<div class="fs-pay-summary-sticky"><span>Total Selected Payment</span><strong id="fsPayTotal">${money(0)}</strong></div><div class="form-grid"><div class="field"><label>Supplier</label><select id="fsPaySupplier" class="input">${currentSupplierNames().map(s=>`<option value="${esc(s)}" ${s===supplier?'selected':''}>${esc(s)}</option>`).join('')}</select></div><div class="field"><label>Payment Date</label><input id="fsPayDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Pay From</label><select id="fsPayBank" class="input">${bankOptions()||allAssetOptions()}</select></div><div class="field"><label>Reference / Cheque No.</label><input id="fsPayRef" class="input"></div><div class="field full"><label>Memo</label><input id="fsPayMemo" class="input"></div></div><div class="statement-wrap" style="margin-top:16px"><table class="fs-payment-table"><thead><tr><th>Select</th><th>Invoice</th><th>Date</th><th>Outstanding</th><th>Amount to Pay</th></tr></thead><tbody id="fsPayRows"></tbody></table></div><div id="fsPayStatus" role="status"></div><div class="modal-actions"><button type="button" class="btn primary" id="fsSubmitPayBills">Pay Selected Bills</button></div>`);
 const supplierSelect=el('fsPaySupplier'),rows=el('fsPayRows');
 function total(){let n=0;rows.querySelectorAll('tr').forEach(tr=>{const check=tr.querySelector('input[type=checkbox]'),amount=tr.querySelector('input[type=number]');if(check?.checked)n+=Number(amount?.value||0)});el('fsPayTotal').textContent=money(n)}
 function redraw(){
  rows.innerHTML=(state.bills||[]).filter(b=>b.supplier===supplierSelect.value&&payable(b)>.005).map(b=>{
   const max=payable(b),chosen=b.id===selectedBill;
   return `<tr data-id="${esc(b.id)}" data-max="${max}"><td><input type="checkbox" ${chosen?'checked':''}></td><td>${esc(b.invoice||'—')}</td><td>${esc(b.date)}</td><td>${money(max)}</td><td><input class="input" type="number" min="0.01" max="${max}" step="0.01" value="${max.toFixed(2)}"></td></tr>`;
  }).join('')||'<tr><td colspan="5">No outstanding invoices for this supplier.</td></tr>';
  rows.querySelectorAll('input').forEach(input=>input.addEventListener('input',()=>{
   if(input.type==='number'){
    const max=Number(input.closest('tr')?.dataset.max||0);
    if(input.value!==''&&Number(input.value)>max){input.value=max.toFixed(2);toast('Payment cannot exceed invoice outstanding balance');}
    if(input.value!==''&&Number(input.value)<0)input.value='0';
   }
   total();
  }));total();
 }
 supplierSelect.onchange=()=>{selectedBill=null;redraw()};redraw();
 el('fsSubmitPayBills').onclick=async()=>{
  if(paymentBusy)return;
  const selected=[...rows.querySelectorAll('tr[data-id]')].filter(tr=>tr.querySelector('input[type=checkbox]')?.checked).map(tr=>({billId:tr.dataset.id,amount:Number(tr.querySelector('input[type=number]').value),max:Number(tr.dataset.max)}));
  if(!selected.length)return toast('Select at least one invoice');
  if(selected.some(x=>!Number.isFinite(x.amount)||x.amount<=0||x.amount>x.max+.005))return toast('Payment cannot exceed an invoice outstanding balance');
  // Recheck against current in-memory balances, not only the earlier input maximum.
  if(selected.some(x=>{const bill=(state.bills||[]).find(b=>b.id===x.billId);return !bill||x.amount>payable(bill)+.005;}))return toast('Invoice balances have changed. Reopen Pay Bills to refresh amounts');
  const cid=window.finsightOnline?.companyId,sb=window.finsightSupabase;
  const ap=(state.accounts||[]).find(a=>norm(a.name)==='accounts payable'&&a.type==='Liability');
  const bank=el('fsPayBank').value,date=el('fsPayDate').value,ref=el('fsPayRef').value.trim(),memo=el('fsPayMemo').value.trim();
  if(!cid||!sb)return toast('Cloud connection unavailable');
  if(!ap||!bank||!date)return toast('Choose a payment date and bank account');
  const btn=el('fsSubmitPayBills'),status=el('fsPayStatus');paymentBusy=true;btn.disabled=true;
  let posted=0;
  try{
   for(const row of selected){
    status.textContent=`Posting ${posted+1} of ${selected.length}…`;
    const {error}=await sb.rpc('post_supplier_bill_payment',{p_company_id:cid,p_bill_id:row.billId,p_payment_date:date,p_payment_account_id:bank,p_accounts_payable_account_id:ap.id,p_amount:row.amount,p_reference:ref||null,p_memo:memo||null});
    if(error)throw error;posted++;
   }
   status.textContent=`${posted} payment(s) posted successfully.`;
   if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
   btn.remove();
   const actions=el('fsPayCompletionActions')||document.createElement('div');
   actions.id='fsPayCompletionActions';actions.className='modal-actions';
   actions.innerHTML='<span style="margin-right:auto;align-self:center;font-weight:700">Pay more bills?</span><button type="button" class="btn" id="fsPayDone">Done</button><button type="button" class="btn primary" id="fsPayMore">Pay More Bills</button>';
   status.after(actions);
   // A completed payment is no longer an unsaved form.
   el('modalBody').querySelectorAll('input,select,textarea').forEach(x=>x.dataset.fsInitialValue=JSON.stringify({value:x.value,checked:x.checked}));
   el('fsPayDone').onclick=()=>closeModal();
   el('fsPayMore').onclick=()=>payBills(null);
  }catch(e){
   status.textContent=`${posted} of ${selected.length} payments posted. Remaining invoices were not submitted. Refresh supplier balances before retrying. ${e.message||e}`;
   if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState().catch(()=>{});
   btn.disabled=true;toast('Payment batch incomplete; review posted payments');
  }finally{paymentBusy=false}
 };
}
window.payBill=function(id){payBills(id)};
function bind(){const btn=el('batchPayBillsBtn');if(btn)btn.onclick=()=>payBills(null);document.querySelectorAll('.payBill').forEach(b=>b.onclick=()=>payBills(b.dataset.id));}
const oldOpen=window.openModal;
// Store minimized form DOM nodes so input values and event handlers survive.
const drafts=new Map();let seq=0;
const tabs=document.createElement('div');tabs.id='fsFloatTabs';document.body.appendChild(tabs);
function renderTabs(){tabs.innerHTML='';drafts.forEach((d,id)=>{const tab=document.createElement('button');tab.className='fs-float-tab';tab.textContent=d.title+'  ↗';tab.onclick=()=>restore(id);tabs.appendChild(tab)})}
function minimize(){
 const backdrop=el('modalBackdrop');if(!backdrop?.classList.contains('show'))return;
 const body=el('modalBody'),nodes=[...body.childNodes],id=++seq,title=el('modalTitle').textContent,subtitle=el('modalSub').textContent;
 nodes.forEach(n=>body.removeChild(n));drafts.set(id,{title,subtitle,nodes});backdrop.classList.remove('show');renderTabs();
}
function restore(id){
 const d=drafts.get(id);if(!d)return;
 if(el('modalBackdrop')?.classList.contains('show'))minimize();
 const body=el('modalBody');body.replaceChildren(...d.nodes);el('modalTitle').textContent=d.title;el('modalSub').textContent=d.subtitle;
 el('modalBackdrop').classList.add('show');drafts.delete(id);renderTabs();
}
const handle=el('modalDragHandle');if(handle){const b=document.createElement('button');b.type='button';b.id='minimizeModalBtn';b.className='btn';b.textContent='Minimize';b.onclick=minimize;handle.insertBefore(b,el('closeModalBtn'))}
window.openModal=function(){const result=oldOpen.apply(this,arguments);setTimeout(()=>{el('modalBody')?.querySelectorAll('input,select,textarea').forEach(x=>x.dataset.fsInitialValue=JSON.stringify({value:x.value,checked:x.checked}));attachStatements()},0);return result};
// Direct calls to openModal are global (function declarations), update binding where allowed.
try{openModal=window.openModal}catch(_){}
const existingRender=window.renderTables;
if(typeof existingRender==='function'){
 window.renderTables=function(){const result=existingRender.apply(this,arguments);bind();return result};
 try{renderTables=window.renderTables}catch(_){}
}
document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(bind,20));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
setTimeout(bind,700);
})();
