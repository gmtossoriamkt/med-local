// Test the actual built article template, including a future preview article.
// External network and all POST requests are blocked.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
const routes=['/blog/ngs-versiya-otcheta/','/blog/evraziyskiy-reestr-promtovarov-medizdeliya-eaes/','/blog/robot-interfejs-otvetstvennost/','/blog/umnyj-protez-komplektaciya/','/blog/bioprinter-zhurnal-proshivki/'];
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const route of routes) for(const width of [320,390,1366]){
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
    assert.equal((await page.goto(origin+route,{waitUntil:'domcontentloaded'})).status(),200);
    const dot=page.locator('.article-publication-separator');assert.equal(await dot.count(),1);
    assert.equal(await dot.textContent(),'·');
    assert.equal(await dot.isVisible(),width>=768);
    const state=await dot.evaluate(e=>{
     const author=e.previousElementSibling, date=e.nextElementSibling;
     return {author:author.textContent,date:date.textContent,dateTime:date.getAttribute('datetime'),dateVisible:date.getBoundingClientRect().width>0,authorVisible:author.getBoundingClientRect().height>0,otherSeparators:[...e.parentElement.children].filter(x=>x!==e&&x.textContent.trim()==='·').every(x=>getComputedStyle(x).display!=='none')};
    });
    if(route.includes("bioprinter-zhurnal-proshivki")) assert.match(state.author,/Редакция Инженерного центра/);else assert.match(state.author,/Танделов, генеральный директор ГМТ.*·.*Аудитор.*·.*АУСОМИ/);assert(state.authorVisible);assert(state.dateVisible);assert.match(state.date,/^Опубликовано:/);assert.match(state.dateTime,/^2026-\d{2}-\d{2}$/);assert(state.otherSeparators);
    if(route.includes('umnyj-protez-komplektaciya')){
     assert.equal(state.dateTime,'2026-12-30');assert.equal(await page.locator('h1').count(),1);
     assert.match(await page.locator('h1').textContent(),/Умные протезы и нейроинтерфейсы/);
     assert.equal(await page.locator('.article-table-scroll[role=region]').count(),2);
     assert.equal(await page.locator('.faq-item').count(),5);
     assert.ok(await page.evaluate(async()=>{await document.fonts.ready;return document.documentElement.scrollWidth<=innerWidth+2;}));
    }
    assert.equal(posts,0);console.log('Publication separator '+route+' '+width+' '+(width<768?'hidden':'visible'));
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
