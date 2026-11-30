
(function(){
  function cleanFormExplanations(){
    var sub=document.getElementById('modalSub');
    if(sub){ sub.textContent=''; sub.style.display='none'; }
    document.querySelectorAll('.modal .modal-size-note').forEach(function(el){el.style.display='none';});
    document.querySelectorAll('.modal .small-note:not([id])').forEach(function(el){el.style.display='none';});
  }
  document.addEventListener('DOMContentLoaded',cleanFormExplanations);
  var obs=new MutationObserver(cleanFormExplanations);
  document.addEventListener('DOMContentLoaded',function(){
    var m=document.getElementById('modal');
    if(m) obs.observe(m,{childList:true,subtree:true});
  });
})();
