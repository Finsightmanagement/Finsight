
(function(){
 'use strict';
 let bypassButton=null, confirmBusy=false;
 function ensureConfirm(){
   let el=document.getElementById('fsConfirmBackdrop');
   if(el)return el;
   el=document.createElement('div'); el.id='fsConfirmBackdrop'; el.className='fs-confirm-backdrop';
   el.innerHTML='<div class="fs-confirm-card" role="dialog" aria-modal="true" aria-labelledby="fsConfirmTitle"><div class="fs-confirm-title" id="fsConfirmTitle"></div><p class="fs-confirm-message" id="fsConfirmMessage"></p><div class="fs-confirm-actions"><button type="button" class="btn" id="fsConfirmCancel">Cancel</button><button type="button" class="btn primary" id="fsConfirmOk">OK</button></div></div>';
   document.body.appendChild(el); return el;
 }
 function ask(title,message,okText,cancelText){
   if(confirmBusy)return Promise.resolve(false); confirmBusy=true;
   const el=ensureConfirm(),t=el.querySelector('#fsConfirmTitle'),m=el.querySelector('#fsConfirmMessage'),ok=el.querySelector('#fsConfirmOk'),cancel=el.querySelector('#fsConfirmCancel');
   t.textContent=title;m.textContent=message;ok.textContent=okText||'OK';cancel.textContent=cancelText||'Cancel';el.classList.add('show');
   return new Promise(resolve=>{
     const done=v=>{el.classList.remove('show');ok.onclick=cancel.onclick=null;confirmBusy=false;resolve(v)};
     ok.onclick=()=>done(true);cancel.onclick=()=>done(false);
   });
 }
 function visibleModal(){const b=document.getElementById('modalBackdrop');return b&&b.classList.contains('show')?b:null}
 function modalHasEditableForm(){
   const b=visibleModal();if(!b)return false;
   const fields=[...b.querySelectorAll('#modalBody input:not([disabled]):not([readonly]),#modalBody select:not([disabled]),#modalBody textarea:not([disabled])')];
   return fields.some(el=>{
     if(!el.dataset.fsInitialValue)el.dataset.fsInitialValue=JSON.stringify({value:el.value,checked:el.checked});
     const initial=JSON.parse(el.dataset.fsInitialValue);
     return initial.value!==el.value||initial.checked!==el.checked;
   });
 }
 function isCloseAttempt(target){
   const b=visibleModal();if(!b)return false;
   if(target===b)return true;
   const btn=target.closest&&target.closest('button');if(!btn||!b.contains(btn))return false;
   if(btn.id==='closeModalBtn')return true;
   const tx=(btn.textContent||'').trim().toLowerCase();
   return /^(cancel|close|back)$/.test(tx);
 }
 function isSaveAction(btn){
   if(!btn||btn.disabled||btn.id==='fsConfirmOk'||btn.id==='fsConfirmCancel')return false;
   const active=visibleModal();if(!active||!active.contains(btn)||btn.closest('#fsFloatTabs')||btn.id==='minimizeModalBtn')return false;
   if(btn===bypassButton){bypassButton=null;return false}
   const tx=(btn.textContent||'').trim().replace(/\s+/g,' ');
   if(!tx)return false;
   if(/calculate|refresh|apply|today|month|export|download|print|view|edit|delete|remove|sample|upload csv|^pay bill$|^pay selected bills$/i.test(tx))return false;
   return /^(save\b|post\b|deposit funds\b|transfer funds\b|pay\b|receive\b|invite\b|update\b|create\b|add account\b|add supplier\b)/i.test(tx);
 }
 document.addEventListener('click',async function(e){
   const target=e.target;
   if(document.getElementById('fsConfirmBackdrop')?.contains(target))return;
   if(isCloseAttempt(target)&&modalHasEditableForm()){
     e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
     if(await ask('Close without saving?','Any information entered on this form will not be saved.','Close Without Saving','Keep Editing')){
       try{ if(typeof window.closeModal==='function') window.closeModal(); else document.getElementById('modalBackdrop')?.classList.remove('show'); }catch(_){document.getElementById('modalBackdrop')?.classList.remove('show')}
     }
     return;
   }
   const btn=target.closest&&target.closest('button');
   if(!isSaveAction(btn))return;
   /* Require confirmation only for actions that submit/change data. */
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   if(await ask('Save these changes?','Please confirm before FinSight saves or posts this information.','Save','Cancel')){
     bypassButton=btn;btn.click();
   }
 },true);
 /* Escape behaves like Close for editable forms. */
 document.addEventListener('keydown',async function(e){
   if(e.key!=='Escape'||!visibleModal()||document.getElementById('fsConfirmBackdrop')?.classList.contains('show'))return;
   if(!modalHasEditableForm())return;
   e.preventDefault();e.stopPropagation();
   if(await ask('Close without saving?','Any information entered on this form will not be saved.','Close Without Saving','Keep Editing')){
     try{if(typeof window.closeModal==='function')window.closeModal();else document.getElementById('modalBackdrop')?.classList.remove('show')}catch(_){document.getElementById('modalBackdrop')?.classList.remove('show')}
   }
 },true);
})();
