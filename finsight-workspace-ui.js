/* FinSight unified workspace layout.
   Presentation only: original nav links, action controls and events are preserved. */
(()=>{
'use strict';
if(window.__fsWorkspaceUI)return;
window.__fsWorkspaceUI=true;
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const state={page:null,items:[],active:null,scheduled:false,signature:''};
const navId='fs-top-navigation';
const gateVisible=()=>{
 const gate=$('#onlineAuthGate');
 return Boolean(gate&&!gate.classList.contains('hidden')&&getComputedStyle(gate).display!=='none');
};
const authenticated=()=>!document.body.classList.contains('online-loading')&&!gateVisible();
const sidebar=()=>$('.app > aside.sidebar');
function navItems(){
 const bar=sidebar();
 if(!bar)return [];
 return $$('.nav-item[data-page]',bar)
   .filter(x=>!x.classList.contains('hidden')&&!x.closest('.hidden')&&!x.hasAttribute('hidden'))
   .map(el=>({el,id:el.dataset.page,label:(el.querySelector('span')?.textContent||el.textContent||'').trim()}))
   .filter(x=>x.id&&x.label);
}
function button(item){
 const b=document.createElement('button');
 b.type='button';b.className='fs-ui-nav-link';b.dataset.fsPage=item.id;b.textContent=item.label;
 b.addEventListener('click',()=>{
   if(item.el.isConnected)item.el.click();
   $('.fs-ui-more-list')?.classList.remove('open');
   setTimeout(highlight,20);
 });
 return b;
}
function highlight(){
 $$('.fs-ui-nav-link').forEach(el=>{
  const target=state.items.find(x=>x.id===el.dataset.fsPage)?.el;
  const selected=Boolean(target?.classList.contains('active'));
  el.classList.toggle('active',selected);
  if(selected)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 });
}
function nav(){
 const items=navItems();
 if(!items.length)return;
 const signature=items.map(x=>x.id+':'+x.label).join('|');
 if(signature===state.signature&&$( '#'+navId )){state.items=items;highlight();return;}
 $('#'+navId)?.remove();
 state.signature=signature;state.items=items;
 const bar=document.createElement('nav');
 bar.id=navId;bar.setAttribute('aria-label','FinSight navigation');
 const brand=document.createElement('span');brand.className='fs-ui-brand';
 // Reuse the genuine FinSight logo from the existing application sidebar.
 const originalLogo=sidebar()?.querySelector('.brand img.fs-brand-image');
 if(originalLogo){
  const logo=originalLogo.cloneNode(true);
  logo.className='fs-ui-brand-logo';
  logo.alt='FinSight logo';
  brand.appendChild(logo);
 }
 const name=document.createElement('span');name.textContent='FinSight';
 brand.appendChild(name);
 // These are display preferences, not permissions. Only existing visible
 // sidebar links may be promoted; every other authorized link stays under More.
 const pinned=['dashboard','sales','bills','accounting','general-journal','cheques','inventory'];
 const keys=item=>{
  const name=item.label.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  if(name==='general journal'||name==='journal')return 'general-journal';
  return item.id;
 };
 const primary=pinned.map(id=>items.find(item=>keys(item)===id)).filter(Boolean);
 const mainIds=new Set(primary.map(item=>item.id));
 const overflow=items.filter(item=>!mainIds.has(item.id));
 const links=document.createElement('div');links.className='fs-ui-nav-links';
 primary.forEach(item=>links.appendChild(button(item)));
 bar.append(brand,links);
 if(overflow.length){
  const more=document.createElement('div');more.className='fs-ui-more';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='fs-ui-more-trigger';trigger.textContent='More ▾';
  trigger.setAttribute('aria-expanded','false');
  const list=document.createElement('div');list.className='fs-ui-more-list';
  overflow.forEach(item=>list.appendChild(button(item)));
  trigger.addEventListener('click',()=>{
   const expanded=list.classList.toggle('open');
   trigger.setAttribute('aria-expanded',String(expanded));
  });
  more.append(trigger,list);bar.appendChild(more);
 }
 document.body.prepend(bar);
 highlight();
}
const sectionCandidates=page=>{
 const result=[];
 const title=$(':scope > .section-title',page);
 if(title&&page.id!=='inventory')result.push(title);
 const toolbar=$(':scope > .toolbar',page);
 if(toolbar&&toolbar.querySelector('button,select,input'))result.push(toolbar);
 for(const sel of [':scope > .report-tabs',':scope > .sr-toolbar',':scope > .recon-tabs',':scope > .stock-tabs',':scope > .tabs']){
   const node=$(sel,page);if(node&&!result.includes(node))result.push(node);
 }
 const reportControls=$(':scope > .report-controls',page);
 if(reportControls&&!result.includes(reportControls))result.push(reportControls);
 // Date-filter and export toolbars are part of the reporting chrome, not the
 // data table. Move the ORIGINAL elements so existing listeners and input values persist.
 // Only move a toolbar from a currently visible report panel.
 for(const node of $$('.fs510-toolbar.fs510-no-print',page)){
   if(node.closest('.modal,[role="dialog"],.modal-backdrop'))continue;
   if(node.closest('[hidden],.hidden'))continue;
   if(!node.getClientRects().length)continue;
   if(!result.includes(node))result.push(node);
 }
 if(page.id==='stock-take-clerk'){
  const stockToolbar=$('#stock12newbar',page);
  if(stockToolbar)result.push(stockToolbar);
 }
 return result;
};
function restore(){
 for(const record of state.active?.moved||[]){
  const {el,parent,next}=record;
  if(!parent.isConnected)continue;
  if(next?.parentNode===parent)parent.insertBefore(el,next);
  else parent.appendChild(el);
  el.classList.remove('fs-ui-moved');
 }
 state.active?.holder?.remove();
 state.active=null;state.page=null;
}
function ensureInventoryActions(section,holder){
 // The COGS renderer replaces #inventory.innerHTML. Keep one persistent action
 // row OUTSIDE that renderer and retain existing controls when available.
 let actions=holder.querySelector('#fs-ui-inventory-actions');
 if(!actions){
   actions=document.createElement('div');
   actions.id='fs-ui-inventory-actions';
   actions.className='cogs-actions fs-ui-inventory-actions';
   holder.prepend(actions);
 }
 // Retire the old entry buttons only; preserve existing stock data and COGS KPI labels.
 for(const id of ['openingStockBtn','closingStockBtn']){
   const retired=holder.querySelector('#'+id)||section.querySelector('#'+id);
   if(retired)retired.remove();
 }
 const specs=[
  ['stockItemsBtn','Purchase / Recipe Items',()=>window.openStockItemManagerV18593?.()],
  ['recipeManagerBtn','Menu Items & Recipes',()=>window.openRecipeManager?.()],
  ['inventoryMovementBtn','Inventory Movement',()=>window.finsightOpenInventoryMovement?.()],
  ['writeOffRecordsBtn','Write-Off Records',()=>{
    if(window.finsightOpenWriteOffRecords){window.finsightOpenWriteOffRecords();return;}
    const script=document.createElement('script');
    script.src='inventory-writeoffs.js?v=20261215-edit-delete';
    script.onload=()=>window.finsightOpenWriteOffRecords?.();
    script.onerror=()=>alert('Unable to load Write-Off Records.');
    document.head.appendChild(script);
  }],
  ['fsStorageOpen','Storages',()=>window.finsightOpenStorages?.()],
  ['fsSemiOpen','Semi-Finished Goods',()=>window.openSemiFinishedManager?.()],
  ['fsSupplierPriceListBtn','Supplier Price List',()=>window.finsightOpenSupplierPriceList?.()]
 ];
 for(const [id,label,open] of specs){
   let control=actions.querySelector('#'+id);
   if(!control){
     control=holder.querySelector('#'+id)||section.querySelector('#'+id);
     if(!control){
       control=document.createElement('button');
       control.id=id;control.type='button';control.className='btn';
       control.textContent=label;
       control.addEventListener('click',open);
     }
     actions.appendChild(control);
   }
 }
 // Remove only retired Inventory titles whose controls have been relocated.
 // "Inventory Reconciliations" belongs to the report, not the page toolbar.
 for(const record of [...(state.active?.moved||[])]){
   if(record.parent!==section||!record.el.matches('.section-title'))continue;
   if(record.el.querySelector('button'))continue;
   record.el.remove();
   state.active.moved.splice(state.active.moved.indexOf(record),1);
 }
}
function cleanRepeatedHeaderActions(holder){
 // Several legacy Inventory enhancements contribute identical action buttons.
 // Keep the first visible action, retain all underlying nodes/listeners untouched.
 const seen=new Set();
 const buttons=$$('button',holder).filter(b=>!b.closest('.modal,[role="dialog"]'));
 for(const button of buttons){
  button.classList.remove('fs-ui-repeated-action');
  button.removeAttribute('data-fs-ui-duplicate');
  const label=(button.textContent||'').replace(/\s+/g,' ').trim().toLowerCase();
  if(!label)continue;
  // Do not deduplicate generic controls used by different report widgets.
  if(!['purchase / recipe items','menu items & recipes','semi-finished goods','supplier price list','opening stock','closing stock','inventory movement'].includes(label))continue;
  if((label==='inventory movement' && holder.querySelector('#inventoryMovementBtn') && button.id!=='inventoryMovementBtn') || seen.has(label)){
    button.classList.add('fs-ui-repeated-action');
    button.setAttribute('data-fs-ui-duplicate','true');
  }else seen.add(label);
 }
}

function arrange(){
 const section=$('.app > .main > .page.active');
 const header=$('.app > .main > .topbar');
 if(!section||!header)return;
 if(state.page!==section){restore();state.page=section;}
 let holder=state.active?.holder;
 if(!holder){
  holder=document.createElement('div');holder.className='fs-ui-header-controls';
  header.appendChild(holder);
  state.active={holder,moved:[]};
 }
 // Restore any filter whose original report panel is no longer active.
 // This avoids showing filters for a different report after switching tabs.
 for(const record of [...state.active.moved]){
   const panel=record.panel;
   const hidden=panel&&(panel.classList.contains('hidden')||
     (panel.classList.contains('report-panel')&&!panel.classList.contains('active')));
   if(hidden){
     const {el,parent,next}=record;
     if(parent.isConnected){
       if(next?.parentNode===parent)parent.insertBefore(el,next);else parent.appendChild(el);
     }
     el.classList.remove('fs-ui-moved');
     state.active.moved.splice(state.active.moved.indexOf(record),1);
   }
 }
 const candidates=sectionCandidates(section);
 if(section.id==='inventory')ensureInventoryActions(section,holder);
 // Stock Take recreates its toolbar when changing mode. Discard any former
 // detached toolbar before moving the newly rendered one.
 for(const record of [...state.active.moved]){
  if(record.el.id==='stock12newbar' && record.el.parentNode===holder &&
     candidates.some(el=>el.id==='stock12newbar' && el!==record.el)){
    record.el.remove();
    state.active.moved.splice(state.active.moved.indexOf(record),1);
  }
 }
 for(const el of candidates){
  if(!el.parentNode||el.parentNode===holder)continue;
  if(el.parentNode!==section&&el.id!=='stock12newbar'&&!el.matches('.fs510-toolbar,.report-controls'))continue;
  if(state.active.moved.some(record=>record.el===el))continue;
  state.active.moved.push({el,parent:el.parentNode,next:el.nextSibling,
    panel:el.closest('.report-panel,.report-sheet,.report-card')});
  el.classList.add('fs-ui-moved');
  holder.appendChild(el);
 }
 if(section.id==='inventory')ensureInventoryActions(section,holder);
 cleanRepeatedHeaderActions(holder);
 holder.hidden=holder.children.length===0;
 document.body.dataset.fsActiveSection=section.id||'';
}
function reset(){
 restore();$('#'+navId)?.remove();state.signature='';state.items=[];
 document.body.classList.remove('fs-workspace-ready');delete document.body.dataset.fsActiveSection;
}
function update(){
 state.scheduled=false;
 if(!authenticated()||!sidebar()){if($('.app')&&$('#'+navId))reset();return;}
 document.body.classList.add('fs-workspace-ready');
 nav();arrange();highlight();
}
function schedule(){
 if(state.scheduled)return;
 state.scheduled=true;
 requestAnimationFrame(update);
}
new MutationObserver(records=>{
 let needs=false;
 for(const r of records){
  const el=r.target.nodeType===1?r.target:r.target.parentElement;
  if(r.type==='attributes'){
   if(el===document.body||el?.id==='onlineAuthGate'||el?.matches?.('.page,.nav-item[data-page],.report-panel,.report-tab')){needs=true;break;}
  }else if(r.type==='childList'){
   if((el?.id==='stock12body'||(el?.classList?.contains('fs-ui-header-controls')||!!el?.closest?.('.fs-ui-header-controls'))||el?.matches?.('.app > .main,.app > .main > .page,.app > .main > .topbar,.app > .sidebar'))||
     [...r.addedNodes].some(n=>n.nodeType===1&&n.matches?.('.page,.section-title,.toolbar,.fs510-toolbar,.report-controls,.report-tabs,.nav-item[data-page]'))){needs=true;break;}
  }
 }
 if(needs)schedule();
}).observe(document.documentElement,{childList:true,attributes:true,subtree:true,attributeFilter:['class','hidden']});
document.addEventListener('click',e=>{if(!e.target.closest('.fs-ui-more'))$('.fs-ui-more-list')?.classList.remove('open')},true);
document.addEventListener('DOMContentLoaded',schedule);
document.addEventListener('finsight:cloud-state-loaded',schedule);
schedule();

/* Shared account-statement scroll frame. Does not alter transaction data or listeners. */
(function installAccountStatementScroll(){
 if(window.__fsAccountStatementScroll)return;
 window.__fsAccountStatementScroll=true;
 const style=document.createElement('style');
 style.textContent=`
 .fs-account-statement-scroll{max-height:min(58vh,620px);overflow:auto;overscroll-behavior:contain;min-height:120px;scrollbar-gutter:stable}
 .fs-account-statement-scroll>table{width:100%}
 .fs-account-statement-scroll table thead th{position:sticky;top:0;z-index:3;background:#f5f6fa;box-shadow:0 1px 0 rgba(0,0,0,.08)}
 @media(max-width:700px){.fs-account-statement-scroll{max-height:55vh}}
 @media print{.fs-account-statement-scroll{max-height:none!important;overflow:visible!important}.fs-account-statement-scroll table thead th{position:static!important}}
 `;
 document.head.appendChild(style);
 let pending=false;
 function apply(){
  pending=false;
  const titles=[...document.querySelectorAll('h1,h2,h3,h4,[id*=modalTitle],.modal-title')]
   .filter(el=>/^account statement\\b/i.test((el.textContent||'').trim()) && el.getClientRects().length);
  for(const title of titles){
   const root=title.closest('#appModal,.modal,[role="dialog"]')||title.closest('.page')||title.parentElement?.parentElement;
   if(!root)continue;
   const tables=[...root.querySelectorAll('table')].filter(t=>t.getClientRects().length&&t.querySelector('tbody'));
   for(const table of tables){
    if(table.closest('.fs-account-statement-scroll'))continue;
    const heads=(table.querySelector('thead')?.textContent||'').toLowerCase();
    if(!/running balance|corresponding account|reference/.test(heads))continue;
    const frame=document.createElement('div');
    frame.className='fs-account-statement-scroll';
    frame.setAttribute('role','region');
    frame.setAttribute('aria-label','Scrollable account statement transactions');
    table.parentNode.insertBefore(frame,table);
    frame.appendChild(table);
   }
  }
 }
 function schedule(){if(pending)return;pending=true;requestAnimationFrame(apply)}
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
 document.addEventListener('DOMContentLoaded',schedule);
 schedule();
})();

})();