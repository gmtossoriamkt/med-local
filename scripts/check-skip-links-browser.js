// Test actual keyboard behavior on representative built pages, all resources
// served from dist. No production or form traffic.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
const routes=['/','/en/','/en/registration/','/blog/evraziyskiy-reestr-promtovarov-medizdeliya-eaes/','/blog-archive/'];
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const route of routes)for(const width of [320,1366]){
   const page=await browser.newPage({viewport:{width,height:850}});
   let posts=0;
   await page.addInitScript(()=>{localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()}));});
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()==='POST'){posts++;return route.abort();}
    if(req.method()!=='GET'||url.origin!==origin||!/^\/[a-z0-9_./-]+$/i.test(url.pathname)||url.pathname.includes('..'))return route.abort();
    const file='dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
   });
   try{
    assert.equal((await page.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200);
    const link=page.locator('a.skip-link');assert.equal(await link.count(),1);
    const target=(await link.getAttribute('href')).slice(1);
    assert(await link.evaluate(e=>e.getBoundingClientRect().bottom<0));
    await page.keyboard.press('Tab');
    assert(await link.evaluate(e=>document.activeElement===e));
    assert(await link.evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.left>=0&&r.bottom<innerHeight&&r.right<=innerWidth;}));
    await page.keyboard.press('Enter');
    await page.waitForURL(origin+route+'#'+target);
    await page.waitForFunction(id=>document.activeElement===document.getElementById(id),target);
    await page.keyboard.press('Tab');
    assert(await page.evaluate(id=>document.getElementById(id).contains(document.activeElement),target));
    if(width===320&&route!=='/blog-archive/'){
     await page.locator('#burger').click();
     assert(await page.locator('#mob-menu').evaluate(e=>e.contains(document.activeElement)));
     await page.keyboard.press('Shift+Tab');
     assert(await page.locator('#mob-menu').evaluate(e=>e.contains(document.activeElement)));
     await page.keyboard.press('Escape');
     assert.equal(await page.locator('#burger').getAttribute('aria-expanded'),'false');
     assert(await page.locator('#burger').evaluate(e=>document.activeElement===e));
    }
    assert.equal(posts,0);
    console.log('Keyboard skip link and main focus',route,width);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
