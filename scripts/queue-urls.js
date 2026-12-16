const fs = require('node:fs');
const before = fs.readFileSync(process.argv[2],'utf8');
const current = fs.readFileSync('sitemap.xml','utf8');
for (const file of fs.readdirSync('drafts/queue')) {
  if (!file.endsWith('.md')) continue;
  const url = 'https://med-local.ru/blog/'+file.slice(11,-3)+'/';
  if (current.includes('<loc>'+url+'</loc>') && !before.includes('<loc>'+url+'</loc>')) console.log(url);
}
