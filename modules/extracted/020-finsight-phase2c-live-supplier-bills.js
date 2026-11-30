
(function(){
  'use strict';
  const $=s=>document.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const money=v=>typeof fmt==='function'?fmt(v):('KSh '+Number(v||0).toLocaleString('en-KE',{maximumFractionDigits:2}));
  const vatExclusive=(gross,rate)=>rate?gross/(1+rate):gross;

  async function lookupByName(table,name){
    const sb=window.finsightSupabase, online=window.finsightOnline||{};
    if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
    const wanted=String(name||'').trim().toLowerCase();
    const {data,error}=await sb.from(table).select('*').eq('company_id',online.companyId);
    if(error)throw error;
    const match=(data||[]).find(row=>String(row.name||'').trim().toLowerCase()===wanted);
    if(!match)throw new Error(`${name} was not found in ${table.replaceAll('_',' ')}.`);
    return match;
  }

  function accountIdByName(name){
    return (state.accounts||[]).find(a=>a.active!==false&&String(a.name).toLowerCase()===String(name).toLowerCase())?.id||'';
  }

  // Supplier Bill rows are controlled here; Quick Add only decorates existing selects.
  const billRows=tb=>[...tb.querySelectorAll(':scope > tr')];
  const billField=(row,selector)=>row.querySelector(selector);
  function billUpdateTotals(tb){
    let grossTotal=0;
    for(const row of billRows(tb)){
      const qty=Number(billField(row,'.line-qty')?.value);
      const rate=Number(billField(row,'.line-rate')?.value);
      const vat=Number(billField(row,'.line-vat')?.value||0);
      const gross=Number.isFinite(qty)&&Number.isFinite(rate)&&qty>=0&&rate>=0?qty*rate:0;
      const net=vatExclusive(gross,vat);
      const cell=billField(row,'.line-net');if(cell)cell.textContent=money(net);
      grossTotal+=gross;
    }
    const total=tb.closest('.modal')?.querySelector('.lineTotal');
    if(total)total.textContent=money(grossTotal);
  }
  function billMakeSelect(cls,placeholder,options){
    const sel=document.createElement('select');sel.className=cls+' input';
    const initial=document.createElement('option');initial.value='';initial.textContent=placeholder;sel.appendChild(initial);
    for(const [value,label] of options){
      const opt=document.createElement('option');opt.value=String(value);opt.textContent=String(label);sel.appendChild(opt);
    }
    sel.value='';return sel;
  }
  function billConfigureRow(row,tb){
    const kind=billField(row,'.line-group')?.value;
    const item=billField(row,'.line-item');
    const account=billField(row,'.line-account-cell');
    if(!item||!account)return;
    const oldItem=billField(row,'.purchase-item-select')?.value||'';
    const oldAccount=billField(row,'.line-account')?.value||'';
    item.replaceChildren();account.replaceChildren();
    if(kind==='Purchase Item'){
      const options=(state.stockItems||[]).filter(x=>x&&x.id).map(x=>[x.id,x.name||x.id]);
      const select=billMakeSelect('purchase-item-select','Select Item',options);
      if(options.some(x=>String(x[0])===oldItem))select.value=oldItem;
      item.appendChild(select);
      const label=document.createElement('span');label.className='small-note';label.textContent='Food Cost';account.appendChild(label);
      // Existing Quick Add handler may decorate the selector; do not recreate it after decoration.
      select.addEventListener('change',()=>billUpdateTotals(tb));
      window.finsightQuickAdd?.enhance?.();
    }else{
      const label=document.createElement('span');label.className='small-note';label.textContent='—';item.appendChild(label);
      const options=(state.accounts||[]).filter(x=>x?.active!==false&&(x.type==='Expense'||x.type==='Cost of Sales')).map(x=>[x.id,x.name||x.id]);
      const select=billMakeSelect('line-account','Select Account',options);
      if(options.some(x=>String(x[0])===oldAccount))select.value=oldAccount;
      account.appendChild(select);
    }
    billUpdateTotals(tb);
  }
  function addCloudBillLine(tb){
    const row=document.createElement('tr');
    row.innerHTML=`
      <td><select class="line-group input"><option value="Purchase Item">Purchase Item</option><option value="Expenditure">Expenditure</option></select></td>
      <td class="line-item"></td>
      <td><input class="line-desc input" placeholder="Description"></td>
      <td class="line-account-cell"></td>
      <td><input class="line-qty input" type="number" min="0" step="0.001" value="1"></td>
      <td><input class="line-rate input" type="number" min="0" step="0.01" value="0"></td>
      <td><select class="line-vat input"><option value="0">No VAT</option><option value="0.16">16% VAT</option></select></td>
      <td class="line-net">KSh 0</td>
      <td><button class="btn removeLine" type="button">×</button></td>`;
    tb.appendChild(row);
    billField(row,'.line-group').addEventListener('change',()=>billConfigureRow(row,tb));
    for(const input of row.querySelectorAll('.line-qty,.line-rate,.line-vat')){
      input.addEventListener('input',()=>billUpdateTotals(tb));
      input.addEventListener('change',()=>billUpdateTotals(tb));
    }
    billField(row,'.removeLine').addEventListener('click',()=>{row.remove();billUpdateTotals(tb)});
    billConfigureRow(row,tb);
    return row;
  }
  function collectLines(tb){
    const lines=[];
    for(const [index,row] of billRows(tb).entries()){
      const group=billField(row,'.line-group')?.value;
      const qty=Number(billField(row,'.line-qty')?.value);
      const rate=Number(billField(row,'.line-rate')?.value);
      const vatFraction=Number(billField(row,'.line-vat')?.value);
      const stockItemId=group==='Purchase Item'?(billField(row,'.purchase-item-select')?.value||''):null;
      const accountId=group==='Expenditure'?(billField(row,'.line-account')?.value||''):accountIdByName('Food Cost');
      const lineNum=index+1;
      if(!['Purchase Item','Expenditure'].includes(group))throw new Error(`Line ${lineNum}: choose a group.`);
      if(group==='Purchase Item'&&!stockItemId)throw new Error(`Line ${lineNum}: choose a Purchase Item.`);
      if(!accountId)throw new Error(`Line ${lineNum}: choose a posting account.`);
      if(!Number.isFinite(qty)||qty<=0)throw new Error(`Line ${lineNum}: quantity must be greater than zero.`);
      if(!Number.isFinite(rate)||rate<=0)throw new Error(`Line ${lineNum}: rate must be greater than zero.`);
      if(![0,0.16].includes(vatFraction))throw new Error(`Line ${lineNum}: invalid VAT selection.`);
      lines.push({group,stockItemId,description:billField(row,'.line-desc')?.value.trim()||'',accountId,quantity:qty,rate,vatRatePercent:vatFraction*100,gross:qty*rate});
    }
    return lines;
  }
  window.finsightBillCaptureDraft=function(){
    const tb=document.querySelector('#billLines');if(!tb)return null;
    const get=id=>document.getElementById(id)?.value||'';
    return {date:get('bDate'),supplier:get('bSupplier'),invoice:get('bInvoice'),due:get('bDue'),memo:get('bMemo'),
      lines:billRows(tb).map(row=>({group:billField(row,'.line-group')?.value,stockItemId:billField(row,'.purchase-item-select')?.value||'',accountId:billField(row,'.line-account')?.value||'',description:billField(row,'.line-desc')?.value||'',quantity:billField(row,'.line-qty')?.value||'',rate:billField(row,'.line-rate')?.value||'',vat:billField(row,'.line-vat')?.value||'0'}))};
  };
  window.finsightBillRestoreDraft=function(draft,newSupplier){
    if(!draft)return;
    const apply=()=>{
      const tb=document.getElementById('billLines');if(!tb)return;
      const put=(id,val)=>{const element=document.getElementById(id);if(element)element.value=val||''};
      put('bDate',draft.date);put('bSupplier',newSupplier||draft.supplier);put('bInvoice',draft.invoice);put('bDue',draft.due);put('bMemo',draft.memo);
      tb.replaceChildren();
      for(const line of draft.lines||[]){
        const row=addCloudBillLine(tb);
        billField(row,'.line-group').value=line.group||'Purchase Item';billConfigureRow(row,tb);
        const selector=billField(row,line.group==='Expenditure'?'.line-account':'.purchase-item-select');if(selector)selector.value=line.group==='Expenditure'?line.accountId:line.stockItemId;
        billField(row,'.line-desc').value=line.description;billField(row,'.line-qty').value=line.quantity;
        billField(row,'.line-rate').value=line.rate;billField(row,'.line-vat').value=line.vat;
      }
      if(!billRows(tb).length)addCloudBillLine(tb);billUpdateTotals(tb);
    };
    setTimeout(apply,60);
  };

  window.openBill=function(){
    const suppliers=(state.suppliers||[]);
    if(!suppliers.length)return toast('Add a supplier before entering a bill');
    if(!(state.stockItems||[]).length)return toast('Add at least one stock item before entering a supplier bill');
    openModal('Enter Supplier Bill','',`
      <div class="form-grid">
        <div class="field"><label>Date</label><input id="bDate" class="input" type="date" value="${today()}"></div>
        <div class="field"><label>Supplier</label><select id="bSupplier" class="input">${suppliers.map(x=>`<option>${esc(x)}</option>`).join('')}</select></div>
        <div class="field"><label>Invoice No.</label><input id="bInvoice" class="input"></div>
        <div class="field"><label>Due Date</label><input id="bDue" class="input" type="date"></div>
        <div class="field full"><label>Memo</label><input id="bMemo" class="input"></div>
      </div>
      <div style="margin-top:14px;overflow:auto">
        <table class="line-table">
          <thead><tr><th>Group</th><th>Purchase Item</th><th>Description</th><th>Account</th><th>Qty</th><th>Rate</th><th>VAT</th><th>VAT Excl.</th><th></th></tr></thead>
          <tbody id="billLines"></tbody>
        </table>
      </div>
      <button class="btn" id="addBillLine" style="margin-top:8px" type="button">+ Add Line</button>
      <div class="total-bar"><span>Invoice Total</span><strong class="lineTotal">KSh 0</strong></div>
      <div class="modal-actions"><button class="btn primary" id="saveBill">Post Bill Online</button></div>`);

    setTimeout(()=>{
      const tb=$('#billLines');
      addCloudBillLine(tb);
      $('#addBillLine').onclick=()=>addCloudBillLine(tb);
      $('#saveBill').onclick=async()=>{
        const btn=$('#saveBill');
        const supplierName=$('#bSupplier').value;
        const invoice=$('#bInvoice').value.trim();
        const billDate=$('#bDate').value;
        const dueDate=$('#bDue').value||null;
        const memo=$('#bMemo').value.trim();
        let lines;try{lines=collectLines(tb)}catch(e){return toast(e.message||'Check bill lines')}
        if(!supplierName)return toast('Choose a supplier');
        if(!billDate)return toast('Choose a bill date');
        if(!lines.length)return toast('Add at least one bill line');
        if(lines.some(x=>!x.accountId))return toast('A posting account is missing. Check Food Cost / expense accounts.');
        if(lines.some(x=>x.group==='Purchase Item'&&!x.stockItemId))return toast('Choose a purchase item for every Purchase Item line');
        if(invoice&&(state.bills||[]).some(b=>b.supplier===supplierName&&b.invoice===invoice))return toast('Supplier invoice number already exists');

        const ap=accountIdByName('Accounts Payable');
        if(!ap)return toast('Accounts Payable account is missing from Chart of Accounts');
        const hasVat=lines.some(x=>x.vatRatePercent>0);
        const vatAccount=hasVat?accountIdByName('Input VAT'):null;
        if(hasVat&&!vatAccount)return toast('Input VAT account is missing from Chart of Accounts');

        btn.disabled=true; btn.textContent='Posting…';
        try{
          const sb=window.finsightSupabase, online=window.finsightOnline||{};
          if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
          const supplier=await lookupByName('suppliers',supplierName);
          const payloadLines=lines.map(x=>({
            line_type:x.group,
            stock_item_id:x.stockItemId,
            description:x.description || (state.stockItems||[]).find(s=>s.id===x.stockItemId)?.name || x.group,
            account_id:x.accountId,
            quantity:x.quantity,
            rate:x.rate,
            vat_rate:x.vatRatePercent
          }));
          const {data,error}=await sb.rpc('post_supplier_bill',{
            p_company_id:online.companyId,
            p_supplier_id:supplier.id,
            p_invoice_no:invoice||null,
            p_bill_date:billDate,
            p_due_date:dueDate,
            p_memo:memo,
            p_accounts_payable_account_id:ap,
            p_vat_account_id:vatAccount,
            p_lines:payloadLines
          });
          if(error)throw error;
          closeModal();
          toast('Supplier bill posted online');
          if(typeof window.finsightReloadCloudState==='function'){try{await window.finsightReloadCloudState()}catch(refreshError){console.error('[FinSight] Supplier Bill posted, refresh failed',refreshError);toast('Bill posted. Refresh the page to view updated records.')}}
        }catch(e){
          console.error('[FinSight Phase 2C] Supplier bill posting failed',e);
          toast(e?.message||'Unable to post supplier bill online.');
          btn.disabled=false; btn.textContent='Post Bill Online';
        }
      };
    },0);
  };

  const bind=()=>{const b=document.getElementById('newBillBtn');if(b)b.onclick=window.openBill;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,300);
})();
