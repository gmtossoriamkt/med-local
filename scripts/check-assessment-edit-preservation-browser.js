// Exercise both existing assessment entry points without any real form POST.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
const routes=[
 {home:'/',assessment:'/ocenka-lokalizacii/',cta:'Пройти экспресс-оценку',summary:/Экспресс-оценка/,warning:/Текст вашей заявки сохранён/},
 {home:'/en/',assessment:'/en/assessment/',cta:'Try the 6-question assessment',summary:/Quick assessment/,warning:/Your request text has been kept/}
];
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const item of routes)for(const width of [320,390,1366]){
   const page=await browser.newPage({viewport:{width,height:850}});let posts=0;
   await page.addInitScript(()=>localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()})));
   await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()==='POST'){posts++;return r.abort();}
    if(req.method()!=='GET'||u.origin!==origin||!/^\/[a-z0-9_./-]*$/i.test(u.pathname)||u.pathname.includes('..'))return r.abort();
    const file='dist'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   });
   try{
    assert.equal((await page.goto(origin+item.home,{waitUntil:'domcontentloaded'})).status(),200);
    await page.getByRole('link',{name:item.cta,exact:true}).click();
    await page.waitForURL(u=>u.pathname===item.assessment);await page.waitForLoadState('domcontentloaded');
    const choose=async(i,a)=>page.locator('#qz-form input[name="q'+i+'"][value="'+a+'"]').check();
    const calc=async()=>{await page.locator('#qz-go').click();assert(await page.locator('#qz-result-title').isVisible());};
    const answers=['ivd','yes','both','abroad','gov','no'];for(let i=0;i<answers.length;i++)await choose(i+1,answers[i]);
    const text=page.locator('#qz-device'),note=page.locator('#qz-edit-note');
    await calc();const initial=await text.inputValue();assert.match(initial,item.summary);assert(!await note.isVisible());
    // Recalculate a completely untouched summary and verify it gets updated.
    await choose(2,'no');await calc();const next=await text.inputValue();assert.notEqual(next,initial);assert(!await note.isVisible());
    const oldRoute=await page.locator('#qz-steps').textContent();
    // An arbitrary edit (not only an appended suffix) must survive.
    const custom='Model A / 2\nMy manually edited description — do not overwrite.';await text.fill(custom);
    await choose(4,'none');await calc();assert.notEqual(await page.locator('#qz-steps').textContent(),oldRoute);
    assert.equal(await text.inputValue(),custom);assert(await note.isVisible());assert.match(await note.textContent(),item.warning);
    // Even intentional clearing is a manual edit.
    await text.fill('');await choose(6,'yes');await calc();assert.equal(await text.inputValue(),'');assert(await note.isVisible());
    // Restoring the exact previous automatic summary restores automatic updates.
    await text.fill(next);await choose(3,'none');await calc();assert.notEqual(await text.inputValue(),next);assert.match(await text.inputValue(),item.summary);assert(!await note.isVisible());
    assert.equal(posts,0);console.log('Assessment preserves manual edits and clearing '+item.assessment+' '+width);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
