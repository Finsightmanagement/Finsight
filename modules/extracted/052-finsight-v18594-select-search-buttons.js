
(function(){
 function enhance(root=document){
   root.querySelectorAll('select.input').forEach(sel=>{
     if(sel.dataset.searchEnhanced==='1'||sel.options.length<5||sel.multiple||sel.disabled)return;
     // Exclude small fixed-control dropdowns.
     const labels=(sel.closest('.field')?.querySelector('label')?.textContent||'').toLowerCase();
     if(/status|track variance|type$|active/.test(labels)&&sel.options.length<=10)return;
     sel.dataset.searchEnhanced='1';
     const wrap=document.createElement('div');wrap.className='fs-select-search-wrap';
     sel.parentNode.insertBefore(wrap,sel);wrap.appendChild(sel);
     const b=document.createElement('button');b.type='button';b.className='btn fs-select-search-btn';b.textContent='⌕';b.title='Search list';
     b.onclick=()=>window.finsightOpenSelectSearch?.(sel);wrap.appendChild(b);
   });
 }
 new MutationObserver(m=>m.forEach(x=>x.addedNodes.forEach(n=>{if(n.nodeType===1)enhance(n)}))).observe(document.body,{childList:true,subtree:true});
 setInterval(()=>enhance(),1200);enhance();
})();
