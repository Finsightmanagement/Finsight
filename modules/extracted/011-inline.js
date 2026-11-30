
/* V12.13 — Receive Daily Collections by sales date + payment type */
(function(){
  const q=s=>document.querySelector(s);
  const qq=s=>[...document.querySelectorAll(s)];
  const n=v=>Number(v||0);
  const money=v=>typeof fmt==="function"?fmt(n(v)):n(v).toFixed(2);

  function groupKey(date,paymentType){ return `${date}|||${paymentType}`; }

  function receiptGroup(r){
    if(r.salesDate && r.paymentType) return {date:r.salesDate,paymentType:r.paymentType};
    const s=(state.sales||[]).find(x=>x.id===r.saleId);
    return s?{date:s.date,paymentType:s.paymentType}:{date:"",paymentType:""};
  }

  function groups(){
    const map={};
    (state.sales||[]).forEach(s=>{
      const key=groupKey(s.date,s.paymentType||"Other");
      if(!map[key]) map[key]={date:s.date,paymentType:s.paymentType||"Other",posted:0,received:0,sales:[]};
      map[key].posted+=n(s.amount);
      map[key].sales.push(s);
    });
    (state.receipts||[]).forEach(r=>{
      const g=receiptGroup(r);
      const key=groupKey(g.date,g.paymentType||"Other");
      if(map[key]) map[key].received+=n(r.amount);
    });
    return Object.values(map).map(g=>({...g,outstanding:g.posted-g.received}))
      .sort((a,b)=>b.date.localeCompare(a.date)||a.paymentType.localeCompare(b.paymentType));
  }

  function allocateReceipt(group,amount,receiptBase){
    let remain=amount;
    const sales=group.sales.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    for(const s of sales){
      if(remain<=.005) break;
      const already=(state.receipts||[]).filter(r=>r.saleId===s.id).reduce((a,r)=>a+n(r.amount),0);
      const available=Math.max(0,n(s.amount)-already);
      if(available<=.005) continue;
      const used=Math.min(available,remain);
      state.receipts.push({
        id:uid("R"), saleId:s.id, salesDate:group.date, paymentType:group.paymentType,
        date:receiptBase.date, accountId:receiptBase.accountId, amount:used,
        memo:receiptBase.memo, collectionBatchId:receiptBase.batchId
      });
      remain-=used;
    }
    return remain;
  }

  window.openReceiveSales=function(){
    const open=groups().filter(g=>g.outstanding>.005);
    if(!open.length) return toast("There are no outstanding daily collections to receive");

    const dates=[...new Set(open.map(g=>g.date))].sort().reverse();
    openModal("Receive Daily Collections",
      "Choose the sales date. FinSight will show one row for each payment type with the total posted, amount already received and balance outstanding.",
      `<div class="form-grid">
        <div class="field"><label>Sales Date</label><select id="dcSalesDate" class="input">${dates.map(d=>`<option value="${d}">${d}</option>`).join("")}</select></div>
        <div class="field"><label>Date Received</label><input id="dcReceivedDate" class="input" type="date" value="${typeof today==="function"?today():""}"></div>
        <div class="field full"><label>Received Into</label><div class="inline-add"><select id="dcAccount" class="input">${accountOpts(["Asset"])}</select><button class="btn" id="dcQuickAccount">+ Add</button></div></div>
        <div class="field full"><label>Memo</label><input id="dcMemo" class="input" placeholder="Optional collection note"></div>
      </div>
      <div style="overflow:auto;margin-top:16px">
        <table>
          <thead><tr><th>Payment Type</th><th>Sales Posted</th><th>Already Received</th><th>Outstanding</th><th>Amount Received Now</th></tr></thead>
          <tbody id="dcRows"></tbody>
        </table>
      </div>
      <div class="modal-actions"><button class="btn primary" id="dcPost">Post Collections</button></div>`);

    const draw=()=>{
      const date=q("#dcSalesDate").value;
      const rows=open.filter(g=>g.date===date);
      q("#dcRows").innerHTML=rows.map(g=>`<tr data-payment="${String(g.paymentType).replace(/"/g,"&quot;")}">
        <td><b>${g.paymentType}</b></td>
        <td>${money(g.posted)}</td>
        <td>${money(g.received)}</td>
        <td>${money(g.outstanding)}</td>
        <td><input class="input dcAmount" type="number" min="0" step="0.01" max="${g.outstanding}" value="${g.outstanding}" data-key="${groupKey(g.date,g.paymentType)}"></td>
      </tr>`).join("");
    };
    draw();
    q("#dcSalesDate").onchange=draw;
    q("#dcQuickAccount").onclick=()=>{ closeModal(); openAccountForm(null,window.openReceiveSales); };
    q("#dcPost").onclick=()=>{
      const date=q("#dcSalesDate").value, receivedDate=q("#dcReceivedDate").value, accountId=q("#dcAccount").value;
      if(!receivedDate) return toast("Choose the date received");
      if(!accountId) return toast("Choose where the money was received");
      const memo=q("#dcMemo").value.trim();
      let posted=0;
      qq("#dcRows .dcAmount").forEach(inp=>{
        const amount=n(inp.value);
        if(amount<=0) return;
        const g=open.find(x=>groupKey(x.date,x.paymentType)===inp.dataset.key);
        if(!g) return;
        if(amount>g.outstanding+.01) throw new Error(`Amount for ${g.paymentType} exceeds the outstanding balance`);
        const batchId=uid("RC");
        const remain=allocateReceipt(g,amount,{date:receivedDate,accountId,memo,batchId});
        if(remain>.01) throw new Error(`Could not fully allocate ${g.paymentType} collection`);
        posted+=amount;
      });
      if(posted<=0) return toast("Enter at least one collection amount");
      closeModal(); save(); toast("Daily collections posted");
    };
  };

  // Rebind the existing button to the new grouped workflow.
  const btn=q("#receiveSalesBtn");
  if(btn) btn.onclick=window.openReceiveSales;

  // Show receipt batches as daily/payment-type collections instead of individual item allocations.
  function renderDailyReceiptTable(){
    const tb=q("#receiptTable");
    if(!tb) return;
    const batches={};
    (state.receipts||[]).forEach(r=>{
      const g=receiptGroup(r);
      const batch=r.collectionBatchId||r.id;
      if(!batches[batch]) batches[batch]={id:batch,date:r.date,salesDate:g.date,paymentType:g.paymentType,accountId:r.accountId,amount:0,memo:r.memo||"",receiptIds:[]};
      batches[batch].amount+=n(r.amount);
      batches[batch].receiptIds.push(r.id);
    });
    const arr=Object.values(batches).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
    tb.innerHTML=arr.length?arr.map(x=>`<tr>
      <td>${x.date||""}</td><td>${x.salesDate||""}</td><td>${x.paymentType||""}</td>
      <td>${accountName(x.accountId)}</td><td>${money(x.amount)}</td><td>${x.memo||""}</td>
      <td><button class="mini-btn danger deleteDailyCollection" data-id="${x.id}">Delete</button></td>
    </tr>`).join(""):`<tr><td colspan="7"><div class="empty-state">No daily collections received yet.</div></td></tr>`;
    qq(".deleteDailyCollection").forEach(b=>b.onclick=()=>{
      if(!confirm("Delete this received collection?")) return;
      const ids=batches[b.dataset.id]?.receiptIds||[];
      state.receipts=(state.receipts||[]).filter(r=>!ids.includes(r.id));
      save(); renderDailyReceiptTable(); toast("Collection deleted");
    });
  }

  const oldRender=window.renderTables;
  if(typeof oldRender==="function"){
    window.renderTables=function(){
      oldRender();
      renderDailyReceiptTable();
    };
  }

  // Existing save/render paths may have captured the old renderTables function;
  // redraw this table after navigation and saves without altering other modules.
  document.addEventListener("click",e=>{
    if(e.target.closest('[data-page="receipts"]')) setTimeout(renderDailyReceiptTable,0);
  });
  setTimeout(renderDailyReceiptTable,0);
})();
