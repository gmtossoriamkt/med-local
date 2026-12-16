const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = 'https://med-local.ru';
const urls = fs.readFileSync(process.argv[2],'utf8').trim().split(/\s+/).filter(Boolean);
async function run() {
  if (!urls.length) return;
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const url of urls) {
      assert.match(url,/^https:\/\/med-local\.ru\/blog\/[a-z0-9-]+\/$/);
      const slug = url.split('/')[4];
      const file = fs.readdirSync('drafts/queue').find(f => f.slice(11)===slug+'.md');
      const title = fs.readFileSync('drafts/queue/'+file,'utf8').split(/\r?\n/)[3].slice(2);
      for (const width of [390,1366]) {
        const page = await browser.newPage({viewport:{width,height:850}});
        await page.route('**/*', route => {
          const target = new URL(route.request().url());
          if (target.origin !== base) return route.abort();
          if (!process.argv.includes('--preview')) return route.continue();
          if (!/^\/[a-z0-9_./-]+$/i.test(target.pathname) || target.pathname.includes('..')) return route.abort();
          const path = 'dist'+target.pathname+(target.pathname.endsWith('/')?'index.html':'');
          return fs.existsSync(path) ? route.fulfill({path}) : route.abort();
        });
        const res = await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
        assert.equal(res.status(),200);
        assert.equal(page.url(),url);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url);
        await page.locator('h1').waitFor({state:'visible',timeout:8000});
        assert.equal((await page.locator('h1').innerText()).trim(),title);
        assert.ok(await page.locator('.article-body p').first().isVisible());
        assert.ok(await page.locator('.faq-item').first().isVisible());
        assert.ok(await page.evaluate(async () => {
          await document.fonts.ready;
          return document.documentElement.scrollWidth <= innerWidth+2 &&
            [...document.styleSheets].some(s => s.href?.endsWith('/mob-menu.css') && s.cssRules.length);
        }), 'Проверьте ширину страницы и стили меню '+width);
        await page.close();
        console.log('OK',url,width);
      }
    }
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
