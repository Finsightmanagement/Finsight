
(function(){
 const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const norm=v=>String(v??'').trim().toLowerCase();
 const money=n=>'KSh '+Number(n).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});
 const units=['Kg','g','Litre','ml','Pcs','Pack','Box','Bottle','Tray','Other'];
 let stockManagerSearch='';
 async function fetchItems(){
   const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
   const {data,error}=await sb.from('stock_items').select('id,name,unit,is_active,track_variance,stock_take_category,unit_cost').eq('company_id',cid).order('name');
   if(error)throw error;return data||[];
 }
 const baseCategories=['Vegetables','Perishables','Drinks','Packaging','Dry Foods','Cleaning Supplies'];
 const categories=rows=>[...new Set([...baseCategories,...rows.map(r=>r.stock_take_category).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
 function categoryOpts(rows,current){return `<option value="">Select category</option>`+categories(rows).map(v=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(v)}</option>`).join('')}
 function unitOpts(current){return units.map(u=>`<option ${String(current||'')===u?'selected':''}>${u}</option>`).join('')}
 window.openStockItemManagerV18593=async function(){
   try{
     let rows=await fetchItems();
     openModal('Purchase / Recipe Items','',`<div class="fs-stock-manager-toolbar"><input class="input" id="fsStockSearch" placeholder="Search items"><button class="btn" id="fsStockSetupTemplate">Items CSV Template</button><button class="btn" id="fsStockSetupUpload">Upload Items CSV</button><button class="btn primary" id="fsStockNew">+ Add Item</button></div><div id="fsStockList"></div>`);
     q('#fsStockSearch').value=stockManagerSearch;
     const render=()=>{
       const term=norm(q('#fsStockSearch').value),show=rows.filter(x=>!term||(norm(x.name).includes(term)||norm(x.stock_take_category).includes(term)));
       q('#fsStockList').innerHTML=show.length?show.map(x=>`<div class="manage-row" style="grid-template-columns:1fr auto"><div><b>${esc(x.name)}</b><div class="small-note">${esc(x.unit||'Unit')} · ${esc(x.stock_take_category||'Uncategorised')} · Unit Cost: ${x.unit_cost==null?'Not set':money(Number(x.unit_cost))} · Track Variance: ${x.track_variance===false?'No':'Yes'} · ${x.is_active===false?'Inactive':'Active'}</div></div><button class="mini-btn" data-stock-edit="${x.id}">Edit</button></div>`).join(''):'<div class="empty-state">No Purchase / Recipe Items.</div>';
       qa('[data-stock-edit]').forEach(b=>b.onclick=()=>editor(rows.find(x=>x.id===b.dataset.stockEdit)));
     };
     const editor=(item=null)=>{
       stockManagerSearch=q('#fsStockSearch')?.value||'';
       openModal(item?'Edit Purchase / Recipe Item':'Add Purchase / Recipe Item','',`<div class="fs-stock-edit-grid">
         <div class="field"><label>Item Name</label><input class="input" id="fsiName" value="${esc(item?.name||'')}"></div>
         <div class="field"><label>Unit</label><select class="input" id="fsiUnit">${unitOpts(item?.unit||'Pcs')}</select></div>
         <div class="field"><label>Stock Category</label><div class="inline-add"><select class="input" id="fsiCategory">${categoryOpts(rows,item?.stock_take_category||'')}</select><button class="btn" id="fsiQuickCategory" type="button">+ Add</button></div></div>
         <div class="field"><label>Unit Cost (Optional)</label><input class="input" id="fsiUnitCost" type="number" min="0" step="any" placeholder="Enter unit cost" value="${item?.unit_cost==null?'':esc(item.unit_cost)}"></div>
         <div class="field"><label>Track Variance</label><select class="input" id="fsiTrack"><option value="true" ${item?.track_variance!==false?'selected':''}>Yes</option><option value="false" ${item?.track_variance===false?'selected':''}>No</option></select></div>
         <div class="field"><label>Status</label><select class="input" id="fsiActive"><option value="true" ${item?.is_active!==false?'selected':''}>Active</option><option value="false" ${item?.is_active===false?'selected':''}>Inactive</option></select></div>
       </div><div class="modal-actions"><button class="btn primary" id="fsiSave">Save</button></div>`);
       // Return to the Purchase Items list when the editor is closed,
       // including after the shared unsaved-changes confirmation.
       // This observer is limited to the lifetime of this one editor.
       const backdrop=document.getElementById('modalBackdrop');
       if(backdrop){
         const restoreList=new MutationObserver(()=>{
           if(backdrop.classList.contains('show'))return;
           restoreList.disconnect();
           window.openStockItemManagerV18593();
         });
         restoreList.observe(backdrop,{attributes:true,attributeFilter:['class']});
       }
       q('#fsiQuickCategory').onclick=()=>{
         const value=prompt('New stock category name:');if(value===null)return;
         const cat=value.trim();if(!cat||cat.length>60)return toast('Enter a category (up to 60 characters).');
         let opt=[...q('#fsiCategory').options].find(o=>norm(o.value)===norm(cat));
         if(!opt){opt=document.createElement('option');opt.value=cat;opt.textContent=cat;q('#fsiCategory').add(opt)}
         q('#fsiCategory').value=opt.value;
       };
       q('#fsiSave').onclick=async()=>{
         const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId,name=q('#fsiName').value.trim();
         if(!name)return toast('Enter the item name.');
         const category=q('#fsiCategory').value.trim();if(!category&&!item)return toast('Stock Category is required for new items.');
         const unitCostRaw=q('#fsiUnitCost').value.trim();if(unitCostRaw!==''&&(!Number.isFinite(Number(unitCostRaw))||Number(unitCostRaw)<0))return toast('Enter a valid non-negative Unit Cost.');
         const payload={name,unit:q('#fsiUnit').value,track_variance:q('#fsiTrack').value==='true',is_active:q('#fsiActive').value==='true'};
         const dup=rows.find(x=>x.id!==item?.id&&norm(x.name)===norm(name));if(dup)return toast('This Purchase / Recipe Item already exists.');
         const btn=q('#fsiSave');btn.disabled=true;btn.textContent='Saving…';
         try{
           let r;
           if(item)r=await sb.from('stock_items').update(payload).eq('company_id',cid).eq('id',item.id);
           else r=await sb.from('stock_items').insert({company_id:cid,...payload}).select('id').single();
           if(r.error)throw r.error;
           const id=item?.id||r.data?.id;
           if(category!==String(item?.stock_take_category||'')){
             const catSave=await sb.rpc('stock_take_assign_category',{p_company:cid,p_item:id,p_category:category});
             if(catSave.error)throw new Error('Item saved but category could not be assigned: '+catSave.error.message);
           }
           const newCost=unitCostRaw===''?null:Number(unitCostRaw);
           if(!item || (item.unit_cost==null?null:Number(item.unit_cost))!==newCost){
             const costSave=await sb.rpc('stock_take_set_unit_cost',{p_company:cid,p_item:id,p_unit_cost:newCost});
             if(costSave.error)throw new Error('Item saved, but Unit Cost could not be saved: '+costSave.error.message);
           }
           // No full application reload: the editor-close handler refreshes only this item list.
           toast('Purchase / Recipe Item saved');closeModal();
         }catch(e){toast(e.message||String(e))}
         finally{btn.disabled=false;btn.textContent='Save'}
       };
     };
     q('#fsStockSetupTemplate').onclick=()=>{
       const csv='Item,Unit,Category,Track Variance,Unit Cost\nTomatoes,Kg,Vegetables,Yes,150\nChicken,Kg,Perishables,Yes,450\nSoda,Bottle,Drinks,Yes,\nBurger Boxes,Pcs,Packaging,Yes,25\n';
       const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='FinSight_Purchase_Recipe_Item_Setup.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},100);
     };
     q('#fsStockSetupUpload').onclick=()=>{
       const inp=document.createElement('input');inp.type='file';inp.accept='.csv,text/csv';inp.onchange=async()=>{
         const f=inp.files?.[0];if(!f)return;
         try{
           const text=await f.text(),lines=text.replace(/\r/g,'').split('\n').filter(x=>x.trim());
           if(lines.length<2)return toast('The setup CSV has no item rows.');
           const parse=line=>{let a=[],cur='',quote=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(quote&&line[i+1]==='"'){cur+='"';i++}else quote=!quote}else if(c===','&&!quote){a.push(cur);cur=''}else cur+=c}a.push(cur);return a.map(x=>x.trim())};
           const h=parse(lines[0]).map(norm),ni=h.indexOf('item')>=0?h.indexOf('item'):h.indexOf('item name'),ui=h.indexOf('unit'),ti=h.indexOf('track variance'),ci=h.indexOf('category'),uci=h.indexOf('unit cost');
           if(ni<0||ui<0)return toast('Items CSV must contain Item and Unit.');
           const allowed=new Set(units.map(norm)),seen=new Set(),payload=[];
           if(ci<0)return toast('Items CSV must contain Category.');
           for(let i=1;i<lines.length;i++){const r=parse(lines[i]),name=(r[ni]||'').trim(),unit=(r[ui]||'').trim(),tv=ti<0?'yes':norm(r[ti]),category=(r[ci]||'').trim();if(!name)continue;
             const existing=rows.find(x=>norm(x.name)===norm(name));
             if(!category&&!existing)throw new Error(`${name}: Category is required for new items.`);
             if(category.length>60)throw new Error(`${name}: Category is too long.`);
             if(seen.has(norm(name)))throw new Error(`Duplicate item in setup CSV: ${name}`);seen.add(norm(name));
             if(!allowed.has(norm(unit)))throw new Error(`${name}: invalid Unit "${unit}".`);
             if(!['yes','no','true','false'].includes(tv))throw new Error(`${name}: Track Variance must be Yes or No.`);
             const canonical=units.find(x=>norm(x)===norm(unit))||unit;
             const costText=uci<0?'':String(r[uci]||'').trim();
             // Accept quoted CSV costs such as "1,482" while preserving blank costs.
             const normalisedCost=costText.replace(/,/g,'').replace(/\s/g,'');
             if(costText!==''&&(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalisedCost)||!Number.isFinite(Number(normalisedCost))))throw new Error(`${name}: Unit Cost must be a non-negative number.`);
             payload.push({name,unit:canonical,track_variance:tv==='yes'||tv==='true',is_active:true,category,unitCost:costText===''?null:Number(normalisedCost),updateCost:uci>=0&&costText!==''});
           }
           const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
           if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
           if(!payload.length)return toast('The setup CSV has no valid item rows.');
           const uploadButton=q('#fsStockSetupUpload');if(uploadButton){uploadButton.disabled=true;uploadButton.textContent='Uploading…'}
           // Keep a visible progress panel within the existing V25 item manager.
           let progressPanel=q('#fsStockImportProgress');
           if(!progressPanel){progressPanel=document.createElement('div');progressPanel.id='fsStockImportProgress';progressPanel.setAttribute('role','status');progressPanel.setAttribute('aria-live','polite');
             progressPanel.style.cssText='margin:12px 0;padding:12px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;color:#0f172a';
             const toolbar=q('.fs-stock-manager-toolbar');if(toolbar)toolbar.insertAdjacentElement('afterend',progressPanel);}
           const setProgress=(done,item,status='Uploading')=>{if(!progressPanel)return;
             const pct=Math.round(done/payload.length*100);
             progressPanel.innerHTML=`<b>${status}: ${done} of ${payload.length} items (${pct}%)</b><div style="height:10px;background:#e2e8f0;border-radius:8px;overflow:hidden;margin:9px 0"><div style="height:100%;width:${pct}%;background:#2563eb;transition:width .12s"></div></div><div style="font-size:12px">${esc(item||'')}</div>`;};
           let completed=0;setProgress(0,'Preparing items');
           try{
           for(const p of payload){
             const ex=rows.find(x=>norm(x.name)===norm(p.name));
             const {category,unitCost,updateCost,...fields}=p;
             let r=ex?await sb.from('stock_items').update(fields).eq('company_id',cid).eq('id',ex.id):await sb.from('stock_items').insert({company_id:cid,...fields}).select('id').single();
             if(r.error)throw r.error;
             if(updateCost){const c=await sb.rpc('stock_take_set_unit_cost',{p_company:cid,p_item:ex?.id||r.data?.id,p_unit_cost:unitCost});if(c.error)throw new Error(`Unit Cost update failed for ${p.name}: ${c.error.message}`)}
             if(category && category!==String(ex?.stock_take_category||'')){
               const result=await sb.rpc('stock_take_assign_category',{p_company:cid,p_item:ex?.id||r.data?.id,p_category:category});
               if(result.error)throw new Error(`Category assignment failed for ${p.name}: ${result.error.message}`);
             }
             completed++;setProgress(completed,p.name);
           }
           // Read back stored costs instead of treating successful RPC calls as proof.
           setProgress(completed,'Checking saved unit costs','Verifying');
           const {data:saved,error:verifyError}=await sb.from('stock_items').select('name,unit_cost').eq('company_id',cid);
           if(verifyError)throw new Error('Unable to verify saved costs: '+verifyError.message);
           const savedMap=new Map((saved||[]).map(x=>[norm(x.name),x]));
           const mismatches=payload.filter(x=>x.updateCost&&(!savedMap.has(norm(x.name))||savedMap.get(norm(x.name)).unit_cost==null||Math.abs(Number(savedMap.get(norm(x.name)).unit_cost)-x.unitCost)>0.0001));
           if(mismatches.length)throw new Error(`Unit Cost verification failed for ${mismatches.length} item(s): ${mismatches.slice(0,8).map(x=>x.name).join(', ')}${mismatches.length>8?'…':''}`);
           setProgress(completed,'All uploaded costs checked','Completed');
           await window.finsightReloadCloudState?.();toast(`${payload.length} Purchase / Recipe Item(s) imported and costs verified`);
           // Leave completion visible briefly; keep the screen stable.
           if(uploadButton){uploadButton.disabled=false;uploadButton.textContent='Upload Items CSV'}
           }catch(uploadError){setProgress(completed,uploadError.message||String(uploadError),'Upload stopped');if(uploadButton){uploadButton.disabled=false;uploadButton.textContent='Upload Items CSV'}throw uploadError;}
         }catch(e){toast(e.message||String(e))}
       };inp.click();
     };
     q('#fsStockSearch').oninput=()=>{stockManagerSearch=q('#fsStockSearch').value;render()};q('#fsStockNew').onclick=()=>editor(null);render();
   }catch(e){toast(e.message||String(e))}
 };
})();
