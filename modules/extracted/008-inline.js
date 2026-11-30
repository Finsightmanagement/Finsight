
/* === V12 FINAL OVERRIDES: exact requested fixes === */
(function(){
  const q=s=>document.querySelector(s);
  const qa=s=>[...document.querySelectorAll(s)];
  const num=v=>Number(v||0);
  const money=n=>typeof fmt==="function"?fmt(num(n)):num(n).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  const range=(d,f,t)=>(!f||d>=f)&&(!t||d<=t);

  // ---------- Dashboard: amount labels are rendered by the active dashboard renderer ----------
  // The older post-render label injector was removed because it created duplicate labels.

  // ---------- Petty Cash: one heading + clean tables ----------
  function renderPettyV12(){
    const page=q("#petty") || q("#pettyCash") || q('[data-page="petty"]')?.closest("section");
    if(!page)return;

    // Remove duplicate headings inside the page; keep first visible one only.
    const heads=[...page.querySelectorAll("h1,h2,h3")].filter(h=>/petty cash report/i.test(h.textContent||""));
    heads.slice(1).forEach(h=>h.remove());

    const acc=(typeof getPettyCashLinkedAccount==="function"?getPettyCashLinkedAccount():null);
    if(!acc)return;

    // If current generated content exists, just normalize wrapper/table.
    const cards=[...page.querySelectorAll(".card")];
    const allTables=[...page.querySelectorAll("table")];
    allTables.forEach(t=>t.closest(".card")?.classList.add("petty-report-v12"));
    cards.forEach(c=>{
      if(c.querySelector("table"))c.classList.add("petty-report-v12");
    });

    // ensure one heading only even after other renderers
    const hs=[...page.querySelectorAll("h1,h2,h3")].filter(h=>/petty cash report/i.test(h.textContent||""));
    hs.slice(1).forEach(h=>h.remove());
  }

  function finalV12(){
    renderPettyV12();
  }

  const oldRender=window.renderAll;
  if(typeof oldRender==="function"){
    window.renderAll=function(){
      const r=oldRender.apply(this,arguments);
      setTimeout(finalV12,20);
      return r;
    };
  }

  document.addEventListener("click",e=>{
    if(e.target.closest(".report-tab") || /dashboard|accounting|reports|petty/i.test(e.target.textContent||"")){
      setTimeout(finalV12,40);
    }
  });

  ["reportFrom","reportTo","plFrom","plTo"].forEach(id=>{
    q("#"+id)?.addEventListener("change",()=>setTimeout(finalV12,20));
  });

  setTimeout(finalV12,100);
})();
