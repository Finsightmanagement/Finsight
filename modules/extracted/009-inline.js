
/* V12.1 — ONLY Cash Flow, Balance Sheet, Petty Cash cleanup */
(function(){
  const q=s=>document.querySelector(s);
  const n=v=>Number(v||0);
  const money=v=>typeof fmt==="function" ? fmt(n(v)) : n(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  const inRange=(d,f,t)=>(!f||d>=f)&&(!t||d<=t);

  function accountById(id){ return (state.accounts||[]).find(a=>a.id===id); }

  function cfClass(account){
    if(!account) return "Operating";
    // Classification is controlled by account Type/Sub-Type, not manual user selection.
    if(account.type==="Asset"){
      if(account.sub==="Fixed Asset") return "Investing";
      return "Operating";
    }
    if(account.type==="Liability"){
      if(account.sub==="Long-term Liability") return "Financing";
      return "Operating";
    }
    if(account.type==="Equity") return account.sub==="Retained Earnings" ? "Operating" : "Financing";
    return "Operating";
  }

  function cashFlowStatementData(from,to){
    const operating={inflows:{},outflows:{}};
    const investing={inflows:{},outflows:{}};
    const financing={inflows:{},outflows:{}};
    const groups={Operating:operating,Investing:investing,Financing:financing};

    const add=(section,dir,label,amount)=>{
      amount=n(amount);
      if(!amount) return;
      groups[section][dir][label]=(groups[section][dir][label]||0)+amount;
    };

    // Customer receipts = Operating inflow
    (state.receipts||[]).filter(r=>inRange(r.date,from,to)).forEach(r=>{
      add("Operating","inflows","Cash receipts from customers",r.amount);
    });

    // Supplier bill payments: classify based on bill lines
    (state.billPayments||[]).filter(p=>inRange(p.date,from,to)).forEach(p=>{
      const bill=(state.bills||[]).find(b=>b.id===p.billId);
      const lines=bill?.lines||[];
      const basis=lines.reduce((a,l)=>a+n(l.gross??l.net??(n(l.qty)*n(l.rate))),0);

      if(!lines.length || !basis){
        add("Operating","outflows","Cash paid to suppliers",p.amount);
        return;
      }

      lines.forEach(l=>{
        const lineValue=n(l.gross??l.net??(n(l.qty)*n(l.rate)));
        const allocated=n(p.amount)*(lineValue/basis);
        if(l.group==="Purchase Item"){
          add("Operating","outflows","Cash paid for inventory / food purchases",allocated);
        } else {
          const acc=accountById(l.accountId);
          const section=cfClass(acc);
          const label=section==="Operating"
            ? `Operating expense — ${acc?.name||l.desc||"Expense"}`
            : `${section} payment — ${acc?.name||l.desc||"Transaction"}`;
          add(section,"outflows",label,allocated);
        }
      });
    });

    // Direct cheque transactions
    (state.cheques||[]).filter(c=>inRange(c.date,from,to)).forEach(c=>{
      const lines=c.lines||[];
      if(!lines.length){
        add("Operating","outflows","Other operating cash payments",c.total);
        return;
      }
      lines.forEach(l=>{
        const acc=accountById(l.accountId);
        const section=cfClass(acc);
        const value=n(l.gross??l.net??(n(l.qty)*n(l.rate)));
        let label;
        if(section==="Operating") label=`Operating expense — ${acc?.name||l.desc||"Expense"}`;
        else if(section==="Investing") label=`Purchase / disposal of ${acc?.name||l.desc||"non-current asset"}`;
        else label=`Financing transaction — ${acc?.name||l.desc||"financing"}`;
        add(section,"outflows",label,value);
      });
    });

    const total=(s,dir)=>Object.values(s[dir]).reduce((a,b)=>a+n(b),0);
    const opIn=total(operating,"inflows"), opOut=total(operating,"outflows");
    const invIn=total(investing,"inflows"), invOut=total(investing,"outflows");
    const finIn=total(financing,"inflows"), finOut=total(financing,"outflows");

    // Opening / closing cash based on bank and cash accounts where account statement data exists.
    function cashBalanceAt(date){
      let total=0;
      (state.accounts||[]).filter(a=>a.active && a.type==="Asset" && (a.sub==="Bank"||a.sub==="Cash"||/petty cash/i.test(a.name||""))).forEach(a=>{
        let bal=0;
        (state.receipts||[]).filter(r=>r.accountId===a.id && (!date||r.date<date)).forEach(r=>bal+=n(r.amount));
        (state.cheques||[]).filter(c=>c.bankId===a.id && (!date||c.date<date)).forEach(c=>bal-=n(c.total));
        (state.billPayments||[]).filter(p=>p.bankId===a.id && (!date||p.date<date)).forEach(p=>bal-=n(p.amount));
        total+=bal;
      });
      return total;
    }

    const opening=from ? cashBalanceAt(from) : 0;
    const net=(opIn-opOut)+(invIn-invOut)+(finIn-finOut);
    const closing=opening+net;

    return {
      operating,investing,financing,
      opIn,opOut,opNet:opIn-opOut,
      invIn,invOut,invNet:invIn-invOut,
      finIn,finOut,finNet:finIn-finOut,
      opening,net,closing
    };
  }

  function rows(obj,negative=false){
    const entries=Object.entries(obj);
    if(!entries.length) return `<tr><td class="muted">None posted</td><td>${money(0)}</td></tr>`;
    return entries.map(([k,v])=>`<tr><td>${k}</td><td>${negative?"("+money(v)+")":money(v)}</td></tr>`).join("");
  }

  function renderCashFlowOnly(){
    const box=q("#reportCashFlow"); if(!box) return;
    const f=q("#reportFrom")?.value||"", t=q("#reportTo")?.value||"";
    const d=cashFlowStatementData(f,t);

    box.innerHTML=`<div class="report-card">
      ${typeof reportHeader==="function"?reportHeader("CASH FLOW STATEMENT",f,t):"<h2>Cash Flow Statement</h2>"}
      <table class="cashflow-statement">
        <thead><tr><th>Item</th><th>Amount</th></tr></thead>
        <tbody>
          <tr class="section-heading"><td colspan="2">Cash Flows from Operating Activities</td></tr>
          ${rows(d.operating.inflows)}
          ${rows(d.operating.outflows,true)}
          <tr class="subtotal"><td>Net Cash from Operating Activities</td><td>${money(d.opNet)}</td></tr>

          <tr class="section-heading"><td colspan="2">Cash Flows from Investing Activities</td></tr>
          ${rows(d.investing.inflows)}
          ${rows(d.investing.outflows,true)}
          <tr class="subtotal"><td>Net Cash from Investing Activities</td><td>${money(d.invNet)}</td></tr>

          <tr class="section-heading"><td colspan="2">Cash Flows from Financing Activities</td></tr>
          ${rows(d.financing.inflows)}
          ${rows(d.financing.outflows,true)}
          <tr class="subtotal"><td>Net Cash from Financing Activities</td><td>${money(d.finNet)}</td></tr>

          <tr class="grand"><td>Net Increase / (Decrease) in Cash and Cash Equivalents</td><td>${money(d.net)}</td></tr>
          <tr><td>Opening Cash and Cash Equivalents</td><td>${money(d.opening)}</td></tr>
          <tr class="grand"><td>Closing Cash and Cash Equivalents</td><td>${money(d.closing)}</td></tr>
        </tbody>
      </table>
    </div>`;
  }

  function lineBalanceForAccount(acc,asAt){
    let bal=0;
    // Direct postings to account through cheque/bill lines
    (state.cheques||[]).filter(c=>!asAt||c.date<=asAt).forEach(c=>(c.lines||[]).filter(l=>l.accountId===acc.id).forEach(l=>{
      const val=n(l.gross??l.net??(n(l.qty)*n(l.rate)));
      if(acc.type==="Asset") bal+=val;
      else if(acc.type==="Liability") bal+=val;
      else if(acc.type==="Equity") bal+=val;
    }));
    (state.bills||[]).filter(b=>!asAt||b.date<=asAt).forEach(b=>(b.lines||[]).filter(l=>l.accountId===acc.id).forEach(l=>{
      const val=n(l.gross??l.net??(n(l.qty)*n(l.rate)));
      bal+=val;
    }));
    return bal;
  }

  function balanceSheetClassified(asAt){
    const currentAssets=[], nonCurrentAssets=[], currentLiabilities=[], nonCurrentLiabilities=[], equity=[];

    // Cash and bank
    (state.accounts||[]).filter(a=>a.active && a.type==="Asset" && (a.sub==="Bank"||a.sub==="Cash"||/petty cash/i.test(a.name||""))).forEach(a=>{
      let bal=0;
      (state.receipts||[]).filter(r=>r.accountId===a.id && (!asAt||r.date<=asAt)).forEach(r=>bal+=n(r.amount));
      (state.cheques||[]).filter(c=>c.bankId===a.id && (!asAt||c.date<=asAt)).forEach(c=>bal-=n(c.total));
      (state.billPayments||[]).filter(p=>p.bankId===a.id && (!asAt||p.date<=asAt)).forEach(p=>bal-=n(p.amount));
      currentAssets.push({name:a.name,amount:bal});
    });

    // Receivables
    const sales=(state.sales||[]).filter(s=>!asAt||s.date<=asAt).reduce((a,b)=>a+n(b.amount),0);
    const receipts=(state.receipts||[]).filter(r=>!asAt||r.date<=asAt).reduce((a,b)=>a+n(b.amount),0);
    if(Math.abs(sales-receipts)>.005) currentAssets.push({name:"Accounts Receivable / Sales Receivable",amount:sales-receipts});

    // Inventory
    const closings=(state.stock?.closing||[]).filter(x=>!asAt||(x.date||"")<=asAt);
    const last={};
    closings.forEach(x=>{ if(!last[x.item] || (x.date||"")>=(last[x.item].date||"")) last[x.item]=x; });
    const inventory=Object.values(last).reduce((a,x)=>a+n(x.qty)*n(x.unitCost),0);
    if(Math.abs(inventory)>.005) currentAssets.push({name:"Inventory",amount:inventory});

    // Other asset accounts by subtype
    (state.accounts||[]).filter(a=>a.active && a.type==="Asset" && !["Bank","Cash"].includes(a.sub) && !/petty cash/i.test(a.name||"")).forEach(a=>{
      if(a.sub==="Inventory" || /receivable/i.test(a.name||"")) return;
      const amount=lineBalanceForAccount(a,asAt);
      const item={name:a.name,amount};
      if(a.sub==="Fixed Asset" || a.sub==="Other Asset") nonCurrentAssets.push(item);
      else currentAssets.push(item);
    });

    // Accounts payable
    const bills=(state.bills||[]).filter(b=>!asAt||b.date<=asAt).reduce((a,b)=>a+n(b.total),0);
    const pays=(state.billPayments||[]).filter(p=>!asAt||p.date<=asAt).reduce((a,b)=>a+n(b.amount),0);
    if(Math.abs(bills-pays)>.005) currentLiabilities.push({name:"Accounts Payable",amount:bills-pays});

    // Other liabilities
    (state.accounts||[]).filter(a=>a.active && a.type==="Liability" && !/accounts payable/i.test(a.name||"") && a.sub!=="Accounts Payable").forEach(a=>{
      const amount=lineBalanceForAccount(a,asAt);
      const item={name:a.name,amount};
      if(a.sub==="Long-term Liability") nonCurrentLiabilities.push(item);
      else currentLiabilities.push(item);
    });

    // Equity accounts, if any. If no posted balance engine exists, retained earnings balances the statement.
    (state.accounts||[]).filter(a=>a.active && a.type==="Equity").forEach(a=>{
      const amount=lineBalanceForAccount(a,asAt);
      if(Math.abs(amount)>.005) equity.push({name:a.name,amount});
    });

    const sum=x=>x.reduce((a,b)=>a+n(b.amount),0);
    const totalCurrentAssets=sum(currentAssets), totalNonCurrentAssets=sum(nonCurrentAssets);
    const totalAssets=totalCurrentAssets+totalNonCurrentAssets;
    const totalCurrentLiabilities=sum(currentLiabilities), totalNonCurrentLiabilities=sum(nonCurrentLiabilities);
    const totalLiabilities=totalCurrentLiabilities+totalNonCurrentLiabilities;
    const postedEquity=sum(equity);
    const retained=totalAssets-totalLiabilities-postedEquity;
    if(Math.abs(retained)>.005 || !equity.length) equity.push({name:"Retained Earnings / Accumulated Profit",amount:retained});
    const totalEquity=sum(equity);

    return {
      currentAssets,nonCurrentAssets,currentLiabilities,nonCurrentLiabilities,equity,
      totalCurrentAssets,totalNonCurrentAssets,totalAssets,
      totalCurrentLiabilities,totalNonCurrentLiabilities,totalLiabilities,totalEquity
    };
  }

  function groupRows(items,emptyText){
    return items.length
      ? items.map(x=>`<tr><td>${x.name}</td><td>${money(x.amount)}</td></tr>`).join("")
      : `<tr><td class="muted">${emptyText}</td><td>${money(0)}</td></tr>`;
  }

  function renderBalanceOnly(){
    const box=q("#reportBalance"); if(!box) return;
    const t=q("#reportTo")?.value||"";
    const d=balanceSheetClassified(t);

    box.innerHTML=`<div class="report-card">
      ${typeof reportHeader==="function"?reportHeader("BALANCE SHEET","",t):"<h2>Balance Sheet</h2>"}
      <table class="balance-vertical">
        <thead><tr><th>Item</th><th>Amount</th></tr></thead>
        <tbody>
          <tr class="section-heading"><td colspan="2">Assets</td></tr>

          <tr class="section-heading"><td colspan="2">Current Assets</td></tr>
          ${groupRows(d.currentAssets,"No current assets posted")}
          <tr class="subtotal"><td>Total Current Assets</td><td>${money(d.totalCurrentAssets)}</td></tr>

          <tr class="section-heading"><td colspan="2">Non-Current Assets</td></tr>
          ${groupRows(d.nonCurrentAssets,"No non-current assets posted")}
          <tr class="subtotal"><td>Total Non-Current Assets</td><td>${money(d.totalNonCurrentAssets)}</td></tr>

          <tr class="grand"><td>Total Assets</td><td>${money(d.totalAssets)}</td></tr>

          <tr class="section-heading"><td colspan="2">Liabilities</td></tr>

          <tr class="section-heading"><td colspan="2">Current Liabilities</td></tr>
          ${groupRows(d.currentLiabilities,"No current liabilities posted")}
          <tr class="subtotal"><td>Total Current Liabilities</td><td>${money(d.totalCurrentLiabilities)}</td></tr>

          <tr class="section-heading"><td colspan="2">Non-Current Liabilities</td></tr>
          ${groupRows(d.nonCurrentLiabilities,"No non-current liabilities posted")}
          <tr class="subtotal"><td>Total Non-Current Liabilities</td><td>${money(d.totalNonCurrentLiabilities)}</td></tr>

          <tr class="grand"><td>Total Liabilities</td><td>${money(d.totalLiabilities)}</td></tr>

          <tr class="section-heading"><td colspan="2">Equity</td></tr>
          ${groupRows(d.equity,"No equity posted")}
          <tr class="subtotal"><td>Total Equity</td><td>${money(d.totalEquity)}</td></tr>

          <tr class="grand"><td>Total Liabilities & Equity</td><td>${money(d.totalLiabilities+d.totalEquity)}</td></tr>
        </tbody>
      </table>
    </div>`;
  }

  function cleanPettyOnly(){
    const page=q("#petty")||q("#pettyCash");
    if(!page) return;
    const headings=[...page.querySelectorAll("h1,h2,h3")].filter(h=>/petty cash report/i.test(h.textContent||""));
    headings.slice(1).forEach(h=>h.remove());
    page.querySelectorAll("table").forEach(t=>{
      const wrap=t.closest(".card")||t.parentElement;
      if(wrap) wrap.classList.add("petty-report-v12");
    });
  }

  function applyOnlyRequested(){
    renderCashFlowOnly();
    renderBalanceOnly();
    cleanPettyOnly();
  }

  document.addEventListener("click",e=>{
    if(e.target.closest(".report-tab") || /petty cash report/i.test(e.target.textContent||"")){
      setTimeout(applyOnlyRequested,40);
    }
  });
  ["reportFrom","reportTo"].forEach(id=>q("#"+id)?.addEventListener("change",()=>setTimeout(applyOnlyRequested,20)));
  setTimeout(applyOnlyRequested,100);
})();
