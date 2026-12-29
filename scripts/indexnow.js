#!/usr/bin/env node
// IndexNow для Яндекса: сообщает о новых и изменённых страницах med-local.ru после деплоя (так же, как на probarium).
// Запуск: node scripts/indexnow.js --base <sha> --head <sha> [--dry]   — изменения между двумя коммитами
//         node scripts/indexnow.js --urls "https://med-local.ru/a/ https://med-local.ru/b/" [--dry]
//
// Что отправляется (режим --base/--head):
//   • новые адреса в sitemap.xml;
//   • все публичные страницы, чей HTML изменился между коммитами, — в том числе статьи, где добавлена
//     только обратная ссылка (lastmod при этом не меняется).
// Что не отправляется:
//   • удалённые файлы; 404.html, файл верификации Яндекса, фрагменты (путь с сегментом на «_», например blog/_cards/);
//   • служебное: папки с точкой и всё из .vercelignore (drafts/, scripts/ …);
//   • страницы с <meta name="robots" content="noindex…"> и адреса, закрытые в robots.txt (Disallow для User-agent: *);
//   • страницы, у которых изменились только шапка (<header>…</header>), формы заявки (<form class="frm"…>…</form>),
//     встроенные стили и скрипты шаблона (JSON-LD учитывается) или метки версий ассетов ?v=… — содержимое
//     для поисковика не поменялось.
// Ключ — файл <32 hex>.txt в корне сайта (содержимое = имя без .txt). Он публичный по протоколу.
// Код выхода 1 — ошибка аргументов, ключа или ответ Яндекса не 200/202 (запуск в Actions становится красным).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HOST = 'med-local.ru';
const ORIGIN = `https://${HOST}`;
const ENDPOINT = 'https://yandex.com/indexnow';
const MAX = 200; // за один запуск; лимит протокола — 10000

const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > -1 ? process.argv[i + 1] : null; };
const dry = process.argv.includes('--dry') || process.argv.includes('--dry-run');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const gitShow = (rev, file) => { try { return git('show', `${rev}:${file}`); } catch { return null; } };

// ---- что считается служебным ----
const ignore = new Set();
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8').split('\n')) {
    const s = line.trim();
    if (s && !s.startsWith('#')) ignore.add(s.replace(/\/$/, ''));
  }
} catch { /* нет файла — нечего исключать */ }

function robotsDisallow() {
  const out = []; let star = false;
  try {
    for (const raw of fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8').split('\n')) {
      const m = raw.replace(/#.*/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'user-agent') star = v === '*';
      else if (k === 'disallow' && star && v) out.push(v);
    }
  } catch { /* нет robots.txt */ }
  return out;
}
const DISALLOW = robotsDisallow();
const isNoindex = (h) => /<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(h || '');

// файл репозитория → публичный адрес или null (не публикуется / не индексируется)
function fileToUrl(rel, content) {
  rel = rel.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!rel.endsWith('.html')) return null;
  const parts = rel.split('/');
  if (parts.some(p => p.startsWith('.') || p.startsWith('_'))) return null;
  if (ignore.has(parts[0]) || ignore.has(rel)) return null;
  if (rel === '404.html' || /^yandex_[0-9a-f]+\.html$/.test(rel)) return null;
  const p = rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? '/' + rel.slice(0, -'index.html'.length) : '/' + rel;
  if (DISALLOW.some(d => p.startsWith(d))) return null;
  if (content != null && isNoindex(content)) return null;
  return ORIGIN + p;
}
// адрес → файл репозитория
const urlToFile = (u) => { const p = new URL(u).pathname; return p === '/' ? 'index.html' : p.endsWith('/') ? p.slice(1) + 'index.html' : p.slice(1); };

// содержимое для поисковика: без шапки, форм заявки, встроенных стилей и скриптов шаблона (JSON-LD остаётся) и меток ?v=
const normalize = (h) => h
  .replace(/<header\b[\s\S]*?<\/header>/g, '')
  .replace(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g, '')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '')
  .replace(/<form\b[^>]*class="frm"[^>]*>[\s\S]*?<\/form>/g, '<form-lead>')
  .replace(/(\.(?:css|js|png|jpe?g|webp|svg|ico))\?v=[0-9a-zA-Z._-]+/g, '$1')
  .replace(/\s+/g, ' ').trim();

const locs = (xml) => new Set([...(xml || '').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim()));

function fromCommits(base, head) {
  for (const r of [base, head]) { try { git('cat-file', '-e', r + '^{commit}'); } catch { console.error('IndexNow: коммит не найден: ' + r); process.exit(2); } }
  const urls = [], skipped = [];
  // 1) новые адреса в sitemap.xml
  const before = locs(gitShow(base, 'sitemap.xml')), after = locs(gitShow(head, 'sitemap.xml'));
  for (const loc of after) {
    if (before.has(loc)) continue;
    let ok = false; try { ok = new URL(loc).host === HOST; } catch { /* битый адрес */ }
    if (!ok) { skipped.push(`${loc} — чужой хост или неверный адрес`); continue; }
    const f = urlToFile(loc), now = gitShow(head, f);
    if (now != null && !fileToUrl(f, now)) { skipped.push(`${loc} — noindex, закрыт в robots.txt или служебный`); continue; }
    urls.push(loc);
  }
  // 2) страницы, чей HTML изменился
  const lines = git('diff', '--name-status', '--no-renames', base, head).trim().split('\n').filter(Boolean);
  for (const line of lines) {
    const [st, file] = line.split('\t');
    if (!file || !file.endsWith('.html')) continue;
    if (st === 'D') { skipped.push(`${file} — удалён`); continue; }
    const now = gitShow(head, file);
    const url = fileToUrl(file, now);
    if (!url) { skipped.push(`${file} — служебный, фрагмент, noindex или закрыт в robots.txt`); continue; }
    if (st === 'M') {
      const old = gitShow(base, file);
      if (old != null && normalize(old) === normalize(now)) { skipped.push(`${file} — изменились только шапка, форма заявки, стили/скрипты шаблона или ?v=`); continue; }
    }
    urls.push(url);
  }
  return { urls, skipped };
}

function fromList(list) {
  const urls = [], skipped = [];
  for (const u of list) {
    let ok = false; try { ok = new URL(u).host === HOST; } catch { /* битый адрес */ }
    if (!ok) { skipped.push(`${u} — чужой хост или неверный адрес`); continue; }
    const f = urlToFile(u), abs = path.join(ROOT, f);
    if (fs.existsSync(abs) && !fileToUrl(f, fs.readFileSync(abs, 'utf8'))) { skipped.push(`${u} — noindex, закрыт в robots.txt или служебный`); continue; }
    urls.push(u);
  }
  return { urls, skipped };
}

let set;
if (arg('urls')) set = fromList(arg('urls').split(/\s+/).filter(Boolean));
else if (arg('base')) set = fromCommits(arg('base'), arg('head') || 'HEAD');
else { console.error('Нужен --base <sha> [--head <sha>] или --urls "…"'); process.exit(2); }

for (const s of set.skipped) console.log('IndexNow: пропущено: ' + s);
let urls = [...new Set(set.urls)];
if (!urls.length) { console.log('IndexNow: новых и обновлённых страниц нет — отправлять нечего'); process.exit(0); }
if (urls.length > MAX) { console.log(`IndexNow: ${urls.length} адресов, отправляю первые ${MAX}`); urls = urls.slice(0, MAX); }
console.log(`IndexNow: ${urls.length} адр.:\n` + urls.map(u => '  ' + u).join('\n'));
if (dry) { console.log('--dry: запрос не отправлен'); process.exit(0); }

const keyFile = fs.readdirSync(ROOT).find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error('IndexNow: в корне нет файла ключа <32 hex>.txt'); process.exit(1); }
const key = keyFile.replace(/\.txt$/, '');
if (fs.readFileSync(path.join(ROOT, keyFile), 'utf8').trim() !== key) { console.error('IndexNow: содержимое файла ключа не совпадает с его именем'); process.exit(1); }

(async () => {
  const body = { host: HOST, key, keyLocation: `${ORIGIN}/${keyFile}`, urlList: urls };
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  const t = await r.text();
  console.log(`IndexNow: ответ ${r.status} ${t.slice(0, 300)}`);
  // 200 — принято, 202 — принято, ключ проверяется позже
  if (r.status !== 200 && r.status !== 202) process.exit(1);
})().catch(e => { console.error('IndexNow: ' + e.message); process.exit(1); });
