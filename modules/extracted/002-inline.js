
(function(){
if(!state.categories) state.categories=["Burgers","Pizzas","Shakes"];
if(!state.dailyComments) state.dailyComments={};
const VATEX=(g,r)=>r?g/(1+r):g;
const subtypes={Asset:["Bank","Cash","Inventory","Current Asset","Fixed Asset","Other Asset"],Liability:["Accounts Payable","Current Liability","Long-term Liability","Tax Payable","Other Liability"],Equity:["Owner's Equity","Retained Earnings","Other Equity"],Income:["Sales","Other Income"],"Cost of Sales":["COGS","Direct Cost","Packaging"],Expense:["Operating Expense","Administrative Expense","Selling Expense","Finance Cost","Other Expense"]};
function automaticCashFlow(type,sub){
  type=String(type||""); sub=String(sub||"");
  if(type==="Asset"){
    if(sub==="Bank"||sub==="Cash") return "Cash / N/A";
    if(sub==="Fixed Asset") return "Investing";
    return "Operating";
  }
  if(type==="Liability"){
    if(sub==="Long-term Liability") return "Financing";
    return "Operating";
  }
  if(type==="Equity"){
    if(sub==="Retained Earnings") return "Non-cash";
    return "Financing";
  }
  if(type==="Income"||type==="Cost of Sales"||type==="Expense") return "Operating";
  return "Operating";
}
// Keep every account's cash-flow class consistent with its Type/Sub-Type.
(state.accounts||[]).forEach(a=>{a.cashflow=automaticCashFlow(a.type,a.sub)});
const subtypeOpts=(type,current="")=>(subtypes[type]||["Other"]).map(x=>`<option ${x===current?"selected":""}>${x}</option>`).join("");

// Sales screen additions
const salesSec=$("#sales"); salesSec.querySelector(".section-title>div:first-child .small-note").textContent="Manual posting remains available, but CSV upload is recommended for detailed item/category sales.";
const salesActions=salesSec.querySelector(".section-title>div:last-child"); if(!$("#manageCategoriesBtn")) salesActions.insertAdjacentHTML("afterbegin",'<button class="btn" id="manageCategoriesBtn">Categories</button> ');
salesSec.querySelector("thead tr").innerHTML="<th>Date</th><th>Payment Type</th><th>Item</th><th>Category</th><th>Income Account</th><th>Memo</th><th>Total</th><th>Received</th><th>Outstanding</th><th>Status</th>";

// Bills screen additions
const billsSec=$("#bills"); billsSec.querySelector(".section-title .small-note").textContent="Each line is classified as Purchase Item or Expenditure. Purchase Items feed Cost of Sales.";
const billActions=billsSec.querySelector(".section-title>div:last-child"); if(!$("#purchaseItemsBtn")) billActions.insertAdjacentHTML("afterbegin",'<button class="btn" id="purchaseItemsBtn">Purchase Items</button> ');

// Cheque copy
$("#cheques .section-title .small-note").textContent="Payee is optional. Cheque number is optional; duplicate non-blank cheque numbers are rejected.";

// Banking UI
$("#banking").innerHTML=`<div class="section-title"><div><h3>Banking & Reconciliation</h3><div class="small-note">Choose a bank and month, enter the statement closing balance, then review all book transactions for that bank.</div></div></div><div class="card panel"><div class="toolbar"><div class="field"><label>Bank Account</label><select class="input" id="reconBank"></select></div><div class="field"><label>Reconciliation Month</label><input class="input" id="reconMonth" type="month"></div><div class="field"><label>Statement Closing Balance</label><input class="input" id="statementBalance" type="number" step="0.01" placeholder="0.00"></div><button class="btn primary" id="checkReconBtn">Check Reconciliation</button></div><div class="recon-panel" style="margin-top:16px"><div class="recon-status"><span>Book Closing Balance</span><div class="big" id="reconBook">KSh 0</div><div class="small-note">Calculated through month end</div></div><div class="recon-status"><span>Difference</span><div class="big" id="reconDifference">KSh 0</div><div class="small-note" id="reconMessage">Enter the statement closing balance to compare.</div></div></div><div class="card table-card" style="box-shadow:none;margin-top:16px"><table class="bank-tx-table"><thead><tr><th>Date</th><th>Transaction</th><th>Reference / Payee</th><th>Money In</th><th>Money Out</th><th>Running Balance</th></tr></thead><tbody id="reconTransactions"></tbody></table></div><div class="modal-actions"><button class="btn primary" id="downloadReconBtn">Generate Reconciliation PDF</button></div></div>`;
if(!$("#reconPrint")) document.body.insertAdjacentHTML("beforeend",'<div class="recon-print" id="reconPrint"></div>');

function manageCategory(){openModal("Sales Categories","Add or remove categories used for item analysis.",`<div class="inline-add"><input class="input" id="catNew" placeholder="Add category"><button class="btn primary" id="catAdd">Add</button></div><div class="manage-list" id="catList" style="margin-top:14px"></div>`);const draw=()=>{$("#catList").innerHTML=state.categories.length?state.categories.map((x,i)=>`<div class="manage-row"><span>${x}</span><button class="mini-btn danger catDel" data-i="${i}">Delete</button></div>`).join(""):`<div class="empty-state">No categories.</div>`;$$('.catDel').forEach(b=>b.onclick=()=>{state.categories.splice(+b.dataset.i,1);draw();save()})};setTimeout(()=>{$('#catAdd').onclick=()=>{const v=$('#catNew').value.trim();if(v&&!state.categories.includes(v))state.categories.push(v);draw();save()};draw()},0)}
$("#manageCategoriesBtn").onclick=manageCategory; $("#purchaseItemsBtn").onclick=()=>manageSimpleList("stock");

openAccountForm=function(existing=null,callback=null){const a=existing||{name:"",type:"Income",sub:"Sales",cashflow:"Operating",active:true};const initialCF=automaticCashFlow(a.type,a.sub);openModal(existing?"Edit Account":"Add Account",existing?"Cash Flow classification is determined automatically from Type and Sub-Type.":"Create a new Chart of Accounts entry. Cash Flow is classified automatically.",`<div class="form-grid"><div class="field full"><label>Account Name</label><input id="aName" class="input" value="${a.name}"></div><div class="field"><label>Type</label><select id="aType" class="input">${Object.keys(subtypes).map(x=>`<option ${x===a.type?"selected":""}>${x}</option>`).join("")}</select></div><div class="field"><label>Sub-Type</label><select id="aSub" class="input">${subtypeOpts(a.type,a.sub)}</select></div><div class="field"><label>Cash Flow <span class="small-note">(Automatic)</span></label><input id="aCF" class="input" value="${initialCF}" readonly style="background:#f4f6f8;cursor:not-allowed"></div></div><div class="modal-actions"><button class="btn primary" id="saveAccount">${existing?"Save Changes":"Add Account"}</button></div>`);setTimeout(()=>{const refreshCF=()=>{$('#aCF').value=automaticCashFlow($('#aType').value,$('#aSub').value)};$('#aType').onchange=()=>{$('#aSub').innerHTML=subtypeOpts($('#aType').value);refreshCF()};$('#aSub').onchange=refreshCF;refreshCF();$('#saveAccount').onclick=()=>{const name=$('#aName').value.trim();if(!name)return toast('Account name is required');if(state.accounts.some(x=>x.id!==a.id&&x.name.toLowerCase()===name.toLowerCase()))return toast('Account name already exists');const type=$('#aType').value,sub=$('#aSub').value,cashflow=automaticCashFlow(type,sub);if(existing){a.name=name;a.type=type;a.sub=sub;a.cashflow=cashflow}else state.accounts.push({id:uid('A'),name,type,sub,cashflow,active:true});closeModal();save();if(callback)callback()}},0)};
$("#addAccountBtn").onclick=()=>openAccountForm();

openSalesForm=function(){openModal("Post Sales","Manual sales include item and category so the dashboard reacts immediately.",`<div class="form-grid"><div class="field"><label>Date</label><input id="sDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Payment Type</label><select id="sPayment" class="input">${state.paymentTypes.map(x=>`<option>${x}</option>`).join("")}</select></div><div class="field"><label>Item</label><input id="sItem" class="input" placeholder="Item sold"></div><div class="field"><label>Category</label><select id="sCategory" class="input">${state.categories.map(x=>`<option>${x}</option>`).join("")}</select></div><div class="field"><label>Quantity</label><input id="sQty" class="input" type="number" min="0" step="1" value="1"></div><div class="field"><label>Income Account</label><select id="sIncome" class="input">${accountOpts(["Income"])}</select></div><div class="field"><label>Total Sales</label><input id="sAmount" class="input" type="number" min="0" step="0.01"></div><div class="field full"><label>Memo</label><input id="sMemo" class="input"></div></div><div style="display:flex;gap:12px;margin-top:8px"><button class="link-btn" id="sAddPay">+ Add payment type</button><button class="link-btn" id="sAddCat">+ Add category</button><button class="link-btn" id="sAddIncome">+ Add income account</button></div><div class="modal-actions"><button class="btn primary" id="saveSale">Post Sales</button></div>`);setTimeout(()=>{$('#sAddPay').onclick=()=>{closeModal();manageSimpleList('payment')};$('#sAddCat').onclick=()=>{closeModal();manageCategory()};$('#sAddIncome').onclick=()=>{closeModal();openAccountForm(null,openSalesForm)};$('#saveSale').onclick=()=>{const amount=+$(' #sAmount'.trim()).value||0,item=$('#sItem').value.trim();if(amount<=0)return toast('Enter total sales');if(!item)return toast('Enter item sold');const sale={id:uid('S'),date:$('#sDate').value,paymentType:$('#sPayment').value,item,category:$('#sCategory').value,qty:+$('#sQty').value||0,incomeId:$('#sIncome').value,memo:$('#sMemo').value,amount};state.sales.push(sale);state.saleItems.push({date:sale.date,item:sale.item,category:sale.category,qty:sale.qty,revenue:sale.amount,saleId:sale.id});closeModal();save();toast('Sales posted')}},0)};
$("#postSalesBtn").onclick=openSalesForm;

openReceiveSales=function(){const open=state.sales.map(s=>{const rec=state.receipts.filter(r=>r.saleId===s.id).reduce((a,b)=>a+b.amount,0);return {...s,outstanding:s.amount-rec}}).filter(s=>s.outstanding>.005);if(!open.length)return toast('There are no outstanding sales');openModal('Receive Sales','Choose where the money was actually received.',`<div class="form-grid"><div class="field full"><label>Sales Entry</label><select id="rSale" class="input">${open.map(s=>`<option value="${s.id}">${s.date} · ${s.paymentType} · ${s.item||'Sale'} · Outstanding ${fmt(s.outstanding)}</option>`).join("")}</select></div><div class="field"><label>Date Received</label><input id="rDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Received Into</label><select id="rAccount" class="input">${accountOpts(["Asset"])}</select></div><div class="field"><label>Amount</label><input id="rAmount" class="input" type="number"></div><div class="field full"><label>Memo</label><input id="rMemo" class="input"></div></div><button class="link-btn" id="rAddAccount">+ Add received-to account</button><div class="modal-actions"><button class="btn primary" id="saveReceipt">Receive Sales</button></div>`);setTimeout(()=>{$('#rAddAccount').onclick=()=>{closeModal();openAccountForm(null,openReceiveSales)};$('#saveReceipt').onclick=()=>{const s=open.find(x=>x.id===$('#rSale').value),amount=+$('#rAmount').value||0;if(amount<=0||amount>s.outstanding+.01)return toast('Invalid receipt amount');state.receipts.push({id:uid('R'),saleId:s.id,date:$('#rDate').value,accountId:$('#rAccount').value,amount,memo:$('#rMemo').value});closeModal();save();toast('Sales received')}},0)};
$("#receiveSalesBtn").onclick=openReceiveSales;

function piOpts(){return state.stockItems.map(x=>`<option>${x.name}</option>`).join("")}
function addV6BillLine(tb){const tr=document.createElement('tr');tr.innerHTML=`<td><select class="line-group"><option>Purchase Item</option><option>Expenditure</option></select></td><td class="line-item"></td><td><input class="line-desc" placeholder="Description"></td><td class="line-account-cell"></td><td><input class="line-qty" type="number" value="1" min="0" step="0.001"></td><td><input class="line-rate" type="number" value="0" min="0" step="0.01"></td><td><select class="line-vat"><option value="0">No VAT</option><option value="0.16">16% VAT</option></select></td><td class="line-net">KSh 0</td><td><button class="btn removeLine">×</button></td>`;tb.appendChild(tr);const calc=()=>{let total=0;$$('tr',tb).forEach(r=>{const gross=+$('.line-qty',r).value*+$('.line-rate',r).value,vr=+$('.line-vat',r).value;$('.line-net',r).textContent=fmt(VATEX(gross,vr));total+=gross});$('.lineTotal',tb.closest('.modal')).textContent=fmt(total)};const config=()=>{if($('.line-group',tr).value==='Purchase Item'){$('.line-item',tr).innerHTML=`<select class="purchase-item-select">${piOpts()}</select>`;$('.line-account-cell',tr).innerHTML='<span class="small-note">Inventory</span>'}else{$('.line-item',tr).innerHTML='<span class="small-note">—</span>';$('.line-account-cell',tr).innerHTML=`<select class="line-account">${accountOpts(["Expense","Cost of Sales"])}</select>`}calc()};$('.line-group',tr).onchange=config;$$('.line-qty,.line-rate,.line-vat',tr).forEach(x=>x.oninput=calc);$('.removeLine',tr).onclick=()=>{tr.remove();calc()};config()}
function getV6Lines(tb){return $$('tr',tb).map(r=>{const group=$('.line-group',r).value,qty=+$('.line-qty',r).value||0,rate=+$('.line-rate',r).value||0,vatRate=+$('.line-vat',r).value||0,gross=qty*rate;return {group,item:group==='Purchase Item'?$('.purchase-item-select',r)?.value:'',desc:$('.line-desc',r).value.trim(),accountId:group==='Expenditure'?$('.line-account',r)?.value:'',qty,rate,vatRate,gross,net:VATEX(gross,vatRate)}}).filter(x=>x.gross>0)}
openBill=function(){openModal('Enter Supplier Bill','Purchase Item lines feed Cost of Sales. Expenditure lines post directly to the selected account.',`<div class="form-grid"><div class="field"><label>Date</label><input id="bDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Supplier</label><select id="bSupplier" class="input">${state.suppliers.map(x=>`<option>${x}</option>`).join("")}</select></div><div class="field"><label>Invoice No.</label><input id="bInvoice" class="input"></div><div class="field"><label>Due Date</label><input id="bDue" class="input" type="date"></div><div class="field full"><label>Memo</label><input id="bMemo" class="input"></div></div><div style="display:flex;gap:12px;margin-top:8px"><button class="link-btn" id="bAddSupplier">+ Add supplier</button><button class="link-btn" id="bAddPurchaseItem">+ Add purchase item</button></div><div style="margin-top:14px;overflow:auto"><table class="line-table"><thead><tr><th>Group</th><th>Purchase Item</th><th>Description</th><th>Account</th><th>Qty</th><th>Rate</th><th>VAT</th><th>VAT Excl.</th><th></th></tr></thead><tbody id="billLines"></tbody></table></div><button class="btn" id="addBillLine" style="margin-top:8px">+ Add Line</button><div class="total-bar"><span>Invoice Total</span><strong class="lineTotal">KSh 0</strong></div><div class="modal-actions"><button class="btn primary" id="saveBill">Save Bill</button></div>`);setTimeout(()=>{$('#bAddSupplier').onclick=()=>{closeModal();manageSimpleList('supplier')};$('#bAddPurchaseItem').onclick=()=>{closeModal();manageSimpleList('stock')};const tb=$('#billLines');addV6BillLine(tb);$('#addBillLine').onclick=()=>addV6BillLine(tb);$('#saveBill').onclick=()=>{const supplier=$('#bSupplier').value,lines=getV6Lines(tb);if(!supplier)return toast('Add/select supplier');if(!lines.length)return toast('Add invoice lines');const inv=$('#bInvoice').value.trim();if(inv&&state.bills.some(b=>b.supplier===supplier&&b.invoice===inv))return toast('Supplier invoice number already exists');state.bills.push({id:uid('B'),date:$('#bDate').value,supplier,invoice:inv||'—',due:$('#bDue').value,memo:$('#bMemo').value,lines,total:lines.reduce((a,x)=>a+x.gross,0)});closeModal();save();toast('Supplier bill saved')}},0)};
$("#newBillBtn").onclick=openBill;

openCheque=function(){openModal('Write Cheque','Payee is optional. VAT can be marked per expense line.',`<div class="form-grid"><div class="field"><label>Date</label><input id="cDate" class="input" type="date" value="${today()}"></div><div class="field"><label>Cheque No. (Optional)</label><input id="cNo" class="input"></div><div class="field"><label>Payee / Supplier (Optional)</label><select id="cPayee" class="input"><option value="">— No Payee —</option>${state.suppliers.map(x=>`<option>${x}</option>`).join("")}</select></div><div class="field"><label>Bank / Cash Account</label><select id="cBank" class="input">${accountOpts(["Asset"])}</select></div><div class="field full"><label>Memo</label><input id="cMemo" class="input"></div></div><div style="margin-top:14px;overflow:auto"><table class="line-table"><thead><tr><th>Description</th><th>Account</th><th>Qty</th><th>Rate</th><th>VAT</th><th>VAT Excl.</th><th></th></tr></thead><tbody id="chequeLines"></tbody></table></div><button class="btn" id="addChequeLine" style="margin-top:8px">+ Add Line</button><div class="total-bar"><span>Cheque Total</span><strong class="lineTotal">KSh 0</strong></div><div class="modal-actions"><button class="btn primary" id="saveCheque">Save Cheque</button></div>`);setTimeout(()=>{const tb=$('#chequeLines');const add=()=>{const tr=document.createElement('tr');tr.innerHTML=`<td><input class="line-desc"></td><td><select class="line-account">${accountOpts(["Asset","Liability","Expense","Cost of Sales"])}</select></td><td><input class="line-qty" type="number" value="1"></td><td><input class="line-rate" type="number" value="0"></td><td><select class="line-vat"><option value="0">No VAT</option><option value="0.16">16% VAT</option></select></td><td class="line-net">KSh 0</td><td><button class="btn">×</button></td>`;tb.appendChild(tr);const calc=()=>{let t=0;$$('tr',tb).forEach(r=>{const g=+$('.line-qty',r).value*+$('.line-rate',r).value,v=+$('.line-vat',r).value;$('.line-net',r).textContent=fmt(VATEX(g,v));t+=g});$('.lineTotal',tb.closest('.modal')).textContent=fmt(t)};$$('input,select',tr).forEach(x=>x.oninput=calc);$('button',tr).onclick=()=>{tr.remove();calc()};calc()};add();$('#addChequeLine').onclick=add;$('#saveCheque').onclick=()=>{const no=$('#cNo').value.trim();if(no&&([...state.cheques,...state.billPayments].some(x=>x.no===no||x.chequeNo===no)))return toast('Cheque number already exists');const lines=$$('tr',tb).map(r=>{const qty=+$('.line-qty',r).value||0,rate=+$('.line-rate',r).value||0,vatRate=+$('.line-vat',r).value||0,gross=qty*rate;return {desc:$('.line-desc',r).value.trim(),accountId:$('.line-account',r).value,qty,rate,vatRate,gross,net:VATEX(gross,vatRate)}}).filter(x=>x.gross>0);if(!lines.length)return toast('Add cheque lines');state.cheques.push({id:uid('C'),date:$('#cDate').value,no,payee:$('#cPayee').value,bankId:$('#cBank').value,memo:$('#cMemo').value,lines,total:lines.reduce((a,x)=>a+x.gross,0)});closeModal();save();toast('Cheque posted')}},0)};
$("#writeChequeBtn").onclick=openCheque;

function purchaseSummary(item,f="",t=""){let qty=0,value=0,byDate={};state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{const isNew=l.group==='Purchase Item'&&l.item===item;const isOld=!l.group&&accountById(l.accountId)?.sub==='Inventory'&&l.desc===item;if(isNew||isOld){const net=l.net??(l.qty*l.rate);qty+=l.qty;value+=net;byDate[b.date]=(byDate[b.date]||0)+net}}));return {qty,value,byDate}}
stockPurchaseSummary=purchaseSummary;
inventoryPurchases=function(f="",t=""){let x=0;state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{if(l.group==='Purchase Item')x+=(l.net??l.qty*l.rate);else if(!l.group&&accountById(l.accountId)?.sub==='Inventory')x+=l.qty*l.rate}));return x};
weightedCost=function(item){const op=state.stock.opening.filter(x=>x.item===item).slice(-1)[0],p=purchaseSummary(item),oq=op?.qty||0,ov=oq*(op?.unitCost||0),q=oq+p.qty;return q?(ov+p.value)/q:(op?.unitCost||0)};

function expenseMap(f="",t=""){const m={};state.bills.filter(b=>inRange(b.date,f,t)).forEach(b=>b.lines.forEach(l=>{const isExp=l.group==='Expenditure'||(!l.group&&accountById(l.accountId)?.type==='Expense');if(isExp){const n=accountName(l.accountId)||'Expense';m[n]=(m[n]||0)+(l.net??l.qty*l.rate)}}));state.cheques.filter(c=>inRange(c.date,f,t)).forEach(c=>c.lines.forEach(l=>{if(accountById(l.accountId)?.type==='Expense'){const n=accountName(l.accountId);m[n]=(m[n]||0)+(l.net??l.qty*l.rate)}}));return m}
function dp(f="",t=""){const inclusive=state.sales.filter(s=>inRange(s.date,f,t)).reduce((a,b)=>a+b.amount,0),base=inclusive/1.18,vat=base*.16,levy=base*.02,open=state.stock.opening.filter(x=>inRange(x.date||'',f,t)).reduce((a,x)=>a+x.qty*x.unitCost,0),purch=inventoryPurchases(f,t),cogas=open+purch,close=state.stock.closing.filter(x=>inRange(x.date||'',f,t)).reduce((a,x)=>a+x.qty*x.unitCost,0),cogs=cogas-close,gross=base-cogs,expenses=expenseMap(f,t),opex=Object.values(expenses).reduce((a,b)=>a+b,0);return {inclusive,base,vat,levy,open,purch,cogas,close,cogs,gross,expenses,opex,net:gross-opex}}
function plHtml(p,f="",t=""){const ex=Object.entries(p.expenses).sort().map(([n,v])=>`<tr><td>${n}</td><td>${fmt(v)}</td></tr>`).join('')||`<tr><td>No operating expenses</td><td>${fmt(0)}</td></tr>`;return `<table class="pnl-detail"><tr class="section-row"><td colspan="2">Revenue by Payment Type</td></tr>${state.paymentTypes.map(pt=>`<tr><td>${pt}</td><td>${fmt(state.sales.filter(s=>inRange(s.date,f,t)&&s.paymentType===pt).reduce((a,b)=>a+b.amount,0))}</td></tr>`).join('')}<tr class="subtotal"><td>Total Revenue (Inclusive)</td><td>${fmt(p.inclusive)}</td></tr><tr><td>Revenue Before VAT & Catering Levy</td><td>${fmt(p.base)}</td></tr><tr><td>VAT @ 16%</td><td>${fmt(p.vat)}</td></tr><tr><td>Catering Levy @ 2%</td><td>${fmt(p.levy)}</td></tr><tr class="section-row"><td colspan="2">Cost of Sales</td></tr><tr><td>Opening Stock</td><td>${fmt(p.open)}</td></tr><tr><td>Purchases (VAT Exclusive)</td><td>${fmt(p.purch)}</td></tr><tr><td>COGAS</td><td>${fmt(p.cogas)}</td></tr><tr><td>Closing Stock</td><td>${fmt(p.close)}</td></tr><tr class="subtotal"><td>Cost of Sales / Consumption</td><td>${fmt(p.cogs)}</td></tr><tr class="grand"><td>Gross Profit</td><td>${fmt(p.gross)}</td></tr><tr class="section-row"><td colspan="2">Expenses — VAT Exclusive Where Applicable</td></tr>${ex}<tr class="subtotal"><td>Total Expenses</td><td>${fmt(p.opex)}</td></tr><tr class="grand"><td>Net Profit</td><td>${fmt(p.net)}</td></tr></table>`}

renderDashboard=function(){
 const summary=state.dashboardSummary||rebuildDashboardSummary();
 const days=+$('#dashboardRange').value||7;
 const anchor=summary.latestSalesDate||today();
 const end=new Date(anchor+'T12:00:00'),start=new Date(end);
 start.setDate(end.getDate()-days+1);
 const prevStart=new Date(start);prevStart.setDate(start.getDate()-days);
 const prevEnd=new Date(start);prevEnd.setDate(start.getDate()-1);

 const f=start.toISOString().slice(0,10),
       t=end.toISOString().slice(0,10),
       pf=prevStart.toISOString().slice(0,10),
       pt=prevEnd.toISOString().slice(0,10);

 const sumRange=(field,from,to)=>Object.entries(summary.daily||{})
   .filter(([date])=>inRange(date,from,to))
   .reduce((a,[,v])=>a+Number(v?.[field]||0),0);

 const cur=sumRange('sales',f,t);
 const rec=sumRange('received',f,t);
 const outstanding=sumRange('unreceived',f,t);
 const prev=sumRange('sales',pf,pt);

 // These three KPIs now come only from dashboardSummary.
 $('#dashSales').textContent=fmt(cur);
 $('#dashReceived').textContent=fmt(rec);
 $('#dashOutstanding').textContent=fmt(outstanding);

 // Profit remains an accounting calculation, but is isolated from the sales dashboard.
 let netProfit=0;
 try{ netProfit=Number(dp(f,t)?.net||0); }
 catch(e){ console.warn('Dashboard profit calculation skipped:',e); }
 $('#dashProfit').textContent=fmt(netProfit);

 const pct=prev?((cur-prev)/prev*100):null;
 $('#dashTrendWrap').innerHTML=pct===null
   ?'<span class="trend-chip trend-flat">No previous-period sales</span>'
   :`<span class="trend-chip ${pct>0?'trend-up':pct<0?'trend-down':'trend-flat'}">${pct>0?'▲':pct<0?'▼':'•'} ${Math.abs(pct).toFixed(1)}% ${pct>0?'increase':pct<0?'decrease':'no change'}</span>`;

 const last7=[];
 for(let i=6;i>=0;i--){
   const d=new Date(end);d.setDate(end.getDate()-i);
   const ds=d.toISOString().slice(0,10);
   last7.push({
     date:ds,
     label:d.toLocaleDateString(undefined,{weekday:'short'}),
     value:Number(summary.daily?.[ds]?.sales||0)
   });
 }
 const max=Math.max(...last7.map(x=>x.value),1),
       pts=last7.map((x,i)=>`${20+i*(660/6)},${190-(x.value/max)*150}`).join(' ');
 $('#salesSvg').innerHTML=`<svg viewBox="0 0 700 210" preserveAspectRatio="none"><line class="chart-axis" x1="20" y1="190" x2="680" y2="190"/><polyline class="chart-line" points="${pts}"/>${last7.map((x,i)=>{const cx=20+i*(660/6),cy=190-(x.value/max)*150,labelY=Math.max(14,cy-12);return `<circle class="chart-dot" cx="${cx}" cy="${cy}" r="5"><title>${x.date}: ${fmt(x.value)}</title></circle><text x="${cx}" y="${labelY}" text-anchor="middle" font-size="11" font-weight="700" fill="#374151">${fmt(x.value).replace('KSh ','')}</text>`}).join('')}</svg>`;
 $('#salesLabels').innerHTML=last7.map(x=>`<span>${x.label}</span>`).join('');

 let prev7=0;
 for(let i=13;i>=7;i--){
   const d=new Date(end);d.setDate(end.getDate()-i);
   const ds=d.toISOString().slice(0,10);
   prev7+=Number(summary.daily?.[ds]?.sales||0);
 }
 const c7=last7.reduce((a,b)=>a+b.value,0),
       d7=prev7?((c7-prev7)/prev7*100):null;
 $('#salesAnalysis').innerHTML=`<div class="metric-box"><span>Current 7 Days</span><div class="big">${fmt(c7)}</div></div><div class="metric-box" style="margin-top:10px"><span>Previous 7 Days</span><div class="big">${fmt(prev7)}</div></div><div class="insight" style="margin-top:10px"><strong>${d7===null?'Comparison unavailable':d7>=0?'Sales increased':'Sales decreased'}</strong><p>${d7===null?'Post sales in both periods to compare.':`${Math.abs(d7).toFixed(1)}% ${d7>=0?'increase':'decrease'} against previous 7 days.`}</p></div>`;

 const im={};
 Object.entries(summary.itemsByDate||{}).forEach(([date,itemMap])=>{
   if(!inRange(date,f,t)) return;
   Object.entries(itemMap||{}).forEach(([item,v])=>{
     if(!im[item]) im[item]={qty:0,revenue:0,category:v.category||'Uncategorised'};
     im[item].qty+=Number(v.qty||0);
     im[item].revenue+=Number(v.revenue||0);
     if(v.category) im[item].category=v.category;
   });
 });

 const items=Object.entries(im).sort((a,b)=>b[1].revenue-a[1].revenue);
 $('#topItems').innerHTML=items.length
   ?items.slice(0,5).map(([n,v],i)=>`<div class="rank-row"><div class="rank-no">${i+1}</div><div><b>${n}</b><small>${v.qty} units · ${v.category}</small></div><b>${fmt(v.revenue)}</b></div>`).join('')
   :'<div class="empty-state">No item sales yet.</div>';
 $('#bottomItems').innerHTML=items.length
   ?items.slice(-2).reverse().map(([n,v],i)=>`<div class="rank-row bottom"><div class="rank-no">${i+1}</div><div><b>${n}</b><small>${v.qty} units · ${v.category}</small></div><b>${fmt(v.revenue)}</b></div>`).join('')
   :'<div class="empty-state">No item sales yet.</div>';

 // Sales by Category — use the actual sale item/category rows in the selected dashboard period.
 const cat={};
 (state.saleItems||[]).filter(x=>inRange(x.date,f,t)).forEach(x=>{
   const name=String(x.category||'Uncategorised').trim()||'Uncategorised';
   const value=Number(x.revenue||x.amount||0);
   if(value>0) cat[name]=(cat[name]||0)+value;
 });
 // Fallback for older/manual records already represented by the dashboard item aggregation.
 if(!Object.keys(cat).length){
   Object.values(im).forEach(v=>{
     const name=String(v.category||'Uncategorised').trim()||'Uncategorised';
     const value=Number(v.revenue||0);
     if(value>0) cat[name]=(cat[name]||0)+value;
   });
 }
 const cats=Object.entries(cat).filter(([,v])=>Number(v)>0).sort((a,b)=>b[1]-a[1]),
       colors=['#4f46e5','#06b6d4','#16a34a','#f59e0b','#ec4899','#8b5cf6','#ef4444','#14b8a6'],
       tot=cats.reduce((a,b)=>a+Number(b[1]||0),0),
       pie=$('#categoryPie'),legend=$('#categoryLegend');
 if(pie&&legend&&cats.length&&tot>0){
   let acc=0,st=[];
   cats.forEach(([n,v],i)=>{
     const start=acc/tot*360; acc+=Number(v||0);
     const end=acc/tot*360;
     st.push(`${colors[i%colors.length]} ${start}deg ${end}deg`);
   });
   pie.style.background=`conic-gradient(${st.join(',')})`;
   pie.style.display='block';
   legend.innerHTML=cats.map(([n,v],i)=>`<div class="legend-row"><span class="legend-key"><i class="legend-swatch" style="background:${colors[i%colors.length]}"></i>${n}</span><b>${(Number(v)/tot*100).toFixed(1)}%</b></div>`).join('');
 }else if(pie&&legend){
   pie.style.background='#e5e7eb';
   pie.style.display='block';
   legend.innerHTML='<div class="empty-state">No category sales data in this period.</div>';
 }

 $('#bankCards').innerHTML=banks().length
   ?banks().map(b=>`<div class="card kpi"><div class="label">${b.name}</div><div class="value" data-fs-bank-ledger="${b.id}">Loading…</div><div class="sub">Book balance</div></div>`).join('')
   :'<div class="card empty-state">No bank accounts configured.</div>';
  window.fsRefreshDashboardBankGL?.();
};
$('#dashboardRange').onchange=renderDashboard;

function bankTx(bankId,month){const start=month+'-01',end=new Date(+month.slice(0,4),+month.slice(5,7),0).toISOString().slice(0,10),rows=[];state.receipts.filter(x=>x.accountId===bankId&&inRange(x.date,start,end)).forEach(x=>{const s=state.sales.find(y=>y.id===x.saleId);rows.push({date:x.date,type:'Sales Receipt',ref:s?.paymentType||'',in:x.amount,out:0})});state.billPayments.filter(x=>x.bankId===bankId&&inRange(x.date,start,end)).forEach(x=>{const b=state.bills.find(y=>y.id===x.billId);rows.push({date:x.date,type:'Bill Payment',ref:(b?.supplier||'')+' '+(b?.invoice||''),in:0,out:x.amount})});state.cheques.filter(x=>x.bankId===bankId&&inRange(x.date,start,end)).forEach(x=>rows.push({date:x.date,type:'Cheque',ref:x.no||x.payee||x.memo||'',in:0,out:x.total}));rows.sort((a,b)=>a.date.localeCompare(b.date));return {start,end,rows}}
renderBanking=function(){const sel=$('#reconBank');if(!sel)return;sel.innerHTML=banks().map(x=>`<option value="${x.id}">${x.name}</option>`).join('');if(!$('#reconMonth').value)$('#reconMonth').value=today().slice(0,7);drawRecon()};
function drawRecon(){const id=$('#reconBank').value,m=$('#reconMonth').value;if(!id||!m)return;const {start,end,rows}=bankTx(id,m),prev=new Date(new Date(start+'T12:00:00').setDate(0)).toISOString().slice(0,10);let run=accountBalance(id,prev);$('#reconBook').textContent=fmt(accountBalance(id,end));$('#reconTransactions').innerHTML=rows.length?rows.map(r=>{run+=r.in-r.out;return `<tr><td>${r.date}</td><td>${r.type}</td><td>${r.ref}</td><td class="bank-tx-positive">${r.in?fmt(r.in):'—'}</td><td class="bank-tx-negative">${r.out?fmt(r.out):'—'}</td><td>${fmt(run)}</td></tr>`}).join(''):'<tr><td colspan="6"><div class="empty-state">No bank transactions in this month.</div></td></tr>'}
$('#reconBank').onchange=drawRecon;$('#reconMonth').onchange=drawRecon;$('#checkReconBtn').onclick=()=>{const id=$('#reconBank').value,m=$('#reconMonth').value;if(!id||!m)return toast('Choose bank and month');if($('#statementBalance').value==='')return toast('Enter statement closing balance');const end=bankTx(id,m).end,book=accountBalance(id,end),stmt=+$('#statementBalance').value,diff=stmt-book;$('#reconBook').textContent=fmt(book);$('#reconDifference').textContent=fmt(diff);$('#reconMessage').textContent=Math.abs(diff)<.005?'Matched — book and statement closing balances agree.':'Not matched — review the transaction list and investigate the difference.'};
$('#downloadReconBtn').onclick=()=>{const id=$('#reconBank').value,m=$('#reconMonth').value;if(!id||!m)return toast('Choose bank and month');const b=accountById(id),{start,end,rows}=bankTx(id,m),prev=new Date(new Date(start+'T12:00:00').setDate(0)).toISOString().slice(0,10),opening=accountBalance(id,prev),closing=accountBalance(id,end);let run=opening;$('#reconPrint').innerHTML=`<h1>Bank Reconciliation Report</h1><div class="meta">${b?.name||''} · ${m}</div><table><tr><th>Opening Book Balance</th><td>${fmt(opening)}</td></tr><tr><th>Closing Book Balance</th><td>${fmt(closing)}</td></tr><tr><th>Statement Closing Balance</th><td>${$('#statementBalance').value===''?'Not entered':fmt(+$(' #statementBalance'.trim()).value)}</td></tr></table><table><thead><tr><th>Date</th><th>Transaction</th><th>Reference / Payee</th><th>Money In</th><th>Money Out</th><th>Running Balance</th></tr></thead><tbody>${rows.map(r=>{run+=r.in-r.out;return `<tr><td>${r.date}</td><td>${r.type}</td><td>${r.ref}</td><td>${r.in?fmt(r.in):'—'}</td><td>${r.out?fmt(r.out):'—'}</td><td>${fmt(run)}</td></tr>`}).join('')}</tbody></table>`;document.body.classList.add('print-recon');window.print();setTimeout(()=>document.body.classList.remove('print-recon'),500)};

renderAccounting=function(){const coa=$('#coaTable');coa.innerHTML=state.accounts.map(a=>`<tr><td><b>${a.name}</b></td><td>${a.type}</td><td>${a.sub}</td><td>${a.cashflow}</td><td><span class="badge green">Active</span></td><td><div class="account-actions"><button class="mini-btn editAccount" data-id="${a.id}">Edit</button><button class="mini-btn danger deleteAccount" data-id="${a.id}">Delete</button></div></td></tr>`).join('');$$('.editAccount').forEach(b=>b.onclick=()=>openAccountForm(accountById(b.dataset.id)));$$('.deleteAccount').forEach(b=>b.onclick=()=>{const id=b.dataset.id,used=state.sales.some(x=>x.incomeId===id)||state.receipts.some(x=>x.accountId===id)||state.bills.some(x=>x.lines.some(l=>l.accountId===id))||state.cheques.some(x=>x.bankId===id||x.lines.some(l=>l.accountId===id))||state.billPayments.some(x=>x.bankId===id);if(used)return toast('Account is already used and cannot be deleted');if(confirm('Delete account?')){state.accounts=state.accounts.filter(x=>x.id!==id);save()}});const c=allCashFlow(filters.cfFrom,filters.cfTo);$('#cfBox').innerHTML=`<div class="grid three"><div class="metric-box"><span>Money In</span><div class="big up">${fmt(c.moneyIn)}</div></div><div class="metric-box"><span>Money Out</span><div class="big down">${fmt(c.moneyOut)}</div></div><div class="metric-box"><span>Net Effect</span><div class="big ${c.net>=0?'up':'down'}">${c.net>=0?'+':''}${fmt(c.net)}</div></div></div>`};


renderTables=function(){const total=state.sales.reduce((a,b)=>a+b.amount,0),received=state.receipts.reduce((a,b)=>a+b.amount,0);$('#salesTotal').textContent=fmt(total);$('#salesReceived').textContent=fmt(received);$('#salesOutstanding').textContent=fmt(total-received);$('#salesCount').textContent=state.sales.length;$('#salesTable').innerHTML=state.sales.length?state.sales.map(s=>{const rec=state.receipts.filter(r=>r.saleId===s.id).reduce((a,b)=>a+b.amount,0),o=s.amount-rec;return `<tr><td>${s.date}</td><td>${s.paymentType}</td><td>${s.item||'—'}</td><td>${s.category||'—'}</td><td>${accountName(s.incomeId)}</td><td>${s.memo||''}</td><td>${fmt(s.amount)}</td><td>${fmt(rec)}</td><td>${fmt(o)}</td><td><span class="badge ${o<=.01?'green':rec>0?'amber':'blue'}">${o<=.01?'Received':rec>0?'Part Received':'Open'}</span></td></tr>`}).join(''):'<tr><td colspan="10"><div class="empty-state">No sales posted yet.</div></td></tr>';$('#receiptTable').innerHTML=state.receipts.length?state.receipts.map(r=>{const s=state.sales.find(x=>x.id===r.saleId);return `<tr><td>${r.date}</td><td>${s?.date||''}</td><td>${s?.paymentType||''}</td><td>${accountName(r.accountId)}</td><td>${fmt(r.amount)}</td><td>${r.memo||''}</td></tr>`}).join(''):'<tr><td colspan="6"><div class="empty-state">No sales received yet.</div></td></tr>';$('#billTable').innerHTML=state.bills.length?state.bills.map(b=>{const paid=paidOnBill(b.id),bal=b.total-paid;return `<tr><td>${b.date}</td><td>${b.supplier}</td><td>${b.invoice}</td><td>${b.lines.length}</td><td>${fmt(b.total)}</td><td>${fmt(paid)}</td><td>${fmt(bal)}</td><td><span class="badge ${bal<=.01?'green':'blue'}">${bal<=.01?'Paid':'Open'}</span></td><td>${bal>.01?`<button class="mini-btn payBill" data-id="${b.id}">Pay Bill</button>`:'—'}</td></tr>`}).join(''):'<tr><td colspan="9"><div class="empty-state">No supplier bills yet.</div></td></tr>';$$('.payBill').forEach(b=>b.onclick=()=>payBill(b.dataset.id));$('#chequeTable').innerHTML=state.cheques.length?state.cheques.map(c=>`<tr><td>${c.date}</td><td>${c.no||'—'}</td><td>${c.payee||'—'}</td><td>${accountName(c.bankId)}</td><td>${c.lines.length}</td><td>${fmt(c.total)}</td><td>${c.memo||''}</td></tr>`).join(''):'<tr><td colspan="7"><div class="empty-state">No cheques posted yet.</div></td></tr>';const names=[...new Set([...state.stockItems.map(x=>x.name),...state.stock.opening.map(x=>x.item),...state.stock.closing.map(x=>x.item)])];$('#openingVal').textContent=fmt(state.stock.opening.reduce((a,x)=>a+x.qty*x.unitCost,0));$('#purchVal').textContent=fmt(inventoryPurchases());$('#closingVal').textContent=fmt(state.stock.closing.reduce((a,x)=>a+x.qty*x.unitCost,0));$('#calcCogs').textContent=fmt(state.stock.opening.reduce((a,x)=>a+x.qty*x.unitCost,0)+inventoryPurchases()-state.stock.closing.reduce((a,x)=>a+x.qty*x.unitCost,0));$('#inventoryTable').innerHTML=names.length?names.map(n=>{const o=state.stock.opening.find(x=>x.item===n),c=state.stock.closing.find(x=>x.item===n),p=purchaseSummary(n),w=weightedCost(n),cons=(o?.qty||0)*(o?.unitCost||0)+p.value-(c?.qty||0)*w;return `<tr><td><b>${n}</b></td><td>${(o?.qty||0).toFixed(3)}</td><td>${fmt(o?.unitCost||0)}</td><td>${fmt(p.value)}</td><td>${(c?.qty||0).toFixed(3)}</td><td>${fmt(w)}</td><td>${fmt(cons)}</td></tr>`}).join(''):'<tr><td colspan="7"><div class="empty-state">No stock items posted yet.</div></td></tr>'};

// Update data-import sample download and bill import to new schema.
const v6templates={sales:`Date,Payment_Type,Income_Account,Memo,Item,Category,Quantity,Line_Revenue\n2026-08-29,Cash,Food Sales,Lunch sales,Double Smash Burger,Burgers,2,1500\n2026-08-29,M-Pesa,Food Sales,Evening sales,Chicken Pizza,Pizzas,1,1200`,bills:`Date,Supplier,Invoice_No,Due_Date,Memo,Line_Group,Purchase_Item,Description,Account,Quantity,Rate,VAT_Rate\n2026-08-29,Fresh Foods Ltd,INV-1001,2026-09-05,Weekly supplies,Purchase Item,Chicken Breast,Chicken supply,,20,620,0.16\n2026-08-29,Fresh Foods Ltd,INV-1001,2026-09-05,Weekly supplies,Expenditure,,Delivery fee,Transport,1,1200,0`,petty:templates.petty,stock:templates.stock};
$$('.sampleBtn').forEach(b=>b.onclick=()=>{const blob=new Blob([v6templates[b.dataset.kind]],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='FinSight_V6_'+b.dataset.kind+'_template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)});

// Expose core P&L helpers for later FinSight patch layers and online cloud rendering.
window.dp=dp;
window.plHtml=plHtml;

// Rebind report/account filters after function overrides.
$('#applyPlFilter').onclick=()=>{filters.plFrom=$('#plFrom').value;filters.plTo=$('#plTo').value;renderAccounting()};$('#applyCfFilter').onclick=()=>{filters.cfFrom=$('#cfFrom').value;filters.cfTo=$('#cfTo').value;renderAccounting()};$('#refreshReportsBtn').onclick=()=>{filters.reportFrom=$('#reportFrom').value;filters.reportTo=$('#reportTo').value;renderReports();toast('Report refreshed')};

renderAll();
})();
