
(()=>{
'use strict';
const root=document.getElementById('reports');if(!root)return;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function current(){return root.querySelector('.report-panel.active:not(.hidden)')||root.querySelector('.report-panel:not(.hidden)')}
function title(){return (root.querySelector('.report-tab.active')?.textContent||'Report').trim()}
function cloneReport(){
 const p=current();if(!p)return null;
 const node=p.cloneNode(true);
 node.querySelectorAll('input,textarea,select').forEach(el=>{const text=document.createElement('span');text.textContent=el.value||'';el.replaceWith(text)});
 node.querySelectorAll('.no-print,.fs510-no-print,button').forEach(el=>el.remove());
 return node;
}
function downloadExcel(){
 const panel=cloneReport();if(!panel)return;
 const tables=[...panel.querySelectorAll('table')];if(!tables.length){alert('No table in this report.');return}
 const cname=(typeof state!=='undefined' ? (state.company?.name||state.companyName||'') : '')||'';
 const from=document.getElementById('reportFrom')?.value||'',to=document.getElementById('reportTo')?.value||'';
 const columns=Math.max(1,...tables.map(t=>Math.max(1,...[...t.rows].map(r=>[...r.cells].reduce((sum,c)=>sum+c.colSpan,0)))));
 const head=`<tr><th colspan="${columns}" style="font-size:16pt;text-align:center;background:#eef2ff">${esc(cname)}</th></tr><tr><th colspan="${columns}" style="font-size:13pt;text-align:center">${esc(title().toUpperCase())}</th></tr><tr><th colspan="${columns}" style="text-align:center">${esc(from)} to ${esc(to)}</th></tr>`;
 const parts=tables.map((table,ti)=>{
   const trs=[...table.rows].map((tr,ri)=>`<tr>${[...tr.cells].map((cell,ci)=>{
     const tag=cell.tagName.toLowerCase()==='th'?'th':'td',col=cell.colSpan>1?` colspan="${cell.colSpan}"`:'',row=cell.rowSpan>1?` rowspan="${cell.rowSpan}"`:'',group=cell.classList.contains('fs-pay-start')||cell.classList.contains('fs-pay-group'),bg=cell.closest('thead')?'background:#e9edff;font-weight:bold;':cell.closest('tfoot')?'background:#eef2ff;font-weight:bold;':'';
     const style=`border:1px solid ${group?'#818cf8':'#cbd5e1'};padding:7px;text-align:${ci?'right':'left'};vertical-align:middle;${bg}`;
     return `<${tag}${col}${row} style="${style}">${esc(cell.innerText.trim())}</${tag}>`}).join('')}</tr>`).join('');
   return `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;${ti?'margin-top:24px;':''}">${ti?'':head}${trs}</table>`;
 });
 const html=`<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${parts.join('<p></p>')}</body></html>`;
 const blob=new Blob(['\ufeff',html],{type:'application/vnd.ms-excel;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='FinSight_'+title().replace(/[^a-z0-9]+/gi,'_')+'.xls';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function printActive(){
 const panel=cloneReport();if(!panel)return;
 const tab=title().toLowerCase(),wide=tab.includes('daily')||tab.includes('cost of sales');
 const isPnl=tab.includes('profit')||!!panel.querySelector('.pnl-statement');
 if(isPnl){
   panel.querySelectorAll('.pnl-statement tbody tr').forEach(tr=>{
     const label=(tr.cells[0]?.textContent||'').trim().toLowerCase();
     if(label.startsWith('food cost'))tr.classList.add('fs-pdf-food-cost');
     if(label.startsWith('gross profit'))tr.classList.add('fs-pdf-gross-profit');
     if(label.startsWith('net profit'))tr.classList.add('fs-pdf-net-profit');
     if(label.startsWith('revenue after vat'))tr.classList.add('fs-pdf-revenue-after');
   });
 }
 const isCogs=tab.includes('cost of sales')&&!!panel.querySelector('.cogs-report-table');
 if(isCogs){
   const table=panel.querySelector('.cogs-report-table');
   const totals=table.tFoot?.rows?.[0];
   if(totals&&totals.cells.length===11){
     const cells=totals.cells;
     const metrics=[
       ['Opening Stock Value',cells[3].textContent],
       ['Purchases Value',cells[5].textContent],
       ['Closing Stock Value',cells[8].textContent],
       ['Total Food Cost',cells[10].textContent]
     ];
     const summary=document.createElement('div');
     summary.className='fs-cogs-pdf-summary';
     metrics.forEach(([label,value],i)=>{
       const card=document.createElement('div');
       card.className='fs-cogs-pdf-metric'+(i===3?' fs-cogs-pdf-total':'');
       const name=document.createElement('span'),amount=document.createElement('strong');
       name.textContent=label;amount.textContent=value;
       card.append(name,amount);summary.appendChild(card);
     });
     table.parentElement?.parentElement?.insertBefore(summary,table.parentElement);
   }
   table.querySelectorAll('tbody tr').forEach((tr,i)=>{
     if(i%2===1)tr.classList.add('fs-cogs-pdf-alt');
   });
 }
 const cogsPdfStyles=isCogs?`
 /* Cost of Sales PDF: visual hierarchy only; source figures are unchanged. */
 @page{size:A3 landscape;margin:12mm}
 .fs-cogs-pdf-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0 17px;break-inside:avoid}
 .fs-cogs-pdf-metric{border:1px solid #cbd5e1;border-top:3px solid #64748b;background:#f1f5f9;padding:11px 13px;min-width:0}
 .fs-cogs-pdf-metric span{display:block;font-size:10px;font-weight:700;color:#475569;margin-bottom:7px}
 .fs-cogs-pdf-metric strong{display:block;font-size:16px;color:#1e293b;overflow-wrap:anywhere}
 .fs-cogs-pdf-total{background:#dbeafe;border-top-color:#2563eb}
 .fs-cogs-pdf-total strong{color:#1d4ed8}
 .cogs-report-table{width:100%!important;min-width:0!important;border-collapse:collapse!important;table-layout:fixed!important;font-size:8px!important;font-variant-numeric:tabular-nums}
 .cogs-report-table th,.cogs-report-table td{padding:7px 5px!important;border:1px solid #d3dce8!important;vertical-align:middle!important;overflow-wrap:anywhere}
 .cogs-report-table th:first-child,.cogs-report-table td:first-child{width:19%!important;text-align:left!important;font-weight:700}
 .cogs-report-table th:not(:first-child),.cogs-report-table td:not(:first-child){text-align:right!important}
 .cogs-report-table thead .fs109-cogs-groups th{background:#233044!important;color:#fff!important;font-size:10px!important;font-weight:800!important;text-align:center!important;padding:10px 5px!important}
 .cogs-report-table thead .fs109-cogs-groups th:nth-child(2){background:#1e5665!important}
 .cogs-report-table thead .fs109-cogs-groups th:nth-child(3){background:#735321!important}
 .cogs-report-table thead .fs109-cogs-groups th:nth-child(4){background:#44546b!important}
 .cogs-report-table thead .fs109-cogs-groups th:nth-child(5){background:#166452!important}
 .cogs-report-table thead .fs109-cogs-groups th:nth-child(6){background:#334f9a!important}
 .cogs-report-table thead .fs109-cogs-fields th{background:#e8edf5!important;color:#263449!important;font-weight:800!important;font-size:8px!important;text-align:right!important}
 .cogs-report-table tbody tr.fs-cogs-pdf-alt{background:#f5f8fc!important}
 .cogs-report-table tbody td:nth-child(4),.cogs-report-table tbody td:nth-child(6),.cogs-report-table tbody td:nth-child(9){background:#eef3f8!important;font-weight:750!important}
 .cogs-report-table tbody td:nth-child(11){background:#e7f0ff!important;color:#174b9b!important;font-weight:850!important}
 .cogs-report-table tbody td:nth-child(2),.cogs-report-table tbody td:nth-child(5),.cogs-report-table tbody td:nth-child(7),.cogs-report-table tbody td:nth-child(10){border-left:2px solid #9caec4!important}
 .cogs-report-table tfoot th{background:#dbeafe!important;color:#17345c!important;border-top:3px solid #2563eb!important;font-size:9px!important;font-weight:900!important;padding:11px 5px!important}
 .cogs-report-table tfoot th:last-child{background:#bfdbfe!important;color:#1d4ed8!important;font-size:11px!important}
 .cogs-report-table thead{display:table-header-group}
 .cogs-report-table tr{break-inside:avoid;page-break-inside:avoid}
 .cogs-report-table,.cogs-report-table *,.fs-cogs-pdf-summary *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
 `:'';
 const pnlPdfStyles=isPnl?`
 /* P&L PDF hierarchy - deliberately scoped to the exported print window only. */
 .pnl-statement{font-size:10px!important;border-collapse:collapse;width:100%}
 .pnl-statement thead th{background:#233044!important;color:#fff!important;font-size:10px;font-weight:800;padding:9px 10px!important;border-color:#233044!important}
 .pnl-statement thead th:nth-child(n+2),.pnl-statement tbody td:nth-child(n+2){text-align:right!important;white-space:nowrap}
 .pnl-statement tbody td{padding:7px 10px!important;border:0!important;border-bottom:1px solid #e2e8f0!important;vertical-align:middle}
 .pnl-statement tbody tr:nth-child(even):not(.section-heading):not(.subtotal):not(.grand){background:#f8fafc}
 .pnl-statement tbody tr.section-heading{background:#e6ebf2!important;break-after:avoid;page-break-after:avoid}
 .pnl-statement tbody tr.section-heading td{font-size:11px!important;font-weight:800!important;letter-spacing:.55px;text-transform:uppercase;color:#1e293b!important;padding:11px 10px 9px!important;border-top:2px solid #94a3b8!important;border-bottom:1px solid #94a3b8!important}
 .pnl-statement tbody tr.subtotal{background:#eff3f8!important}
 .pnl-statement tbody tr.subtotal td{font-weight:800!important;color:#1e293b!important;border-top:1.5px solid #94a3b8!important;padding:9px 10px!important}
 .pnl-statement tbody tr.grand{background:#dbeafe!important}
 .pnl-statement tbody tr.grand td{font-size:11px!important;font-weight:900!important;color:#15345f!important;border-top:2px solid #3b82f6!important;padding:12px 10px!important}
 .pnl-statement tbody tr.fs-pdf-food-cost{background:#fff2d7!important}
 .pnl-statement tbody tr.fs-pdf-food-cost td{font-weight:850!important;color:#854d0e!important;border-top:2px solid #d97706!important;padding:11px 10px!important}
 .pnl-statement tbody tr.fs-pdf-gross-profit{background:#dbeafe!important}
 .pnl-statement tbody tr.fs-pdf-gross-profit td{font-size:12px!important;color:#1d4ed8!important;border-top:2px solid #2563eb!important;font-weight:900!important;padding:13px 10px!important}
 .pnl-statement tbody tr.fs-pdf-net-profit{background:#dcfce7!important}
 .pnl-statement tbody tr.fs-pdf-net-profit td{font-size:13px!important;color:#166534!important;border-top:3px double #15803d!important;font-weight:900!important;padding:14px 10px!important}
 .pnl-statement tbody tr.fs-pdf-revenue-after td{font-weight:800!important;border-top:2px solid #64748b!important}
 .pnl-statement tbody tr{page-break-inside:avoid;break-inside:avoid}
 .pnl-statement,.pnl-statement *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
 `:'';

 const w=window.open('','_blank');if(!w){alert('Allow pop-ups to export the PDF.');return}
 const styles=`@page{size:${wide?'A3 landscape':'A4 landscape'};margin:10mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#172033;margin:0;font-size:10px}h2,h3{font-size:17px;margin:6px 0 12px}table{width:100%;border-collapse:collapse;table-layout:auto;font-size:${wide?'7':'9'}px}th,td{border:1px solid #cbd5e1;padding:${wide?'3':'5'}px;text-align:right;vertical-align:middle;overflow-wrap:anywhere}th:first-child,td:first-child{text-align:left}thead{display:table-header-group}tfoot{display:table-footer-group}thead tr th{background:#eef2ff;font-weight:bold}.grouped-head .fs-pay-group{background:#dbeafe;text-align:center;border-left:2px solid #818cf8}.sub-head .fs-pay-start,tbody .fs-pay-start{border-left:2px solid #818cf8}tbody tr:nth-child(even){background:#f8fafc}.fs-daily-scroll,.report-card{overflow:visible!important}.cogs-report-table{min-width:0!important}.cogs-report-table td,.cogs-report-table th{white-space:normal!important}input,button,.no-print,.fs510-no-print{display:none!important}tr{page-break-inside:avoid;break-inside:avoid}.report-headline{display:flex;justify-content:space-between;border-bottom:2px solid #1e293b;margin-bottom:12px;padding-bottom:6px}.report-headline h3{margin:0}.report-headline div:last-child{text-align:right}.report-card{border:0}.live-fin-table td:nth-child(n+2){text-align:right}.fs-daily-footer th,.cogs-report-table tfoot th{background:#eef2ff;font-weight:bold}.fs-pay-group:nth-of-type(even){background:#dcfce7}`;
 w.document.open();w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title())}</title><style>${styles}${pnlPdfStyles}${cogsPdfStyles}</style></head><body>${panel.innerHTML}


</body></html>`);w.document.close();w.focus();w.addEventListener('load',()=>w.print(),{once:true});
}
function styleDaily(){
 const t=document.querySelector('#reportDaily table');if(!t||t.dataset.fs101Groups)return;
 t.dataset.fs101Groups='1';t.classList.add('fs-daily-table');
 const head=t.tHead?.rows?.[0],sub=t.tHead?.rows?.[1];if(!head||!sub)return;
 for(let i=1;i<head.cells.length-2;i++)head.cells[i].classList.add('fs-pay-group');
 for(let i=0;i<sub.cells.length;i+=3)sub.cells[i].classList.add('fs-pay-start');
 for(const tr of [...t.tBodies].flatMap(x=>[...x.rows]))for(let i=1;i<tr.cells.length-2;i+=3)tr.cells[i].classList.add('fs-pay-start');
}
const dailyPanel=document.getElementById('reportDaily');
if(dailyPanel){new MutationObserver(styleDaily).observe(dailyPanel,{childList:true});styleDaily()}
function bind(){
 const excel=document.getElementById('exportReportCsvBtn'),pdf=document.getElementById('printReportBtn');
 if(excel&&!excel.dataset.fs101){excel.dataset.fs101='1';excel.textContent='Download Excel';excel.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();downloadExcel()},true)}
 if(pdf&&!pdf.dataset.fs101){pdf.dataset.fs101='1';pdf.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();printActive()},true)}
}
bind();document.addEventListener('finsight:cloud-state-loaded',bind);
})();
