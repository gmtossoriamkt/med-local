// Run in a fresh checkout. The clock is Moscow time, even on UTC runners.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
process.chdir(root);
const dir = 'drafts/queue';
const now = new Date(Date.now() + 3 * 3600000).toISOString();
const all = process.argv.includes('--preview-all');
const items = fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort();
const dates = new Set(), slugs = new Set();
const result = [];
for (const file of items) {
  const [,date,slug] = /^(\d{4}-\d\d-\d\d)-([a-z0-9-]+)\.md$/.exec(file) || [];
  if (!date || !slug || dates.has(date) || slugs.has(slug) ||
      ![1,2,3,4,5].includes(new Date(date).getUTCDay()) || new Date(date).toISOString().slice(0,10)!==date)
    throw Error('Invalid or duplicate date/slug: '+file);
  dates.add(date);
  slugs.add(slug);
  if (!all && now < date+'T08:00') continue;
  const md = dir+'/'+file;
  const [title,desc,kicker] = fs.readFileSync(md,'utf8').split(/\r?\n/);
  const url = '/blog/'+slug+'/';
  if (fs.existsSync('blog/'+slug)) throw Error('Already published: '+slug);
  const dateRu = new Date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).replace(/\sг\.$/,'');
  const config = {slug,title,desc,kicker,crumb:title,date,dateRu,faqCount:2,editorial:true,
    template:'blog/zakupki-opk-pp1875/index.html',md:dir+'/current.tmp',
    mailSubject:encodeURIComponent(title),mailButton:'Обсудить проект',
    related:[['/development/','Разработка медицинских изделий'],['/localization/','Оценка локализации'],['/production/','Подготовка производства']]};
  fs.writeFileSync(config.md,fs.readFileSync(md,'utf8').split(/\r?\n/).slice(3).join('\n'));
  fs.writeFileSync(dir+'/config.tmp',JSON.stringify(config));
  function run(...args) { execFileSync(process.execPath,args,{stdio:'inherit'}); }
  run('scripts/mk-article.js',dir+'/config.tmp');
  run('scripts/add-blog-card.js','--slug',slug,'--title',title,'--desc',desc,'--date',date,'--label',kicker,'--tags','engineering');
  result.push('https://med-local.ru'+url);
}
if (process.env.GITHUB_OUTPUT && !all) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'latest='+(result.at(-1)||'')+'\n');
}
