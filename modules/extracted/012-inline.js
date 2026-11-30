
/* V12.20.6 — ONLY Fund Transfer + Fund Deposit under Finance */
(function(){
  const q=s=>document.querySelector(s), qq=s=>[...document.querySelectorAll(s)], n=v=>Number(v||0);
  state.fundTransfers=state.fundTransfers||[];
  state.fundDeposits=state.fundDeposits||[];

  const acct=id=>(state.accounts||[]).find(a=>a.id===id);
  const bankAccounts=()=> (state.accounts||[]).filter(a=>a.active!==false&&a.type==='Asset'&&a.sub==='Bank');
  const sourceAccounts=()=> (state.accounts||[]).filter(a=>a.active!==false && !(a.type==='Asset'&&(a.sub==='Bank'||a.sub==='Cash')));
  const opts=arr=>arr.map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  const cf=a=> typeof automaticCashFlow==='function' ? automaticCashFlow(a?.type,a?.sub) : (a?.cashflow||'Operating');

  function renderFundTransfer(){
    const tb=q('#fundTransferTable'); if(!tb)return;
    const rows=[...(state.fundTransfers||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    tb.innerHTML=rows.length?rows.map(x=>`<tr><td>${x.date||''}</td><td>${acct(x.fromId)?.name||'—'}</td><td>${acct(x.toId)?.name||'—'}</td><td>${x.reference||'—'}</td><td>${x.memo||''}</td><td><b>${fmt(x.amount)}</b></td><td><button class="mini-btn danger deleteFundTransfer" data-id="${x.id}">Delete</button></td></tr>`).join(''):`<tr><td colspan="7"><div class="empty-state">No fund transfers posted yet.</div></td></tr>`;
    qq('.deleteFundTransfer').forEach(b=>b.onclick=()=>{if(!confirm('Delete this fund transfer?'))return;state.fundTransfers=state.fundTransfers.filter(x=>x.id!==b.dataset.id);save();renderFundTransfer();toast('Fund transfer deleted')});
  }

  function renderFundDeposit(){
    const tb=q('#fundDepositTable'); if(!tb)return;
    const rows=[...(state.fundDeposits||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    tb.innerHTML=rows.length?rows.map(x=>{const a=acct(x.sourceId);return `<tr><td>${x.date||''}</td><td>${acct(x.toId)?.name||'—'}</td><td>${a?.name||'—'}</td><td>${cf(a)}</td><td>${x.reference||'—'}</td><td>${x.memo||''}</td><td><b>${fmt(x.amount)}</b></td><td><button class="mini-btn danger deleteFundDeposit" data-id="${x.id}">Delete</button></td></tr>`}).join(''):`<tr><td colspan="8"><div class="empty-state">No external fund deposits posted yet.</div></td></tr>`;
    qq('.deleteFundDeposit').forEach(b=>b.onclick=()=>{if(!confirm('Delete this fund deposit?'))return;state.fundDeposits=state.fundDeposits.filter(x=>x.id!==b.dataset.id);save();renderFundDeposit();toast('Fund deposit deleted')});
  }

  q('#newFundTransferBtn').onclick=()=>{
    const bs=bankAccounts(); if(bs.length<2)return toast('Create at least two Bank accounts first');
    openModal('Fund Transfer','Move money from one FinSight bank account to another. This is an internal transfer and is excluded from consolidated Cash Flow.',`<div class="form-grid"><div class="field"><label>Date</label><input id="ftDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Amount</label><input id="ftAmount" class="input" type="number" min="0" step="0.01"></div><div class="field"><label>From Bank</label><select id="ftFrom" class="input">${opts(bs)}</select></div><div class="field"><label>To Bank</label><select id="ftTo" class="input">${opts(bs)}</select></div><div class="field"><label>Reference</label><input id="ftRef" class="input"></div><div class="field"><label>Memo</label><input id="ftMemo" class="input"></div></div><div class="modal-actions"><button class="btn primary" id="saveFundTransfer">Transfer Funds</button></div>`);
    setTimeout(()=>{if(q('#ftTo')&&q('#ftTo').options.length>1)q('#ftTo').selectedIndex=1;q('#saveFundTransfer').onclick=()=>{const fromId=q('#ftFrom').value,toId=q('#ftTo').value,amount=n(q('#ftAmount').value);if(!q('#ftDate').value)return toast('Choose transfer date');if(fromId===toId)return toast('From Bank and To Bank must be different');if(amount<=0)return toast('Enter a valid transfer amount');state.fundTransfers.push({id:uid('FT'),date:q('#ftDate').value,fromId,toId,amount,reference:q('#ftRef').value.trim(),memo:q('#ftMemo').value.trim()});closeModal();save();renderFundTransfer();toast('Fund transfer posted')}},0);
  };

  q('#newFundDepositBtn').onclick=()=>{
    const bs=bankAccounts(), sources=sourceAccounts(); if(!bs.length)return toast('Create a Bank account first');if(!sources.length)return toast('Create a source account first');
    openModal('Fund Deposit','Record funds received from a non-sales source. Choose the source account; FinSight determines Operating, Investing, or Financing automatically.',`<div class="form-grid"><div class="field"><label>Date</label><input id="fdDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Deposit To</label><select id="fdTo" class="input">${opts(bs)}</select></div><div class="field full"><label>Source Account</label><select id="fdSource" class="input">${opts(sources)}</select><div class="small-note" id="fdCF" style="margin-top:6px"></div></div><div class="field"><label>Amount</label><input id="fdAmount" class="input" type="number" min="0" step="0.01"></div><div class="field"><label>Reference</label><input id="fdRef" class="input"></div><div class="field full"><label>Memo</label><input id="fdMemo" class="input"></div></div><div class="modal-actions"><button class="btn primary" id="saveFundDeposit">Deposit Funds</button></div>`);
    setTimeout(()=>{const show=()=>{const a=acct(q('#fdSource').value);q('#fdCF').textContent=`Cash Flow classification: ${cf(a)} · determined automatically from ${a?.type||''} / ${a?.sub||''}`};q('#fdSource').onchange=show;show();q('#saveFundDeposit').onclick=()=>{const amount=n(q('#fdAmount').value),sourceId=q('#fdSource').value,toId=q('#fdTo').value;if(!q('#fdDate').value)return toast('Choose deposit date');if(!sourceId||!toId)return toast('Choose the bank and source account');if(amount<=0)return toast('Enter a valid deposit amount');state.fundDeposits.push({id:uid('FD'),date:q('#fdDate').value,toId,sourceId,amount,reference:q('#fdRef').value.trim(),memo:q('#fdMemo').value.trim()});closeModal();save();renderFundDeposit();toast('Fund deposit posted')};},0);
  };

  // Extend bank balances with the two new Finance transactions.
  const previousAccountBalance=accountBalance;
  accountBalance=function(accountId,asAt='9999-12-31'){
    let b=previousAccountBalance(accountId,asAt);
    (state.fundTransfers||[]).filter(x=>x.date<=asAt).forEach(x=>{if(x.fromId===accountId)b-=n(x.amount);if(x.toId===accountId)b+=n(x.amount)});
    (state.fundDeposits||[]).filter(x=>x.date<=asAt&&x.toId===accountId).forEach(x=>b+=n(x.amount));
    return b;
  };

  // Extend reconciliation transaction detail.
  const previousBankTx=typeof bankTx==='function'?bankTx:null;
  if(previousBankTx){
    bankTx=function(bankId,month){
      const base=previousBankTx(bankId,month),rows=base.rows||[];
      (state.fundTransfers||[]).filter(x=>x.date>=base.start&&x.date<=base.end&&(x.fromId===bankId||x.toId===bankId)).forEach(x=>rows.push({date:x.date,type:'Fund Transfer',ref:x.reference||x.memo||'',in:x.toId===bankId?n(x.amount):0,out:x.fromId===bankId?n(x.amount):0}));
      (state.fundDeposits||[]).filter(x=>x.date>=base.start&&x.date<=base.end&&x.toId===bankId).forEach(x=>rows.push({date:x.date,type:'Fund Deposit',ref:x.reference||acct(x.sourceId)?.name||x.memo||'',in:n(x.amount),out:0}));
      rows.sort((a,b)=>(a.date||'').localeCompare(b.date||''));return {...base,rows};
    };
  }

  // Include external deposits in the final Cash Flow report; internal bank transfers are intentionally excluded.
  function depositCashFlowRows(from,to){
    const groups={Operating:{},Investing:{},Financing:{}};
    (state.fundDeposits||[]).filter(x=>(!from||x.date>=from)&&(!to||x.date<=to)).forEach(x=>{const a=acct(x.sourceId),section=cf(a);if(!groups[section])groups[section]={};const label=`Fund Deposit — ${a?.name||'External Source'}`;groups[section][label]=(groups[section][label]||0)+n(x.amount)});
    return groups;
  }
  document.addEventListener('click',e=>{const nav=e.target.closest('.nav-item');if(nav?.dataset.page==='fund-transfer')setTimeout(renderFundTransfer,0);if(nav?.dataset.page==='fund-deposit')setTimeout(renderFundDeposit,0);if(nav?.dataset.page==='banking')setTimeout(()=>{if(typeof renderBanking==='function')renderBanking()},0);});

  // Patch the visible Reports Cash Flow after its normal renderer runs, adding deposits to the correct section.
  function augmentCashFlowReport(){
    const box=q('#reportCashFlow');if(!box)return;const f=q('#reportFrom')?.value||'',t=q('#reportTo')?.value||'',g=depositCashFlowRows(f,t);
    ['Operating','Investing','Financing'].forEach(section=>{const vals=Object.entries(g[section]||{});if(!vals.length)return;const headings=[...box.querySelectorAll('tr.section-heading')];const h=headings.find(r=>(r.textContent||'').includes(section));if(!h)return;vals.reverse().forEach(([label,amount])=>{const tr=document.createElement('tr');tr.className='fund-deposit-cf';tr.innerHTML=`<td>${label}</td><td>${fmt(amount)}</td>`;h.insertAdjacentElement('afterend',tr)});});
  }
  document.addEventListener('click',e=>{if(e.target.closest('.report-tab[data-report="cashflow"]')){setTimeout(augmentCashFlowReport,20);setTimeout(augmentCashFlowReport,120)}});

  renderFundTransfer();renderFundDeposit();
})();
