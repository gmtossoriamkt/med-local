const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin='https://med-local.ru';
async function preview(browser,width,js,run) {
  const page=await browser.newPage({viewport:{width,height:850},javaScriptEnabled:js});
  let posts=0;
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()==='POST'){posts++;return route.abort();}
    if(req.method()!=='GET'||url.origin!==origin||!/^\/[a-z0-9_./-]+$/i.test(url.pathname)||url.pathname.includes('..'))return route.abort();
    const file='dist'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  });
  try{await run(page);assert.equal(posts,0);}
  finally{await page.close();}
}
async function main(){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [320,390,1366]) await preview(browser,width,true,async page=>{
      assert.equal((await page.goto(origin+'/blog-archive/',{waitUntil:'domcontentloaded'})).status(),200);
      await page.locator('#archive-query').waitFor({state:'visible'});
      const items=page.locator('#archive-list li');
      const total=await items.count();assert(total>=100);
      assert.equal(await page.locator('#archive-list li:visible').count(),total);
      await page.locator('#archive-query').fill('ПП719');
      const matched=await page.locator('#archive-list li:visible').count();
      assert(matched>0&&matched<total,'Search by PП719');
      assert.equal(await page.locator('#archive-status').innerText(),'Найдено: '+matched+' из '+total);
      await page.locator('#archive-query').fill('пп 719');
      assert.equal(await page.locator('#archive-list li:visible').count(),matched);
      await page.locator('#archive-query').fill('пп № 719');
      assert.equal(await page.locator('#archive-list li:visible').count(),matched);
      await page.locator('#archive-query').fill('несуществующийзапрос987654321');
      assert(await page.locator('#archive-empty').isVisible());
      assert.equal(await page.locator('#archive-list li:visible').count(),0);
      await page.locator('#archive-clear').click();
      assert.equal(await page.locator('#archive-query').inputValue(),'');
      assert.equal(await page.locator('#archive-list li:visible').count(),total);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'archive-query');
      const first=items.first().locator('a');
      const href=await first.getAttribute('href');
      assert.match(href,/^\/blog\/[a-z0-9-]+\/$/);
      await first.click();
      await page.waitForURL(origin+href);
      assert(await page.locator('h1').isVisible());
      console.log('Archive search, normalization, status, empty, reset, article',width,total,matched);
    });
    await preview(browser,390,false,async page=>{
      assert.equal((await page.goto(origin+'/blog-archive/',{waitUntil:'domcontentloaded'})).status(),200);
      assert.equal(await page.locator('#archive-search').isVisible(),false);
      const items=page.locator('#archive-list li');
      const total=await items.count();assert(total>=100);
      assert.equal(await page.locator('#archive-list li:visible').count(),total);
      console.log('No-JS archive keeps all static links',total);
    });
  } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
