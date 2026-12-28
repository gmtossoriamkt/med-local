// Add one native skip-to-content link before the repeated navigation on pages
// sharing the site menu. Keep existing main IDs/anchors and do not add JS.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = function enhanceSkipLinks(root) {
  let pages=0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name);
      if(entry.isDirectory()){walk(file);continue;}
      if(!entry.name.endsWith('.html')) continue;
      let source=fs.readFileSync(file,'utf8');
      if(!source.includes('id="mob-menu"')||!source.includes('id="burger"')) continue;
      assert(!source.includes('class="skip-link"'),'Duplicate skip link: '+file);
      assert(source.includes('href="/mob-menu.css"'),'Skip link needs the existing shared style: '+file);
      const mainTags=[...source.matchAll(/<main\b[^>]*>/g)];
      assert.equal(mainTags.length,1,'Expected one main region: '+file);
      const main=mainTags[0][0];
      const existing=(main.match(/\sid="([^"]+)"/)||[])[1];
      const id=existing||'main-content';
      assert(/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(id),'Unsafe main anchor: '+file);
      assert.equal([...source.matchAll(new RegExp('\\sid="'+id+'"','g'))].length,existing?1:0,'Conflicting main anchor: '+file);
      let tag=main.replace(/>$/,' data-skip-target'+(existing?'':' id="'+id+'"')+(/\stabindex=/.test(main)?'':' tabindex="-1"')+'>');
      source=source.replace(main,tag);
      const body=source.match(/<body\b[^>]*>/);
      assert(body,'Page body not found: '+file);
      const language=(source.match(/<html\b[^>]*\slang="([^"]+)"/i)||[])[1];
      assert(language,'Page language not found: '+file);
      const label=language.toLowerCase().startsWith('en')?'Skip to main content':'Перейти к содержанию';
      source=source.replace(body[0],body[0]+'\n<a class="skip-link" href="#'+id+'">'+label+'</a>');
      fs.writeFileSync(file,source);
      pages++;
    }
  }
  walk(root);
  assert(pages>0);
  console.log('build-dist: skip-to-main links: '+pages);
};
