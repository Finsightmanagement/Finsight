
/* V12.20.8 - ONLY Petty Cash carry-forward display and petty-only PDF/print */
(function(){
  const q=s=>document.querySelector(s), n=v=>Number(v||0);
  const name=id=>(state.accounts||[]).find(a=>a.id===id)?.name||'—';
  const pcAccount=()=> (state.accounts||[]).find(a=>a.active&&a.type==='Asset'&&a.name.trim().toLowerCase()==='petty cash') || (state.accounts||[]).find(a=>a.active&&a.type==='Asset'&&a.sub==='Cash'&&a.name.toLowerCase().includes('petty'));
  const gross=l=>Number(l?.gross!=null?l.gross:(Number(l?.qty||0)*Number(l?.rate||0)));

  function pettyEventsV8(){
    const pc=pcAccount(); if(!pc)return {pc:null,replenishments:[],expenses:[]};
    const replenishments=[],expenses=[];
    (state.cheques||[]).forEach(c=>{
      if(c.bankId!==pc.id){
        (c.lines||[]).forEach((l,i)=>{const amt=gross(l);if(l.accountId===pc.id&&amt>0)replenishments.push({id:'CHIN-'+c.id+'-'+i,date:c.date,amount:amt,reference:c.no||c.memo||c.payee||'Cheque Replenishment',source:name(c.bankId)});});
      }
      if(c.bankId===pc.id){
        (c.lines||[]).forEach((l,i)=>{const amt=gross(l);if(amt>0)expenses.push({id:'CHOUT-'+c.id+'-'+i,date:c.date,amount:amt,reference:c.no||'—',description:l.desc||c.memo||c.payee||'Petty cash expense',account:name(l.accountId)});});
      }
    });
    (state.billPayments||[]).filter(p=>p.bankId===pc.id).forEach(p=>{const b=(state.bills||[]).find(x=>x.id===p.billId);expenses.push({id:'BP-'+p.id,date:p.date,amount:n(p.amount),reference:p.chequeNo||b?.invoice||'Bill Payment',description:b?.supplier?`Supplier payment — ${b.supplier}`:'Supplier bill payment',account:'Accounts Payable'});});
    (state.fundTransfers||[]).forEach(x=>{
      if(x.toId===pc.id&&n(x.amount)>0)replenishments.push({id:'FTIN-'+x.id,date:x.date,amount:n(x.amount),reference:x.reference||x.memo||'Fund Transfer',source:name(x.fromId)});
      if(x.fromId===pc.id&&n(x.amount)>0)expenses.push({id:'FTOUT-'+x.id,date:x.date,amount:n(x.amount),reference:x.reference||'Fund Transfer',description:x.memo||`Transfer to ${name(x.toId)}`,account:name(x.toId)});
    });
    (state.fundDeposits||[]).filter(x=>x.toId===pc.id&&n(x.amount)>0).forEach(x=>replenishments.push({id:'FD-'+x.id,date:x.date,amount:n(x.amount),reference:x.reference||x.memo||'Fund Deposit',source:name(x.sourceId)}));
    (state.receipts||[]).filter(r=>r.accountId===pc.id&&n(r.amount)>0).forEach(r=>replenishments.push({id:'RC-'+r.id,date:r.date,amount:n(r.amount),reference:r.memo||`${r.paymentType||'Sales'} Collection`,source:r.paymentType||'Sales Collection'}));

    // Phase 2G online petty-cash expenses loaded directly from Supabase.
    // Accept both current DB column names and the normalized aliases used by older builds.
    (state.onlinePettyTransactions||[]).forEach((x,i)=>{
      const pettyId=x.petty_cash_account_id||x.pettyCashAccountId||x.bank_id||x.bankId||'';
      const expenseId=x.expense_account_id||x.expenseAccountId||x.account_id||x.accountId||'';
      const amount=n(x.amount||x.total_amount||x.total);
      const date=x.transaction_date||x.date||'';
      if(pettyId===pc.id && amount>0){
        expenses.push({
          id:'PCX-'+(x.id||i),
          date,
          amount,
          reference:x.reference||'—',
          description:x.memo||x.description||'Petty cash expense',
          account:name(expenseId)
        });
      }
    });

    replenishments.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.id.localeCompare(b.id));
    expenses.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.id.localeCompare(b.id));
    return {pc,replenishments,expenses};
  }

  function allocateV8(){
    const data=pettyEventsV8(),lots=[],unallocated=[];let lotIndex=0;
    const events=[...data.replenishments.map(r=>({...r,eventType:'replenishment'})),...data.expenses.map(e=>({...e,eventType:'expense'}))]
      .sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.eventType===b.eventType?a.id.localeCompare(b.id):(a.eventType==='replenishment'?-1:1)));
    events.forEach(ev=>{
      if(ev.eventType==='replenishment'){lots.push({...ev,index:lots.length+1,remaining:n(ev.amount),allocations:[]});return;}
      let left=n(ev.amount);
      while(left>.00001&&lotIndex<lots.length){
        const lot=lots[lotIndex];if(lot.remaining<=.00001){lotIndex++;continue;}
        const used=Math.min(left,lot.remaining);lot.allocations.push({...ev,allocated:used});lot.remaining-=used;left-=used;if(lot.remaining<=.00001)lotIndex++;
      }
      if(left>.00001)unallocated.push({...ev,allocated:left});
    });
    return {...data,lots,unallocated};
  }

  window.renderPettyCash=function(){
    const data=allocateV8(),box=q('#pettyBatchReport');if(!box)return;
    if(!data.pc){q('#pettyReplenished').textContent=fmt(0);q('#pettyConsumed').textContent=fmt(0);q('#pettyBalance').textContent=fmt(0);q('#pettyOpenLots').textContent='0';box.innerHTML='<div class="empty-state">No active “Petty Cash” asset account was found in the Chart of Accounts.</div>';return;}
    const replenished=data.lots.reduce((a,b)=>a+n(b.amount),0),consumed=data.lots.reduce((a,b)=>a+(n(b.amount)-n(b.remaining)),0)+data.unallocated.reduce((a,b)=>a+n(b.allocated),0),balance=replenished-consumed,open=data.lots.filter(x=>n(x.remaining)>.00001).length;
    q('#pettyReplenished').textContent=fmt(replenished);q('#pettyConsumed').textContent=fmt(consumed);q('#pettyBalance').textContent=fmt(balance);q('#pettyOpenLots').textContent=open;
    if(!data.lots.length){box.innerHTML='<div class="empty-state">No Petty Cash replenishments have been posted yet.</div>';return;}
    let priorRemaining=0;
    const expenseRegister=data.expenses.length?`<div class="petty-expense-register"><div class="petty-expense-register-head"><div><small>Petty Cash Expense Register</small><b>All posted petty cash expenses</b></div><div><small>Total Expenses</small><b>${fmt(data.expenses.reduce((a,b)=>a+n(b.amount),0))}</b></div></div><div class="petty-expense-table-wrap"><table class="petty-expense-table"><thead><tr><th>Expense Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Amount</th></tr></thead><tbody>${[...data.expenses].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.id.localeCompare(a.id)).map(a=>`<tr><td>${a.date||'—'}</td><td>${a.reference||'—'}</td><td>${a.description||'Petty cash expense'}</td><td>${a.account||'—'}</td><td class="amount-cell">${fmt(a.amount)}</td></tr>`).join('')}</tbody></table></div></div>`:'';
    let html=data.lots.map(lot=>{
      const used=n(lot.amount)-n(lot.remaining),carry=priorRemaining,available=carry+n(lot.amount);priorRemaining+=n(lot.remaining);
      const rows=lot.allocations.length?lot.allocations.map(a=>`<tr><td>${a.date}</td><td>${a.reference}</td><td>${a.description}</td><td>${a.account}</td><td>${fmt(a.allocated)}</td></tr>`).join(''):'<tr><td colspan="5"><div class="empty-state">No expenses allocated to this replenishment yet.</div></td></tr>';
      const status=n(lot.remaining)<=.00001?'Fully Consumed':'Open';
      return `<div class="petty-lot"><div class="petty-lot-head"><div><small>Replenishment #${lot.index}</small><b>${lot.date} · ${lot.reference}</b>${lot.source?`<small style="margin-top:3px">From: ${lot.source}</small>`:''}</div><div><span class="petty-status ${status==='Fully Consumed'?'closed':''}">${status}</span></div></div><div class="petty-lot-body"><div class="petty-balance-flow"><div class="flow-box"><small>Balance Brought Forward</small><b>${fmt(carry)}</b></div><div class="flow-box"><small>New Replenishment</small><b>${fmt(lot.amount)}</b></div><div class="flow-box total"><small>Total Available</small><b>${fmt(available)}</b></div><div class="flow-box"><small>Consumed From This Replenishment</small><b>${fmt(used)}</b></div><div class="flow-box total"><small>Total Petty Cash Balance</small><b>${fmt(priorRemaining)}</b></div></div><table><thead><tr><th>Expense Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Amount Charged to This Replenishment</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join('');
    if(data.unallocated.length){html+=`<div class="petty-lot"><div class="petty-lot-head"><div><small>Unallocated Consumption</small><b>Expenses beyond recorded replenishments</b></div><div><small>Amount</small><b>${fmt(data.unallocated.reduce((a,b)=>a+n(b.allocated),0))}</b></div></div><div class="petty-lot-body"><table><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Unallocated</th></tr></thead><tbody>${data.unallocated.map(a=>`<tr><td>${a.date}</td><td>${a.reference}</td><td>${a.description}</td><td>${a.account}</td><td>${fmt(a.allocated)}</td></tr>`).join('')}</tbody></table></div></div>`;}
    if(expenseRegister)html+=expenseRegister;
    box.innerHTML=html;
  };

  document.addEventListener('click',e=>{
    if(e.target.closest('#downloadPettyPdfBtn')){
      e.preventDefault();
      document.body.classList.remove('print-dashboard');
      document.body.classList.add('print-petty');
      window.print();
      setTimeout(()=>document.body.classList.remove('print-petty'),700);
      return;
    }
    if(e.target.closest('[data-page="petty"]'))setTimeout(renderPettyCash,0);
  });
  setTimeout(renderPettyCash,0);
})();
