
(function(){
 const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=v=>String(v??'').trim().toLowerCase(),num=v=>Number(v||0);
 async function load(){
   const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
   const [m,l,c,a,s]=await Promise.all([
     sb.from('menu_items').select('*').eq('company_id',cid).order('name'),
     sb.from('recipe_lines').select('*').eq('company_id',cid),
     sb.from('sales_categories').select('id,name,is_active').eq('company_id',cid).eq('is_active',true).order('name'),
     sb.from('accounts').select('id,name,account_type,is_active').eq('company_id',cid).eq('is_active',true).order('name'),
     sb.from('stock_items').select('id,name,unit,is_active,unit_cost').eq('company_id',cid).eq('is_active',true).order('name')
   ]);
   for(const x of [m,l,c,a,s])if(x.error)throw x.error;
   return {menu:m.data||[],lines:l.data||[],cats:c.data||[],accounts:(a.data||[]).filter(x=>norm(x.account_type)==='income'),stock:s.data||[]};
 }
 function line(d,x={}){
   return `<div class="recipe-line-row"><div class="field"><label>Purchase / Recipe Item</label><select class="input recipeStock">${d.stock.map(s=>`<option value="${s.id}" ${s.id===x.stock_item_id?'selected':''}>${esc(s.name)} (${esc(s.unit||'Unit')})</option>`).join('')}</select></div><div class="field"><label>Qty per 1 Sale</label><input class="input recipeQty" type="number" min="0.000001" step="0.001" value="${x.quantity_per_sale??''}"></div><button class="btn fsMenuRemove" type="button">×</button></div>`;
 }
 window.openRecipeManager=async function(){
   try{
     const d=await load();
     openModal('Menu Items & Recipes','',`<div id="fsMenuGrid"><div><div class="fs-menu-toolbar" style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:14px"><input class="input" id="fsMenuSearch" placeholder="Search menu items" style="flex:1 1 180px;min-width:0;max-width:100%"><select class="input" id="fsMenuCategoryFilter" aria-label="Filter menu items by category" style="flex:0 1 170px;min-width:140px;max-width:100%"><option value="">All Categories</option>${d.cats.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><button class="btn" id="fsMenuImport" style="flex:0 0 auto;white-space:nowrap">Import Menu CSV</button><button class="btn" id="fsRecipeImport" style="flex:0 0 auto;white-space:nowrap">Upload Recipes CSV</button><button class="btn primary" id="fsMenuNew" style="flex:0 0 auto;white-space:nowrap">+ Add Menu Item</button></div><div id="fsMenuList"></div></div><div id="fsMenuEditor"><div class="empty-state">Select a menu item or add a new one.</div></div></div>`);
     const renderList=(selected='')=>{
       const term=norm(q('#fsMenuSearch').value),category=q('#fsMenuCategoryFilter')?.value||'',rows=d.menu.filter(x=>(!term||norm(x.name).includes(term))&&(!category||x.category_id===category));
       q('#fsMenuList').innerHTML=rows.length?rows.map(x=>`<div class="fs-menu-card ${x.id===selected?'active':''}" data-mid="${x.id}"><b>${esc(x.name)}</b><small>${esc(d.cats.find(c=>c.id===x.category_id)?.name||'No category')} · ${d.lines.filter(l=>l.menu_item_id===x.id).length} ingredient(s) · ${x.is_active===false?'Inactive':'Active'}</small></div>`).join(''):'<div class="empty-state">No menu items.</div>';
       qa('[data-mid]').forEach(b=>b.onclick=()=>edit(b.dataset.mid));
     };
     const bindRemove=()=>qa('.fsMenuRemove').forEach(b=>b.onclick=()=>{b.closest('.recipe-line-row').remove();if(!q('.recipe-line-row',q('#fsMenuLines')))q('#fsMenuLines').insertAdjacentHTML('beforeend',line(d));bindRemove()});
     const edit=(id=null)=>{
       const m=d.menu.find(x=>x.id===id)||null;renderList(m?.id||'');
       const existing=m?d.lines.filter(x=>x.menu_item_id===m.id):[];
       q('#fsMenuEditor').innerHTML=`<div class="form-grid">
         <div class="field"><label>Menu / Sales Item</label><input class="input" id="fsmName" value="${esc(m?.name||'')}"></div>
         <div class="field"><label>Sales Category</label><select class="input" id="fsmCat">${d.cats.map(x=>`<option value="${x.id}" ${x.id===m?.category_id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
         <div class="field"><label>Income Account</label><select class="input" id="fsmIncome">${d.accounts.map(x=>`<option value="${x.id}" ${x.id===m?.income_account_id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
         <div class="field"><label>Status</label><select class="input" id="fsmActive"><option value="true" ${m?.is_active!==false?'selected':''}>Active</option><option value="false" ${m?.is_active===false?'selected':''}>Inactive</option></select></div>
       </div>
       <div style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:center"><b>Recipe</b><button class="btn" id="fsmAddLine" type="button">+ Ingredient</button></div><div id="fsMenuLines" style="margin-top:8px">${(existing.length?existing:[{}]).map(x=>line(d,x)).join('')}</div></div>
       <div class="modal-actions"><button class="btn primary" id="fsmSave">Save Menu Item & Recipe</button></div>`;
       bindRemove();
       q('#fsmAddLine').onclick=()=>{if(!d.stock.length)return toast('Add a Purchase / Recipe Item first.');q('#fsMenuLines').insertAdjacentHTML('beforeend',line(d));bindRemove()};
       q('#fsmSave').onclick=async()=>{
         const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId,name=q('#fsmName').value.trim(),cat=q('#fsmCat').value,income=q('#fsmIncome').value,active=q('#fsmActive').value==='true';
         const rows=qa('.recipe-line-row',q('#fsMenuLines')).map(r=>({stock_item_id:q('.recipeStock',r)?.value,quantity_per_sale:num(q('.recipeQty',r)?.value)})).filter(x=>x.stock_item_id&&x.quantity_per_sale>0);
         if(!name)return toast('Enter the Menu / Sales Item name.');if(!cat)return toast('Add a Sales Category first.');if(!income)return toast('Add an Income account first.');if(new Set(rows.map(x=>x.stock_item_id)).size!==rows.length)return toast('The same recipe item cannot appear twice.');
         const dup=d.menu.find(x=>x.id!==m?.id&&norm(x.name)===norm(name));if(dup)return toast('A Menu Item with this name already exists.');
         const btn=q('#fsmSave');btn.disabled=true;btn.textContent='Saving…';
         try{
           let mid=m?.id;
           if(mid){let r=await sb.from('menu_items').update({name,category_id:cat,income_account_id:income,is_active:active}).eq('company_id',cid).eq('id',mid);if(r.error)throw r.error;r=await sb.from('recipe_lines').delete().eq('company_id',cid).eq('menu_item_id',mid);if(r.error)throw r.error}
           else{const r=await sb.from('menu_items').insert({company_id:cid,name,category_id:cat,income_account_id:income,is_active:active}).select('id').single();if(r.error)throw r.error;mid=r.data.id}
           if(rows.length){const r=await sb.from('recipe_lines').insert(rows.map(x=>({company_id:cid,menu_item_id:mid,...x})));if(r.error)throw r.error;}
           toast('Menu item and recipe saved');closeModal();setTimeout(()=>window.openRecipeManager(),100);
         }catch(e){toast(e.message||String(e))}
         finally{btn.disabled=false;btn.textContent='Save Menu Item & Recipe'}
       };
     };
     q('#fsMenuSearch').oninput=()=>renderList();q('#fsMenuCategoryFilter').onchange=()=>renderList();q('#fsMenuNew').onclick=()=>edit(null);q('#fsMenuImport').onclick=()=>window.openMenuItemsCsvImport();q('#fsRecipeImport').onclick=()=>window.openRecipeCsvUpload();renderList();
   }catch(e){toast(e.message||String(e))}
 };


 // Each recipe upload is a complete replacement of the selected menu item's recipe.
 // Database replacement is atomic: there are no partial recipe writes.
 window.openRecipeCsvUpload=async function(){
   try{
     const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
     if(!sb||!cid)throw Error('Select a company and connect to FinSight.');
     const d=await load();
     openModal('Batch Recipe Upload','',`<div style="display:flex;flex-wrap:wrap;gap:9px;align-items:center;margin-bottom:12px">
       <button class="btn" type="button" id="fsRecipeTemplate">Download CSV Template</button>
       <button class="btn" type="button" id="fsRecipePrefilled">Template with Menu Items</button>
       <button class="btn" type="button" id="fsRecipeBack">Back to Recipes</button></div>
       <div class="field"><label>Recipes CSV — Menu Item, Stock Item, Quantity, Unit</label>
       <input type="file" class="input" id="fsRecipeFile" accept=".csv,text/csv"></div>
       <div id="fsRecipeStatus" role="status" aria-live="polite" style="padding:10px 0"></div>
       <div id="fsRecipePreview" style="max-height:44vh;overflow:auto"></div>
       <div class="modal-actions"><button class="btn primary" id="fsRecipeCommit" type="button" disabled>Replace Recipes</button></div>`);
     const file=q('#fsRecipeFile'),status=q('#fsRecipeStatus'),preview=q('#fsRecipePreview'),submit=q('#fsRecipeCommit');
     let prepared=[],valid=false;
     const quote=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
     function download(rows,name){
       const csv='\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n');
       const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
       const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
       setTimeout(()=>URL.revokeObjectURL(url),1500);
     }
     q('#fsRecipeTemplate').onclick=()=>download([
       ['Menu Item','Stock Item','Quantity','Unit'],
       ['Chicken Pizza Large','Mozzarella Cheese','0.250','Kg'],
       ['Chicken Pizza Large','Chicken','0.200','Kg'],
       ['Beef Burger','Burger Bun','1','Pcs']
     ],'FinSight_Recipe_Upload_Template.csv');
     q('#fsRecipePrefilled').onclick=()=>download([
       ['Menu Item','Stock Item','Quantity','Unit'],
       ...d.menu.map(m=>[m.name,'','',''])
     ],'FinSight_Recipes_Menu_Items_Template.csv');
     q('#fsRecipeBack').onclick=()=>window.openRecipeManager();
     function parseCsv(src){
       const records=[];let row=[],cell='',quoted=false,afterQuote=false;
       src=String(src).replace(/^\uFEFF/,'');
       for(let i=0;i<src.length;i++){
         const c=src[i];
         if(quoted){
           if(c==='"'){if(src[i+1]==='"'){cell+='"';i++}else{quoted=false;afterQuote=true}}
           else cell+=c;
         }else if(c==='"'&&cell.trim()===''&&!afterQuote){quoted=true}
         else if(c===','){row.push(cell);cell='';afterQuote=false}
         else if(c==='\r'||c==='\n'){
           if(c==='\r'&&src[i+1]==='\n')i++;
           row.push(cell);if(row.some(v=>String(v).trim()))records.push(row);
           row=[];cell='';afterQuote=false;
         }else if(afterQuote&&c!==' '&&c!=='\t')throw Error('Unexpected characters after a closing quote.');
         else if(!afterQuote)cell+=c;
       }
       if(quoted)throw Error('CSV has an unclosed quote.');
       row.push(cell);if(row.some(v=>String(v).trim()))records.push(row);
       return records;
     }
     const menus=new Map(),stocks=new Map();
     for(const m of d.menu){const key=norm(m.name);if(menus.has(key))throw Error('Duplicate menu names in master: '+m.name);menus.set(key,m)}
     for(const x of d.stock){const key=norm(x.name);if(stocks.has(key))throw Error('Duplicate stock item names in master: '+x.name);stocks.set(key,x)}
     file.onchange=async()=>{
       prepared=[];valid=false;submit.disabled=true;preview.innerHTML='';status.textContent='';
       if(!file.files?.length)return;
       try{
         if(file.files[0].size>5*1024*1024)throw Error('Maximum CSV file size is 5 MB.');
         status.textContent='Validating file and matching ingredients…';
         const rows=parseCsv(await file.files[0].text());
         if(rows.length<2)throw Error('CSV has no recipe lines.');
         const heads=rows[0].map(x=>norm(x));
         if(heads.length!==4||new Set(heads).size!==4||!['menu item','stock item','quantity','unit'].every(x=>heads.includes(x)))
           throw Error('CSV must have exactly four columns: Menu Item, Stock Item, Quantity, Unit.');
         const mi=heads.indexOf('menu item'),si=heads.indexOf('stock item'),qi=heads.indexOf('quantity'),ui=heads.indexOf('unit');
         const groups=new Map(),errors=[];
         let totalLines=0;
         for(let i=1;i<rows.length;i++){
           const row=rows[i],lineNum=i+1;
           // A prefilled template can contain empty ingredient cells for menu items not yet configured.
           if(row.length!==4){errors.push('Row '+lineNum+': expected four columns.');continue}
           const menuName=String(row[mi]||'').trim(),stockName=String(row[si]||'').trim();
           const amount=String(row[qi]||'').trim(),unit=String(row[ui]||'').trim();
           if(!stockName&&!amount&&!unit)continue;
           if(!menuName||!stockName||!amount||!unit){errors.push('Row '+lineNum+': all four values are required.');continue}
           const menu=menus.get(norm(menuName)),stock=stocks.get(norm(stockName));
           if(!menu)errors.push('Row '+lineNum+': menu item not found: '+menuName);
           if(!stock)errors.push('Row '+lineNum+': stock item not found or inactive: '+stockName);
           if(stock&&norm(stock.unit||'Unit')!==norm(unit))errors.push('Row '+lineNum+': '+stock.name+' uses '+(stock.unit||'Unit')+', not '+unit);
           if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(amount)||!Number.isFinite(Number(amount))||Number(amount)<=0||Number(amount)>1000000000)
             errors.push('Row '+lineNum+': quantity must be positive.');
           if(!menu||!stock)continue;
           let group=groups.get(menu.id);
           if(!group){group={menu,lines:[],stockIds:new Set()};groups.set(menu.id,group)}
           if(group.stockIds.has(stock.id)){errors.push('Row '+lineNum+': duplicate '+stock.name+' in '+menu.name);continue}
           group.stockIds.add(stock.id);
           group.lines.push({stock,quantity:Number(amount)});
           totalLines++;
         }
         if(groups.size>500)errors.push('Maximum 500 recipes per upload.');
         if(totalLines>10000)errors.push('Maximum 10,000 ingredient lines per upload.');
         if(!groups.size)errors.push('No valid recipe lines found.');
         if([...groups.values()].some(x=>x.lines.length>200))errors.push('A recipe cannot contain more than 200 ingredients.');
         if(errors.length){
           status.textContent='Upload rejected: '+errors.length+' validation error(s). No recipes were changed.';
           preview.innerHTML='<div style="color:#b91c1c">'+errors.slice(0,70).map(x=>'<div>'+esc(x)+'</div>').join('')+(errors.length>70?'<div>Additional errors omitted.</div>':'')+'</div>';
           return;
         }
         prepared=[...groups.values()];
         const priced=prepared.map(g=>({group:g,cost:g.lines.reduce((n,x)=>n+Number(x.stock.unit_cost||0)*x.quantity,0),missing:g.lines.filter(x=>x.stock.unit_cost==null).length}));
         preview.innerHTML=priced.map(({group:g,cost,missing})=>`<div style="border:1px solid var(--line);border-radius:9px;padding:10px;margin:8px 0">
          <b>${esc(g.menu.name)}</b> — ${g.lines.length} ingredient(s) — Estimated Cost: KSh ${cost.toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2})}
          ${missing?'<div style="color:#b45309">'+missing+' ingredient(s) have no unit cost set.</div>':''}
          <table style="width:100%"><thead><tr><th>Ingredient</th><th>Quantity</th><th>Unit</th><th>Cost</th></tr></thead><tbody>
          ${g.lines.map(x=>`<tr><td>${esc(x.stock.name)}</td><td>${x.quantity}</td><td>${esc(x.stock.unit||'Unit')}</td><td>KSh ${(x.quantity*Number(x.stock.unit_cost||0)).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>`).join('')}
          </tbody></table></div>`).join('');
         status.textContent=prepared.length+' recipes and '+totalLines+' ingredient rows ready. All existing ingredient lines for these menu items will be replaced. No inventory will be deducted.';
         valid=true;submit.disabled=false;
       }catch(e){status.textContent=e.message||String(e)}
     };
     submit.onclick=async()=>{
       if(!valid||!prepared.length)return;
       if(!confirm('Replace the complete existing recipes for '+prepared.length+' menu items? This cannot be undone automatically.'))return;
       submit.disabled=true;file.disabled=true;status.textContent='Saving '+prepared.length+' recipes in one transaction…';
       try{
         const payload=prepared.map(g=>({menu_item_id:g.menu.id,lines:g.lines.map(x=>({stock_item_id:x.stock.id,quantity:x.quantity}))}));
         const {data,error}=await sb.rpc('fs_replace_recipes_batch',{p_company:cid,p_recipes:payload});
         if(error)throw error;
         status.textContent='Complete: '+data.recipes+' recipes and '+data.ingredients+' ingredients saved. No stock quantities changed.';
         submit.textContent='Return to Recipes';submit.disabled=false;
         submit.onclick=()=>window.openRecipeManager();
       }catch(e){status.textContent='No recipes replaced: '+(e.message||String(e));submit.disabled=false;file.disabled=false}
     };
   }catch(e){toast(e.message||String(e))}
 };

 // Batch 21: Each menu-item CSV row supplies its own category and income account.
 window.openMenuItemsCsvImport=async function(){
   try{
     const d=await load();
     if(!d.cats.length||!d.accounts.length)return toast('Create Sales Categories and Income accounts before importing menu items.');
     openModal('Import Menu Items','',`<div class="form-grid">
       <div class="field full"><label>Menu Items CSV (Item, Category, Income Account)</label><input class="input" type="file" id="fsMenuCsvFile" accept=".csv,text/csv"></div>
       <div class="field full"><button type="button" class="btn" id="fsMenuCsvTemplate">Download Sample CSV</button></div>
       <div class="field full" id="fsMenuCsvStatus"></div>
       </div><div class="modal-actions"><button class="btn primary" id="fsMenuCsvPost" disabled>Import Menu Items</button></div>`);
     const file=q('#fsMenuCsvFile'),status=q('#fsMenuCsvStatus'),btn=q('#fsMenuCsvPost');
     let prepared=[];
     q('#fsMenuCsvTemplate').onclick=()=>{
       const text='Item,Category,Income Account\r\nChicken Burger,Burgers,Sales Revenue\r\nMargherita Pizza,Pizzas,Sales Revenue\r\n';
       const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='FinSight_Menu_Items_Import_Template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     function parseCsv(text){
       const records=[];let fields=[],value='',quoted=false;
       text=String(text).replace(/^\uFEFF/,'');
       for(let i=0;i<text.length;i++){
         const c=text[i];
         if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted}
         else if(!quoted&&c===','){fields.push(value);value=''}
         else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;fields.push(value);value='';if(fields.some(v=>v.trim()))records.push(fields);fields=[]}
         else value+=c;
       }
       if(quoted)throw Error('Unclosed quote in CSV.');
       fields.push(value);if(fields.some(v=>v.trim()))records.push(fields);
       return records;
     }
     const categoryLookup=new Map(d.cats.map(x=>[norm(x.name),x.id]));
     const accountLookup=new Map(d.accounts.map(x=>[norm(x.name),x.id]));
     file.onchange=async()=>{
       btn.disabled=true;prepared=[];
       try{
         if(!file.files?.[0])return;
         const rows=parseCsv(await file.files[0].text());
         if(!rows.length)throw Error('CSV is empty.');
         const h=rows[0].map(x=>norm(x));
         const col=(opts)=>h.findIndex(x=>opts.includes(x));
         const ix=col(['item','item name','menu item','menu item name']);
         const cx=col(['category','sales category']);
         const ax=col(['income account','income_account','sales income account']);
         if([ix,cx,ax].some(x=>x<0)||new Set([ix,cx,ax]).size!==3)throw Error('CSV must contain Item, Category, Income Account columns.');
         if(h.length!==3)throw Error('CSV must contain exactly three columns: Item, Category, Income Account.');
         const seen=new Set(),existing=new Set(d.menu.map(x=>norm(x.name)));
         for(let i=1;i<rows.length;i++){
           const row=rows[i];
           // Spreadsheet exports may include a trailing blank row made of commas,
           // non-breaking spaces or invisible formatting characters.
           const cleanCell=v=>String(v??'').replace(/[\u200B-\u200D\uFEFF\u00A0]/g,'').trim();
           if(row.every(v=>!cleanCell(v)))continue;
           if(row.length!==3)throw Error(`Row ${i+1}: expected exactly three columns.`);
           const name=cleanCell(row[ix]),cat=cleanCell(row[cx]),account=cleanCell(row[ax]);
           if(!name||!cat||!account)throw Error(`Row ${i+1}: Item, Category and Income Account are all required.`);
           const key=norm(name);
           if(seen.has(key)||existing.has(key))throw Error(`Row ${i+1}: duplicate menu item "${name}".`);
           const category_id=categoryLookup.get(norm(cat));
           const income_account_id=accountLookup.get(norm(account));
           if(!category_id)throw Error(`Row ${i+1}: Sales Category "${cat}" does not exist.`);
           if(!income_account_id)throw Error(`Row ${i+1}: active Income Account "${account}" does not exist.`);
           seen.add(key);
           prepared.push({name,category_id,income_account_id});
         }
         if(!prepared.length)throw Error('No menu items to import.');
         status.textContent=`${prepared.length} menu items ready to import. No recipes will be created.`;
         btn.disabled=false;
       }catch(e){status.textContent=e.message||String(e)}
     };
     btn.onclick=async()=>{
       if(!prepared.length)return;
       const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
       if(!sb||!cid)return toast('Please sign in to import menu items.');
       btn.disabled=true;let saved=0;
       try{
         // Check existing names once more before any insert; do not silently replace existing items.
         const refreshed=await sb.from('menu_items').select('name').eq('company_id',cid);
         if(refreshed.error)throw refreshed.error;
         const existing=new Set((refreshed.data||[]).map(x=>norm(x.name)));
         if(prepared.some(x=>existing.has(norm(x.name))))throw Error('One or more items already exist. Please review the CSV before retrying.');
         for(let i=0;i<prepared.length;i+=100){
           const batch=prepared.slice(i,i+100).map(x=>({company_id:cid,...x,is_active:true}));
           const result=await sb.from('menu_items').insert(batch);
           if(result.error)throw result.error;
           saved+=batch.length;status.textContent=`Imported ${saved} of ${prepared.length} menu items.`;
         }
         status.textContent=`Import complete: ${saved} menu items.`;
         btn.textContent='Finish';btn.disabled=false;
         btn.onclick=()=>{closeModal();window.finsightReloadCloudState?.()};
       }catch(e){status.textContent=`Imported ${saved} of ${prepared.length}. ${e.message||e}. Check the item list before retrying.`;btn.disabled=false}
     };
   }catch(e){toast(e.message||String(e))}
 };
 function bind(){const b=q('#recipeManagerBtn');if(b)b.onclick=()=>window.openRecipeManager()}
 new MutationObserver(()=>setTimeout(bind,0)).observe(document.body,{childList:true,subtree:true});setInterval(bind,1000);bind();
})();
