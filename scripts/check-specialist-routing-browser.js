// Contextual cross-site paths from actual Med-Local service landing pages.
// Existing public destination URLs are intercepted, no external visits or POST.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://med-local.ru';
const routes=[
 {service:'/registration/',title:'Испытания',url:'https://probarium.ru/tehnicheskie-ispytaniya-medizdeliy/'},
 {service:'/development/',title:'Схемотехника и платы',url:'https://gmt-engineering.ru/uslugi/skhemotekhnika/'},
 {service:'/development/',title:'Лабораторные и ИВД',url:'https://fluidica.ru/stations/'}
];
async function main(){
 const browser=await chromium.launch({channel:'chrome'});
 try{
  for(const width of [320,390,1366]){
   const page=await browser.newPage({viewport:{width,height:850}});let posts=0,externalHits=0,target='';
   await page.addInitScript(()=>localStorage.setItem('cookieConsent',JSON.stringify({v:'denied',t:new Date().toISOString()})));
   await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()==='POST'){posts++;return r.abort();}
    if(req.method()==='GET'&&target&&u.href===target){externalHits++;return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Partner destination test stub</title>'});}
    if(req.method()!=='GET'||u.origin!==origin||!/^\/[a-z0-9_./-]*$/i.test(u.pathname)||u.pathname.includes('..'))return r.abort();
    const file='dist'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   });
   try{
    for(const {service,title,url} of routes){
     target='';assert.equal((await page.goto(origin+'/',{waitUntil:'domcontentloaded'})).status(),200);
     await page.locator('main a.card[href="'+service+'"]').click();await page.waitForURL(origin+service);await page.waitForLoadState('domcontentloaded');
     const card=page.locator('main .card').filter({has:page.getByRole('heading',{name:title,exact:true})});assert.equal(await card.count(),1);
     const link=card.locator('a[href="'+url+'"]');assert.equal(await link.count(),1);assert(await link.isVisible());await link.scrollIntoViewIfNeeded();
     assert(await link.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;}));
     target=url;const prior=externalHits;await link.click();await page.waitForURL(target);assert.equal(await page.title(),'Partner destination test stub');assert.equal(externalHits,prior+1);
     console.log('Specialist routing '+service+' '+url+' '+width);
    }
    assert.equal(posts,0);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
