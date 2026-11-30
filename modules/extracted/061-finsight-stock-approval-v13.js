
(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)], esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const role=()=>String(window.finsightOnline?.role||'').toLowerCase(),clerk=()=>role()==='clerk',manager=()=>['owner','admin','accountant'].includes(role()),company=()=>window.finsightOnline?.companyId;
let staff=[],staffId='',pin='',draftId=null,reviewRows=[];
async function rpc(name,args){const {data,error}=await window.finsightSupabase.rpc(name,args);if(error)throw Error(error.message);return data}
let clerkStockItems=[];
const items=()=> (clerk()?clerkStockItems:(window.state?.stockItems|| (typeof state!=='undefined'?state.stockItems:[])||[])).filter(x=>x.id&&x.active!==false);
async function syncClerkStock(){
 if(!clerk())return;
 const cid=company(),sb=window.finsightSupabase;
 if(!cid||!sb)throw Error('Stock Take requires an active company connection');
 const {data,error}=await sb.rpc('clerk_stock_take_items',{p_company:cid});
 if(error)throw Error(error.message||'Unable to load stock items');
 clerkStockItems=(data||[]).map(x=>({id:x.id,name:x.name,unit:x.unit||'Unit',stock_take_category:x.stock_take_category||'Uncategorised',active:x.is_active!==false}));
}
function pageOpen(){const p=$('#stock-take-clerk');if(!p)return;$$('.page').forEach(x=>x.classList.toggle('active',x===p));$$('.sidebar .nav-item').forEach(x=>x.classList.toggle('active',x.dataset.page==='stock-take-clerk'));$('#pageTitle').textContent='Stock Take';if($('#pageSub'))$('#pageSub').textContent='';display()}
function notify(s){const x=$('#stock12msg');if(x&&x.getClientRects().length){x.textContent=s;return}if(typeof window.toast==='function')window.toast(s);else alert(s)}
function renderLines(lines){const body=$('#stock12lines');if(!body)return;body.innerHTML=lines.map(x=>`<tr data-id="${esc(x.stock_item_id)}"><td>${esc(items().find(i=>String(i.id)===String(x.stock_item_id))?.name||x.stock_item_id)}</td><td><input type="number" min="0" step="any" class="stock12qty" value="${x.quantity??''}" placeholder="Quantity"></td><td><input class="stock12exp" value="${esc(x.explanation||'')}"></td></tr>`).join('')}
function lines(){return $$('#stock12lines tr').filter(r=>$('.stock12qty',r).value.trim()!=='').map(r=>({stock_item_id:r.dataset.id,quantity:Number($('.stock12qty',r).value),explanation:$('.stock12exp',r).value}))}
async function stockTemplateRows(){
 const db=window.finsightSupabase,companyId=company();
 if(!db||!companyId)throw Error('Select a company and connect to Supabase before downloading the Stock Take template.');
 let data;
 if(clerk()){await syncClerkStock();data=clerkStockItems;}
 else{
  const result=await db.from('stock_items').select('id,name,unit,is_active').eq('company_id',companyId).eq('is_active',true).order('name');
  if(result.error)throw Error('Unable to sync Purchase Items: '+result.error.message);
  data=result.data;
 }
 const rows=(data||[]).filter(x=>x.id&&String(x.name||'').trim());
 if(!rows.length)throw Error('No active Purchase Items were found for this company.');
 return rows.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}
async function stockTemplateCsv(){
 try{
 const synced=await stockTemplateRows();
 const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const data=[['Item','Unit','Opening Stock','Closing Stock','Comment'],...synced.map(x=>[x.name,x.unit||x.uom||'', '', '', ''])];
 const csv='\uFEFF'+data.map(r=>r.map(quote).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='FinSight_Stock_Take_Template.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }catch(e){notify(e.message||String(e));}
}
async function stockTemplatePrint(){
 try{
 const rows=await stockTemplateRows();
 const w=window.open('','_blank');if(!w){notify('Allow pop-ups to print the template.');return}
 // Three portrait A4 sheets maximum. Keep all rows (do not silently truncate the stock list).
 const pages=Math.min(3,Math.max(1,Math.ceil(rows.length/34)));
 const perPage=Math.max(1,Math.ceil(rows.length/pages));
 const tight=perPage>38;
 const font=perPage>80?5.2:perPage>60?6.2:perPage>45?7:perPage>38?8:10;
 const height=Math.max(2.3,Math.min(6.5,235/Math.max(1,perPage)));
 const sheets=Array.from({length:pages},(_,page)=>{
   const list=rows.slice(page*perPage,(page+1)*perPage);
   return `<section class="sheet"><h2>STOCK TAKE TEMPLATE</h2><div class="meta"><span>Stock Date: ______________</span><span>Counted By: ______________</span><span>Page ${page+1} of ${pages}</span></div><table><thead><tr><th>Item</th><th>Unit</th><th>Opening Stock</th><th>Closing Stock</th><th>Comment</th></tr></thead><tbody>${list.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.unit||x.uom||'')}</td><td></td><td></td><td></td></tr>`).join('')}</tbody></table><div class="sign">Prepared By: __________________ &nbsp;&nbsp; Verified By: __________________</div></section>`;
 }).join('');
 w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Stock Take Template</title><style>*{box-sizing:border-box}html,body{margin:0;padding:0;color:#111;font-family:Arial,sans-serif;font-size:${font}px}.sheet{width:186mm;height:273mm;overflow:hidden;margin:0 auto;padding:2mm 0;page-break-after:always;break-after:page}.sheet:last-child{page-break-after:auto;break-after:auto}h2{text-align:center;font-size:14px;margin:0 0 4mm}.meta{display:flex;justify-content:space-between;gap:6px;margin:0 0 3mm;font-size:10px}table{border-collapse:collapse;table-layout:fixed;width:100%}th,td{border:1px solid #777;text-align:left;padding:0 2px;height:${height}mm;max-height:${height}mm;overflow:hidden;line-height:1.05}th{background:#eee;height:5mm}th:nth-child(1){width:29%}th:nth-child(2){width:10%}th:nth-child(3),th:nth-child(4){width:16%}th:nth-child(5){width:29%}.sign{margin-top:3mm;font-size:9px}@page{size:A4 portrait;margin:12mm}@media print{body{margin:0}.sheet{margin:0}}</style></head><body>${sheets}<script>window.onload=()=>window.print()<\/script></body></html>`);
 w.document.close();
 }catch(e){notify(e.message||String(e));}
}
 async function csvUpload(){
  // Import is a preview only. Never write or approve any stock quantities here.
  const inp=document.createElement('input');
  inp.type='file';inp.accept='.csv,text/csv';
  inp.style.cssText='position:fixed;left:-9999px;opacity:0';
  document.body.appendChild(inp);
  inp.addEventListener('change',async()=>{
   const file=inp.files?.[0];inp.remove();if(!file)return;
   const msg=$('#stock12msg');if(msg)msg.textContent='Reading '+file.name+'…';
   try{
    const content=(await file.text()).replace(/^\uFEFF/,'');
    const parse=text=>{
     const a=[];let r=[],x='',quoted=false;
     for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){if(quoted&&text[i+1]==='"'){x+='"';i++}else quoted=!quoted}
      else if(c===','&&!quoted){r.push(x);x=''}
      else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;r.push(x);if(r.some(z=>String(z).trim()))a.push(r);r=[];x=''}
      else x+=c;
     }
     r.push(x);if(r.some(z=>String(z).trim()))a.push(r);return a;
    };
    const rows=parse(content);if(rows.length<2)throw Error('The selected CSV has no stock quantities.');
    const hdr=rows.shift().map(v=>String(v||'').replace(/^\uFEFF/,'').trim().toLowerCase());
    const ni=hdr.indexOf('item');
    const qi=hdr.indexOf('closing stock')>=0?hdr.indexOf('closing stock'):(hdr.indexOf('physical quantity')>=0?hdr.indexOf('physical quantity'):hdr.indexOf('quantity'));
    const ci=hdr.indexOf('comment')>=0?hdr.indexOf('comment'):hdr.indexOf('explanation');
    if(ni<0||qi<0)throw Error('CSV requires Item and Closing Stock (or Physical Quantity) columns.');
    // The template reads live stock_items, so validate against the same live list, not a potentially stale cached list.
    const stock=await stockTemplateRows();
    const byName=new Map(stock.map(it=>[String(it.name).trim().toLowerCase(),it]));
    const data=[],seen=new Set();
    for(const [i,r] of rows.entries()){
     const name=String(r[ni]||'').trim(),quantity=String(r[qi]||'').trim();
     if(!name||quantity==='')continue;
     const it=byName.get(name.toLowerCase());
     if(!it)throw Error('CSV row '+(i+2)+': Unknown active stock item: '+name);
     if(seen.has(it.id))throw Error('Duplicate stock item in CSV: '+name);
     seen.add(it.id);
     if(!Number.isFinite(Number(quantity))||Number(quantity)<0)throw Error('Invalid physical quantity for '+name);
     data.push({stock_item_id:it.id,quantity:Number(quantity),explanation:ci>=0?String(r[ci]||''):''});
    }
    if(!data.length)throw Error('No quantities were filled in. Enter values under Closing Stock or Physical Quantity.');
    const form=$('#stock12form');if(!form)throw Error('Stock Take form is unavailable. Open Stock Take and try again.');
    // Reset the form to a new draft; never overwrite a saved draft by importing a CSV.
    draftId=null;
    const date=$('#stock12date');if(date&&!date.value)date.value=new Date().toLocaleDateString('en-CA');
    renderLines(data);
    const preview=$('#stock12msg');if(preview)preview.textContent=`${data.length} stock quantities imported from ${file.name}. Please review before saving or submitting.`;
    form.style.display='';const newBar=$('#stock12newbar');if(newBar)newBar.style.display='none';
    showCategoryTools();applyCategoryFilter();
    form.scrollIntoView({behavior:'smooth',block:'start'});
    notify(data.length+' stock quantities loaded from '+file.name+'. Review them before saving or submitting.');
   }catch(e){notify('Stock Take CSV: '+(e.message||String(e)))}
  },{once:true});
  inp.click();
  // Do not remove the file input on window focus: some browsers refocus before the chooser completes.
 }
 // Called from Data & Imports as well as the Stock Take page.
 window.finsightStartStockTakeUpload=()=>{
  if(!company())return notify('Select a company first.');
  if(clerk()&&!staffId){pageOpen();return notify('Select a cashier and enter the PIN before importing stock.');}
  pageOpen();
  // pageOpen rebuilds the Stock Take form synchronously.
  csvUpload();
 };
async function editApprovedTake(record){
 if(!manager())return notify('Only Admin or Accountant can edit an approved reconciliation.');
 if(!record||record.status!=='Approved'||!record.official_reconciliation_id)return notify('No approved reconciliation is available for editing.');
 const approved=Array.isArray(record.reviewed_lines)?record.reviewed_lines:[];
 if(!approved.length)return notify('This approval has no saved stock lines.');
 const table=approved.map((l,i)=>`<tr data-approved-stock="${i}"><td>${esc(stockNameForApproved(l.stock_item_id))}</td><td><input class="input approved-stock-qty" type="number" step="any" min="0" value="${esc(l.quantity)}"></td><td><input class="input approved-stock-exp" value="${esc(l.explanation||'')}"></td></tr>`).join('');
 openModal('Edit Approved Stock Reconciliation','',`<div class="field"><label>Stock Date</label><input class="input" type="date" id="stockApprovedDate" value="${esc(record.stock_date)}"><div>Original approval and reference will be preserved.</div></div><div class="field"><label>Notes</label><textarea class="input" id="stockApprovedNotes" rows="2">${esc(record.notes||'')}</textarea></div><div style="overflow:auto;max-height:45vh"><table><thead><tr><th>Stock Item</th><th>Approved Quantity</th><th>Explanation</th></tr></thead><tbody id="approvedStockRows">${table}</tbody></table></div><div class="field"><label>Reason for editing *</label><textarea class="input" id="approvedStockReason" rows="2" placeholder="Explain the correction"></textarea></div><div class="modal-actions"><button class="btn primary" id="saveApprovedStock">Save Corrected Reconciliation</button></div><div id="approvedStockError" role="alert"></div>`);
 const save=document.getElementById('saveApprovedStock');
 save.onclick=async()=>{
   const reason=document.getElementById('approvedStockReason').value.trim();
   const stockDate=document.getElementById('stockApprovedDate').value;
   const errorEl=document.getElementById('approvedStockError');
   if(!reason){errorEl.textContent='A reason for editing is required.';return}
   if(!stockDate){errorEl.textContent='Select the corrected stock date.';return}
   const rows=[...document.querySelectorAll('#approvedStockRows tr')].map((row,i)=>({stock_item_id:approved[i].stock_item_id,quantity:row.querySelector('.approved-stock-qty').value,explanation:row.querySelector('.approved-stock-exp').value}));
   if(rows.some(r=>r.quantity.trim()===''||!Number.isFinite(Number(r.quantity))||Number(r.quantity)<0)){errorEl.textContent='Every stock item needs a valid, non-negative quantity.';return}
   const args={p_company:company(),p_submission_id:record.id,p_lines:rows.map(r=>({...r,quantity:Number(r.quantity)})),p_notes:document.getElementById('stockApprovedNotes').value,p_reason:reason,p_stock_date:stockDate};
   save.disabled=true;errorEl.textContent='Calculating downstream inventory impact…';
   let preview;
   try{
     preview=await rpc('preview_approved_stock_chain',args);
     const before=new Map((preview.before||[]).map(x=>[String(x.id),x]));
     const changes=(preview.after||[]).filter(x=>{const old=before.get(String(x.id));return old&&(Number(old.value)!==Number(x.value)||String(old.date)!==String(x.date))});
     const fmt=n=>'KSh '+Number(n||0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
     const lines=changes.map(x=>{const old=before.get(String(x.id));return `${x.number} (${old.date}${old.date===x.date?'':' → '+x.date}): ${fmt(old.value)} → ${fmt(x.value)} (change ${fmt(Number(x.value)-Number(old.value))})`});
     const message=`Preview of affected official closing-stock valuations (no changes saved yet):\n\n${lines.join('\n')||'No closing-stock valuation changes detected.'}\n\nApproved quantities on later dates are preserved. All affected costs are recalculated. Continue and save?`;
     if(!confirm(message)){errorEl.textContent='Preview complete. No changes saved.';return}
   }catch(e){errorEl.textContent='Unable to preview safely: '+(e.message||String(e));return}
   finally{save.disabled=false}
   save.disabled=true;errorEl.textContent='Saving corrected reconciliation…';
   try{
     await rpc('edit_approved_stock_reconciliation',args);
     // Verify the committed date and quantities before announcing success.
     const saved=await rpc('stock_take_list',{p_company:company()});
     const confirmed=Array.isArray(saved)?saved.find(r=>r.id===record.id):null;
     if(!confirmed||confirmed.stock_date!==stockDate || rows.some(r=>!confirmed.reviewed_lines?.some(l=>String(l.stock_item_id)===String(r.stock_item_id)&&Number(l.quantity)===Number(r.quantity)))){
       throw Error('The save returned but the updated reconciliation could not be verified. Refresh Stock Take History before trying again.');
     }
     // Closing via click triggers the global unsaved-form guard; close directly after verified save.
     document.getElementById('modalBackdrop')?.classList.remove('show');
     await showHistory();
     try{await review()}catch(e){console.warn('Stock approval list refresh:',e)}
     notify('Approved reconciliation corrected and verified. Stock date, official stock and audit history updated.');
   }catch(e){errorEl.textContent=e.message||String(e)}finally{save.disabled=false}
 };
}
function stockNameForApproved(id){return items().find(i=>String(i.id)===String(id))?.name||String(id)}
async function showHistory(){try{const rows=await rpc('stock_take_list',{p_company:company(),p_staff_id:clerk()?staffId:null,p_pin:clerk()?pin:null});const el=$('#stock12history');if(!el)return;el.innerHTML=rows.length?`<table><thead><tr><th>Date</th><th>Status</th><th>Items</th><th>Actions</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.stock_date)}</td><td>${esc(r.status)}</td><td>${r.lines?.length||0}</td><td>${['Draft','Returned'].includes(r.status)?`<button class="btn" data-reedit="${r.id}">Continue</button>`:''}${manager()&&r.status==='Approved'&&r.official_reconciliation_id?`<button class="btn" data-approved-edit="${r.id}">Edit Approved</button>`:''}</td></tr>`).join('')}</tbody></table>`:'No stock takes yet';$$('[data-approved-edit]',el).forEach(b=>b.onclick=()=>editApprovedTake(rows.find(z=>z.id===b.dataset.approvedEdit)));$$('[data-reedit]',el).forEach(b=>b.onclick=()=>{const r=rows.find(z=>z.id===b.dataset.reedit);draftId=r.id;$('#stock12form').style.display='';$('#stock12newbar').style.display='none';$('#stock12date').value=r.stock_date;$('#stock12notes').value=r.notes||'';renderLines(r.lines);showCategoryTools();applyCategoryFilter();notify('Draft loaded')})}catch(e){notify(e.message)}}
async function display(){const root=$('#stock12body');if(!root||!company())return;if(clerk()&&!staffId){root.innerHTML='<div class="stock12-panel"><h3>Cashier Identification</h3><div class="stock12-row"><label>Cashier<select id="stock12staff"></select></label><label>PIN<input id="stock12pin" type="password" maxlength="8"></label></div><button class="btn primary" id="stock12login">Continue</button><div id="stock12msg"></div></div>';$('#stock12staff').innerHTML='<option value="">Select Cashier</option>'+staff.filter(x=>x.is_active).map(x=>`<option value="${x.id}">${esc(x.full_name)}</option>`).join('');$('#stock12login').onclick=async()=>{const id=$('#stock12staff').value,p=$('#stock12pin').value;try{if(!id||!p||!await rpc('recon_check_pin',{p_company:company(),p_staff_id:id,p_pin:p}))throw Error('Select cashier and enter the correct PIN');staffId=id;pin=p;display()}catch(e){notify(e.message)}};return}
if(clerk()){try{await syncClerkStock()}catch(e){root.innerHTML='<div class="stock12-panel"><h3>Stock items unavailable</h3><p>'+esc(e.message||String(e))+'</p><button class="btn" id="stock12retry">Retry Sync</button></div>';$('#stock12retry').onclick=display;return}}
root.innerHTML=`<div class="stock12-panel" id="stock12newbar"><button class="btn primary" id="stock12new">+ New Stock Take</button><button class="btn" type="button" id="stock12directUpload">Upload Stock Take CSV</button></div><div class="stock12-panel" id="stock12form" style="display:none"><div class="stock12-row"><label>Stock Date<input id="stock12date" type="date" value=""> </label><label>Notes<input id="stock12notes"></label></div><div class="stock12-row"><button class="btn" id="stock12template">Download Template</button><button class="btn" id="stock12print">Print Template</button><button class="btn" id="stock12csv">Upload Stock Take CSV</button><button class="btn" id="stock12draft">Save Draft</button><button class="btn primary" id="stock12submit">Submit for Approval</button>${clerk()?'<button class="btn" id="stock12lock">Change Cashier</button>':''}</div><div style="overflow:auto"><table><thead><tr><th>Stock Item</th><th>Physical Quantity</th><th>Explanation</th></tr></thead><tbody id="stock12lines"></tbody></table></div><div id="stock12msg"></div></div><div class="stock12-panel"><h3>Stock Take History</h3><div id="stock12history"></div></div>`;
$('#stock12directUpload').onclick=csvUpload;$('#stock12new').onclick=async()=>{if(clerk()){try{await syncClerkStock();await loadCategories()}catch(e){return notify('Unable to sync stock items: '+e.message)}}draftId=null;$('#stock12date').value='';$('#stock12notes').value='';renderLines(items().map(x=>({stock_item_id:x.id,quantity:''})));$('#stock12form').style.display='';$('#stock12newbar').style.display='none';showCategoryTools();applyCategoryFilter()};renderLines(items().map(x=>({stock_item_id:x.id,quantity:''})));loadCategories().then(()=>{showCategoryTools();applyCategoryFilter()}).catch(e=>notify('Category load: '+e.message));$('#stock12template').onclick=stockTemplateCsv;$('#stock12print').onclick=stockTemplatePrint;$('#stock12csv').onclick=csvUpload;for(const act of ['draft','submit'])$('#stock12'+act).onclick=async()=>{const rows=lines();if(!rows.length)return notify('Enter quantities before saving');if(!$('#stock12date').value)return notify('Select a stock date.');if(rows.some(r=>!Number.isFinite(r.quantity)||r.quantity<0))return notify('Invalid quantity');if(act==='submit'&&!confirm(`Submit ${rows.length} stock items for approval for ${$('#stock12date').value}? Once submitted, the count will be locked pending review.`))return;const b=$('#stock12'+act);b.disabled=true;try{await rpc('stock_take_save',{p_company:company(),p_stock_date:$('#stock12date').value,p_notes:$('#stock12notes').value,p_lines:rows,p_action:act,p_id:draftId,p_staff_id:clerk()?staffId:null,p_pin:clerk()?pin:null});draftId=null;if(act==='submit'){await display();notify('Stock Take submitted for approval. It is now in your history.');}else{await showHistory();notify('Draft saved');}}catch(e){notify(e.message)}finally{b.disabled=false}};
if(clerk())$('#stock12lock').onclick=()=>{staffId='';pin='';draftId=null;display()};showHistory()}
async function review(){
 const host=$('#stockApprovalQueue12');if(!host||!manager()||!company())return;
 try{const rows=await rpc('stock_take_list',{p_company:company()});reviewRows=rows.filter(r=>r.status==='Pending');
 host.innerHTML=`<div class="stock24-head"><h3>Pending Stock Takes</h3></div>${reviewRows.length?`<table><thead><tr><th>Date</th><th>Items</th><th>Notes</th><th>Actions</th></tr></thead><tbody>${reviewRows.map(r=>`<tr><td>${esc(r.stock_date)}</td><td>${r.lines.length}</td><td>${esc(r.notes||'')}</td><td><button class="btn" data-review="${r.id}">Review</button><button class="btn" data-print="${r.id}">PDF / Print</button></td></tr>`).join('')}</tbody></table>`:'No pending stock takes'}<div id="stock13review"></div><div class="stock24-panel"><h3>Historical Stock Take Verification</h3><div class="stock24-actions"><button class="btn" id="stock24load" type="button">Review Historical Counts</button></div><div id="stock24legacy" class="stock24-content"></div></div><div class="stock24-panel"><h3>COGS Eligibility Check</h3><div class="stock24-controls"><label for="stock24end">Period End Date<input id="stock24end" type="date"></label><button class="btn" id="stock24check" type="button">Check Eligibility</button></div><div id="stock24result" class="stock24-content"></div></div>`;
 $$('[data-review]',host).forEach(btn=>btn.onclick=()=>openReview(reviewRows.find(r=>r.id===btn.dataset.review)));
 $$('[data-print]',host).forEach(btn=>btn.onclick=()=>printTake(reviewRows.find(r=>r.id===btn.dataset.print)));
 $('#stock24load',host).onclick=loadLegacy24;$('#stock24check',host).onclick=checkEligibility24;
 }catch(e){host.textContent=e.message}}
// V24 legacy verification UI. No direct table writes; verification goes through secured RPC.
async function loadLegacy24(){
 const el=$('#stock24legacy');if(!el)return;el.textContent='Loading historical counts…';
 try{
  const sb=window.finsightSupabase;
  const {data:recs,error:e1}=await sb.from('inventory_reconciliations').select('id,stock_date,reconciliation_no,reconciliation_type').eq('company_id',company()).eq('reconciliation_type','closing').order('stock_date',{ascending:false}).limit(100);
  if(e1)throw Error(e1.message);
  // Query legacy IDs through an authorized SECURITY DEFINER RPC; do not grant browser SELECT on protected submissions.
  const legacyIds=await rpc('list_legacy_stock_counts_for_verification',{p_company:company()});
  const allowed=new Set((legacyIds||[]).map(x=>String(x.reconciliation_id)));
  const legacy=(recs||[]).filter(x=>allowed.has(String(x.id)));
  if(!legacy.length){el.textContent='No historical counts requiring verification.';return}
  el.innerHTML='<table><thead><tr><th>Date</th><th>Reference</th><th>Action</th></tr></thead><tbody>'+legacy.map(r=>`<tr><td>${esc(r.stock_date)}</td><td>${esc(r.reconciliation_no)}</td><td><button class="btn" type="button" data-v24review="${esc(r.id)}">View Counts</button></td></tr>`).join('')+'</tbody></table><div id="stock24details"></div>';
  $$('[data-v24review]',el).forEach(b=>b.onclick=()=>openLegacy24(legacy.find(r=>r.id===b.dataset.v24review)));
 }catch(e){el.textContent='Unable to load historical counts: '+e.message+'. No verification was recorded.'}
}
async function openLegacy24(r){
 const el=$('#stock24details');if(!el||!r)return;el.textContent='Loading recorded quantities…';
 try{
  const {data:lines,error}=await window.finsightSupabase.from('inventory_reconciliation_lines').select('stock_item_id,quantity,unit_cost,explanation').eq('company_id',company()).eq('reconciliation_id',r.id);
  if(error)throw Error(error.message);
  if(!lines?.length){el.textContent='No official stock lines available; cannot verify.';return}
  el.innerHTML=`<h4>${esc(r.reconciliation_no)} — ${esc(r.stock_date)}</h4><table><thead><tr><th>Item</th><th>Quantity</th><th>Unit Cost</th></tr></thead><tbody>${lines.map(l=>`<tr><td>${esc(stockName(l.stock_item_id))}</td><td>${esc(l.quantity)}</td><td>${esc(l.unit_cost)}</td></tr>`).join('')}</tbody></table><label>Verification Reason / Evidence<textarea id="stock24note" rows="3" placeholder="Describe how completeness was manually confirmed"></textarea></label><button class="btn primary" id="stock24verify" type="button">Confirm Historical Count</button><div id="stock24verifymsg"></div>`;
  $('#stock24verify').onclick=async()=>{
   const note=$('#stock24note').value.trim(),message=$('#stock24verifymsg');
   if(note.length<10){message.textContent='Provide a meaningful verification note (at least 10 characters).';return}
   if(!confirm(`Verify historical stock count ${r.reconciliation_no} for ${r.stock_date}? This records your attestation; it does not post COGS.`))return;
   const b=$('#stock24verify');b.disabled=true;
   try{await rpc('verify_legacy_stock_take_for_cogs',{p_company:company(),p_reconciliation:r.id,p_note:note});message.textContent='Historical verification recorded. This does not post COGS.';b.remove()}
   catch(e){message.textContent=e.message;b.disabled=false}
  };
 }catch(e){el.textContent='Unable to retrieve recorded quantities: '+e.message}
}
async function checkEligibility24(){
 const date=$('#stock24end')?.value,out=$('#stock24result');if(!out)return;
 if(!date){out.textContent='Select a period end date.';return}
 out.textContent='Checking…';
 try{await rpc('validate_cogs_stock_take_completeness',{p_company:company(),p_period_end:date});out.textContent='Stock Take completeness check passed for '+date+'. This does not confirm period locks, accounts or whether the period is already posted.'}
 catch(e){out.textContent='Not eligible: '+e.message}
}
function stockName(id){return items().find(i=>String(i.id)===String(id))?.name||String(id)}
function printTake(r,overrides){const entries=(overrides||r.lines).map((l,i)=>{const o=r.lines.find(x=>x.stock_item_id===l.stock_item_id)||{};return `<tr><td>${i+1}</td><td>${esc(stockName(l.stock_item_id))}</td><td>${esc(o.quantity)}</td><td>${esc(l.quantity)}</td><td>${esc(l.review_reason||'')}</td></tr>`}).join('');const w=window.open('','_blank');if(!w)return alert('Allow popups to print the review PDF');w.document.write(`<!DOCTYPE html><html><head><title>Stock Take ${esc(r.stock_date)}</title><style>body{font:12px Arial;margin:30px;color:#111}h1,h2{text-align:center}h1{font-size:19px}h2{font-size:15px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #888;padding:7px;text-align:left}th{background:#eee}.sign{display:flex;gap:50px;margin-top:65px}.sign div{flex:1;border-top:1px solid #333;padding-top:7px}@page{size:A4;margin:14mm}</style></head><body><h1>${esc(window.state?.company?.name||document.title||'Company')}</h1><h2>STOCK TAKE — ${esc(r.status).toUpperCase()} REVIEW</h2><p>Date: ${esc(r.stock_date)} | Reference: ${esc(r.id)}</p><p>Notes: ${esc(r.notes||'')}</p><p>Prepared by staff: ${esc(r.preparer_staff_id||r.submitted_by||'')}</p><table><thead><tr><th>#</th><th>Item</th><th>Submitted</th><th>Reviewed</th><th>Reason</th></tr></thead><tbody>${entries}</tbody></table><p><b>Pending approval — Not yet posted</b> (unless marked Approved).</p><div class="sign"><div>Prepared by / Signature / Date</div><div>Reviewed by / Signature / Date</div><div>Approved by / Signature / Date</div></div><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()}
function openReview(r){if(!r)return;const host=$('#stock13review');host.innerHTML=`<div class="stock12-panel"><h3>Review — ${esc(r.stock_date)}</h3><div style="overflow:auto"><table><thead><tr><th>Category</th><th>Item</th><th>Submitted Qty</th><th>Reviewed Qty</th><th>Adjustment Reason</th></tr></thead><tbody>${r.lines.map((l,i)=>`<tr data-idx="${i}"><td>${esc(categoryOf(l.stock_item_id))}</td><td>${esc(stockName(l.stock_item_id))}</td><td>${esc(l.quantity)}</td><td><input type="number" min="0" step="any" class="review13qty" value="${esc(l.quantity)}"></td><td><input class="review13reason" placeholder="Reason if changed"></td></tr>`).join('')}</tbody></table></div><label>Review remarks<textarea id="review13note" style="display:block;width:100%;min-height:65px"></textarea></label><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="review13print">PDF / Print</button><button class="btn" id="review13return">Return</button><button class="btn primary" id="review13approve">Approve Reviewed Stock</button><button class="btn" id="review13cancel">Close</button></div><div id="review13msg"></div></div>`;
 const chosen=()=>$$('#stock13review tr[data-idx]').map(row=>{const original=r.lines[Number(row.dataset.idx)];return {stock_item_id:original.stock_item_id,quantity:Number($('.review13qty',row).value),explanation:original.explanation||'',review_reason:$('.review13reason',row).value.trim(),blank:$('.review13qty',row).value.trim()===''}});
 $('#review13cancel').onclick=()=>host.innerHTML='';$('#review13print').onclick=()=>printTake(r,chosen());
 for(const action of ['approve','return'])$('#review13'+action).onclick=async()=>{const ls=chosen(),note=$('#review13note').value.trim();if(action==='return'&&!note)return $('#review13msg').textContent='A return reason is required.';if(action==='approve'&&ls.some(x=>x.blank||!Number.isFinite(x.quantity)||x.quantity<0))return $('#review13msg').textContent='Invalid or missing reviewed quantity.';if(action==='approve'&&ls.some((x,i)=>x.quantity!==Number(r.lines[i].quantity)&&!x.review_reason))return $('#review13msg').textContent='Each adjusted item needs a reason.';if(action==='approve'&&!confirm('Approve reviewed quantities and post official closing stock?'))return;
 const btn=$('#review13'+action);btn.disabled=true;try{await rpc('stock_take_review_v3',{p_company:company(),p_id:r.id,p_action:action,p_note:note,p_reviewed_lines:action==='approve'?ls:null});host.innerHTML='';await window.finsightReloadCloudState?.();await window.renderInventory?.();await review();alert(action==='approve'?'Approved and posted':'Returned for correction')}catch(e){$('#review13msg').textContent=e.message}finally{if(btn.isConnected)btn.disabled=false}}}
let stockCategories={};function categoryOf(id){return stockCategories[String(id)]||'Uncategorised'}
async function loadCategories(){if(!company())return;if(clerk()){stockCategories=Object.fromEntries(clerkStockItems.map(x=>[String(x.id),x.stock_take_category||'Uncategorised']));return}const {data,error}=await window.finsightSupabase.from('stock_items').select('id,stock_take_category').eq('company_id',company());if(error)throw Error(error.message);stockCategories=Object.fromEntries((data||[]).map(x=>[String(x.id),x.stock_take_category||'Uncategorised']))}
function categoryFilter(){const current=$('#stock13filter')?.value||'All Categories';const cats=[...new Set(items().map(x=>categoryOf(x.id)))].sort();return `<label>Category <select id="stock13filter"><option>All Categories</option>${cats.map(x=>`<option ${x===current?'selected':''}>${esc(x)}</option>`).join('')}</select></label>`}
function applyCategoryFilter(){const c=$('#stock13filter')?.value||'All Categories';$$('#stock12lines tr').forEach(row=>{row.style.display=c==='All Categories'||categoryOf(row.dataset.id)===c?'':'none'})}
function showCategoryTools(){const panel=$('#stock12lines')?.closest('.stock12-panel');if(!panel||$('#stock13tools'))return;const bar=document.createElement('div');bar.id='stock13tools';bar.className='stock12-row';bar.innerHTML=categoryFilter()+(manager()?'<button class="btn" id="stock13manage">Manage Categories</button>':'');panel.querySelector('table').before(bar);$('#stock13filter').onchange=applyCategoryFilter;if(manager())$('#stock13manage').onclick=async()=>{const itemNames=items().map((x,i)=>`${i+1}. ${x.name} (${categoryOf(x.id)})`).join('\n');const chosen=prompt('Enter exact stock item name to assign a category:\n'+itemNames);if(chosen===null)return;const item=items().find(x=>x.name.toLowerCase()===chosen.trim().toLowerCase());if(!item)return alert('Stock item not found');const category=prompt(`Category for ${item.name} (Vegetables, Perishables, Drinks, Packaging, etc.):`,categoryOf(item.id));if(category===null)return;try{await rpc('stock_take_assign_category',{p_company:company(),p_item:item.id,p_category:category});await loadCategories();$('#stock13tools').remove();showCategoryTools();applyCategoryFilter();alert('Category saved')}catch(e){alert(e.message)}}}

function install(){if(!$('#stock-take-clerk')){const main=$('main.main'),nav=$('.sidebar .nav-item[data-page="sales-recon-workspace"]');if(!main||!nav)return;const item=document.createElement('div');item.className='nav-item';item.dataset.page='stock-take-clerk';item.innerHTML='<div class="dot"></div><span>Stock Take</span>';nav.insertAdjacentElement('afterend',item);item.onclick=e=>{e.preventDefault();pageOpen()};const page=document.createElement('section');page.className='page';page.id='stock-take-clerk';page.innerHTML='<div class="stock12-wrap"><div id="stock12body"></div></div>';main.appendChild(page)}if(manager()&&$('#inventory')&&!$('#stockApprovalQueue12')){const host=document.createElement('div');host.id='stockApprovalQueue12';host.className='card panel';host.style.marginTop='16px';$('#inventory').appendChild(host);review()}}
document.addEventListener('finsight:cloud-state-loaded',async()=>{stockCategories={};staff=[];staffId='';pin='';try{staff=await rpc('recon_staff_list',{p_company:company()})||[]}catch(e){}install()});new MutationObserver(()=>install()).observe(document.body,{childList:true,subtree:true});setTimeout(install,1600);
})();