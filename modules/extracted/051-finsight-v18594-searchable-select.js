
(function(){
'use strict';
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
const norm=v=>String(v??'').trim().toLowerCase();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let menu=null,owner=null;
function close(){menu?.remove();menu=null;owner=null}
function eligible(sel){
 if(sel.disabled||sel.multiple||sel.size>1||sel.dataset.noSearch==='1')return false;
 if(sel.options.length<5)return false;
 // Search only business-data dropdowns, not small Yes/No/status/type selectors.
 return !!sel.closest('.modal-card,.page,.content');
}
function open(sel){
 close();owner=sel;
 const r=sel.getBoundingClientRect();
 menu=document.createElement('div');menu.className='fs-search-select-menu';
 menu.style.left=Math.max(8,r.left)+'px';menu.style.top=Math.min(innerHeight-320,r.bottom+4)+'px';menu.style.width=Math.max(220,r.width)+'px';
 menu.innerHTML='<input class="input" type="search" placeholder="Search..."><div class="fs-search-options"></div>';
 document.body.appendChild(menu);
 const inp=q('input',menu),box=q('.fs-search-options',menu);
 const render=()=>{
   const term=norm(inp.value);
   const opts=[...sel.options].filter(o=>!o.disabled&&(!term||norm(o.textContent).includes(term)));
   box.innerHTML=opts.length?opts.map(o=>`<div class="fs-search-option" data-v="${esc(o.value)}">${esc(o.textContent)}</div>`).join(''):'<div class="empty-state">No matches.</div>';
   qa('.fs-search-option',box).forEach(x=>x.onclick=()=>{
     sel.value=x.dataset.v;sel.dispatchEvent(new Event('change',{bubbles:true}));close();
   });
 };
 inp.oninput=render;render();setTimeout(()=>inp.focus(),0);
}
document.addEventListener('keydown',e=>{if(e.altKey&&e.key==='ArrowDown'&&e.target instanceof HTMLSelectElement&&eligible(e.target)){e.preventDefault();open(e.target)}else if(e.key==='Escape'&&menu)close()});
document.addEventListener('dblclick',e=>{const sel=e.target.closest?.('select');if(sel&&eligible(sel)){e.preventDefault();open(sel)}});
document.addEventListener('click',e=>{if(menu&&!menu.contains(e.target)&&e.target!==owner)close()},true);
window.finsightOpenSelectSearch=sel=>eligible(sel)&&open(sel);
})();
