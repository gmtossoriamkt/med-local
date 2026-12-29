// Общая логика списка карточек блога (используется add-blog-card.js и check-site.js).
//
// Как устроено хранение карточек:
//   blog/index.html          — первые FIRST карточек (самые новые) прямо в HTML внутри #blog-grid;
//                              атрибуты контейнера data-total (всего карточек) и data-chunks (сколько файлов-«порций»);
//   blog/_cards/1.html …     — остальные карточки порциями по CHUNK штук (чистый HTML-фрагмент, одна карточка на строку);
//                              браузер подгружает их кнопкой «Показать ещё» или при выборе рубрики;
//   блок для пользователей без JS — между маркерами blog-archive:start/end в index.html: <noscript> со ссылками на
//                              файлы порций (обычные HTML-страницы со ссылками на статьи).
//
// Зачем: вес HTML /blog по сети не должен приближаться к ~14–20 КБ (см. CLAUDE.md).

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FIRST = 12;   // карточек в первом HTML-ответе (каждая добавляет ~0,16 КБ к весу по сети)
const CHUNK = 26;   // карточек в одной подгружаемой порции
const INDEX = 'blog/index.html';
const ARCHIVE = 'blog-archive/index.html';
const CARDS_DIR = 'blog/_cards';
const ARCH_START = '<!-- blog-archive:start -->';
const ARCH_END = '<!-- blog-archive:end -->';
const GRID_OPEN = /<div class="grid g3" id="blog-grid"[^>]*>\n/;
const IS_CARD = l => l.includes('<a class="card"');
// первая строка каждой порции: файл открывается и по прямой ссылке (/blog/_cards/N.html), а на статическом хостинге
// заголовок X-Robots-Tag для этих путей задать нельзя — noindex держим в самом файле; загрузчик в blog/index.html эту строку отбрасывает
const CHUNK_META = '<meta name="robots" content="noindex, follow">';

function readDoc(rel) {
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return { crlf: raw.includes('\r\n'), text: raw.replace(/\r\n/g, '\n') };
}
function writeDoc(rel, doc) {
  const full = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, doc.crlf ? doc.text.replace(/\n/g, '\r\n') : doc.text);
}

const slugOf = card => (card.match(/href="\/blog\/([^"\/]+)\/?"/) || [])[1];
const titleHtmlOf = card => (card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '';
const dateTextOf = card => {
  const m = card.match(/<span style="font-size:12px;color:var\(--muted\)">([^<]*)<\/span><span style="font-size:13px/);
  return m ? m[1] : null;
};

// границы списка карточек внутри #blog-grid: [start, end) в массиве строк, где start — первая строка после открывающего тега
function gridRegion(lines, openLineIdx) {
  let end = openLineIdx + 1;
  while (end < lines.length && (IS_CARD(lines[end]) || !lines[end].trim())) end++;
  return [openLineIdx + 1, end];
}

function chunkFiles() {
  const files = [];
  for (let i = 1; fs.existsSync(path.join(ROOT, CARDS_DIR, i + '.html')); i++) files.push(CARDS_DIR + '/' + i + '.html');
  return files;
}

// все карточки по порядку: сначала из index.html, затем из порций; каждая — строка без отступа
function readAllCards() {
  const idx = readDoc(INDEX);
  const lines = idx.text.split('\n');
  const open = lines.findIndex(l => GRID_OPEN.test(l + '\n'));
  if (open < 0) throw new Error('в ' + INDEX + ' не найден контейнер #blog-grid');
  const [s, e] = gridRegion(lines, open);
  const cards = lines.slice(s, e).filter(IS_CARD).map(l => l.trim());
  for (const f of chunkFiles()) {
    cards.push(...readDoc(f).text.split('\n').filter(IS_CARD).map(l => l.trim()));
  }
  return cards;
}


// Отдельный компактный указатель для читателей и роботов: обычные ссылки без JS.
// Источник только опубликованные карточки; очередные материалы попадают сюда при публикации.
function archiveHtml(cards) {
  const entries = cards.map(card => {
    const slug = slugOf(card), title = titleHtmlOf(card), date = dateTextOf(card);
    if (!slug || !title || !date) throw new Error('Неполная карточка для архива: ' + slug);
    return '    <li><a href="/blog/' + slug + '/">' + title + '</a><span class="date">' + date + '</span></li>';
  }).join('\n');
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Архив статей о локализации и разработке медицинских изделий</title>
<meta name="description" content="Все опубликованные материалы Инженерного центра: локализация, ПП 719, ГИСП, производство, регистрация медизделий и госзакупки.">
<link rel="canonical" href="https://med-local.ru/blog-archive/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.55 system-ui,sans-serif;color:#19212e;background:#f4f6f8}
header,footer{background:#fff;border-bottom:1px solid #d8e0e6}.wrap{max-width:980px;margin:auto;padding:20px 18px}
header img{max-width:200px;height:auto;display:block}nav{margin-top:12px;display:flex;flex-wrap:wrap;gap:16px}
a{color:#155e75;text-decoration:underline;text-underline-offset:3px}a:focus-visible{outline:3px solid #155e75;outline-offset:3px}
h1{font-size:clamp(27px,5vw,45px);line-height:1.18;margin:20px 0 12px}p{max-width:720px}
ol{background:white;padding:12px 24px 12px 46px;border:1px solid #d8e0e6;border-radius:12px;margin:24px 0}
li{padding:12px 0;border-bottom:1px solid #e4e8ed;overflow-wrap:anywhere}li:last-child{border:0}.date{display:block;font-size:13px;color:#526174;margin-top:4px}
.cta{display:inline-block;background:#ff693c;color:#19212e;padding:12px 20px;font-weight:700;border-radius:9px}
.archive-search{max-width:720px;background:#fff;border:1px solid #d8e0e6;border-radius:12px;padding:16px;margin:20px 0}
.archive-search label{display:block;font-weight:700;margin-bottom:8px}
.archive-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px}
.archive-search input,.archive-search button{font:inherit;border:1px solid #9caab6;border-radius:8px;min-height:44px;padding:8px 12px}
.archive-search input{width:100%;min-width:0;background:#fff;color:#19212e}
.archive-search button{background:#eaf2f6;color:#155e75;font-weight:700;cursor:pointer}
.archive-search :is(input,button):focus-visible{outline:3px solid #155e75;outline-offset:3px}
.archive-search p{font-size:14px;color:#526174;margin:10px 0 0}
#archive-empty{background:#fff;border:1px solid #d8e0e6;border-radius:12px;padding:16px;margin:24px 0}
@media(max-width:420px){.archive-search-row{grid-template-columns:1fr}}
[hidden]{display:none!important}
.skip-link{position:fixed;top:-100vh;left:8px;z-index:1000;max-width:calc(100vw - 16px);padding:10px 14px;background:#fff;color:#19212e;border:2px solid #155e75;border-radius:8px;font-weight:700}
.skip-link:focus{top:8px;outline:3px solid #155e75;outline-offset:3px}
main[data-skip-target]{scroll-margin-top:16px}
</style>
</head>
<body>
<a class="skip-link" href="#main-content">Перейти к содержанию</a>
<header><div class="wrap"><a href="/"><img src="/logo-full.svg" alt="Инженерный центр" width="200" height="48"></a>
<nav aria-label="Навигация"><a href="/">Главная</a><a href="/blog/">База знаний</a><a href="/contacts/">Контакты</a></nav></div></header>
<main class="wrap" id="main-content" tabindex="-1" data-skip-target>
<h1>Архив всех статей Инженерного центра</h1>
<p>Материалы по локализации, регистрации и разработке медицинских изделий, подтверждению производства и закупкам. Статьи расположены от новых к ранним. Для просмотра по рубрикам вернитесь в <a href="/blog/">базу знаний</a>.</p>
<p>Опубликовано материалов: ${cards.length}.</p>
<div class="archive-search" role="search" aria-label="Поиск в архиве" id="archive-search" hidden>
  <label for="archive-query">Найти статью в архиве</label>
  <div class="archive-search-row">
    <input type="search" id="archive-query" aria-controls="archive-list" aria-describedby="archive-search-help" placeholder="Например: ПП 719, регистрация" autocomplete="off">
    <button type="button" id="archive-clear">Сбросить</button>
  </div>
  <p id="archive-search-help">Поиск по заголовкам и датам публикации. Запрос обрабатывается только в вашем браузере.</p>
  <p id="archive-status" role="status" aria-atomic="true"></p>
</div>
<p id="archive-empty" hidden>По этому запросу ничего не найдено. Измените слова или сбросьте поиск.</p>
<ol id="archive-list">
${entries}
</ol>
<p>Нужна помощь с вашим проектом? <a class="cta" href="/?from=/blog-archive/#lead">Обсудить задачу</a></p>
</main>
<footer><div class="wrap"><a href="/contacts/">Контакты Инженерного центра</a> · <a href="/privacy/">Политика конфиденциальности</a></div></footer>
<script src="/archive-search.js" defer></script>
</body>
</html>
`;
}

function archiveBlock(older, nChunks) {
  if (!older.length) return '';
  const links = [];
  for (let i = 1; i <= nChunks; i++) links.push('<a href="/' + CARDS_DIR + '/' + i + '.html">часть ' + (i + 1) + '</a>');
  return '<p class="more-status"><a href="/blog-archive/">Все статьи: полный указатель</a></p>\n<noscript><p class="more-status">Остальные статьи (' + older.length + '): ' + links.join(' · ') + '</p></noscript>';
}

// записывает карточки: первые FIRST — в index.html, остальные — в blog/_cards/N.html; обновляет data-*, архив-список
function writeAllCards(cards) {
  const first = cards.slice(0, FIRST);
  const older = cards.slice(FIRST);
  const chunks = [];
  for (let i = 0; i < older.length; i += CHUNK) chunks.push(older.slice(i, i + CHUNK));

  const idx = readDoc(INDEX);
  const lines = idx.text.split('\n');
  const open = lines.findIndex(l => GRID_OPEN.test(l + '\n'));
  if (open < 0) throw new Error('в ' + INDEX + ' не найден контейнер #blog-grid');
  lines[open] = lines[open].replace(/<div class="grid g3" id="blog-grid"[^>]*>/, '<div class="grid g3" id="blog-grid" data-total="' + cards.length + '" data-chunks="' + chunks.length + '">');
  const [s, e] = gridRegion(lines, open);
  lines.splice(s, e - s, ...first.map(c => '    ' + c));

  // блок архива: заменить между маркерами или вставить сразу после закрывающей строки сетки
  let text = lines.join('\n');
  const block = archiveBlock(older, chunks.length);
  const withMarkers = '  ' + ARCH_START + '\n' + (block ? '  ' + block.replace(/\n/g, '\n  ') + '\n' : '') + '  ' + ARCH_END;
  const re = new RegExp('[ ]*' + ARCH_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?' + ARCH_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (re.test(text)) text = text.replace(re, () => withMarkers);
  else {
    const L = text.split('\n');
    const o = L.findIndex(l => GRID_OPEN.test(l + '\n'));
    const [, end] = gridRegion(L, o);           // end — строка закрывающего </div> сетки
    L.splice(end + 1, 0, withMarkers);
    text = L.join('\n');
  }
  idx.text = text;
  writeDoc(INDEX, idx);

  // порции
  const had = chunkFiles();
  chunks.forEach((c, i) => {
    const rel = CARDS_DIR + '/' + (i + 1) + '.html';
    writeDoc(rel, { crlf: false, text: CHUNK_META + '\n' + c.join('\n') + '\n' });
  });
  for (let i = chunks.length; i < had.length; i++) fs.unlinkSync(path.join(ROOT, had[i]));
  writeDoc(ARCHIVE, { crlf: false, text: archiveHtml(cards) });
  return { total: cards.length, first: first.length, chunks: chunks.length, older: older.length };
}

module.exports = { FIRST, CHUNK, INDEX, ARCHIVE, archiveHtml, CARDS_DIR, ARCH_START, ARCH_END, readDoc, writeDoc, slugOf, titleHtmlOf, dateTextOf, readAllCards, writeAllCards, chunkFiles };
