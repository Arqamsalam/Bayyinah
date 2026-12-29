// Walk through a lesson the way a reader does, before it goes live.
//   node tools/check_day.cjs 9 [HOSTED_DIR] [SHOTS_DIR]
// Checks the lesson's files, then does the whole day on a phone-sized page: from the email, part by part, to the
// end. With HOSTED_DIR (from build_claude.py) it does the same in the copy that saves to an account.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), M = require('./mockdb.cjs');
const D = path.join(__dirname, '../docs/'), n = +process.argv[2], hosted = process.argv[3], shots = process.argv[4];
const read = f => fs.readFileSync(D + f, 'utf8'), pad = String(n).padStart(3, '0'), L = `lessons/day-${pad}/`;
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', m); };
const C = JSON.parse(read('course.json')), day = JSON.parse(read(L + 'day.json')), tr = JSON.parse(read(L + 'transcript.json')), script = read(L + 'script.txt');
const long = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const plus = (iso, k) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };

// the files
const date = C.dates[n], title = C.titles[Math.floor((n - 1) / 7) - 1][(n - 1) % 7];
ok(C.published === n && C.kinds.length === n, `course.json opens ${C.published} days`);
ok(date && Object.keys(C.dates).every(k => +k === 8 || C.dates[k] > C.dates[k - 1]), `dates run forward, this one is ${date}`);
ok(day.n === n && day.title === title, `title is the planned one: ${title}`);
ok([...read('index.html').matchAll(/\?v=(\d+)/g)].every(m => +m[1] === C.app), 'index.html and course.json name the same version');
const words = script.replace(/^(##.*|AR:.*)$/gm, '').replace(/^[AB]: /gm, '').split(/\s+/).filter(Boolean).length;
ok(words >= 1000 && tr.duration > 400 && tr.duration <= 1800, `lecture: ${words} words, ${(tr.duration / 60).toFixed(1)} minutes, 30 at most`);
if (n > 8 && tr.duration < 1320) console.log('NOTE it is under 22 minutes. Fine if the subject is done, but check that nothing was left thin.');
ok(day.minutes.length === 5 && day.minutes.reduce((a, b) => a + b) <= 45 && Math.abs(day.minutes[0] - tr.duration / 60) < 1.5, `minutes: ${day.minutes}`);
ok(day.quiz.length === 5 && day.quiz.every(q => q.o.length === 4 && new Set(q.o).size === 4 && q.o[q.a] && q.why), 'five questions, four options each, a reason for each');
ok(!day.quiz.some(q => /\b(first|second|third|last) (one|option|answer)\b|all of the above/i.test(q.why + q.o.join(' '))), 'no question leans on the order of its options');
ok(new Set(day.quiz.map(q => q.a)).size > 1, 'right answers sit in different places');
ok(day.arabic.words.length === 5 && new Set(day.arabic.words.map(w => w.en)).size === 5, 'five Arabic words with five meanings');
ok(!day.practice.sets || day.practice.sets.every(s => s.items.length >= 3 && new Set(s.items.map(x => x.a)).size > 1 && s.items.every(x => s.labels[x.a] && x.why)), 'sorting items use more than one label and give reasons');
ok(day.practice.back?.length === 3 && day.sources.every(s => /^https:\/\//.test(s[1])), 'three cards come back, sources are links');

const seed = last => { const days = {}; for (let k = 2; k <= last; k++) { const kind = C.kinds[k - 1]; days[k] = kind === 'lesson' ? { done: { lecture: 1, arabic: 1, practice: 1, quiz: 1, recall: 1 }, score: 5, at: 1 } : { done: { [kind]: 1 }, ans: {}, total: 40, at: 1 }; } return { days, errors: [] }; };
(async () => {
  const b = await chromium.launch(), site = await M.serve(D, 8141, { open: true });
  const page = async (U, { at, state, db } = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Chicago', permissions: ['clipboard-read', 'clipboard-write'] });
    if (db) await db.attach(c); const p = await c.newPage();
    p.on('pageerror', e => ok(false, 'page error: ' + e.message)); p.on('console', m => m.type() === 'error' && ok(false, 'console: ' + m.text().slice(0, 160)));
    await p.clock.setFixedTime(new Date(at)); if (state) await p.addInitScript(s => { localStorage['bayyinah.v1'] ??= s; }, JSON.stringify(state));
    await p.goto(U); await p.waitForSelector('.arcade'); return p;
  };
  const shot = async (p, name) => { if (shots) { await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/${n}-${name}.png`, fullPage: true }); } };
  const wide = async (p, name) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the screen: ' + name);
  async function wholeDay(U, p, where) {
    const link = s => U + (where === 'hosted' ? '#' + s.replaceAll('/', '-') : '#/' + s), open = async (id, sel) => { await p.click('#gate button'); await p.waitForSelector(sel); await wide(p, `${where} ${id}`); await shot(p, `${where}-${id}`); };
    await p.goto(link(`day/${n}/lecture`)); await p.waitForSelector('#mailed'); await wide(p, where + ' lecture'); await shot(p, where + '-lecture');
    ok((await p.innerText('.where')).includes(long(date)), where + ': the lesson carries its date');
    await p.click('.chapters summary'); await wide(p, where + ' chapters'); await shot(p, where + '-chapters');
    await p.waitForFunction(() => !document.querySelector('.play').disabled); const third = tr.turns.filter(t => t.h)[2]; await p.locator('.chapters button').nth(2).click();
    ok(await p.waitForFunction(t => Math.abs(+document.querySelector('#player input').value - t) < 5, third.t, { timeout: 8000 }).catch(() => null), `${where}: a chapter jumps to its place`);
    await p.click('#mailed'); await p.waitForSelector('.words'); await wide(p, where + ' arabic');
    for (let i = 0; i < 5; i++) await p.click(`[data-w="${i}"]`);
    for (let i = 0; i < 5; i++) { await p.click(`[data-side=ar][data-i="${i}"]`); await p.click(`[data-side=en][data-i="${i}"]`); }
    await p.check('#shadow'); await shot(p, where + '-arabic'); await open('practice', '.part h2');
    for (const [i, s] of (day.practice.sets ?? []).entries()) for (const [j, x] of s.items.entries()) await p.click(`[data-k="${i * 100 + j}"] [data-l="${x.a}"]`);
    ok(await p.locator('#gate.open').count() === 1, where + ': practice opens the quiz'); await open('quiz', '#check');
    for (let i = 0; i < 5; i++) { const heard = await p.innerText('#part'), q = day.quiz.find(q => heard.includes(q.q)); await p.getByRole('button', { name: q.o[q.a], exact: true }).click(); await p.click('[data-s="90"]'); await p.click('#check'); await p.click('#next'); }
    ok(/5\/5/.test(await p.innerText('.score')), where + ': quiz, five right'); await open('recall', 'textarea');
    for (const t of await p.locator('textarea').all()) await t.fill('A few words of mine'); await p.click('#gate button'); await p.waitForSelector('.ask');
    const end = await p.innerText('.ask'); ok(end.includes(`Day ${n + 1}`) && end.includes(long(plus(date, 1))), `${where}: the end names the next day and date`); await wide(p, where + ' end'); await shot(p, where + '-end');
    await p.goto(link('course')); await p.waitForSelector('.week[open]'); ok((await p.innerText('.week[open]')).includes(long(date)), where + ': the course page has the dates'); await wide(p, where + ' course'); await shot(p, where + '-course');
  }
  const U = 'http://localhost:8141/', eve = plus(date, -1) + 'T20:30:00-06:00', on = date + 'T09:00:00-06:00', late = plus(date, 2) + 'T09:00:00-06:00', sub = async p => (await p.innerText('.block h2')) + ' | ' + (await p.innerText('.block .sub'));
  if (C.placed) {
    const first = C.kinds.indexOf('lesson', 1) + 1, f = await page(U, { at: eve }), text = () => f.locator('#main, main').first().innerText();
    ok((await f.innerText('h1')) === JSON.parse(read(`lessons/day-${String(first).padStart(3, '0')}/day.json`)).title && !/placement already|Take the placement/.test(await text()), `a browser with nothing saved opens at Day ${first}, and asks for no placement`);
    await shot(f, 'fresh-home');
    for (const h of ['level', 'day/3/test', 'day/7/test']) { await f.goto(U + '#/' + h); await f.waitForSelector('text=nothing to do here'); ok(!/undefined|NaN/.test(await text()), `fresh browser: ${h} explains itself`); }
    await shot(f, 'fresh-level'); await f.goto(U + '#/pause'); await f.waitForSelector('#in'); ok(await f.locator('#copylink').count() === 0, 'fresh browser: no empty progress link'); await wide(f, 'fresh pause'); await shot(f, 'fresh-pause');
  }
  const e = await page(U, { at: eve, state: seed(n - 1) }); ok((await e.innerText('h1')) === title && /^Tomorrow, in five/.test(await sub(e)), 'the evening before, it says Tomorrow');
  const o = await page(U, { at: on, state: seed(n - 1) }); ok(/^Today, in five/.test(await sub(o)) && (await o.innerText('.doorname >> nth=' + (n - 1) % 7)).includes(new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })), 'on the day, it says Today, and the door shows the date'); await wide(o, 'home'); await shot(o, 'home');
  const l = await page(U, { at: late, state: seed(n - 1) }); ok(/^Still open.*no new lecture is sent/.test(await sub(l)), 'two days later it is still open, and says so kindly');
  if (n > 8) { const k = await page(U, { at: on, state: seed(n - 2) }); await k.goto(U + `#/day/${n}/lecture`); await k.waitForSelector('.arcade'); ok(await k.locator('.door >> nth=' + (n - 1) % 7).isDisabled(), `it stays shut until Day ${n - 1} is finished`); }
  await wholeDay(U, o, 'site');
  if (hosted) {
    const H = await M.serve(path.resolve(hosted), 8142), db = M.store(), s = seed(n - 1); for (const [k, v] of Object.entries(s.days)) db.docs['day-' + k] = v;
    const p = await page('http://localhost:8142/', { at: on, db }); ok((await p.innerText('h1')) === title, 'hosted: opens at this day'); await wholeDay('http://localhost:8142/', p, 'hosted'); await p.waitForTimeout(1200);
    const saved = db.docs['day-' + n]; ok(saved && ['lecture', 'arabic', 'practice', 'quiz', 'recall'].every(k => saved.done[k]) && saved.recall?.length >= 3, 'hosted: the whole day is saved to the account'); ok(!db.log.some(x => /OVERLAP|NULL/.test(x)), 'hosted: saves are clean'); H.close();
  }
  await b.close(); site.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
