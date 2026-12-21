/* FinSight Storages & stock alerts — standalone module, no legacy screen replacement */
(function(){
'use strict';
if(window.__fsStoragesV1)return;window.__fsStoragesV1=true;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const cash=n=>Number(n||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
const num=n=>Number(n||0).toLocaleString('en-KE',{maximumFractionDigits:3});
const date=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const db=()=>window.finsightSupabase;
const cid=()=>window.finsightOnline?.companyId||window.finsightOnline?.company?.id;
const role=()=>String(window.finsightOnline?.role||window.finsightOnline?.profile?.role||'').toLowerCase();
const manager=()=>['owner','admin','accountant'].includes(role());
const officialApprover=()=>['owner','admin'].includes(role());
let state=null,items=[],activeTab='balances',clerkDetails=null,alerts=[],bellTimer=null,storeFilter='',busy=false;
const storageBy=id=>(state?.storages||[]).find(x=>x.id===id)?.name||'Storage';
const byItem=id=>items.find(x=>x.id===id)?.name||'Purchase Item';
function setup(){
 if($('fs-storage-style'))return;
 let css=document.createElement('style');css.id='fs-storage-style';css.textContent=`
#fs-storage-overlay{position:fixed;inset:0;z-index:29990;background:#1d163d91;display:flex;align-items:center;justify-content:center;padding:clamp(6px,1.2vw,16px)}
#fs-storage-overlay *{box-sizing:border-box}
#fs-storage-panel{width:min(1100px,98vw);max-height:calc(100dvh - 24px);overflow:auto;background:var(--card,#fff);color:var(--text,#232038);border-radius:12px;box-shadow:0 20px 60px #10102050}
#fs-storage-panel.fs-storage-workspace{width:min(1720px,99.5vw);height:calc(100dvh - 24px);max-height:calc(100dvh - 12px)}
.fs-storage-head{background:#eae5f7;color:#352a52;padding:16px 24px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.fs-storage-head h2{font-size:20px;margin:0}.fs-storage-content{padding:22px 26px;min-height:calc(100% - 75px)}
.fs-storage-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
#fs-storage-overlay button,#fs-storage-bell button{font:inherit;border:1px solid #cdc3e1;border-radius:7px;padding:8px 12px;background:var(--card,#fff);color:inherit;cursor:pointer}
#fs-storage-overlay button:disabled{opacity:.5;cursor:wait}
#fs-storage-overlay .fs-storage-primary{background:#5b4782;color:white;border-color:#5b4782}
.fs-storage-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:11px;margin-bottom:16px}
.fs-storage-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:13px;font-weight:600}
#fs-storage-overlay input,#fs-storage-overlay select,#fs-storage-overlay textarea{padding:9px;border:1px solid #cfd1da;border-radius:6px;font:inherit;min-width:0;width:100%;background:var(--card,#fff);color:inherit}
.fs-storage-table{overflow:auto;max-height:50vh}.fs-storage-table table{width:100%;border-collapse:collapse}
.fs-storage-table th{background:#eeeaf9;text-align:left;font-size:12px;padding:9px;position:sticky;top:0}
.fs-storage-table td{padding:8px;font-size:13px;border-bottom:1px solid #e7e3ef}
.fs-storage-table tr:hover{background:#f7f4fe}
.fs-storage-foot{padding:12px 0;display:flex;gap:10px;align-items:center;justify-content:flex-end}
.fs-storage-msg{color:#9c2e32;min-height:20px;font-size:13px;margin:8px 0}
.fs-storage-hint{font-size:12px;color:var(--muted,#67708b)}
.fs-storage-banner{padding:12px;border:1px solid #e1d9ef;border-radius:8px;background:#f5f2fd;margin-bottom:12px}
#fs-storage-bell{position:relative;display:inline-flex;align-items:center}
#fs-storage-bell-toggle{background:transparent!important;border:0!important;position:relative;cursor:pointer;font-size:23px;padding:4px 11px}
#fs-storage-bell-badge{position:absolute;top:-1px;right:0;background:#d62236;color:#fff;border-radius:40px;font-size:11px;font-weight:800;padding:1px 5px}
#fs-storage-bell-menu{position:absolute;right:0;top:42px;width:min(390px,90vw);max-height:460px;overflow:auto;background:var(--card,#fff);color:var(--text,#253047);border:1px solid #ddd5ec;box-shadow:0 12px 40px #0003;border-radius:11px;padding:13px;z-index:25000}
#fs-storage-bell-menu[hidden]{display:none}
.fs-storage-alert{padding:10px;border-bottom:1px solid #e6e2f0;cursor:pointer}
.fs-storage-alert.unread{background:#fff4f4}
.fs-storage-alert strong{display:block;font-size:13px}
.fs-storage-alert p{margin:4px 0;font-size:12px}
@keyframes fsStorageShake{0%,72%,100%{transform:rotate(0)}78%{transform:rotate(13deg)}84%{transform:rotate(-12deg)}90%{transform:rotate(8deg)}96%{transform:rotate(-5deg)}}
#fs-storage-bell.shake #fs-storage-bell-toggle{animation:fsStorageShake 2.8s infinite;transform-origin:50% 10%}
`;document.head.appendChild(css);
}
function box(){setup();let el=$('fs-storage-overlay');if(!el){el=document.createElement('div');el.id='fs-storage-overlay';el.onclick=e=>{if(e.target===el)el.remove()};document.body.appendChild(el)}return el}
const close=()=>$('fs-storage-overlay')?.remove();
const field=(name,id,value='',type='text')=>'<label class="fs-storage-field">'+esc(name)+'<input type="'+type+'" id="'+esc(id)+'" value="'+esc(value)+'"></label>';
const select=(name,id,options,value)=>'<label class="fs-storage-field">'+esc(name)+'<select id="'+esc(id)+'">'+options.map(x=>'<option value="'+esc(x.value)+'"'+(value===x.value?' selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></label>';
const opts=()=>[...(state?.storages||[]).filter(x=>x.is_active).map(x=>({value:x.id,label:x.name}))];
const itemOpts=()=>items.map(x=>({value:x.id,label:x.name+' ('+(x.unit||'Unit')+')'}));
const ctrl=id=>$(id)?.value||'';
const formatErr=e=>String(e?.message||e||'Unable to complete action');
async function rpc(name,args){const {data,error}=await db().rpc(name,args);if(error)throw error;return data}
async function load(){
 if(!cid()||!db())throw Error('Choose a company first');
 const [d,it]=await Promise.all([
 rpc('fs_storage_dashboard',{p_company:cid()}),
 db().from('stock_items').select('id,name,unit,unit_cost,is_active').eq('company_id',cid()).eq('is_active',true).order('name').limit(1000)
 ]);
 if(it.error)throw it.error;state=d;items=it.data||[];
 if(clerkDetails){state.stocktakes=await rpc('fs_storage_clerk_takes',{p_company:cid(),p_staff_id:clerkDetails.staffId,p_pin:clerkDetails.pin})||[];}
}
function modal(title,body){
 box().innerHTML='<div id="fs-storage-panel" class="'+(title==='Storages'?'fs-storage-workspace':'')+'"><div class="fs-storage-head"><h2>'+esc(title)+'</h2><button id="fs-storage-close">×</button></div><div class="fs-storage-content">'+body+'<p class="fs-storage-msg" id="fs-storage-msg"></p></div></div>';
 $('fs-storage-close').onclick=close;
}
function message(e){const m=$('fs-storage-msg');if(m)m.textContent=formatErr(e)}
async function execute(action,success){
 if(busy)return;busy=true;
 const buttons=[...document.querySelectorAll('#fs-storage-panel button')];buttons.forEach(x=>x.disabled=true);
 try{await action();await load();if(typeof success==='function')success();else{activeTab='balances';main()}}
 catch(e){message(e)}finally{busy=false;buttons.forEach(x=>{if(x.isConnected)x.disabled=false});loadBell().catch(()=>{})}
}
const pill=(s,isactive)=>'<button type="button" class="'+(isactive?'fs-storage-primary':'')+'" data-fs-tab="'+s+'">'+({balances:'Stock Balances',transfers:'Transfer History',reorder:'Reorder Levels',setup:'Setup'}[s])+'</button>';
function main(){
 let tabs=['balances','transfers','reorder','setup'];if(!manager())tabs=['balances'];
 modal('Storages','<div class="fs-storage-actions">'+tabs.map(t=>pill(t,activeTab===t)).join('')+'</div><div id="fs-storage-view"></div>');
 document.querySelectorAll('[data-fs-tab]').forEach(b=>b.onclick=()=>{activeTab=b.dataset.fsTab;main()});
 const view=$('fs-storage-view');if(!view)return;
 if(activeTab==='setup')viewSetup(view);
 else if(activeTab==='transfers')viewTransfers(view);
 else if(activeTab==='reorder')viewReorder(view);
 else viewBalances(view);
}
function notActive(){
 return !state?.settings?.activated_on?'<div class="fs-storage-banner"><b>Storage balances not activated.</b> Configure storages and verify opening allocations first. Existing Inventory & COGS and P&L remain unchanged.</div>':'';
}
function viewBalances(view){
 const optsStore=[{value:'',label:'All Storages'},...opts()];
 view.innerHTML=notActive()+'<div class="fs-storage-actions">'+
 (manager()?'<button class="fs-storage-primary" id="fs-storage-new-transfer">+ Transfer Stock</button><button id="fs-storage-new-storage">+ Add Storage</button>':'')+
 '</div><div class="fs-storage-fields">'+select('Storage','fs-storage-filter',optsStore,storeFilter)+'</div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Storage</th><th>Purchase Item</th><th>Qty</th><th>Unit</th><th>Unit Cost</th><th>Stock Value</th></tr></thead><tbody id="fs-storage-rows"></tbody></table></div>';
 const draw=()=>{
  const data=(state.balances||[]).filter(x=>!storeFilter||x.storage_id===storeFilter);
  $('fs-storage-rows').innerHTML=data.length?data.map(x=>'<tr><td>'+esc(x.storage_name)+'</td><td>'+esc(x.item_name)+'</td><td>'+num(x.quantity)+'</td><td>'+esc(x.unit)+'</td><td>'+cash(x.unit_cost)+'</td><td>'+cash(x.quantity*x.unit_cost)+'</td></tr>').join(''):'<tr><td colspan="6">No active storage balances yet.</td></tr>';
 };
 $('fs-storage-filter').onchange=e=>{storeFilter=e.target.value;draw()};draw();
 if($('fs-storage-new-storage'))$('fs-storage-new-storage').onclick=createStorage;
 if($('fs-storage-new-transfer'))$('fs-storage-new-transfer').onclick=transferForm;
}
function createStorage(){
 modal('Add Storage','<div class="fs-storage-fields">'+field('Storage Name','fs-storage-name')+'</div><div class="fs-storage-foot"><button id="fs-storage-save" class="fs-storage-primary">Save Storage</button></div>');
 $('fs-storage-save').onclick=()=>execute(()=>rpc('fs_storage_create',{p_company:cid(),p_name:ctrl('fs-storage-name')}),()=>{activeTab='setup';main()});
}
function viewSetup(view){
 const ss=state.settings||{},active=!!ss.activated_on;
 view.innerHTML='<div class="fs-storage-banner">Opening allocations must match verified company stock. Transfers and alerts start after activation. No historical P&L entries are changed.</div>'+
 '<div class="fs-storage-actions"><button id="fs-storage-add-location">+ Add Storage</button></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Storage</th><th>Status</th><th>Allocated Lines</th></tr></thead><tbody>'+
 (state.storages||[]).map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+(x.is_active?'Active':'Inactive')+'</td><td>'+((state.openings||[]).filter(y=>y.storage_id===x.id).length)+'</td></tr>').join('')+
 '</tbody></table></div><h3>Opening Setup</h3>'+
 (active?'<div class="fs-storage-banner"><b>Activated from '+esc(ss.activated_on)+'.</b> Receiving: '+esc(storageBy(ss.default_receiving))+'. Consumption: '+esc(storageBy(ss.default_consuming))+'. Opening allocations are locked.</div>':
 '<div class="fs-storage-fields">'+field('Opening Date','fs-storage-cutover',date(),'date')+select('Initial Storage','fs-storage-default',opts())+'</div>'+
 '<div class="fs-storage-actions"><button id="fs-storage-seed">Load Verified Company Opening Balances</button><button id="fs-storage-allocate">Adjust Allocation</button></div>'+
 '<div class="fs-storage-fields">'+select('Purchases Received In','fs-storage-receiving',opts())+select('Recipe Consumption From','fs-storage-consuming',opts())+'</div>'+
 '<div class="fs-storage-foot"><button class="fs-storage-primary" id="fs-storage-activate">Verify & Activate Storages</button></div>'+
 '<p class="fs-storage-hint">This compares every active Purchase Item across storages with consolidated inventory for the selected opening date. Any mismatch blocks activation.</p>');
 $('fs-storage-add-location').onclick=createStorage;
 if(active)return;
 $('fs-storage-seed').onclick=()=>{if(!confirm('Import all currently verified stock quantities into the selected initial storage? Existing opening allocations in that storage will be updated.'))return;execute(()=>rpc('fs_storage_seed_openings',{p_company:cid(),p_date:ctrl('fs-storage-cutover'),p_storage:ctrl('fs-storage-default')}),()=>{activeTab='setup';main()})};
 $('fs-storage-allocate').onclick=allocateForm;
 $('fs-storage-activate').onclick=()=>{
 const args={p_company:cid(),p_date:ctrl('fs-storage-cutover'),p_receiving:ctrl('fs-storage-receiving'),p_consuming:ctrl('fs-storage-consuming')};
 if(!confirm('Activate storage-level accounting from this date? The total opening for every item must match existing consolidated stock.'))return;
 execute(()=>rpc('fs_storage_activate',args),()=>{activeTab='balances';main()});
 };
}
function allocateForm(){
 if(!opts().length||!items.length)return message('Create a storage and Purchase Items first.');
 const o=state?.settings||{};
 modal('Allocate Opening Stock','<div class="fs-storage-banner">Move part of an item opening balance from one storage to another. Set each storage quantity; FinSight will check the company-wide total at activation.</div>'+
 '<div class="fs-storage-fields">'+select('Storage','fs-allocate-storage',opts())+select('Item','fs-allocate-item',itemOpts())+field('Quantity','fs-allocate-qty','0','number')+'</div>'+
 '<div class="fs-storage-foot"><button class="fs-storage-primary" id="fs-allocate-save">Save Opening Allocation</button></div>');
 const updateOpening=()=>{const line=(state.openings||[]).find(x=>x.storage_id===ctrl('fs-allocate-storage')&&x.stock_item_id===ctrl('fs-allocate-item'));$('fs-allocate-qty').value=line?.quantity??0};
 $('fs-allocate-storage').onchange=updateOpening;$('fs-allocate-item').onchange=updateOpening;updateOpening();
 $('fs-allocate-save').onclick=()=>execute(()=>rpc('fs_storage_set_opening',{p_company:cid(),p_storage:ctrl('fs-allocate-storage'),p_rows:[{stock_item_id:ctrl('fs-allocate-item'),quantity:Number(ctrl('fs-allocate-qty'))}]}),()=>{activeTab='setup';main()});
}
function transferForm(){
 if(!state.settings?.activated_on)return message('Activate verified opening allocations first.');
 if(opts().length<2)return message('Add at least two storages first.');
 let rows=[{item:items[0]?.id||'',qty:1}];
 let header={date:date(),from:opts()[0]?.value||'',to:opts()[1]?.value||'',note:''};
 const body=()=>'<div class="fs-storage-fields">'+field('Transfer Date','fs-trans-date',header.date,'date')+
 select('From Storage','fs-trans-from',opts(),header.from)+select('To Storage','fs-trans-to',opts(),header.to)+field('Description','fs-trans-note',header.note)+'</div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Purchase Item</th><th>Quantity</th><th></th></tr></thead><tbody id="fs-trans-lines">'+rows.map((x,i)=>'<tr><td><select data-t-item="'+i+'">'+itemOpts().map(y=>'<option value="'+esc(y.value)+'"'+(y.value===x.item?' selected':'')+'>'+esc(y.label)+'</option>').join('')+'</select></td><td><input data-t-qty="'+i+'" type="number" min="0.000001" step="any" value="'+esc(x.qty)+'"></td><td><button data-t-del="'+i+'">×</button></td></tr>').join('')+'</tbody></table></div>'+
 '<div class="fs-storage-foot"><button id="fs-trans-add">+ Add Row</button><button class="fs-storage-primary" id="fs-trans-post">Post Transfer</button></div>';
 const render=()=>{modal('Stock Transfer',body());
 const sync=()=>{header={date:ctrl('fs-trans-date'),from:ctrl('fs-trans-from'),to:ctrl('fs-trans-to'),note:ctrl('fs-trans-note')};rows.forEach((x,i)=>{const it=document.querySelector('[data-t-item="'+i+'"]'),q=document.querySelector('[data-t-qty="'+i+'"]');if(it)x.item=it.value;if(q)x.qty=Number(q.value)})};
 document.querySelectorAll('[data-t-item],[data-t-qty]').forEach(el=>el.onchange=sync);
 document.querySelectorAll('[data-t-del]').forEach(el=>el.onclick=()=>{sync();rows.splice(Number(el.dataset.tDel),1);if(!rows.length)rows.push({item:items[0]?.id||'',qty:1});render()});
 $('fs-trans-add').onclick=()=>{sync();rows.push({item:items[0]?.id||'',qty:1});render()};
 $('fs-trans-post').onclick=()=>{sync();const args={p_company:cid(),p_date:ctrl('fs-trans-date'),p_from:ctrl('fs-trans-from'),p_to:ctrl('fs-trans-to'),p_note:ctrl('fs-trans-note'),p_rows:rows.map(x=>({stock_item_id:x.item,quantity:x.qty}))};
 if(args.p_from===args.p_to)return message('Choose different source and destination storages.');
 if(!confirm('Post this stock transfer? This changes storage balances but not total company inventory.'))return;
 execute(()=>rpc('fs_storage_transfer',args),()=>{activeTab='transfers';main()});
 };};render();
}
function viewTransfers(view){
 view.innerHTML=notActive()+'<div class="fs-storage-actions"><button id="fs-transfer-new" class="fs-storage-primary">+ New Transfer</button></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Date</th><th>Reference</th><th>From</th><th>To</th><th>Description</th></tr></thead><tbody>'+
 (state.transfers||[]).map(t=>'<tr data-fs-transfer="'+esc(t.id)+'" style="cursor:pointer"><td>'+esc(t.transfer_date)+'</td><td>'+esc(t.reference)+'</td><td>'+esc(storageBy(t.from_storage))+'</td><td>'+esc(storageBy(t.to_storage))+'</td><td>'+esc(t.note)+'</td></tr>').join('')+
 '</tbody></table></div>';
 $('fs-transfer-new').onclick=transferForm;
 view.querySelectorAll('[data-fs-transfer]').forEach(tr=>tr.onclick=()=>openTransferDetail(tr.dataset.fsTransfer));
}
async function openTransferDetail(id){
 try{
  const d=await rpc('fs_storage_transfer_detail',{p_company:cid(),p_transfer:id});
  const t=d.header;
  modal('Transfer '+t.reference,'<div class="fs-storage-banner">'+esc(t.transfer_date)+' · '+esc(storageBy(t.from_storage))+' → '+esc(storageBy(t.to_storage))+'<p>'+esc(t.note||'')+'</p></div><div class="fs-storage-table"><table><thead><tr><th>Item</th><th>Quantity</th><th>Unit Cost</th><th>Value</th></tr></thead><tbody>'+
  (d.lines||[]).map(x=>'<tr><td>'+esc(x.item)+'</td><td>'+num(x.quantity)+' '+esc(x.unit)+'</td><td>'+cash(x.unit_cost)+'</td><td>'+cash(x.total)+'</td></tr>').join('')+
  '</tbody></table></div><div class="fs-storage-foot"><button id="fs-transfer-back">Back to Transfers</button></div>');
  $('fs-transfer-back').onclick=()=>{activeTab='transfers';main()};
 }catch(e){message(e)}
}
function viewReorder(view){
 view.innerHTML=notActive()+'<div class="fs-storage-actions"><button class="fs-storage-primary" id="fs-reorder-new">Set Reorder Level</button><button id="fs-reorder-bulk">Configure All Items</button></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Storage</th><th>Purchase Item</th><th>Reorder At</th><th>Current Qty</th><th>Status</th></tr></thead><tbody>'+
 (state.reorder_levels||[]).map(x=>{const v=(state.balances||[]).find(b=>b.stock_item_id===x.stock_item_id&&b.storage_id===x.storage_id);return '<tr><td>'+esc(storageBy(x.storage_id))+'</td><td>'+esc(byItem(x.stock_item_id))+'</td><td>'+num(x.reorder_level)+'</td><td>'+num(v?.quantity)+'</td><td>'+(!v?'Not Active':v.quantity<=0?'Out of Stock':Number(v.quantity)<=Number(x.reorder_level)?'Low Stock':'Normal')+'</td></tr>'}).join('')+'</tbody></table></div>';
 $('fs-reorder-bulk').onclick=bulkReorderForm;
 $('fs-reorder-new').onclick=()=>{
 if(!opts().length||!items.length)return message('Set up storages first.');
 modal('Set Reorder Level','<div class="fs-storage-fields">'+select('Storage','fs-reorder-storage',opts())+select('Purchase Item','fs-reorder-item',itemOpts())+field('Reorder Level','fs-reorder-level','0','number')+'</div><div class="fs-storage-foot"><button id="fs-reorder-save" class="fs-storage-primary">Save Level</button></div>');
 $('fs-reorder-save').onclick=()=>execute(()=>rpc('fs_storage_set_reorder',{p_company:cid(),p_storage:ctrl('fs-reorder-storage'),p_item:ctrl('fs-reorder-item'),p_level:Number(ctrl('fs-reorder-level'))}),()=>{activeTab='reorder';main()});
 };
}
function bulkReorderForm(){
 if(!opts().length||!items.length)return message('Create storages and Purchase Items first.');
 const render=storage=>{
  modal('Reorder Levels by Storage','<div class="fs-storage-fields">'+select('Storage','fs-bulk-storage',opts(),storage)+'</div>'+
   '<div class="fs-storage-hint">Blank means no reorder alert. Zero means an alert when stock is out. Changes apply only to the selected storage.</div>'+
   '<div class="fs-storage-table"><table><thead><tr><th>Purchase Item</th><th>Unit</th><th>Reorder Level</th></tr></thead><tbody>'+
   items.map(x=>{const v=(state.reorder_levels||[]).find(y=>y.storage_id===storage&&y.stock_item_id===x.id);
   return '<tr data-fs-bulk-item="'+esc(x.id)+'"><td>'+esc(x.name)+'</td><td>'+esc(x.unit||'Unit')+'</td><td><input type="number" min="0" step="any" value="'+(v?esc(v.reorder_level):'')+'" placeholder="Not configured"></td></tr>'}).join('')+
   '</tbody></table></div><div class="fs-storage-foot"><button id="fs-bulk-save" class="fs-storage-primary">Save Reorder Levels</button></div>');
  $('fs-bulk-storage').onchange=e=>render(e.target.value);
  $('fs-bulk-save').onclick=()=>{
   const rows=[...document.querySelectorAll('[data-fs-bulk-item]')].map(tr=>({stock_item_id:tr.dataset.fsBulkItem,level:tr.querySelector('input').value.trim()===''?null:Number(tr.querySelector('input').value)}));
   if(rows.some(x=>x.level!==null&&(!Number.isFinite(x.level)||x.level<0)))return message('Reorder levels cannot be negative.');
   execute(()=>rpc('fs_storage_reorder_bulk',{p_company:cid(),p_storage:ctrl('fs-bulk-storage'),p_rows:rows}),()=>{activeTab='reorder';main()});
  };
 };render(opts()[0].value);
}
function showTakeList(){modal('Storage Stock Takes','<div id="fs-storage-view"></div>');viewTakes($('fs-storage-view'))}
function viewTakes(view){
 let list=(state.stocktakes||[]).filter(x=>manager()||clerkDetails&&(!x.staff_id||x.staff_id===clerkDetails.staffId));
 view.innerHTML=notActive()+'<div class="fs-storage-actions"><button id="fs-take-new" class="fs-storage-primary">+ New Storage Stock Take</button></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Stock Date</th><th>Storage</th><th>Status</th><th>Note</th><th>Action</th></tr></thead><tbody>'+
 list.map(t=>'<tr><td>'+esc(t.stock_date)+'</td><td>'+esc(storageBy(t.storage_id))+'</td><td>'+esc(t.status)+'</td><td>'+esc(t.note)+'</td><td>'+((t.status==='Draft'||t.status==='Returned')?'<button data-fs-t-edit="'+esc(t.id)+'">Continue</button>':(t.status==='Pending'&&manager())?'<button data-fs-t-review="'+esc(t.id)+'">Review</button>':'')+'</td></tr>').join('')+
 '</tbody></table></div>'+
 (officialApprover()?'<div class="fs-storage-foot"><button id="fs-storage-post-close">Post Consolidated Closing Stock</button></div>':'');
 $('fs-take-new').onclick=()=>stocktakeForm();
 document.querySelectorAll('[data-fs-t-edit]').forEach(b=>b.onclick=()=>stocktakeForm(list.find(x=>x.id===b.dataset.fsTEdit)));
 document.querySelectorAll('[data-fs-t-review]').forEach(b=>b.onclick=()=>reviewForm(list.find(x=>x.id===b.dataset.fsTReview)));
 if($('fs-storage-post-close'))$('fs-storage-post-close').onclick=()=>{
 modal('Consolidate Approved Stock Takes','<div class="fs-storage-banner">All active storages must have approved complete physical counts on the same date. Once posted, their summed quantities become the official company closing stock and feed the existing COGS/P&L.</div><div class="fs-storage-fields">'+field('Closing Stock Date','fs-consolidate-date',date(),'date')+'</div><div class="fs-storage-foot"><button class="fs-storage-primary" id="fs-consolidate-post">Post Consolidated Closing</button></div>');
 $('fs-consolidate-post').onclick=()=>{if(!confirm('Post official consolidated closing stock for this date? This updates the existing company-wide inventory and P&L.'))return;execute(()=>rpc('fs_storage_post_consolidated',{p_company:cid(),p_date:ctrl('fs-consolidate-date')}),()=>{showTakeList();document.dispatchEvent(new Event('finsight:storage-stocktake-updated'))})};
 };
}
async function stocktakeForm(existing=null){
 if(!state?.settings?.activated_on)return message('Activate verified storage balances first.');
 let previous=[];
 if(existing){try{previous=await rpc('fs_storage_take_lines',{p_company:cid(),p_take:existing.id,p_staff_id:clerkDetails?.staffId||null,p_pin:clerkDetails?.pin||null})||[]}catch(e){return message(e)}}
 // Keep existing rows and allow fresh count rows to be entered manually.
 const options=itemOpts();
 modal(existing?'Continue Storage Stock Take':'New Storage Stock Take','<div class="fs-storage-fields">'+
 select('Storage','fs-take-storage',opts(),existing?.storage_id)+
 field('Stock Date','fs-take-date',existing?.stock_date||date(),'date')+
 field('Notes','fs-take-note',existing?.note||'')+'</div>'+
 '<p class="fs-storage-hint">Enter the physical quantity in the selected storage. Use the full count of all purchase items when preparing a company-wide closing stock.</p>'+
 '<div class="fs-storage-actions"><button id="fs-take-csv-template">Download CSV Template</button><button id="fs-take-csv-import">Upload Stock Take CSV</button><input id="fs-take-csv-file" type="file" accept=".csv,text/csv" style="display:none"></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Purchase Item</th><th>Physical Qty</th><th>Unit</th></tr></thead><tbody>'+
 items.map(x=>{const v=previous.find(y=>y.stock_item_id===x.id);return '<tr data-take-stock="'+esc(x.id)+'"><td>'+esc(x.name)+'</td><td><input type="number" step="any" min="0" class="fs-take-qty" value="'+(v?esc(v.quantity):'')+'" placeholder="Uncounted"></td><td>'+esc(x.unit)+'</td></tr>'}).join('')+
 '</tbody></table></div><div class="fs-storage-foot"><button id="fs-take-save">Save Draft</button><button id="fs-take-submit" class="fs-storage-primary">Submit for Approval</button></div>');
 if(existing)$('fs-take-storage').disabled=true;
 $('fs-take-csv-template').onclick=()=>{
   const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
   const rows=[['Item','Unit','Opening Stock','Closing Stock','Comment'],...items.map(x=>[x.name,x.unit||'Unit','','',''])];
   const csv='\\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\\r\\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
   const link=document.createElement('a');link.href=url;link.download='FinSight_Storage_Stock_Take.csv';
   document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 $('fs-take-csv-import').onclick=()=>$('fs-take-csv-file')?.click();
 $('fs-take-csv-file').onchange=async event=>{
   const file=event.target.files?.[0];if(!file)return;
   try{
     const content=(await file.text()).replace(/^\\uFEFF/,'');
     const parse=text=>{
       const all=[];let row=[],val='',quoted=false;
       for(let i=0;i<text.length;i++){
         const c=text[i];
         if(c==='"'){if(quoted&&text[i+1]==='"'){val+='"';i++}else quoted=!quoted}
         else if(c===','&&!quoted){row.push(val);val=''}
         else if((c==='\\n'||c==='\\r')&&!quoted){if(c==='\\r'&&text[i+1]==='\\n')i++;row.push(val);if(row.some(x=>String(x).trim()))all.push(row);row=[];val=''}
         else val+=c;
       }
       row.push(val);if(row.some(x=>String(x).trim()))all.push(row);return all;
     };
     const data=parse(content);if(data.length<2)throw Error('The CSV has no stock quantities.');
     const headers=data.shift().map(x=>String(x).trim().toLowerCase());
     const itemCol=headers.indexOf('item');
     const qtyCol=['closing stock','physical quantity','quantity'].map(x=>headers.indexOf(x)).find(i=>i>=0);
     if(itemCol<0||qtyCol===undefined)throw Error('CSV requires Item and Closing Stock (or Physical Quantity) columns.');
     const byName=new Map(items.map(x=>[x.name.trim().toLowerCase(),x]));
     const seen=new Set();let filled=0;
     for(const [i,row] of data.entries()){
       const label=String(row[itemCol]||'').trim(),value=String(row[qtyCol]||'').trim();
       if(!label||value==='')continue;
       const item=byName.get(label.toLowerCase());
       if(!item)throw Error('CSV row '+(i+2)+': Unknown stock item '+label);
       if(seen.has(item.id))throw Error('Duplicate stock item: '+label);
       if(!Number.isFinite(Number(value))||Number(value)<0)throw Error('Invalid physical quantity for '+label);
       seen.add(item.id);filled++;
     }
     if(!filled)throw Error('The CSV contains no filled physical quantities.');
     for(const row of data){
       const label=String(row[itemCol]||'').trim(),value=String(row[qtyCol]||'').trim();
       if(!label||value==='')continue;
       const item=byName.get(label.toLowerCase());
       const tr=[...document.querySelectorAll('[data-take-stock]')].find(x=>x.dataset.takeStock===item.id);
       if(tr)tr.querySelector('.fs-take-qty').value=String(Number(value));
     }
     const status=$('fs-storage-msg');if(status){status.style.color='#17633d';status.textContent=filled+' stock quantities imported. Review before submitting.'}
   }catch(e){message(e)}finally{event.target.value=''}
 };

 const doSave=action=>()=>{
 const rows=[...document.querySelectorAll('[data-take-stock]')].map(tr=>({stock_item_id:tr.dataset.takeStock,quantity:tr.querySelector('.fs-take-qty').value.trim()})).filter(x=>x.quantity!=='').map(x=>({...x,quantity:Number(x.quantity)}));
 if(!rows.length)return message('Enter at least one physical quantity.');
 if(rows.some(x=>!Number.isFinite(x.quantity)||x.quantity<0))return message('Invalid quantity.');
 if(action==='submit'&&!confirm('Submit this storage stock take for approval?'))return;
 const args={p_company:cid(),p_storage:ctrl('fs-take-storage'),p_stock_date:ctrl('fs-take-date'),p_note:ctrl('fs-take-note'),p_rows:rows,p_action:action,p_id:existing?.id||null,p_staff_id:clerkDetails?.staffId||null,p_pin:clerkDetails?.pin||null};
 execute(()=>rpc('fs_storage_take_save',args),()=>{showTakeList();document.dispatchEvent(new Event('finsight:storage-stocktake-updated'))});
 };
 $('fs-take-save').onclick=doSave('draft');$('fs-take-submit').onclick=doSave('submit');
}
async function reviewForm(record){
 if(!record)return;
 modal('Review Storage Stock Take','<p>Loading count and variance…</p>');
 let detail=[],balance=[];
 try{[detail,balance]=await Promise.all([
  rpc('fs_storage_take_lines',{p_company:cid(),p_take:record.id}),
  rpc('fs_storage_balances',{p_company:cid(),p_asof:record.stock_date})
 ])}catch(e){return message(e)}
 const expected=new Map((balance||[]).filter(x=>x.storage_id===record.storage_id).map(x=>[x.stock_item_id,x]));
 let varianceTotal=0;
 const table=(detail||[]).map(l=>{
  const b=expected.get(l.stock_item_id),q=Number(b?.quantity||0),delta=Number(l.quantity)-q,value=delta*Number(l.unit_cost||0);
  varianceTotal+=value;
  return '<tr><td>'+esc(byItem(l.stock_item_id))+'</td><td>'+num(q)+'</td><td>'+num(l.quantity)+'</td><td>'+num(delta)+'</td><td>'+cash(value)+'</td></tr>';
 }).join('');
 modal('Review Storage Stock Take','<div class="fs-storage-banner"><b>'+esc(storageBy(record.storage_id))+' · '+esc(record.stock_date)+'</b><p>Verify the physical quantities and differences before approval.</p></div>'+
 '<div class="fs-storage-table"><table><thead><tr><th>Purchase Item</th><th>Expected</th><th>Physical</th><th>Variance Qty</th><th>Variance Value</th></tr></thead><tbody>'+
 table+'<tr style="font-weight:700;background:#f0ecf8"><td colspan="4" style="text-align:right">Total Variance Value</td><td>'+cash(varianceTotal)+'</td></tr></tbody></table></div>'+
 '<div class="fs-storage-fields">'+field('Review Notes / Return Reason','fs-take-review-note')+'</div><div class="fs-storage-foot"><button id="fs-take-return">Return to Clerk</button><button id="fs-take-approve" class="fs-storage-primary">Approve Stock Take</button></div>');
 const perform=action=>()=>{const note=ctrl('fs-take-review-note');if(action==='return'&&!note.trim())return message('Enter return reason.');if(!confirm(action==='approve'?'Approve physical count for this storage?':'Return count to Clerk?'))return;execute(()=>rpc('fs_storage_take_review',{p_company:cid(),p_take:record.id,p_action:action,p_note:note}),()=>{showTakeList();document.dispatchEvent(new Event('finsight:storage-stocktake-updated'))})};
 $('fs-take-return').onclick=perform('return');$('fs-take-approve').onclick=perform('approve');
}
window.finsightOpenStorages=async()=>{clerkDetails=null;activeTab='balances';box().innerHTML='<div id="fs-storage-panel" style="padding:24px">Loading Storages…</div>';try{await load();main()}catch(e){modal('Storages','<p class="fs-storage-msg">'+esc(formatErr(e))+'</p>')}};
window.finsightOpenStorageTake=async credentials=>{clerkDetails=credentials||null;activeTab='takes';box().innerHTML='<div id="fs-storage-panel" style="padding:24px">Loading Storage Stock Takes…</div>';try{await load();showTakeList()}catch(e){modal('Storages',esc(formatErr(e)))}};

window.finsightStorageStockTakeEnabled=async()=>{
 if(!cid()||!db())return false;
 const {data,error}=await db().rpc('fs_storage_status',{p_company:cid()});
 return !error&&!!data?.activated;
};
window.finsightStartStorageStockTake=async credentials=>{
 clerkDetails=credentials||null;box().innerHTML='<div id="fs-storage-panel" style="padding:24px">Loading Stock Take…</div>';
 try{await load();if(!state.settings?.activated_on){close();return false}await stocktakeForm();return true}
 catch(e){modal('Stock Take','<div class="fs-storage-msg">'+esc(formatErr(e))+'</div>');return false}
};
window.finsightExtendStockTakeHistory=async function(host,credentials){
 if(!host||!db()||!cid())return;
 try{
  const info=await rpc('fs_storage_status',{p_company:cid()});
  if(!info?.activated)return;
  const clerk=!!(credentials?.staffId&&credentials?.pin);
  const takes=clerk?await rpc('fs_storage_clerk_takes',{p_company:cid(),p_staff_id:credentials.staffId,p_pin:credentials.pin})
    :(await rpc('fs_storage_dashboard',{p_company:cid()})).stocktakes;
  if(!host.isConnected)return;
  host.querySelector('#fs-storage-history-inline')?.remove();
  if(!(takes||[]).length)return;
  const section=document.createElement('div');section.id='fs-storage-history-inline';
  section.innerHTML='<h4>Storage Stock Takes</h4><table><thead><tr><th>Date</th><th>Storage</th><th>Status</th><th>Action</th></tr></thead><tbody>'+
   (takes||[]).map(t=>'<tr><td>'+esc(t.stock_date)+'</td><td>'+esc((info.storages||[]).find(x=>x.id===t.storage_id)?.name||'Storage')+'</td><td>'+esc(t.status)+'</td><td>'+
   (['Draft','Returned'].includes(t.status)?'<button type="button" class="btn" data-storage-continue="'+esc(t.id)+'">Continue</button>':(t.status==='Pending'&&manager())?'<button type="button" class="btn" data-storage-review="'+esc(t.id)+'">Review</button>':'')+
   '</td></tr>').join('')+'</tbody></table>';
  host.appendChild(section);
  section.querySelectorAll('[data-storage-continue]').forEach(b=>b.onclick=()=>window.finsightOpenStorageTakeItem(b.dataset.storageContinue,credentials));
  section.querySelectorAll('[data-storage-review]').forEach(b=>b.onclick=()=>window.finsightReviewStorageTake(b.dataset.storageReview));
 }catch(e){console.warn('Storage stock-take history:',e.message)}
};
window.finsightOpenStorageTakeItem=async function(id,credentials){
 clerkDetails=credentials||null;box().innerHTML='<div id="fs-storage-panel" style="padding:24px">Loading Stock Take…</div>';
 try{await load();const item=(state.stocktakes||[]).find(x=>x.id===id);if(!item)throw Error('Stock Take not found');await stocktakeForm(item)}
 catch(e){modal('Stock Take','<p class="fs-storage-msg">'+esc(formatErr(e))+'</p>')}
};
window.finsightReviewStorageTake=async function(id){
 clerkDetails=null;box().innerHTML='<div id="fs-storage-panel" style="padding:24px">Loading Stock Take review…</div>';
 try{await load();const item=(state.stocktakes||[]).find(x=>x.id===id);if(!item)throw Error('Stock Take not found');await reviewForm(item)}
 catch(e){modal('Stock Take Review','<p class="fs-storage-msg">'+esc(formatErr(e))+'</p>')}
};
window.finsightExtendStockApprovalQueue=async function(host){
 if(!host||!manager())return;
 try{
  const info=await rpc('fs_storage_status',{p_company:cid()});
  if(!info?.activated)return;
  const takes=(await rpc('fs_storage_dashboard',{p_company:cid()})).stocktakes.filter(t=>t.status==='Pending');
  if(!host.isConnected)return;
  host.querySelector('#fs-pending-storage-inline')?.remove();
  if(!takes.length)return;
  const section=document.createElement('div');section.id='fs-pending-storage-inline';
  section.className='stock24-panel';section.innerHTML='<h3>Pending Storage Stock Takes</h3><table><thead><tr><th>Stock Date</th><th>Storage</th><th>Notes</th><th>Action</th></tr></thead><tbody>'+
   takes.map(t=>'<tr><td>'+esc(t.stock_date)+'</td><td>'+esc((info.storages||[]).find(x=>x.id===t.storage_id)?.name||'Storage')+'</td><td>'+esc(t.note)+'</td><td><button type="button" class="btn" data-storage-review="'+esc(t.id)+'">Review</button></td></tr>').join('')+'</tbody></table>';
  host.querySelector('#stock13review')?.before(section);
  section.querySelectorAll('[data-storage-review]').forEach(b=>b.onclick=()=>window.finsightReviewStorageTake(b.dataset.storageReview));
 }catch(e){console.warn('Storage stock-take review queue:',e.message)}
};
window.finsightRenderStorageVarianceInline=async function(host,storage,from,to){
 if(!host)return;
 host.textContent='Calculating storage variance…';
 try{
  const list=await rpc('fs_storage_variance',{p_company:cid(),p_storage:storage,p_from:from,p_to:to});
  if(!host.isConnected)return;
  const total=(list||[]).reduce((sum,l)=>sum+Number(l.value||0),0);
  host.innerHTML='<div class="table-card" style="overflow:auto"><table class="inventory-recon-table" style="width:100%"><thead><tr><th>Date</th><th>Storage</th><th>Item</th><th>Expected Closing</th><th>Actual Closing</th><th>Variance</th><th>Avg Unit Cost</th><th>Variance Value</th></tr></thead><tbody>'+
   (list||[]).map(x=>'<tr><td>'+esc(x.date)+'</td><td>'+esc(x.storage_name)+'</td><td>'+esc(x.item)+'</td><td>'+num(x.expected)+'</td><td>'+num(x.actual)+'</td><td>'+num(x.variance)+'</td><td>'+cash(x.unit_cost)+'</td><td>'+cash(x.value)+'</td></tr>').join('')+
   '<tr style="font-weight:bold;background:#eeeaf9"><td colspan="7">Total Variance Value</td><td>'+cash(total)+'</td></tr></tbody></table></div>'+
   (!(list||[]).length?'<div class="empty-state">No approved storage stock takes for this period.</div>':'');
 }catch(e){if(host.isConnected)host.textContent=formatErr(e)}
};

async function loadBell(){
 if(!manager()||!cid()||!db())return;
 try{alerts=await rpc('fs_storage_alerts',{p_company:cid()})||[]}catch(e){console.warn('Storage alerts:',e.message);return}
 const bell=$('fs-storage-bell');if(!bell)return;
 const unread=alerts.filter(x=>x.unread).length;
 bell.classList.toggle('shake',unread>0);
 const badge=$('fs-storage-bell-badge');badge.hidden=!unread;badge.textContent=unread>99?'99+':String(unread);
 if(!$('fs-storage-bell-menu').hidden)renderBellItems();
}
function renderBellItems(){
 const menu=$('fs-storage-bell-menu');if(!menu)return;
 menu.innerHTML='<strong>Inventory Notifications</strong><p class="fs-storage-hint">Unresolved alerts recur each day until stock rises above the reorder level.</p>'+
 (alerts.length?alerts.map((a,i)=>'<div class="fs-storage-alert '+(a.unread?'unread':'')+'" data-fs-alert="'+i+'"><strong>'+(a.severity==='Out of Stock'?'🔴':'⚠️')+' '+esc(a.severity)+' — '+esc(a.item_name)+'</strong><p>'+esc(a.storage_name)+': '+num(a.quantity)+' '+esc(a.unit)+' remaining · Reorder at '+num(a.reorder_level)+'</p><small>'+(a.unread?'Unread — click to acknowledge today':'Read today · reminder tomorrow if unresolved')+'</small></div>').join(''):'<p class="fs-storage-hint">No low or out-of-stock alerts.</p>');
 menu.querySelectorAll('[data-fs-alert]').forEach(el=>el.onclick=async()=>{const a=alerts[Number(el.dataset.fsAlert)];if(!a)return;try{await rpc('fs_storage_mark_alert_read',{p_company:cid(),p_storage:a.storage_id,p_item:a.stock_item_id});await loadBell()}catch(e){console.warn(e.message)}});
}
function ensureBell(){
 if(!manager()||!cid()||!db())return;
 const host=$('onlineStatusBar')||document.querySelector('.topbar');if(!host)return;
 if(!$('fs-storage-bell')){
  setup();
  const el=document.createElement('div');el.id='fs-storage-bell';
  el.innerHTML='<button id="fs-storage-bell-toggle" type="button" aria-label="Inventory notifications" title="Inventory notifications">♧</button><span id="fs-storage-bell-badge" hidden>0</span><div id="fs-storage-bell-menu" hidden></div>';
  el.querySelector('button').textContent='🔔';
  const signout=$('onlineSignoutBtn');if(signout&&signout.parentElement===host)host.insertBefore(el,signout);else host.appendChild(el);
  $('fs-storage-bell-toggle').onclick=()=>{let m=$('fs-storage-bell-menu');m.hidden=!m.hidden;if(!m.hidden){renderBellItems();loadBell().catch(()=>{})}};
 }
 loadBell().catch(()=>{});
 if(!bellTimer)bellTimer=setInterval(()=>{if(cid()&&manager()&&!document.hidden)loadBell().catch(()=>{})},120000);
}
document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(ensureBell,700));
setTimeout(ensureBell,3500);
})();