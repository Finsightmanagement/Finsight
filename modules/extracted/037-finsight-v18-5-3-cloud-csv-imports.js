
(function(){
'use strict';

const q=(sel,root=document)=>root.querySelector(sel);
const qa=(sel,root=document)=>[...root.querySelectorAll(sel)];
const clean=v=>String(v??'').trim();
const norm=v=>clean(v).toLowerCase();
const num=v=>Number(String(v??'').replace(/[,\s]/g,'').replace(/[^0-9.\-]/g,''))||0;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function csvDate(v){
  v=clean(v);
  if(!v)return '';
  if(/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);
  const m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if(m)return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  if(/^\d+(?:\.\d+)?$/.test(v)){
    const serial=Number(v);
    if(serial>20000&&serial<100000){
      const d=new Date(Date.UTC(1899,11,30)+Math.floor(serial)*86400000);
      return d.toISOString().slice(0,10);
    }
  }
  const d=new Date(v);
  return isNaN(d)?v:d.toISOString().slice(0,10);
}
// Sales CSV dates must be interpreted explicitly rather than guessed.
let salesCsvDateFormat='ISO';
function salesCsvDate(value){
 const v=clean(value);
 if(!v)return '';
 let year,month,day;
 const iso=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 const delimited=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
 if(iso){year=+iso[1];month=+iso[2];day=+iso[3]}
 else if(delimited&&(salesCsvDateFormat==='DMY'||salesCsvDateFormat==='MDY')){
   year=+delimited[3];
   month=+(salesCsvDateFormat==='DMY'?delimited[2]:delimited[1]);
   day=+(salesCsvDateFormat==='DMY'?delimited[1]:delimited[2]);
 }else if(/^\d+(?:\.\d+)?$/.test(v)){
   const serial=Number(v);
   if(serial>20000&&serial<100000){
     const d=new Date(Date.UTC(1899,11,30)+Math.floor(serial)*86400000);
     return d.toISOString().slice(0,10);
   }
   return '';
 }else return '';
 const date=new Date(Date.UTC(year,month-1,day));
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return '';
 return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}
async function chooseSalesCsvDateFormat(file,p){
 const col=idx(p.headers,'Date');
 if(col<0)return 'ISO';
 const examples=p.rows.map(r=>clean(r[col])).filter(x=>/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}$/.test(x));
 if(!examples.length)return 'ISO';
 return await new Promise(resolve=>{
   const html='<div class="field"><label>Date format in this CSV</label>'
    +'<select class="input" id="fsSalesCsvDateMode" required>'
    +'<option value="">Choose date format</option>'
    +'<option value="DMY">DD/MM/YYYY — day first (04/11/2026 = 4 November)</option>'
    +'<option value="MDY">MM/DD/YYYY — month first (11/04/2026 = 4 November)</option>'
    +'</select></div><p class="muted" style="margin-top:10px">Example from your file: <strong>'
    +esc(examples[0])+'</strong>. This format applies to every sales row.</p>'
    +'<div class="modal-actions"><button class="btn" id="fsSalesCsvDateCancel" type="button">Cancel</button>'
    +'<button class="btn primary" id="fsSalesCsvDateConfirm" type="button">Continue</button></div>';
   openModal('Sales CSV Date Format',file.name,html);
   q('#fsSalesCsvDateCancel').onclick=()=>{closeModal();resolve(null)};
   q('#fsSalesCsvDateConfirm').onclick=()=>{
     const format=q('#fsSalesCsvDateMode')?.value;
     if(!format){toast('Select how dates are written in your CSV.');return}
     resolve(format);
   };
 });
}
function parseCsv(text){
  const lines=String(text||'').replace(/\r/g,'').split('\n').filter(x=>x.trim());
  if(!lines.length)return {headers:[],rows:[]};
  const split=line=>{
    let out=[],cur='',quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){
        if(quoted&&line[i+1]==='"'){cur+='"';i++}else quoted=!quoted;
      }else if(c===','&&!quoted){out.push(cur);cur=''}
      else cur+=c;
    }
    out.push(cur);
    return out;
  };
  return {headers:split(lines[0]).map(clean),rows:lines.slice(1).map(split)};
}
function idx(headers,name){return headers.findIndex(x=>norm(x)===norm(name))}
function accountByName(name,types=null){
  return (state.accounts||[]).find(a=>a.active!==false&&norm(a.name)===norm(name)&&(!types||types.includes(a.type)));
}
function itemByName(name){return (state.stockItems||[]).find(x=>norm(x.name)===norm(name))}
function unique(a){return [...new Set(a.filter(Boolean))]}
function showErrors(title,groups){
  const active=groups.filter(g=>g.items?.length);
  if(!active.length)return false;
  openModal(title,'Import blocked',
    `<div class="insight"><strong>CSV validation failed</strong></div>
     ${active.map(g=>`<div style="margin-top:14px"><div style="font-weight:800;margin-bottom:7px">${esc(g.label)}</div>
       <table><thead><tr><th>#</th><th>${esc(g.column||'Issue')}</th></tr></thead><tbody>
       ${g.items.map((x,i)=>`<tr><td>${i+1}</td><td><b>${esc(x)}</b></td></tr>`).join('')}
       </tbody></table>${g.note?`<div class="small-note" style="margin-top:7px">${esc(g.note)}</div>`:''}</div>`).join('')}
     <div class="modal-actions"><button class="btn" onclick="closeModal()">Close</button></div>`);
  return true;
}
function cloud(){
  const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;
  if(!sb||!cid)throw new Error('FinSight cloud connection is not ready.');
  return {sb,cid};
}
async function fetchMap(table){
  const {sb,cid}=cloud();
  const {data,error}=await sb.from(table).select('*').eq('company_id',cid);
  if(error)throw error;
  const map=new Map();
  (data||[]).forEach(x=>map.set(norm(x.name),x));
  return map;
}
async function rpc(name,args){
  const {sb}=cloud();
  const {data,error}=await sb.rpc(name,args);
  if(error)throw error;
  return data;
}
async function refreshCloud(){
  if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();
}
function setProgress(done,total,text=''){
  const bar=q('#cloudCsvProgressBar'),label=q('#cloudCsvProgressText');
  if(bar)bar.style.width=`${total?Math.round(done/total*100):0}%`;
  if(label)label.textContent=text||`${done} of ${total} imported`;
}
function preview(title,fileName,p,acceptLabel='Import CSV'){
  openModal(title,`${fileName} · ${p.rows.length} rows`,
    `<div class="insight"><strong>Detected columns</strong><p>${p.headers.map(esc).join(' · ')}</p></div>
     <div style="overflow:auto"><table><thead><tr>${p.headers.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead>
     <tbody>${p.rows.slice(0,5).map(r=>`<tr>${r.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
     ${p.rows.length>5?`<div class="small-note" style="margin-top:8px">Previewing the first 5 of ${p.rows.length} rows.</div>`:''}
     <div class="csv-progress-wrap hidden" id="cloudCsvProgress">
       <div class="csv-progress-track"><div class="csv-progress-bar" id="cloudCsvProgressBar"></div></div>
       <div class="csv-progress-text" id="cloudCsvProgressText"></div>
     </div>
     <div id="cloudCsvResult"></div>
     <div class="modal-actions"><button class="btn primary" id="cloudCsvAccept" type="button">${acceptLabel}</button></div>`);
}
function beginPosting(total){
  const btn=q('#cloudCsvAccept'),wrap=q('#cloudCsvProgress');
  if(btn){btn.disabled=true;btn.textContent='Importing…'}
  wrap?.classList.remove('hidden');
  setProgress(0,total,'Preparing…');
}
function finishPosting(message,ok=true){
  const box=q('#cloudCsvResult');
  if(box){box.className='csv-result '+(ok?'ok':'warn');box.textContent=message}
  const btn=q('#cloudCsvAccept');
  if(btn){
    btn.disabled=false;
    btn.textContent=ok?'Finish':'Close';
    btn.onclick=()=>{
      const input=q('#csvInput');
      if(input)input.value='';
      closeModal();
    };
  }
}
function rowLabel(i){return `Row ${i+2}`}

/* ---------------- SALES ---------------- */
async function validateSales(p){
  const required=['Date','Payment_Type','Income_Account','Item','Category','Quantity','Line_Revenue'];
  const missing=required.filter(h=>idx(p.headers,h)<0);
  if(missing.length)return {errors:[{label:'Required columns missing',column:'Column',items:missing}]};

  const [paymentMap,categoryMap]=await Promise.all([fetchMap('payment_types'),fetchMap('sales_categories')]);
  const badPayment=[],badCategory=[],badIncome=[],badDate=[],badAmount=[];
  p.rows.forEach((r,i)=>{
    const pay=clean(r[idx(p.headers,'Payment_Type')]),cat=clean(r[idx(p.headers,'Category')]),
          inc=clean(r[idx(p.headers,'Income_Account')]),date=salesCsvDate(r[idx(p.headers,'Date')]),
          amount=num(r[idx(p.headers,'Line_Revenue')]);
    if(!date)badDate.push(rowLabel(i));
    if(!pay||!paymentMap.get(norm(pay))?.is_active)badPayment.push(pay||rowLabel(i));
    if(!cat||!categoryMap.get(norm(cat))?.is_active)badCategory.push(cat||rowLabel(i));
    if(!inc||!accountByName(inc,['Income']))badIncome.push(inc||rowLabel(i));
    if(amount<=0)badAmount.push(rowLabel(i));
  });
  const receivable=accountByName('Sales Receivable',['Asset']);
  const errors=[
    {label:'Unavailable Payment Types',column:'Payment Type',items:unique(badPayment)},
    {label:'Unavailable Categories',column:'Category',items:unique(badCategory)},
    {label:'Unavailable Income Accounts',column:'Income Account',items:unique(badIncome)},
    {label:'Missing / Invalid Dates',column:'CSV Row',items:unique(badDate)},
    {label:'Invalid Sales Amounts',column:'CSV Row',items:unique(badAmount)}
  ];
  if(!receivable)errors.push({label:'Required Chart of Accounts entry missing',column:'Account',items:['Sales Receivable']});
  return {errors,paymentMap,categoryMap,receivable};
}
async function salesBatchKey(text,cid){
  const bytes=new TextEncoder().encode(cid+'\n'+text.replace(/\r\n/g,'\n'));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return 'csv_'+[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function postSales(p,v,batchKey){
  const {cid}=cloud();
  const batchRows=p.rows.map((r,i)=>{
    const pay=clean(r[idx(p.headers,'Payment_Type')]),cat=clean(r[idx(p.headers,'Category')]),
          inc=clean(r[idx(p.headers,'Income_Account')]),date=salesCsvDate(r[idx(p.headers,'Date')]),
          memo=clean(r[idx(p.headers,'Memo')]),item=clean(r[idx(p.headers,'Item')])||'Unspecified',
          qty=num(r[idx(p.headers,'Quantity')]),amount=num(r[idx(p.headers,'Line_Revenue')]);
    const payment=v.paymentMap.get(norm(pay)),category=v.categoryMap.get(norm(cat)),income=accountByName(inc,['Income']);
    if(!payment||!category||!income||!date||qty<=0||amount<=0)throw Error('Sales CSV row '+(i+2)+' has invalid sales data.');
    return {date,payment_type_id:payment.id,income_account_id:income.id,
      receivable_account_id:v.receivable.id,amount,memo:memo||null,
      items:[{category_id:category.id,item_name:item,quantity:qty,line_revenue:amount}]};
  });
  setProgress(0,batchRows.length,'Posting entire sales batch securely…');
  const result=await rpc('fs_post_sales_batch',{p_company_id:cid,p_batch_key:batchKey,p_rows:batchRows});
  setProgress(batchRows.length,batchRows.length,
    result?.already_posted?'Batch previously posted — no duplicates created.':batchRows.length+' sales posted successfully.');
  return result;
}

/* Supplier Bills only: preserve quoted commas, quoted newlines, and escaped quotes. */
function parseBillsCsv(text){
  const records=[];let row=[],field='',quoted=false;
  text=String(text||'').replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted;
    }else if(c===','&&!quoted){row.push(field);field=''}
    else if((c==='\n'||c==='\r')&&!quoted){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(field);
      if(row.some(x=>String(x).trim()))records.push(row);
      row=[];field='';
    }else field+=c;
  }
  if(quoted)throw new Error('Supplier Bills CSV contains an unclosed quoted field.');
  row.push(field);if(row.some(x=>String(x).trim()))records.push(row);
  const headers=(records.shift()||[]).map(clean);
  if(records.some(r=>r.length!==headers.length))throw new Error('Supplier Bills CSV has an inconsistent column count. Check quoted descriptions and memos.');
  return {headers,rows:records};
}
function billCsvDate(value){
  const v=clean(value);
  const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m){
    const month=+m[1],day=+m[2],year=+m[3];
    const d=new Date(Date.UTC(year,month-1,day));
    if(d.getUTCFullYear()!==year||d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return '';
    return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  }
  return csvDate(v);
}
function billAmount(raw){
  const v=clean(raw);
  if(!v)return NaN;
  const stripped=v.replace(/,/g,'').replace(/\s/g,'');
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(stripped)?Number(stripped):NaN;
}
function billQty(raw){return clean(raw)===''?1:billAmount(raw)}
function billVat(raw){
  const v=clean(raw);if(v==='')return 0;
  const n=billAmount(v.replace(/%$/,''));
  return v.endsWith('%')?n/100:n>1?n/100:n;
}

/* ---------------- SUPPLIER BILLS ---------------- */
async function validateBills(p){
  const required=['Date','Supplier','Invoice_No','Line_Group','Purchase_Item','Description','Account','Quantity','Rate','VAT_Rate'];
  const missing=required.filter(h=>idx(p.headers,h)<0);
  if(missing.length)return {errors:[{label:'Required columns missing',column:'Column',items:missing}]};

  const supplierMap=await fetchMap('suppliers');
  const stockMap=new Map((state.stockItems||[]).map(x=>[norm(x.name),x]));
  const expenseMap=new Map((state.accounts||[]).filter(a=>a.active!==false&&(['Expense','Cost of Sales'].includes(a.type)||(a.type==='Asset'&&norm(a.name)==='inventory'))).map(a=>[norm(a.name),a]));
  const inventoryAccount=accountByName('Inventory',['Asset']);
  const postedKeys=new Set((state.bills||[]).map(b=>norm(b.supplier)+'|'+norm(b.invoice)));
  const badSupplier=[],badItem=[],badExpense=[],badDate=[],badQtyRate=[],badVat=[],badGroup=[],duplicates=[];
  const groups=new Map();

  p.rows.forEach((r,i)=>{
    const supplier=clean(r[idx(p.headers,'Supplier')]),invoice=clean(r[idx(p.headers,'Invoice_No')]),
          date=billCsvDate(r[idx(p.headers,'Date')]),groupRaw=norm(r[idx(p.headers,'Line_Group')]),
          purchase=['purchase item','purchaseitem','purchase'].includes(groupRaw),
          item=clean(r[idx(p.headers,'Purchase_Item')]),acc=clean(r[idx(p.headers,'Account')]),
          qty=billQty(r[idx(p.headers,'Quantity')]),rate=billAmount(r[idx(p.headers,'Rate')]),vat=billVat(r[idx(p.headers,'VAT_Rate')]);
    if(!date)badDate.push(rowLabel(i));
    if(!supplier||!supplierMap.get(norm(supplier))?.is_active)badSupplier.push(supplier||rowLabel(i));
    if(!purchase && !['expenditure','expense'].includes(groupRaw))badGroup.push(`${rowLabel(i)}: ${clean(r[idx(p.headers,'Line_Group')])||'blank'}`);
    if(purchase && (!item || !stockMap.has(norm(item))))badItem.push(item||rowLabel(i));
    // Purchase Item lines require a registered stock item; expenditure lines use accounts.
    const accountName=acc;
    if(!purchase && (!accountName||!expenseMap.has(norm(accountName))))badExpense.push(accountName||rowLabel(i));
    if(!Number.isFinite(qty)||qty<=0||!Number.isFinite(rate)||rate<=0)badQtyRate.push(rowLabel(i));
    if(!Number.isFinite(vat)||vat<0||vat>1)badVat.push(`${rowLabel(i)}: ${clean(r[idx(p.headers,'VAT_Rate')])}`);
    const key=norm(supplier)+'|'+invoice;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i);
  });

  for(const [key] of groups){
    const [supplierKey,invoice]=key.split('|');
    if(invoice && postedKeys.has(supplierKey+'|'+invoice)){
      duplicates.push(`${supplierKey} · ${invoice}`);
    }
  }

  const ap=accountByName('Accounts Payable',['Liability']);
  const foodCost=accountByName('Food Cost',['Cost of Sales']);
  const hasTrackedPurchase=p.rows.some(r=>['purchase item','purchaseitem','purchase'].includes(norm(r[idx(p.headers,'Line_Group')]))&&clean(r[idx(p.headers,'Purchase_Item')]));
  const hasVat=p.rows.some(r=>billVat(r[idx(p.headers,'VAT_Rate')])>0);
  const inputVat=hasVat?accountByName('Input VAT',['Asset']):null;
  const errors=[
    {label:'Unavailable Suppliers',column:'Supplier',items:unique(badSupplier)},
    {label:'Unavailable Purchase / Recipe Items',column:'Purchase Item',items:unique(badItem)},
    {label:'Unavailable Expense Accounts',column:'Account',items:unique(badExpense)},
    {label:'Invalid Line Groups',column:'CSV Row / Value',items:unique(badGroup)},
    {label:'Missing / Invalid Dates',column:'CSV Row',items:unique(badDate)},
    {label:'Invalid Quantity / Rate',column:'CSV Row',items:unique(badQtyRate)},
    {label:'Invalid VAT Rate',column:'CSV Row / VAT',items:unique(badVat)},
    {label:'Duplicate Supplier Invoices Already Posted',column:'Supplier / Invoice',items:unique(duplicates)}
  ];
  if(!ap)errors.push({label:'Required Chart of Accounts entry missing',column:'Account',items:['Accounts Payable']});
  if(hasTrackedPurchase&&!foodCost)errors.push({label:'Required Chart of Accounts entry missing',column:'Account',items:['Food Cost']});
  if(hasVat&&!inputVat)errors.push({label:'Required Chart of Accounts entry missing',column:'Account',items:['Input VAT']});
  return {errors,supplierMap,groups,ap,foodCost,inputVat,stockMap,expenseMap,inventoryAccount};
}
async function postBills(p,v){
  const {cid}=cloud();
  const entries=[...v.groups.entries()];
  // Each RPC posts one complete bill atomically; limit concurrency to avoid overloading Supabase.
  const concurrency=Math.min(3,entries.length);
  let next=0,completed=0,failed=null;
  const postOne=async(index)=>{
    const [,indexes]=entries[index];
    const first=p.rows[indexes[0]];
    const supplierName=clean(first[idx(p.headers,'Supplier')]),
          invoice=clean(first[idx(p.headers,'Invoice_No')]),
          billDate=billCsvDate(first[idx(p.headers,'Date')]),
          dueDate=billCsvDate(first[idx(p.headers,'Due_Date')])||null,
          memo=clean(first[idx(p.headers,'Memo')]);
    const lines=indexes.map(i=>{
      const r=p.rows[i],groupRaw=norm(r[idx(p.headers,'Line_Group')]),
            purchase=['purchase item','purchaseitem','purchase'].includes(groupRaw),
            item=clean(r[idx(p.headers,'Purchase_Item')]),desc=clean(r[idx(p.headers,'Description')]),
            acc=clean(r[idx(p.headers,'Account')]),qty=billQty(r[idx(p.headers,'Quantity')]),
            rate=billAmount(r[idx(p.headers,'Rate')]),vatPct=billVat(r[idx(p.headers,'VAT_Rate')])*100;
      return {
        line_type:purchase?'Purchase Item':'Expenditure',
        stock_item_id:purchase?v.stockMap.get(norm(item)).id:null,
        description:desc||item||clean(r[idx(p.headers,'Memo')])||'Supplier invoice',
        account_id:purchase?v.foodCost.id:v.expenseMap.get(norm(acc)).id,
        quantity:qty,rate,vat_rate:vatPct
      };
    });
    await rpc('post_supplier_bill',{
      p_company_id:cid,p_supplier_id:v.supplierMap.get(norm(supplierName)).id,
      p_invoice_no:invoice||null,p_bill_date:billDate,p_due_date:dueDate,p_memo:memo||null,
      p_accounts_payable_account_id:v.ap.id,p_vat_account_id:v.inputVat?.id||null,p_lines:lines
    });
  };
  async function worker(){
    while(next<entries.length&&!failed){
      const i=next++;
      try{await postOne(i);completed++;setProgress(completed,entries.length,`Supplier bills: ${completed} of ${entries.length} invoices posted`)}
      catch(e){if(!failed)failed=new Error(`Invoice ${clean(p.rows[entries[i][1][0]][idx(p.headers,'Invoice_No')])||'(blank)'} failed: ${e?.message||String(e)}. ${completed} invoice(s) confirmed posted; other in-flight invoices may also have posted. Check Supplier Bills before retrying.`)}
    }
  }
  await Promise.all(Array.from({length:concurrency},()=>worker()));
  if(failed)throw failed;
}

/* ---------------- PETTY CASH ---------------- */
async function validatePetty(p){
  const required=['Date','Reference','Payee','Expense_Account','Paid_From','Amount'];
  const missing=required.filter(h=>idx(p.headers,h)<0);
  if(missing.length)return {errors:[{label:'Required columns missing',column:'Column',items:missing}]};
  const badExpense=[],badPaidFrom=[],badDate=[],badAmount=[];
  const petty=accountByName('Petty Cash',['Asset']);
  p.rows.forEach((r,i)=>{
    const exp=clean(r[idx(p.headers,'Expense_Account')]),paid=clean(r[idx(p.headers,'Paid_From')]),
          date=csvDate(r[idx(p.headers,'Date')]),amount=num(r[idx(p.headers,'Amount')]);
    if(!date)badDate.push(rowLabel(i));
    if(!exp||!accountByName(exp,['Expense','Cost of Sales']))badExpense.push(exp||rowLabel(i));
    if(paid && norm(paid)!=='petty cash')badPaidFrom.push(`${rowLabel(i)}: ${paid}`);
    if(amount<=0)badAmount.push(rowLabel(i));
  });
  const errors=[
    {label:'Unavailable Expense Accounts',column:'Expense Account',items:unique(badExpense)},
    {label:'Invalid Paid From',column:'CSV Row / Account',items:unique(badPaidFrom),note:'Petty Cash CSV must post from the Petty Cash account.'},
    {label:'Missing / Invalid Dates',column:'CSV Row',items:unique(badDate)},
    {label:'Invalid Amounts',column:'CSV Row',items:unique(badAmount)}
  ];
  if(!petty)errors.push({label:'Required Chart of Accounts entry missing',column:'Account',items:['Petty Cash']});
  return {errors,petty};
}
async function postPetty(p,v){
  const {cid}=cloud();
  for(let i=0;i<p.rows.length;i++){
    const r=p.rows[i],date=csvDate(r[idx(p.headers,'Date')]),
          reference=clean(r[idx(p.headers,'Reference')]),payee=clean(r[idx(p.headers,'Payee')]),
          exp=clean(r[idx(p.headers,'Expense_Account')]),amount=num(r[idx(p.headers,'Amount')]);
    await rpc('post_petty_cash_expense',{
      p_company_id:cid,p_transaction_date:date,p_petty_cash_account_id:v.petty.id,
      p_expense_account_id:accountByName(exp,['Expense','Cost of Sales']).id,
      p_amount:amount,p_reference:reference||null,p_memo:payee||'Petty Cash CSV'
    });
    setProgress(i+1,p.rows.length,`Petty cash: ${i+1} of ${p.rows.length} rows posted`);
  }
}

/* ---------------- STOCK ---------------- */
async function validateStock(p){
  const required=['Date','Stock_Type','Item','Quantity','Unit_Cost'];
  const missing=required.filter(h=>idx(p.headers,h)<0);
  if(missing.length)return {errors:[{label:'Required columns missing',column:'Column',items:missing}]};
  const badItem=[],badType=[],badDate=[],badQty=[],badCost=[];
  p.rows.forEach((r,i)=>{
    const item=clean(r[idx(p.headers,'Item')]),type=norm(r[idx(p.headers,'Stock_Type')]),
          date=csvDate(r[idx(p.headers,'Date')]),qty=num(r[idx(p.headers,'Quantity')]),
          rawCost=clean(r[idx(p.headers,'Unit_Cost')]);
    if(!date)badDate.push(rowLabel(i));
    if(!item||!itemByName(item))badItem.push(item||rowLabel(i));
    if(!['opening','closing'].includes(type))badType.push(`${rowLabel(i)}: ${clean(r[idx(p.headers,'Stock_Type')])||'blank'}`);
    if(qty<0)badQty.push(rowLabel(i));
    if(type==='opening' && (!rawCost || num(rawCost)<0))badCost.push(rowLabel(i));
  });
  return {errors:[
    {label:'Unavailable Stock Items',column:'Item',items:unique(badItem)},
    {label:'Invalid Stock Types',column:'CSV Row / Stock Type',items:unique(badType)},
    {label:'Missing / Invalid Dates',column:'CSV Row',items:unique(badDate)},
    {label:'Invalid Quantities',column:'CSV Row',items:unique(badQty)},
    {label:'Opening Stock Requires Unit Cost',column:'CSV Row',items:unique(badCost)}
  ]};
}
async function postStock(p){
  const {cid}=cloud();
  for(let i=0;i<p.rows.length;i++){
    const r=p.rows[i],date=csvDate(r[idx(p.headers,'Date')]),type=norm(r[idx(p.headers,'Stock_Type')]),
          itemName=clean(r[idx(p.headers,'Item')]),item=itemByName(itemName),qty=num(r[idx(p.headers,'Quantity')]),
          rawCost=clean(r[idx(p.headers,'Unit_Cost')]);
    let cost=rawCost?num(rawCost):0;
    if(type==='closing'&&!rawCost){
      if(typeof weightedCost==='function')cost=Number(weightedCost(item.name)||0);
    }
    if(type==='closing' && cost<0)cost=0;
    await rpc(type==='opening'?'save_opening_stock':'save_closing_stock',{
      p_company_id:cid,p_stock_date:date,p_stock_item_id:item.id,p_quantity:qty,p_unit_cost:cost
    });
    setProgress(i+1,p.rows.length,`Stock: ${i+1} of ${p.rows.length} rows saved`);
  }
}


async function smartResolveMissing(validation){
  const simple={
    'Unavailable Payment Types':{table:'payment_types'},
    'Unavailable Categories':{table:'sales_categories'},
    'Unavailable Suppliers':{table:'suppliers'},
    'Unavailable Purchase / Recipe Items':{table:'stock_items',unit:'Unit'},
    'Unavailable Stock Items':{table:'stock_items',unit:'Unit'}
  };
  const missing=[];
  (validation.errors||[]).forEach(e=>{
    const cfg=simple[e.label];
    if(cfg)(e.items||[]).filter(x=>x&&!/^Row \d+$/i.test(x)).forEach(name=>missing.push({name, ...cfg}));
  });
  if(!missing.length)return false;
  const uniqueMissing=[...new Map(missing.map(x=>[x.table+'|'+norm(x.name),x])).values()];
  return await new Promise(resolve=>{
    openModal('Missing Setup Records','',`<div style="overflow:auto"><table><thead><tr><th>Type</th><th>Missing Record</th></tr></thead><tbody>${uniqueMissing.map(x=>`<tr><td>${esc(x.table.replaceAll('_',' '))}</td><td><b>${esc(x.name)}</b></td></tr>`).join('')}</tbody></table></div><div class="modal-actions"><button class="btn" id="csvMissingCancel" type="button">Cancel Import</button><button class="btn primary" id="csvMissingAdd" type="button">Add Missing & Continue</button></div>`);
    q('#csvMissingCancel').onclick=()=>{closeModal();resolve(false)};
    q('#csvMissingAdd').onclick=async()=>{
      const b=q('#csvMissingAdd');b.disabled=true;b.textContent='Adding…';
      try{
        const {sb,cid}=cloud();
        for(const x of uniqueMissing){
          const {data,error}=await sb.from(x.table).select('id,name,is_active').eq('company_id',cid);if(error)throw error;
          const same=(data||[]).find(r=>norm(r.name)===norm(x.name));
          if(same){if(same.is_active===false){const u=await sb.from(x.table).update({is_active:true}).eq('company_id',cid).eq('id',same.id);if(u.error)throw u.error}}
          else{const payload={company_id:cid,name:x.name,is_active:true};if(x.unit)payload.unit=x.unit;const ins=await sb.from(x.table).insert(payload);if(ins.error)throw ins.error}
        }
        closeModal();await refreshCloud();resolve(true);
      }catch(e){toast(e?.message||String(e));b.disabled=false;b.textContent='Add Missing & Continue'}
    };
  });
}

/* ---------------- MAIN UPLOAD FLOW ---------------- */
let activeKind=null;
function enableButtons(){
  qa('.uploadBtn').forEach(btn=>{
    btn.classList.remove('production-disabled');
    btn.disabled=false;
    btn.textContent='Upload CSV';
    btn.title='Upload CSV';
    btn.onclick=e=>{
      e.preventDefault();
      if(btn.dataset.kind==='stock'){
         if(typeof window.finsightStartStockTakeUpload==='function'){
           window.finsightStartStockTakeUpload();
         }else{
           toast('Stock Take uploader is not ready. Open Stock Take and try again.');
         }
        return;
      }
      const kind=btn.dataset.kind;
      // A dedicated picker prevents the old prototype #csvInput handler from
      // intercepting uploads or re-opening a different importer.
      const input=document.createElement('input');
      input.type='file';input.accept='.csv,text/csv';input.style.display='none';
      document.body.appendChild(input);
      input.addEventListener('change',async()=>{
        const file=input.files?.[0];
        input.remove();
        if(!file)return;
        activeKind=kind;
        openModal('Reading CSV',file.name,
          '<div class="insight">Validating CSV file and checking existing setup…</div>');
        try{await handleFile(file)}
        catch(err){
          console.error('[FinSight CSV upload]',err);
          const msg=err?.message||String(err);
          openModal('CSV Upload Error',file.name,
            `<div class="csv-result warn">${esc(msg)}</div><div class="modal-actions"><button class="btn" id="csvReadErrorClose" type="button">Close</button></div>`);
          q('#csvReadErrorClose').onclick=closeModal;
        }
      },{once:true});
      input.click();
      // A cancelled picker is removed when the next picker opens or on focus.
      window.addEventListener('focus',()=>setTimeout(()=>{if(input.isConnected)input.remove()},500),{once:true});
    };
  });
  const note=q('#onlineCsvSafetyNote');if(note)note.remove();
}

async function handleFile(file){
  const text=await file.text();
  let salesKey=null;
  const p=activeKind==='bills'?parseBillsCsv(text):parseCsv(text);
  if(!p.rows.length)return toast('The CSV contains no data rows.');
  if(activeKind==='sales'){
    const selectedFormat=await chooseSalesCsvDateFormat(file,p);
    if(!selectedFormat){closeModal();return;}
    salesCsvDateFormat=selectedFormat;
    salesKey=await salesBatchKey(text+'\nSALES_DATE_FORMAT='+selectedFormat,cloud().cid);
  }

  let validation;
  if(activeKind==='sales')validation=await validateSales(p);
  else if(activeKind==='bills')validation=await validateBills(p);
  else if(activeKind==='petty')validation=await validatePetty(p);
  else if(activeKind==='stock')validation=await validateStock(p);
  else throw new Error('Unknown CSV import type.');

  const reportTitle=`${activeKind==='bills'?'Supplier Bills':activeKind==='petty'?'Petty Cash':activeKind==='stock'?'Stock':'Sales'} CSV Error`;
  if((validation.errors||[]).some(e=>(e.items||[]).length)){
    const added=await smartResolveMissing(validation);
    if(added){
      if(activeKind==='sales')validation=await validateSales(p);
      else if(activeKind==='bills')validation=await validateBills(p);
      else if(activeKind==='petty')validation=await validatePetty(p);
      else if(activeKind==='stock')validation=await validateStock(p);
    }
    if(activeKind==='bills'){
      validation.errors=(validation.errors||[]).map(g=>({
        ...g,
        items:(g.items||[]).length>60?[...g.items.slice(0,60),`... and ${g.items.length-60} more. Correct the CSV and reselect it.`]:g.items
      }));
    }
    if(showErrors(reportTitle,validation.errors))return;
  }

  preview('CSV Preview',file.name,p,'Import CSV');
  q('#cloudCsvAccept').onclick=async()=>{
    if(!confirm(`Import ${p.rows.length} CSV row${p.rows.length===1?'':'s'}?`))return;
    const total=activeKind==='bills'?validation.groups.size:p.rows.length;
    beginPosting(total);
    try{
      if(activeKind==='sales')var salesResult=await postSales(p,validation,salesKey);
      if(activeKind==='bills')await postBills(p,validation);
      if(activeKind==='petty')await postPetty(p,validation);
      if(activeKind==='stock')await postStock(p,validation);
      await refreshCloud();
      setProgress(total,total,'Import complete.');
      finishPosting(activeKind==='sales'&&salesResult?.already_posted?`This sales CSV was already posted. ${salesResult.posted} existing rows confirmed; no duplicate sales created.`:`Import complete. ${activeKind==='bills'?total+' supplier invoice(s)':p.rows.length+' row(s)'} imported.`,true);
      toast('CSV imported successfully');
    }catch(e){
      console.error('[FinSight V18.5.3 CSV]',e);
      finishPosting(activeKind==='sales'?`Sales batch not confirmed: ${e?.message||String(e)}. The batch is atomic; a rejected batch posts no rows. If the connection was interrupted after submission, retrying this exact CSV is protected against duplicate posting.`:`Import stopped: ${e?.message||String(e)}. Some earlier rows may already have posted. Do not immediately re-upload the same file; review the affected module first.`,false);
      toast(e?.message||'CSV import stopped.');
    }
  };
}

function bind(){
  enableButtons();
}

document.addEventListener('finsight:cloud-state-loaded',()=>setTimeout(bind,20));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(bind,50));
else setTimeout(bind,50);
setTimeout(bind,1000);

})();
