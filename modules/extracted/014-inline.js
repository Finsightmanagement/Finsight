
/* V12.20.13 - PDF buttons only; Chrome/Edge Save as PDF */
(function(){
  const dashBtn=document.getElementById('downloadDashboardPdfBtn');
  if(dashBtn){dashBtn.onclick=()=>{
    try{if(typeof renderDashboard==='function')renderDashboard();}catch(e){}
    const range=document.getElementById('dashboardRange'),period=document.getElementById('dashboardPrintPeriod');
    if(period)period.textContent=(range&&range.options[range.selectedIndex]?range.options[range.selectedIndex].text:'Selected period')+' · Generated '+new Date().toLocaleString();
    document.body.classList.add('print-dashboard');window.print();setTimeout(()=>document.body.classList.remove('print-dashboard'),800);
  };}
  const pettyBtn=document.getElementById('downloadPettyPdfBtn');
  if(pettyBtn){pettyBtn.textContent='Export Petty Cash PDF';pettyBtn.onclick=()=>{
    try{if(typeof renderPettyCash==='function')renderPettyCash();}catch(e){}
    document.body.classList.add('print-petty');window.print();setTimeout(()=>document.body.classList.remove('print-petty'),800);
  };}
})();
