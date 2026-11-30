
(function(){
 'use strict';
 const THEME_KEY='finsight_theme';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const prettyRole=r=>String(r||'User').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 function applyTheme(theme){
   const dark=theme==='dark'; document.body.classList.toggle('fs-dark',dark);
   document.documentElement.dataset.theme=dark?'dark':'light';
   try{localStorage.setItem(THEME_KEY,dark?'dark':'light')}catch(_){ }
   document.querySelectorAll('.fs-theme-option').forEach(b=>b.classList.toggle('active',b.dataset.theme===(dark?'dark':'light')));
 }
 function profileData(){
   const o=window.finsightOnline||{},p=o.profile||{},c=o.company||{};
   return {name:p.full_name||p.name||p.email||'FinSight User',company:c.name||p.company_name||o.companyName||'FinSight',role:o.role||p.role||'User'};
 }
 function refreshProfile(){
   const d=profileData(),n=document.getElementById('fsProfileName'),c=document.getElementById('fsProfileCompany'),r=document.getElementById('fsProfileRole');
   if(n)n.textContent=d.name;if(c)c.textContent=d.company;if(r)r.textContent=prettyRole(d.role);
 }
 function buildProfile(){
   const bar=document.getElementById('onlineStatusBar'); if(!bar||document.getElementById('fsProfileWrap'))return;
   const wrap=document.createElement('div');wrap.className='fs-profile-wrap';wrap.id='fsProfileWrap';
   wrap.innerHTML='<button class="fs-profile-button" id="fsProfileButton" type="button" aria-label="Open profile menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4.5 20c.8-4 3.3-6 7.5-6s6.7 2 7.5 6"></path></svg></button><div class="fs-profile-menu" id="fsProfileMenu"><div class="fs-profile-name" id="fsProfileName">FinSight User</div><div class="fs-profile-company" id="fsProfileCompany">FinSight</div><span class="fs-profile-role" id="fsProfileRole">User</span><div class="fs-profile-divider"></div><div class="fs-theme-row"><span>Appearance</span><div class="fs-theme-toggle" role="group" aria-label="Appearance"><button type="button" class="fs-theme-option" data-theme="light">Light</button><button type="button" class="fs-theme-option" data-theme="dark">Dark</button></div></div><div class="fs-profile-divider"></div><button type="button" class="fs-profile-signout" id="fsProfileSignout">Sign out</button></div>';
   bar.appendChild(wrap);
   const btn=document.getElementById('fsProfileButton'),menu=document.getElementById('fsProfileMenu');
   btn.onclick=e=>{e.stopPropagation();const open=menu.classList.toggle('open');btn.setAttribute('aria-expanded',String(open))};
   menu.onclick=e=>e.stopPropagation();
   document.addEventListener('click',()=>{menu.classList.remove('open');btn.setAttribute('aria-expanded','false')});
   document.querySelectorAll('.fs-theme-option').forEach(b=>b.onclick=()=>applyTheme(b.dataset.theme));
   document.getElementById('fsProfileSignout').onclick=()=>document.getElementById('onlineSignoutBtn')?.click();
   refreshProfile();
   let saved='light';try{saved=localStorage.getItem(THEME_KEY)||'light'}catch(_){ }applyTheme(saved==='dark'?'dark':'light');
 }
 function cleanPageDescriptions(){
   const sub=document.getElementById('pageSub');if(sub){sub.textContent='';sub.setAttribute('aria-hidden','true')}
 }
 document.addEventListener('finsight:cloud-state-loaded',()=>{buildProfile();refreshProfile()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{buildProfile();cleanPageDescriptions()});else{buildProfile();cleanPageDescriptions()}
})();
