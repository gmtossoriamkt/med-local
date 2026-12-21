// Run in a fresh checkout. The clock is Moscow time, even on UTC runners.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
process.chdir(root);
const dir = 'drafts/queue';
const now = new Date(Date.now() + 3 * 3600000).toISOString();
const all = process.argv.includes('--preview-all');
const previous = all ? null : fs.readFileSync(process.argv[2],'utf8');
const history = all ? {} : JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const items = require('./queue-calendar')(fs.readdirSync(dir), now, previous, history);
if (!all) fs.writeFileSync(process.argv[3],JSON.stringify(Object.fromEntries(items.map(i=>[i.slug,i.date]))));
const result = [];
for (const {file,date,slug} of items) {
  const md = dir+'/'+file;
  const [title,desc,kicker,...body] = fs.readFileSync(md,'utf8').split(/\r?\n/);
  // Historic queue articles are regenerated at each deployment; keep their visible
  // update date and sitemap in sync without moving the initial publication date.
  let updated;
  if (body[3]?.startsWith('<!-- updated:')) {
    const match = /^<!-- updated: (\d{4}-\d{2}-\d{2}) -->$/.exec(body.splice(3,1)[0]);
    if (!match || new Date(match[1]).toISOString().slice(0,10) !== match[1] || match[1] > now.slice(0,10))
      throw Error('Invalid update date: '+md);
    if (match[1] > date) updated = match[1];
  }
  const url = '/blog/'+slug+'/';
  if (fs.existsSync('blog/'+slug)) throw Error('Already published: '+slug);
  const dateRu = new Date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).replace(/\sг\.$/,'');
  const config = {slug,title,desc,kicker,crumb:title,date,dateRu,updated,faqCount:2,editorial:true,
    releaseTime:require('./queue-calendar').releaseTime(slug),
    template:'blog/zakupki-opk-pp1875/index.html',md:dir+'/current.tmp',
    mailSubject:encodeURIComponent(title),mailButton:'Обсудить проект',
    related:[['/development/','Разработка медицинских изделий'],['/localization/','Оценка локализации'],['/production/','Подготовка производства']]};
  fs.writeFileSync(config.md,body.join('\n'));
  fs.writeFileSync(dir+'/config.tmp',JSON.stringify(config));
  function run(...args) { execFileSync(process.execPath,args,{stdio:'inherit'}); }
  run('scripts/mk-article.js',dir+'/config.tmp');
  run('scripts/add-blog-card.js','--slug',slug,'--title',title,'--desc',desc,'--date',date,'--label',kicker,'--tags','engineering');
  if (updated) {
    const file = 'sitemap.xml';
    const sm = fs.readFileSync(file,'utf8');
    const entry = new RegExp('(<loc>https://med-local[.]ru'+url+'</loc>(?:(?!</url>)[\\s\\S])*?<lastmod>)'+date+'(</lastmod>)');
    if (!entry.test(sm)) throw Error('Cannot update sitemap date: '+slug);
    fs.writeFileSync(file,sm.replace(entry,'$1'+updated+'$2'));
  }
  result.push('https://med-local.ru'+url);
}
if (process.env.GITHUB_OUTPUT && !all) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'latest='+(result.at(-1)||'')+'\n');
}
