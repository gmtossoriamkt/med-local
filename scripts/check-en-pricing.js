// No network or real form submission. Exhaustively compare the original
// calculator's 288 parameter combinations and reject arbitrary handoff input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('pricing-calculator-en.js', 'utf8');
const groups = [{ loc:800,rev:500,dev:1500,prod:600,reg:700,full:4000 },{ simple:.6,medium:1,complex:1.4,implant:1.8 },{'1':.7,'2a':1,'2b':1.3,'3':1.8},{idea:1.3,proto:1,ready:.7}];
const months = {loc:'4–12',rev:'2–4',dev:'6–18',prod:'2–6',reg:'3–18',full:'12–24'};
const ids = ['p-s','p-t','p-r','p-st'];
const origin = 'https://med-local.ru';
function el() { return {value:'',textContent:'',href:'',style:{},listeners:{},addEventListener(k,f){this.listeners[k]=f;}}; }
const controls = Object.fromEntries([...ids,'pr-calc','pr-res','pr-lead','pr-h','pr-p','pr-n','pr-status'].map(x=>[x,el()]));
const calc = {document:{getElementById:id=>controls[id]},location:new URL(origin+'/en/pricing/'),URLSearchParams,URL};
vm.runInNewContext(source,calc);
let cases=0;
function dest(url,{referrer=origin+'/en/pricing/',existing='',canonical='/en/pricing/'}={}) {
  const field = {value:existing,rows:4,hint:null,desc:'original',insertAdjacentElement(k,v){assert.equal(k,'afterend');this.hint=v;},setAttribute(k,v){assert.equal(k,'aria-describedby');this.desc=v;},getAttribute(k){return this.desc;}};
  vm.runInNewContext(source,{document:{referrer,querySelector:s=>s==='#contact textarea[name="device"]'?field:null,createElement:()=>({style:{}})},location:new URL(url,origin),URL,URLSearchParams,window:{medLocalLeadSource:()=>canonical}});
  return field;
}
for(const a of Object.keys(groups[0])) for(const b of Object.keys(groups[1])) for(const c of Object.keys(groups[2])) for(const d of Object.keys(groups[3])){
  const v=[a,b,c,d]; ids.forEach((x,i)=>controls[x].value=v[i]);
  controls['pr-calc'].listeners.click();
  const base=v.reduce((n,k,i)=>n*groups[i][k],1);
  const range='RUB '+Math.round(base*.8).toLocaleString('en-US')+'K – '+Math.round(base*1.3).toLocaleString('en-US')+'K';
  assert.equal(controls['pr-h'].textContent,'Estimated budget: '+range);
  assert.equal(controls['pr-p'].textContent,'Estimated timeline: '+months[a]+' months');
  const link=new URL(controls['pr-lead'].href,origin);
  assert.equal(link.pathname,'/en/');assert.equal(link.hash,'#contact');
  assert.equal(link.searchParams.get('from'),'/en/pricing/');assert.equal(link.searchParams.get('estimate'),v.join('.'));
  const field=dest(link.href);
  assert(field.value.includes(range)&&field.value.includes(months[a]+' months'));
  assert.equal(field.value.split('\n').length,6);
  assert.equal(field.hint.id,'en-pricing-context-hint');assert.equal(field.desc,'original en-pricing-context-hint');
  cases++;
}
assert.equal(cases,288);
const valid=origin+'/en/?from=%2Fen%2Fpricing%2F&estimate=loc.simple.1.idea#contact';
for(const bad of [
 valid.replace('loc.simple.1.idea','loc.script.1.idea'),
 valid.replace('loc.simple.1.idea','constructor.simple.1.idea'),
 valid.replace('loc.simple.1.idea','loc.simple.1.idea.extra'),
 valid.replace('loc.simple.1.idea','%3Cscript%3E.simple.1.idea'),
 valid.replace('#contact',''),
 valid.replace('#contact','&estimate=loc.simple.1.idea#contact'),
 valid.replace('#contact','&from=%2Fen%2Fpricing%2F#contact'),
 valid.replace('%2Fen%2Fpricing%2F','%2Fpricing%2F'),
 valid.replace('/en/?','/en/development/?')
]) assert.equal(dest(bad).value,'',bad);
for(const referrer of ['',origin+'/en/localization/','https://other.example/en/pricing/']) assert.equal(dest(valid,{referrer}).value,'');
assert.equal(dest(valid,{canonical:''}).value,'');
assert.equal(dest(valid,{existing:'My own device description'}).value,'My own device description');
controls['p-s'].value='loc';
controls['p-s'].listeners.change();
assert.equal(new URL(controls['pr-lead'].href,origin).searchParams.get('estimate').split('.')[0],'loc');
controls['p-s'].value='invalid';
controls['p-s'].listeners.change();
assert.equal(controls['pr-res'].style.display,'none');
assert.equal(controls['pr-lead'].href,'/en/?from=/en/pricing/#contact');
console.log('English pricing: 288 exact baseline estimates, valid contextual text, rejected invalid/duplicate/referrer cases, editable text preserved.');
