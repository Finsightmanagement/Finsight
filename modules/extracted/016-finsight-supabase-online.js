
(function(){
  'use strict';
  const SUPABASE_URL='https://kwyvytwyhslhmdqtfrkf.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY='sb_publishable_jEMjFFLw8D3DfbCdtD7fGg_cxKK9SbR';
  const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  window.finsightSupabase=sb;
  window.finsightOnline={client:sb,companyId:null,profile:null,phase:'Phase 1'};
  const gate=document.getElementById('onlineAuthGate'), loginBtn=document.getElementById('onlineLoginBtn'), emailEl=document.getElementById('onlineEmail'), passEl=document.getElementById('onlinePassword'), errEl=document.getElementById('onlineLoginError'), statusBar=document.getElementById('onlineStatusBar'), statusDot=document.getElementById('onlineStatusDot'), onlineUser=document.getElementById('onlineUser'), signoutBtn=document.getElementById('onlineSignoutBtn');
  const setStatus=(text,kind='')=>{statusBar.style.display='flex';onlineUser.textContent=text;statusDot.className=kind||''};
  const fail=msg=>{errEl.textContent=msg||'Unable to sign in.';setStatus('Connection issue','bad')};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const prettyRole=r=>String(r||'viewer').replace(/(^|_)([a-z])/g,(_,a,b)=>(a?' ':'')+b.toUpperCase());

  async function loadCompanyUsers(){
    const cid=window.finsightOnline.companyId, access=window.finsightOnline.profile;
    if(!cid||!access||!['owner','admin'].includes(String(access.role||'').toLowerCase()))return;
    const tbody=document.getElementById('companyUsersTable'); if(tbody)tbody.innerHTML='<tr><td colspan="5" class="empty-state">Loading company users…</td></tr>';
    const {data:members,error:mErr}=await sb.from('company_memberships').select('id,user_id,company_id,role,is_active,created_at').eq('company_id',cid).order('created_at',{ascending:true});
    if(mErr){if(tbody)tbody.innerHTML='<tr><td colspan="5" class="empty-state">Unable to load users: '+esc(mErr.message)+'</td></tr>';return}
    const ids=(members||[]).map(x=>x.user_id);
    let profiles=[];
    if(ids.length){
      const {data,error}=await sb.from('profiles').select('id,full_name,role,company_id').in('id',ids);
      if(!error)profiles=data||[];
    }
    const rows=(members||[]).map(m=>({...m,profile:profiles.find(p=>p.id===m.user_id)||{}}));
    window.finsightOnline.companyUsers=rows;
    document.getElementById('usersCount').textContent=rows.length;
    document.getElementById('activeUsersCount').textContent=rows.filter(x=>x.is_active).length;
    document.getElementById('adminUsersCount').textContent=rows.filter(x=>['owner','admin'].includes(x.role)).length;
    document.getElementById('viewerUsersCount').textContent=rows.filter(x=>x.role==='viewer').length;
    if(!tbody)return;
    if(!rows.length){tbody.innerHTML='<tr><td colspan="5" class="empty-state">No company users found.</td></tr>';return}
    tbody.innerHTML=rows.map(u=>{
      const name=u.profile?.full_name||'FinSight User', self=u.user_id===access.id, owner=u.role==='owner';
      const canTouch=!self && (access.role==='owner'||!owner);
      return `<tr>
        <td><b>${esc(name)}</b>${self?'<div class="small-note">You</div>':''}</td>
        <td><span class="small-note">${esc(u.user_id)}</span></td>
        <td><span class="role-pill">${esc(prettyRole(u.role))}</span></td>
        <td><span class="status-pill ${u.is_active?'active':'inactive'}">${u.is_active?'Active':'Inactive'}</span></td>
        <td><div class="user-actions">
          ${canTouch ? `<button class="mini-btn finsight-change-role" data-membership="${esc(u.id)}">Change Role</button>
          <button class="mini-btn ${u.is_active?'danger':''} finsight-toggle-user" data-membership="${esc(u.id)}" data-active="${u.is_active?'1':'0'}">${u.is_active?'Deactivate':'Reactivate'}</button>` : '<span class="small-note">—</span>'}
        </div></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('.finsight-change-role').forEach(b=>b.onclick=()=>openRoleEditor(b.dataset.membership));
    tbody.querySelectorAll('.finsight-toggle-user').forEach(b=>b.onclick=()=>toggleCompanyUser(b.dataset.membership,b.dataset.active==='1'));
  }

  function openInviteUser(defaultRole='viewer'){
    const access=window.finsightOnline.profile;
    const roles=access.role==='owner'?['owner','admin','accountant','manager','viewer','clerk']:['admin','accountant','manager','viewer','clerk'];
    openModal('Invite FinSight User','',
      `<div class="form-grid">
        <div class="field"><label>Full Name</label><input class="input" id="fuInviteName" placeholder="Full name"></div>
        <div class="field"><label>Email</label><input class="input" id="fuInviteEmail" type="email" placeholder="name@example.com"></div>
        <div class="field"><label>Role</label><select class="input" id="fuInviteRole">${roles.map(r=>`<option value="${r}" ${r===defaultRole?'selected':''}>${prettyRole(r)}</option>`).join('')}</select></div>
        
      </div>
      <div id="fuInviteError" role="alert" style="display:none;margin-top:12px;padding:12px;border:1px solid #fecaca;border-radius:10px;background:#fef2f2;color:#991b1b;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere"></div><div class="modal-actions"><button class="btn primary" id="fuSendInviteBtn">Send Invitation</button></div>`);
    document.getElementById('fuSendInviteBtn').onclick=sendFinSightInvite;
  }

  async function sendFinSightInvite(){
    const btn=document.getElementById('fuSendInviteBtn'), email=document.getElementById('fuInviteEmail').value.trim(), full_name=document.getElementById('fuInviteName').value.trim(), role=document.getElementById('fuInviteRole').value;
    if(!email||!full_name){toast('Enter the user name and email.');return}
    const errorBox=document.getElementById('fuInviteError');
    if(errorBox){errorBox.style.display='none';errorBox.textContent='';}
    btn.disabled=true;btn.textContent='Sending…';
    try{
      const {data,error}=await sb.functions.invoke('invite-finsight-user',{body:{email,full_name,company_id:window.finsightOnline.companyId,role}});
      if(error){
        let detail='';
        const response=error.context;
        if(response && typeof response.json==='function'){
          try{
            const body=await response.clone().json();
            detail=body?.error||body?.message||body?.details||JSON.stringify(body);
          }catch(_){try{detail=await response.clone().text()}catch(__){}}
        }
        const status=response?.status ? 'HTTP '+response.status+': ' : '';
        throw new Error(status+(detail||error.message||'Invitation request failed.'));
      }
      if(!data?.success)throw new Error(data?.error||data?.message||'Invitation was not completed.');
      closeModal();toast('Invitation sent to '+email);setTimeout(loadCompanyUsers,500);
    }catch(e){
      console.error('[FinSight Users] Invite failed',e);
      const message=e?.message||'Invitation failed. Check Edge Function logs.';
      if(errorBox){errorBox.textContent=message;errorBox.style.display='block';}
      else toast(message);
    }finally{btn.disabled=false;btn.textContent='Send Invitation'}
  }

  function openRoleEditor(membershipId){
    const access=window.finsightOnline.profile, u=(window.finsightOnline.companyUsers||[]).find(x=>x.id===membershipId); if(!u)return;
    const roles=access.role==='owner'?['owner','admin','accountant','manager','viewer','clerk']:['admin','accountant','manager','viewer','clerk'];
    if(access.role!=='owner'&&u.role==='owner'){toast('Only an Owner can modify another Owner.');return}
    openModal('Change User Role','Role permissions are enforced by database policies.',
      `<div class="form-grid">
        <div class="field full"><label>User</label><input class="input" value="${esc(u.profile?.full_name||u.user_id)}" disabled></div>
        <div class="field"><label>Role</label><select class="input" id="fuEditRole">${roles.map(r=>`<option value="${r}" ${r===u.role?'selected':''}>${prettyRole(r)}</option>`).join('')}</select></div>
      </div>
      <div class="modal-actions"><button class="btn primary" id="fuSaveRoleBtn">Save Role</button></div>`);
    document.getElementById('fuSaveRoleBtn').onclick=()=>saveUserRole(membershipId);
  }

  async function saveUserRole(membershipId){
    const role=document.getElementById('fuEditRole').value, btn=document.getElementById('fuSaveRoleBtn'); btn.disabled=true;
    try{
      const {error}=await sb.from('company_memberships').update({role}).eq('id',membershipId).eq('company_id',window.finsightOnline.companyId);
      if(error)throw error;
      closeModal();toast('User role updated.');await loadCompanyUsers();
    }catch(e){toast(e.message||'Unable to update role.')}finally{btn.disabled=false}
  }

  async function toggleCompanyUser(membershipId,isActive){
    if(!confirm((isActive?'Deactivate':'Reactivate')+' this user?'))return;
    const {error}=await sb.from('company_memberships').update({is_active:!isActive}).eq('id',membershipId).eq('company_id',window.finsightOnline.companyId);
    if(error){toast(error.message||'Unable to update user access.');return}
    toast(isActive?'User access deactivated.':'User access reactivated.');await loadCompanyUsers();
  }

  function setupUsersRoles(access){
    const allowed=['owner','admin'].includes(String(access.role||'').toLowerCase());
    const nav=document.getElementById('usersNavItem'), sec=document.getElementById('usersNavSection'), invite=document.getElementById('inviteFinSightUserBtn');
    if(allowed){nav?.classList.remove('hidden');sec?.classList.remove('hidden');if(invite)invite.onclick=()=>openInviteUser('viewer');loadCompanyUsers();}
    else{nav?.classList.add('hidden');sec?.classList.add('hidden');}
  }
  // Load Sales and Supplier Bill records with company-scoped keyset pagination.
  // Avoid incomplete registers and balances when Supabase returns only one page.
  async function q(table,orderCol=null){
    const pagedFinancialRows=['sales','sale_items','sales_receipts','supplier_bills','supplier_bill_lines','supplier_bill_payments'].includes(table);
    if(!pagedFinancialRows){
      let req=sb.from(table).select('*');if(orderCol)req=req.order(orderCol,{ascending:true});
      const {data,error}=await req;
      if(error)throw new Error('Unable to load '+table+': '+error.message);
      return data||[];
    }
    const all=[];
    let lastId=null, pageSize=200;
    for(;;){
      let page=null;
      // Retry slow pages with fewer records, but never display incomplete financial totals.
      for(let attempt=0;attempt<4;attempt++){
        let req=sb.from(table).select('*').eq('company_id',window.finsightOnline.companyId)
          .order('id',{ascending:true}).limit(pageSize);
        if(lastId!==null)req=req.gt('id',lastId);
        const {data,error}=await req;
        if(!error){page=data||[];break;}
        const msg=String(error.message||error);
        const transient=/statement timeout|57014|timed out|timeout/i.test(msg);
        if(!transient||attempt===3)throw new Error('Unable to load all '+table+' records: '+msg);
        pageSize=Math.max(25,Math.floor(pageSize/2));
      }
      if(!page||page.length===0)break;
      all.push(...page);
      lastId=page[page.length-1].id;
      if(page.length<pageSize)break;
    }
    if(orderCol)all.sort((a,b)=>String(a[orderCol]||'').localeCompare(String(b[orderCol]||'')));
    return all;
  }
  async function loadCloudState(){
    setStatus('Loading cloud data…');
    const {data:{user},error:userErr}=await sb.auth.getUser(); if(userErr||!user)throw userErr||new Error('No signed-in user');
    const {data:profile,error:profileErr}=await sb.from('profiles').select('id,company_id,full_name,role').eq('id',user.id).single(); if(profileErr||!profile)throw profileErr||new Error('FinSight profile not found');
    const {data:memberships,error:membershipErr}=await sb.from('company_memberships').select('company_id,role,is_active').eq('user_id',user.id).eq('is_active',true); if(membershipErr)throw membershipErr;
    const membership=(memberships||[])[0]; if(!membership)throw new Error('No active FinSight company membership found');
    const cid=membership.company_id;
    const {data:company,error:companyErr}=await sb.from('companies').select('id,name').eq('id',cid).single(); if(companyErr||!company)throw companyErr||new Error('FinSight company not found');
    const access={...profile,company_id:cid,role:membership.role,company_name:company.name};
    window.finsightOnline.profile=access;window.finsightOnline.companyId=cid;window.finsightOnline.company=company;window.finsightOnline.role=membership.role;
    // V18.5.11: Clerk sessions never hydrate financial modules, dashboards or stored financial state.
    if(membership.role==='clerk'){
      state=newState();
      const {data:clerkTypes,error:clerkTypesError}=await sb.from('payment_types').select('name,is_active').eq('company_id',cid);
      if(clerkTypesError)throw clerkTypesError;
      state.paymentTypes=(clerkTypes||[]).filter(x=>x.is_active!==false).map(x=>x.name);
      document.body.classList.add('sr-clerk-session');
      setStatus((profile.full_name||user.email||'Clerk')+' · '+company.name+' · Clerk','ok');
      document.dispatchEvent(new CustomEvent('finsight:cloud-state-loaded',{detail:{companyId:cid,role:'clerk'}}));
      if(typeof window.finsightOpenClerkWorkspace==='function')window.finsightOpenClerkWorkspace();
      document.body.classList.remove('online-loading');gate.classList.add('hidden');
      return;
    }
    setupUsersRoles(access);
    const [accounts,paymentTypes,categories,suppliers,stockItems,sales,saleItems,receipts,bills,billLines,billPayments,supplierBankCredits,cheques,chequeLines,transfers,deposits,opening,closing,pettyTx]=await Promise.all([
      q('accounts','name'),q('payment_types','name'),q('sales_categories','name'),q('suppliers','name'),q('stock_items','name'),q('sales','sale_date'),q('sale_items'),q('sales_receipts','receipt_date'),q('supplier_bills','bill_date'),q('supplier_bill_lines'),q('supplier_bill_payments','payment_date'),q('fs_supplier_bank_credits','payment_date'),q('cheques'),q('cheque_lines'),q('fund_transfers'),q('fund_deposits'),q('opening_stock','stock_date'),q('closing_stock','stock_date'),q('petty_cash_transactions','transaction_date')]);
    const mine=rows=>rows.filter(r=>!r.company_id||r.company_id===cid),A=mine(accounts),PT=mine(paymentTypes),CAT=mine(categories),SUP=mine(suppliers),SI=mine(stockItems);
    const ptName=id=>PT.find(x=>x.id===id)?.name||'', catName=id=>CAT.find(x=>x.id===id)?.name||'Uncategorised', supplierName=id=>SUP.find(x=>x.id===id)?.name||'', stockName=id=>SI.find(x=>x.id===id)?.name||'';
    const saleItemsBySale=new Map();
    for(const item of mine(saleItems)){if(!saleItemsBySale.has(item.sale_id))saleItemsBySale.set(item.sale_id,item);}
    const cloudSales=mine(sales).map(s=>{const first=saleItemsBySale.get(s.id)||{};return{id:s.id,date:s.sale_date,paymentType:ptName(s.payment_type_id),incomeId:s.income_account_id,memo:s.memo||'',amount:Number(s.total_amount||0),item:first.item_name||'',category:catName(first.category_id),qty:Number(first.quantity||0)}});
    const saleDateById=new Map(cloudSales.map(s=>[s.id,s.date]));
    state.accounts=A.map(a=>({id:a.id,name:a.name,type:a.account_type,sub:a.sub_type||'',cashflow:a.cash_flow_class||'Operating',parentId:a.parent_account_id||null,active:a.is_active!==false}));
    state.paymentTypes=PT.filter(x=>x.is_active!==false).map(x=>x.name);state.categories=CAT.filter(x=>x.is_active!==false).map(x=>x.name);state.suppliers=SUP.filter(x=>x.is_active!==false).map(x=>x.name);state.stockItems=SI.filter(x=>x.is_active!==false).map(x=>({id:x.id,name:x.name,unit:x.unit||'Unit',track_variance:x.track_variance!==false,is_active:x.is_active!==false}));window.finsightStockItems=state.stockItems;
    state.sales=cloudSales;state.saleItems=mine(saleItems).map(x=>{const saleDate=saleDateById.get(x.sale_id);return{saleId:x.sale_id,date:saleDate||'',item:x.item_name||'',category:catName(x.category_id),qty:Number(x.quantity||0),revenue:Number(x.line_revenue||0)}});
    state.receipts=mine(receipts).map(r=>({id:r.id,saleId:r.sale_id,date:r.receipt_date,salesDate:saleDateById.get(r.sale_id)||'',accountId:r.destination_account_id,amount:Number(r.amount||0),memo:r.memo||'',reference:r.reference||''}));
    const billLinesByBill=new Map(); for(const line of mine(billLines)){if(!billLinesByBill.has(line.bill_id))billLinesByBill.set(line.bill_id,[]);billLinesByBill.get(line.bill_id).push(line)}
    const chequeLinesByCheque=new Map(); for(const line of mine(chequeLines)){if(!chequeLinesByCheque.has(line.cheque_id))chequeLinesByCheque.set(line.cheque_id,[]);chequeLinesByCheque.get(line.cheque_id).push(line)}
    state.bills=mine(bills).map(b=>({id:b.id,date:b.bill_date,createdAt:b.created_at||'',supplier:supplierName(b.supplier_id),invoice:b.invoice_no||'—',due:b.due_date||'',memo:b.memo||'',total:Number(b.total_amount||0),lines:(billLinesByBill.get(b.id)||[]).map(l=>({createdAt:l.created_at||'',group:l.line_type,item:stockName(l.stock_item_id),desc:l.description||'',accountId:l.account_id,qty:Number(l.quantity||0),rate:Number(l.rate||0),vatRate:Number(l.vat_rate||0)/100,net:Number(l.net_amount||0),vat:Number(l.vat_amount||0),gross:Number(l.gross_amount||0)}))}));
    state.billPayments=mine(billPayments).map(p=>({id:p.id,billId:p.bill_id,date:p.payment_date,accountId:p.payment_account_id,amount:Number(p.amount||0),chequeNo:p.reference||'',memo:p.memo||''}));
    state.supplierBankCredits=mine(supplierBankCredits).map(p=>({id:p.id,supplierId:p.supplier_id,supplier:supplierName(p.supplier_id),date:p.payment_date,amount:Number(p.amount||0),reference:p.reference||'',memo:p.memo||''}));
    state.cheques=mine(cheques).map(c=>({id:c.id,date:c.cheque_date||c.transaction_date||'',no:c.cheque_no||'',payee:c.payee||'',bankId:c.payment_account_id||c.bank_account_id||'',memo:c.memo||'',total:Number(c.total_amount||0),lines:(chequeLinesByCheque.get(c.id)||[]).map(l=>({desc:l.description||'',accountId:l.account_id,qty:1,rate:Number(l.amount||0),gross:Number(l.amount||0),net:Number(l.amount||0),vatRate:0,supplierId:l.supplier_id||null,supplier:l.supplier_id?supplierName(l.supplier_id):''}))}));
    state.fundTransfers=mine(transfers).map(t=>({id:t.id,date:t.transfer_date||t.transaction_date||'',fromId:t.from_account_id,toId:t.to_account_id,amount:Number(t.amount||0),reference:t.reference||'',memo:t.memo||''}));
    state.fundDeposits=mine(deposits).map(d=>({id:d.id,date:d.deposit_date||d.transaction_date||'',toId:d.deposit_to_account_id||d.deposit_account_id||d.to_account_id,sourceId:d.source_account_id,amount:Number(d.amount||0),reference:d.reference||'',memo:d.memo||''}));
    state.stock={opening:mine(opening).map(x=>({id:x.id,date:x.stock_date,item:stockName(x.stock_item_id),qty:Number(x.quantity||0),unitCost:Number(x.unit_cost||0)})),closing:mine(closing).map(x=>({id:x.id,date:x.stock_date,item:stockName(x.stock_item_id),qty:Number(x.quantity||0),unitCost:Number(x.unit_cost||0)}))};state.onlinePettyTransactions=mine(pettyTx);state.auditLog=state.auditLog||[];state.dailyComments=state.dailyComments||{};
    rebuildDashboardSummary();renderAll();if(typeof renderDashboard==='function')renderDashboard();if(typeof renderPettyCash==='function')renderPettyCash();
    document.body.classList.remove('online-loading');gate.classList.add('hidden');setStatus((profile.full_name||user.email||'FinSight user')+' · '+company.name+' · '+String(membership.role||'user').replace(/(^|_)([a-z])/g,(_,a,b)=>(a?' ':'')+b.toUpperCase()),'ok');
    const reset=document.getElementById('resetTestDataBtn');if(reset){reset.textContent='Reset Data (disabled online)';reset.onclick=()=>toast('Online reset is disabled for safety.')}
    try{document.dispatchEvent(new CustomEvent('finsight:cloud-state-loaded',{detail:{companyId:cid,role:membership.role}}));}catch(_){}
  }
  window.finsightReloadCloudState=loadCloudState;
  async function signIn(){errEl.textContent='';loginBtn.disabled=true;loginBtn.textContent='Signing in…';try{const email=emailEl.value.trim(),password=passEl.value;if(!email||!password)throw new Error('Enter your email and password.');const {error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;await loadCloudState()}catch(e){fail(e.message||String(e))}finally{loginBtn.disabled=false;loginBtn.textContent='Sign In'}}
  loginBtn.addEventListener('click',signIn);passEl.addEventListener('keydown',e=>{if(e.key==='Enter')signIn()});signoutBtn.addEventListener('click',async()=>{await sb.auth.signOut();location.reload()});
  if(window.finsightPasswordRecovery)window.finsightPasswordRecovery.attach(sb,gate);
  window.FINSIGHT_ONLINE_PHASE1=true;
  (async()=>{try{const {data:{session}}=await sb.auth.getSession();if(session && !window.finsightPasswordRecovery?.isActive()){gate.classList.remove('hidden');errEl.style.color='#475569';errEl.textContent='Signing you in…';loginBtn.disabled=true;emailEl.disabled=true;passEl.disabled=true;await loadCloudState();}else{document.body.classList.remove('online-loading');gate.classList.remove('hidden');statusBar.style.display='none'}}catch(e){document.body.classList.remove('online-loading');gate.classList.remove('hidden');fail(e.message||String(e))}})();
})();
