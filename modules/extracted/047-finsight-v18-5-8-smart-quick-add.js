
(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const norm=v=>String(v||'').trim().toLowerCase();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function cloud(){return {sb:window.finsightSupabase,cid:window.finsightOnline?.companyId}}
function canOperate(){return ['owner','admin','accountant','manager'].includes(String(window.finsightOnline?.role||'').toLowerCase())}
async function reload(){if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState()}
function overlay(title,body,onSave){
 const old=q('#fsQuickAddOverlay');if(old)old.remove();
 const d=document.createElement('div');d.id='fsQuickAddOverlay';d.innerHTML=`<div id="fsQuickAddCard"><h3>${esc(title)}</h3>${body}<div class="fsqa-actions"><button class="btn" id="fsqaCancel" type="button">Cancel</button><button class="btn primary" id="fsqaSave" type="button">Add</button></div></div>`;document.body.appendChild(d);
 q('#fsqaCancel').onclick=()=>d.remove();d.onclick=null;
 q('#fsqaSave').onclick=async()=>{const b=q('#fsqaSave');b.disabled=true;try{await onSave(d);d.remove()}catch(e){toast(e?.message||String(e));b.disabled=false}};
}
async function addSimple(kind,target){
 if(!canOperate())return toast('Your role cannot add setup records.');
 const cfg={
  payment:{title:'Add Payment Type',table:'payment_types',label:'Payment Type',unit:false},
  category:{title:'Add Category',table:'sales_categories',label:'Category',unit:false},
  supplier:{title:'Add Supplier',table:'suppliers',label:'Supplier Name',unit:false},
  stock:{title:'Add Purchase / Recipe Item',table:'stock_items',label:'Item Name',unit:true}
 }[kind]; if(!cfg)return;
 overlay(cfg.title,`<div class="field"><label>${cfg.label}</label><input class="input" id="fsqaName" autocomplete="off"></div>${cfg.unit?'<div class="field" style="margin-top:10px"><label>Unit</label><select class="input" id="fsqaUnit"><option>Kg</option><option>g</option><option>Litre</option><option>ml</option><option>Pcs</option><option>Pack</option><option>Box</option><option>Bottle</option><option>Tray</option><option>Other</option></select></div><div class="field" style="margin-top:10px"><label><input type="checkbox" id="fsqaTrack" checked> Track Variance</label></div>':''}`,async d=>{
   const {sb,cid}=cloud();if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
   const name=q('#fsqaName',d).value.trim();if(!name)throw new Error(`${cfg.label} is required.`);
   const {data:existing,error:ee}=await sb.from(cfg.table).select('id,name,is_active').eq('company_id',cid);if(ee)throw ee;
   const same=(existing||[]).find(x=>norm(x.name)===norm(name));
   let row=same;
   if(same){
     if(same.is_active===false){const {data,error}=await sb.from(cfg.table).update({is_active:true}).eq('company_id',cid).eq('id',same.id).select().single();if(error)throw error;row=data}
   }else{
     const payload={company_id:cid,name,is_active:true};if(cfg.unit){payload.unit=q('#fsqaUnit',d).value.trim()||'Unit';payload.track_variance=!!q('#fsqaTrack',d)?.checked;}
     const {data,error}=await sb.from(cfg.table).insert(payload).select().single();if(error)throw error;row=data;
   }
   await reload();
   refreshAllSelects();
   if(target){const value=(kind==='stock')?row.id:row.name;target.value=value;target.dispatchEvent(new Event('change',{bubbles:true}))}
   toast(same?`${name} already exists — selected`:`${name} added`);
 });
 setTimeout(()=>q('#fsqaName')?.focus(),0);
}
function wrapSelect(sel,kind){
 if(!sel||sel.dataset.fsqa==='1'||!canOperate())return;sel.dataset.fsqa='1';
 const wrap=document.createElement('div');wrap.className='quick-add-wrap';sel.parentNode.insertBefore(wrap,sel);wrap.appendChild(sel);
 const b=document.createElement('button');b.type='button';b.className='quick-add-btn';b.textContent='+ Add';b.title='Quick Add';b.onclick=e=>{e.preventDefault();e.stopPropagation();addSimple(kind,sel)};wrap.appendChild(b);
}
function refreshAllSelects(){
 const setOpts=(sel,rows,valueKey='name')=>{if(!sel)return;const cur=sel.value;sel.innerHTML=rows.map(x=>`<option value="${esc(x[valueKey]??x)}">${esc(x.name??x)}</option>`).join('');if([...sel.options].some(o=>o.value===cur))sel.value=cur};
 setOpts(q('#sPayment'),state.paymentTypes||[]);
 setOpts(q('#sCategory'),state.categories||[]);
 setOpts(q('#bSupplier'),state.suppliers||[]);
 qa('.purchase-item-select,.recipeStock,.iri').forEach(sel=>setOpts(sel,state.stockItems||[],'id'));
}
function enhance(){
 wrapSelect(q('#sPayment'),'payment');wrapSelect(q('#sCategory'),'category');wrapSelect(q('#bSupplier'),'supplier');
 qa('.purchase-item-select,.recipeStock,.iri').forEach(s=>wrapSelect(s,'stock'));
}
const mo=new MutationObserver(()=>setTimeout(enhance,0));mo.observe(document.body,{childList:true,subtree:true});
document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(()=>{refreshAllSelects();enhance()},300));
setInterval(enhance,1200);
window.finsightQuickAdd={addSimple,enhance,refreshAllSelects};
})();
