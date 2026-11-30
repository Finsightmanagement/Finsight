
(function(){
'use strict';

const PLATFORM_ADMIN_UID='4e709c32-83fc-46ef-97e6-decd3e001f5c';
const byId=id=>document.getElementById(id);
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

let authorized=false;
let requestId=null;
let busy=false;

function sb(){ return window.finsightSupabase; }

async function invoke(action,payload={}){
  const client=sb();
  if(!client)throw new Error('FinSight cloud connection is not ready.');
  const {data,error}=await client.functions.invoke('manage-finsight-companies',{
    body:{action,...payload}
  });
  if(error){
    let message=error.message||'Company administration request failed.';
    try{
      const detail=await error.context?.json();
      if(detail?.error)message=detail.error;
    }catch(_){}
    throw new Error(message);
  }
  if(!data?.success)throw new Error(data?.error||'Company administration request failed.');
  return data;
}

function showPlatformNav(show){
  byId('platformCompaniesNav')?.classList.toggle('hidden',!show);
  byId('platformNavSection')?.classList.toggle('hidden',!show);
}

async function verifyPlatformAdmin(){
  const client=sb();
  if(!client)return;
  const {data:{user}}=await client.auth.getUser();
  if(!user || user.id!==PLATFORM_ADMIN_UID){
    authorized=false;
    showPlatformNav(false);
    return;
  }

  // Show the private navigation as soon as the authenticated identity is confirmed.
  // The Edge Function still performs the real server-side authorization for every action.
  authorized=true;
  showPlatformNav(true);
  try{
    await invoke('list');
  }catch(e){
    console.warn('[FinSight Platform Admin] Backend check failed:',e.message);
  }
}

async function loadCompanies(){
  if(!authorized)return;
  const tbody=byId('platformCompanyRows');
  if(tbody)tbody.innerHTML='<tr><td colspan="4" class="empty-state">Loading companies…</td></tr>';

  try{
    const result=await invoke('list');
    const companies=result.companies||[];
    const status=byId('platformBackendStatus'); if(status){status.style.background='#eff6ff';status.style.color='#1e40af';status.style.borderColor='#dbeafe';status.textContent='Platform backend connected. Only the designated FinSight platform administrator can create new client companies. Each company remains isolated by membership and RLS.';}
    byId('platformCompanyCount').textContent=String(companies.length);
    tbody.innerHTML=companies.length
      ? companies.map(c=>`<tr>
          <td><b>${escapeHtml(c.name)}</b></td>
          <td>${escapeHtml(c.country||'')}</td>
          <td>${escapeHtml(c.currency||'')}</td>
          <td><code>${escapeHtml(c.id)}</code></td>
        </tr>`).join('')
      : '<tr><td colspan="4" class="empty-state">No companies created yet.</td></tr>';
  }catch(e){
    const status=byId('platformBackendStatus'); if(status){status.style.background='#fef2f2';status.style.color='#b91c1c';status.style.borderColor='#fecaca';status.textContent='Company Administration is visible, but the secure backend could not be reached: '+e.message;}
    if(tbody)tbody.innerHTML=`<tr><td colspan="4" class="empty-state">${escapeHtml(e.message)}</td></tr>`;
  }
}

function openCompanyForm(){
  if(!authorized)return toast('Platform administrator access is required.');

  requestId=crypto.randomUUID();

  openModal(
    'Add Company',
    'Create a separate FinSight tenant, create/link the owner account and send the owner an email invitation.',
    `<form id="platformCompanyForm">
      <div class="form-grid">
        <div class="field">
          <label>Company Name</label>
          <input class="input" id="pcCompanyName" required maxlength="150" placeholder="Company name">
        </div>
        <div class="field">
          <label>Owner / Admin Name</label>
          <input class="input" id="pcOwnerName" required maxlength="150" placeholder="Full name">
        </div>
        <div class="field">
          <label>Owner Email</label>
          <input class="input" id="pcOwnerEmail" required type="email" placeholder="owner@example.com">
        </div>
        <div class="field">
          <label>Country</label>
          <input class="input" id="pcCountry" required value="Kenya">
        </div>
        <div class="field">
          <label>Currency</label>
          <select class="input" id="pcCurrency">
            <option value="KES">KES — Kenyan Shilling</option>
            <option value="TZS">TZS — Tanzanian Shilling</option>
            <option value="UGX">UGX — Ugandan Shilling</option>
            <option value="USD">USD — US Dollar</option>
            <option value="EUR">EUR — Euro</option>
            <option value="GBP">GBP — Pound Sterling</option>
          </select>
        </div>
      </div>

      <div class="small-note" style="margin-top:14px;line-height:1.6">
        FinSight will create the company, seed the starter Chart of Accounts, assign the user as Owner and send account access by email.
        No password or service-role key is stored in this HTML.
      </div>

      <div id="pcResult" role="status" style="font-size:11px;margin-top:14px;min-height:18px"></div>

      <div class="modal-actions">
        <button type="button" class="btn" id="pcCancel">Cancel</button>
        <button type="submit" class="btn primary" id="pcSubmit">Create Company &amp; Invite Owner</button>
      </div>
    </form>`
  );

  byId('pcCancel').onclick=closeModal;

  byId('platformCompanyForm').onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;

    const payload={
      request_id:requestId,
      company_name:byId('pcCompanyName').value.trim(),
      owner_name:byId('pcOwnerName').value.trim(),
      owner_email:byId('pcOwnerEmail').value.trim(),
      country:byId('pcCountry').value.trim(),
      currency:byId('pcCurrency').value
    };

    if(!payload.company_name||!payload.owner_name||!payload.owner_email||!payload.country)
      return toast('Complete all company and owner fields.');

    if(!confirm(`Create "${payload.company_name}" and assign ${payload.owner_email} as Owner?`))return;

    const button=byId('pcSubmit');
    const resultBox=byId('pcResult');
    busy=true;
    button.disabled=true;
    button.textContent='Creating…';
    resultBox.style.color='#475569';
    resultBox.textContent='Creating company and owner access securely…';

    try{
      const result=await invoke('create',payload);

      resultBox.style.color=result.invitation_sent?'#15803d':'#b45309';
      resultBox.textContent=result.invitation_sent
        ? 'Company created successfully and the owner email was sent.'
        : `Company created successfully. Email delivery needs attention${result.invitation_error?': '+result.invitation_error:''}.`;

      button.textContent='Company Created';
      button.disabled=true;
      requestId=null;
      await loadCompanies();
      toast(`${payload.company_name} created successfully`);
    }catch(err){
      resultBox.style.color='#b91c1c';
      resultBox.textContent=err.message||'Unable to create company.';
      button.disabled=false;
      button.textContent='Create Company & Invite Owner';
    }finally{
      busy=false;
    }
  };
}

function activatePlatformPage(e){
  if(e)e.stopPropagation();
  if(!authorized)return;

  document.querySelectorAll('.page').forEach(page=>{
    page.classList.toggle('active',page.id==='platform-companies');
  });
  document.querySelectorAll('.nav-item').forEach(item=>{
    item.classList.toggle('active',item.id==='platformCompaniesNav');
  });

  if(byId('pageTitle'))byId('pageTitle').textContent='Company Administration';
  if(byId('pageSub'))byId('pageSub').textContent='Create and review FinSight client companies.';
  loadCompanies();
}

function init(){
  const nav=byId('platformCompaniesNav');
  const add=byId('platformAddCompany');
  if(nav)nav.addEventListener('click',activatePlatformPage,true);
  if(add)add.onclick=openCompanyForm;

  // When any ordinary menu item is selected, ensure this private page closes.
  document.addEventListener('click',e=>{
    const normal=e.target.closest('.nav-item[data-page]');
    if(normal && normal.id!=='platformCompaniesNav'){
      byId('platform-companies')?.classList.remove('active');
    }
  });

  document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(verifyPlatformAdmin,30));

  sb()?.auth.onAuthStateChange(event=>{
    if(event==='SIGNED_OUT'){
      authorized=false;
      showPlatformNav(false);
    }
    if(event==='SIGNED_IN')setTimeout(verifyPlatformAdmin,250);
  });

  setTimeout(verifyPlatformAdmin,900);
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();

})();
