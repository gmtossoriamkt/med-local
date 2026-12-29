// Follow the contact entry point and click the existing MAX chat address.
// The external URL is intercepted with a local stub. No real chat or POST.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const item of [{home:'/',contacts:'/contacts/',label:'Открыть чат в MAX'},{home:'/en/',contacts:'/en/contacts/',label:'Open MAX chat'}])for(const width of [320,390,1366]){
   const context=await browser.newContext({viewport:{width,height:850}});let posts=0,chatHits=0,target;
   await context.addInitScript(()=>localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()})));
   await context.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()==='POST'){posts++;return r.abort();}
    if(req.method()==='GET'&&target&&u.href===target){chatHits++;return r.fulfill({contentType:'text/html',body:'<!doctype html><title>MAX navigation test stub</title>'});}
    if(req.method()!=='GET'||u.origin!==origin||!/^\/[a-z0-9_./-]*$/i.test(u.pathname)||u.pathname.includes('..'))return r.abort();
    const file='dist'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   });
   try{
    const page=await context.newPage();
    assert.equal((await page.goto(origin+item.home,{waitUntil:'domcontentloaded'})).status(),200);
    if(width<768){
     await page.locator('#burger').click();
     await page.locator('#mob-menu a[href="'+item.contacts+'"]').click();
    }else{
     await page.locator('footer a[href="'+item.contacts+'"]').click();
    }
    await page.waitForURL(origin+item.contacts);await page.waitForLoadState('domcontentloaded');
    target=await page.locator('#mob-menu a[href^="https://max.ru/u/"]').getAttribute('href');
    assert.match(target,/^https:\/\/max\.ru\/u\/[\w-]+$/);
    const link=page.locator('main a[href^="https://max.ru/u/"]');
    assert.equal(await link.count(),1);
    assert.equal(await link.getAttribute('href'),target);
    assert.equal(await link.textContent(),item.label);
    assert.equal(await link.getAttribute('target'),'_blank');
    assert.match(await link.getAttribute('rel'),/\bnoopener\b/);
    assert.equal(await page.locator('main a[href="tel:+79888777295"]').count(),1);
    await link.scrollIntoViewIfNeeded();
    assert(await link.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth;}));
    const [popup]=await Promise.all([context.waitForEvent('page'),link.click()]);
    await popup.waitForURL(target);await popup.waitForLoadState('domcontentloaded');
    assert.equal(await popup.title(),'MAX navigation test stub');
    assert.equal(chatHits,1);assert.equal(posts,0);
    console.log('Contact entry and MAX navigation '+item.contacts+' '+width);
   }finally{await context.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
