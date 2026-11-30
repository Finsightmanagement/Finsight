
(function(){
  'use strict';
  const q=s=>document.querySelector(s), n=v=>Number(v||0);
  const accountName=id=>(state.accounts||[]).find(a=>a.id===id)?.name||'—';
  const pettyAccount=()=> (state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&String(a.name||'').trim().toLowerCase()==='petty cash') ||
                         (state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&a.sub==='Cash'&&String(a.name||'').toLowerCase().includes('petty'));
  const gross=l=>Number(l?.gross!=null?l.gross:(Number(l?.qty||0)*Number(l?.rate||0)));

  function collectPettyData(){
    const pc=pettyAccount();
    if(!pc) return {pc:null,replenishments:[],expenses:[]};
    const replenishments=[], expenses=[];

    (state.cheques||[]).forEach(c=>{
      if(c.bankId!==pc.id){
        (c.lines||[]).forEach((l,i)=>{const amt=gross(l);if(l.accountId===pc.id&&amt>0)replenishments.push({id:'CHIN-'+c.id+'-'+i,date:c.date||'',amount:amt,reference:c.no||c.memo||c.payee||'Cheque Replenishment',source:accountName(c.bankId)});});
      }
      if(c.bankId===pc.id){
        (c.lines||[]).forEach((l,i)=>{const amt=gross(l);if(amt>0)expenses.push({id:'CHOUT-'+c.id+'-'+i,date:c.date||'',amount:amt,reference:c.no||'—',description:l.desc||c.memo||c.payee||'Petty cash expense',account:accountName(l.accountId)});});
      }
    });

    (state.billPayments||[]).forEach(p=>{
      const payId=p.accountId||p.bankId||p.paymentAccountId||'';
      if(payId!==pc.id||n(p.amount)<=0)return;
      const b=(state.bills||[]).find(x=>x.id===p.billId);
      expenses.push({id:'BP-'+p.id,date:p.date||'',amount:n(p.amount),reference:p.chequeNo||p.reference||b?.invoice||'Bill Payment',description:b?.supplier?`Supplier payment — ${b.supplier}`:'Supplier bill payment',account:'Accounts Payable'});
    });

    (state.fundTransfers||[]).forEach(x=>{
      if(x.toId===pc.id&&n(x.amount)>0)replenishments.push({id:'FTIN-'+x.id,date:x.date||'',amount:n(x.amount),reference:x.reference||x.memo||'Fund Transfer',source:accountName(x.fromId)});
      if(x.fromId===pc.id&&n(x.amount)>0)expenses.push({id:'FTOUT-'+x.id,date:x.date||'',amount:n(x.amount),reference:x.reference||'Fund Transfer',description:x.memo||`Transfer to ${accountName(x.toId)}`,account:accountName(x.toId)});
    });

    (state.fundDeposits||[]).forEach(x=>{
      if(x.toId===pc.id&&n(x.amount)>0)replenishments.push({id:'FD-'+x.id,date:x.date||'',amount:n(x.amount),reference:x.reference||x.memo||'Fund Deposit',source:accountName(x.sourceId)});
    });

    (state.receipts||[]).forEach(r=>{
      if(r.accountId===pc.id&&n(r.amount)>0)replenishments.push({id:'RC-'+r.id,date:r.date||'',amount:n(r.amount),reference:r.memo||`${r.paymentType||'Sales'} Collection`,source:r.paymentType||'Sales Collection'});
    });

    (state.onlinePettyTransactions||[]).forEach((x,i)=>{
      const pettyId=x.petty_cash_account_id||x.pettyCashAccountId||x.bank_id||x.bankId||'';
      const expenseId=x.expense_account_id||x.expenseAccountId||x.account_id||x.accountId||'';
      const amount=n(x.amount||x.total_amount||x.total);
      if(pettyId!==pc.id||amount<=0)return;
      expenses.push({
        id:'PCX-'+(x.id||i),
        date:x.transaction_date||x.date||'',
        amount,
        reference:x.reference||'—',
        description:x.memo||x.description||'Petty cash expense',
        account:accountName(expenseId)
      });
    });

    replenishments.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.id.localeCompare(b.id));
    expenses.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.id.localeCompare(b.id));
    return {pc,replenishments,expenses};
  }

  function fifoAllocate(){
    const data=collectPettyData();
    const lots=(data.replenishments||[]).map((r,i)=>({...r,index:i+1,remaining:n(r.amount),allocations:[]}));
    const overflow=[];
    let idx=0;
    for(const exp of (data.expenses||[])){
      let left=n(exp.amount);
      while(left>.00001 && idx<lots.length){
        const lot=lots[idx];
        if(lot.remaining<=.00001){idx++;continue;}
        const allocated=Math.min(left,lot.remaining);
        lot.allocations.push({...exp,allocated});
        lot.remaining-=allocated;
        left-=allocated;
        if(lot.remaining<=.00001)idx++;
      }
      if(left>.00001) overflow.push({...exp,allocated:left});
    }
    return {...data,lots,overflow};
  }

  window.renderPettyCash=function(){
    const data=fifoAllocate(), box=q('#pettyBatchReport');
    if(!box)return;
    if(!data.pc){
      q('#pettyReplenished').textContent=fmt(0);q('#pettyConsumed').textContent=fmt(0);q('#pettyBalance').textContent=fmt(0);q('#pettyOpenLots').textContent='0';
      box.innerHTML='<div class="empty-state">No active “Petty Cash” asset account was found in the Chart of Accounts.</div>';return;
    }
    const replenished=data.lots.reduce((a,b)=>a+n(b.amount),0);
    const totalExpenses=(data.expenses||[]).reduce((a,b)=>a+n(b.amount),0);
    const consumed=Math.min(replenished,totalExpenses);
    const balance=replenished-totalExpenses;
    const open=data.lots.filter(x=>n(x.remaining)>.00001).length;
    q('#pettyReplenished').textContent=fmt(replenished);
    q('#pettyConsumed').textContent=fmt(totalExpenses);
    q('#pettyBalance').textContent=fmt(balance);
    q('#pettyOpenLots').textContent=open;

    if(!data.lots.length){
      const rows=(data.expenses||[]).map(a=>`<tr><td>${a.date||'—'}</td><td>${a.reference||'—'}</td><td>${a.description||'Petty cash expense'}</td><td>${a.account||'—'}</td><td>${fmt(a.amount)}</td></tr>`).join('');
      box.innerHTML=`<div class="petty-lot"><div class="petty-lot-head"><div><small>Unallocated Consumption</small><b>No replenishment pots exist yet</b></div></div><div class="petty-lot-body"><table><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Amount</th></tr></thead><tbody>${rows||'<tr><td colspan="5"><div class="empty-state">No petty cash expenses posted yet.</div></td></tr>'}</tbody></table></div></div>`;
      return;
    }

    let runningAvailable=0;
    let html=data.lots.map(lot=>{
      const used=n(lot.amount)-n(lot.remaining);
      const carry=runningAvailable;
      const available=carry+n(lot.amount);
      runningAvailable=available-used;
      const rows=lot.allocations.length
        ? lot.allocations.map(a=>`<tr><td>${a.date||'—'}</td><td>${a.reference||'—'}</td><td>${a.description||'Petty cash expense'}</td><td>${a.account||'—'}</td><td>${fmt(a.allocated)}</td></tr>`).join('')
        : '<tr><td colspan="5"><div class="empty-state">No expenses allocated to this replenishment yet.</div></td></tr>';
      const status=n(lot.remaining)<=.00001?'Fully Consumed':'Open';
      return `<div class="petty-lot"><div class="petty-lot-head"><div><small>Replenishment #${lot.index}</small><b>${lot.date||'—'} · ${lot.reference||'Replenishment'}</b>${lot.source?`<small style="margin-top:3px">From: ${lot.source}</small>`:''}</div><div><span class="petty-status ${status==='Fully Consumed'?'closed':''}">${status}</span></div></div><div class="petty-lot-body"><div class="petty-balance-flow"><div class="flow-box"><small>Balance Brought Forward</small><b>${fmt(carry)}</b></div><div class="flow-box"><small>New Replenishment</small><b>${fmt(lot.amount)}</b></div><div class="flow-box total"><small>Total Available</small><b>${fmt(available)}</b></div><div class="flow-box"><small>Consumed From This Replenishment</small><b>${fmt(used)}</b></div><div class="flow-box total"><small>Balance After This Pot</small><b>${fmt(runningAvailable)}</b></div></div><table><thead><tr><th>Expense Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Amount Charged to This Replenishment</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join('');

    if(data.overflow.length){
      html+=`<div class="petty-lot"><div class="petty-lot-head"><div><small>Unallocated Consumption</small><b>Expenses above available replenishments</b></div><div><small>Amount</small><b>${fmt(data.overflow.reduce((a,b)=>a+n(b.allocated),0))}</b></div></div><div class="petty-lot-body"><table><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Account</th><th>Unallocated</th></tr></thead><tbody>${data.overflow.map(a=>`<tr><td>${a.date||'—'}</td><td>${a.reference||'—'}</td><td>${a.description||'Petty cash expense'}</td><td>${a.account||'—'}</td><td>${fmt(a.allocated)}</td></tr>`).join('')}</tbody></table></div></div>`;
    }
    box.innerHTML=html;
  };

  document.addEventListener('click',e=>{if(e.target.closest('[data-page="petty"]'))setTimeout(()=>window.renderPettyCash(),0);});
  setTimeout(()=>window.renderPettyCash(),0);
})();
