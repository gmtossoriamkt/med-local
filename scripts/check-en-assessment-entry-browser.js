// Exercise real EN homepage links and existing six-question route, local
// production-preview assets only. Block external traffic and all POST.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [320,390,1366]){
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
    assert.equal((await page.goto(origin+'/en/',{waitUntil:'domcontentloaded'})).status(),200);
    const request=page.getByRole('link',{name:'Request a Project Assessment',exact:true});
    const self=page.getByRole('link',{name:'Try the 6-question assessment',exact:true});
    for(const e of [request,self]){
     assert(await e.isVisible());assert(await e.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;}));
    }
    await request.click();await page.waitForURL(origin+'/en/#contact');assert(await page.locator('#contact form').isVisible());
    await page.goto(origin+'/en/',{waitUntil:'domcontentloaded'});
    const scenarios=page.locator('main span').filter({hasText:/^First step:/});
    const expected=['/en/registration/','/en/production/','/en/assessment/','/en/development/','/en/analytics/'];
    assert.equal(await scenarios.count(),4);
    assert.deepEqual(await scenarios.locator('a').evaluateAll(es=>es.map(e=>e.getAttribute('href'))),expected);
    for(const route of expected){
     await scenarios.locator('a[href="'+route+'"]').click();await page.waitForURL(origin+route);assert(await page.locator('h1').isVisible());await page.goto(origin+'/en/',{waitUntil:'domcontentloaded'});
    }
    await self.click();await page.waitForURL(origin+'/en/assessment/');await page.waitForLoadState('domcontentloaded');
    await page.locator('#qz-go').click();assert(await page.locator('#qz-err').isVisible());assert(!await page.locator('#qz-res').isVisible());
    const answers=['ivd','yes','both','abroad','gov','no'];
    for(let i=0;i<answers.length;i++) await page.locator('#qz-form input[name="q'+(i+1)+'"][value="'+answers[i]+'"]').check();
    await page.locator('#qz-go').click();
    assert(await page.locator('#qz-res').isVisible());assert(await page.locator('#qz-steps li').count()>2);
    const device=page.locator('#qz-device');assert.match(await device.inputValue(),/Quick assessment.*Product: IVD/);
    const summary=await device.inputValue();await device.fill(summary+'; sample detail');assert.equal(await device.inputValue(),summary+'; sample detail');
    for(const route of ['/en/localization/','/en/registration/','/en/production/']){
     const a=page.locator('#qz-res a[href="'+route+'"]');assert(await a.isVisible());
    }
    assert(await page.locator('#qz-res a[href="mailto:info@med-local.ru"]').isVisible());
    assert.equal(posts,0);
    console.log('EN assessment entry, scenarios and existing editable result '+width);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
