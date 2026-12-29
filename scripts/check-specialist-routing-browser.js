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
    // Presentation gallery: one compressed thumbnail resource, controls operate
    // only with focus in the gallery, and the actual full-size slide still opens.
    const slidesRequested=new Set();
    const track=req=>{const u=new URL(req.url());if(u.pathname.startsWith('/images/slides/'))slidesRequested.add(u.pathname);};
    page.on('request',track);
    assert.equal((await page.goto(origin+'/about/',{waitUntil:'domcontentloaded'})).status(),200);
    const picker=page.locator('#slide-select'),counter=page.locator('#slide-counter');
    const thumbButtons=page.locator('#slide-thumbs button');
    await page.locator('#slide-thumbs').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/images/slides/slide-previews.webp')));
    assert.equal(await picker.locator('option').count(),23);assert.equal(await thumbButtons.count(),10);
    assert(slidesRequested.has('/images/slides/slide-previews.webp'));
    assert([...slidesRequested].filter(p=>/slide-\d\d\.jpg$/.test(p)).every(p=>p==='/images/slides/slide-01.jpg'));
    for(const button of await thumbButtons.all()){
     assert(await button.getAttribute('aria-label'));
     assert(await button.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+1;}));
    }
    await picker.selectOption('23');assert.equal(await counter.textContent(),'23 / 23');
    assert.equal(await page.locator('#slide-img').getAttribute('src'),'/images/slides/slide-23.jpg');
    await page.getByRole('button',{name:'Следующий слайд',exact:true}).click();assert.equal(await counter.textContent(),'1 / 23');
    await page.getByRole('button',{name:'Предыдущий слайд',exact:true}).click();assert.equal(await counter.textContent(),'23 / 23');
    await picker.selectOption('1');const fourth=page.getByRole('button',{name:'Слайд 4 из 23',exact:true});
    await fourth.focus();await fourth.press('Enter');assert.equal(await counter.textContent(),'4 / 23');
    assert.equal(await page.locator('#slide-thumbs button[aria-pressed="true"]').getAttribute('data-slide'),'4');
    await page.keyboard.press('ArrowRight');assert.equal(await counter.textContent(),'5 / 23');
    const name=page.locator('main form input[name="name"]');await name.fill('Тестовая строка без отправки');await name.press('ArrowLeft');
    assert.equal(await counter.textContent(),'5 / 23');assert.equal(await name.inputValue(),'Тестовая строка без отправки');
    page.off('request',track);
    console.log('Presentation thumbnail sprite and scoped keyboard/gallery controls '+width);
    // Procurement-specific buyer CTA: English local form and existing RU
    // contextual route, preserving editable text. No submissions.
    assert.equal((await page.goto(origin+'/en/localization/',{waitUntil:'domcontentloaded'})).status(),200);
    await page.locator('#procurement-readiness a.btn.pri').click();await page.waitForURL(origin+'/en/localization/#contact');
    assert(await page.locator('#contact form').isVisible());
    assert.equal((await page.goto(origin+'/localization/',{waitUntil:'domcontentloaded'})).status(),200);
    await page.locator('#procurement-readiness a.btn.pri').click();
    await page.waitForURL(u=>u.pathname==='/'&&u.hash==='#lead'&&u.searchParams.get('from')==='/localization/');
    const task=page.locator('#lead textarea[name="device"]');
    await page.waitForFunction(()=>document.querySelector('#lead textarea[name="device"]').value.includes('Локализация медицинского изделия'));
    await task.fill('Уточнённая задача закупочной локализации');assert.equal(await task.inputValue(),'Уточнённая задача закупочной локализации');
    console.log('RU/EN procurement readiness to existing lead form '+width);
    // Registration testing evidence: the actual testing card opens the new
    // regulatory section and from there the existing local form.
    for(const [path,formHash] of [['/registration/','#lead'],['/en/registration/','#contact']]){
     assert.equal((await page.goto(origin+path,{waitUntil:'domcontentloaded'})).status(),200);
     await page.locator('main a[href="#fgis-test-records"]').click();await page.waitForURL(origin+path+'#fgis-test-records');
     const evidence=page.locator('#fgis-test-records');assert(await evidence.isVisible());
     assert.equal(await evidence.locator('a[href="https://roszdravnadzor.gov.ru/medproducts/questions/faq/c6438/302"]').count(),1);
     const guide=evidence.locator('a[href="https://probarium.ru/blog/tehnicheskie-i-klinicheskie-ispytaniya-poryadok/"]');assert.equal(await guide.count(),1);
     await evidence.locator('a.btn.pri').click();await page.waitForURL(origin+path+formHash);
     assert(await page.locator(formHash+' form').isVisible());
     console.log('Registration FGIS evidence to local form '+path+' '+width);
    }
    // English company portfolio uses mobile-readable whole-row case links.
    const ids=['master','deost','lidkor','baihe-medical','pirogov-rnrmu'];
    for(const id of ids){
     assert.equal((await page.goto(origin+'/en/about/',{waitUntil:'domcontentloaded'})).status(),200);
     const rows=page.locator('main .portfolio-row');assert.equal(await rows.count(),5);
     const link=page.locator('main .portfolio-row[href="/en/cases/#'+id+'"]');
     assert.equal(await link.count(),1);assert(await link.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&[...e.children].every(c=>c.scrollWidth<=c.clientWidth+1);}));
     await link.click();await page.waitForURL(origin+'/en/cases/#'+id);assert(await page.locator('#'+id).isVisible());
     console.log('English About portfolio row '+id+' '+width);
    }
    await page.goto(origin+'/en/about/',{waitUntil:'domcontentloaded'});await page.locator('main a.btn.pri[href="#contact"]').click();
    await page.waitForURL(origin+'/en/about/#contact');assert(await page.locator('#contact form').isVisible());
    await page.goto(origin+'/en/contacts/',{waitUntil:'domcontentloaded'});assert(await page.getByText('Management',{exact:true}).isVisible());
    assert.equal(await page.locator('main a[href="mailto:ceo@med-local.ru"]').count(),1);
    // Custom error body: preserve noindex and give both language groups a real
    // recovery route to a quote form. Server's true 404 is checked live separately.
    for(const [lang,href,hash] of [['ru','/#lead','#lead'],['en','/en/#contact','#contact']]){
     await page.goto(origin+'/404.html',{waitUntil:'domcontentloaded'});
     assert.match(await page.locator('meta[name="robots"]').getAttribute('content'),/noindex/);
     const link=page.locator('.recovery-card[aria-labelledby="recovery-'+lang+'"] a[href="'+href+'"]');
     assert.equal(await link.count(),1);await link.click();await page.waitForURL(origin+href);
     assert(await page.locator(hash+' form').isVisible());console.log('404 bilingual recovery '+lang+' '+width);
    }
    assert.equal(posts,0);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
