
(function(){
  function cleanStrayCode(){
    const markers=['const blob=new Blob([sheet]','function patchReportButtons()','window.exportCurrentReportExcel=exportCurrentReportExcel'];
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const bad=[];
    while(walker.nextNode()){
      const node=walker.currentNode, text=node.nodeValue||'';
      if(markers.some(m=>text.includes(m))) bad.push(node);
      else if(/^\s*(?:\\n\s*){1,3}$/.test(text) && (node.parentNode===document.body || node.parentElement?.closest('.sidebar,.app'))) bad.push(node);
    }
    bad.forEach(n=>n.remove());
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',cleanStrayCode); else cleanStrayCode();
  setTimeout(cleanStrayCode,100);
})();
