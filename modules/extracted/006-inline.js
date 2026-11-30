
/* V9 final requested overrides only */
(function(){
  // Forms: large initial size, but the entire box remains freely resizable and draggable.
  const v9PreviousOpenModal=openModal;
  openModal=function(t,s,b){
    v9PreviousOpenModal(t,s,b);
    const box=$('#appModal');
    if(box){
      box.style.width='88vw';
      box.style.height='80vh';
      box.style.maxWidth='98vw';
      box.style.maxHeight='96vh';
      box.style.minWidth='520px';
      box.style.minHeight='300px';
      box.style.resize='both';
      box.style.overflow='auto';
    }
  };

  // Final P&L table: Item | Amount | Percentage. Percentage basis is Revenue Exclusive = 100%.
  window.plHtml=function(p,f='',t=''){
    const base=Number(p.base||0);
    const pct=v=>base?((Number(v||0)/base)*100).toFixed(1)+'%':'0.0%';
    const expenses=Object.entries(p.expenses||{}).sort().map(([name,value])=>`<tr><td>${name}</td><td>${fmt(value)}</td><td>${pct(value)}</td></tr>`).join('')||`<tr><td>No operating expenses</td><td>${fmt(0)}</td><td>0.0%</td></tr>`;
    const paymentRows=state.paymentTypes.map(pt=>`<tr><td>${pt}</td><td>${fmt(state.sales.filter(s=>inRange(s.date,f,t)&&s.paymentType===pt).reduce((a,b)=>a+Number(b.amount||0),0))}</td><td>—</td></tr>`).join('');
    return `<table class="pnl-detail"><thead><tr><th>Item</th><th>Amount</th><th>Percentage</th></tr></thead><tbody>
      <tr class="section-row"><td colspan="3">Revenue by Payment Type</td></tr>
      ${paymentRows}
      <tr class="subtotal"><td>Total Revenue (Inclusive of VAT & Catering Levy)</td><td>${fmt(p.inclusive)}</td><td>—</td></tr>
      <tr class="grand"><td>Total Revenue Exclusive of VAT & Catering Levy</td><td>${fmt(p.base)}</td><td><b>100.0%</b></td></tr>
      <tr><td>VAT @ 16%</td><td>${fmt(p.vat)}</td><td>—</td></tr>
      <tr><td>Catering Levy @ 2%</td><td>${fmt(p.levy)}</td><td>—</td></tr>
      <tr class="section-row"><td colspan="3">Cost of Sales</td></tr>
      <tr><td>Opening Stock</td><td>${fmt(p.open)}</td><td>—</td></tr>
      <tr><td>Purchases (VAT Exclusive)</td><td>${fmt(p.purch)}</td><td>—</td></tr>
      <tr><td>COGAS</td><td>${fmt(p.cogas)}</td><td>—</td></tr>
      <tr><td>Closing Stock</td><td>${fmt(p.close)}</td><td>—</td></tr>
      <tr class="subtotal"><td>Cost of Sales / Consumption</td><td>${fmt(p.cogs)}</td><td><b>${pct(p.cogs)}</b></td></tr>
      <tr class="grand"><td>Gross Profit</td><td>${fmt(p.gross)}</td><td><b>${pct(p.gross)}</b></td></tr>
      <tr class="section-row"><td colspan="3">Expenses — VAT Exclusive Where Applicable</td></tr>
      ${expenses}
      <tr class="subtotal"><td>Total Expenses</td><td>${fmt(p.opex)}</td><td><b>${pct(p.opex)}</b></td></tr>
      <tr class="grand"><td>Net Profit</td><td>${fmt(p.net)}</td><td><b>${pct(p.net)}</b></td></tr>
    </tbody></table>`;
  };

  // Report export: current visible report to CSV. PDF uses the browser's native Save as PDF/Print.
  function csvEscape(v){const s=String(v??'').replace(/\s+/g,' ').trim();return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
  function activeReportPanel(){return $('.report-panel.active:not(.hidden)')||$('.report-panel:not(.hidden)')}
  function downloadCurrentReportCsv(){
    const panel=activeReportPanel(); if(!panel)return toast('Open a report first');
    const tables=[...panel.querySelectorAll('table')]; if(!tables.length)return toast('This report has no table to export');
    const blocks=[];
    tables.forEach((table,ti)=>{
      if(ti)blocks.push([]);
      [...table.querySelectorAll('tr')].forEach(tr=>blocks.push([...tr.querySelectorAll('th,td')].map(c=>c.innerText.trim())));
    });
    const csv=blocks.map(r=>r.map(csvEscape).join(',')).join('\
');
    const active=$('.report-tab.active'); const name=(active?.textContent||'Report').trim().replace(/[^a-z0-9]+/gi,'_');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`FinSight_${name}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),800);
  }
  const csvBtn=$('#exportReportCsvBtn'); if(csvBtn)csvBtn.onclick=downloadCurrentReportCsv;
  const pdfBtn=$('#printReportBtn'); if(pdfBtn)pdfBtn.onclick=()=>window.print();

  // Petty cash FIFO consumption by replenishment amount.
  function pettyCashAccount(){return state.accounts.find(a=>a.active&&a.type==='Asset'&&a.name.trim().toLowerCase()==='petty cash')||state.accounts.find(a=>a.active&&a.type==='Asset'&&a.sub==='Cash'&&a.name.toLowerCase().includes('petty'))}
  function lineGross(l){return Number(l.gross!=null?l.gross:(Number(l.qty||0)*Number(l.rate||0)))}
  function pettyCashEvents(){
    const pc=pettyCashAccount(); if(!pc)return {pc:null,replenishments:[],expenses:[]};
    const replenishments=[],expenses=[];
    // Replenishment: a cheque from another bank/cash account with a line debiting Petty Cash.
    (state.cheques||[]).forEach(c=>{
      if(c.bankId!==pc.id){
        (c.lines||[]).forEach((l,i)=>{if(l.accountId===pc.id&&lineGross(l)>0)replenishments.push({id:c.id+'-'+i,date:c.date,amount:lineGross(l),reference:c.no||c.memo||c.payee||'Replenishment'})});
      }
      // Expense: cheque written directly from Petty Cash. Split each line so descriptions/accounts remain visible.
      if(c.bankId===pc.id){
        (c.lines||[]).forEach((l,i)=>{const amount=lineGross(l);if(amount>0)expenses.push({id:c.id+'-'+i,date:c.date,amount,reference:c.no||'—',description:l.desc||c.memo||c.payee||'Petty cash expense',account:accountName(l.accountId)||'—'})});
      }
    });
    // Supplier bill payments made directly from Petty Cash are also consumption.
    (state.billPayments||[]).filter(p=>p.bankId===pc.id).forEach(p=>{const b=state.bills.find(x=>x.id===p.billId);expenses.push({id:p.id,date:p.date,amount:Number(p.amount||0),reference:p.chequeNo||b?.invoice||'Bill Payment',description:b?.supplier?`Supplier payment — ${b.supplier}`:'Supplier bill payment',account:'Accounts Payable'})});
    replenishments.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
    expenses.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
    return {pc,replenishments,expenses};
  }
  function allocatePettyCash(){
    const data=pettyCashEvents();
    const lots=[]; let lotIndex=0; const unallocated=[];
    const events=[...data.replenishments.map(r=>({...r,eventType:'replenishment'})),...data.expenses.map(e=>({...e,eventType:'expense'}))]
      .sort((a,b)=>a.date.localeCompare(b.date)||(a.eventType===b.eventType?a.id.localeCompare(b.id):(a.eventType==='replenishment'?-1:1)));
    events.forEach(ev=>{
      if(ev.eventType==='replenishment'){
        lots.push({...ev,index:lots.length+1,remaining:ev.amount,allocations:[]});
        return;
      }
      let left=ev.amount;
      while(left>0.00001&&lotIndex<lots.length){
        const lot=lots[lotIndex];
        if(lot.remaining<=0.00001){lotIndex++;continue}
        const used=Math.min(left,lot.remaining);
        lot.allocations.push({...ev,allocated:used});
        lot.remaining-=used; left-=used;
        if(lot.remaining<=0.00001)lotIndex++;
      }
      if(left>0.00001)unallocated.push({...ev,allocated:left});
    });
    return {...data,lots,unallocated};
  }
  window.renderPettyCash=function(){
    const data=allocatePettyCash();
    const box=$('#pettyBatchReport'); if(!box)return;
    if(!data.pc){
      $('#pettyReplenished').textContent=fmt(0);$('#pettyConsumed').textContent=fmt(0);$('#pettyBalance').textContent=fmt(0);$('#pettyOpenLots').textContent='0';
      box.innerHTML='<div class="empty-state">No active “Petty Cash” asset account was found in the Chart of Accounts.</div>';return;
    }
    const replenished=data.lots.reduce((a,b)=>a+b.amount,0), consumed=data.lots.reduce((a,b)=>a+(b.amount-b.remaining),0)+data.unallocated.reduce((a,b)=>a+b.allocated,0), balance=replenished-consumed, open=data.lots.filter(x=>x.remaining>0.00001).length;
    $('#pettyReplenished').textContent=fmt(replenished);$('#pettyConsumed').textContent=fmt(consumed);$('#pettyBalance').textContent=fmt(balance);$('#pettyOpenLots').textContent=open;
    if(!data.lots.length){box.innerHTML=`<div class="empty-state">No Petty Cash replenishments have been posted yet.<br><br>A replenishment is recognised when a cheque from another Bank/Cash account has a line posted to <b>${data.pc.name}</b>. Expenses are recognised when the Bank/Cash Account used on a cheque is <b>${data.pc.name}</b>.</div>`;return}
    let html=data.lots.map(lot=>{
      const used=lot.amount-lot.remaining,status=lot.remaining<=0.00001?'Fully Consumed':'Open';
      const rows=lot.allocations.length?lot.allocations.map(a=>`<tr><td>${a.date}</td><td>${a.reference}</td><td>${a.description}</td><td>${a.account}</td><td>${fmt(a.allocated)}</td></tr>`).join(''):`<tr><td colspan="5"><div class="empty-state">No expenses allocated to this replenishment yet.</div></td></tr>`;
      return `<div class="petty-lot"><div class="petty-lot-head"><div><small>Replenishment #${lot.index}</small><b>${lot.date} · ${lot.reference}</b></div><div><small>Amount</small><b>${fmt(lot.amount)}</b></div><div><small>Consumed</small><b>${fmt(used)}</b></div><div><small>Balance</small><b>${fmt(lot.remaining)}</b></div><div><span class="petty-status ${status==='Fully Consumed'?'closed':''}">${status}</span></div></div><div class="petty-lot-body"><table><thead><tr><th>Expense Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Amount Charged to This Replenishment</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join('');
    if(data.unallocated.length){html+=`<div class="petty-lot"><div class="petty-lot-head"><div><small>Unallocated Consumption</small><b>Expenses beyond recorded replenishments</b></div><div><small>Amount</small><b>${fmt(data.unallocated.reduce((a,b)=>a+b.allocated,0))}</b></div></div><div class="petty-lot-body"><table><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Unallocated</th></tr></thead><tbody>${data.unallocated.map(a=>`<tr><td>${a.date}</td><td>${a.reference}</td><td>${a.description}</td><td>${a.account}</td><td>${fmt(a.allocated)}</td></tr>`).join('')}</tbody></table></div></div>`}
    box.innerHTML=html;
  };

  // Refresh petty report whenever pages/data render, without changing other modules.
  const v9RenderAll=renderAll;
  renderAll=function(){v9RenderAll();renderPettyCash()};
  renderAccounting();renderReports();renderPettyCash();
})();
