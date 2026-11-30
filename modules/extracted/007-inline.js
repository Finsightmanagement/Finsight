
/* === V10 final render overrides: requested fixes only === */
(function(){
  const $q=(s)=>document.querySelector(s), $$q=(s)=>[...document.querySelectorAll(s)];
  const money=(n)=>typeof fmt==="function"?fmt(Number(n||0)):Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  const nval=v=>Number(v||0);
  const inRange=(d,f,t)=>(!f||d>=f)&&(!t||d<=t);

  // ---- Chart of Accounts quick statement ----
  function accountStatementData(accountId){
    const rows=[];
    const acc=(state.accounts||[]).find(a=>a.id===accountId);
    if(!acc)return {acc:null,rows,totalIn:0,totalOut:0,balance:0};
    const isBank=acc.type==="Asset" && acc.sub==="Bank";
    const isCash=acc.type==="Asset" && (acc.sub==="Cash" || /petty cash/i.test(acc.name));

    (state.receipts||[]).filter(r=>r.accountId===accountId).forEach(r=>{
      const sale=(state.sales||[]).find(s=>s.id===r.saleId);
      rows.push({date:r.date,type:"Sales Receipt",ref:sale?.paymentType||"",memo:r.memo||"",debit:nval(r.amount),credit:0});
    });
    (state.cheques||[]).filter(c=>c.bankId===accountId).forEach(c=>{
      rows.push({date:c.date,type:"Cheque",ref:c.chequeNo||c.payee||"",memo:c.memo||"",debit:0,credit:nval(c.total)});
    });
    (state.billPayments||[]).filter(p=>p.bankId===accountId).forEach(p=>{
      const bill=(state.bills||[]).find(b=>b.id===p.billId);
      rows.push({date:p.date,type:"Bill Payment",ref:bill?.invoice||"",memo:bill?.supplier||"",debit:0,credit:nval(p.amount)});
    });
    // Income accounts: posted sales
    if(acc.type==="Income"){
      (state.sales||[]).filter(s=>s.incomeId===accountId).forEach(s=>rows.push({date:s.date,type:"Sale",ref:s.paymentType||"",memo:s.memo||"",debit:0,credit:nval(s.amount)}));
    }
    // Expense / COGS accounts from bills/cheques
    if(acc.type==="Expense" || acc.type==="Cost of Sales"){
      (state.bills||[]).forEach(b=>(b.lines||[]).filter(l=>l.accountId===accountId).forEach(l=>rows.push({date:b.date,type:"Supplier Bill",ref:b.invoice||"",memo:b.supplier||l.desc||"",debit:nval(l.net ?? l.gross ?? nval(l.qty)*nval(l.rate)),credit:0})));
      (state.cheques||[]).forEach(c=>(c.lines||[]).filter(l=>l.accountId===accountId).forEach(l=>rows.push({date:c.date,type:"Cheque Expense",ref:c.chequeNo||"",memo:l.desc||c.payee||"",debit:nval(l.net ?? l.gross ?? nval(l.qty)*nval(l.rate)),credit:0})));
    }
    // Accounts Payable: bills & bill payments
    if(acc.sub==="Accounts Payable" || /accounts payable/i.test(acc.name)){
      (state.bills||[]).forEach(b=>rows.push({date:b.date,type:"Supplier Bill",ref:b.invoice||"",memo:b.supplier||"",debit:0,credit:nval(b.total)}));
      (state.billPayments||[]).forEach(p=>{const b=(state.bills||[]).find(x=>x.id===p.billId);rows.push({date:p.date,type:"Bill Payment",ref:b?.invoice||"",memo:b?.supplier||"",debit:nval(p.amount),credit:0})});
    }

    rows.sort((a,b)=>(a.date||"").localeCompare(b.date||""));
    let bal=0,totalIn=0,totalOut=0;
    rows.forEach(r=>{
      if(acc.type==="Liability" || acc.type==="Income"){bal += r.credit-r.debit}else{bal += r.debit-r.credit}
      r.balance=bal; totalIn+=r.debit; totalOut+=r.credit;
    });
    return {acc,rows,totalIn,totalOut,balance:bal};
  }

  // ---- Petty cash is linked by account name/subtype ----
  function pettyAccount(){
    return (state.accounts||[]).find(a=>a.active && (/^petty cash$/i.test((a.name||"").trim()) || /petty cash/i.test(a.name||""))) ||
           (state.accounts||[]).find(a=>a.active && a.type==="Asset" && a.sub==="Cash");
  }
  window.getPettyCashLinkedAccount=pettyAccount;

  function renderPettyCashConsumption(){
    const page=$q("#petty") || $q("#pettyCash") || $q('[data-page="petty"]')?.closest("section");
    if(!page)return;
    const acc=pettyAccount();
    // Find likely body container; preserve navigation/section only.
    const target=page.querySelector("#pettyContent") || page.querySelector(".content-card") || page.querySelector(".section-body") || page;
    const tx=[];
    if(acc){
      // Replenishments = every genuine inflow posted INTO the Petty Cash account.
      // 1) Legacy sales/receipt inflows.
      (state.receipts||[]).filter(r=>r.accountId===acc.id).forEach(r=>tx.push({date:r.date,kind:"replenishment",amount:nval(r.amount),ref:r.memo||"Replenishment"}));

      // 2) Write Cheque used as a Petty Cash replenishment:
      //    source bank/cash is c.bankId and a cheque line points to the Petty Cash asset account.
      (state.cheques||[]).forEach(c=>{
        if(c.bankId===acc.id)return; // this is an expense paid FROM petty cash, handled below
        const amount=(c.lines||[]).filter(l=>l.accountId===acc.id).reduce((s,l)=>s+nval(l.gross ?? (nval(l.qty)*nval(l.rate))),0);
        if(amount>0)tx.push({date:c.date,kind:"replenishment",amount,ref:c.no||c.chequeNo||c.payee||c.memo||"Cheque Replenishment"});
      });

      // 3) Finance > Fund Transfer into Petty Cash.
      (state.fundTransfers||[]).filter(x=>x.toId===acc.id).forEach(x=>tx.push({date:x.date,kind:"replenishment",amount:nval(x.amount),ref:x.reference||x.memo||"Fund Transfer"}));

      // 4) Finance > Fund Deposit directly into Petty Cash, if used.
      (state.fundDeposits||[]).filter(x=>x.toId===acc.id).forEach(x=>tx.push({date:x.date,kind:"replenishment",amount:nval(x.amount),ref:x.reference||x.memo||"Fund Deposit"}));

      // Expenses paid directly FROM Petty Cash.
      (state.cheques||[]).filter(c=>c.bankId===acc.id).forEach(c=>tx.push({date:c.date,kind:"expense",amount:nval(c.total),ref:c.no||c.chequeNo||c.payee||c.memo||"Expense"}));
      (state.billPayments||[]).filter(p=>p.bankId===acc.id).forEach(p=>{const b=(state.bills||[]).find(x=>x.id===p.billId);tx.push({date:p.date,kind:"expense",amount:nval(p.amount),ref:b?.supplier||b?.invoice||"Bill Payment"})});
    }
    tx.sort((a,b)=>(a.date||"").localeCompare(b.date||"") || (a.kind==="replenishment"?-1:1));
    const pots=[]; let seq=0;
    tx.filter(x=>x.kind==="replenishment").forEach(x=>pots.push({id:++seq,date:x.date,amount:x.amount,remaining:x.amount,lines:[],ref:x.ref}));
    const expenses=tx.filter(x=>x.kind==="expense");
    for(const e of expenses){
      let remain=e.amount;
      for(const p of pots){
        if(remain<=0)break;
        if(p.remaining<=0)continue;
        const used=Math.min(p.remaining,remain);
        p.lines.push({date:e.date,ref:e.ref,amount:used,sourceAmount:e.amount});
        p.remaining-=used; remain-=used;
      }
      if(remain>0){
        pots.push({id:++seq,date:e.date,amount:0,remaining:-remain,lines:[{date:e.date,ref:e.ref,amount:remain,sourceAmount:e.amount,unfunded:true}],ref:"Unfunded / before replenishment"});
      }
    }
    const totalRep=pots.filter(p=>p.amount>0).reduce((a,p)=>a+p.amount,0);
    const totalUsed=pots.reduce((a,p)=>a+p.lines.reduce((x,l)=>x+l.amount,0),0);
    const content=`<h2>Petty Cash Report</h2>
      <button type="button" class="btn primary no-print" id="downloadPettyPdfBtn" style="margin:8px 0 12px">Export Petty Cash PDF</button>
      <div class="muted">Linked account: <b>${acc?acc.name:"No Petty Cash account found"}</b></div>
      <div class="statement-summary">
        <div class="card"><div class="muted">Total Replenished</div><b>${money(totalRep)}</b></div>
        <div class="card"><div class="muted">Total Consumed</div><b>${money(totalUsed)}</b></div>
        <div class="card"><div class="muted">Current Balance</div><b>${money(totalRep-totalUsed)}</b></div>
      </div>
      ${pots.length?pots.map(p=>`<div class="card petty-replenishment-card">
        <div class="petty-replenishment-summary">
          <div class="petty-replenishment-main">
            <b>Replenishment ${p.id}</b>
            <div class="muted">${p.date||""} · ${p.ref||""}</div>
          </div>
          <div class="petty-replenishment-stat">
            <span>Amount Replenished</span>
            <b>${money(p.amount)}</b>
          </div>
          <div class="petty-replenishment-stat">
            <span>Amount Remaining</span>
            <b>${money(Math.max(0,p.remaining))}</b>
          </div>
        </div>
        <div class="petty-replenishment-table">
          <table>
            <thead><tr><th>Date</th><th>Expense</th><th>Allocated to this Replenishment</th></tr></thead>
            <tbody>${p.lines.length?p.lines.map(l=>`<tr><td>${l.date||""}</td><td>${l.ref||""}</td><td>${money(l.amount)}</td></tr>`).join(""):`<tr><td colspan="3"><div class="empty-state">No consumption yet.</div></td></tr>`}</tbody>
          </table>
        </div>
      </div>`).join(""):`<div class="empty-state">No Petty Cash replenishments have been posted to ${acc?acc.name:"the Petty Cash account"} yet. Replenishments can come from a Fund Transfer, Fund Deposit, receipt, or a cheque line posted into Petty Cash.</div>`}`;
    // Replace only if this is actual petty cash page content and avoid destroying nav wrappers
    if(target===page){
      // preserve page attributes, replace inner content
      target.innerHTML=content;
    } else target.innerHTML=content;
  }

  // ---- Cash Flow & Balance Sheet reports ----
  function cashFlowData(from,to){
    let moneyIn=0,moneyOut=0,rows=[];
    (state.receipts||[]).filter(r=>inRange(r.date,from,to)).forEach(r=>{moneyIn+=nval(r.amount);rows.push({label:"Sales receipts",amount:nval(r.amount),dir:"in"})});
    (state.cheques||[]).filter(c=>inRange(c.date,from,to)).forEach(c=>{moneyOut+=nval(c.total);rows.push({label:"Cheques / direct payments",amount:nval(c.total),dir:"out"})});
    (state.billPayments||[]).filter(p=>inRange(p.date,from,to)).forEach(p=>{moneyOut+=nval(p.amount);rows.push({label:"Supplier bill payments",amount:nval(p.amount),dir:"out"})});
    return {moneyIn,moneyOut,net:moneyIn-moneyOut,rows};
  }
  function balanceSheet(asAt){
    const assets=[], liabilities=[];
    (state.accounts||[]).filter(a=>a.active&&a.type==="Asset"&&(a.sub==="Bank"||a.sub==="Cash"||/petty cash/i.test(a.name||""))).forEach(a=>{
      const d=accountStatementData(a.id); assets.push({name:a.name,amount:d.balance});
    });
    const sales=(state.sales||[]).filter(s=>!asAt||s.date<=asAt).reduce((a,b)=>a+nval(b.amount),0);
    const rec=(state.receipts||[]).filter(r=>!asAt||r.date<=asAt).reduce((a,b)=>a+nval(b.amount),0);
    if(Math.abs(sales-rec)>.005)assets.push({name:"Sales Receivable",amount:sales-rec});
    const closings=(state.stock?.closing||[]).filter(x=>!asAt||(x.date||"")<=asAt);
    const latestByItem={}; closings.forEach(x=>{if(!latestByItem[x.item] || (x.date||"")>=(latestByItem[x.item].date||""))latestByItem[x.item]=x});
    const inv=Object.values(latestByItem).reduce((a,x)=>a+nval(x.qty)*nval(x.unitCost),0); if(inv)assets.push({name:"Inventory",amount:inv});
    const bills=(state.bills||[]).filter(b=>!asAt||b.date<=asAt).reduce((a,b)=>a+nval(b.total),0);
    const pays=(state.billPayments||[]).filter(p=>!asAt||p.date<=asAt).reduce((a,b)=>a+nval(b.amount),0);
    if(Math.abs(bills-pays)>.005)liabilities.push({name:"Accounts Payable",amount:bills-pays});
    const totalAssets=assets.reduce((a,b)=>a+nval(b.amount),0),totalLiabilities=liabilities.reduce((a,b)=>a+nval(b.amount),0);
    const equity=totalAssets-totalLiabilities;
    return {assets,liabilities,totalAssets,totalLiabilities,equity};
  }

  // ---- clean Excel export ----
  function currentReportPanel(){
    return $q(".report-panel:not(.hidden)") || $q("#reportDaily") || $q("#reportPl");
  }
  function exportCurrentReportExcel(){
    const panel=currentReportPanel(); if(!panel)return alert("Open a report first.");
    const title=(panel.querySelector("h1,h2,h3")?.textContent||"FinSight Report").trim();
    const rows=[];
    panel.querySelectorAll("table").forEach((table,ti)=>{
      if(ti>0) rows.push([]);
      [...table.rows].forEach(tr=>rows.push([...tr.cells].map(td=>td.innerText.trim())));
    });
    const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    let sheet=`<html><head><meta charset="UTF-8"></head><body><table border="1" cellspacing="0" cellpadding="6"><tr><th colspan="20" style="font-size:16pt;text-align:left">${esc(title)}</th></tr>`;
    rows.forEach(r=>{sheet+="<tr>"+r.map((c,i)=>`<${i===0?"td":"td"}>${esc(c)}</td>`).join("")+"</tr>"});
    sheet+="</table>\n\n

</body></html>";
    const blob=new Blob([sheet],{type:"application/vnd.ms-excel;charset=utf-8"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=title.replace(/[^a-z0-9]+/gi,"_")+".xls";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500);
  }
  window.exportCurrentReportExcel=exportCurrentReportExcel;

  function patchReportButtons(){
    const candidates=$$q("#reports button, [data-page='reports'] button, .report-actions button");
    candidates.forEach(b=>{
      if(/csv/i.test(b.textContent)){b.textContent="Download Excel";b.onclick=exportCurrentReportExcel;}
    });
    // If no Excel button exists, add it beside print/pdf button
    const reports=$q("#reports") || $q('[data-section="reports"]') || $q('[data-page-section="reports"]');
    if(reports && ![...reports.querySelectorAll("button")].some(b=>/excel/i.test(b.textContent))){
      const printBtn=[...reports.querySelectorAll("button")].find(b=>/pdf|print/i.test(b.textContent));
      if(printBtn){const b=document.createElement("button");b.className=printBtn.className||"btn";b.textContent="Download Excel";b.onclick=exportCurrentReportExcel;printBtn.insertAdjacentElement("afterend",b);}
    }
  }

  function finalRefresh(){
    renderPettyCashConsumption();
    patchReportButtons();
  }

  // Re-run after existing renderers complete
  const oldRenderAll=window.renderAll;
  if(typeof oldRenderAll==="function"){
    window.renderAll=function(){const r=oldRenderAll.apply(this,arguments);setTimeout(finalRefresh,0);return r;}
  }
  document.addEventListener("click",e=>{
    if(e.target.closest(".report-tab") || /accounting|reports|petty/i.test(e.target.textContent||""))setTimeout(finalRefresh,20);
  });
  setTimeout(finalRefresh,50);
})();
