
(function(){
'use strict';

const q=(sel,root=document)=>root.querySelector(sel);
const qa=(sel,root=document)=>[...root.querySelectorAll(sel)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

function cloud(){
  return {sb:window.finsightSupabase,cid:window.finsightOnline?.companyId};
}
async function reload(){
  if(typeof window.finsightReloadCloudState==='function'){
    await window.finsightReloadCloudState();
  }
}
function roleCanManage(){
  const r=String(window.finsightOnline?.role||window.finsightOnline?.profile?.role||'').toLowerCase();
  return ['owner','admin','accountant'].includes(r);
}
function normalized(v){return String(v??'').trim().toLowerCase()}

/* -------------------- PAYMENT TYPES / CATEGORIES -------------------- */
async function openCloudMaster(kind){
  const {sb,cid}=cloud();
  if(!sb||!cid)return toast('FinSight cloud connection is not ready.');
  if(!roleCanManage())return toast('Your role cannot manage company master data.');

  const cfg=kind==='payment'
    ? {table:'payment_types',title:'Payment Types',singular:'Payment Type',
       description:'Payment methods used when posting restaurant sales, e.g. Cash, M-Pesa, Card.'}
    : {table:'sales_categories',title:'Sales Categories',singular:'Sales Category',
       description:'Menu sales groupings used for reporting, e.g. Burgers, Pizza, Shakes.'};

  openModal(cfg.title,cfg.description,
    `<div class="inline-add">
       <input class="input" id="cloudMasterName" placeholder="Add ${esc(cfg.singular)}">
       <button class="btn primary" id="cloudMasterAdd" type="button">Add</button>
     </div>
     <div class="manage-list" id="cloudMasterList" style="margin-top:14px"></div>`);

  async function fetchRows(){
    const {data,error}=await sb.from(cfg.table)
      .select('id,name,is_active')
      .eq('company_id',cid)
      .order('name',{ascending:true});
    if(error)throw error;
    return data||[];
  }

  async function draw(){
    const box=q('#cloudMasterList');
    if(!box)return;
    box.innerHTML='<div class="empty-state">Loading…</div>';
    try{
      const rows=await fetchRows();
      box.innerHTML=rows.length?rows.map(row=>`
        <div class="manage-row">
          <span>${esc(row.name)} ${row.is_active===false?'<span class="badge amber">Inactive</span>':''}</span>
          <button type="button" class="mini-btn ${row.is_active===false?'':'danger'} cloudMasterToggle"
            data-id="${esc(row.id)}" data-active="${row.is_active!==false}">
            ${row.is_active===false?'Reactivate':'Deactivate'}
          </button>
        </div>`).join(''):'<div class="empty-state">No entries yet.</div>';

      qa('.cloudMasterToggle').forEach(btn=>btn.onclick=async()=>{
        const active=btn.dataset.active==='true';
        btn.disabled=true;
        try{
          const {error}=await sb.from(cfg.table)
            .update({is_active:!active})
            .eq('company_id',cid).eq('id',btn.dataset.id);
          if(error)throw error;
          await reload();
          await draw();
          toast(active?`${cfg.singular} deactivated`:`${cfg.singular} reactivated`);
        }catch(e){
          toast(e?.message||`Unable to update ${cfg.singular.toLowerCase()}.`);
        }finally{btn.disabled=false}
      });
    }catch(e){
      box.innerHTML=`<div class="empty-state">${esc(e?.message||'Unable to load entries.')}</div>`;
    }
  }

  q('#cloudMasterAdd').onclick=async()=>{
    const input=q('#cloudMasterName'),name=input.value.trim();
    if(!name)return toast(`Enter a ${cfg.singular.toLowerCase()}.`);
    const btn=q('#cloudMasterAdd');
    btn.disabled=true;btn.textContent='Adding…';
    try{
      const rows=await fetchRows();
      const same=rows.find(x=>normalized(x.name)===normalized(name));
      if(same){
        if(same.is_active===false){
          const {error}=await sb.from(cfg.table)
            .update({is_active:true})
            .eq('company_id',cid).eq('id',same.id);
          if(error)throw error;
          toast(`${same.name} reactivated`);
        }else{
          return toast(`${same.name} already exists.`);
        }
      }else{
        const {error}=await sb.from(cfg.table)
          .insert({company_id:cid,name,is_active:true});
        if(error)throw error;
        toast(`${name} added`);
      }
      input.value='';
      await reload();
      await draw();
    }catch(e){
      toast(e?.message||`Unable to add ${cfg.singular.toLowerCase()}.`);
    }finally{
      btn.disabled=false;btn.textContent='Add';
    }
  };
  await draw();
}

/* -------------------- CHART OF ACCOUNTS -------------------- */
const subtypeMap={
  Asset:['Bank','Cash','Inventory','Accounts Receivable','Current Asset','Fixed Asset','Other Current Asset','Other Asset'],
  Liability:['Accounts Payable','Current Liability','Long-term Liability','Tax Payable','Other Liability'],
  Equity:["Owner's Equity",'Retained Earnings','Other Equity'],
  Income:['Sales','Other Income'],
  'Cost of Sales':['Food Cost','COGS','Direct Cost','Packaging'],
  Expense:['Operating Expense','Administrative Expense','Selling Expense','Finance Cost','Other Expense']
};
function defaultCashFlow(type,sub){
  if(type==='Asset'){
    if(['Bank','Cash'].includes(sub))return 'Cash / N/A';
    if(sub==='Fixed Asset')return 'Investing';
    return 'Operating';
  }
  if(type==='Liability')return sub==='Long-term Liability'?'Financing':'Operating';
  if(type==='Equity')return 'Financing';
  return 'Operating';
}
function subtypeOptions(type,current=''){
  const vals=subtypeMap[type]||['Other'];
  if(current && !vals.includes(current))vals.unshift(current);
  return vals.map(x=>`<option value="${esc(x)}" ${x===current?'selected':''}>${esc(x)}</option>`).join('');
}
async function saveCloudAccount(existing=null){
  const {sb,cid}=cloud();
  if(!sb||!cid)return toast('FinSight cloud connection is not ready.');
  if(!roleCanManage())return toast('Your role cannot manage the Chart of Accounts.');

  const a=existing||{name:'',type:'Expense',sub:'Operating Expense',cashflow:'Operating',active:true};

  openModal(existing?'Edit Account':'Add Account',
    'Chart of Accounts changes are saved directly to Supabase.',
    `<div class="form-grid">
       <div class="field full"><label>Account Name</label><input class="input" id="cloudAccName" value="${esc(a.name)}"></div>
       <div class="field"><label>Type</label>
         <select class="input" id="cloudAccType">
           ${['Asset','Liability','Equity','Income','Cost of Sales','Expense'].map(x=>`<option ${x===a.type?'selected':''}>${x}</option>`).join('')}
         </select>
       </div>
       <div class="field"><label>Sub-Type</label><select class="input" id="cloudAccSub">${subtypeOptions(a.type,a.sub)}</select></div>
       <div class="field"><label>Parent Account (Optional)</label><select class="input" id="cloudAccParent"><option value="">— No Parent —</option></select></div>
       <div class="field"><label>Cash Flow</label>
         <select class="input" id="cloudAccCF">
           ${['Operating','Investing','Financing','Cash / N/A'].map(x=>`<option ${x===a.cashflow?'selected':''}>${x}</option>`).join('')}
         </select>
       </div>
       <div class="field"><label>Status</label>
         <select class="input" id="cloudAccActive">
           <option value="true" ${a.active!==false?'selected':''}>Active</option>
           <option value="false" ${a.active===false?'selected':''}>Inactive</option>
         </select>
       </div>
     </div>
     <div class="modal-actions"><button class="btn primary" id="cloudAccSave" type="button">${existing?'Save Changes':'Add Account'}</button></div>`);

  const typeEl=q('#cloudAccType'),subEl=q('#cloudAccSub'),cfEl=q('#cloudAccCF'),parentEl=q('#cloudAccParent');
  const refreshParents=()=>{
    const descendants=new Set();
    let pending=existing?.id?[existing.id]:[];
    while(pending.length){
      const id=pending.shift();
      if(descendants.has(id))continue;
      descendants.add(id);
      pending.push(...(state.accounts||[]).filter(a=>a.parentId===id).map(a=>a.id));
    }
    const options=(state.accounts||[]).filter(x=>x.active!==false&&x.type===typeEl.value&&!descendants.has(x.id))
      .sort((a,b)=>a.name.localeCompare(b.name));
    parentEl.innerHTML='<option value="">— No Parent —</option>'+options.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
    if(options.some(x=>x.id===a.parentId))parentEl.value=a.parentId;
  };
  refreshParents();
  typeEl.onchange=()=>{
    subEl.innerHTML=subtypeOptions(typeEl.value,'');
    cfEl.value=defaultCashFlow(typeEl.value,subEl.value);
    refreshParents();
  };
  subEl.onchange=()=>{cfEl.value=defaultCashFlow(typeEl.value,subEl.value)};

  q('#cloudAccSave').onclick=async()=>{
    const name=q('#cloudAccName').value.trim();
    const type=typeEl.value,sub=subEl.value,cf=cfEl.value,is_active=q('#cloudAccActive').value==='true';
    if(!name)return toast('Account name is required.');

    const btn=q('#cloudAccSave');
    btn.disabled=true;btn.textContent='Saving…';
    try{
      const duplicate=(state.accounts||[]).find(x=>x.id!==existing?.id && normalized(x.name)===normalized(name));
      if(duplicate)throw new Error('An account with that name already exists.');

      const parent_account_id=parentEl.value||null;
      if(parent_account_id && !(state.accounts||[]).some(x=>x.id===parent_account_id&&x.type===type))throw new Error('Select a parent account of the same type.');
      const row={company_id:cid,name,account_type:type,sub_type:sub,cash_flow_class:cf,is_active,parent_account_id};
      const result=existing
        ? await sb.from('accounts').update(row).eq('company_id',cid).eq('id',existing.id)
        : await sb.from('accounts').insert(row);
      if(result.error)throw result.error;

      closeModal();
      await reload();
      toast(existing?'Account updated':'Account added');
    }catch(e){
      toast(e?.message||'Unable to save account.');
      btn.disabled=false;btn.textContent=existing?'Save Changes':'Add Account';
    }
  };
}

async function deactivateAccount(id){
  const {sb,cid}=cloud();
  if(!sb||!cid)return;
  const acc=(state.accounts||[]).find(x=>x.id===id);
  if(!acc)return;
  if(!confirm(`Deactivate "${acc.name}"? Existing transactions will remain unchanged.`))return;

  const {error}=await sb.from('accounts')
    .update({is_active:false})
    .eq('company_id',cid).eq('id',id);
  if(error)return toast(error.message||'Unable to deactivate account.');
  await reload();
  toast('Account deactivated');
}

// Bank/Chart of Accounts balances: read posted ledger journals, company-scoped.
let fsCoaBalanceRun=0;
let fsDashBankRun=0;
let fsLedgerCache={companyId:null,stamp:0,totals:null,pending:null};
async function fsLedgerTotals(cid){
  const now=Date.now();
  if(fsLedgerCache.companyId===cid){
    if(fsLedgerCache.pending)return fsLedgerCache.pending;
    if(fsLedgerCache.totals && now-fsLedgerCache.stamp<4000)return fsLedgerCache.totals;
  }else fsLedgerCache={companyId:cid,stamp:0,totals:null,pending:null};
  const pending=(async()=>{
    const sb=window.finsightSupabase;
    const totals=new Map();
    for(let offset=0;;offset+=750){
      const {data,error}=await sb.from('journal_lines').select('id,account_id,debit,credit')
        .eq('company_id',cid).order('id',{ascending:true}).range(offset,offset+749);
      if(error)throw error;
      for(const l of data||[]){
        const id=String(l.account_id);
        const t=totals.get(id)||{dr:0,cr:0};
        t.dr+=Number(l.debit||0);t.cr+=Number(l.credit||0);totals.set(id,t);
      }
      if(!data||data.length<750)break;
    }
    if(fsLedgerCache.companyId===cid){fsLedgerCache.totals=totals;fsLedgerCache.stamp=Date.now();}
    return totals;
  })();
  fsLedgerCache.pending=pending;
  try{return await pending;}
  finally{if(fsLedgerCache.companyId===cid&&fsLedgerCache.pending===pending)fsLedgerCache.pending=null;}
}
async function fsLoadCoaBalances(){
  const run=++fsCoaBalanceRun;
  const cid=window.finsightOnline?.companyId;
  if(!window.finsightSupabase||!cid)return;
  const cells=[...document.querySelectorAll('#coaTable [data-fs-coa-balance]')];
  if(!cells.length)return;
  cells.forEach(n=>n.textContent='Loading…');
  try{
    const totals=await fsLedgerTotals(cid);
    if(run!==fsCoaBalanceRun||window.finsightOnline?.companyId!==cid)return;
    const accountMap=new Map((state.accounts||[]).map(a=>[String(a.id),a]));
    for(const node of document.querySelectorAll('#coaTable [data-fs-coa-balance]')){
      const id=String(node.dataset.fsCoaBalance),a=accountMap.get(id);
      if(!a)continue;
      const t=totals.get(id)||{dr:0,cr:0};
      const balance=['Liability','Equity','Income'].includes(a.type)?t.cr-t.dr:t.dr-t.cr;
      node.textContent=balance.toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
      node.title='Ledger balance from posted journal lines: debit '+t.dr.toFixed(2)+' / credit '+t.cr.toFixed(2);
    }
  }catch(error){
    if(run!==fsCoaBalanceRun)return;
    document.querySelectorAll('#coaTable [data-fs-coa-balance]').forEach(n=>{n.textContent='Unavailable';n.title=error.message||String(error)});
    console.error('[FinSight COA balances]',error);
  }
}
window.fsRefreshDashboardBankGL=async function(){
  const run=++fsDashBankRun,cid=window.finsightOnline?.companyId;
  const nodes=[...document.querySelectorAll('#bankCards [data-fs-bank-ledger]')];
  if(!window.finsightSupabase||!cid||!nodes.length)return;
  try{
    const totals=await fsLedgerTotals(cid);
    if(run!==fsDashBankRun||window.finsightOnline?.companyId!==cid)return;
    for(const node of document.querySelectorAll('#bankCards [data-fs-bank-ledger]')){
      const t=totals.get(String(node.dataset.fsBankLedger))||{dr:0,cr:0};
      node.textContent='KSh '+(t.dr-t.cr).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
    }
  }catch(err){
    if(run!==fsDashBankRun)return;
    for(const node of document.querySelectorAll('#bankCards [data-fs-bank-ledger]'))node.textContent='Unavailable';
    console.error('[FinSight Dashboard bank GL]',err);
  }
};
// Account statement is a read-only view of the same company-scoped posted journals.
let fsCoaStatementData=[];
let fsCoaStatementTitle='';
const fsCoaAmount=n=>Number(n||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
const fsCoaCsvField=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
function fsCoaCloseStatement(){document.getElementById('fsCoaStatementOverlay')?.remove();}
function fsCoaStatementModal(){
  let overlay=document.getElementById('fsCoaStatementOverlay');
  if(overlay)return overlay;
  overlay=document.createElement('div');overlay.id='fsCoaStatementOverlay';
  overlay.style.cssText='position:fixed;inset:0;z-index:12000;background:rgba(15,23,42,.63);display:flex;align-items:center;justify-content:center;padding:12px';
  overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-label="Account Statement" style="background:var(--card,#fff);color:var(--text,#172033);border-radius:18px;max-width:1550px;width:100%;max-height:94vh;overflow:auto;padding:24px;box-shadow:0 24px 70px #0003">
   <div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><h2 id="fsCoaStatementHeading" style="margin:0">Account Statement</h2><button type="button" id="fsCoaStatementClose" class="mini-btn">Close</button></div>
   <div style="display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin:16px 0"><label>From <input id="fsCoaStatementFrom" type="date" style="display:block;margin-top:5px"></label><label>To <input id="fsCoaStatementTo" type="date" style="display:block;margin-top:5px"></label><button id="fsCoaStatementRefresh" class="mini-btn" type="button">Apply</button><button id="fsCoaStatementExport" class="mini-btn" type="button">Export CSV</button></div>
   <div id="fsCoaStatementResult" aria-live="polite">Loading…</div>
  </section>`;
  // Close only using the Close button.
  overlay.querySelector('#fsCoaStatementClose').onclick=fsCoaCloseStatement;
  overlay.querySelector('#fsCoaStatementExport').onclick=()=>{
    if(!fsCoaStatementData.length)return;
    const csv=fsCoaStatementData.map(row=>row.map(fsCoaCsvField).join(',')).join('\r\n');
    const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download='Account_Statement_'+fsCoaStatementTitle.replace(/[^a-z0-9_-]/gi,'_')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  document.body.appendChild(overlay);
  return overlay;
}
let fsCoaStatementRequest=0;
async function fsCoaOpenStatement(accountId){
  const a=(state.accounts||[]).find(x=>String(x.id)===String(accountId));
  if(!a)return;
  const overlay=fsCoaStatementModal();
  overlay.dataset.accountId=String(accountId);
  overlay.querySelector('#fsCoaStatementHeading').textContent='Account Statement — '+a.name;
  // A blank From date includes the entire posted journal history.
  const to=overlay.querySelector('#fsCoaStatementTo');if(!to.value)to.value=new Date().toISOString().slice(0,10);
  overlay.querySelector('#fsCoaStatementRefresh').onclick=()=>fsCoaLoadStatement(String(accountId));
  await fsCoaLoadStatement(String(accountId));
}
async function fsCoaLoadStatement(accountId){
  const request=++fsCoaStatementRequest;
  const overlay=document.getElementById('fsCoaStatementOverlay');if(!overlay)return;
  const out=overlay.querySelector('#fsCoaStatementResult');
  const from=overlay.querySelector('#fsCoaStatementFrom').value;
  const to=overlay.querySelector('#fsCoaStatementTo').value;
  if(from&&to&&from>to){out.textContent='From date must not be after To date.';return;}
  const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
  const a=(state.accounts||[]).find(x=>String(x.id)===accountId);
  if(!sb||!cid||!a){out.textContent='Select a company and try again.';return;}
  out.textContent='Loading posted journal transactions…';fsCoaStatementData=[];
  try{
    // Load only the selected account's journal lines, never the entire company's journals.
    const movements=[];
    for(let offset=0;;offset+=750){
      const {data,error}=await sb.from('journal_lines')
        .select('id,journal_entry_id,account_id,debit,credit,description')
        .eq('company_id',cid).eq('account_id',accountId)
        .order('id',{ascending:true}).range(offset,offset+749);
      if(error)throw error;
      movements.push(...(data||[]));
      if(!data||data.length<750)break;
    }
    const movementIds=[...new Set(movements.map(l=>String(l.journal_entry_id)))];
    const entries=[];
    for(let offset=0;offset<movementIds.length;offset+=100){
      const {data,error}=await sb.from('journal_entries')
        .select('id,entry_date,created_at,reference,memo,source_type,status')
        .eq('company_id',cid).in('id',movementIds.slice(offset,offset+100));
      if(error)throw error;
      entries.push(...(data||[]));
    }
    // Manual voids stay in the audit ledger, but neither the original nor its
    // compensating reversal belongs in the ordinary working account statement.
    // Scope every lookup to the selected company to prevent cross-company reads.
    const hiddenVoidedIds=new Set();
    for(let offset=0;;offset+=750){
      const {data,error}=await sb.from('fs_manual_journal_voids')
        .select('journal_entry_id,reversal_entry_id')
        .eq('company_id',cid)
        .order('id',{ascending:true}).range(offset,offset+749);
      if(error)throw error;
      for(const record of data||[]){
        hiddenVoidedIds.add(String(record.journal_entry_id));
        hiddenVoidedIds.add(String(record.reversal_entry_id));
      }
      if(!data||data.length<750)break;
    }
    for(let offset=0;;offset+=750){
      const {data,error}=await sb.from('fs_banking_voids')
        .select('journal_entry_id,reversal_entry_id').eq('company_id',cid)
        .order('id',{ascending:true}).range(offset,offset+749);
      if(error)throw error;
      for(const record of data||[]){
        hiddenVoidedIds.add(String(record.journal_entry_id));
        hiddenVoidedIds.add(String(record.reversal_entry_id));
      }
      if(!data||data.length<750)break;
    }
    const entryMap=new Map(entries
      .filter(e=>e.status==='Posted'&&!hiddenVoidedIds.has(String(e.id)))
      .map(e=>[String(e.id),e]));
    // Fetch the other journal lines for the same entries to show the actual double-entry account(s).
    // Batch by journal ID and company, so an account statement never reads another company's entries.
    const relatedByJournal=new Map();
    for(let offset=0;offset<movementIds.length;offset+=100){
      const {data,error}=await sb.from('journal_lines').select('journal_entry_id,account_id,debit,credit')
        .eq('company_id',cid).in('journal_entry_id',movementIds.slice(offset,offset+100));
      if(error)throw error;
      for(const line of (data||[])){
        const key=String(line.journal_entry_id);
        if(!relatedByJournal.has(key))relatedByJournal.set(key,[]);
        relatedByJournal.get(key).push(line);
      }
    }
    if(request!==fsCoaStatementRequest||window.finsightOnline?.companyId!==cid||!document.getElementById('fsCoaStatementOverlay'))return;
    const accountNames=new Map((state.accounts||[]).map(acc=>[String(acc.id),acc.name]));
    const counterpartNames=line=>{
      const other=(relatedByJournal.get(String(line.journal_entry_id))||[])
        .filter(x=>String(x.account_id)!==String(accountId));
      const names=[...new Set(other.map(x=>accountNames.get(String(x.account_id))||'Account '+String(x.account_id).slice(0,8)))];
      return names.length?names.join(', '):'—';
    };
    movements.sort((x,y)=>{
      const e1=entryMap.get(String(x.journal_entry_id)),e2=entryMap.get(String(y.journal_entry_id));
      return String(e1?.entry_date||'').localeCompare(String(e2?.entry_date||''))||String(e1?.created_at||'').localeCompare(String(e2?.created_at||''))||String(x.journal_entry_id).localeCompare(String(y.journal_entry_id));
    });
    const creditNormal=['Liability','Equity','Income'].includes(a.type);
    let opening=0,deb=0,cred=0,balance=0;
    for(const l of movements){
      const e=entryMap.get(String(l.journal_entry_id));
      if(e&&from&&e.entry_date<from)opening+=(creditNormal?-1:1)*(Number(l.debit||0)-Number(l.credit||0));
    }
    balance=opening;
    let rows='';
    fsCoaStatementTitle=a.name;
    fsCoaStatementData=[['Date','Reference','Description','Corresponding Account','Debit','Credit','Running Balance'],['','Opening Balance','','', '', '',opening.toFixed(2)]];
    for(const l of movements){
      const e=entryMap.get(String(l.journal_entry_id));
      if(!e||(from&&e.entry_date<from)||(to&&e.entry_date>to))continue;
      const d=Number(l.debit||0),c=Number(l.credit||0);deb+=d;cred+=c;
      balance+=(creditNormal?-1:1)*(d-c);
      const ref=e.reference||e.journal_no||e.id.slice(0,8);
      const desc=l.description||e.memo||e.description||e.source_type||e.entry_type||'Journal Entry';
      const counterpart=counterpartNames(l);
      fsCoaStatementData.push([e.entry_date,ref,desc,counterpart,d.toFixed(2),c.toFixed(2),balance.toFixed(2)]);
      rows+=`<tr data-fs-journal-id="${esc(e.id)}" tabindex="0" style="cursor:pointer" title="Double-click to view transaction"><td>${esc(e.entry_date||'')}</td><td>${esc(ref)}</td><td>${esc(desc)}</td><td>${esc(counterpart)}</td><td style="text-align:right">${fsCoaAmount(d)}</td><td style="text-align:right">${fsCoaAmount(c)}</td><td style="text-align:right">${fsCoaAmount(balance)}</td></tr>`;
    }
    fsCoaStatementData.push(['','Period Totals','','',deb.toFixed(2),cred.toFixed(2),balance.toFixed(2)]);
    const tableStyle='width:100%;border-collapse:collapse;min-width:870px;font-variant-numeric:tabular-nums';
    out.innerHTML=`<div class="statement-summary" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:18px">
      <div class="card" style="padding:15px"><div class="muted">Opening Balance</div><b>KSh ${fsCoaAmount(opening)}</b></div>
      <div class="card" style="padding:15px"><div class="muted">Total Debit / In</div><b>KSh ${fsCoaAmount(deb)}</b></div>
      <div class="card" style="padding:15px"><div class="muted">Total Credit / Out</div><b>KSh ${fsCoaAmount(cred)}</b></div>
      <div class="card" style="padding:15px"><div class="muted">Closing Balance</div><b>KSh ${fsCoaAmount(balance)}</b></div>
    </div>
       <div style="overflow-x:auto"><table style="${tableStyle}"><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Corresponding Account</th><th>Debit</th><th>Credit</th><th>Running Balance</th></tr></thead><tbody><tr><td></td><td><b>Opening Balance</b></td><td></td><td></td><td></td><td></td><td style="text-align:right"><b>${fsCoaAmount(opening)}</b></td></tr>${rows||'<tr><td colspan="7">No posted transactions in selected period.</td></tr>'}<tr><td colspan="4"><b>Period Totals / Closing Balance</b></td><td style="text-align:right"><b>${fsCoaAmount(deb)}</b></td><td style="text-align:right"><b>${fsCoaAmount(cred)}</b></td><td style="text-align:right"><b>${fsCoaAmount(balance)}</b></td></tr></tbody></table></div>`;
  }catch(error){if(request!==fsCoaStatementRequest)return;out.textContent='Unable to load account statement: '+(error.message||String(error));console.error('[FinSight account statement]',error);}
}
function renderCloudCoaActions(){
  const tbody=q('#coaTable');
  if(!tbody)return;
  tbody.innerHTML=(state.accounts||[]).map(a=>`
    <tr>
      <td style="padding-left:${a.parentId?'28px':'12px'}"><b>${esc(a.name)}</b>${a.parentId?'<small style="display:block;opacity:.65">Under '+esc((state.accounts||[]).find(x=>x.id===a.parentId)?.name||'Parent account')+'</small>':''}</td>
      <td>${esc(a.type)}</td>
      <td>${esc(a.sub)}</td>
      <td>${esc(a.cashflow)}</td>
      <td style="text-align:right;font-variant-numeric:tabular-nums"><span data-fs-coa-balance="${esc(a.id)}">Loading…</span></td>
      <td><span class="badge ${a.active===false?'amber':'green'}">${a.active===false?'Inactive':'Active'}</span></td>
      <td><div class="account-actions">
        <button class="mini-btn fsCoaViewStatement" data-id="${esc(a.id)}" type="button">Statement</button>
        <button class="mini-btn cloudEditAccount" data-id="${esc(a.id)}" type="button">Edit</button>
        ${a.active===false?'':`<button class="mini-btn danger cloudDeactivateAccount" data-id="${esc(a.id)}" type="button">Deactivate</button>`}
      </div></td>
    </tr>`).join('');

  qa('.fsCoaViewStatement').forEach(b=>b.onclick=()=>fsCoaOpenStatement(b.dataset.id));
  qa('.cloudEditAccount').forEach(b=>b.onclick=()=>{
    const a=(state.accounts||[]).find(x=>x.id===b.dataset.id);
    if(a)saveCloudAccount(a);
  });
  qa('.cloudDeactivateAccount').forEach(b=>b.onclick=()=>deactivateAccount(b.dataset.id));
  fsLoadCoaBalances();
}

/* -------- BLOCK LEGACY LOCAL EDIT/DELETE ON POSTED TRANSACTIONS -------- */
document.addEventListener('click',e=>{
  const target=e.target.closest('.editSale,.deleteSale,.editReceipt,.deleteReceipt');
  if(!target || !window.finsightOnline?.companyId)return;
  e.preventDefault();
  e.stopImmediatePropagation();
  toast('Posted online transactions cannot be edited or deleted locally. Use a controlled reversal/void workflow.');
},true);

/* -------------------- CSV SAFETY -------------------- */
function disableLocalCsvImports(){ /* enabled by V18.5.3 */ }
/* V18.5.3: cloud CSV upload handler installed below. */

/* -------------------- BIND / REBIND -------------------- */
function bindProductionControls(){
  const p=q('#managePaymentTypesBtn');
  if(p)p.onclick=()=>openCloudMaster('payment');

  const c=q('#manageCategoriesBtn');
  if(c)c.onclick=()=>openCloudMaster('category');

  const add=q('#addAccountBtn');
  if(add)add.onclick=()=>saveCloudAccount(null);

  renderCloudCoaActions();
  /* CSV imports enabled by V18.5.3 cloud importer. */
}

/* Wrap Accounting renderer so old code cannot restore local edit/delete handlers. */
const previousAccounting=window.renderAccounting;
if(typeof previousAccounting==='function' && !previousAccounting.__productionWrapped){
  const wrapped=function(){
    const out=previousAccounting.apply(this,arguments);
    renderCloudCoaActions();
    return out;
  };
  wrapped.__productionWrapped=true;
  window.renderAccounting=wrapped;
}

document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(bindProductionControls,20));
document.addEventListener('DOMContentLoaded',()=>setTimeout(bindProductionControls,50));
setTimeout(bindProductionControls,800);
setTimeout(bindProductionControls,1800);

})();
