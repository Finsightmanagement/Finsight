
"use strict";
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const fmt=n=>"KSh "+Number(n||0).toLocaleString("en-KE",{maximumFractionDigits:2});
const uid=p=>p+"-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7);
const today=()=>new Date().toISOString().slice(0,10);
const parseDate=s=>new Date((s||today())+"T12:00:00");
const inRange=(d,f,t)=>(!f||d>=f)&&(!t||d<=t);

const defaultAccounts=[
 {id:uid("A"),name:"Prime Bank",type:"Asset",sub:"Bank",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Cash on Hand",type:"Asset",sub:"Cash",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Petty Cash",type:"Asset",sub:"Cash",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Sales Receivable",type:"Asset",sub:"Current Asset",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Inventory",type:"Asset",sub:"Inventory",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Accounts Payable",type:"Liability",sub:"Current Liability",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Food Sales",type:"Income",sub:"Sales",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Delivery Sales",type:"Income",sub:"Sales",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Food Cost",type:"Cost of Sales",sub:"COGS",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Packaging",type:"Cost of Sales",sub:"COGS",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Rent",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Payroll",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Utilities",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Repairs & Maintenance",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Transport",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true},
 {id:uid("A"),name:"Bank Charges",type:"Expense",sub:"Operating Expense",cashflow:"Operating",active:true}
];
const newState=()=>({
 accounts:defaultAccounts.map(x=>({...x,id:uid("A")})),
 paymentTypes:["Cash","Card","M-Pesa","Delivery Platform"],
 suppliers:[],
 stockItems:[],
 sales:[],
 saleItems:[],
 receipts:[],
 bills:[],
 billPayments:[],
 cheques:[],
 stock:{opening:[],closing:[]}
});
let state=JSON.parse(localStorage.getItem("finsight_v5_state")||"null")||newState();
if(!state.auditLog)state.auditLog=[];

/* Dashboard Summary Layer
   This is a derived cache only. Transaction records remain the source of truth.
   The dashboard reads this layer instead of recalculating directly from Sales/Receipts every time. */
function rebuildDashboardSummary(){
  const sales=state.sales||[], receipts=state.receipts||[], saleItems=state.saleItems||[];
  const summary={
    version:1,
    latestSalesDate:"",
    daily:{},
    itemsByDate:{}
  };

  const day=date=>{
    if(!date) return null;
    if(!summary.daily[date]) summary.daily[date]={sales:0,received:0,unreceived:0};
    return summary.daily[date];
  };

  sales.forEach(s=>{
    const d=day(s.date);
    if(d) d.sales+=Number(s.amount||0);
  });

  const saleById=new Map(sales.map(s=>[s.id,s]));
  receipts.forEach(r=>{
    const linked=saleById.get(r.saleId);
    const salesDate=r.salesDate||linked?.date||"";
    const d=day(salesDate);
    if(d) d.received+=Number(r.amount||0);
  });

  Object.values(summary.daily).forEach(d=>{
    d.unreceived=Math.max(0,Number(d.sales||0)-Number(d.received||0));
  });

  const addItem=(date,item,category,qty,revenue)=>{
    if(!date||!item) return;
    if(!summary.itemsByDate[date]) summary.itemsByDate[date]={};
    if(!summary.itemsByDate[date][item]){
      summary.itemsByDate[date][item]={qty:0,revenue:0,category:category||"Uncategorised"};
    }
    const x=summary.itemsByDate[date][item];
    x.qty+=Number(qty||0);
    x.revenue+=Number(revenue||0);
    if(category) x.category=category;
  };

  saleItems.forEach(x=>addItem(x.date,x.item,x.category,x.qty,x.revenue));

  // Manual sales may already carry item/category fields. Add only those without a linked saleItem.
  sales.forEach(s=>{
    if(!s.item) return;
    const hasLinked=saleItems.some(x=>x.saleId===s.id);
    if(!hasLinked) addItem(s.date,s.item,s.category,s.qty,s.amount);
  });

  const dates=Object.keys(summary.daily).filter(d=>Number(summary.daily[d].sales||0)!==0).sort();
  summary.latestSalesDate=dates.length?dates[dates.length-1]:"";

  state.dashboardSummary=summary;
  return summary;
}

rebuildDashboardSummary();
let filters={plFrom:"",plTo:"",cfFrom:"",cfTo:"",reportFrom:"",reportTo:""};
const save=()=>{rebuildDashboardSummary();localStorage.setItem("finsight_v5_state",JSON.stringify(state));renderAll()};
const toast=msg=>{const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(window.__toast);window.__toast=setTimeout(()=>t.classList.remove("show"),2200)};
const modal=$("#modalBackdrop");
function openModal(t,s,b){$("#modalTitle").textContent=t;$("#modalSub").textContent=s;$("#modalBody").innerHTML=b;appModal.style.position="";appModal.style.left="";appModal.style.top="";appModal.style.margin="";modal.classList.add("show")}
function closeModal(){modal.classList.remove("show")}
$("#closeModalBtn").onclick=closeModal; modal.onclick=null;

// Requested: every form can be moved horizontally/vertically and resized.
const appModal=$("#appModal"), modalHandle=$("#modalDragHandle");
let modalDragging=false, modalDX=0, modalDY=0;
modalHandle?.addEventListener("pointerdown",e=>{
  if(e.target.closest("button"))return;
  const r=appModal.getBoundingClientRect();
  appModal.style.position="fixed";
  appModal.style.left=r.left+"px";
  appModal.style.top=r.top+"px";
  appModal.style.margin="0";
  modalDX=e.clientX-r.left; modalDY=e.clientY-r.top;
  modalDragging=true;
  modalHandle.setPointerCapture?.(e.pointerId);
});
modalHandle?.addEventListener("pointermove",e=>{
  if(!modalDragging)return;
  const maxX=Math.max(0,window.innerWidth-appModal.offsetWidth);
  const maxY=Math.max(0,window.innerHeight-appModal.offsetHeight);
  appModal.style.left=Math.min(maxX,Math.max(0,e.clientX-modalDX))+"px";
  appModal.style.top=Math.min(maxY,Math.max(0,e.clientY-modalDY))+"px";
});
modalHandle?.addEventListener("pointerup",()=>modalDragging=false);

const pages={
 dashboard:["Executive Dashboard","Sales performance, item analysis and bank position."],
 sales:["Sales","Post sales first; receive the money separately."],
 receipts:["Receive Daily Collections","Allocate actual collections to the correct accounts."],
 bills:["Supplier Bills","Multi-line supplier invoices with supplier management."],
 cheques:["Write Cheque","Supplier payments and direct account payments."],
 petty:["Petty Cash Report","."],
 "fund-transfer":["Fund Transfer","Move funds between your own bank accounts."],
 "fund-deposit":["Fund Deposit","Record external funds received outside normal sales."],
 banking:["Banking & Reconciliation","Compare each bank's book balance with the statement balance."],
 inventory:["Inventory & Cost of Sales","Opening stock, weighted average cost and closing stock."],
 accounting:["Accounting","Chart of Accounts, date-filtered P&L and cash flow."],
 reports:["Reports Centre","Daily sales, detailed cost of sales, top items and P&L."],
 data:["Data & Imports","CSV templates and imports."],
 users:["Users & Roles","Manage company users, roles and access."]
};
$$(".nav-item").forEach(n=>n.onclick=()=>{$$(".nav-item").forEach(x=>x.classList.remove("active"));n.classList.add("active");$$(".page").forEach(x=>x.classList.remove("active"));$("#"+n.dataset.page).classList.add("active");$("#pageTitle").textContent=pages[n.dataset.page][0];$("#pageSub").textContent=pages[n.dataset.page][1];if(n.dataset.page==="reports")renderReports();if(n.dataset.page==="banking")renderBanking();window.scrollTo(0,0)});

const accountById=id=>state.accounts.find(a=>a.id===id);
const accountName=id=>accountById(id)?.name||"";
const accountOpts=(types=null,sub=null)=>state.accounts.filter(a=>a.active&&(!types||types.includes(a.type))&&(!sub||a.sub===sub)).map(a=>`<option value="${a.id}">${a.name}</option>`).join("");
const banks=()=>state.accounts.filter(a=>a.active&&a.type==="Asset"&&a.sub==="Bank");
const salesReceivable=()=>state.accounts.find(a=>a.name==="Sales Receivable");
const accountsPayable=()=>state.accounts.find(a=>a.name==="Accounts Payable");
const inventoryAccount=()=>state.accounts.find(a=>a.type==="Asset"&&a.sub==="Inventory");

function manageSimpleList(kind){
 if(kind==='stock'&&window.openStockItemManagerV18593)return window.openStockItemManagerV18593();
 const title=kind==="payment"?"Payment Types":kind==="supplier"?"Suppliers":"Stock Items";
 const arr=kind==="payment"?state.paymentTypes:kind==="supplier"?state.suppliers:state.stockItems;
 openModal(title,"Add or remove entries used in posting forms.",`<div class="inline-add"><input class="input" id="newListValue" placeholder="Add ${title.slice(0,-1)}"><button class="btn primary" id="addListValue">Add</button></div><div class="manage-list" id="manageList" style="margin-top:14px"></div>`);
 const render=()=>{$("#manageList").innerHTML=arr.length?arr.map((x,i)=>`<div class="manage-row"><span>${typeof x==="string"?x:x.name}</span><button class="mini-btn danger removeList" data-i="${i}">Delete</button></div>`).join(""):`<div class="empty-state">No entries yet.</div>`;$$('.removeList').forEach(b=>b.onclick=async()=>{const i=Number(b.dataset.i),item=arr[i];if(kind==="stock"&&item&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(item.id||''))){const sb=window.finsightSupabase;const cid=window.finsightOnline?.companyId;const {error}=await sb.from('stock_items').delete().eq('company_id',cid).eq('id',item.id);if(error)return toast(error.message||String(error));if(typeof window.finsightReloadCloudState==='function')await window.finsightReloadCloudState();return manageSimpleList('stock');}arr.splice(i,1);render();save()})};
 setTimeout(()=>{$("#addListValue").onclick=async()=>{const v=$("#newListValue").value.trim();if(!v)return;if(kind==="stock"){const sb=window.finsightSupabase,cid=window.finsightOnline?.companyId;if(!sb||!cid)return toast('Supabase is not connected');if(arr.some(x=>String(x.name||'').toLowerCase()===v.toLowerCase()))return toast('Stock item already exists');const btn=$("#addListValue");btn.disabled=true;btn.textContent='Adding…';try{const {data,error}=await sb.from('stock_items').insert({company_id:cid,name:v,unit:'Unit',is_active:true}).select('id,name,unit,is_active,track_variance').single();if(error)throw error;arr.push({id:data.id,name:data.name,unit:data.unit||'Unit'});$("#newListValue").value='';render();toast('Stock item added to Supabase');}catch(e){toast(e.message||String(e));}finally{btn.disabled=false;btn.textContent='Add';}}else{if(!arr.some(x=>(typeof x==="string"?x:x.name).toLowerCase()===v.toLowerCase()))arr.push(v);$("#newListValue").value="";render();save()}};render()},0)
}
$("#managePaymentTypesBtn").onclick=()=>manageSimpleList("payment");
$("#manageSuppliersBtn").onclick=()=>manageSimpleList("supplier");

$("#supplierStatementsBtn").onclick=()=>{
 openModal("Supplier Statements","Choose a supplier to view all bills, payments and the running balance.",`<div class="field"><label>Supplier</label><select id="stmtSupplier" class="input">${state.suppliers.map(x=>`<option>${x}</option>`).join("")}</select></div><div id="supplierStatementBox" style="margin-top:14px"></div>`);
 const renderStatement=()=>{const supplier=$("#stmtSupplier").value;let tx=[];state.bills.filter(b=>b.supplier===supplier).forEach(b=>{tx.push({date:b.date,type:"Bill",ref:b.invoice||"—",debit:b.total,credit:0});state.billPayments.filter(p=>p.billId===b.id).forEach(p=>tx.push({date:p.date,type:"Payment",ref:p.chequeNo||"Payment",debit:0,credit:p.amount}))});tx.sort((a,b)=>a.date.localeCompare(b.date));let balance=0;$("#supplierStatementBox").innerHTML=`<div class="statement-wrap"><table class="statement-table"><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Bill / Debit</th><th>Payment / Credit</th><th>Running Balance</th></tr></thead><tbody>${tx.length?tx.map(x=>{balance+=x.debit-x.credit;return `<tr><td>${x.date}</td><td>${x.type}</td><td>${x.ref}</td><td>${x.debit?fmt(x.debit):"—"}</td><td>${x.credit?fmt(x.credit):"—"}</td><td><b>${fmt(balance)}</b></td></tr>`}).join(""):`<tr><td colspan="6"><div class="empty-state">No supplier transactions yet.</div></td></tr>`}</tbody></table></div><div class="total-bar"><span>Supplier Balance</span><strong>${fmt(balance)}</strong></div>`};
 setTimeout(()=>{$("#stmtSupplier").onchange=renderStatement;renderStatement()},0)
};
$("#stockItemsBtn").onclick=()=>manageSimpleList("stock");

function quickAddPayment(selectId){
 openModal("Add Payment Type","Add a new value to the Payment Type dropdown.",`<div class="field"><label>Payment Type</label><input id="quickValue" class="input"></div><div class="modal-actions"><button class="btn primary" id="quickSave">Add</button></div>`);
 setTimeout(()=>$("#quickSave").onclick=()=>{const v=$("#quickValue").value.trim();if(!v)return;if(!state.paymentTypes.includes(v))state.paymentTypes.push(v);closeModal();save();openSalesForm(v)},0)
}
function openAccountForm(existing=null,callback=null){
 const a=existing||{name:"",type:"Income",sub:"Sales",cashflow:"Operating",active:true};
 openModal(existing?"Edit Account":"Add Account",existing?"Edit every Chart of Accounts field.":"Create a new Chart of Accounts entry.",`<div class="form-grid"><div class="field full"><label>Account Name</label><input id="aName" class="input" value="${a.name}"></div><div class="field"><label>Type</label><select id="aType" class="input">${["Asset","Liability","Equity","Income","Cost of Sales","Expense"].map(x=>`<option ${x===a.type?"selected":""}>${x}</option>`).join("")}</select></div><div class="field"><label>Sub-Type</label><input id="aSub" class="input" value="${a.sub}"></div><div class="field"><label>Cash Flow</label><select id="aCF" class="input">${["Operating","Investing","Financing","Non-cash"].map(x=>`<option ${x===a.cashflow?"selected":""}>${x}</option>`).join("")}</select></div></div><div class="modal-actions"><button class="btn primary" id="saveAccount">${existing?"Save Changes":"Add Account"}</button></div>`);
 setTimeout(()=>$("#saveAccount").onclick=()=>{const name=$("#aName").value.trim();if(!name)return toast("Account name is required");if(state.accounts.some(x=>x.id!==a.id&&x.name.toLowerCase()===name.toLowerCase()))return toast("An account with that name already exists");if(existing){a.name=name;a.type=$("#aType").value;a.sub=$("#aSub").value.trim();a.cashflow=$("#aCF").value}else state.accounts.push({id:uid("A"),name,type:$("#aType").value,sub:$("#aSub").value.trim(),cashflow:$("#aCF").value,active:true});closeModal();save();if(callback)callback()},0)
}
$("#addAccountBtn").onclick=()=>openAccountForm();

function openSalesForm(preselectPayment=null){
 openModal("Post Sales","Sales reference number has been removed. Payment Type and Income Account are selectable and extendable.",`<div class="form-grid"><div class="field"><label>Date</label><input id="sDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Payment Type</label><div class="inline-add"><select id="sPayment" class="input">${state.paymentTypes.map(x=>`<option ${x===preselectPayment?"selected":""}>${x}</option>`).join("")}</select><button class="btn" id="quickPayment">+ Add</button></div></div><div class="field"><label>Income Account</label><div class="inline-add"><select id="sIncome" class="input">${accountOpts(["Income"])}</select><button class="btn" id="quickIncome">+ Add</button></div></div><div class="field"><label>Total Sales</label><input id="sAmount" class="input" type="number" min="0" step="0.01"></div><div class="field full"><label>Memo</label><input id="sMemo" class="input"></div></div><div class="modal-actions"><button class="btn primary" id="saveSale">Post Sales</button></div>`);
 setTimeout(()=>{
  $("#quickPayment").onclick=()=>quickAddPayment("sPayment");
  $("#quickIncome").onclick=()=>{closeModal();openAccountForm(null,()=>openSalesForm(preselectPayment))};
  $("#saveSale").onclick=()=>{const amount=Number($("#sAmount").value||0);if(amount<=0)return toast("Enter total sales");state.sales.push({id:uid("S"),date:$("#sDate").value,paymentType:$("#sPayment").value,incomeId:$("#sIncome").value,memo:$("#sMemo").value,amount});closeModal();save();toast("Sales posted")}
 },0)
}
$("#postSalesBtn").onclick=()=>openSalesForm();

function openReceiveSales(){
 const open=state.sales.map(s=>{const rec=state.receipts.filter(r=>r.saleId===s.id).reduce((a,b)=>a+b.amount,0);return {...s,received:rec,outstanding:s.amount-rec}}).filter(s=>s.outstanding>.005);
 if(!open.length)return toast("There are no outstanding sales to receive");
 openModal("Receive Sales","Receipt number has been removed. Choose where the money was actually received.",`<div class="form-grid"><div class="field full"><label>Sales Entry</label><select id="rSale" class="input">${open.map(s=>`<option value="${s.id}">${s.date} · ${s.paymentType} · Outstanding ${fmt(s.outstanding)}</option>`).join("")}</select></div><div class="field"><label>Date Received</label><input id="rDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Received Into</label><div class="inline-add"><select id="rAccount" class="input">${accountOpts(["Asset"])}</select><button class="btn" id="quickReceiveAccount">+ Add</button></div></div><div class="field"><label>Amount</label><input id="rAmount" class="input" type="number" min="0" step="0.01"></div><div class="field full"><label>Memo</label><input id="rMemo" class="input"></div></div><div class="modal-actions"><button class="btn primary" id="saveReceipt">Receive Sales</button></div>`);
 setTimeout(()=>{
  $("#quickReceiveAccount").onclick=()=>{closeModal();openAccountForm(null,openReceiveSales)};
  $("#saveReceipt").onclick=()=>{const s=open.find(x=>x.id===$("#rSale").value),amount=Number($("#rAmount").value||0);if(amount<=0||amount>s.outstanding+.01)return toast("Amount must be within the outstanding sale balance");state.receipts.push({id:uid("R"),saleId:s.id,date:$("#rDate").value,accountId:$("#rAccount").value,amount,memo:$("#rMemo").value});closeModal();save();toast("Sales received")}
 },0)
}
$("#receiveSalesBtn").onclick=openReceiveSales;


function requestReason(title,subtitle,onConfirm){
 openModal(title,subtitle,`<div class="field"><label>Reason</label><textarea id="changeReason" class="input" rows="4" placeholder="Reason is required"></textarea></div><div class="modal-actions"><button class="btn primary" id="confirmReason">Continue</button></div>`);
 setTimeout(()=>$("#confirmReason").onclick=()=>{const reason=$("#changeReason").value.trim();if(!reason)return toast("Please enter a reason");onConfirm(reason)},0)
}
function editSale(id){
 const s=state.sales.find(x=>x.id===id);if(!s)return;
 requestReason("Edit Sale","A reason is required before changing a posted sale.",reason=>{
   openModal("Edit Sale","Update the posted sale. The audit reason will be retained.",`<div class="form-grid"><div class="field"><label>Date</label><input id="esDate" class="input" type="date" value="${s.date}"></div><div class="field"><label>Payment Type</label><select id="esPayment" class="input">${state.paymentTypes.map(x=>`<option ${x===s.paymentType?"selected":""}>${x}</option>`).join("")}</select></div><div class="field"><label>Income Account</label><select id="esIncome" class="input">${accountOpts(["Income"]).replace(`value="${s.incomeId}"`,`value="${s.incomeId}" selected`)}</select></div><div class="field"><label>Total Sales</label><input id="esAmount" class="input" type="number" value="${s.amount}" min="0" step="0.01"></div><div class="field full"><label>Memo</label><input id="esMemo" class="input" value="${s.memo||""}"></div></div><div class="modal-actions"><button class="btn primary" id="saveSaleEdit">Save Changes</button></div>`);
   setTimeout(()=>$("#saveSaleEdit").onclick=()=>{const amt=Number($("#esAmount").value||0),received=state.receipts.filter(r=>r.saleId===id).reduce((a,b)=>a+b.amount,0);if(amt<=0)return toast("Enter a valid sales amount");if(amt+0.01<received)return toast("Sales amount cannot be less than amount already received");state.auditLog.push({date:new Date().toISOString(),action:"EDIT SALE",target:id,reason,before:JSON.stringify(s)});s.date=$("#esDate").value;s.paymentType=$("#esPayment").value;s.incomeId=$("#esIncome").value;s.amount=amt;s.memo=$("#esMemo").value;closeModal();save();toast("Sale updated")},0)
 })
}
function deleteSale(id){
 const s=state.sales.find(x=>x.id===id);if(!s)return;
 requestReason("Delete Sale","A reason is required. Any receipts linked to this sale will also be removed so balances remain consistent.",reason=>{
   state.auditLog.push({date:new Date().toISOString(),action:"DELETE SALE",target:id,reason,before:JSON.stringify(s)});
   state.sales=state.sales.filter(x=>x.id!==id);
   state.receipts=state.receipts.filter(x=>x.saleId!==id);
   closeModal();save();toast("Sale deleted")
 })
}
function editReceipt(id){
 const r=state.receipts.find(x=>x.id===id);if(!r)return;
 const s=state.sales.find(x=>x.id===r.saleId);if(!s)return;
 const other=state.receipts.filter(x=>x.saleId===s.id&&x.id!==id).reduce((a,b)=>a+b.amount,0);
 openModal("Edit Received Payment","No reason is required.",`<div class="form-grid"><div class="field"><label>Date Received</label><input id="erDate" class="input" type="date" value="${r.date}"></div><div class="field"><label>Received Into</label><select id="erAccount" class="input">${accountOpts(["Asset"]).replace(`value="${r.accountId}"`,`value="${r.accountId}" selected`)}</select></div><div class="field"><label>Amount</label><input id="erAmount" class="input" type="number" value="${r.amount}" min="0" step="0.01"></div><div class="field full"><label>Memo</label><input id="erMemo" class="input" value="${r.memo||""}"></div></div><div class="modal-actions"><button class="btn primary" id="saveReceiptEdit">Save Changes</button></div>`);
 setTimeout(()=>$("#saveReceiptEdit").onclick=()=>{const amt=Number($("#erAmount").value||0);if(amt<=0||other+amt>s.amount+.01)return toast("Receipt would exceed the sale amount");r.date=$("#erDate").value;r.accountId=$("#erAccount").value;r.amount=amt;r.memo=$("#erMemo").value;closeModal();save();toast("Received payment updated")},0)
}
function deleteReceipt(id){
 if(!confirm("Delete this received payment?"))return;
 state.receipts=state.receipts.filter(x=>x.id!==id);save();toast("Received payment deleted")
}

function supplierSelect(selected=""){return `<select id="bSupplier" class="input">${state.suppliers.map(x=>`<option ${x===selected?"selected":""}>${x}</option>`).join("")}</select>`}
function addBillLine(tb){
 const tr=document.createElement("tr");
 tr.innerHTML=`<td><input class="line-desc" placeholder="Item / description"></td><td><select class="line-account">${accountOpts(["Asset","Cost of Sales","Expense"])}</select></td><td><input class="line-qty" type="number" min="0" step="0.001" value="1"></td><td><input class="line-rate" type="number" min="0" step="0.01" value="0"></td><td class="line-amount">KSh 0</td><td><button class="btn removeLine">×</button></td>`;
 tb.appendChild(tr);const calc=()=>{let total=0;$$("tr",tb).forEach(r=>{const v=Number($(".line-qty",r).value||0)*Number($(".line-rate",r).value||0);$(".line-amount",r).textContent=fmt(v);total+=v});$(".lineTotal",tb.closest(".modal")).textContent=fmt(total)};$$("input",tr).forEach(x=>x.oninput=calc);$(".removeLine",tr).onclick=()=>{tr.remove();calc()};calc()
}
function billLines(tb){return $$("tr",tb).map(r=>({desc:$(".line-desc",r).value.trim(),accountId:$(".line-account",r).value,qty:Number($(".line-qty",r).value||0),rate:Number($(".line-rate",r).value||0)})).filter(x=>x.qty*x.rate>0)}
function openBill(){
 openModal("Enter Supplier Bill","Supplier is selected from your supplier list; use Quick Add when a new supplier appears.",`<div class="form-grid"><div class="field"><label>Date</label><input id="bDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Supplier</label><div class="inline-add">${supplierSelect()}<button class="btn" id="quickSupplier">+ Add</button></div></div><div class="field"><label>Invoice No.</label><input id="bInvoice" class="input"></div><div class="field"><label>Due Date</label><input id="bDue" class="input" type="date"></div><div class="field full"><label>Memo</label><input id="bMemo" class="input"></div></div><div style="margin-top:14px;overflow:auto"><table class="line-table"><thead><tr><th>Item / Description</th><th>Account</th><th>Qty</th><th>Rate</th><th>Amount</th><th></th></tr></thead><tbody id="billLines"></tbody></table></div><button class="btn" id="addBillLine" style="margin-top:8px">+ Add Line</button><div class="total-bar"><span>Bill Total</span><strong class="lineTotal">KSh 0</strong></div><div class="modal-actions"><button class="btn primary" id="saveBill">Save Bill</button></div>`);
 setTimeout(()=>{
  $("#quickSupplier").onclick=()=>{closeModal();openModal("Add Supplier","Add a supplier to the supplier list.",`<div class="field"><label>Supplier Name</label><input id="newSupplierName" class="input"></div><div class="modal-actions"><button class="btn primary" id="saveNewSupplier">Add Supplier</button></div>`);setTimeout(()=>$("#saveNewSupplier").onclick=()=>{const v=$("#newSupplierName").value.trim();if(v&&!state.suppliers.includes(v))state.suppliers.push(v);closeModal();save();openBill()},0)};
  const tb=$("#billLines");addBillLine(tb);addBillLine(tb);$("#addBillLine").onclick=()=>addBillLine(tb);
  $("#saveBill").onclick=()=>{const supplier=$("#bSupplier").value,lines=billLines(tb),total=lines.reduce((a,x)=>a+x.qty*x.rate,0);if(!supplier)return toast("Add/select a supplier");if(!lines.length)return toast("Add at least one bill line");const inv=$("#bInvoice").value.trim();if(inv&&state.bills.some(b=>b.supplier===supplier&&b.invoice===inv))return toast("That supplier invoice number already exists");state.bills.push({id:uid("B"),date:$("#bDate").value,supplier,invoice:inv||"—",due:$("#bDue").value,memo:$("#bMemo").value,lines,total});lines.forEach(l=>{if(accountById(l.accountId)?.sub==="Inventory"&&!state.stockItems.some(x=>x.name.toLowerCase()===l.desc.toLowerCase())&&l.desc)state.stockItems.push({id:uid("ST"),name:l.desc,unit:"Unit"})});closeModal();save();toast("Supplier bill saved")}
 },0)
}
$("#newBillBtn").onclick=openBill;

function paidOnBill(billId){return state.billPayments.filter(x=>x.billId===billId).reduce((a,b)=>a+b.amount,0)}
function payBill(billId){
 const bill=state.bills.find(b=>b.id===billId),paid=paidOnBill(billId),balance=bill.total-paid;if(balance<=.005)return toast("Bill is already paid");
 openModal("Pay Bill",`${bill.supplier} · ${bill.invoice||"Invoice"} · Outstanding ${fmt(balance)}`,`<div class="form-grid"><div class="field"><label>Payment Date</label><input id="pbDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Pay From</label><select id="pbBank" class="input">${accountOpts(["Asset"])}</select></div><div class="field"><label>Amount</label><input id="pbAmount" class="input" type="number" value="${balance}" max="${balance}"></div><div class="field"><label>Cheque No. (Optional)</label><input id="pbCheque" class="input"></div></div><div class="modal-actions"><button class="btn primary" id="saveBillPayment">Pay Bill</button></div>`);
 setTimeout(()=>$("#saveBillPayment").onclick=()=>{const amount=Number($("#pbAmount").value||0),ch=$("#pbCheque").value.trim();if(amount<=0||amount>balance+.01)return toast("Invalid payment amount");if(ch&&([...state.cheques,...state.billPayments].some(x=>x.chequeNo===ch||x.no===ch)))return toast("Cheque number already exists");state.billPayments.push({id:uid("BP"),billId,date:$("#pbDate").value,bankId:$("#pbBank").value,amount,chequeNo:ch});closeModal();save();toast("Bill payment posted")},0)
}

function addChequeLine(tb){
 const tr=document.createElement("tr");tr.innerHTML=`<td><input class="line-desc" placeholder="Description"></td><td><select class="line-account">${accountOpts(["Asset","Liability","Expense","Cost of Sales"])}</select></td><td><input class="line-qty" type="number" value="1" min="0" step="0.001"></td><td><input class="line-rate" type="number" value="0" min="0" step="0.01"></td><td class="line-amount">KSh 0</td><td><button class="btn removeLine">×</button></td>`;tb.appendChild(tr);const calc=()=>{let t=0;$$("tr",tb).forEach(r=>{const v=Number($(".line-qty",r).value||0)*Number($(".line-rate",r).value||0);$(".line-amount",r).textContent=fmt(v);t+=v});$(".lineTotal",tb.closest(".modal")).textContent=fmt(t)};$$("input",tr).forEach(x=>x.oninput=calc);$(".removeLine",tr).onclick=()=>{tr.remove();calc()};calc()
}
function openCheque(){
 openModal("Write Cheque","Payee is selected from the supplier list. Cheque number is optional but duplicates are rejected.",`<div class="form-grid"><div class="field"><label>Date</label><input id="cDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Cheque No. (Optional)</label><input id="cNo" class="input"></div><div class="field"><label>Payee / Supplier</label><div class="inline-add"><select id="cPayee" class="input">${state.suppliers.map(x=>`<option>${x}</option>`).join("")}</select><button class="btn" id="cAddSupplier">+ Add</button></div></div><div class="field"><label>Bank / Cash Account</label><select id="cBank" class="input">${accountOpts(["Asset"])}</select></div><div class="field full"><label>Memo</label><input id="cMemo" class="input"></div></div><div style="margin-top:14px;overflow:auto"><table class="line-table"><thead><tr><th>Description</th><th>Account</th><th>Qty</th><th>Rate</th><th>Amount</th><th></th></tr></thead><tbody id="chequeLines"></tbody></table></div><button class="btn" id="addChequeLine" style="margin-top:8px">+ Add Line</button><div class="total-bar"><span>Cheque Total</span><strong class="lineTotal">KSh 0</strong></div><div class="modal-actions"><button class="btn primary" id="saveCheque">Save Cheque</button></div>`);
 setTimeout(()=>{
  $("#cAddSupplier").onclick=()=>{closeModal();manageSimpleList("supplier")};
  const tb=$("#chequeLines");addChequeLine(tb);$("#addChequeLine").onclick=()=>addChequeLine(tb);
  $("#saveCheque").onclick=()=>{const lines=billLines(tb),total=lines.reduce((a,x)=>a+x.qty*x.rate,0),no=$("#cNo").value.trim(),payee=$("#cPayee").value;if(!payee)return toast("Add/select a supplier");if(no&&([...state.cheques,...state.billPayments].some(x=>x.no===no||x.chequeNo===no)))return toast("Cheque number already exists");if(!lines.length)return toast("Add at least one cheque line");state.cheques.push({id:uid("C"),date:$("#cDate").value,no,payee,bankId:$("#cBank").value,memo:$("#cMemo").value,lines,total});closeModal();save();toast("Cheque posted")}
 },0)
}
$("#writeChequeBtn").onclick=openCheque;

function accountBalance(accountId,asAt="9999-12-31"){
 let b=0;
 state.receipts.filter(x=>x.date<=asAt&&x.accountId===accountId).forEach(x=>b+=x.amount);
 state.cheques.filter(x=>x.date<=asAt&&x.bankId===accountId).forEach(x=>b-=x.total);
 state.billPayments.filter(x=>x.date<=asAt&&x.bankId===accountId).forEach(x=>b-=x.amount);
 return b
}
function allCashFlow(f="",t=""){
 let moneyIn=0,moneyOut=0;
 state.receipts.filter(x=>inRange(x.date,f,t)).forEach(x=>moneyIn+=x.amount);
 state.cheques.filter(x=>inRange(x.date,f,t)).forEach(x=>moneyOut+=x.total);
 state.billPayments.filter(x=>inRange(x.date,f,t)).forEach(x=>moneyOut+=x.amount);
 return {moneyIn,moneyOut,net:moneyIn-moneyOut}
}
function openingStockValue(f="",t=""){return state.stock.opening.filter(x=>inRange(x.date||"",f,t)).reduce((a,x)=>a+x.qty*x.unitCost,0)}
function closingStockValue(f="",t=""){return state.stock.closing.filter(x=>inRange(x.date||"",f,t)).reduce((a,x)=>a+x.qty*x.unitCost,0)}
function inventoryPurchases(f="",t=""){
 let n=0;
 state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{if(accountById(l.accountId)?.sub==="Inventory")n+=l.qty*l.rate}));
 state.cheques.filter(c=>inRange(c.date,f,t)).forEach(c=>c.lines.forEach(l=>{if(accountById(l.accountId)?.sub==="Inventory")n+=l.qty*l.rate}));
 return n
}
function plData(f="",t=""){
 const revenue=state.sales.filter(s=>inRange(s.date,f,t)).reduce((a,b)=>a+b.amount,0);
 let directCogs=0,opex=0;
 state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{const type=accountById(l.accountId)?.type;if(type==="Cost of Sales")directCogs+=l.qty*l.rate;if(type==="Expense")opex+=l.qty*l.rate}));
 state.cheques.filter(c=>inRange(c.date,f,t)).forEach(c=>c.lines.forEach(l=>{const type=accountById(l.accountId)?.type;if(type==="Cost of Sales")directCogs+=l.qty*l.rate;if(type==="Expense")opex+=l.qty*l.rate}));
 const stockCogs=openingStockValue(f,t)+inventoryPurchases(f,t)-closingStockValue(f,t);
 const cogs=directCogs+stockCogs;
 return {revenue,cogs,gross:revenue-cogs,opex,net:revenue-cogs-opex}
}

function stockPurchaseSummary(itemName,f="",t=""){
 let qty=0,value=0,byDate={};
 const add=(date,q,r)=>{qty+=q;value+=q*r;byDate[date]=(byDate[date]||0)+q*r};
 state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{if(accountById(l.accountId)?.sub==="Inventory"&&l.desc.trim().toLowerCase()===itemName.toLowerCase())add(b.date,l.qty,l.rate)}));
 state.cheques.filter(c=>inRange(c.date,f,t)).forEach(c=>c.lines.forEach(l=>{if(accountById(l.accountId)?.sub==="Inventory"&&l.desc.trim().toLowerCase()===itemName.toLowerCase())add(c.date,l.qty,l.rate)}));
 return {qty,value,byDate}
}
function weightedCost(itemName){
 const op=state.stock.opening.filter(x=>x.item===itemName).slice(-1)[0],p=stockPurchaseSummary(itemName);
 const oq=op?.qty||0,ov=oq*(op?.unitCost||0),q=oq+p.qty;
 return q? (ov+p.value)/q : (op?.unitCost||0)
}
function openStock(type){
 if(!state.stockItems.length)return toast("Add a stock item first");
 const title=type==="opening"?"Opening Stock":"Closing Stock";
 openModal(title,type==="opening"?"Choose stock items and enter opening quantity/unit cost.":"Closing unit cost is calculated using weighted average cost.",`<div style="overflow:auto"><table class="line-table"><thead><tr><th>Stock Item</th><th>Qty</th><th>${type==="opening"?"Unit Cost":"Calculated Unit Cost"}</th><th>Value</th><th></th></tr></thead><tbody id="stockLines"></tbody></table></div><button class="btn" id="addStockLine" style="margin-top:8px">+ Add Item</button><div class="modal-actions"><button class="btn primary" id="saveStock">Save ${title}</button></div>`);
 setTimeout(()=>{
  const tb=$("#stockLines");const add=()=>{const tr=document.createElement("tr");const opts=state.stockItems.map(x=>`<option>${x.name}</option>`).join("");tr.innerHTML=`<td><select class="input si">${opts}</select></td><td><input class="input sq" type="number" min="0" step="0.001" value="0"></td><td><input class="input sc" type="number" min="0" step="0.01" ${type==="closing"?"readonly":""}></td><td class="sv">KSh 0</td><td><button class="btn">×</button></td>`;tb.appendChild(tr);const calc=()=>{const item=$(".si",tr).value;if(type==="closing")$(".sc",tr).value=weightedCost(item).toFixed(2);$(".sv",tr).textContent=fmt(Number($(".sq",tr).value||0)*Number($(".sc",tr).value||0))};$$("input,select",tr).forEach(i=>i.oninput=calc);$("button",tr).onclick=()=>tr.remove();calc()};add();$("#addStockLine").onclick=add;$("#saveStock").onclick=()=>{state.stock[type]=$$("tr",tb).map(r=>({item:$(".si",r).value,qty:Number($(".sq",r).value||0),unitCost:Number($(".sc",r).value||0),date:today()}));closeModal();save();toast(`${title} saved`)};
 },0)
}
$("#openingStockBtn").onclick=()=>openStock("opening");$("#closingStockBtn").onclick=()=>openStock("closing");

function renderDashboard(){
 const days=Number($("#dashboardRange").value||7),end=new Date(),start=new Date(end);start.setDate(end.getDate()-days+1);const prevStart=new Date(start);prevStart.setDate(start.getDate()-days);const prevEnd=new Date(start);prevEnd.setDate(start.getDate()-1);
 const f=start.toISOString().slice(0,10),t=end.toISOString().slice(0,10),pf=prevStart.toISOString().slice(0,10),pt=prevEnd.toISOString().slice(0,10);
 const cur=state.sales.filter(s=>inRange(s.date,f,t)).reduce((a,b)=>a+b.amount,0),prev=state.sales.filter(s=>inRange(s.date,pf,pt)).reduce((a,b)=>a+b.amount,0),received=state.receipts.filter(r=>inRange(r.date,f,t)).reduce((a,b)=>a+b.amount,0),pl=plData(f,t);
 $("#dashSales").textContent=fmt(cur);$("#dashReceived").textContent=fmt(received);$("#dashOutstanding").textContent=fmt(state.sales.reduce((a,b)=>a+b.amount,0)-state.receipts.reduce((a,b)=>a+b.amount,0));$("#dashProfit").textContent=fmt(pl.net);
 let pct=prev?((cur-prev)/prev*100):null;$("#dashTrendWrap").innerHTML=pct===null?`<span class="trend-chip trend-flat">No previous-period sales</span>`:`<span class="trend-chip ${pct>0?"trend-up":pct<0?"trend-down":"trend-flat"}">${pct>0?"▲":pct<0?"▼":"•"} ${Math.abs(pct).toFixed(1)}% ${pct>0?"increase":pct<0?"decrease":"no change"}</span>`;
 const last7=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const ds=d.toISOString().slice(0,10);last7.push({date:ds,label:d.toLocaleDateString(undefined,{weekday:"short"}),value:state.sales.filter(s=>s.date===ds).reduce((a,b)=>a+b.amount,0)})}
 const max=Math.max(...last7.map(x=>x.value),1),pts=last7.map((x,i)=>`${20+i*(660/6)},${190-(x.value/max)*150}`).join(" ");
 $("#salesSvg").innerHTML=`<svg viewBox="0 0 700 210" preserveAspectRatio="none"><defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#fff"/></linearGradient></defs><line class="chart-axis" x1="20" y1="190" x2="680" y2="190"/><polygon class="chart-area" points="20,190 ${pts} 680,190"/><polyline class="chart-line" points="${pts}"/>${last7.map((x,i)=>`<circle class="chart-dot" cx="${20+i*(660/6)}" cy="${190-(x.value/max)*150}" r="5"><title>${x.date}: ${fmt(x.value)}</title></circle>`).join("")}</svg>`;$("#salesLabels").innerHTML=last7.map(x=>`<span>${x.label}</span>`).join("");
 const cur7=last7.reduce((a,b)=>a+b.value,0);let prev7=0;for(let i=13;i>=7;i--){const d=new Date();d.setDate(d.getDate()-i);prev7+=state.sales.filter(s=>s.date===d.toISOString().slice(0,10)).reduce((a,b)=>a+b.amount,0)}const d7=prev7?((cur7-prev7)/prev7*100):null;
 $("#salesAnalysis").innerHTML=`<div class="metric-box"><span>Current 7 Days</span><div class="big">${fmt(cur7)}</div></div><div class="metric-box" style="margin-top:10px"><span>Previous 7 Days</span><div class="big">${fmt(prev7)}</div></div><div class="insight" style="margin-top:10px"><strong>${d7===null?"Comparison unavailable":d7>=0?"Sales increased":"Sales decreased"}</strong><p>${d7===null?"Post sales across both periods to calculate a change.":`${Math.abs(d7).toFixed(1)}% ${d7>=0?"increase":"decrease"} against the previous 7 days.`}</p></div>`;
 const itemMap={};state.saleItems.filter(x=>inRange(x.date,f,t)).forEach(x=>{itemMap[x.item]=itemMap[x.item]||{qty:0,revenue:0,category:x.category};itemMap[x.item].qty+=x.qty;itemMap[x.item].revenue+=x.revenue});const items=Object.entries(itemMap).sort((a,b)=>b[1].revenue-a[1].revenue);
 $("#topItems").innerHTML=items.length?items.slice(0,5).map(([n,v],i)=>`<div class="rank-row"><div class="rank-no">${i+1}</div><div><b>${n}</b><small>${v.qty} units · ${v.category}</small></div><b>${fmt(v.revenue)}</b></div>`).join(""):`<div class="empty-state">No item-level sales yet.</div>`;
 $("#bottomItems").innerHTML=items.length?items.slice(-2).reverse().map(([n,v],i)=>`<div class="rank-row bottom"><div class="rank-no">${i+1}</div><div><b>${n}</b><small>${v.qty} units · ${v.category}</small></div><b>${fmt(v.revenue)}</b></div>`).join(""):`<div class="empty-state">No item-level sales yet.</div>`;
 const cat={};state.saleItems.filter(x=>inRange(x.date,f,t)).forEach(x=>cat[x.category]=(cat[x.category]||0)+x.revenue);const cats=Object.entries(cat).sort((a,b)=>b[1]-a[1]),colors=["#4f46e5","#06b6d4","#16a34a","#f59e0b","#ec4899","#8b5cf6","#64748b"],tot=cats.reduce((a,b)=>a+b[1],0);let acc=0,stops=[];cats.forEach(([n,v],i)=>{const a=acc/tot*360;acc+=v;const b=acc/tot*360;stops.push(`${colors[i%colors.length]} ${a}deg ${b}deg`)});if($("#categoryPie"))$("#categoryPie").style.background=cats.length?`conic-gradient(${stops.join(",")})`:"#e5e7eb";if($("#categoryLegend"))$("#categoryLegend").innerHTML=cats.length?cats.map(([n,v],i)=>`<div class="legend-row"><span class="legend-key"><i class="legend-swatch" style="background:${colors[i%colors.length]}"></i>${n}</span><b>${(v/tot*100).toFixed(1)}%</b></div>`).join(""):`<div class="empty-state">No category data yet.</div>`;
 $("#bankCards").innerHTML=banks().length?banks().map(b=>`<div class="card kpi"><div class="label">${b.name}</div><div class="value" data-fs-bank-ledger="${b.id}">Loading…</div><div class="sub">Book balance</div></div>`).join(""):`<div class="card empty-state">No bank accounts have been created in the Chart of Accounts.</div>`
  window.fsRefreshDashboardBankGL?.();
}
$("#dashboardRange").onchange=renderDashboard;

function renderBanking(){
 const bs=banks();$("#reconBank").innerHTML=bs.map(x=>`<option value="${x.id}">${x.name}</option>`).join("");if(!$("#reconDate").value)$("#reconDate").value=today();updateReconBook()
}
function updateReconBook(){const id=$("#reconBank").value,date=$("#reconDate").value||today();$("#reconBook").textContent=fmt(id?accountBalance(id,date):0)}
$("#reconBank").onchange=updateReconBook;$("#reconDate").onchange=updateReconBook;
$("#checkReconBtn").onclick=()=>{const id=$("#reconBank").value,stmt=Number($("#statementBalance").value);if(!id)return toast("Create/select a bank account");if($("#statementBalance").value==="")return toast("Enter statement balance");const book=accountBalance(id,$("#reconDate").value),diff=stmt-book;$("#reconDifference").textContent=fmt(diff);$("#reconMessage").textContent=Math.abs(diff)<.005?"Matched — book and statement balances agree.":"Not matched — investigate the difference before completing reconciliation.";$("#downloadReconBtn").disabled=Math.abs(diff)>=.005;$("#downloadReconBtn").dataset.book=book;$("#downloadReconBtn").dataset.stmt=stmt};
$("#downloadReconBtn").onclick=()=>{const bank=accountById($("#reconBank").value);const csv=`Bank,As At,Book Balance,Statement Balance,Difference,Status\n"${bank?.name||""}",${$("#reconDate").value},${$("#downloadReconBtn").dataset.book},${$("#downloadReconBtn").dataset.stmt},0,Matched`;const blob=new Blob([csv],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Bank_Reconciliation_"+(bank?.name||"Bank").replace(/\s+/g,"_")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)};

function renderAccounting(){
 const coa=$("#coaTable");coa.innerHTML=state.accounts.map(a=>`<tr><td><b>${a.name}</b></td><td>${a.type}</td><td>${a.sub}</td><td>${a.cashflow}</td><td><span class="badge green">Active</span></td><td><div class="account-actions"><button class="mini-btn editAccount" data-id="${a.id}">Edit</button><button class="mini-btn danger deleteAccount" data-id="${a.id}">Delete</button></div></td></tr>`).join("");
 $$(".editAccount").forEach(b=>b.onclick=()=>openAccountForm(accountById(b.dataset.id)));
 $$(".deleteAccount").forEach(b=>b.onclick=()=>{const id=b.dataset.id,used=state.sales.some(x=>x.incomeId===id)||state.receipts.some(x=>x.accountId===id)||state.bills.some(x=>x.lines.some(l=>l.accountId===id))||state.cheques.some(x=>x.bankId===id||x.lines.some(l=>l.accountId===id))||state.billPayments.some(x=>x.bankId===id);if(used)return toast("This account is already used by transactions and cannot be deleted");if(confirm("Delete this account?")){state.accounts=state.accounts.filter(x=>x.id!==id);save()}});
 const c=allCashFlow(filters.cfFrom,filters.cfTo);$("#cfBox").innerHTML=`<div class="grid three"><div class="metric-box"><span>Money In</span><div class="big up">${fmt(c.moneyIn)}</div></div><div class="metric-box"><span>Money Out</span><div class="big down">${fmt(c.moneyOut)}</div></div><div class="metric-box"><span>Net Effect</span><div class="big ${c.net>=0?"up":"down"}">${c.net>=0?"+":""}${fmt(c.net)}</div></div></div><div class="insight" style="margin-top:12px"><strong>${c.net>=0?"Positive cash movement":"Negative cash movement"}</strong><p>${c.net>=0?"Cash inflows exceeded cash outflows for the selected period.":"Cash outflows exceeded cash inflows for the selected period."}</p></div>`
}
$("#applyPlFilter").onclick=()=>{filters.plFrom=$("#plFrom").value;filters.plTo=$("#plTo").value;renderAccounting()};$("#applyCfFilter").onclick=()=>{filters.cfFrom=$("#cfFrom").value;filters.cfTo=$("#cfTo").value;renderAccounting()};

function reportHeader(title,f,t){
 const company=window.finsightOnline?.company?.name||window.finsightOnline?.profile?.company_name||window.finsightOnline?.companyName||'Company not selected';
 const clean=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const period=f==='As at'?'As at '+(t||'Current'):(f||'Beginning')+' to '+(t||'Current');
 return `<div class="report-headline fs-branded-report fs-stacked-report-heading"><div class="fs-report-words"><div class="fs-report-company-name">${clean(company).toUpperCase()}</div><h3>${clean(title)}</h3><div class="fs-report-dates">Period: ${clean(period)}</div></div></div>`;
}

function balanceSheetData(asAt="9999-12-31"){
 const assets=[];
 state.accounts.filter(a=>a.active&&a.type==="Asset"&&["Bank","Cash"].includes(a.sub)).forEach(a=>{
   let amount=0;
   state.receipts.filter(x=>x.accountId===a.id&&x.date<=asAt).forEach(x=>amount+=x.amount);
   state.cheques.filter(x=>x.bankId===a.id&&x.date<=asAt).forEach(x=>amount-=x.total);
   state.billPayments.filter(x=>x.bankId===a.id&&x.date<=asAt).forEach(x=>amount-=x.amount);
   assets.push({name:a.name,amount})
 });
 const salesTotal=state.sales.filter(x=>x.date<=asAt).reduce((a,b)=>a+b.amount,0), receipts=state.receipts.filter(x=>x.date<=asAt).reduce((a,b)=>a+b.amount,0);
 const receivable=salesTotal-receipts;if(Math.abs(receivable)>.005)assets.push({name:"Sales Receivable",amount:receivable});
 const inv=state.stock.closing.filter(x=>(x.date||"")<=asAt).reduce((a,x)=>a+x.qty*x.unitCost,0);if(Math.abs(inv)>.005)assets.push({name:"Inventory",amount:inv});
 const liabilities=[];
 const ap=state.bills.filter(x=>x.date<=asAt).reduce((a,b)=>a+b.total,0)-state.billPayments.filter(x=>x.date<=asAt).reduce((a,b)=>a+b.amount,0);
 if(Math.abs(ap)>.005)liabilities.push({name:"Accounts Payable",amount:ap});
 const totalAssets=assets.reduce((a,b)=>a+b.amount,0),totalLiabilities=liabilities.reduce((a,b)=>a+b.amount,0),equity=totalAssets-totalLiabilities;
 return {assets,liabilities,totalAssets,totalLiabilities,equity}
}
function renderReports(){const f=filters.reportFrom,t=filters.reportTo,dates=[...new Set(state.sales.filter(x=>inRange(x.date,f,t)).map(x=>x.date))].sort();const periodPaymentTotals=new Map();state.sales.filter(s=>inRange(s.date,f,t)).forEach(s=>{const pt=s.paymentType;periodPaymentTotals.set(pt,(periodPaymentTotals.get(pt)||0)+Number(s.amount||0))});const visiblePaymentTypes=state.paymentTypes.filter(pt=>Math.abs(periodPaymentTotals.get(pt)||0)>0.000001);$('#reportDaily').innerHTML=`<div class="report-card">${reportHeader('DAILY SALES REPORT',f,t)}<table><thead><tr class="grouped-head"><th rowspan="2">Date</th>${visiblePaymentTypes.map(p=>`<th colspan="3">${p.toUpperCase()}</th>`).join('')}<th rowspan="2" class="fs-daily-number">Total Sales</th><th rowspan="2">Comment</th></tr><tr class="sub-head">${visiblePaymentTypes.map(()=>'<th>POS</th><th>ACTUAL</th><th>UNRECEIVED</th>').join('')}</tr></thead><tbody>${dates.length?dates.map(d=>`<tr><td>${d}</td>${visiblePaymentTypes.map(pt=>{const ss=state.sales.filter(s=>s.date===d&&s.paymentType===pt),pos=ss.reduce((a,b)=>a+b.amount,0),ids=ss.map(x=>x.id),act=state.receipts.filter(r=>ids.includes(r.saleId)).reduce((a,b)=>a+b.amount,0);return `<td>${fmt(pos)}</td><td>${fmt(act)}</td><td>${fmt(pos-act)}</td>`}).join('')}<td class="fs-daily-number"><b>${fmt(state.sales.filter(s=>s.date===d).reduce((total,s)=>total+Number(s.amount||0),0))}</b></td><td><input class="comment-input dailyComment" data-date="${d}" value="${state.dailyComments[d]||''}" placeholder="Explanation / comment"></td></tr>`).join(''):`<tr><td colspan="${visiblePaymentTypes.length*3+3}"><div class="empty-state">No sales in this period.</div></td></tr>`}</tbody><tfoot><tr class="fs-daily-footer"><th colspan="${1+visiblePaymentTypes.length*3}" style="text-align:right">Total Sales</th><th class="fs-daily-number">${fmt(state.sales.filter(s=>inRange(s.date,f,t)).reduce((total,s)=>total+Number(s.amount||0),0))}</th><th></th></tr></tfoot></table></div>`;$$('.dailyComment').forEach(x=>x.onchange=()=>{state.dailyComments[x.dataset.date]=x.value;localStorage.setItem('finsight_v5_state',JSON.stringify(state))});const items=[...new Set([...state.stockItems.map(x=>x.name),...state.stock.opening.map(x=>x.item),...state.stock.closing.map(x=>x.item)])],purchaseDates=[...new Set(state.bills.filter(b=>inRange(b.date,f,t)).flatMap(b=>b.lines.filter(l=>l.group==='Purchase Item'||(!l.group&&accountById(l.accountId)?.sub==='Inventory')).map(()=>b.date)))].sort(),rows=[];let totc=0;items.forEach(item=>{const op=state.stock.opening.find(x=>x.item===item),cl=state.stock.closing.find(x=>x.item===item),p=stockPurchaseSummary(item,f,t),oq=op?.qty||0,oc=op?.unitCost||0,ov=oq*oc,cogas=ov+p.value,cq=cl?.qty||0,w=weightedCost(item),cv=cq*w,cons=cogas-cv;totc+=cons;rows.push({item,oq,oc,ov,p,cogas,cq,w,cv,cons})});$('#reportCogs').innerHTML=`<div class="report-card">${reportHeader('COST OF SALES REPORT',f,t)}<table class="cogs-report-table"><thead><tr><th>Item</th><th>Opening Units</th><th>Opening Price</th><th>Opening Value</th>${purchaseDates.map(d=>`<th>Purchases ${d}</th>`).join('')}<th>Total Purchases</th><th>COGAS</th><th>Closing Units</th><th>Closing Unit Price</th><th>Closing Value</th><th>Consumption</th><th>Consumption %</th></tr></thead><tbody>${rows.length?rows.map(o=>`<tr><td><b>${o.item}</b></td><td>${o.oq.toFixed(3)}</td><td>${fmt(o.oc)}</td><td>${fmt(o.ov)}</td>${purchaseDates.map(d=>`<td>${fmt(o.p.byDate[d]||0)}</td>`).join('')}<td>${fmt(o.p.value)}</td><td>${fmt(o.cogas)}</td><td>${o.cq.toFixed(3)}</td><td>${fmt(o.w)}</td><td>${fmt(o.cv)}</td><td>${fmt(o.cons)}</td><td>${totc?(o.cons/totc*100).toFixed(1):'0.0'}%</td></tr>`).join(''):'<tr><td colspan="12"><div class="empty-state">No inventory data.</div></td></tr>'}</tbody></table></div>`;const im={};state.saleItems.filter(x=>inRange(x.date,f,t)).forEach(x=>{im[x.item]=im[x.item]||{category:x.category,qty:0,revenue:0};im[x.item].qty+=x.qty;im[x.item].revenue+=x.revenue});state.sales.filter(x=>x.item&&inRange(x.date,f,t)&&!state.saleItems.some(si=>si.saleId===x.id)).forEach(x=>{im[x.item]=im[x.item]||{category:x.category,qty:0,revenue:0};im[x.item].qty+=x.qty||0;im[x.item].revenue+=x.amount});const ir=Object.entries(im).sort((a,b)=>b[1].revenue-a[1].revenue),it=ir.reduce((a,b)=>a+b[1].revenue,0);$('#reportItems').innerHTML=`<div class="report-card">${reportHeader('TOP ITEMS SOLD REPORT',f,t)}<table><thead><tr><th>Rank</th><th>Category</th><th>Item</th><th>Quantity</th><th>Average Price</th><th>Revenue</th><th>% Sale</th></tr></thead><tbody>${ir.length?ir.map(([n,v],i)=>`<tr><td>${i+1}</td><td>${v.category}</td><td>${n}</td><td>${v.qty}</td><td>${fmt(v.qty?v.revenue/v.qty:0)}</td><td>${fmt(v.revenue)}</td><td>${it?(v.revenue/it*100).toFixed(1):'0.0'}%</td></tr>`).join(''):'<tr><td colspan="7"><div class="empty-state">No item sales data.</div></td></tr>'}</tbody></table></div>`}
$$(".report-tab").forEach(b=>b.onclick=()=>{$$(".report-tab").forEach(x=>x.classList.remove("active"));b.classList.add("active");$$(".report-panel").forEach(x=>{x.classList.add("hidden");x.classList.remove("active")});const map={daily:"reportDaily",cogs:"reportCogs",items:"reportItems",pl:"reportPl",cashflow:"reportCashFlow",balance:"reportBalance"};$("#"+map[b.dataset.report]).classList.remove("hidden");$("#"+map[b.dataset.report]).classList.add("active")});
$("#refreshReportsBtn").onclick=()=>{filters.reportFrom=$("#reportFrom").value;filters.reportTo=$("#reportTo").value;renderReports();toast("Report refreshed")};$("#printReportBtn").onclick=()=>window.print();

const templates={
 sales:`Date,Payment_Type,Income_Account,Memo,Item,Category,Quantity,Line_Revenue
2026-08-29,Cash,Food Sales,Lunch sales,Double Smash Burger,Burgers,2,1500
2026-08-29,Cash,Food Sales,Lunch sales,Dynamite Loaded Fries,Loaded Fries,1,650
2026-08-29,Card,Food Sales,Evening sales,Chicken Pizza,Pizzas,1,1200`,
 bills:`Date,Supplier,Invoice_No,Due_Date,Memo,Line_Description,Account,Quantity,Rate
2026-08-29,Fresh Foods Ltd,INV-1001,2026-09-05,Weekly supplies,Chicken Breast,Inventory,20,620
2026-08-29,Fresh Foods Ltd,INV-1001,2026-09-05,Weekly supplies,Packaging,Packaging,100,25`,
 petty:`Date,Reference,Payee,Expense_Account,Paid_From,Amount
2026-08-29,PC-001,City Cabs,Transport,Petty Cash,2000`,
 stock:`Date,Stock_Type,Item,Unit,Quantity,Unit_Cost
2026-08-01,Opening,Chicken Breast,KG,36.665,600
2026-08-31,Closing,Chicken Breast,KG,40.991,`
};
$$(".sampleBtn").forEach(b=>b.onclick=()=>{const blob=new Blob([templates[b.dataset.kind]],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="FinSight_"+b.dataset.kind+"_template.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)});
function parseCSV(text){const lines=text.replace(/\r/g,"").split("\n").filter(x=>x.trim());if(!lines.length)return {h:[],rows:[]};const split=line=>{let out=[],cur="",q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){cur+='"';i++}else q=!q}else if(c===","&&!q){out.push(cur);cur=""}else cur+=c}out.push(cur);return out};return {h:split(lines[0]),rows:lines.slice(1).map(split)}}
let importKind=null;const fi=$("#csvInput");$$(".uploadBtn").forEach(b=>b.onclick=()=>{importKind=b.dataset.kind;fi.value="";fi.click()});
fi.onchange=()=>{const file=fi.files[0];if(!file)return;const rd=new FileReader();rd.onload=()=>{const p=parseCSV(rd.result),idx=name=>p.h.findIndex(x=>x.trim().toLowerCase()===name.toLowerCase());openModal("CSV Preview",`${file.name} · ${p.rows.length} rows`, `<div class="insight"><strong>Detected columns</strong><p>${p.h.join(" · ")}</p></div><div style="overflow:auto"><table><thead><tr>${p.h.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${p.rows.slice(0,5).map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="modal-actions"><button class="btn primary" id="acceptImport">Accept Import</button></div>`);setTimeout(()=>$("#acceptImport").onclick=()=>{
 if(importKind==="sales"){const groups={};p.rows.forEach(r=>{const date=r[idx("Date")],pt=r[idx("Payment_Type")]||"Other",incName=r[idx("Income_Account")]||"Food Sales",memo=r[idx("Memo")]||"",item=r[idx("Item")]||"Unspecified",category=r[idx("Category")]||"Uncategorised",qty=Number(r[idx("Quantity")]||0),rev=Number(r[idx("Line_Revenue")]||0);if(!state.paymentTypes.includes(pt))state.paymentTypes.push(pt);let acc=state.accounts.find(a=>a.name.toLowerCase()===incName.toLowerCase()&&a.type==="Income");if(!acc){acc={id:uid("A"),name:incName,type:"Income",sub:"Sales",cashflow:"Operating",active:true};state.accounts.push(acc)}const key=[date,pt,acc.id,memo].join("|");groups[key]=groups[key]||{date,paymentType:pt,incomeId:acc.id,memo,amount:0};groups[key].amount+=rev;state.saleItems.push({date,item,category,qty,revenue:rev})});Object.values(groups).forEach(g=>state.sales.push({id:uid("S"),...g}))}
 if(importKind==="bills"){const groups={};p.rows.forEach(r=>{const date=r[idx("Date")],supplier=r[idx("Supplier")],invoice=r[idx("Invoice_No")]||"—",due=r[idx("Due_Date")]||"",memo=r[idx("Memo")]||"",desc=r[idx("Line_Description")]||"",accName=r[idx("Account")]||"Inventory",qty=Number(r[idx("Quantity")]||0),rate=Number(r[idx("Rate")]||0);if(supplier&&!state.suppliers.includes(supplier))state.suppliers.push(supplier);let acc=state.accounts.find(a=>a.name.toLowerCase()===accName.toLowerCase());if(!acc){acc={id:uid("A"),name:accName,type:accName.toLowerCase()==="inventory"?"Asset":"Expense",sub:accName.toLowerCase()==="inventory"?"Inventory":"Operating Expense",cashflow:"Operating",active:true};state.accounts.push(acc)}const k=supplier+"|"+invoice;groups[k]=groups[k]||{id:uid("B"),date,supplier,invoice,due,memo,lines:[],total:0};groups[k].lines.push({desc,accountId:acc.id,qty,rate});groups[k].total+=qty*rate;if(acc.sub==="Inventory"&&desc&&!state.stockItems.some(x=>x.name.toLowerCase()===desc.toLowerCase()))state.stockItems.push({id:uid("ST"),name:desc,unit:"Unit"})});Object.values(groups).forEach(g=>state.bills.push(g))}
 if(importKind==="stock"){p.rows.forEach(r=>{const date=r[idx("Date")],type=(r[idx("Stock_Type")]||"").toLowerCase(),item=r[idx("Item")],qty=Number(r[idx("Quantity")]||0),cost=Number(r[idx("Unit_Cost")]||0);if(item&&!state.stockItems.some(x=>x.name.toLowerCase()===item.toLowerCase()))state.stockItems.push({id:uid("ST"),name:item,unit:r[idx("Unit")]||"Unit"});if(type==="opening")state.stock.opening.push({date,item,qty,unitCost:cost});if(type==="closing")state.stock.closing.push({date,item,qty,unitCost:cost||weightedCost(item)})})}
 closeModal();save();toast("CSV imported")
 },0)};rd.readAsText(file)};

function renderTables(){
 const total=state.sales.reduce((a,b)=>a+b.amount,0),received=state.receipts.reduce((a,b)=>a+b.amount,0);
 const receivedBySale=new Map();for(const r of state.receipts){receivedBySale.set(r.saleId,(receivedBySale.get(r.saleId)||0)+Number(r.amount||0));}
 const salesById=new Map(state.sales.map(s=>[s.id,s]));$("#salesTotal").textContent=fmt(total);$("#salesReceived").textContent=fmt(received);$("#salesOutstanding").textContent=fmt(total-received);$("#salesCount").textContent=state.sales.length;
 $("#salesTable").innerHTML=state.sales.length?state.sales.map(s=>{const rec=receivedBySale.get(s.id)||0,o=s.amount-rec;return `<tr><td>${s.date}</td><td>${s.paymentType}</td><td>${accountName(s.incomeId)}</td><td>${s.memo||""}</td><td>${fmt(s.amount)}</td><td>${fmt(rec)}</td><td>${fmt(o)}</td><td><span class="badge ${o<=.01?"green":rec>0?"amber":"blue"}">${o<=.01?"Received":rec>0?"Part Received":"Open"}</span></td><td><button class="mini-btn editSale" data-id="${s.id}">Edit</button> <button class="mini-btn danger deleteSale" data-id="${s.id}">Delete</button></td></tr>`}).join(""):`<tr><td colspan="9"><div class="empty-state">No sales posted yet.</div></td></tr>`;
 $$(".editSale").forEach(b=>b.onclick=()=>editSale(b.dataset.id));$$(".deleteSale").forEach(b=>b.onclick=()=>deleteSale(b.dataset.id));
 $("#receiptTable").innerHTML=state.receipts.length?state.receipts.map(r=>{const s=salesById.get(r.saleId);return `<tr><td>${r.date}</td><td>${s?.date||""}</td><td>${s?.paymentType||""}</td><td>${accountName(r.accountId)}</td><td>${fmt(r.amount)}</td><td>${r.memo||""}</td><td><button class="mini-btn editReceipt" data-id="${r.id}">Edit</button> <button class="mini-btn danger deleteReceipt" data-id="${r.id}">Delete</button></td></tr>`}).join(""):`<tr><td colspan="7"><div class="empty-state">No sales received yet.</div></td></tr>`;
 $$(".editReceipt").forEach(b=>b.onclick=()=>editReceipt(b.dataset.id));$$(".deleteReceipt").forEach(b=>b.onclick=()=>deleteReceipt(b.dataset.id));
 $("#billTable").innerHTML=state.bills.length?state.bills.map(b=>{const paid=paidOnBill(b.id),bal=b.total-paid;return `<tr><td>${b.date}</td><td>${b.supplier}</td><td>${b.invoice}</td><td>${b.lines.length}</td><td>${fmt(b.total)}</td><td>${fmt(paid)}</td><td>${fmt(bal)}</td><td><span class="badge ${bal<=.01?"green":"blue"}">${bal<=.01?"Paid":"Open"}</span></td><td>${bal>.01?`<button class="mini-btn payBill" data-id="${b.id}">Pay Bill</button>`:"—"}</td></tr>`}).join(""):`<tr><td colspan="9"><div class="empty-state">No supplier bills yet.</div></td></tr>`;$$(".payBill").forEach(b=>b.onclick=()=>payBill(b.dataset.id));
 $("#chequeTable").innerHTML=state.cheques.length?state.cheques.map(c=>`<tr><td>${c.date}</td><td>${c.no||"—"}</td><td>${c.payee}</td><td>${accountName(c.bankId)}</td><td>${c.lines.length}</td><td>${fmt(c.total)}</td><td>${c.memo||""}</td></tr>`).join(""):`<tr><td colspan="7"><div class="empty-state">No cheques posted yet.</div></td></tr>`;
 const names=[...new Set([...state.stockItems.map(x=>x.name),...state.stock.opening.map(x=>x.item),...state.stock.closing.map(x=>x.item)])];$("#openingVal").textContent=fmt(state.stock.opening.reduce((a,x)=>a+x.qty*x.unitCost,0));$("#purchVal").textContent=fmt(inventoryPurchases());$("#closingVal").textContent=fmt(state.stock.closing.reduce((a,x)=>a+x.qty*x.unitCost,0));$("#calcCogs").textContent=fmt(state.stock.opening.reduce((a,x)=>a+x.qty*x.unitCost,0)+inventoryPurchases()-state.stock.closing.reduce((a,x)=>a+x.qty*x.unitCost,0));
 $("#inventoryTable").innerHTML=names.length?names.map(n=>{const o=state.stock.opening.find(x=>x.item===n),c=state.stock.closing.find(x=>x.item===n),p=stockPurchaseSummary(n),w=weightedCost(n),cons=(o?.qty||0)*(o?.unitCost||0)+p.value-(c?.qty||0)*w;return `<tr><td><b>${n}</b></td><td>${(o?.qty||0).toFixed(3)}</td><td>${fmt(o?.unitCost||0)}</td><td>${fmt(p.value)}</td><td>${(c?.qty||0).toFixed(3)}</td><td>${fmt(w)}</td><td>${fmt(cons)}</td></tr>`}).join(""):`<tr><td colspan="7"><div class="empty-state">No stock items posted yet.</div></td></tr>`
}
function renderAll(){renderTables();renderDashboard();renderBanking();renderAccounting();renderReports()}
renderAll();
