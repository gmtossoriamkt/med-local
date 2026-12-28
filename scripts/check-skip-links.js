// All full pages in dist must have exactly one early, native skip link to
// their main landmark. Fragment/card pages remain unchanged.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let ru=0,en=0;
function walk(dir){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,e.name);
  if(e.isDirectory()){walk(file);continue;}
  if(!file.endsWith('.html'))continue;
  const h=fs.readFileSync(file,'utf8'),main=[...h.matchAll(/<main\b[^>]*>/g)];
  const links=[...h.matchAll(/<a class="skip-link" href="#([^"]+)">([^<]+)<\/a>/g)];
  if(!main.length){assert.equal(links.length,0,file);continue;}
  assert.equal(main.length,1,file);assert.equal(links.length,1,file);
  assert(/<body\b[^>]*>\s*<a class="skip-link"/.test(h),'Skip link must be first: '+file);
  const tag=main[0][0],id=(tag.match(/\sid="([^"]+)"/)||[])[1];
  assert.equal(links[0][1],id,file);assert(tag.includes('tabindex="-1"'),file);assert(tag.includes('data-skip-target'),file);
  assert.equal([...h.matchAll(new RegExp('\\sid="'+id+'"','g'))].length,1,file);
  const language=(h.match(/<html\b[^>]*\slang="([^"]+)"/i)||[])[1];
  if(language&&language.startsWith('en')){assert.equal(links[0][2],'Skip to main content',file);en++;}
  else{assert.equal(links[0][2],'Перейти к содержанию',file);ru++;}
 }
}
walk('dist');assert(ru>100&&en>5);
console.log('Skip links on all built full pages: '+ru+' RU, '+en+' EN.');
