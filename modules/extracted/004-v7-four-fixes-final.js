
(function(){
'use strict';

// ---------- 1) Sales + receipt Edit/Delete ----------
function askSaleReason(title, message, cb){
  openModal(title,message,`<div class="field"><label>Reason <span style="color:#dc2626">*</span></label><textarea id="saleAuditReason" class="input" rows="4" placeholder="Enter the reason for this change"></textarea></div><div class="modal-actions"><button class="btn primary" id="reasonContinue">Continue</button></div>`);
  setTimeout(()=>{$('#reasonContinue').onclick=()=>{const reason=$('#saleAuditReason').value.trim();if(!reason)return toast('Reason is required');cb(reason)}},0);
}
window.editPostedSale=function(id){
  const s=state.sales.find(x=>x.id===id); if(!s)return;
  askSaleReason('Edit Sale','A reason is required before a posted sale can be edited.',reason=>{
    const cats=(state.categories||[]);
    openModal('Edit Sale','Update the sale details.',`<div class="form-grid"><div class="field"><label>Date</label><input id="vesDate" class="input" type="date" value="${s.date||''}"></div><div class="field"><label>Payment Type</label><select id="vesPayment" class="input">${state.paymentTypes.map(x=>`<option ${x===s.paymentType?'selected':''}>${x}</option>`).join('')}</select></div><div class="field"><label>Item</label><input id="vesItem" class="input" value="${(s.item||'').replace(/"/g,'&quot;')}"></div><div class="field"><label>Category</label><select id="vesCategory" class="input">${cats.map(x=>`<option ${x===s.category?'selected':''}>${x}</option>`).join('')}</select></div><div class="field"><label>Quantity</label><input id="vesQty" class="input" type="number" min="0" step="0.001" value="${Number(s.qty||0)}"></div><div class="field"><label>Income Account</label><select id="vesIncome" class="input">${state.accounts.filter(a=>a.active&&a.type==='Income').map(a=>`<option value="${a.id}" ${a.id===s.incomeId?'selected':''}>${a.name}</option>`).join('')}</select></div><div class="field"><label>Total Sales</label><input id="vesAmount" class="input" type="number" min="0" step="0.01" value="${Number(s.amount||0)}"></div><div class="field full"><label>Memo</label><input id="vesMemo" class="input" value="${(s.memo||'').replace(/"/g,'&quot;')}"></div></div><div class="modal-actions"><button class="btn primary" id="saveEditedSale">Save Changes</button></div>`);
    setTimeout(()=>{$('#saveEditedSale').onclick=async()=>{
      const amount=Number($('#vesAmount').value||0), received=state.receipts.filter(r=>r.saleId===id).reduce((a,b)=>a+Number(b.amount||0),0);
      if(amount<=0)return toast('Enter a valid sales amount');
      if(amount+0.005<received)return toast('Sales amount cannot be below amount already received');
      const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
      if(!sb||!cid)return toast('Supabase company connection unavailable');
      const btn=$('#saveEditedSale');btn.disabled=true;btn.textContent='Saving…';
      try{
        const {error}=await sb.rpc('fs_change_posted_sale',{
          p_company:cid,p_sale:id,p_action:'edit',p_reason:reason,
          p_date:$('#vesDate').value,p_payment_type:$('#vesPayment').value,
          p_income_account:$('#vesIncome').value,p_amount:amount,
          p_memo:$('#vesMemo').value,p_item_name:$('#vesItem').value.trim(),
          p_category:$('#vesCategory').value,p_quantity:Number($('#vesQty').value||0)
        });
        if(error)throw error;
        closeModal();toast('Sale updated in Supabase');
        if(typeof window.finsightReloadCloudState==='function') await window.finsightReloadCloudState();
        else toast('Saved in Supabase. Reopen Sales to refresh; no page reload was performed.');
      }catch(e){toast('Sale update failed: '+(e.message||e));btn.disabled=false;btn.textContent='Save Changes'}
    }},0);
  });
};
window.deletePostedSale=function(id){
 const s=state.sales.find(x=>x.id===id);if(!s)return;
 askSaleReason('Delete Sale','A reason is required before a posted sale can be deleted.',async reason=>{
   if(!confirm('Delete this sale from Supabase? Sales with linked receipts cannot be deleted.'))return;
   const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
   if(!sb||!cid)return toast('Supabase company connection unavailable');
   try{
     const {error}=await sb.rpc('fs_change_posted_sale',{p_company:cid,p_sale:id,p_action:'delete',p_reason:reason,p_stock_date:stockDate});
     if(error)throw error;
     closeModal();toast('Sale deleted from Supabase');
     if(typeof window.finsightReloadCloudState==='function') await window.finsightReloadCloudState();
     else toast('Deleted in Supabase. Reopen Sales to refresh; no page reload was performed.');
   }catch(e){toast('Sale delete failed: '+(e.message||e));}
 });
};
window.editReceivedPayment=function(id){
  const r=state.receipts.find(x=>x.id===id), s=r&&state.sales.find(x=>x.id===r.saleId); if(!r||!s)return;
  const others=state.receipts.filter(x=>x.saleId===s.id&&x.id!==id).reduce((a,b)=>a+Number(b.amount||0),0);
  openModal('Edit Received Payment','Edit the receipt directly. No reason is required.',`<div class="form-grid"><div class="field"><label>Date Received</label><input id="verDate" class="input" type="date" value="${r.date||''}"></div><div class="field"><label>Received Into</label><select id="verAccount" class="input">${state.accounts.filter(a=>a.active&&a.type==='Asset').map(a=>`<option value="${a.id}" ${a.id===r.accountId?'selected':''}>${a.name}</option>`).join('')}</select></div><div class="field"><label>Amount</label><input id="verAmount" class="input" type="number" min="0" step="0.01" value="${Number(r.amount||0)}"></div><div class="field full"><label>Memo</label><input id="verMemo" class="input" value="${(r.memo||'').replace(/"/g,'&quot;')}"></div></div><div class="modal-actions"><button class="btn primary" id="saveEditedReceipt">Save Changes</button></div>`);
  setTimeout(()=>{$('#saveEditedReceipt').onclick=()=>{const amount=Number($('#verAmount').value||0);if(amount<=0)return toast('Enter a valid amount');if(others+amount>s.amount+.005)return toast('Receipt would exceed the sale amount');r.date=$('#verDate').value;r.accountId=$('#verAccount').value;r.amount=amount;r.memo=$('#verMemo').value;closeModal();save();toast('Received payment updated')}},0);
};
window.deleteReceivedPayment=function(id){
  if(!confirm('Delete this received payment?'))return;
  state.receipts=state.receipts.filter(x=>x.id!==id);save();toast('Received payment deleted');
};

// Preserve V6 bill/cheque/inventory renderer; only replace Sales and Receipts after it runs.
const v6RenderTables=renderTables;
renderTables=function(){
  v6RenderTables();
  const salesHead=$('#sales table thead tr'); if(salesHead)salesHead.innerHTML='<th>Date</th><th>Payment Type</th><th>Item</th><th>Category</th><th>Income Account</th><th>Memo</th><th>Total</th><th>Received</th><th>Outstanding</th><th>Status</th><th>Actions</th>';
  $('#salesTable').innerHTML=state.sales.length?state.sales.map(s=>{const rec=state.receipts.filter(r=>r.saleId===s.id).reduce((a,b)=>a+Number(b.amount||0),0),o=Number(s.amount||0)-rec;return `<tr><td>${s.date}</td><td>${s.paymentType}</td><td>${s.item||'—'}</td><td>${s.category||'—'}</td><td>${accountName(s.incomeId)}</td><td>${s.memo||''}</td><td>${fmt(s.amount)}</td><td>${fmt(rec)}</td><td>${fmt(o)}</td><td><span class="badge ${o<=.01?'green':rec>0?'amber':'blue'}">${o<=.01?'Received':rec>0?'Part Received':'Open'}</span></td><td><button class="mini-btn v7EditSale" data-id="${s.id}">Edit</button> <button class="mini-btn danger v7DeleteSale" data-id="${s.id}">Delete</button></td></tr>`}).join(''):'<tr><td colspan="11"><div class="empty-state">No sales posted yet.</div></td></tr>';
  $$('.v7EditSale').forEach(b=>b.onclick=()=>editPostedSale(b.dataset.id)); $$('.v7DeleteSale').forEach(b=>b.onclick=()=>deletePostedSale(b.dataset.id));
  const recHead=$('#receipts table thead tr'); if(recHead)recHead.innerHTML='<th>Date</th><th>Sales Entry</th><th>Payment Type</th><th>Received Into</th><th>Amount</th><th>Memo</th><th>Actions</th>';
  $('#receiptTable').innerHTML=state.receipts.length?state.receipts.map(r=>{const s=state.sales.find(x=>x.id===r.saleId);return `<tr><td>${r.date}</td><td>${s?.date||''}${s?.item?' · '+s.item:''}</td><td>${s?.paymentType||''}</td><td>${accountName(r.accountId)}</td><td>${fmt(r.amount)}</td><td>${r.memo||''}</td><td><button class="mini-btn v7EditReceipt" data-id="${r.id}">Edit</button> <button class="mini-btn danger v7DeleteReceipt" data-id="${r.id}">Delete</button></td></tr>`}).join(''):'<tr><td colspan="7"><div class="empty-state">No sales received yet.</div></td></tr>';
  $$('.v7EditReceipt').forEach(b=>b.onclick=()=>editReceivedPayment(b.dataset.id)); $$('.v7DeleteReceipt').forEach(b=>b.onclick=()=>deleteReceivedPayment(b.dataset.id));
};

// Make the move/resize instruction visible on all modal forms.
const oldOpenModal=openModal;
openModal=function(t,s,b){oldOpenModal(t,s,b);const body=$('#modalBody');if(body&&!body.querySelector('.modal-resize-tip'))body.insertAdjacentHTML('afterbegin','<div class="modal-resize-tip">↔ ↕ Drag the form header to move it. Drag the bottom-right corner to resize the form.</div>')};

// ---------- 2) Supplier list + statements ----------
function fsSupplierChequeCredits(supplier){
 const isAp=id=>(state.accounts||[]).some(a=>a.id===id&&(String(a.name||'').trim().toLowerCase()==='accounts payable'||String(a.sub||'').trim().toLowerCase()==='accounts payable'));
 const out=[];
 for(const c of (state.cheques||[]))for(const l of (c.lines||[])){
  if(!l.supplierId||l.supplier!==supplier||!isAp(l.accountId))continue;
  const amount=Number(l.gross||l.rate||0);if(amount<=0)continue;
  out.push({date:c.date||'',type:'Cheque Payment',ref:(c.no||'—')+(l.desc?' · '+l.desc:''),debit:0,credit:amount});
 }
 return out;
}
window.fsSupplierChequeCredits=fsSupplierChequeCredits;
function supplierStatementHtml(supplier){
  let rows=[];
  state.bills.filter(b=>b.supplier===supplier).forEach(b=>{
    rows.push({date:b.date,type:'Bill',ref:b.invoice||'—',debit:Number(b.total||0),credit:0});
    state.billPayments.filter(p=>p.billId===b.id).forEach(p=>rows.push({date:p.date,type:'Payment',ref:p.chequeNo||'Payment',debit:0,credit:Number(p.amount||0)}));
  });
  (state.supplierBankCredits||[]).filter(p=>p.supplier===supplier).forEach(p=>rows.push({date:p.date,type:'Bank Payment / Credit',ref:p.reference||'—',debit:0,credit:Number(p.amount||0)}));
  rows.push(...fsSupplierChequeCredits(supplier));
  rows.sort((a,b)=>a.date.localeCompare(b.date)||a.type.localeCompare(b.type)); let balance=0;
  const body=rows.length?rows.map(x=>{balance+=x.debit-x.credit;return `<tr><td>${x.date}</td><td>${x.type}</td><td>${x.ref}</td><td>${x.debit?fmt(x.debit):'—'}</td><td>${x.credit?fmt(x.credit):'—'}</td><td><b>${fmt(balance)}</b></td></tr>`}).join(''):'<tr><td colspan="6"><div class="empty-state">No supplier transactions yet.</div></td></tr>';
  return `<div style="overflow:auto"><table class="supplier-statement-table"><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Bill / Debit</th><th>Payment / Credit</th><th>Running Balance</th></tr></thead><tbody>${body}</tbody></table></div><div class="total-bar"><span>Supplier Balance</span><strong>${fmt(balance)}</strong></div>`;
}
window.openSupplierStatement=function(supplier){openModal('Supplier Statement',supplier||'Supplier',supplierStatementHtml(supplier))};
$('#manageSuppliersBtn').onclick=()=>{
  openModal('Supplier List','Add suppliers or open an individual supplier statement.',`<div class="inline-add"><input class="input" id="v7NewSupplier" placeholder="Add Supplier"><button class="btn primary" id="v7AddSupplier">Add</button></div><div class="manage-list" id="v7SupplierList" style="margin-top:14px"></div>`);
  const draw=()=>{const box=$('#v7SupplierList');box.innerHTML=state.suppliers.length?state.suppliers.map((x,i)=>`<div class="manage-row"><span><b>${x}</b></span><span><button class="mini-btn v7Statement" data-name="${x.replace(/"/g,'&quot;')}">Statement</button> <button class="mini-btn danger v7SupplierDelete" data-i="${i}">Delete</button></span></div>`).join(''):'<div class="empty-state">No suppliers yet.</div>'; $$('.v7Statement',box).forEach(b=>b.onclick=()=>openSupplierStatement(b.dataset.name)); $$('.v7SupplierDelete',box).forEach(b=>b.onclick=()=>{state.suppliers.splice(Number(b.dataset.i),1);save();draw()})};
  setTimeout(()=>{$('#v7AddSupplier').onclick=()=>{const v=$('#v7NewSupplier').value.trim();if(v&&!state.suppliers.some(x=>x.toLowerCase()===v.toLowerCase())){state.suppliers.push(v);save();$('#v7NewSupplier').value='';draw()}};draw()},0);
};
$('#supplierStatementsBtn').onclick=()=>{if(!state.suppliers.length)return toast('Add a supplier first');openModal('Supplier Statements','Choose a supplier to view its statement.',`<div class="field"><label>Supplier</label><select id="v7StmtSupplier" class="input">${state.suppliers.map(x=>`<option>${x}</option>`).join('')}</select></div><div id="v7StmtBody" style="margin-top:14px"></div>`);const draw=()=>$('#v7StmtBody').innerHTML=supplierStatementHtml($('#v7StmtSupplier').value);setTimeout(()=>{$('#v7StmtSupplier').onchange=draw;draw()},0)};

// ---------- 3) Detailed P&L percentages ----------
window.plHtml=function(p,f='',t=''){
  const base=Number(p.base||0), pct=v=>base?((Number(v||0)/base)*100).toFixed(1)+'%':'0.0%';
  const ex=Object.entries(p.expenses||{}).sort().map(([n,v])=>`<tr><td>${n}</td><td>${fmt(v)}</td><td>${pct(v)}</td></tr>`).join('')||`<tr><td>No operating expenses</td><td>${fmt(0)}</td><td>0.0%</td></tr>`;
  return `<table class="pnl-detail"><thead><tr><th>Account / Section</th><th>Amount</th><th>% of Revenue</th></tr></thead><tbody><tr class="section-row"><td colspan="3">Revenue by Payment Type</td></tr>${state.paymentTypes.map(pt=>`<tr><td>${pt}</td><td>${fmt(state.sales.filter(s=>inRange(s.date,f,t)&&s.paymentType===pt).reduce((a,b)=>a+Number(b.amount||0),0))}</td><td>—</td></tr>`).join('')}<tr class="subtotal"><td>Total Revenue (Inclusive)</td><td>${fmt(p.inclusive)}</td><td>—</td></tr><tr><td>Revenue Before VAT & Catering Levy</td><td>${fmt(p.base)}</td><td>100.0%</td></tr><tr><td>VAT @ 16%</td><td>${fmt(p.vat)}</td><td>${pct(p.vat)}</td></tr><tr><td>Catering Levy @ 2%</td><td>${fmt(p.levy)}</td><td>${pct(p.levy)}</td></tr><tr class="section-row"><td colspan="3">Cost of Sales</td></tr><tr><td>Opening Stock</td><td>${fmt(p.open)}</td><td>—</td></tr><tr><td>Purchases (VAT Exclusive)</td><td>${fmt(p.purch)}</td><td>—</td></tr><tr><td>COGAS</td><td>${fmt(p.cogas)}</td><td>—</td></tr><tr><td>Closing Stock</td><td>${fmt(p.close)}</td><td>—</td></tr><tr class="subtotal"><td>Cost of Sales / Consumption</td><td>${fmt(p.cogs)}</td><td><b>${pct(p.cogs)}</b></td></tr><tr class="grand"><td>Gross Profit</td><td>${fmt(p.gross)}</td><td><b>${pct(p.gross)}</b></td></tr><tr class="section-row"><td colspan="3">Expenses — VAT Exclusive Where Applicable</td></tr>${ex}<tr class="subtotal"><td>Total Expenses</td><td>${fmt(p.opex)}</td><td><b>${pct(p.opex)}</b></td></tr><tr class="grand"><td>Net Profit</td><td>${fmt(p.net)}</td><td><b>${pct(p.net)}</b></td></tr></tbody></table>`;
};

// Accounting screen must use the final P&L function.

// ---------- 4) Cash Flow + Balance Sheet in Reports ----------
function reportBalanceSheet(asAt){
  const date=asAt||'9999-12-31', assets=[];
  state.accounts.filter(a=>a.active&&a.type==='Asset'&&['Bank','Cash'].includes(a.sub)).forEach(a=>{let amount=0;state.receipts.filter(x=>x.accountId===a.id&&x.date<=date).forEach(x=>amount+=Number(x.amount||0));state.cheques.filter(x=>x.bankId===a.id&&x.date<=date).forEach(x=>amount-=Number(x.total||0));state.billPayments.filter(x=>x.bankId===a.id&&x.date<=date).forEach(x=>amount-=Number(x.amount||0));assets.push({name:a.name,amount})});
  const sales=state.sales.filter(x=>x.date<=date).reduce((a,b)=>a+Number(b.amount||0),0), received=state.receipts.filter(x=>x.date<=date).reduce((a,b)=>a+Number(b.amount||0),0), ar=sales-received;if(Math.abs(ar)>.005)assets.push({name:'Sales Receivable',amount:ar});
  const closing=[...(state.stock.closing||[])].filter(x=>(x.date||'')<=date).sort((a,b)=>(a.date||'').localeCompare(b.date||'')); const latest={}; closing.forEach(x=>latest[x.item]=x); const inventory=Object.values(latest).reduce((a,x)=>a+Number(x.qty||0)*Number(x.unitCost||0),0); if(Math.abs(inventory)>.005)assets.push({name:'Inventory',amount:inventory});
  const ap=state.bills.filter(x=>x.date<=date).reduce((a,b)=>a+Number(b.total||0),0)-state.billPayments.filter(x=>x.date<=date).reduce((a,b)=>a+Number(b.amount||0),0), liabilities=[]; if(Math.abs(ap)>.005)liabilities.push({name:'Accounts Payable',amount:ap});
  const totalAssets=assets.reduce((a,b)=>a+b.amount,0), totalLiabilities=liabilities.reduce((a,b)=>a+b.amount,0), equity=totalAssets-totalLiabilities;
  return {assets,liabilities,totalAssets,totalLiabilities,equity};
}
// Ensure report tabs always know the two restored reports.
$$('.report-tab').forEach(b=>b.onclick=()=>{$$('.report-tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');$$('.report-panel').forEach(x=>{x.classList.add('hidden');x.classList.remove('active')});const map={daily:'reportDaily',cogs:'reportCogs',items:'reportItems',pl:'reportPl',cashflow:'reportCashFlow',balance:'reportBalance'};const panel=$('#'+map[b.dataset.report]);if(panel){panel.classList.remove('hidden');panel.classList.add('active')}});

// Re-render once so these final overrides are the visible version.
renderAll();
})();
