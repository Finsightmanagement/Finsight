
/* V8 requested polish only */
(function(){
  // 1) Dashboard: one combined bar + line chart using the same daily sales series.
  const previousDashboard = renderDashboard;
  renderDashboard = function(){
    previousDashboard();
    const summary=state.dashboardSummary||rebuildDashboardSummary();
    const dates=Object.keys(summary.daily||{}).filter(d=>Number(summary.daily[d]?.sales||0)!==0).sort();
    const anchor=summary.latestSalesDate||(dates.length?dates[dates.length-1]:today());
    const end=new Date(anchor+'T12:00:00');
    const last7=[];
    for(let i=6;i>=0;i--){
      const d=new Date(end); d.setDate(end.getDate()-i);
      const ds=d.toISOString().slice(0,10);
      last7.push({date:ds,label:d.toLocaleDateString(undefined,{weekday:'short'}),value:Number(summary.daily?.[ds]?.sales||0)});
    }
    const max=Math.max(...last7.map(x=>x.value),1), plotLeft=20, plotRight=680, baseY=190, plotH=150, step=(plotRight-plotLeft)/6, barW=46;
    const points=last7.map((x,i)=>`${plotLeft+i*step},${baseY-(x.value/max)*plotH}`).join(' ');
    const bars=last7.map((x,i)=>{const h=(x.value/max)*plotH, cx=plotLeft+i*step; return `<rect class="chart-bar" x="${cx-barW/2}" y="${baseY-h}" width="${barW}" height="${h}" rx="5"><title>${x.date}: ${fmt(x.value)}</title></rect>`}).join('');
    const dots=last7.map((x,i)=>`<circle class="chart-dot" cx="${plotLeft+i*step}" cy="${baseY-(x.value/max)*plotH}" r="5"><title>${x.date}: ${fmt(x.value)}</title></circle>`).join('');
    const amountLabels=last7.map((x,i)=>{
      const cx=plotLeft+i*step;
      const barTop=baseY-(x.value/max)*plotH;
      const y=Math.max(14,barTop-8);
      const label=`KSh ${Math.round(x.value).toLocaleString()}`;
      const labelW=Math.max(48,label.length*6.2+10);
      const rectY=Math.max(2,y-12);
      return `<rect x="${cx-labelW/2}" y="${rectY}" width="${labelW}" height="16" rx="4" fill="#ffffff" opacity="0.96"></rect><text x="${cx}" y="${rectY+11.5}" text-anchor="middle" style="font-size:10px;font-weight:800;fill:#111827">${label}</text>`;
    }).join('');
    $('#salesSvg').innerHTML=`<svg viewBox="0 0 700 210" preserveAspectRatio="none"><line class="chart-axis" x1="20" y1="190" x2="680" y2="190"/>${bars}<polyline class="chart-line" points="${points}"/>${dots}${amountLabels}</svg>`;
    $('#salesLabels').innerHTML=last7.map(x=>`<span>${x.label}</span>`).join('');
  };

  // 2) All forms: default almost full-page modal; whole box remains user-resizable.
  const previousOpenModal = openModal;
  openModal = function(t,s,b){
    previousOpenModal(t,s,b);
    const box=$('#appModal');
    if(box){
      box.style.width='94vw'; box.style.height='88vh';
      box.style.maxWidth='94vw'; box.style.maxHeight='88vh';
      box.style.resize='both'; box.style.overflow='auto';
    }
  };

  // 3) Accounting P&L: Item | Amount | Percentage, based on total revenue exclusive.
  window.plHtml = function(p,f='',t=''){
    const base=Number(p.base||0), pct=v=>base?((Number(v||0)/base)*100).toFixed(1)+'%':'0.0%';
    const expenses=Object.entries(p.expenses||{}).sort().map(([name,value])=>`<tr><td>${name}</td><td>${fmt(value)}</td><td>${pct(value)}</td></tr>`).join('') || `<tr><td>No operating expenses</td><td>${fmt(0)}</td><td>0.0%</td></tr>`;
    return `<table class="pnl-detail"><thead><tr><th>Item</th><th>Amount</th><th>Percentage</th></tr></thead><tbody>
      <tr class="section-row"><td colspan="3">Revenue by Payment Type</td></tr>
      ${state.paymentTypes.map(pt=>`<tr><td>${pt}</td><td>${fmt(state.sales.filter(s=>inRange(s.date,f,t)&&s.paymentType===pt).reduce((a,b)=>a+Number(b.amount||0),0))}</td><td>—</td></tr>`).join('')}
      <tr class="subtotal"><td>Total Revenue (Inclusive of VAT & Catering Levy)</td><td>${fmt(p.inclusive)}</td><td>—</td></tr>
      <tr class="grand"><td>Total Revenue (Exclusive of VAT & Catering Levy)</td><td>${fmt(p.base)}</td><td>100.0%</td></tr>
      <tr><td>VAT @ 16%</td><td>${fmt(p.vat)}</td><td>—</td></tr>
      <tr><td>Catering Levy @ 2%</td><td>${fmt(p.levy)}</td><td>—</td></tr>
      <tr class="section-row"><td colspan="3">Cost of Sales</td></tr>
      <tr><td>Opening Stock</td><td>${fmt(p.open)}</td><td>—</td></tr>
      <tr><td>Purchases (VAT Exclusive)</td><td>${fmt(p.purch)}</td><td>—</td></tr>
      <tr><td>COGAS</td><td>${fmt(p.cogas)}</td><td>—</td></tr>
      <tr><td>Closing Stock</td><td>${fmt(p.close)}</td><td>—</td></tr>
      <tr class="subtotal"><td>Cost of Sales / Consumption</td><td>${fmt(p.cogs)}</td><td><b>${pct(p.cogs)}</b></td></tr>
      <tr class="grand"><td>Gross Profit</td><td>${fmt(p.gross)}</td><td><b>${pct(p.gross)}</b></td></tr>
      <tr class="section-row"><td colspan="3">Expenses — VAT Exclusive Where Applicable</td></tr>
      ${expenses}
      <tr class="subtotal"><td>Total Expenses</td><td>${fmt(p.opex)}</td><td><b>${pct(p.opex)}</b></td></tr>
      <tr class="grand"><td>Net Profit</td><td>${fmt(p.net)}</td><td><b>${pct(p.net)}</b></td></tr>
    </tbody></table>`;
  };

  // Make Accounting and Reports use the final P&L layout immediately.

  renderAll();
})();
