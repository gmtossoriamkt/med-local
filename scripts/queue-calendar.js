const base = 'https://med-local.ru/blog/';

const releaseTime = slug => slug === 'pechat-implanta-versii' ? '06:42' : '08:00';

function calendar(files, now, previous, history = {}) {
  const today = now.slice(0,10);
  const dates = new Set(), slugs = new Set();
  const entries = files.filter(f => f.endsWith('.md')).sort().map(file => {
    const [,date,slug] = /^(\d{4}-\d\d-\d\d)-([a-z0-9-]+)\.md$/.exec(file) || [];
    if (!date || !slug || dates.has(date) || slugs.has(slug) ||
        ![1,2,3,4,5].includes(new Date(date).getUTCDay()) || new Date(date).toISOString().slice(0,10)!==date)
      throw Error('Invalid or duplicate date/slug: '+file);
    dates.add(date);
    slugs.add(slug);
    return {file,date,slug};
  });
  if (previous === null) return entries;
  const published = [], waiting = [];
  for (const item of entries) {
    if (previous.includes('<loc>'+base+item.slug+'/</loc>')) {
      item.date = history[item.slug] || item.date;
      published.push(item);
    } else waiting.push(item);
  }
  if (waiting.length && waiting[0].date <= today && now.slice(11,16) >= releaseTime(waiting[0].slug) &&
      [1,2,3,4,5].includes(new Date(today).getUTCDay()) &&
      !published.some(item => item.date === today)) {
    published.push({...waiting[0], date:today});
  }
  return published;
}
module.exports = calendar;
module.exports.releaseTime = releaseTime;
if (require.main === module) {
  const assert = require('node:assert/strict');
  const files = ['2026-12-17-a.md','2026-12-18-b.md','2026-12-21-c.md'];
  const first = '<loc>'+base+'a/</loc>';
  assert.equal(calendar(files,'2026-12-17T07:59','').length,0);
  assert.equal(calendar(files,'2026-12-17T08:00','').length,1);
  assert.equal(calendar(files,'2026-12-19T09:00',first).length,1);
  assert.equal(calendar(files,'2026-12-21T09:00',first).length,2);
  assert.equal(calendar(files,'2026-12-21T10:00',first,{a:'2026-12-21'}).length,1);
  const early = ['2026-12-18-pechat-implanta-versii.md','2026-12-21-next.md'];
  assert.equal(calendar(early,'2026-12-18T06:42','').length,1);
  const released = '<loc>'+base+'pechat-implanta-versii/</loc>';
  assert.equal(calendar(early,'2026-12-18T08:07',released).length,1);
  assert.equal(calendar(early,'2026-12-21T07:59',released).length,1);
  assert.throws(()=>calendar([...files,files[0]],'2026-12-21T10:00',''));
}
