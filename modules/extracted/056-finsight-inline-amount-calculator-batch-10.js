
/* Formula entry for monetary amount fields. No changes to stored values until Enter. */
(()=>{'use strict';
const moneyPattern=/(amount|rate|price|cost|balance|total|payment|paid|debit|credit|value|deposit|withdrawal|replenish)/i;
const exclude=/(quantity|\bqty\b|percent|percentage|vat.?rate|tax.?rate|units|count)/i;
function moneyField(el){
 if(!(el instanceof HTMLInputElement)||el.readOnly||el.disabled||!['number','text'].includes(el.type))return false;
 if(el.closest('#onlineAuthGate')||el.matches('[type=date], [type=password]'))return false;
 const attrs=[el.id,el.name,el.className,el.getAttribute('placeholder')||''].join(' ');
 if(exclude.test(attrs))return false;
 if(moneyPattern.test(attrs))return true;
 const parent=el.closest('.field,.sr-field');
 const label=parent?.querySelector('label')?.textContent?.trim()||'';
 if(label&&!exclude.test(label)&&moneyPattern.test(label))return true;
 const td=el.closest('td'),table=td?.closest('table');
 if(td&&table){const col=td.cellIndex,header=table.querySelectorAll('thead tr:last-child th')[col]?.textContent||'';return moneyPattern.test(header)&&!exclude.test(header)}
 return false;
}
function calculate(expression){
 let src=expression.trim().slice(1).replace(/[×]/g,'*').replace(/[÷]/g,'/').replace(/[−]/g,'-');
 if(!src||src.length>200||!/^[\d\s.+*/()\-]+$/.test(src))throw Error('Invalid calculation');
 const tokens=src.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/-]/g)||[];
 if(tokens.length>120||tokens.join('')!==src.replace(/\s/g,''))throw Error('Invalid calculation');
 let at=0;
 function factor(){if(tokens[at]==='+'){at++;return factor()}if(tokens[at]==='-'){at++;return -factor()}if(tokens[at]==='('){at++;const n=sum();if(tokens[at++]!==')')throw Error('Invalid calculation');return n}const x=tokens[at++];if(!x||!/^(\d|\.)/.test(x))throw Error('Invalid calculation');return Number(x)}
 function term(){let n=factor();while(tokens[at]==='*'||tokens[at]==='/'){const op=tokens[at++],v=factor();if(op==='/'&&v===0)throw Error('Cannot divide by zero');n=op==='*'?n*v:n/v}return n}
 function sum(){let n=term();while(tokens[at]==='+'||tokens[at]==='-'){const op=tokens[at++],v=term();n=op==='+'?n+v:n-v}return n}
 let number=sum();if(at!==tokens.length||!Number.isFinite(number))throw Error('Invalid calculation');return Math.round((number+Number.EPSILON)*100)/100;
}
function errorMsg(message){if(typeof window.toast==='function')window.toast(message);else alert(message)}
function enable(el){if(el.dataset.fsFormulaEditor==='1'||!moneyField(el))return;
 el.dataset.fsFormulaEditor='1';el.dataset.fsFormulaBefore=el.value;
 if(el.type==='number'){el.dataset.fsFormulaNumeric='1';el.type='text';el.inputMode='decimal';}
}
function finalize(el){if(el.dataset.fsFormulaEditor!=='1')return true;
 const text=el.value.trim();if(text.startsWith('=')){
  let n;try{n=calculate(text)}catch(e){errorMsg(e.message);return false}
  const min=el.getAttribute('min'),max=el.getAttribute('max');
  if(min!==null&&n<Number(min)){errorMsg('Amount cannot be below '+min);return false}
  if(max!==null&&n>Number(max)){errorMsg('Amount cannot exceed '+max);return false}
  el.value=n.toFixed(2);
  el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
 }
 return true;
}
function reset(el){if(el.dataset.fsFormulaEditor!=='1')return;
 if(el.value.trim().startsWith('='))el.value=el.dataset.fsFormulaBefore||'';
 if(el.dataset.fsFormulaNumeric==='1'){el.type='number';el.inputMode='';}
 delete el.dataset.fsFormulaEditor;delete el.dataset.fsFormulaNumeric;delete el.dataset.fsFormulaBefore;
}
document.addEventListener('focusin',e=>enable(e.target),true);
document.addEventListener('keydown',e=>{
 const el=e.target;if(!(el instanceof HTMLInputElement))return;
 if(e.key==='='&&el.type==='number'&&moneyField(el))enable(el);
 if(e.key!=='Enter')return;
 if(el.dataset.fsFormulaEditor==='1'&&el.value.trim().startsWith('=')){
   e.preventDefault();e.stopImmediatePropagation();if(finalize(el)){el.blur()}
 }
},true);
document.addEventListener('input',e=>{const el=e.target;if(el instanceof HTMLInputElement&&el.dataset.fsFormulaEditor==='1'&&el.value.trim().startsWith('='))e.stopImmediatePropagation()},true);
document.addEventListener('focusout',e=>{const el=e.target;if(el instanceof HTMLInputElement&&el.dataset.fsFormulaEditor==='1'){if(el.value.trim().startsWith('='))finalize(el);reset(el)}},true);
})();
