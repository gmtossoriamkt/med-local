const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dateDot = /<span>\s*·\s*<\/span>\s*<time\b[^>]*>\s*Опубликовано:/g;
const markedDot = /<span class="article-publication-separator">·<\/span>\s*<time\b[^>]*>\s*Опубликовано:/g;
const metadata = /<h1\b[^>]*>[\s\S]*?<\/h1>\s*<div\b[^>]*>[\s\S]*?<\/div>/;
let pages=0, expected=0;
for (const name of fs.readdirSync('blog')) {
  const file=path.join('blog',name,'index.html');
  if (!fs.existsSync(file)) continue;
  const source=fs.readFileSync(file,'utf8'), built=fs.readFileSync(path.join('dist',file),'utf8');
  const s=source.match(metadata)?.[0], b=built.match(metadata)?.[0];
  assert.equal(Boolean(b),Boolean(s),file);
  if (!s) continue;
  const dots=[...s.matchAll(dateDot)].length;
  assert.equal([...built.matchAll(markedDot)].length,dots,file);
  assert.equal([...built.matchAll(/class="article-publication-separator"/g)].length,dots,file);
  assert.equal(b.replace(/<span class="article-publication-separator">·<\/span>/g,'<span>·</span>'),s,file+' header differs beyond separator class');
  if(dots) assert(built.includes('href="/mob-menu.css"'),file);
  pages++;expected+=dots;
}
assert(expected>0);
assert.match(fs.readFileSync('dist/mob-menu.css','utf8'),/@media\(max-width:767px\)\{\.article-publication-separator\{display:none!important\}\}/);
console.log('Article metadata: '+pages+' pages; '+expected+' publication separators; all header text/dates preserved');
