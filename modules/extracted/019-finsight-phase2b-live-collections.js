
(function(){
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  const num=v=>Number(v||0);
  const money=v=>typeof fmt==='function'?fmt(v):('KSh '+num(v).toLocaleString('en-KE',{maximumFractionDigits:2}));
  const key=(date,payment)=>String(date||'')+'||'+String(payment||'Other');
  const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  function receiptGroup(r){
    const s=(state.sales||[]).find(x=>x.id===r.saleId);
    return s?{date:s.date,paymentType:s.paymentType}:{date:r.salesDate||'',paymentType:r.paymentType||'Other'};
  }
  function groups(){
    const map={};
    (state.sales||[]).forEach(s=>{
      const k=key(s.date,s.paymentType||'Other');
      if(!map[k])map[k]={date:s.date,paymentType:s.paymentType||'Other',posted:0,received:0,sales:[]};
      map[k].posted+=num(s.amount);map[k].sales.push(s);
    });
    (state.receipts||[]).forEach(r=>{
      const g=receiptGroup(r),k=key(g.date,g.paymentType||'Other');
      if(map[k])map[k].received+=num(r.amount);
    });
    return Object.values(map).map(g=>({...g,outstanding:Math.max(0,g.posted-g.received)}))
      .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(a.paymentType).localeCompare(String(b.paymentType)));
  }

  function buildAllocations(group,amount){
    let remain=amount; const allocations=[];
    const sales=group.sales.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    for(const s of sales){
      if(remain<=.005)break;
      const already=(state.receipts||[]).filter(r=>r.saleId===s.id).reduce((a,r)=>a+num(r.amount),0);
      const available=Math.max(0,num(s.amount)-already);
      if(available<=.005)continue;
      const used=Math.min(available,remain);
      allocations.push({saleId:s.id,amount:used}); remain-=used;
    }
    if(remain>.01)throw new Error(`Could not fully allocate ${group.paymentType} collection.`);
    return allocations;
  }

  window.openReceiveSales=function(){
    const open=groups().filter(g=>g.outstanding>.005);
    if(!open.length)return toast('There are no outstanding daily collections to receive');
    const dates=[...new Set(open.map(g=>g.date))].sort().reverse();
    openModal('Receive Daily Collections','Record daily collections. FinSight allocates each payment-type total across its outstanding sales.',
      `<div class="form-grid">
        <div class="field"><label>Sales Date</label><select id="dcSalesDate" class="input">${dates.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join('')}</select></div>
        <div class="field"><label>Date Received</label><input id="dcReceivedDate" class="input" type="date" value="${typeof today==='function'?today():''}"></div>
        <div class="field full"><label>Received Into</label><select id="dcAccount" class="input">${accountOpts(['Asset'])}</select></div>
        <div class="field full"><label>Reference</label><input id="dcReference" class="input" placeholder="Optional bank / collection reference"></div>
        <div class="field full"><label>Memo</label><input id="dcMemo" class="input" placeholder="Optional collection note"></div>
      </div>
      <div style="overflow:auto;margin-top:16px">
        <table><thead><tr><th>Payment Type</th><th>Sales Posted</th><th>Already Received</th><th>Outstanding</th><th>Amount Received Now</th></tr></thead><tbody id="dcRows"></tbody></table>
      </div>
      <div class="small-note" style="margin-top:10px">Each receipt posts Dr Bank/Cash and Cr Sales Receivable through the FinSight accounting engine.</div>
      <div class="modal-actions"><button class="btn primary" id="dcPost">Post Collections</button></div>`);

    const draw=()=>{
      const date=$('#dcSalesDate').value;
      const rows=open.filter(g=>g.date===date);
      $('#dcRows').innerHTML=rows.map(g=>`<tr>
        <td><b>${esc(g.paymentType)}</b></td><td>${money(g.posted)}</td><td>${money(g.received)}</td><td>${money(g.outstanding)}</td>
        <td><input class="input dcAmount" type="number" min="0" step="0.01" max="${g.outstanding}" value="${g.outstanding}" data-key="${esc(key(g.date,g.paymentType))}"></td>
      </tr>`).join('');
    };
    draw(); $('#dcSalesDate').onchange=draw;

    $('#dcPost').onclick=async()=>{
      const btn=$('#dcPost'), receivedDate=$('#dcReceivedDate').value, accountId=$('#dcAccount').value;
      const reference=$('#dcReference').value.trim(), memo=$('#dcMemo').value.trim();
      if(!receivedDate)return toast('Choose the date received');
      if(!accountId)return toast('Choose where the money was received');
      const receivable=(state.accounts||[]).find(a=>a.active!==false&&a.name==='Sales Receivable');
      if(!receivable)return toast('Sales Receivable account is missing from Chart of Accounts');

      const requests=[];
      try{
        $$('#dcRows .dcAmount').forEach(inp=>{
          const amount=num(inp.value); if(amount<=0)return;
          const g=open.find(x=>key(x.date,x.paymentType)===inp.dataset.key); if(!g)return;
          if(amount>g.outstanding+.01)throw new Error(`Amount for ${g.paymentType} exceeds the outstanding balance.`);
          buildAllocations(g,amount).forEach(a=>requests.push({...a,paymentType:g.paymentType}));
        });
      }catch(e){return toast(e.message||'Invalid collection amount');}
      if(!requests.length)return toast('Enter at least one collection amount');

      btn.disabled=true;btn.textContent='Posting…';
      try{
        const sb=window.finsightSupabase, online=window.finsightOnline||{};
        if(!sb||!online.companyId)throw new Error('FinSight cloud connection is not ready.');
        const batchRef=reference||('COLL-'+Date.now());
        let posted=0;
        for(const r of requests){
          const {error}=await sb.rpc('receive_sale',{
            p_company_id:online.companyId,
            p_sale_id:r.saleId,
            p_receipt_date:receivedDate,
            p_destination_account_id:accountId,
            p_sales_receivable_account_id:receivable.id,
            p_amount:r.amount,
            p_reference:batchRef,
            p_memo:memo
          });
          if(error)throw new Error(`${r.paymentType}: ${error.message}`);
          posted+=r.amount;
        }
        closeModal();
        if(typeof window.finsightReloadCloudState==='function'){try{await window.finsightReloadCloudState()}catch(refreshError){console.error('[FinSight] Batch posted; refresh failed',refreshError);toast('Invoices posted. Refresh to update the list.')}}
        toast(`Collections posted online · ${money(posted)}`);
      }catch(e){
        console.error('[FinSight Phase 2B] Collection posting failed',e);
        toast(e?.message||'Unable to post collections online.');
        btn.disabled=false;btn.textContent='Post Collections';
      }
    };
  };

  const bind=()=>{const b=document.getElementById('receiveSalesBtn');if(b)b.onclick=window.openReceiveSales;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  setTimeout(bind,300);
})();
