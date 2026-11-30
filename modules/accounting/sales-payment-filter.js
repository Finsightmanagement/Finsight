(()=>{'use strict';
 const section=document.getElementById('sales');
 if(!section)return;
 const table=document.getElementById('salesTable');
 if(!table)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // This applies only to the Sales table, not the Daily Sales or Dashboard reports.
 const style=document.createElement('style');
 style.textContent='#salesTable tr.fs-sales-payment-hidden{display:none!important}';
 document.head.appendChild(style);
 let selected='',queued=false;
 let filter=document.getElementById('fsSalesPaymentFilterV15');
 if(!filter){
   const wrap=document.createElement('div');
   wrap.style.cssText='display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0';
   wrap.innerHTML='<label for="fsSalesPaymentFilterV15">Payment Type</label><select class="input" id="fsSalesPaymentFilterV15" style="min-width:180px"><option value="">All Payment Types</option></select><span id="fsSalesFilterCountV15" style="font-size:12px"></span>';
   const anchor=section.querySelector('.summary-strip');
   if(anchor)anchor.insertAdjacentElement('afterend',wrap);
   else table.closest('.table-card')?.insertAdjacentElement('beforebegin',wrap);
   filter=wrap.querySelector('select');
 }
 if(!filter)return;
 selected=filter.value||'';
 const normalized=v=>String(v??'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
 const payment=tr=>tr.cells?.[1]?.textContent?.trim()||'';
 function refresh(){
   queued=false;
   const rows=[...table.querySelectorAll('tr')].filter(tr=>tr.cells?.length>1);
   const names=[...new Set(rows.map(payment).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
   const options=['<option value="">All Payment Types</option>',...names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`)].join('');
   if(filter.innerHTML!==options)filter.innerHTML=options;
   // Retain a deliberate selection even if a cloud refresh momentarily empties the table.
   if(selected&&!names.some(n=>normalized(n)===normalized(selected))){
     filter.insertAdjacentHTML('beforeend',`<option value="${esc(selected)}">${esc(selected)}</option>`);
   }
   filter.value=selected;
   let visible=0;
   for(const tr of rows){
     const match=!selected||normalized(payment(tr))===normalized(selected);
     tr.classList.toggle('fs-sales-payment-hidden',!match);
     if(match && tr.style.display!=='none')visible++;
   }
   const count=document.getElementById('fsSalesFilterCountV15');
   if(count)count.textContent=`${visible} ${selected?'matching ':''}entr${visible===1?'y':'ies'} (summary totals show all payments)`;
 }
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(refresh)}
 filter.addEventListener('change',()=>{selected=filter.value;schedule()});
 new MutationObserver(schedule).observe(table,{childList:true,subtree:true});
 document.addEventListener('finsight:cloud-state-loaded',schedule);
 document.addEventListener('click',e=>{if(e.target.closest('[data-page="sales"]'))schedule()});
 schedule();
})();
