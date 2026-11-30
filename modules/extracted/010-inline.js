
/* V12.11 — Data & Imports: Reset Test Data only */
(function(){
  const btn=document.getElementById("resetTestDataBtn");
  if(!btn) return;

  btn.onclick=function(){
    const ok=confirm(
      "Reset all FinSight test data?\n\n" +
      "This will permanently delete the data saved in this browser for this FinSight prototype. " +
      "This action cannot be undone."
    );
    if(!ok) return;

    localStorage.removeItem("finsight_v5_state");
    location.reload();
  };
})();
