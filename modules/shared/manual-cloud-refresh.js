(function(){
 'use strict';
 function bindRefresh(){
   const btn=document.getElementById('fsRefreshCurrentSection');
   if(!btn||btn.dataset.fsRefreshBound)return;
   btn.dataset.fsRefreshBound='1';
   btn.addEventListener('click',async()=>{
     if(btn.disabled)return;
     const refresh=window.finsightReloadCloudState;
     if(typeof refresh!=='function'){
       if(typeof window.toast==='function')window.toast('FinSight cloud refresh is not ready.');
       else alert('FinSight cloud refresh is not ready.');
       return;
     }
     const modal=document.getElementById('modal');
     if(modal?.classList.contains('show')&&!confirm('Refresh will close any unsaved form changes. Continue?'))return;
     const original=btn.textContent;
     btn.disabled=true;btn.textContent='↻ Refreshing…';
     try{
       await refresh();
       if(typeof window.toast==='function')window.toast('FinSight data refreshed.');
       else{btn.textContent='✓ Refreshed';setTimeout(()=>{if(!btn.disabled)btn.textContent=original},1400);}
     }catch(error){
       console.error('[FinSight] Manual refresh failed',error);
       const msg='Refresh failed: '+(error?.message||String(error));
       if(typeof window.toast==='function')window.toast(msg);
       else alert(msg);
     }finally{
       btn.disabled=false;
       if(btn.textContent!=='✓ Refreshed')btn.textContent=original;
     }
   });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindRefresh,{once:true});
 else bindRefresh();
})();
