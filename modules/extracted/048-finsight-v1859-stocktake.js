
(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').trim().toLowerCase();
function items(){return (window.finsightStockItems||[]).filter(x=>x.is_active!==false)}
function company(){return window.finsightOnline?.company?.name||'FinSight'}
function csvEscape(v){v=String(v??'');return /[,"\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v}
function download(name,text,type){const b=new Blob([text],{type}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},100)}
function stockCsv(){
 const rows=[['Item','Unit','Physical Quantity'],...items().map(x=>[x.name,x.unit||'Unit',''])];
 download('FinSight_Stock_Take.csv',rows.map(r=>r.map(csvEscape).join(',')).join('\n'),'text/csv;charset=utf-8');
}
function stockPdf(){
 const rows=items();const w=window.open('','_blank');if(!w)return toast('Please allow pop-ups to print the stock take.');
 w.document.write(`<!doctype html><html><head><title>Physical Stock Take</title><style>body{font-family:Arial,sans-serif;color:#111;padding:28px}h1,h2{text-align:center;margin:3px}h1{font-size:20px}h2{font-size:15px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:24px 0}.line{border-bottom:1px solid #555;display:inline-block;min-width:180px;height:18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #555;padding:8px}th{background:#eee;text-align:left}.qty{height:28px;width:130px}.notes{width:220px}.sign{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:35px}.sig{border-top:1px solid #555;padding-top:6px;margin-top:28px}@page{size:A4;margin:12mm}</style></head><body><h1>${esc(company())}</h1><h2>PHYSICAL STOCK TAKE SHEET</h2><div class="meta"><div>Stock Date: <span class="line"></span></div><div>Counted By: <span class="line"></span></div><div>Checked By: <span class="line"></span></div><div>Department/Location: <span class="line"></span></div></div><table><thead><tr><th>#</th><th>Stock Item</th><th>Unit</th><th>Physical Quantity</th><th>Notes</th></tr></thead><tbody>${rows.map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.name)}</td><td>${esc(x.unit||'Unit')}</td><td class="qty"></td><td class="notes"></td></tr>`).join('')}</tbody></table><div class="sign"><div class="sig">Counted By / Signature</div><div class="sig">Verified By / Signature</div></div><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();
}
function parseCsv(text){
 const rows=[];let row=[],cur='',quote=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){cur+='"';i++}else quote=!quote}else if(c===','&&!quote){row.push(cur);cur=''}else if((c==='\n'||c==='\r')&&!quote){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cur);if(row.some(x=>String(x).trim()))rows.push(row);row=[];cur=''}else cur+=c}
 row.push(cur);if(row.some(x=>String(x).trim()))rows.push(row);return rows;
}
async function uploadIntoRecon(){
 const inp=document.createElement('input');inp.type='file';inp.accept='.csv,text/csv';inp.onchange=async()=>{
  const file=inp.files?.[0];if(!file)return;
  let rows;
  try{rows=parseCsv(await file.text())}catch(e){return toast('Unable to read Stock Take CSV: '+(e?.message||e))}
  if(rows.length<2)return toast('The Stock Take CSV has no stock rows.');
  const hdr=rows[0].map(norm),ii=hdr.indexOf('item'),ui=hdr.indexOf('unit'),qi=hdr.indexOf('physical quantity')>=0?hdr.indexOf('physical quantity'):hdr.indexOf('quantity');
  if(ii<0||qi<0)return toast('Stock Take CSV must contain Item and Physical Quantity.');
  const seen=new Set(),data=[];
  for(let n=1;n<rows.length;n++){const name=String(rows[n][ii]||'').trim();if(!name)continue;const key=norm(name);if(seen.has(key))return toast(`Duplicate stock item in CSV: ${name}`);seen.add(key);
   const it=items().find(x=>norm(x.name)===key);if(!it)return toast(`Stock item does not exist: ${name}`);
   if(ui>=0&&String(rows[n][ui]||'').trim()&&norm(rows[n][ui])!==norm(it.unit||'Unit'))return toast(`${name} is registered as ${it.unit||'Unit'}, not ${rows[n][ui]}.`);
   const raw=String(rows[n][qi]||'').trim();if(raw==='')continue;const qty=Number(raw);if(!Number.isFinite(qty)||qty<0)return toast(`Invalid physical quantity for ${name}.`);data.push({id:it.id,qty});
  }
  const tb=q('#irLines');if(!tb)return toast('Open New Reconciliation first.');
  if(!data.length)return toast('No physical quantities found in the selected CSV.');
   for(const hit of data){
     let row=qa('tr',tb).find(r=>String(q('.iri',r)?.value)===String(hit.id));
     
     if(!row)continue;
     const qty=q('.irq',row),inc=q('.irinclude',row);
     if(qty)qty.value=hit.qty;if(inc)inc.checked=true;
   }
   const physical=q('#irPhysicalSection');if(physical)physical.style.display='';
   const toggle=q('#irToggleDetails');if(toggle)toggle.textContent='Hide Reconciliation';
   toast(`${data.length} stock quantities populated. Review the reconciliation lines before saving.`);
 };document.body.appendChild(inp);inp.addEventListener('change',()=>inp.remove(),{once:true});inp.click();
}
window.finsightUploadStockTakeCsv=uploadIntoRecon;
function install(){
 const inventory=q('#inventory');if(inventory&&!q('#stockTakeTemplateV1859')){
  const anchor=q('#newReconBtn',inventory);if(anchor){const pdf=document.createElement('button');pdf.id='stockTakeTemplateV1859';pdf.type='button';pdf.className='btn';pdf.textContent='Stock Take Template';pdf.onclick=stockPdf;anchor.insertAdjacentElement('afterend',pdf);
   const csv=document.createElement('button');csv.id='stockTakeCsvTemplateV1859';csv.type='button';csv.className='btn';csv.textContent='Stock Take CSV';csv.onclick=stockCsv;pdf.insertAdjacentElement('afterend',csv);}
 }
 const up=q('#irStockCsv');if(up&&!up.dataset.bound59){up.dataset.bound59='1';up.onclick=uploadIntoRecon}
}
new MutationObserver(()=>setTimeout(install,0)).observe(document.body,{childList:true,subtree:true});setInterval(install,1000);install();
})();
