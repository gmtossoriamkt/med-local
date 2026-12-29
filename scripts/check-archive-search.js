// Local, network-free verification of Russian search normalization and reset.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const el=(v='')=>({textContent:v,value:'',hidden:false,events:{},addEventListener(k,f){this.events[k]=f;},focus(){this.focused=true;}});
const entries=[el('Локализация: ПП № 719 5 ноября 2026'),el('Регистрация медицинского изделия 28 декабря 2026'),el('Учёт комплектующих по ПП719 2026'),el('Ещё один подход 2025')];
const elems={'archive-search':el(),'archive-query':el(),'archive-clear':el(),'archive-list':{...el(),querySelectorAll:()=>entries},'archive-status':el(),'archive-empty':el()};
vm.runInNewContext(fs.readFileSync('archive-search.js','utf8'),{document:{getElementById:k=>elems[k]}});
const q=elems['archive-query'],status=elems['archive-status'];
for(const [query,n] of [['ПП719',2],['пп № 719',2],['пп 719',2],['ещё',1],['еще',1],['Регистрация 2026',1],['неттакоготекста',0],['',4]]){
  q.value=query;q.events.input();assert.equal(entries.filter(x=>!x.hidden).length,n,query);assert.equal(status.textContent,'Найдено: '+n+' из 4');
  assert.equal(elems['archive-list'].hidden,n===0);assert.equal(elems['archive-empty'].hidden,n!==0);
}
q.value='пп';q.events.input();elems['archive-clear'].events.click();assert.equal(entries.filter(x=>!x.hidden).length,4);assert(q.focused);
console.log('Archive search: 8 Russian normalization/count cases and clear focus passed.');
