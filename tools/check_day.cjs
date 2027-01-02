// Walk through a lesson the way a reader does, before it goes live.
//   node tools/check_day.cjs 9 [HOSTED_DIR] [SHOTS_DIR]
// Checks the lesson's files, then does the whole day on a phone-sized page, part by part, to the
// end. With HOSTED_DIR (from build_claude.py) it does the same in the copy that saves to an account.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), M = require('./mockdb.cjs');
const D = path.join(__dirname, '../docs/'), n = +process.argv[2], hosted = process.argv[3], shots = process.argv[4];
const read = f => fs.readFileSync(D + f, 'utf8'), pad = String(n).padStart(3, '0'), L = `lessons/day-${pad}/`;
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
const C = JSON.parse(read('course.json')), day = JSON.parse(read(L + 'day.json')), tr = JSON.parse(read(L + 'transcript.json')), script = read(L + 'script.txt');
const PORT = 8200 + 2 * n, no = n - 7, last = C.published; // what the reader sees: internal day 8 is Day 1

// the files
const title = C.titles[Math.floor((n - 1) / 7) - 1][(n - 1) % 7];
ok(n <= C.published && C.kinds.length === C.published && !C.dates, `course.json opens ${C.published} days and has no dates`);
ok(day.n === n && day.title === title, `title is the planned one: ${title}`);
ok([...read('index.html').matchAll(/\?v=(\d+)/g)].every(m => +m[1] === C.app), 'index.html and course.json name the same version');
const words = script.replace(/^(##.*|AR:.*)$/gm, '').replace(/^[AB]: /gm, '').split(/\s+/).filter(Boolean).length;
const mins = tr.duration ? tr.duration / 60 : words / 150;
ok(words >= 1000 && mins <= 30, `lecture: ${words} words, about ${mins.toFixed(1)} minutes, 30 at most`);
ok(day.minutes.length === 5 && day.minutes.reduce((a, b) => a + b) <= 45 && Math.abs(day.minutes[0] - mins) < 3, `minutes: ${day.minutes}`);
ok(day.quiz.length === 5 && day.quiz.every(q => q.o.length === 4 && new Set(q.o).size === 4 && q.o[q.a] && q.why), 'five questions, four options each, a reason for each');
ok(!day.quiz.some(q => /\b(first|second|third|last) (one|option|answer)\b|all of the above/i.test(q.why + q.o.join(' '))), 'no question leans on the order of its options');
ok(new Set(day.quiz.map(q => q.a)).size > 1, 'right answers sit in different places');
ok(day.arabic.words.length === 5 && new Set(day.arabic.words.map(w => w.en)).size === 5, 'five Arabic words with five meanings');
ok(!day.practice.sets || day.practice.sets.every(s => s.items.length >= 3 && new Set(s.items.map(x => x.a)).size > 1 && s.items.every(x => s.labels[x.a] && x.why)), 'sorting items use more than one label and give reasons');
ok(day.practice.back?.length === 3 && day.sources.every(s => /^https:\/\//.test(s[1])), 'three cards come back, sources are links');

const seed = last => { const days = {}; for (let k = 2; k <= last; k++) { const kind = C.kinds[k - 1]; days[k] = kind === 'lesson' ? { done: { lecture: 1, arabic: 1, practice: 1, quiz: 1, recall: 1 }, score: 5, at: 1 } : { done: { [kind]: 1 }, ans: {}, total: 40, at: 1 }; } return { days, errors: [] }; };
(async () => {
  const b = await chromium.launch(), site = await M.serve(D, PORT, { open: true });
  const page = async (U, { state, db } = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Chicago', permissions: ['clipboard-read', 'clipboard-write'] });
    if (db) await db.attach(c); const p = await c.newPage();
    p.on('pageerror', e => ok(false, 'page error: ' + e.message)); p.on('console', m => m.type() === 'error' && ok(false, 'console: ' + m.text().slice(0, 160)));
    if (state) await p.addInitScript(s => { localStorage['bayyinah.v1'] ??= s; }, JSON.stringify(state));
    await p.goto(U); await p.waitForSelector('.arcade'); return p;
  };
  const shot = async (p, name) => { if (shots) { await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/${n}-${name}.png`, fullPage: true }); } };
  const wide = async (p, name) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the screen: ' + name);
  async function wholeDay(U, p, where) {
    const link = s => U + (where === 'hosted' ? '#' + s.replaceAll('/', '-') : '#/' + s), open = async (id, sel) => { await p.click('#gate button'); await p.waitForSelector(sel); await wide(p, `${where} ${id}`); await shot(p, `${where}-${id}`); };
    await p.goto(link(`day/${n}/lecture`)); await p.waitForSelector('#copytext'); await wide(p, where + ' lecture'); await shot(p, where + '-lecture');
    ok((await p.innerText('.where')).includes(`Day ${no}`), `${where}: the lesson is called Day ${no}`);
    await p.click('#copytext'); const got = await p.evaluate(() => navigator.clipboard.readText()); ok(got.startsWith(day.title) && got.split(/\s+/).length > words * .95 && !/Host [AB]|undefined/.test(got), where + ': the whole lecture is copied');
    ok(await p.locator('#player').isHidden() === !tr.duration, `${where}: ${tr.duration ? 'a player' : 'no player'}`);
    await p.click('#heardit'); await p.waitForSelector('.words'); await wide(p, where + ' arabic');
    for (let i = 0; i < 5; i++) await p.click(`[data-w="${i}"]`);
    for (let i = 0; i < 5; i++) { await p.click(`[data-side=ar][data-i="${i}"]`); await p.click(`[data-side=en][data-i="${i}"]`); }
    ok(!/[\u0656\u0657\u065e]/.test(await p.innerText('main, body')), where + ': every tanween uses a sign the Quran font has'); await p.check('#shadow'); await shot(p, where + '-arabic'); await open('practice', '.part h2');
    for (const [i, s] of (day.practice.sets ?? []).entries()) for (const [j, x] of s.items.entries()) await p.click(`[data-k="${i * 100 + j}"] [data-l="${x.a}"]`);
    ok(await p.locator('#gate.open').count() === 1, where + ': practice opens the quiz'); await open('quiz', '#check');
    for (let i = 0; i < 5; i++) { const heard = await p.innerText('#part'), q = day.quiz.find(q => heard.includes(q.q)); await p.getByRole('button', { name: q.o[q.a], exact: true }).click(); await p.click('[data-s="90"]'); await p.click('#check'); await p.click('#next'); }
    ok(/5\/5/.test(await p.innerText('.score')), where + ': quiz, five right'); await open('recall', 'textarea');
    for (const t of await p.locator('textarea').all()) await t.fill('A few words of mine'); await p.click('#gate button'); await p.waitForSelector('.finale');
    const end = await p.innerText('.finale'); ok(end.includes(`Day ${no + 1}`) && end.includes(n < last ? 'Open Day' : 'being written'), `${where}: the end leads to Day ${no + 1}`); await wide(p, where + ' end'); await shot(p, where + '-end');
    if (n < last) { await p.click('.finale .btn.lamp'); await p.waitForSelector('#copytext'); ok((await p.innerText('.where')).includes(`Day ${no + 1}`), `${where}: the next day opens at once`); }
    await p.goto(link('course')); await p.waitForSelector('.week[open]'); const list = await p.innerText('#main, main'); ok(!/email|evening before|undefined|NaN|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,/.test(list), where + ': the course page has no dates or emails'); await wide(p, where + ' course'); await shot(p, where + '-course');
  }
  const U = `http://localhost:${PORT}/`;
  if (C.placed) {
    const first = C.kinds.indexOf('lesson', 1) + 1, f = await page(U), text = () => f.locator('#main, main').first().innerText();
    ok((await f.innerText('h1')) === JSON.parse(read(`lessons/day-${String(first).padStart(3, '0')}/day.json`)).title && !/placement already|Take the placement/.test(await text()), `a browser with nothing saved opens at Day ${first - 7}, and asks for no placement`);
    await shot(f, 'fresh-home');
    for (const h of ['level', 'day/3/test', 'day/7/test']) { await f.goto(U + '#/' + h); await f.waitForSelector('text=nothing to do here'); ok(!/undefined|NaN/.test(await text()), `fresh browser: ${h} explains itself`); }
    await shot(f, 'fresh-level'); await f.goto(U + '#/pause'); await f.waitForSelector('#in'); ok(await f.locator('#copylink').count() === 0, 'fresh browser: no empty progress link'); await wide(f, 'fresh pause'); await shot(f, 'fresh-pause');
  }
  const o = await page(U, { state: seed(n - 1) }); ok((await o.innerText('h1')) === title && (await o.innerText('.block h2')) === `Day ${no}, in five parts`, 'home opens at this day'); await wide(o, 'home'); await shot(o, 'home');
  if (n > 8) { const k = await page(U, { state: seed(n - 2) }); await k.goto(U + `#/day/${n}/lecture`); await k.waitForSelector('.arcade'); ok((n - 1) % 7 === 0 || await k.locator('.door >> nth=' + (n - 1) % 7).getAttribute('data-unlock') === n + ':day', `it stays shut until Day ${no - 1} is finished`); }
  await wholeDay(U, o, 'site');
  if (hosted) {
    const H = await M.serve(path.resolve(hosted), PORT + 1), db = M.store(), s = seed(n - 1); for (const [k, v] of Object.entries(s.days)) db.docs['day-' + k] = v;
    const p = await page(`http://localhost:${PORT + 1}/`, { db }); ok((await p.innerText('h1')) === title, 'hosted: opens at this day'); await wholeDay(`http://localhost:${PORT + 1}/`, p, 'hosted'); await p.waitForTimeout(1200);
    const saved = db.docs['day-' + n]; ok(saved && ['lecture', 'arabic', 'practice', 'quiz', 'recall'].every(k => saved.done[k]) && saved.recall?.length >= 3, 'hosted: the whole day is saved to the account'); ok(!db.log.some(x => /OVERLAP|NULL/.test(x)), 'hosted: saves are clean'); H.close();
  }
  await b.close(); site.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
