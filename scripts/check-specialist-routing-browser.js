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
    // Glossary: native jumps to every existing and new term; actual project route.
    target='';assert.equal((await page.goto(origin+'/glossary/',{waitUntil:'domcontentloaded'})).status(),200);
    const glossary=page.locator('main nav[aria-label="Быстрый переход к термину"] a');
    assert.equal(await glossary.count(),24);
    for(const a of await glossary.all()){
     const href=await a.getAttribute('href');
     assert.equal(await page.evaluate(h=>document.querySelectorAll('[id]').length>0&&!!document.getElementById(h.slice(1)),href),true);
     assert(await a.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+1;}));
    }
    const term='#уполномоченный-представитель';
    await glossary.filter({hasText:'Уполномоченный представитель'}).click();
    await page.waitForURL(u=>decodeURIComponent(u.hash)===term);
    await page.locator('[id="уполномоченный-представитель"] a[href="/registration/#authorized-representative"]').click();
    await page.waitForURL(origin+'/registration/#authorized-representative');
    await page.locator('#authorized-representative a.btn.pri').click();
    await page.waitForURL(origin+'/registration/#lead');
    assert(await page.locator('#lead form').isVisible());
    console.log('Glossary term to existing lead form '+width);
    // English portfolio: from each service to its relevant disclosed case and
    // back to the existing English brief. No form is sent and no external site opened.
    const casePaths=[
     ['/en/registration/','#master','/cases/registraciya-master/','/en/registration/#project-inputs'],
     ['/en/registration/','#lidkor','/cases/registraciya-lidkor/','/en/registration/#project-inputs'],
     ['/en/development/','#pirogov-rnrmu','/cases/iha-test-rnimu/','/en/development/#project-scope'],
     ['/en/production/','#baihe-medical','/cases/inspektirovanie-baihe-medical/','/en/production/#manufacturing-route']
    ];
    for(const [service,fragment,detail,brief] of casePaths){
     assert.equal((await page.goto(origin+service,{waitUntil:'domcontentloaded'})).status(),200);
     const caseUrl='/en/cases/'+fragment;
     await page.locator('main a[href="'+caseUrl+'"]').click();
     await page.waitForURL(origin+caseUrl);await page.waitForLoadState('domcontentloaded');
     const card=page.locator(fragment);assert(await card.isVisible());
     const detailLink=card.locator('a[href="'+detail+'"]');assert.equal(await detailLink.getAttribute('hreflang'),'ru');
     await detailLink.click();await page.waitForURL(origin+detail);assert.equal(await page.locator('html').getAttribute('lang'),'ru');
     await page.goto(origin+caseUrl,{waitUntil:'domcontentloaded'});
     await card.locator('a[href="'+brief+'"]').click();await page.waitForURL(origin+brief);
     assert(await page.locator(brief.split('#')[1]?('#'+brief.split('#')[1]):'main').isVisible());
     console.log('English case and themed brief '+fragment+' '+width);
    }
    await page.goto(origin+'/en/cases/',{waitUntil:'domcontentloaded'});
    await page.locator('main a.btn.pri[href="/en/#contact"]').click();await page.waitForURL(origin+'/en/#contact');
    assert(await page.locator('#contact form').isVisible());
    console.log('English portfolio to quote form '+width);
    assert.equal(posts,0);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
