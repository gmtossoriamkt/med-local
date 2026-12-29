#!/usr/bin/env node
// Сборка dist/ для хостинга (Timeweb App Platform): копирует сайт без служебных файлов.
// Запуск: node scripts/build-dist.js   → папка публикации dist
// Исключения берутся из .vercelignore (единый список), плюс всегда: .git*, .claude, node_modules, vercel.json, dist, *.md, *.bak, *.sh.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

const ALWAYS_SKIP = new Set(['dist', 'node_modules', 'vercel.json', 'package.json', 'package-lock.json']);
const SKIP_EXT = /\.(md|bak|sh|log|tmp)$/i;

// .vercelignore: по одной записи в строке; «dir/» — папка, остальное — файл верхнего уровня
const ignore = new Set();
const ign = path.join(ROOT, '.vercelignore');
if (fs.existsSync(ign)) {
  for (const line of fs.readFileSync(ign, 'utf8').split(/\r?\n/)) {
    const s = line.trim();
    if (s && !s.startsWith('#')) ignore.add(s.replace(/\/$/, ''));
  }
}

function skip(rel, name) {
  if (name.startsWith('.')) return true; // .git, .githooks, .claude, .github и т. п.
  if (ALWAYS_SKIP.has(name) && !rel.includes(path.sep)) return true;
  if (ignore.has(rel.split(path.sep).join('/'))) return true;
  if (SKIP_EXT.test(name)) return true;
  return false;
}

let files = 0, bytes = 0;
function copy(dir, rel) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? path.join(rel, ent.name) : ent.name;
    if (skip(r, ent.name)) continue;
    const from = path.join(dir, ent.name);
    const to = path.join(OUT, r);
    if (ent.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copy(from, r);
    } else if (ent.isFile()) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      files++; bytes += fs.statSync(from).size;
    }
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
copy(ROOT, '');

// Link the existing form labels and enable a phone keypad on mobile.
require('./lead-form-dist.js')(OUT);
// Общий клавиатурный интерфейс меню для всех выпущенных страниц и очереди.
let accessibleMenus = 0;
(function addMenuScript(dir) {
  for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, ent.name);
    if (ent.isDirectory()) addMenuScript(file);
    else if (ent.isFile() && ent.name.endsWith('.html')) {
      const html = fs.readFileSync(file, 'utf8');
      if (!html.includes('id="mob-menu"') || !html.includes('id="burger"')) continue;
      if (!html.includes('src="/menu-a11y.js"')) {
        if (!html.includes('</body>')) throw Error('Нет закрывающего body: ' + file);
        fs.writeFileSync(file, html.replace('</body>', '<script defer src="/menu-a11y.js"></script>\n</body>'));
      }
      accessibleMenus++;
    }
  }
})(OUT);
console.log('build-dist: доступных меню: ' + accessibleMenus);
require('./skip-link-dist.js')(OUT);


// Сохраняем проверяемое направление или статью и при входе через постоянную
// кнопку в шапке/меню, а не только при клике на CTA внутри основного текста.
// Источник фиксирован в ссылке; существующий lead-form.js валидирует его.
let headerLeads = 0;
function contextualHeader(html, source) {
  if (source.length > 100 || !/^\/[a-z0-9_/-]+\/$/.test(source)) throw Error('Недопустимый источник заявки: ' + source);
  const target = '/?from=' + source + '#lead';
  return html
    .replace(/<a class="btn pri" href="\/#lead">Оценить проект<\/a>/, () => {
      headerLeads++;
      return '<a class="btn pri" href="' + target + '" referrerpolicy="same-origin">Оценить проект</a>';
    })
    .replace(/<a href="\/#lead" class="btn pri" onclick="toggleMenu\(\)">Оценить проект<\/a>/, () => {
      headerLeads++;
      return '<a href="' + target + '" class="btn pri" referrerpolicy="same-origin" onclick="toggleMenu()">Оценить проект</a>';
    });
}
for (const route of ['localization', 'development', 'reverse', 'production', 'podtverzhdenie-proizvodstva', 'analytics']) {
  const file = path.join(OUT, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const updated = contextualHeader(html, '/' + route + '/');
  if (updated !== html) fs.writeFileSync(file, updated);
}

// Не заставляем читателя открывать почтовый клиент: в блоках с mailto
// добавляем прямую ссылку на защищённую форму, сохраняя e-mail с темой.
// Преобразование выполняется только в dist после выпуска очереди, поэтому
// охватывает как архивные, так и новые статьи без изменения текста/дат.
let articleLeads = 0;
let articleDateSeparators = 0;
let articleTableRegions = 0;
for (const ent of fs.readdirSync(path.join(OUT, 'blog'), { withFileTypes: true })) {
  if (!ent.isDirectory() || !/^[a-z0-9_-]+$/.test(ent.name)) continue;
  const file = path.join(OUT, 'blog', ent.name, 'index.html');
  if (!fs.existsSync(file)) continue;
  const original = fs.readFileSync(file, 'utf8');
  const source = '/blog/' + ent.name + '/';
  const block = /<div class="article-cta">[\s\S]*?<\/div>/g;
  const mail = /<a class="btn pri" href="(mailto:info@med-local\.ru\?subject=[^"]+)">([^<]+)<\/a>/g;
  const result = contextualHeader(original, source).replace(block, html => {
    if (/href="[^"]*#lead"/.test(html)) return html;
    return html.replace(mail, (_, href) => {
      if (source.length > 100) throw Error('Слишком длинный источник заявки: ' + source);
      articleLeads++;
      return '<span style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">' +
        '<a class="btn pri" data-article-lead href="/?from=' + source + '#lead" referrerpolicy="same-origin">Оставить заявку</a>' +
        '<a href="' + href + '" style="color:#fff;font-size:14px;text-decoration:underline">Написать на e-mail</a></span>';
    });
  });
  // Only the standalone publication-date separator in the article header.
  // The author text and any subsequent updated-date separator remain unchanged.
  const withDateClass = result.replace(/(<h1\b[^>]*>[\s\S]*?<\/h1>\s*<div\b[^>]*>\s*<span\b[^>]*>[^<]*<\/span>\s*)<span>\s*·\s*<\/span>(\s*<time\b[^>]*>\s*Опубликовано:)/, (_, before, after) => {
    articleDateSeparators++;
    return before + '<span class="article-publication-separator">·</span>' + after;
  });
  // The wrapper is the single scrollable region; keep every table cell and
  // existing author-supplied accessible label intact.
  let tableNumber = 0;
  const withTableRegions = withDateClass.replace(/<div\b([^>]*\bstyle="overflow-x:auto"[^>]*)>(\s*<table\b)/g, (_, attrs, table) => {
    tableNumber++;
    articleTableRegions++;
    if (!/\bclass=/.test(attrs)) attrs += ' class="article-table-scroll"';
    else attrs = attrs.replace(/\bclass="([^"]*)"/, (_, classes) => 'class="' + classes + ' article-table-scroll"');
    if (!/\brole=/.test(attrs)) attrs += ' role="region"';
    if (!/\baria-label=/.test(attrs) && !/\baria-labelledby=/.test(attrs)) attrs += ' aria-label="Таблица ' + tableNumber + ' — горизонтальная прокрутка при необходимости"';
    if (!/\btabindex=/.test(attrs)) attrs += ' tabindex="0"';
    return '<div' + attrs + '>' + table;
  });
  if (withTableRegions !== original) fs.writeFileSync(file, withTableRegions);
}
console.log('build-dist: добавлено переходов к форме из статей: ' + articleLeads);
console.log('build-dist: отмечено разделителей даты публикации: ' + articleDateSeparators);
console.log('build-dist: доступных областей таблиц: ' + articleTableRegions);
console.log('build-dist: контекстных ссылок шапки и меню: ' + headerLeads);

// Обязательные файлы: без них деплой не должен считаться успешным
const need = ['index.html', '404.html', 'sitemap.xml', 'robots.txt', 'video.mp4'];
const miss = need.filter(f => !fs.existsSync(path.join(OUT, f)));
if (miss.length) { console.error('build-dist: в dist нет обязательных файлов: ' + miss.join(', ')); process.exit(1); }

// Служебное в dist попасть не должно
const bad = [];
(function walk(d) {
  for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, ent.name);
    const rel = path.relative(OUT, p).split(path.sep).join('/');
    if (/^(scripts|drafts|\.git|\.claude)/.test(rel) || /(^|\/)(CLAUDE|README)\.md$/.test(rel)) bad.push(rel);
    if (ent.isDirectory()) walk(p);
  }
})(OUT);
if (bad.length) { console.error('build-dist: в dist попало служебное: ' + bad.join(', ')); process.exit(1); }

console.log('build-dist: файлов ' + files + ', ' + (bytes / 1048576).toFixed(1) + ' МБ → dist/');
