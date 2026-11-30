#!/usr/bin/env node
// IndexNow для Яндекса: сообщает о новых и обновлённых страницах сайта.
// Какие страницы: из sitemap.xml между двумя коммитами — новые <loc> и те, у кого изменился <lastmod>.
// Запуск: node scripts/indexnow.js --base <sha> --head <sha> [--dry]
//         node scripts/indexnow.js --urls "https://med-local.ru/a/ https://med-local.ru/b/" [--dry]
// Ключ — файл <32 hex>.txt в корне сайта (содержимое = имя без .txt). Он публичный по протоколу.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOST = 'med-local.ru';
const ENDPOINT = 'https://yandex.com/indexnow';
const MAX = 200; // за один запуск; лимит протокола — 10000

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const dry = process.argv.includes('--dry');

function parseSitemap(xml) {
  const m = new Map();
  for (const b of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = (b[1].match(/<loc>([^<]+)<\/loc>/) || [])[1];
    const lm = (b[1].match(/<lastmod>([^<]+)<\/lastmod>/) || [])[1] || '';
    if (loc) m.set(loc.trim(), lm.trim());
  }
  return m;
}
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

let urls;
if (arg('urls')) {
  urls = arg('urls').split(/\s+/).filter(Boolean);
} else {
  const base = arg('base'), head = arg('head') || 'HEAD';
  if (!base) { console.error('Нужен --base <sha> или --urls'); process.exit(2); }
  const before = parseSitemap(git('show', `${base}:sitemap.xml`));
  const after = parseSitemap(git('show', `${head}:sitemap.xml`));
  urls = [];
  let newBlog = false;
  for (const [loc, lm] of after) {
    if (!before.has(loc)) { urls.push(loc); if (loc.includes('/blog/')) newBlog = true; }
    else if (before.get(loc) !== lm) urls.push(loc);
  }
  if (newBlog) urls.push(`https://${HOST}/blog/`);
  urls = [...new Set(urls)];
}

urls = urls.filter(u => { try { return new URL(u).host === HOST; } catch { return false; } });
if (!urls.length) { console.log('IndexNow: новых и обновлённых страниц нет — отправлять нечего'); process.exit(0); }
if (urls.length > MAX) { console.log(`IndexNow: ${urls.length} адресов, отправляю первые ${MAX}`); urls = urls.slice(0, MAX); }

const keyFile = fs.readdirSync(ROOT).find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error('IndexNow: в корне нет файла ключа <32 hex>.txt'); process.exit(1); }
const key = keyFile.replace(/\.txt$/, '');
if (fs.readFileSync(path.join(ROOT, keyFile), 'utf8').trim() !== key) { console.error('IndexNow: содержимое файла ключа не совпадает с его именем'); process.exit(1); }

const body = { host: HOST, key, keyLocation: `https://${HOST}/${keyFile}`, urlList: urls };
console.log(`IndexNow: ${urls.length} адр.:\n` + urls.map(u => '  ' + u).join('\n'));
if (dry) { console.log('--dry: запрос не отправлен'); process.exit(0); }

(async () => {
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  const t = await r.text();
  console.log(`IndexNow: ответ ${r.status} ${t.slice(0, 300)}`);
  // 200 — принято, 202 — принято, ключ проверяется позже
  if (r.status !== 200 && r.status !== 202) process.exit(1);
})().catch(e => { console.error('IndexNow: ' + e.message); process.exit(1); });
