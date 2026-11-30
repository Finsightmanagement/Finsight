
(function(){
// V12.20.3 CSV validation layer.
// Imported master-data references must already exist in FinSight.
function csvDate(v){
  v=String(v??'').trim();
  if(!v)return '';
  if(/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);
  let m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if(m){const d=m[1].padStart(2,'0'),mo=m[2].padStart(2,'0');return `${m[3]}-${mo}-${d}`}
  if(/^\d+(?:\.\d+)?$/.test(v)){const serial=Number(v);if(serial>20000&&serial<100000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(serial)*86400000);return d.toISOString().slice(0,10)}}
  const d=new Date(v);return isNaN(d)?v:d.toISOString().slice(0,10);
}
function csvNum(v){return Number(String(v??'').replace(/[,\s]/g,'').replace(/[^0-9.\-]/g,''))||0}
function clean(v){return String(v??'').trim()}
function norm(v){return clean(v).toLowerCase()}
function unique(arr){return [...new Set(arr.filter(Boolean))]}
function masterMap(arr,getName=x=>x){
  const m=new Map();
  (arr||[]).forEach(x=>{const name=clean(getName(x));if(name)m.set(name.toLowerCase(),x)});
  return m;
}
function showCsvErrors(title,groups){
  const active=groups.filter(g=>g.items&&g.items.length);
  if(!active.length)return false;
  openModal(title,'Import blocked',`<div class="insight"><strong>CSV validation failed</strong><p>Some values in this file are not currently available in FinSight. Correct the CSV or add the missing master data, then upload again. <b>No rows were imported.</b></p></div>${active.map(g=>`<div style="margin-top:14px"><div style="font-weight:800;margin-bottom:7px">${g.label}</div><table><thead><tr><th>#</th><th>${g.column||'Unavailable Value'}</th></tr></thead><tbody>${g.items.map((x,i)=>`<tr><td>${i+1}</td><td><b>${x}</b></td></tr>`).join('')}</tbody></table>${g.note?`<div class="small-note" style="margin-top:7px">${g.note}</div>`:''}</div>`).join('')}<div class="modal-actions"><button class="btn" onclick="closeModal()">Close</button></div>`);
  fi.value='';
  return true;
}

fi.onchange=()=>{
  const file=fi.files[0];if(!file)return;
  const rd=new FileReader();
  rd.onload=()=>{
    const p=parseCSV(rd.result),idx=n=>p.h.findIndex(x=>clean(x).toLowerCase()===n.toLowerCase());

    // SALES: Category must already exist.
    if(importKind==='sales'){
      const catIdx=idx('Category');
      if(catIdx<0){showCsvErrors('Sales CSV Error',[{label:'Required column missing',column:'Column',items:['Category']}]);return}
      const categories=masterMap(state.categories||[]);
      const missing=unique(p.rows.map(r=>clean(r[catIdx])).filter(x=>x&&!categories.has(norm(x))));
      const blanks=p.rows.some(r=>!clean(r[catIdx]))?['Blank Category value']:[];
      if(showCsvErrors('Sales CSV Error',[{label:'Unavailable Categories',column:'Category',items:missing},{label:'Missing Category Values',column:'Issue',items:blanks}]))return;
    }

    // SUPPLIER BILLS:
    // 1) Supplier must already exist for every row.
    // 2) Purchase Item is required only for Purchase Item lines and must already exist in Stock Items.
    // 3) Expenditure lines do not require Purchase Item.
    if(importKind==='bills'){
      const supplierIdx=idx('Supplier'), groupIdx=idx('Line_Group'), itemIdx=idx('Purchase_Item');
      const missingColumns=[];
      if(supplierIdx<0)missingColumns.push('Supplier');
      if(groupIdx<0)missingColumns.push('Line_Group');
      if(itemIdx<0)missingColumns.push('Purchase_Item');
      if(missingColumns.length){showCsvErrors('Supplier Bills CSV Error',[{label:'Required columns missing',column:'Column',items:missingColumns}]);return}
      const supplierMap=masterMap(state.suppliers||[]);
      const itemMap=masterMap(state.stockItems||[],x=>x.name);
      const badSuppliers=[],blankSuppliers=[],badItems=[],blankItems=[];
      p.rows.forEach((r,i)=>{
        const supplier=clean(r[supplierIdx]),group=norm(r[groupIdx]),item=clean(r[itemIdx]);
        if(!supplier)blankSuppliers.push(`Row ${i+2}`); else if(!supplierMap.has(norm(supplier)))badSuppliers.push(supplier);
        if(group==='purchase item'||group==='purchaseitem'||group==='purchase'){
          if(!item)blankItems.push(`Row ${i+2}`); else if(!itemMap.has(norm(item)))badItems.push(item);
        }
      });
      if(showCsvErrors('Supplier Bills CSV Error',[
        {label:'Unavailable Suppliers',column:'Supplier',items:unique(badSuppliers),note:'Suppliers must be created in FinSight before a bill CSV can use them.'},
        {label:'Missing Suppliers',column:'CSV Row',items:unique(blankSuppliers)},
        {label:'Unavailable Purchase Items',column:'Purchase Item',items:unique(badItems),note:'Only rows marked Purchase Item are checked against the Stock Items list.'},
        {label:'Purchase Item Required',column:'CSV Row',items:unique(blankItems),note:'Expenditure rows may leave Purchase_Item blank.'}
      ]))return;
    }

    // PETTY CASH: Expense_Account is the controlling master field.
    // It must already exist as an Expense or Cost of Sales account.
    if(importKind==='petty'){
      const expIdx=idx('Expense_Account');
      if(expIdx<0){showCsvErrors('Petty Cash CSV Error',[{label:'Required column missing',column:'Column',items:['Expense_Account']}]);return}
      const expenseMap=new Map((state.accounts||[]).filter(a=>a.active!==false&&(a.type==='Expense'||a.type==='Cost of Sales')).map(a=>[norm(a.name),a]));
      const missing=unique(p.rows.map(r=>clean(r[expIdx])).filter(x=>x&&!expenseMap.has(norm(x))));
      const blanks=p.rows.some(r=>!clean(r[expIdx]))?['Blank Expense_Account value']:[];
      if(showCsvErrors('Petty Cash CSV Error',[
        {label:'Unavailable Expense Accounts',column:'Expense Account',items:missing,note:'The account must already exist in the Chart of Accounts as Expense or Cost of Sales.'},
        {label:'Missing Expense Accounts',column:'Issue',items:blanks}
      ]))return;
    }

    // STOCK: Item must already exist in Stock Items. CSV import never creates new stock items.
    if(importKind==='stock'){
      const itemIdx=idx('Item');
      if(itemIdx<0){showCsvErrors('Stock Take CSV Error',[{label:'Required column missing',column:'Column',items:['Item']}]);return}
      const itemMap=masterMap(state.stockItems||[],x=>x.name);
      const missing=unique(p.rows.map(r=>clean(r[itemIdx])).filter(x=>x&&!itemMap.has(norm(x))));
      const blanks=p.rows.some(r=>!clean(r[itemIdx]))?['Blank Item value']:[];
      if(showCsvErrors('Stock Take CSV Error',[
        {label:'Unavailable Stock Items',column:'Item',items:missing,note:'Stock items must be created in FinSight before opening or closing stock can be uploaded.'},
        {label:'Missing Stock Items',column:'Issue',items:blanks}
      ]))return;
    }

    openModal('CSV Preview',`${file.name} · ${p.rows.length} rows`,`<div class="insight"><strong>Detected columns</strong><p>${p.h.join(' · ')}</p></div><div style="overflow:auto"><table><thead><tr>${p.h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${p.rows.slice(0,5).map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="modal-actions"><button class="btn primary" id="acceptV6Import">Accept Import</button></div>`);
    setTimeout(()=>$('#acceptV6Import').onclick=()=>{
      if(importKind==='sales'){
        const categoryMap=masterMap(state.categories||[]);
        p.rows.forEach(r=>{
          const date=csvDate(r[idx('Date')]),pt=clean(r[idx('Payment_Type')])||'Other',incName=clean(r[idx('Income_Account')])||'Food Sales',memo=clean(r[idx('Memo')]),item=clean(r[idx('Item')])||'Unspecified',rawCategory=clean(r[idx('Category')]),category=categoryMap.get(norm(rawCategory))||rawCategory,qty=csvNum(r[idx('Quantity')]),amount=csvNum(r[idx('Line_Revenue')]);
          if(!state.paymentTypes.includes(pt))state.paymentTypes.push(pt);
          let acc=state.accounts.find(a=>a.type==='Income'&&norm(a.name)===norm(incName));
          if(!acc){acc={id:uid('A'),name:incName,type:'Income',sub:'Sales',cashflow:'Operating',active:true};state.accounts.push(acc)}
          const sid=uid('S');
          state.sales.push({id:sid,date,paymentType:pt,item,category,qty,incomeId:acc.id,memo,amount});
          state.saleItems.push({date,item,category,qty,revenue:amount,saleId:sid});
        });
      }

      if(importKind==='bills'){
        const groups={},supplierMap=masterMap(state.suppliers||[]),itemMap=masterMap(state.stockItems||[],x=>x.name);
        p.rows.forEach(r=>{
          const date=csvDate(r[idx('Date')]),rawSupplier=clean(r[idx('Supplier')]),supplier=supplierMap.get(norm(rawSupplier))||rawSupplier,invoice=clean(r[idx('Invoice_No')])||'—',due=csvDate(r[idx('Due_Date')]),memo=clean(r[idx('Memo')]),rawGroup=clean(r[idx('Line_Group')])||'Expenditure',isPurchase=['purchase item','purchaseitem','purchase'].includes(norm(rawGroup)),group=isPurchase?'Purchase Item':'Expenditure',rawItem=clean(r[idx('Purchase_Item')]),item=isPurchase?((itemMap.get(norm(rawItem))||{}).name||rawItem):'',desc=clean(r[idx('Description')]),accName=clean(r[idx('Account')]),qty=csvNum(r[idx('Quantity')]),rate=csvNum(r[idx('Rate')]),vatRaw=csvNum(r[idx('VAT_Rate')]),vatRate=vatRaw>1?vatRaw/100:vatRaw,gross=qty*rate;
          let accountId='';
          if(group==='Expenditure'){
            let acc=state.accounts.find(a=>norm(a.name)===norm(accName));
            if(!acc){acc={id:uid('A'),name:accName||'Other Expense',type:'Expense',sub:'Operating Expense',cashflow:'Operating',active:true};state.accounts.push(acc)}
            accountId=acc.id;
          }
          const k=norm(supplier)+'|'+invoice;
          groups[k]=groups[k]||{id:uid('B'),date,supplier,invoice,due,memo,lines:[],total:0};
          groups[k].lines.push({group,item,desc,accountId,qty,rate,vatRate,gross,net:vatRate?gross/(1+vatRate):gross});
          groups[k].total+=gross;
        });
        Object.values(groups).forEach(g=>state.bills.push(g));
      }

      if(importKind==='petty'){
        const expMap=new Map((state.accounts||[]).filter(a=>a.active!==false&&(a.type==='Expense'||a.type==='Cost of Sales')).map(a=>[norm(a.name),a]));
        const pettyAccount=(state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&norm(a.name)==='petty cash')||(state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&a.sub==='Cash'&&norm(a.name).includes('petty'));
        p.rows.forEach(r=>{
          const date=csvDate(r[idx('Date')]),no=clean(r[idx('Reference')]),payee=clean(r[idx('Payee')]),expName=clean(r[idx('Expense_Account')]),acc=expMap.get(norm(expName)),amount=csvNum(r[idx('Amount')]);
          if(!acc||amount<=0)return;
          const paidFromName=clean(r[idx('Paid_From')]);
          const paidFrom=(state.accounts||[]).find(a=>a.active!==false&&a.type==='Asset'&&norm(a.name)===norm(paidFromName))||pettyAccount;
          if(!paidFrom)return;
          const line={desc:payee||expName,accountId:acc.id,qty:1,rate:amount,vatRate:0,gross:amount,net:amount};
          state.cheques.push({id:uid('C'),date,no,payee,bankId:paidFrom.id,memo:'Petty Cash CSV',lines:[line],total:amount});
        });
      }

      if(importKind==='stock'){
        const itemMap=masterMap(state.stockItems||[],x=>x.name);
        p.rows.forEach(r=>{
          const date=csvDate(r[idx('Date')]),type=norm(r[idx('Stock_Type')]),rawItem=clean(r[idx('Item')]),itemObj=itemMap.get(norm(rawItem)),item=itemObj?.name||rawItem,qty=csvNum(r[idx('Quantity')]),cost=csvNum(r[idx('Unit_Cost')]);
          if(type==='opening')state.stock.opening.push({date,item,qty,unitCost:cost});
          if(type==='closing')state.stock.closing.push({date,item,qty,unitCost:cost||weightedCost(item)});
        });
      }

      closeModal();save();toast('CSV imported');
    },0);
  };
  rd.readAsText(file);
};
})();
