// Built-site only, no real request or analytics event.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://med-local.ru';
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [320,390,1366]){
   const page=await browser.newPage({viewport:{width,height:850}});
   let posts=0;
   await page.addInitScript(()=>localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()})));
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()==='POST'){posts++;return route.abort();}
    if(req.method()!=='GET'||url.origin!==origin||!/^\/[a-z0-9_./-]*$/i.test(url.pathname)||url.pathname.includes('..'))return route.abort();
    const file='dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
   });
   try{
    assert.equal((await page.goto(origin+'/analytics/',{waitUntil:'domcontentloaded'})).status(),200);
    assert.equal(await page.locator('main h1').count(),1);
    assert.equal(await page.locator('#project-brief a[download]').getAttribute('href'),'/analytics/brief-analitiki.txt');
    assert(fs.existsSync('dist/analytics/brief-analitiki.txt'));
    const link=page.locator('#project-brief a.btn.pri');
    assert.equal(await link.getAttribute('href'),'/?from=/analytics/#lead');
    assert(await page.locator('main .compare-table').isVisible());
    await link.click();
    await page.waitForURL(url=>url.pathname==='/'&&url.hash==='#lead'&&url.searchParams.get('from')==='/analytics/');
    const task=page.locator('#lead textarea[name="device"]');
    await page.waitForFunction(()=>document.querySelector('#lead textarea[name="device"]').value.includes('Аналитика рынка медицинских изделий'));
    await task.fill('Мой уточнённый исследовательский проект');
    assert.equal(await task.inputValue(),'Мой уточнённый исследовательский проект');
    assert(await page.locator('#lead form input[name="phone"][required]').isVisible());
    assert.equal(posts,0);
    console.log('Market brief to editable contextual lead',width);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
