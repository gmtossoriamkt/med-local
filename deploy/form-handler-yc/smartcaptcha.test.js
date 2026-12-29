'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const tls = require('node:tls');
const {handler} = require('./index.js');

// No network, no real form data. A one-use token is represented by mock state.
test('server rejects unverified requests before mail, without transmitting form fields', async () => {
  const origEnv = process.env, origFetch = global.fetch, origConnect = tls.connect, origLog = console.log;
  process.env = {...process.env, DRY_RUN: '1', SMARTCAPTCHA_REQUIRED: '1', SMARTCAPTCHA_OPTIONAL: '0', SMARTCAPTCHA_SECRET: 'fixture-secret-not-real', RATE_LIMIT: '100', ALLOWED_ORIGINS: 'https://med-local.ru,https://www.med-local.ru'};
  let calls = 0, logs = [], mode = 'ok', used = new Set(), smtp = 0;
  console.log = (...args) => logs.push(args.join(' '));
  tls.connect = () => { smtp++; throw Error('real SMTP forbidden'); };
  global.fetch = async (url, opts) => {
    calls++;
    assert.equal(url, 'https://smartcaptcha.cloud.yandex.ru/validate');
    assert.equal(opts.method, 'POST');
    assert.equal(opts.redirect, 'error');
    const params = new URLSearchParams(opts.body);
    assert.deepEqual([...params.keys()].sort(), ['secret', 'token']);
    assert.equal(params.get('secret'), 'fixture-secret-not-real');
    assert(opts.signal instanceof AbortSignal);
    const token = params.get('token');
    if (mode === 'network') throw Error('mock network error');
    if (mode === 'http') return {status: 503};
    if (mode === 'json') return {status: 200, json: async () => { throw Error('mock bad json'); }};
    if (mode === 'failed' || used.has(token)) return {status: 200, json: async () => ({status: 'failed', message: 'mock reject'})};
    if (mode === 'empty-host') return {status: 200, json: async () => ({status: 'ok', host: ''})};
    if (mode === 'wrong-host') return {status: 200, json: async () => ({status: 'ok', host: 'www.med-local.ru'})};
    used.add(token);
    return {status: 200, json: async () => ({status: 'ok', host: 'med-local.ru'})};
  };
  let source = 1;
  async function rawReq(fields, type = 'application/x-www-form-urlencoded', origin = 'https://med-local.ru') {
    const res = await handler({httpMethod:'POST', headers:{origin, 'content-type':type}, requestContext:{identity:{sourceIp:'192.0.2.'+source++}},body:type==='application/json'?JSON.stringify(fields):new URLSearchParams(fields).toString()});
    return [res.statusCode, JSON.parse(res.body)];
  }
  function req(data = {}, type = 'application/x-www-form-urlencoded', origin = 'https://med-local.ru') {
    return rawReq({name: 'synthetic fixture', phone: '70000000000', device: 'synthetic', email: 'fixture@example.invalid', website: '', consent: 'on', lang: 'ru', page: '/', ...data}, type, origin);
  }
  async function rejected(data, code, err) { assert.deepEqual(await req(data), [code, {ok:false,error:err}]); }
  try {
    await rejected({}, 422, 'captcha_required');
    await rejected({'smart-token':' '}, 422, 'captcha_required');
    await rejected({'smart-token':'a'.repeat(8193)}, 422, 'captcha_required');
    await rejected({website:'bot','smart-token':'unused'},422,'invalid');
    assert.equal(calls,0);
    delete process.env.SMARTCAPTCHA_SECRET;
    await rejected({'smart-token':'unused'},503,'captcha_unavailable');
    assert.equal(calls,0);
    process.env.SMARTCAPTCHA_SECRET='fixture-secret-not-real';
    // A positive verification cannot itself reach mail when required form data
    // is missing; an absent/invalid contact or consent still fails.
    await rejected({name:'','smart-token':'fixture-bad-contact'},422,'invalid');
    await rejected({consent:'','smart-token':'fixture-no-consent'},422,'no_consent');
    mode='failed';
    const beforeOnly=calls;
    assert.deepEqual(await rawReq({'smart-token':'fixture-only-reject'}),[422,{ok:false,error:'captcha_failed'}]);
    mode='ok';
    assert.deepEqual(await rawReq({'smart-token':'fixture-only-ok'}),[422,{ok:false,error:'invalid'}]);
    assert.equal(calls,beforeOnly+2);
    assert.equal(logs.filter(x=>x.includes('DRY_RUN, письмо не отправлено')).length,0);
    for (const [m, code, err] of [
      ['failed',422,'captcha_failed'], ['wrong-host',422,'captcha_failed'],
      ['empty-host',503,'captcha_unavailable'], ['network',503,'captcha_unavailable'],
      ['http',503,'captcha_unavailable'], ['json',503,'captcha_unavailable']
    ]) {
      mode=m;
      await rejected({'smart-token':'fixture-'+m},code,err);
    }
    mode='ok';
    assert.deepEqual(await req({'smart-token':'fixture-once'}),[200,{ok:true}]);
    await rejected({'smart-token':'fixture-once'},422,'captcha_failed');
    assert.deepEqual(await req({'smart-token':'fixture-json'},'application/json'),[200,{ok:true}]);
    await rejected({'smart-token':'fixture-json'},422,'captcha_failed');
    // Matching a permitted but different origin is insufficient.
    const wrongOrigin = await req({'smart-token':'fixture-origin'},'application/json','https://www.med-local.ru');
    assert.deepEqual(wrongOrigin,[422,{ok:false,error:'captcha_failed'}]);
    // Transitional optional stage: missing tokens stay compatible with old clients,
    // supplied tokens (including an empty value) must still pass strict validation.
    delete process.env.SMARTCAPTCHA_REQUIRED;
    process.env.SMARTCAPTCHA_OPTIONAL='1';
    const beforeOptional=calls;
    assert.deepEqual(await req(),[200,{ok:true}]);
    assert.equal(calls,beforeOptional);
    assert.deepEqual(await rawReq({}),[422,{ok:false,error:'invalid'}]);
    assert.equal(calls,beforeOptional);
    mode='failed';
    assert.deepEqual(await rawReq({'smart-token':'fixture-optional-only-reject'}),[422,{ok:false,error:'captcha_failed'}]);
    mode='ok';
    assert.deepEqual(await rawReq({'smart-token':'fixture-optional-only-ok'}),[422,{ok:false,error:'invalid'}]);
    // Only the preceding full legacy request reached the dry-run mail branch.
    assert.equal(logs.filter(x=>x.includes('DRY_RUN, письмо не отправлено')).length,3);
    const afterOnly=calls;
    await rejected({'smart-token':''},422,'captcha_required');
    assert.equal(calls,afterOnly);
    mode='failed';
    await rejected({'smart-token':'fixture-optional-reject'},422,'captcha_failed');
    mode='ok';
    assert.deepEqual(await req({'smart-token':'fixture-optional-once'}),[200,{ok:true}]);
    await rejected({'smart-token':'fixture-optional-once'},422,'captcha_failed');
    assert.equal(calls,afterOnly+3);
    delete process.env.SMARTCAPTCHA_SECRET;
    await rejected({'smart-token':'fixture-optional-no-secret'},503,'captcha_unavailable');
    assert.deepEqual(await req(),[200,{ok:true}]);
    process.env.SMARTCAPTCHA_SECRET='fixture-secret-not-real';
    process.env.SMARTCAPTCHA_REQUIRED='1';
    await rejected({},422,'captcha_required'); // Required takes precedence.
    // Off is backward compatible; no CAPTCHA request, synthetic dry run only.
    const before=calls;
    delete process.env.SMARTCAPTCHA_REQUIRED;
    delete process.env.SMARTCAPTCHA_OPTIONAL;
    delete process.env.SMARTCAPTCHA_SECRET;
    assert.deepEqual(await req(),[200,{ok:true}]);
    assert.deepEqual(await req({'smart-token':'ignored-off-mode'}),[200,{ok:true}]);
    assert.equal(calls,before);
    const inspect = logs.join('\n');
    assert(!inspect.includes('fixture-secret-not-real') && !inspect.includes('fixture-once'));
    assert.equal(logs.filter(x=>x.includes('DRY_RUN, письмо не отправлено')).length,7);
    assert.equal(smtp,0);
  } finally { process.env=origEnv; global.fetch=origFetch; tls.connect=origConnect; console.log=origLog; }
});

// Small DOM and SmartCaptcha stubs. All fetch calls go to an in-memory fixture,
// widget API never reaches the provider. Real widget/device checks remain a staging gate.
function fixture(active, lang='ru') {
  const js=fs.readFileSync(require('node:path').join(__dirname,'../../lead-form.js'),'utf8')
    .replace(/var SMARTCAPTCHA_SITE_KEY = '[^']*';/,active?"var SMARTCAPTCHA_SITE_KEY = 'fixture-only';":"var SMARTCAPTCHA_SITE_KEY = '';");
  function element(tag) {
    return { tag, children:[], attrs:{}, parentNode:null, textContent:'', style:{},
      setAttribute(k,v) {this.attrs[k]=v;}, getAttribute(k){return this.attrs[k]||null;}, removeAttribute(k){delete this.attrs[k];},
      appendChild(e){this.insertBefore(e,null);},
      insertBefore(e, ref){ e.parentNode=this; const idx=this.children.indexOf(ref); if(idx>=0)this.children.splice(idx,0,e);else this.children.push(e); },
      removeChild(e){this.children=this.children.filter(x=>x!==e);e.parentNode=null;},
    };
  }
  const f=element('form'), btn=element('button');
  btn.textContent='Send'; btn.disabled=false; f.appendChild(btn);
  const checkbox={checked:true}, values={name:'fixture',phone:'70000000000',device:'fixture detail',email:'',website:''};
  f.elements={};for(const [name,value] of Object.entries(values))f.elements[name]={value};
  f.querySelector=(q)=>q==='button[type=submit]'?btn:q==='input[type=checkbox]'?checkbox:q.startsWith('[data-')?f.children.find(e=>Object.hasOwn(e.attrs||{},q.slice(1,-1)))||null:null;
  f.checkValidity=()=>true; f.reportValidity=()=>{}; f.scrollIntoView=()=>{};
  let renders=[], posts=[], goals=[], destroyed=[], scriptLoads=0, answer={status:200,ok:true};
  const w={medLocalReachGoal:(n)=>goals.push(n)};
  const widgets=new Map();
  const api={
    render(container, opts){const id=renders.length;renders.push(id);widgets.set(id,{opts,events:{}});return id;},
    subscribe(id,event,fn){widgets.get(id).events[event]=fn;},execute(id){widgets.get(id).executed=true;},destroy(id){destroyed.push(id);}
  };
  w.smartCaptcha=api;
  const d={documentElement:{lang}, querySelectorAll:()=>[f], createElement:element,createTextNode:(t)=>({textContent:t,parentNode:null}),head:element('head'), referrer:''};
  const origAppend=d.head.appendChild;d.head.appendChild=function(e){scriptLoads++;origAppend.call(this,e);};
  const context={window:w,document:d,URL,URLSearchParams,AbortController,location:new URL('https://med-local.ru/'+(lang==='en'?'en/':'')+'?from=/pricing/'),
    setTimeout,clearTimeout,fetch:async(url, options)=>{posts.push(new URLSearchParams(options.body));return {status:answer.status,json:async()=>({ok:answer.ok,error:answer.error})};}};
  vm.runInNewContext(js,context);
  return {f,btn,checkbox,w,d,api,widgets,renders,posts,goals,destroyed,scriptLoads:()=>scriptLoads,setAnswer:(v)=>answer=v};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('client preserves form fields, retries with fresh token, never reports unverified success', async()=>{
  const x=fixture(true);
  assert(x.f.querySelector('[data-lead-captcha-notice]'));
  x.w.submitLead(x.f); x.w.submitLead(x.f); await tick();
  assert.equal(x.renders.length,1); assert.equal(x.posts.length,0); assert(x.btn.disabled);
  const w0=x.widgets.get(0); assert(w0.executed);assert.equal(w0.opts.invisible,true);
  x.setAnswer({status:422,ok:false,error:'captcha_failed'});
  x.f.elements.device.value='edited while checking';
  w0.opts.callback('fixture-token-1'); await tick();
  assert.equal(x.posts.length,1);assert.equal(x.posts[0].get('smart-token'),'fixture-token-1');
  assert.equal(x.posts[0].get('device'),'edited while checking');
  assert.equal(x.posts[0].get('page'),'/?from=/pricing/');
  assert.equal(x.posts[0].get('consent'),'on');assert.equal(x.goals.length,0);
  assert.equal(x.btn.disabled,false);assert(x.f.querySelector('[data-lead-error]'));
  w0.opts.callback('late token');await tick();assert.equal(x.posts.length,1);
  x.w.submitLead(x.f);await tick();assert.equal(x.renders.length,2);
  const w1=x.widgets.get(1);x.setAnswer({status:200,ok:true});w1.opts.callback('fixture-token-2');await tick();
  assert.equal(x.posts.length,2);assert.equal(x.posts[1].get('smart-token'),'fixture-token-2');
  assert.deepEqual(x.goals,['lead_submit']);assert.deepEqual(x.destroyed,[0,1]);
});
test('client handles widget failure and withdrawn consent without POST; English form included',async()=>{
  const x=fixture(true,'en');x.w.sendLead(x.f);await tick();assert.equal(x.widgets.get(0).opts.hl,'en');
  x.widgets.get(0).events['network-error']();await tick();assert.equal(x.posts.length,0);assert.equal(x.btn.disabled,false);
  x.w.sendLead(x.f);await tick();x.checkbox.checked=false;x.widgets.get(1).opts.callback('fixture-withdrawn');await tick();
  assert.equal(x.posts.length,0);assert.equal(x.btn.disabled,false);assert.equal(x.goals.length,0);
  x.w.sendLead(x.f);await tick();assert.equal(x.renders.length,2);
});
test('default inactive frontend makes no widget request and preserves existing contract',async()=>{
  const x=fixture(false);assert(!x.f.querySelector('[data-lead-captcha-notice]'));x.w.submitLead(x.f);await tick();
  assert.equal(x.scriptLoads(),0);assert.equal(x.renders.length,0);assert.equal(x.posts.length,1);
  assert(!x.posts[0].has('smart-token'));assert.deepEqual(x.goals,['lead_submit']);
});

test('client script load failure permits a new attempt; widget loaded only on submit',async()=>{
  const x=fixture(true);delete x.w.smartCaptcha;
  assert.equal(x.scriptLoads(),0);
  x.w.submitLead(x.f);await tick();assert.equal(x.scriptLoads(),1);
  assert.equal(x.posts.length,0);x.d.head.children[0].onerror();await tick();
  assert.equal(x.btn.disabled,false);assert.equal(x.posts.length,0);
  x.w.submitLead(x.f);await tick();assert.equal(x.scriptLoads(),2);
  x.w.smartCaptcha=x.api;x.w.medLocalSmartCaptchaLoaded();await tick();
  assert.equal(x.renders.length,1);
  x.widgets.get(0).opts.callback('fixture-loaded');await tick();
  assert.equal(x.posts.length,1);assert.equal(x.posts[0].get('smart-token'),'fixture-loaded');
});
