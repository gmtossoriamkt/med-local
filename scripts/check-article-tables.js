const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const table=/<table\b[\s\S]*?<\/table>/g;
const wrappers=/<div\b([^>]*\bstyle="overflow-x:auto"[^>]*)>\s*<table\b/g;
let count=0,pages=0,named=0;
for(const name of fs.readdirSync('blog')){
 const file=path.join('blog',name,'index.html');if(!fs.existsSync(file))continue;
 const source=fs.readFileSync(file,'utf8'),dist=fs.readFileSync(path.join('dist',file),'utf8');
 const sTables=source.match(table)||[],dTables=dist.match(table)||[];
 assert.deepEqual(dTables,sTables,file+' table content changed');
 const a=[...source.matchAll(wrappers)],b=[...dist.matchAll(wrappers)];
 assert.equal(a.length,b.length,file);assert.equal(sTables.length,a.length,file+' unhandled table wrapper');
 for(let i=0;i<a.length;i++){
  const old=a[i][1],next=b[i][1];
  assert.match(next,/class="[^"]*\barticle-table-scroll\b[^"]*"/,file);
  assert.match(next,/role="region"/,file);assert.match(next,/tabindex="0"/,file);
  assert.match(next,/aria-label(?:ledby)?="[^"]+"/,file);
  for(const attr of ['aria-label','aria-labelledby','role','tabindex']){
   const value=old.match(new RegExp('\\b'+attr+'="([^"]*)"'))?.[1];
   if(value!==undefined){assert.equal(next.match(new RegExp('\\b'+attr+'="([^"]*)"'))?.[1],value,file+' preserved '+attr);if(attr.startsWith('aria-'))named++;}
  }
 }
 if(a.length)pages++;count+=a.length;
}
assert(count>100);assert(named>0);
console.log('Article tables: '+count+' exact table contents, '+pages+' pages; all named focusable wrappers');
