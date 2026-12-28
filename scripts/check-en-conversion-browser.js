// Exercise the actual built pages with the CI browser. All traffic is fulfilled
// from dist; no request is made to production or form endpoints.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin='https://med-local.ru';
const services=['/en/','/en/localization/','/en/development/','/en/production/','/en/registration/','/en/reverse/','/en/analytics/'];
async function scenario(browser,width,fn){
  const page=await browser.newPage({viewport:{width,height:850}});
  let posts=0;
  await page.addInitScript(()=>{localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()}));});
  await page.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url());
    if(req.method()==='POST'){posts++; return route.abort();}
    if(req.method()!=='GET'||url.origin!==origin||!/^\/[a-z0-9_./-]+$/i.test(url.pathname)||url.pathname.includes('..'))return route.abort();
    const path='dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(path)?route.fulfill({path}):route.abort();
  });
  try { await fn(page); assert.equal(posts,0); }
  finally { await page.close(); }
}
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const route of services) for(const width of [390,1366]) await scenario(browser,width,async page=>{
      assert.equal((await page.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200);
      const desktop=page.locator('header a.btn.pri');
      assert.equal(await desktop.getAttribute('href'),'#contact');
      assert(await desktop.isVisible(),'Visible sticky quote '+route+' '+width);
      if(width===390){
        await page.locator('#burger').click();
        const mobile=page.locator('#mob-menu .mob-menu-cta a.btn.pri');
        assert.equal(await mobile.getAttribute('href'),'#contact');
        await mobile.click();
        await page.waitForFunction(()=>!document.getElementById('mob-menu').classList.contains('open'));
      } else await desktop.click();
      await page.waitForURL(origin+route+'#contact');
      await page.waitForFunction(()=>document.getElementById('contact').getBoundingClientRect().top<220);
      assert(await page.locator('#contact form [name="phone"]').isVisible());
      assert.equal(await page.locator('#contact form [name="phone"]').getAttribute('type'),'tel');
      assert(await page.locator('#contact form input[type="checkbox"][required]').isVisible());
      console.log('Direct EN quote',route,width);
    });
    for(const width of [320,390,1366]) await scenario(browser,width,async page=>{
      assert.equal((await page.goto(origin+'/en/pricing/',{waitUntil:'domcontentloaded'})).status(),200);
      for(const [id,value] of [['p-s','reg'],['p-t','medium'],['p-r','2a'],['p-st','ready']]) await page.locator('#'+id).selectOption(value);
      await page.locator('#pr-calc').click();
      assert.equal((await page.locator('#pr-h').innerText()).trim(),'Estimated budget: RUB 392K – 637K');
      const href=await page.locator('#pr-lead').getAttribute('href');
      assert.equal(new URL(href,origin).searchParams.get('estimate'),'reg.medium.2a.ready');
      await page.locator('#pr-lead').click();
      await page.waitForURL(url=>url.pathname==='/en/'&&url.hash==='#contact');
      const task=page.locator('#contact textarea[name="device"]');
      await page.waitForFunction(()=>document.querySelector('#contact textarea[name="device"]').value.includes('RUB 392K – 637K'));
      assert((await task.inputValue()).includes('Service: Registration'));
      assert((await task.inputValue()).includes('Project stage: Finished Device'));
      assert(await page.locator('#en-pricing-context-hint').isVisible());
      await task.fill('A revised device description');
      assert.equal(await task.inputValue(),'A revised device description');
      assert(await page.locator('#contact form [name="phone"]').isVisible());
      console.log('EN explicit estimate -> editable request',width);
    });
    await scenario(browser,390,async page=>{
      await page.goto(origin+'/en/?from=%2Fen%2Fpricing%2F&estimate=reg.medium.2a.ready#contact',{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('#contact textarea[name="device"]').inputValue(),'');
      console.log('No calculator referrer -> no prefill');
    });
  } finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
