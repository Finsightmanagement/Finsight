/* FinSight Inventory Write-Off Records: isolated feature. */
(function(){
'use strict';
if(window.__fsWriteoffsLoaded)return;
window.__fsWriteoffsLoaded=true;
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
const qty=v=>Number(v||0).toLocaleString('en-KE',{maximumFractionDigits:4});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const db=()=>window.finsightSupabase, company=()=>window.finsightOnline?.companyId||window.finsightOnline?.company?.id;
let reasons=['Wastage','Directors'],stock=[],menu=[],records=[],lines=[],shown=false,edit=false,busy=false;
let reason='Wastage',description='',msg='',filterReason='',filterFrom='',filterTo='',seq=0,editingId=null;
function css(){
 if($('fs-wo-style'))return;
 const e=document.createElement('style');e.id='fs-wo-style';e.textContent=`
#fs-wo-root{position:fixed;inset:0;z-index:99990;background:#0008;display:flex;align-items:center;justify-content:center;padding:20px}
#fs-wo-root *{box-sizing:border-box}#fs-wo-panel{width:min(1100px,100%);max-height:92vh;overflow:auto;background:var(--card,#fff);color:var(--text,#1e2532);border-radius:13px;box-shadow:0 18px 52px #0003}
.fs-wo-head{background:#eae5f7;color:#352a52;padding:15px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.fs-wo-head h2{margin:0;font-size:19px}.fs-wo-body{padding:18px}.fs-wo-filters{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:0 0 16px}
.fs-wo-field{display:flex;flex-direction:column;gap:5px;min-width:150px;flex:1}.fs-wo-field label{font-weight:600;font-size:12px}
#fs-wo-root input,#fs-wo-root select,#fs-wo-root textarea{font:inherit;padding:9px;border:1px solid #d6d9e0;border-radius:6px;background:var(--card,#fff);color:inherit;min-width:0;width:100%}
#fs-wo-root button{font:inherit;cursor:pointer;padding:9px 13px;border-radius:7px;border:1px solid #cfc7e3;background:var(--card,#fff);color:inherit}
#fs-wo-root button.fs-wo-primary{background:#57447e;color:#fff;border-color:#57447e}#fs-wo-root button:disabled{opacity:.5;cursor:wait}
.fs-wo-table-wrap{overflow-x:auto}#fs-wo-root table{width:100%;border-collapse:collapse;min-width:710px}
#fs-wo-root th{text-align:left;background:#f0ecf8;padding:10px;font-size:12px;white-space:nowrap}
#fs-wo-root td{padding:8px;border-bottom:1px solid #e4e6eb;font-size:13px}
#fs-wo-root tr[data-id]{cursor:pointer}#fs-wo-root tr[data-id]:hover{background:#f4f1fa}
.fs-wo-actions{display:flex;gap:9px;justify-content:end;margin-top:15px;align-items:center}
.fs-wo-note{font-size:12px;color:var(--muted,#69758a)}.fs-wo-error{color:#b91c1c;padding:6px 0}.fs-wo-lines select{min-width:140px}
.fs-wo-lines .fs-wo-wide{min-width:200px}.fs-wo-summary{font-weight:700;text-align:right;margin-top:15px}
.fs-wo-reason-picker{position:relative}.fs-wo-reason-trigger{text-align:left;width:100%;display:flex;align-items:center;justify-content:space-between}.fs-wo-reason-menu{position:absolute;z-index:10;left:0;right:0;top:calc(100% + 4px);background:var(--card,#fff);border:1px solid #d6d9e0;border-radius:7px;box-shadow:0 7px 22px #0002;padding:5px}.fs-wo-reason-menu[hidden]{display:none!important}.fs-wo-reason-menu button{display:block;width:100%;text-align:left;border:0!important;background:transparent!important;padding:9px!important}.fs-wo-reason-menu button:hover{background:#f0ecf8!important;color:#352a52!important}.fs-wo-reason-menu .fs-wo-reason-new-wrap{border-top:1px solid #e4e6eb;padding:5px;margin-top:4px}.fs-wo-reason-new-wrap[hidden]{display:none!important}.fs-wo-hidemain{display:none}
`;document.head.appendChild(e);
}
function shell(){css();let root=$('fs-wo-root');if(!root){root=document.createElement('div');root.id='fs-wo-root';root.addEventListener('click',e=>{if(e.target===root)close()});document.body.appendChild(root)}return root}
function notice(text){msg=text;const el=$('fs-wo-message');if(el){el.textContent=msg;el.className=msg?'fs-wo-error':''}}
function close(){$('fs-wo-root')?.remove();shown=false;edit=false}
function field(label,html){return '<div class="fs-wo-field"><label>'+label+'</label>'+html+'</div>'}
async function load(){
 const c=company();if(!c||!db())throw Error('Select a company in FinSight Accounts.');
 const [rr,ss,mm,ww]=await Promise.all([
 db().from('fs_inventory_writeoff_reasons').select('reason').eq('company_id',c).order('reason'),
 db().from('stock_items').select('id,name,unit,unit_cost').eq('company_id',c).eq('is_active',true).order('name').limit(1000),
 db().from('menu_items').select('id,name').eq('company_id',c).eq('is_active',true).order('name').limit(1000),
 db().from('fs_inventory_writeoffs').select('id,reference,reason,description,total_amount,created_at,status').eq('company_id',c).eq('status','Posted').order('created_at',{ascending:false}).limit(1000)
 ]);
 for(const r of [rr,ss,mm,ww])if(r.error)throw r.error;
 reasons=[...new Set(['Wastage','Directors',...(rr.data||[]).map(x=>x.reason)])];
 stock=ss.data||[];menu=mm.data||[];records=ww.data||[];
}
function list(){
 edit=false;editingId=null;shown=true;
 const items=records.filter(r=>(!filterReason||r.reason===filterReason)&&(!filterFrom||r.created_at.slice(0,10)>=filterFrom)&&(!filterTo||r.created_at.slice(0,10)<=filterTo));
 shell().innerHTML='<div id="fs-wo-panel"><div class="fs-wo-head"><h2>Write-Off Records</h2><div style="display:flex;gap:8px"><button id="fs-wo-refresh">Refresh</button><button id="fs-wo-new" class="fs-wo-primary">+ Add Write-Off</button><button id="fs-wo-close" aria-label="Close">×</button></div></div><div class="fs-wo-body"><div class="fs-wo-filters">'+
 field('From','<input type="date" id="fs-wo-from" value="'+esc(filterFrom)+'">')+
 field('To','<input type="date" id="fs-wo-to" value="'+esc(filterTo)+'">')+
 field('Reason','<select id="fs-wo-filter"><option value="">All Reasons</option>'+reasons.map(x=>'<option value="'+esc(x)+'" '+(filterReason===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>')+
 '</div><div class="fs-wo-table-wrap"><table><thead><tr><th>Date posted</th><th>Reference</th><th>Reason</th><th>Description</th><th>Amount (KES)</th></tr></thead><tbody>'+
 (items.length?items.map(x=>'<tr data-id="'+esc(x.id)+'"><td>'+esc(new Date(x.created_at).toLocaleDateString('en-GB',{timeZone:'Africa/Nairobi'}))+'</td><td>'+esc(x.reference)+'</td><td>'+esc(x.reason)+'</td><td>'+esc(x.description)+'</td><td>'+money(x.total_amount)+'</td></tr>').join(''):'<tr><td colspan="5">No posted write-offs match your filters.</td></tr>')+
 '</tbody></table></div><p id="fs-wo-message" class="fs-wo-note">'+esc(msg)+'</p></div></div>';
 $('fs-wo-close').onclick=close;
 $('fs-wo-new').onclick=()=>{editingId=null;reason=reasons[0]||'Wastage';description='';lines=[newLine()];entry()};
 $('fs-wo-refresh').onclick=async()=>{try{await load();msg='';list()}catch(e){notice(e.message)}};
 for(const [id,key] of [['fs-wo-from','from'],['fs-wo-to','to'],['fs-wo-filter','reason']]){
  $(id).addEventListener('change',e=>{if(key==='from')filterFrom=e.target.value;else if(key==='to')filterTo=e.target.value;else filterReason=e.target.value;list()});
 }
 shell().querySelectorAll('tr[data-id]').forEach(row=>{row.onclick=()=>detail(row.dataset.id)});
}
function newLine(){return {key:++seq,date:today(),kind:'stock',item_id:'',quantity:1,cost:null}}
function selectOptions(arr,value){return '<option value="">Select item</option>'+arr.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===value?' selected':'')+'>'+esc(x.name)+'</option>').join('')}
function lineHtml(row,index){
 const arr=row.kind==='menu'?menu:stock;
 const amount=row.cost!=null&&Number(row.quantity)>0?money(row.cost*Number(row.quantity)):'—';
 return '<tr data-key="'+row.key+'"><td><input data-field="date" type="date" value="'+esc(row.date)+'"></td>'+
 '<td><select data-field="kind"><option value="stock"'+(row.kind==='stock'?' selected':'')+'>Purchase Item</option><option value="menu"'+(row.kind==='menu'?' selected':'')+'>Menu Item</option></select></td>'+
 '<td><select class="fs-wo-wide" data-field="item_id">'+selectOptions(arr,row.item_id)+'</select></td>'+
 '<td><input data-field="quantity" type="number" min="0.000001" step="any" value="'+esc(row.quantity)+'" style="width:105px"></td>'+
 '<td data-cost>'+ (row.cost===null?'—':money(row.cost))+'</td><td data-total>'+amount+'</td>'+
 '<td><button data-remove="'+row.key+'" title="Remove row">×</button></td></tr>';
}
function entry(){
 edit=true;
 shell().innerHTML='<div id="fs-wo-panel"><div class="fs-wo-head"><h2>'+(editingId?'Edit Write-Off':'Add Write-Off')+'</h2><button id="fs-wo-exit" aria-label="Back to records">×</button></div><div class="fs-wo-body">'+
 field('Reason','<div class="fs-wo-reason-picker" id="fs-wo-reason-picker"><button type="button" id="fs-wo-reason-trigger" class="fs-wo-reason-trigger" aria-haspopup="true" aria-expanded="false">'+esc(reason)+' <span>⌄</span></button><div id="fs-wo-reason-menu" class="fs-wo-reason-menu" hidden>'+reasons.map(x=>'<button type="button" data-wo-reason="'+esc(x)+'">'+esc(x)+'</button>').join('')+'<button type="button" id="fs-wo-add-reason-toggle">+ Add Reason</button><div class="fs-wo-reason-new-wrap" id="fs-wo-reason-new-wrap" hidden><input id="fs-wo-reason-new" maxlength="100" placeholder="Type new reason and tap outside"></div></div></div>')+
 field('Description','<textarea id="fs-wo-description" rows="2" placeholder="Enter details">'+esc(description)+'</textarea>')+
 '<h3 style="margin-top:22px">Write-Off Items</h3><div class="fs-wo-table-wrap fs-wo-lines"><table><thead><tr><th>Date</th><th>Type</th><th>Item</th><th>Quantity</th><th>Unit Cost (KES)</th><th>Total (KES)</th><th></th></tr></thead><tbody id="fs-wo-tbody">'+lines.map(lineHtml).join('')+'</tbody></table></div>'+
 '<div class="fs-wo-actions" style="justify-content:space-between"><button id="fs-wo-add-row">+ Add Row</button><span id="fs-wo-grand" class="fs-wo-summary"></span></div>'+
 '<p id="fs-wo-message" class="fs-wo-error">'+esc(msg)+'</p>'+
 '<div class="fs-wo-actions"><button id="fs-wo-cancel">Cancel</button><button class="fs-wo-primary" id="fs-wo-post">'+(editingId?'Save Changes':'Post Write-Off')+'</button></div></div></div>';
 $('fs-wo-exit').onclick=()=>{description=$('fs-wo-description').value;list()};
 $('fs-wo-cancel').onclick=()=>{description=$('fs-wo-description').value;list()};
 $('fs-wo-add-row').onclick=()=>{description=$('fs-wo-description').value;lines.push(newLine());entry()};
 $('fs-wo-description').oninput=e=>{description=e.target.value};
 const reasonMenu=$('fs-wo-reason-menu');
 const reasonTrigger=$('fs-wo-reason-trigger');
 reasonTrigger.onclick=()=>{reasonMenu.hidden=!reasonMenu.hidden;reasonTrigger.setAttribute('aria-expanded',String(!reasonMenu.hidden))};
 reasonMenu.querySelectorAll('[data-wo-reason]').forEach(b=>b.onclick=()=>{reason=b.dataset.woReason;reasonTrigger.firstChild.textContent=reason+' ';reasonMenu.hidden=true;reasonTrigger.setAttribute('aria-expanded','false')});
 $('fs-wo-add-reason-toggle').onclick=()=>{$('fs-wo-reason-new-wrap').hidden=false;$('fs-wo-reason-new').focus()};
 $('fs-wo-reason-new').addEventListener('blur',saveReason);
 $('fs-wo-reason-new').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur()}});
 $('fs-wo-panel').addEventListener('pointerdown',e=>{
   if(!e.target.closest('#fs-wo-reason-picker')&&!reasonMenu.hidden){
     if(!$('fs-wo-reason-new-wrap').hidden&&$('fs-wo-reason-new').value.trim()){$('fs-wo-reason-new').blur()}
     else{reasonMenu.hidden=true;reasonTrigger.setAttribute('aria-expanded','false')}
   }
 });
 const body=$('fs-wo-tbody');
 body.onchange=e=>handleLine(e);body.oninput=e=>{if(e.target.dataset.field==='quantity')handleLine(e)};
 body.onclick=e=>{const btn=e.target.closest('button[data-remove]');if(btn){description=$('fs-wo-description').value;lines=lines.filter(x=>x.key!==Number(btn.dataset.remove));if(!lines.length)lines.push(newLine());entry()}};
 $('fs-wo-post').onclick=post;
 updateTotal();
}
async function saveReason(){
 const el=$('fs-wo-reason-new');if(!el)return;
 const name=el.value.trim();
 if(!name){$('fs-wo-reason-new-wrap').hidden=true;return;}
 const existing=reasons.find(x=>x.toLowerCase()===name.toLowerCase());
 if(existing){reason=existing;description=$('fs-wo-description')?.value??description;entry();return;}
 try{
  const {data,error}=await db().rpc('fs_add_inventory_writeoff_reason',{p_company:company(),p_reason:name});
  if(error)throw error;
  reasons.push(data);reason=data;
  description=$('fs-wo-description')?.value??description;
  entry();
 }catch(e){notice(e.message)}
}
async function handleLine(e){
 const tr=e.target.closest('tr[data-key]');if(!tr)return;
 const row=lines.find(x=>x.key===Number(tr.dataset.key));if(!row)return;
 const key=e.target.dataset.field;if(!key)return;
 row[key]=e.target.value;
 if(key==='kind'){row.item_id='';row.cost=null;description=$('fs-wo-description').value;entry();return}
 if(key==='item_id'){row.cost=null;if(row.item_id)await quote(row);}
 if(key==='quantity'){tr.querySelector('[data-total]').textContent=row.cost===null?'—':money(Number(row.quantity)*row.cost);updateTotal()}
}
async function quote(row){
 const key=row.key,id=row.item_id;
 try{
  const {data,error}=await db().rpc('fs_inventory_writeoff_quote',{p_company:company(),p_kind:row.kind,p_item:id});
  if(error)throw error;if(row.item_id!==id)return;
  row.cost=Number(data);
  const tr=shell().querySelector('tr[data-key="'+key+'"]');if(tr){tr.querySelector('[data-cost]').textContent=money(row.cost);tr.querySelector('[data-total]').textContent=money(row.cost*Number(row.quantity))}
  updateTotal();
 }catch(e){row.cost=null;notice('Cost unavailable: '+e.message)}
}
function updateTotal(){const el=$('fs-wo-grand');if(el)el.textContent='Total Write-Off: KES '+money(lines.reduce((a,x)=>a+Number(x.quantity||0)*Number(x.cost||0),0))}
async function post(){
 if(busy)return;
 const rows=lines.map(x=>({kind:x.kind,item_id:x.item_id,date:x.date,quantity:Number(x.quantity)}));
 if(!reason||rows.some(x=>!x.item_id||!x.date||!(x.quantity>0))){notice('Enter a reason and complete all item rows.');return}
 if(lines.some(x=>x.cost===null)){notice('All unit costs must calculate before posting.');return}
 if(!confirm(editingId?'Save changes to this posted write-off? The stock movements and variances will be recalculated.':'Post this inventory write-off? Stock movements and variances will be updated.'))return;
 busy=true;const btn=$('fs-wo-post');btn.disabled=true;
 try{
 const {error}=editingId?await db().rpc('fs_edit_inventory_writeoff',{p_company:company(),p_writeoff:editingId,p_reason:reason,p_description:description,p_rows:rows}):await db().rpc('fs_post_inventory_writeoff',{p_company:company(),p_reason:reason,p_description:description,p_rows:rows});
 if(error)throw error;
 const wasEditing=Boolean(editingId);await load();msg=wasEditing?'Write-Off updated successfully.':'Write-Off posted successfully.';list();
 }catch(e){notice(e.message)}finally{busy=false;if($('fs-wo-post'))$('fs-wo-post').disabled=false}
}
async function detail(id){
 const selected=records.find(x=>x.id===id);if(!selected)return;
 const {data,error}=await db().from('fs_inventory_writeoff_lines').select('line_date,kind,item_id,item_name,quantity,unit_cost,total_amount').eq('company_id',company()).eq('writeoff_id',id).order('line_date');
 if(error){notice(error.message);return}
 shell().innerHTML='<div id="fs-wo-panel"><div class="fs-wo-head"><h2>'+esc(selected.reference)+' · Posted</h2><button id="fs-wo-back">×</button></div><div class="fs-wo-body"><p><strong>Reason:</strong> '+esc(selected.reason)+'</p><p><strong>Description:</strong> '+esc(selected.description)+'</p><div class="fs-wo-table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Item</th><th>Qty</th><th>Unit cost</th><th>Total</th></tr></thead><tbody>'+(data||[]).map(x=>'<tr><td>'+esc(x.line_date)+'</td><td>'+esc(x.kind==='menu'?'Menu Item':'Purchase Item')+'</td><td>'+esc(x.item_name)+'</td><td>'+qty(x.quantity)+'</td><td>'+money(x.unit_cost)+'</td><td>'+money(x.total_amount)+'</td></tr>').join('')+'</tbody></table></div><p class="fs-wo-summary">Total: KES '+money(selected.total_amount)+'</p><div class="fs-wo-actions"><button id="fs-wo-return">Back to Records</button><button id="fs-wo-delete">Delete</button><button id="fs-wo-edit" class="fs-wo-primary">Edit Write-Off</button></div></div></div>';
 $('fs-wo-back').onclick=list;$('fs-wo-return').onclick=list;
 $('fs-wo-edit').onclick=async()=>{
   editingId=id;reason=selected.reason;description=selected.description||'';
   lines=(data||[]).map(x=>({key:++seq,date:x.line_date,kind:x.kind,item_id:x.item_id,quantity:Number(x.quantity),cost:Number(x.unit_cost)}));
   if(!lines.length)lines=[newLine()];
   msg='';entry();
   // Refresh displayed prices to match the existing posting valuation rules.
   await Promise.all(lines.filter(x=>x.item_id).map(x=>quote(x)));
 };
 $('fs-wo-delete').onclick=async()=>{
   if(busy)return;
   if(!confirm('Delete write-off '+selected.reference+'? Its inventory deductions will be removed from Inventory Movement and the Variance Report. The original details are retained in the audit history.'))return;
   busy=true;const btn=$('fs-wo-delete');btn.disabled=true;
   try{
     const {error}=await db().rpc('fs_delete_inventory_writeoff',{p_company:company(),p_writeoff:id});
     if(error)throw error;
     await load();msg='Write-Off deleted. Its inventory movement has been reversed.';list();
   }catch(e){notice(e.message)}
   finally{busy=false;if($('fs-wo-delete'))$('fs-wo-delete').disabled=false}
 };
}
window.finsightOpenWriteOffRecords=async()=>{
 if(shown){list();return}
 shell().innerHTML='<div id="fs-wo-panel" style="padding:24px">Loading Write-Off Records...</div>';shown=true;
 try{await load();msg='';list()}catch(e){shell().innerHTML='<div id="fs-wo-panel" style="padding:24px"><p class="fs-wo-error">'+esc(e.message)+'</p><button id="fs-wo-close">Close</button></div>';$('fs-wo-close').onclick=close}
};
})();