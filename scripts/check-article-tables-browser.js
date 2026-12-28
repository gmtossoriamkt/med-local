// Verify baseline and production-preview rendering on wide real tables.
// Local assets only. External requests and all POST blocked.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
const samples=[
 {route:'/blog/polimery-medicinskogo-klassa-datchiki-pp719/',index:3,cols:7},
 {route:'/blog/prava-na-ii-medicinskoe-izdelie-tpp/',index:1,cols:6},
 {route:'/blog/evraziyskiy-reestr-promtovarov-medizdeliya-eaes/',index:1,cols:4}
];
const metrics=e=>{const t=e.querySelector('table')||e;const r=t.getBoundingClientRect();return {tableDisplay:getComputedStyle(t).display,tableWidth:r.width,tableHeight:r.height,wrapperWidth:e.clientWidth,wrapperScroll:e.scrollWidth,tableScroll:t.scrollWidth,tableClient:t.clientWidth,fullWidth:document.documentElement.scrollWidth,viewport:innerWidth};};
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const sample of samples)for(const width of [320,390,1366]){
   const page=await browser.newPage({viewport:{width,height:850}});let posts=0;
   await page.addInitScript(()=>localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()})));
   await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()==='POST'){posts++;return r.abort();}
    if(req.method()!=='GET'||u.origin!==origin||!/^\/[a-z0-9_./-]*$/i.test(u.pathname)||u.pathname.includes('..'))return r.abort();
    const relative=u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    const file=u.searchParams.get('baseline')==='1'?relative.slice(1):'dist'+relative;
    return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   });
   try{
    await page.goto(origin+sample.route+'?baseline=1',{waitUntil:'domcontentloaded'});await page.evaluate(()=>document.fonts.ready);
    const old=page.locator('table').nth(sample.index);assert.equal(await old.locator('tr').first().locator('th,td').count(),sample.cols);
    const before=await old.evaluate(t=>({tableDisplay:getComputedStyle(t).display,tableWidth:t.getBoundingClientRect().width,tableHeight:t.getBoundingClientRect().height,tableScroll:t.scrollWidth,tableClient:t.clientWidth}));
    const oldHtml=await old.evaluate(t=>t.outerHTML);
    await page.goto(origin+sample.route,{waitUntil:'domcontentloaded'});await page.evaluate(()=>document.fonts.ready);
    const region=page.locator('.article-table-scroll').nth(sample.index);
    const table=region.locator('table');assert.equal(await table.evaluate(t=>t.outerHTML),oldHtml);
    assert.equal(await region.getAttribute('role'),'region');assert.equal(await region.getAttribute('tabindex'),'0');
    assert(await region.getAttribute('aria-label'));assert(await table.isVisible());assert.equal(await region.getByRole('table').count(),1);
    const after=await region.evaluate(metrics);assert.equal(after.tableDisplay,'table');assert(after.fullWidth<=after.viewport+1);
    if(width<768){
     assert.equal(before.tableDisplay,'block');assert(after.wrapperScroll>after.wrapperWidth+10,'wide table must actually overflow its wrapper');
     await region.scrollIntoViewIfNeeded();await region.focus();assert(await region.evaluate(e=>e===document.activeElement));assert.equal(await region.evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
     await page.keyboard.press('ArrowRight');await page.waitForFunction(e=>e.scrollLeft>0,await region.elementHandle());
     await region.evaluate(e=>e.scrollLeft=e.scrollWidth);assert(await region.evaluate(e=>Math.abs(e.scrollLeft+e.clientWidth-e.scrollWidth)<2));
    }else{
     assert.equal(before.tableDisplay,'table');assert(Math.abs(after.tableWidth-before.tableWidth)<2);assert(Math.abs(after.tableHeight-before.tableHeight)<2);
    }
    assert.equal(posts,0);
    console.log('Article table region '+sample.route+' '+width+' '+before.tableDisplay+'→'+after.tableDisplay+' wrapper '+after.wrapperWidth+'/'+after.wrapperScroll+' px');
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
