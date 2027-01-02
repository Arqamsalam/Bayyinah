// Bayyinah course player. No build step.
// On GitHub Pages, progress lives in this browser. In the copy hosted on Claude (tools/build_claude.py),
// it is also saved to the reader's own account, so every device opens at the same place.
const HOSTED = document.documentElement.dataset.host === 'claude';
const KEY = 'bayyinah.v1';
const STEPS = [
  { id: 'lecture', name: 'Lecture', about: 'Listen and follow the words, or read' },
  { id: 'arabic', name: 'Arabic', about: 'Five words and a short recitation' },
  { id: 'practice', name: 'Practice', about: 'A task and flashcards' },
  { id: 'quiz', name: 'Quiz', about: 'Five questions, four right to pass' },
  { id: 'recall', name: 'Recall', about: 'Write what stayed with you' },
];
const HEARD_BUCKET = 5, HEARD_NEEDED = 0.9, PASS = 4;
const RECITER = HOSTED ? 'recite/' : 'https://everyayah.com/data/Husary_128kbps/';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const main = $('#main'), playerBox = $('#player');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad3 = n => String(n).padStart(3, '0');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

/* ---------- progress ---------- */
const blank = () => ({ days: {}, errors: [] });
const validState = s => s && typeof s.days === 'object' && s.days && !Array.isArray(s.days) && Array.isArray(s.errors);
let lastSaved = null;   // what this tab last read or wrote
let activeDay = null;   // the day open in this tab
const readDisk = () => { try { const raw = localStorage.getItem(KEY), v = JSON.parse(raw); return validState(v) ? { raw, v } : null; } catch { return null; } };
let state = (() => { const d = readDisk(); lastSaved = d?.raw ?? null; return d?.v ?? blank(); })();
const storageWorks = (() => { try { localStorage.setItem(KEY + '.test', '1'); localStorage.removeItem(KEY + '.test'); return true; } catch { return false; } })();
// Joins another copy of the progress into this one, in place, so that nothing answered on either side is lost.
// Answers and written tasks carry their own time, and the later one wins.
const later = { ans: (d, id) => d.ans[id].t ?? 0, open: (d, id) => d.openAt?.[id] ?? 0, skip: (d, id) => d.openAt?.[id] ?? 0, done: (d, id) => -d.done[id], unlocked: () => 0 };
function joinDay(a, b) {
  const bNewer = (b.at ?? 0) > (a.at ?? 0), times = { ...a.openAt };
  for (const k of ['done', 'ans', 'open', 'skip', 'unlocked']) for (const id in b[k] ?? {}) {
    const mine = a[k] ??= {}, gap = id in mine ? later[k](b, id) - later[k](a, id) : 1;
    if (gap > 0 || (gap === 0 && bNewer)) mine[id] = b[k][id];
  }
  for (const id in b.openAt ?? {}) times[id] = Math.max(times[id] ?? 0, b.openAt[id]);
  if (Object.keys(times).length) a.openAt = times;
  for (const k of ['heard', 'words', 'sorted', 'slips']) if (a[k] || b[k]) a[k] = [...new Set([...(a[k] ?? []), ...(b[k] ?? [])])].sort((x, y) => x - y);
  for (const k of ['plan', 'recall']) if (b[k]) a[k] = Array.from({ length: Math.max(a[k]?.length ?? 0, b[k].length) }, (_, i) => (bNewer ? b[k][i] || a[k]?.[i] : a[k]?.[i] || b[k][i]) || (k === 'plan' ? null : ''));
  for (const k of ['score', 'tries']) if (b[k] !== undefined) a[k] = Math.max(a[k] ?? 0, b[k]);
  if (b.matched) a.matched = true;
  for (const k of ['pos', 'shadowed', 'book', 'total']) if (b[k] !== undefined && (bNewer || a[k] === undefined)) a[k] = b[k];
  a.at = Math.max(a.at ?? 0, b.at ?? 0);
}
function absorb(other) { // true when something here changed
  const was = JSON.stringify(state);
  for (const [d, theirs] of Object.entries(other.days)) { if (theirs && typeof theirs === 'object') joinDay(state.days[d] ??= { done: {} }, theirs); }
  const seen = new Set(state.errors.map(e => e.at)); state.errors.push(...other.errors.filter(e => !seen.has(e.at))); state.errors.sort((x, y) => x.at - y.at);
  if (other.speed && (other.speedAt ?? 0) >= (state.speedAt ?? 0)) { state.speed = other.speed; state.speedAt = other.speedAt ?? 0; }
  return JSON.stringify(state) !== was;
}
// A day's time moves only when something in it really changed, so merely opening it on an old device wins nothing.
let before = '';
const content = () => { const { at, ...rest } = state.days[activeDay] ?? {}; return JSON.stringify(rest); };
const keep = () => { try { lastSaved = JSON.stringify(state); localStorage.setItem(KEY, lastSaved); return true; } catch { return false; } };
function save(gently = false) { // gently: the lecture's position, which need not reach the account at once
  if (activeDay && state.days[activeDay] && content() !== before) state.days[activeDay].at = Date.now();
  const disk = readDisk(); if (disk && disk.raw !== lastSaved) absorb(disk.v);
  before = content();
  if (!keep() && !HOSTED) toast('This browser is not saving your place. Use “Save and pause” to keep it.');
  if (HOSTED) account.soon(gently ? 20000 : 400);
}
// Something arrived from another tab or device. Redraw, unless that would interrupt what is being done here.
let stale = false, whenJoined = null;
const busyHere = () => (audio && !audio.paused) || document.activeElement?.matches('textarea,input') || /quiz/.test(location.hash);
function refresh() {
  before = content(); whenJoined?.();
  if (document.hidden || busyHere()) { stale = true; return; }
  stale = false; route({ stay: true });
}
function catchUp() {
  if (document.hidden) return void (HOSTED && account.soon(0));
  const disk = readDisk(), changed = disk && disk.raw !== lastSaved && absorb(disk.v);
  if (changed) keep();
  if ((changed || stale) && !busyHere()) refresh();
}
document.addEventListener('visibilitychange', catchUp);
addEventListener('pageshow', e => e.persisted && catchUp());
addEventListener('focus', catchUp);
addEventListener('pagehide', () => HOSTED && account.soon(0));
addEventListener('online', () => HOSTED && account.soon(0));

// A tab or a Home Screen icon can stay open for days. On coming back it asks whether the site has moved on.
// The number is the ?v= in index.html, and course.json names the newest one as `app`.
const VERSION = +(new URL(import.meta.url).searchParams.get('v') ?? 0);
let askedAt = 0;
function renew(c) { // true when the page is on its way to the newer version
  if (HOSTED || !VERSION || !(c.app > VERSION) || new URLSearchParams(location.search).get('v') === String(c.app)) return false;
  location.replace(`${location.pathname}?v=${c.app}${location.hash}`); return true;
}
async function lookForNews() {
  if (HOSTED || !course || document.hidden || busyHere() || Date.now() - askedAt < 30000) return;
  askedAt = Date.now();
  try {
    const c = await fetch('course.json', { cache: 'no-cache' }).then(r => r.json());
    if (busyHere() || renew(c)) return;
    if (c.published !== course.published) { course = c; delete cache['course.json']; route({ stay: true }); }
  } catch { /* offline: ask again next time */ }
}
for (const e of ['visibilitychange', 'pageshow', 'focus']) (e === 'visibilitychange' ? document : window).addEventListener(e, lookForNews);

/* ---------- the reader's own account, in the copy hosted on Claude ---------- */
// One private document per day, plus "log" for the error log and playback speed. Only what changed is written.
const account = (() => {
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  const same = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)
    && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k])));
  const changes = (now, was) => { const out = {}; for (const k in now) if (!same(now[k], was[k])) { const c = plain(now[k]) && plain(was[k]) ? changes(now[k], was[k]) : now[k]; if (!plain(c) || Object.keys(c).length || !plain(was[k])) out[k] = c; } return out; };
  const patch = (was, diff) => { const out = { ...was }; for (const k in diff) out[k] = plain(diff[k]) && plain(was[k]) ? patch(was[k], diff[k]) : diff[k]; return out; };
  // An answer is stored as the text [choice, sure, right, time], where choice -1 is "I don't know".
  function toDocs() {
    const docs = {};
    for (const [n, d] of Object.entries(state.days)) {
      const o = { ...d }; if (!o.at) continue;
      if (d.ans) o.ans = Object.fromEntries(Object.entries(d.ans).map(([id, a]) => [id, JSON.stringify([a.c ?? -1, a.s, a.r, a.t ?? 0])]));
      if (d.plan) o.plan = d.plan.map(x => x ?? '');
      docs[`day-${n}`] = JSON.parse(JSON.stringify(o));
    }
    if (state.errors.length || state.speedAt) docs.log = { errors: Object.fromEntries(state.errors.map(e => ['e' + e.at, JSON.stringify(e)])), ...(state.speedAt ? { speed: state.speed, speedAt: state.speedAt } : {}) };
    return docs;
  }
  function fromDoc(id, data) {
    const out = blank(), n = id.match(/^day-(\d+)$/)?.[1], d = JSON.parse(JSON.stringify(data));
    if (id === 'log') { out.errors = Object.values(d.errors ?? {}).map(e => JSON.parse(e)); if (d.speed) { out.speed = d.speed; out.speedAt = d.speedAt; } return out; }
    if (!n) return null;
    if (d.ans) for (const k in d.ans) { const [c, s, r, t] = JSON.parse(d.ans[k]); d.ans[k] = { c: c === -1 ? null : c, s, r, t }; }
    out.days[n] = { done: {}, ...d }; return out;
  }
  let col = null, known = false, busy = false, again = false, timer = 0, due = Infinity, fails = 0, word = 'wait', opened;
  const seen = {}, first = new Promise(r => opened = r);
  const WORDS = { wait: 'Not connected to your account yet. Your answers are kept on this device until it answers.', saving: 'Saving…', saved: 'Saved to your account', off: 'You are not signed in to Claude, so this is saved on this device only.', stuck: 'Saving to your account has stopped. Your answers are still kept on this device. Close this page and open it again.' };
  const show = w => { if (w) word = w; $$('[data-saved]').forEach(el => { el.textContent = WORDS[word]; el.classList.toggle('bad', !/sav/.test(word)); }); };
  function soon(ms) {
    if (!known || word === 'stuck') return;
    if (busy) { again = true; return; }
    const at = Date.now() + ms; if (timer && at >= due) return;
    clearTimeout(timer); due = at; timer = setTimeout(push, ms);
  }
  async function push() {
    clearTimeout(timer); timer = 0; if (busy || !known) return;
    busy = true; again = false;
    try {
      const docs = toDocs();
      for (const id in docs) {
        const was = seen[id], diff = was ? changes(docs[id], was) : docs[id];
        if (was && !Object.keys(diff).length) continue;
        show('saving');
        try { await (was ? col.doc(id).update(diff) : col.doc(id).set(docs[id])); }
        catch (e) { if (e?.code !== 'invalid_argument' || !was) throw e; await col.doc(id).set(docs[id]); } // it was removed meanwhile
        seen[id] = was ? patch(was, diff) : docs[id];
      }
      fails = 0; show('saved');
    } catch (e) {
      console.error('Saving to the account failed', e?.code, e?.message);
      if (['quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed'].includes(e?.code)) show('stuck');
      else { show('wait'); again = false; busy = false; return soon(Math.min(30000, 1000 * 2 ** ++fails) + Math.random() * 500); }
    } finally { busy = false; }
    if (again) soon(400);
  }
  async function start() {
    const late = setTimeout(() => { show('wait'); opened(); }, 10000);
    try {
      const [db, user] = await Promise.all([window.claude?.use('db'), window.claude?.use('user')]), id = await user?.id();
      if (!db || !id) { show('off'); clearTimeout(late); return opened(); }
      col = db.collection(`data/users/${id}`);
      col.onSnapshot(snap => {
        let changed = false;
        for (const doc of snap.docs) try { const part = fromDoc(doc.id, doc.data()); if (part) changed = absorb(part) || changed; } catch (e) { console.error('Skipped a saved document', doc.id, e); }
        if (changed) keep();
        if (!snap.metadata.fromCache) { // only the account's own answer says what it holds
          for (const k in seen) delete seen[k];
          for (const doc of snap.docs) seen[doc.id] = JSON.parse(JSON.stringify(doc.data()));
          const wasKnown = known; known = true; clearTimeout(late);
          if (!wasKnown) { show('saved'); opened(); }
          soon(wasKnown ? 1500 : 0);
        }
        if (changed && course) refresh();
      }, e => { console.error('The account stopped answering', e?.code); clearTimeout(late); known = false; show('stuck'); opened(); });
    } catch (e) { console.error(e); clearTimeout(late); show('off'); opened(); }
  }
  return { start, soon, show, first };
})();

/* A progress link carries everything in the address itself, so it opens in any browser or device. */
const b64 = { to: u8 => btoa(Array.from(u8, c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), from: t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) };
const pipe = async (u8, t) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(t)).arrayBuffer());
async function progressLink() {
  const u8 = new TextEncoder().encode(JSON.stringify(state));
  const code = 'CompressionStream' in window ? 'z' + b64.to(await pipe(u8, new CompressionStream('deflate'))) : 'p' + b64.to(u8);
  return `${location.origin}${location.pathname}#/resume/${code}`;
}
async function readProgress(text) { // a progress link, or the older plain backup
  text = text.trim();
  if (text.startsWith('{')) { const v = JSON.parse(text); return validState(v) ? v : null; }
  if (text.includes('Bayyinah placement results')) return readResults(text);
  const code = text.match(/#\/resume\/([zp][\w-]+)/)?.[1]; if (!code) return null;
  let u8 = b64.from(code.slice(1)); if (code[0] === 'z') u8 = await pipe(u8, new DecompressionStream('deflate'));
  const v = JSON.parse(new TextDecoder().decode(u8)); return validState(v) ? v : null;
}
// The results message can open the course too. It says which questions were missed, not what was picked instead,
// so those answers are kept with choice -2, and with the oldest possible time: a real answer always replaces them.
async function readResults(raw) {
  const plain = x => x.replace(/[’‘]/g, "'"), text = plain(raw), out = blank(); // keyboards curl the apostrophes
  for (const n of placementDays()) {
    const d = out.days[n] = { done: { [kind(n)]: Date.now() }, at: 1 };
    if (kind(n) === 'open') {
      const { tasks } = await getJSON(`lessons/day-${pad3(n)}/open.json`); d.open = {}; d.skip = {}; d.total = tasks.length;
      for (const t of tasks) {
        const from = text.indexOf(`[${plain(t.title)}]`), said = from < 0 ? '' : text.slice(from + t.title.length + 2).split(/\n\[/)[0].trim();
        if (!said || said === '(skipped)') d.skip[t.id] = true; else d.open[t.id] = said;
      }
      continue;
    }
    const paper = await loadPaper(n); d.ans = {}; d.total = countItems(paper);
    for (const t of paper.topics) {
      const line = text.split('\n').find(l => l.includes(`${plain(t.title)}: `)), told = line?.match(/: (\d+)\/(\d+),/); if (!told) return null;
      for (const q of t.items) {
        const mark = line.split(/\s+/).map(w => w.startsWith(q.id) && w.slice(q.id.length)).find(m => /^[xwg?]$/.test(m || '')), right = !mark || mark === 'g';
        d.ans[q.id] = { c: right ? (q.order ? q.o.map((_, i) => i) : 0) : mark === '?' ? null : -2, s: !mark || mark === 'x' ? 1 : 0, r: right ? 1 : 0, t: 1 };
      }
      if (t.items.length !== +told[2] || t.items.filter(q => d.ans[q.id].r).length !== +told[1]) return null; // part of the message is missing
      // Putting things in order earns part marks. The message does not give them, but its verdict shows whether there were any.
      if (!line.includes(`, ${VERDICT[judge(t, d.ans).verdict]}.`)) for (const q of t.items) if (q.order && d.ans[q.id].c === -2) d.ans[q.id].r = .5;
    }
  }
  return out;
}
const dayState = n => (state.days[n] ??= { done: {} });
const isDone = (n, id) => !!state.days[n]?.done?.[id];
const doneCount = n => STEPS.filter(s => isDone(n, s.id)).length;
const kind = n => course.kinds[n - 1] ?? 'lesson';
// `placed` in course.json says that the placement is over and the course is built from it. Then no browser asks for it
// again, whether or not the answers are kept there. `mine` is what this browser really holds.
const mine = n => kind(n) === 'lesson' ? doneCount(n) === STEPS.length : isDone(n, kind(n));
const dayDone = n => mine(n) || kind(n) !== 'lesson' && !!course.placed;
const dawn = n => { // 0 to 5: how far the sun has come up
  if (kind(n) === 'lesson') return doneCount(n);
  if (dayDone(n)) return 5;
  return kind(n) === 'paper' ? Math.min(4, Math.floor(5 * Object.keys(state.days[n]?.ans ?? {}).length / (state.days[n]?.total ?? 50))) : 0;
};
const dayLink = n => kind(n) !== 'lesson' ? `#/day/${n}/test` : `#/day/${n}/${(nextStep(n) ?? STEPS[0]).id}`;
// The reader may open a locked day, or one part of a day, by hand. It opens; it does not count as done.
const unlocked = (n, id) => !!(state.days[n]?.unlocked?.day || state.days[n]?.unlocked?.[id]);
const stepOpen = (n, i) => i === 0 || isDone(n, STEPS[i - 1].id) || unlocked(n, STEPS[i].id);
const canUnlock = n => n > 7 && n <= course.published && kind(n) === 'lesson';
const dayOpen = n => n >= 1 && n <= course.published && (n === 1 || kind(n) === 'paper' && kind(n - 1) === 'lesson' || dayDone(n - 1) || unlocked(n, 'day'));
const nextStep = n => STEPS.find(s => !isDone(n, s.id));
const daysFinished = () => course_days().filter(n => n > 7 && dayDone(n)).length;
const answeredIn = n => kind(n) === 'open' ? new Set([...Object.keys(state.days[n]?.open ?? {}).filter(k => state.days[n].open[k]), ...Object.keys(state.days[n]?.skip ?? {}).filter(k => state.days[n].skip[k])]).size : Object.keys(state.days[n]?.ans ?? {}).length;
const isStarted = n => !dayDone(n) && (kind(n) === 'lesson' ? doneCount(n) > 0 || state.days[n]?.pos > 1 : answeredIn(n) > 0);
const course_days = () => Array.from({ length: course.published }, (_, i) => i + 1);
// The unfinished day touched most recently, or else the first one not done.
// Once the placement is finished, Week 0 is behind the reader: its lesson can still be opened, but it no longer leads.
function currentDay() {
  const lead = course.published > 7 && !nextTest() ? course_days().filter(n => n > 7) : course_days();
  const open = lead.filter(isStarted).sort((a, b) => (state.days[b].at ?? 0) - (state.days[a].at ?? 0));
  return open[0] ?? lead.find(n => !dayDone(n)) ?? course.published;
}
const weekOf = n => Math.floor((n - 1) / 7);
const titleOf = n => (weekOf(n) ? course.titles[weekOf(n) - 1] : course.week0)?.[(n - 1) % 7] ?? `Day ${no(n)}`;
// The placement fills the internal days 1 to 7, and saved answers hang on those numbers. What the reader sees starts
// after it: internal day 8 is Day 1. There are no dates, so the reader sets the pace.
const no = n => n - 7;
const dated = n => n > 7 ? `Week ${weekOf(n)}, Day ${no(n)}` : 'How this works';
const placementDays = () => course.kinds.map((k, i) => k === 'lesson' ? 0 : i + 1).filter(Boolean);
const nextTest = () => placementDays().find(n => !dayDone(n));
function finish(n, id) {
  const first = !isDone(n, id);
  if (first) { dayState(n).done[id] = Date.now(); save(); }
  if (dayDone(n)) go(`#/day/${n}/complete`);
  else {
    const next = STEPS.slice(STEPS.findIndex(s => s.id === id) + 1).find(s => !isDone(n, s.id)) ?? nextStep(n);
    if (first) toast(`${next.name} is open`);
    go(`#/day/${n}/${next.id}`);
  }
}

/* ---------- small pieces ---------- */
// A page on Claude may only use a plain #name, so there #/day/2/test is written #day-2-test.
function go(path) { location.hash = HOSTED ? path.slice(2).replaceAll('/', '-') : path; }
const here = () => HOSTED ? ['', ...location.hash.slice(1).split('-')] : location.hash.split('/');
document.addEventListener('click', e => {
  const a = e.target.closest?.('a'), to = a?.getAttribute('href') ?? '';
  if (to === '#main') { e.preventDefault(); main.focus(); }
  else if (HOSTED && to.startsWith('#/')) { e.preventDefault(); go(to); }
  else if (HOSTED && a?.hasAttribute('download')) { e.preventDefault(); a.setAttribute('aria-busy', 'true'); fetch(to).then(r => r.blob()).then(b => saveFile(a.download, b)).catch(() => toast('The file did not load. Check your connection.')).finally(() => a.removeAttribute('aria-busy')); }
});
// A locked day or part carries data-unlock="day:part". Tapping it asks first, so nothing opens by accident.
document.addEventListener('click', e => {
  const t = e.target.closest?.('[data-unlock]'); if (!t) return;
  const [d, id] = t.dataset.unlock.split(':'), n = +d, part = STEPS.find(s => s.id === id);
  const single = !!part && dayOpen(n), what = single ? `the ${part.name} of Day ${no(n)}` : `Day ${no(n)}`;
  const box = document.createElement('dialog'); box.className = 'copybox';
  box.innerHTML = `<h3>Unlock ${esc(what)}?</h3><p>It opens now, without finishing what comes before it. It counts as done only when you do it.</p><p class="pair"><button class="btn lamp" value="yes">Unlock</button><button class="btn quiet" value="no">Keep it locked</button></p>`;
  box.onclose = () => box.remove();
  box.onclick = ev => {
    const v = ev.target.closest('button')?.value; if (!v) return;
    box.close(); if (v !== 'yes') return;
    const st = dayState(n), key = single ? id : 'day';
    (st.unlocked ??= {})[key] = st.at = Date.now(); save();
    const to = `#/day/${n}/${single ? id : (nextStep(n) ?? STEPS[0]).id}`, was = location.hash;
    go(to); if (location.hash === was) route({ stay: true });
  };
  document.body.append(box); box.showModal();
});
async function saveFile(filename, data) {
  const files = await window.claude?.use('downloads');
  if (!files) return toast('Files cannot be saved from this view.');
  try { await files.save({ filename, data }); } catch (e) { if (e?.code !== 'declined') toast('The file could not be saved here.'); }
}
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600); }
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch {
    const box = document.createElement('dialog'); box.className = 'copybox';
    box.innerHTML = '<p>Copying was blocked. Select the text and copy it yourself.</p><textarea readonly rows="8" aria-label="Text to copy"></textarea><button class="btn">Close</button>';
    $('textarea', box).value = text; $('button', box).onclick = () => box.close(); box.onclose = () => box.remove();
    document.body.append(box); box.showModal(); $('textarea', box).select();
  }
}
function download(name, text) {
  if (HOSTED) return void saveFile(name, text);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const ARCH = 'M4 44V20C4 11 14 9 18 2C22 9 32 11 32 20V44Z';
const arch = s => `<svg class="arch ${s}" viewBox="0 0 36 46" aria-hidden="true"><path d="${ARCH}"/>${
  s === 'done' ? '<path class="mark" d="M11 28l5 5 9-11"/>' : s === 'now' ? '' : '<path class="lock" d="M12 26h12v9H12zM14 26v-3a4 4 0 0 1 8 0v3h-2v-3a2 2 0 0 0-4 0v3z"/>'}</svg>`;
const STAR = '<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#f4ac3a" d="M8 8h24v24H8z"/><path fill="#f4ac3a" d="M20 3l17 17-17 17L3 20z"/><circle cx="20" cy="20" r="6" fill="#141f55"/></svg>';
const stars = (() => {
  let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return `<svg class="stars" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${
    Array.from({ length: 130 }, () => `<circle cx="${(r() * 1000).toFixed()}" cy="${(r() ** 1.4 * 560).toFixed()}" r="${(.5 + r() * 1.3).toFixed(1)}" fill="#fff" opacity="${(.3 + r() * .7).toFixed(2)}"/>`).join('')}</svg>`;
})();
const sky = (dawn, inner, cls = '') => `<div class="sky ${cls}" data-dawn="${dawn}">${stars}<div class="sun"></div>${inner}</div>`;
const topbar = () => `<header class="wide top"><a class="brand" href="#/">${STAR}Bayyinah</a><nav>${nextTest() ? '<a href="#/level">My level</a>' : '<a href="#/course">My course</a>'}<a href="#/notebook">Notebook</a></nav></header>`;

/* ---------- home ---------- */
const HOLE = 'M18 180V84C18 54 42 44 50 20C58 44 82 54 82 84V180Z';
function door(n) {
  const done = dayDone(n), open = dayOpen(n), now = open && !done;
  const inside = done
    ? `<path d="M50 24V74" stroke="#ffe2a8" stroke-width="1.4"/><path d="M43 74h14l5 13-6 15H44l-6-15z" fill="#f4ac3a"/><circle cx="50" cy="90" r="24" fill="#f4ac3a" opacity=".28"/>`
    : now ? `<path d="${HOLE}" fill="url(#dawn)"/><path class="glow" d="${HOLE}" fill="url(#ray)"/>`
      : `<path d="${HOLE}" fill="#0a1130" opacity=".35"/><path d="${HOLE}" fill="url(#lattice)"/>`;
  const word = done ? 'finished' : now ? 'open' : 'locked';
  const title = titleOf(n);
  return `<div${now ? ' style="z-index:1"' : ''}><button class="door ${now ? 'now' : ''}" data-day="${n}" ${open ? '' : canUnlock(n) ? `data-unlock="${n}:day"` : 'disabled'} aria-label="${n > 7 ? `Day ${no(n)}, ` : ''}${esc(title)}, ${word}${!open && canUnlock(n) ? ', tap to unlock' : ''}">
    <svg viewBox="0 0 100 180" aria-hidden="true">${inside}<path class="wall" fill-rule="evenodd" d="M0 0H100V180H0Z${HOLE}"/><path class="rim" d="${HOLE}"/></svg></button>
    <div class="doorname">${now ? '<i class="spill"></i>' : ''}<b>${n > 7 ? no(n) : n}</b>${esc(title)}</div></div>`;
}
function lampsOfTheYear() {
  let out = '';
  for (let w = 1; w < course.weeks; w++) for (let d = 0; d < 7; d++) {
    const n = w * 7 + d + 1, done = dayDone(n), now = !done && dayOpen(n);
    out += `<circle cx="${w * 20 - 10}" cy="${d * 20 + 10}" r="${done || now ? 7.5 : 5}" fill="${done ? '#f4ac3a' : now ? 'none' : '#33407c'}" ${now ? 'stroke="#f4ac3a" stroke-width="3"' : ''}/>`;
  }
  return `<svg viewBox="0 0 ${(course.weeks - 1) * 20} 140" role="img" aria-label="${daysFinished()} of ${(course.weeks - 1) * 7} days lit">${out}</svg>`;
}
async function home() {
  const n = currentDay(), k = kind(n), test = nextTest(), finished = dayDone(n), day = k === 'lesson' ? await loadDay(n) : null;
  const paper = k === 'paper' ? await loadPaper(n) : null;
  if (paper) dayState(n).total = countItems(paper);
  const started = isStarted(n), answered = answeredIn(n), total = paper ? countItems(paper) : state.days[n]?.total, testDone = test ? answeredIn(test) : 0;
  const title = finished && k === 'lesson' ? 'The sun is up' : finished ? 'Your starting line is drawn' : k === 'lesson' ? day.title : titleOf(n);
  const lead = finished && k === 'lesson' ? `You have finished every lesson that is here. Day ${no(n + 1)}, “${titleOf(n + 1)}”, is being written and will open here by itself.` : finished ? `You have finished the placement. ${HOSTED ? 'Tell Claude you are done' : 'Send your results to Claude'}, and Week 1 will be built from exactly where you stand.`
    : k === 'lesson' ? day.sub : started ? (paper ? `You stopped at question ${answered + 1} of ${total}. Everything before it is saved.` : `${answered} of ${total} tasks are saved.`) : `${course.about[n]}${paper ? ` ${countItems(paper)} questions, from easy to very hard.` : ''}`;
  const cta = finished ? (k === 'lesson' ? `<a class="btn lamp" href="#/course">See my course</a><a class="btn ghost" href="#/day/${n}/complete">Look back at Day ${no(n)}</a>` : '<a class="btn lamp" href="#/level">See my level</a>')
    : `<a class="btn lamp" href="${dayLink(n)}">${k === 'lesson' ? (started ? `Continue: ${nextStep(n).name}` : (n > 7 ? `Begin Day ${no(n)}` : 'Begin')) : started ? (paper ? `Continue from question ${answered + 1}` : 'Continue') : 'Begin this part'}</a>${
      k === 'lesson' && test ? `<a class="btn ghost" href="${dayLink(test)}">${testDone ? `Continue the placement, question ${testDone + 1}` : 'Take the placement first'}</a>` : k === 'lesson' ? '<a class="btn ghost" href="#/course">See my course</a>' : ''}`;
  const first = weekOf(n) * 7 + 1;
  main.innerHTML = sky(dawn(n), `${topbar()}
    <div class="wrap hero"><p class="where">${finished && k !== 'lesson' ? 'Week 0 complete' : k === 'lesson' ? dated(n) : `Placement, part ${placementDays().indexOf(n) + 1} of ${placementDays().length}`}</p>
      <h1>${esc(title)}</h1><p class="lead">${esc(lead)}</p><div class="ctas">${cta}</div></div>
    <div class="arcade">${Array.from({ length: 7 }, (_, i) => door(first + i)).join('')}</div>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#7a5e9e"/><stop offset=".45" stop-color="#ec9884"/><stop offset="1" stop-color="#ffd990"/></linearGradient>
      <radialGradient id="ray" cx=".5" cy="1" r=".75"><stop stop-color="#fff6dc"/><stop offset="1" stop-color="#ffcf7d" stop-opacity="0"/></radialGradient>
      <pattern id="lattice" width="16" height="16" patternUnits="userSpaceOnUse" x="2" y="4"><path d="M8 0l2.3 5.7L16 8l-5.7 2.3L8 16l-2.3-5.7L0 8l5.7-2.3z" fill="none" stroke="#0a1130" stroke-width="2.6"/><path d="M-3 -3l6 6M13 13l6 6M19 -3l-6 6M3 13l-6 6" stroke="#0a1130" stroke-width="2.6"/></pattern></defs></svg>`) + `
  ${test && course.published > 7 ? `<div class="wrap"><p class="note lost"><b>Finished the placement already?</b> Your answers are not ${HOSTED ? 'in your account yet' : 'in this browser'}, so it opens at the beginning. <a href="#/pause">Bring them in</a> and your lessons open.</p></div>` : ''}
  ${day ? `<section class="block wrap"><h2>${n > 7 ? `Day ${no(n)}` : 'This lesson'}, in five parts</h2><p class="sub">${day.minutes ? `About ${Math.round(day.minutes.reduce((a, b) => a + b) / 5) * 5} minutes in all. ` : ''}Each part opens when you finish the one before it. Finish all five and the next day opens at once. Take as long as you like. To skip ahead, tap anything locked.</p>
    <ol class="parts">${STEPS.map((s, i) => partRow(`#/day/${n}/${s.id}`, s.name, s.about, isDone(n, s.id), stepOpen(n, i), '', day.minutes?.[i], canUnlock(n) && `${n}:${s.id}`)).join('')}</ol></section>` : ''}
  ${!test ? `<section class="block wrap"><h2>Built from your placement</h2><p class="sub">What you know is skipped. Lessons begin where your knowledge ran out, and the things you half know come back in the cards and quizzes.</p>
    <ol class="parts">${partRow('#/course', 'Your course, week by week', `Starts with ${course.plan.new.slice(0, 3).join(', ')} and more`, false, true, 'See')}${partRow('#/level', 'Your level in every subject', 'Your results, and the questions you missed', false, true, 'See')}</ol></section>` : `<section class="block wrap"><h2>The placement</h2><p class="sub">It finds where your knowledge runs out in every subject, so the course can skip what you know and start with what is new. You can stop after any question and carry on later.</p>
    <ol class="parts">${placementDays().map(d => partRow(dayLink(d), titleOf(d), isStarted(d) ? `Paused. ${answeredIn(d)}${state.days[d].total ? ` of ${state.days[d].total}` : ''} saved` : course.about[d], dayDone(d), dayOpen(d), isStarted(d) && 'Continue')).join('')}</ol></section>`}
  <section class="block wide"><h2>A lamp for every day</h2><p class="sub">Forty-eight weeks, seven lessons each, at your own pace. A day off never puts out a lamp you have already lit.</p>
    <div class="year">${lampsOfTheYear()}<div class="row"><span><strong>${daysFinished()}</strong> of ${(course.weeks - 1) * 7} lit</span><span><strong>${state.errors.length}</strong> in your error log</span></div></div></section>
  <footer class="wrap foot">${HOSTED ? `${savedLine}<p>Every device where you are signed in to Claude opens at your last question. Answered some on the GitHub site already? <a href="#/pause">Bring them here</a>.</p>` : `Your progress is saved in this browser only. Started somewhere else, or moving to another device? <a href="#/pause">Bring your progress across</a>.`}</footer>`;
  $$('.door:not([disabled]):not([data-unlock])').forEach(b => b.onclick = () => go(dayLink(+b.dataset.day)));
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}
const partRow = (go, name, about, done, open, word, mins, key) => `<li><button ${!open && key ? `data-unlock="${key}"` : `data-go="${go}" ${open ? '' : 'disabled'}`}>${arch(done ? 'done' : open ? 'now' : '')}<span><b>${esc(name)}${mins ? ` <i>${mins} min</i>` : ''}</b><small>${esc(about)}</small></span><span class="state">${done ? 'Done' : open ? word || 'Open' : 'Locked'}</span></button></li>`;

/* ---------- lesson shell ---------- */
const VIEWS = {};
async function lesson(n, id) {
  if (!dayOpen(n)) return void (go('#/'));
  if (kind(n) !== 'lesson') return placement(n);
  if (id === 'complete') return dayDone(n) ? complete(n) : void (go('#/'));
  const i = STEPS.findIndex(s => s.id === id);
  if (i < 0 || !stepOpen(n, i)) return void (go(`#/day/${n}/${(nextStep(n) ?? STEPS[0]).id}`));
  const day = await loadDay(n);
  main.innerHTML = sky(doneCount(n), `${topbar()}<div class="wrap head"><p class="where">${dated(n)}</p><h1>${esc(day.title)}</h1></div>`, 'strip') + `
    <nav class="steps" aria-label="Parts of today"><ol>${STEPS.map((s, k) => {
      const done = isDone(n, s.id), open = stepOpen(n, k);
      return `<li><button ${!open && canUnlock(n) ? `data-unlock="${n}:${s.id}"` : `data-go="#/day/${n}/${s.id}" ${open ? '' : 'disabled'}`} ${s.id === id ? 'aria-current="step"' : ''}>${arch(done ? 'done' : open ? 'now' : '')}${s.name}</button></li>`;
    }).join('')}</ol></nav><div class="wrap part" id="part"></div>`;
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  await VIEWS[id]($('#part'), day, n);
}
// The card at the end of a part. `ready` decides whether it is open.
function gate(n, id, ready, waiting) {
  const next = STEPS[STEPS.findIndex(s => s.id === id) + 1];
  return `<div class="gate ${ready ? 'open' : ''}" id="gate"><h3>${ready ? (next ? `${next.name} is ready to open` : 'That is the whole day') : 'Not open yet'}</h3>
    <p>${ready ? (next ? next.about + '.' : 'Five parts, all done.') : waiting}</p>
    <button class="btn ${ready ? 'lamp' : ''}" ${ready ? '' : 'disabled'}>${next ? `Open ${next.name}` : (n > 7 ? `Finish Day ${no(n)}` : 'Finish')}</button></div>`;
}
function setGate(n, id, ready, waiting) {
  const old = $('#gate'); if (!old) return;
  old.outerHTML = gate(n, id, ready, waiting);
  if (ready) $('#gate button').onclick = () => finish(n, id);
}

/* ---------- 1. lecture ---------- */
let audio = null;
function stopAudio() { audio?.pause(); audio = null; stopReciter(); playerBox.hidden = true; playerBox.innerHTML = ''; document.body.classList.remove('playing-room'); }
const ICON = { play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>' };

// The lecture as a listening app should read it: no labels when one person speaks, and a quiet moment at each question.
const spokenText = (day, t, two) => `${day.title}.\n\n` + t.turns.map(x => x.h ? `${x.h}.` : x.ar ? plainArabic(x.ar)
  : (two ? (x.w === 'A' ? 'Teacher: ' : 'Student: ') : '') + x.s.map(s => s.p ? '... ... ...' : s.x).join(' ')).join('\n\n');
VIEWS.lecture = async (el, day, n) => {
  const base = `lessons/day-${pad3(n)}/`, t = await getJSON(base + 'transcript.json'), st = dayState(n);
  if (!el.isConnected) return;
  const voiced = !!t.duration; // newer lessons are text only: the reader listens in an app of their own
  const heard = new Set(st.heard ?? []), need = voiced ? Math.ceil(t.duration / HEARD_BUCKET * HEARD_NEEDED) : Infinity;
  const ready = () => isDone(n, 'lecture') || heard.size >= need;
  const waiting = () => 'Listen or read first, then tap “I finished the lecture”.';
  const two = t.turns.some(x => x.w === 'B'), at = s => voiced ? ` data-t="${s.t}"` : '';
  el.innerHTML = `<h2>Lecture</h2><p class="intro">About ${day.minutes?.[0] ?? Math.round(t.duration / 60)} minutes. Copy it, paste it into ElevenReader, and come back here when you have heard it. You can also read it below.</p>
    <div class="mailed"><button class="btn lamp" id="copytext">Copy the lecture</button>${isDone(n, 'lecture') ? '' : '<button class="btn" id="heardit">I finished the lecture</button>'}</div>
    <div class="files"><a href="${base}lecture.txt" download="Day ${no(n)} lecture.txt">Download the text</a>${voiced ? `<a href="${base}lecture.mp3" download="Day ${no(n)} lecture.mp3">Download the audio</a>` : ''}</div>
    ${!voiced ? '' : `<details class="week chapters"><summary>Chapters</summary><ol>${t.turns.filter(x => x.h && x.t != null).map(x => `<li><button data-at="${x.t}"><span>${clock(x.t)}</span>${esc(x.h)}</button></li>`).join('')}</ol></details>`}
    <div class="script">${t.turns.map(x => x.h ? `<h3>${esc(x.h)}</h3>`
      : x.ar ? `<div class="verse"><p class="ar" lang="ar"${x.t ? ` data-t="${x.t}"` : ''}>${x.ar}</p><a href="https://quran.com/${x.ref.replace(':', '/')}" target="_blank" rel="noopener">Qur’an ${x.ref}</a></div>`
      : `<div class="turn ${x.w}">${two ? `<div class="who">${x.w === 'A' ? 'Teacher' : 'Student'}</div>` : ''}<p>${x.s.map(s => s.p ? `<span class="yours"${at(s)}>Your turn: answer aloud</span>` : `<span class="say"${at(s)}>${esc(s.x)}</span>`).join(' ')}</p></div>`).join('')}</div>
    <h3>Sources</h3><ul>${day.sources.map(([a, b]) => `<li><a href="${esc(b)}" target="_blank" rel="noopener">${esc(a)}</a></li>`).join('')}</ul>
    ${gate(n, 'lecture', ready(), waiting())}`;
  setGate(n, 'lecture', ready(), waiting());
  $('#copytext').onclick = () => copy(spokenText(day, t, two), 'Copied. Paste it into ElevenReader.');
  if ($('#heardit')) $('#heardit').onclick = () => finish(n, 'lecture');
  if (!voiced) { const b = $('#gate button'); if (!ready()) { b.disabled = false; b.classList.add('lamp'); b.textContent = 'I finished the lecture'; b.onclick = () => finish(n, 'lecture'); } return; }

  audio = new Audio(); audio.preload = 'metadata'; if (!HOSTED) audio.src = base + 'lecture.mp3';
  const a = audio, marks = $$('[data-t]', el), times = marks.map(m => +m.dataset.t);
  playerBox.hidden = false; document.body.classList.add('playing-room');
  playerBox.innerHTML = `<div class="wrap pl"><div class="btns"><button data-skip="-15" aria-label="Back 15 seconds">−15</button><button class="play" aria-label="Play">${ICON.play}</button><button data-skip="15" aria-label="Forward 15 seconds">+15</button></div>
    <div><input type="range" min="0" max="${t.duration}" step="1" value="0" aria-label="Position in the lecture"><div class="time"><span>0:00</span><span>${clock(t.duration)}</span></div></div>
    <button class="speed" aria-label="Playback speed">1×</button></div>`;
  const play = $('.play', playerBox), bar = $('input', playerBox), now = $('.time span', playerBox), speed = $('.speed', playerBox);
  const speeds = [1, 1.25, 1.5, 1.75, 0.85];
  const setSpeed = v => { a.defaultPlaybackRate = a.playbackRate = v; speed.textContent = v + '×'; };
  setSpeed(state.speed ?? 1);
  speed.onclick = () => { setSpeed(speeds[(speeds.indexOf(a.playbackRate) + 1) % speeds.length]); state.speed = a.playbackRate; state.speedAt = Date.now(); save(); };
  const toggle = () => a.paused ? a.play().catch(() => toast('The audio could not start. Check your connection and try again.')) : a.pause();
  const jump = s => { a.currentTime = Math.max(0, Math.min(t.duration - .5, s)); };
  if (st.pos > 1 && st.pos < t.duration - 5) { a.addEventListener('loadedmetadata', () => jump(st.pos), { once: true }); bar.value = st.pos; now.textContent = clock(st.pos); }
  play.onclick = toggle;
  if (HOSTED) { // fetched whole, so that jumping about works on every phone
    play.disabled = true; now.textContent = 'Loading';
    clip(base + 'lecture.mp3', p => { if (audio === a && play.disabled) now.textContent = `Loading ${p}%`; }).then(u => { a.src = u; }, () => { a.src = base + 'lecture.mp3'; })
      .finally(() => { play.disabled = false; now.textContent = clock(st.pos > 1 ? st.pos : 0); setSpeed(state.speed ?? 1); });
  }
  $$('[data-skip]', playerBox).forEach(b => b.onclick = () => jump(a.currentTime + +b.dataset.skip));
  bar.oninput = () => jump(+bar.value);
  marks.forEach(m => m.onclick = () => { jump(+m.dataset.t); if (a.paused) toggle(); });
  $$('[data-at]', el).forEach(b => b.onclick = () => { jump(+b.dataset.at); if (a.paused) toggle(); });

  let lit = -1, savedAt = 0, userScrolled = 0;
  const scrolled = () => userScrolled = Date.now();
  el.addEventListener('wheel', scrolled, { passive: true }); el.addEventListener('touchmove', scrolled, { passive: true });
  a.onplay = a.onpause = () => { play.innerHTML = a.paused ? ICON.play : ICON.pause; play.setAttribute('aria-label', a.paused ? 'Play' : 'Pause'); st.pos = a.currentTime; save(); };
  a.onerror = () => toast('The audio did not load. You can still read the lecture.');
  a.ontimeupdate = () => {
    const s = a.currentTime; bar.value = s; now.textContent = clock(s);
    let k = times.findLastIndex(x => x <= s + .05);
    if (k !== lit) {
      marks[lit]?.classList.remove('on'); marks[k]?.classList.add('on'); lit = k;
      if (!a.paused && Date.now() - userScrolled > 6000) marks[k]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    if (a.paused || a.seeking) return;
    const was = ready(), before = heard.size; heard.add(Math.floor(s / HEARD_BUCKET));
    if (heard.size !== before) { if (!isDone(n, 'lecture')) setGate(n, 'lecture', ready(), waiting()); if (!was && ready()) toast('Arabic is ready to open'); }
    if (Date.now() - savedAt > 4000) { savedAt = Date.now(); st.pos = s; st.heard = [...new Set([...(st.heard ?? []), ...heard])]; save(true); }
  };
  a.onseeked = () => { st.pos = a.currentTime; save(); };
  a.onended = () => { st.pos = 0; st.heard = [...new Set([...(st.heard ?? []), ...heard])]; save(); };
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: day.title, artist: 'Bayyinah', album: `Day ${no(n)}`, artwork: [{ src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    const act = (k, f) => { try { navigator.mediaSession.setActionHandler(k, f); } catch { /* unsupported */ } };
    act('play', () => a.play()); act('pause', () => a.pause());
    act('seekbackward', () => jump(a.currentTime - 15)); act('seekforward', () => jump(a.currentTime + 15));
  }
};

/* ---------- 2. arabic ---------- */
let reciter = null, reciterBtn = null;
const clips = {};
function clip(url, onProgress) { // a sound file as one local address, fetched once
  return clips[url] ??= (async () => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const size = +r.headers.get('content-length') || 5.8e6, parts = []; let got = 0;
    for (const rd = r.body.getReader();;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(Math.min(99, Math.round(got / size * 100))); }
    return clips[url].ready = URL.createObjectURL(new Blob(parts, { type: 'audio/mpeg' }));
  })().catch(e => { delete clips[url]; throw e; });
}
const ayahFile = ref => { const [s, v] = ref.split(':'); return `${RECITER}${pad3(s)}${pad3(v)}.mp3`; };
// Phones only start sound straight from a tap, so the hosted copy has each ayah ready beforehand.
const readyClips = el => HOSTED && $$('[data-ref]', el).forEach(b => clip(ayahFile(b.dataset.ref)).catch(() => {}));
function stopReciter() { reciter?.pause(); reciter = null; if (reciterBtn) { reciterBtn.classList.remove('on'); reciterBtn.textContent = reciterBtn.dataset.label; reciterBtn = null; } }
function recite(btn, ref) {
  const same = reciterBtn === btn; stopReciter(); if (same) return;
  const file = ayahFile(ref); if (HOSTED && !clips[file]) clip(file).catch(() => {});
  reciter = new Audio(clips[file]?.ready ?? file); reciterBtn = btn;
  btn.dataset.label ??= btn.textContent; btn.classList.add('on'); btn.textContent = 'Stop';
  const mine = reciter, fail = () => { if (reciter === mine) { stopReciter(); toast('The recitation did not load. It needs an internet connection.'); } };
  mine.onended = () => { if (reciter === mine) stopReciter(); };
  mine.onerror = fail; mine.play().catch(e => { if (e.name !== 'AbortError') fail(); });
}
VIEWS.arabic = async (el, day, n) => {
  const st = dayState(n), A = day.arabic; st.words ??= [];
  const ready = () => isDone(n, 'arabic') || (st.words.length === A.words.length && st.matched && st.shadowed);
  const waiting = () => [st.words.length < A.words.length && 'open every word', !st.matched && 'finish the matching', !st.shadowed && `recite ${A.shadow.name} along with the reciter`].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) + '.';
  const update = () => { save(); readyClips(el); setGate(n, 'arabic', ready(), waiting()); };
  const words = () => A.words.map((w, i) => `<div class="word"><button data-w="${i}" aria-expanded="${st.words.includes(i)}"><span class="ar" lang="ar">${w.ar}</span>${
    st.words.includes(i) ? `<span class="mean">${esc(w.en)}</span><br>${esc(w.tr)}` : '<span class="hint">Guess first, then tap</span>'}</button>${
    st.words.includes(i) ? `<div class="more"><p class="ar" lang="ar">${w.ayah}</p><p>${esc(w.mean)} <a href="https://quran.com/${w.ref.replace(':', '/')}" target="_blank" rel="noopener">${w.ref}</a></p><p class="note">${esc(w.note)}</p><button class="hear" data-ref="${w.ref}">Hear the full ayah</button></div>` : ''}</div>`).join('');
  el.innerHTML = `<h2>Arabic</h2><p class="intro">${esc(A.intro)}</p><div class="words"></div>
    <h3>Match them</h3><p class="intro">Tap an Arabic word, then its meaning.</p><div class="match"><div>${shuffle([...A.words.keys()]).map(i => `<button class="ar" lang="ar" data-side="ar" data-i="${i}">${A.words[i].ar}</button>`).join('')}</div><div>${shuffle([...A.words.keys()]).map(i => `<button data-side="en" data-i="${i}">${esc(A.words[i].en)}</button>`).join('')}</div></div>
    <h3>Recite ${esc(A.shadow.name)}</h3><p class="intro">Play one ayah by Shaykh al-Husary, then say it back in the same rhythm. Three times each is plenty.${A.shadow.note ? ` ${esc(A.shadow.note)}` : ''}</p>
    <ul class="ayat">${A.shadow.ayat.map((t, i) => `<li><button class="hear" data-ref="${A.shadow.surah}:${i + 1}" aria-label="Hear ayah ${i + 1}">Hear</button><span class="ar" lang="ar">${t}</span></li>`).join('')}</ul>
    <label class="check"><input type="checkbox" id="shadow" ${st.shadowed ? 'checked' : ''}><span>I recited it along with the reciter. A teacher’s ear is still the best correction for tajweed.</span></label>
    ${gate(n, 'arabic', false, '')}`;
  const drawWords = () => {
    $('.words', el).innerHTML = words();
    $$('[data-w]', el).forEach(b => b.onclick = () => { const i = +b.dataset.w; if (!st.words.includes(i)) { st.words.push(i); stopReciter(); drawWords(); $(`[data-w="${i}"]`, el).focus({ preventScroll: true }); update(); } });
    $$('[data-ref]', el).forEach(b => b.onclick = () => recite(b, b.dataset.ref));
  };
  drawWords(); update(); readyClips(el);
  let pick = null, left = A.words.length;
  $$('.match button', el).forEach(b => {
    if (st.matched) { b.classList.add('ok'); b.disabled = true; return; }
    b.onclick = () => {
      if (!pick || pick.dataset.side === b.dataset.side) { pick?.classList.remove('pick'); pick = b; b.classList.add('pick'); return; }
      const other = pick; pick = null; other.classList.remove('pick');
      const good = other.dataset.i === b.dataset.i;
      [other, b].forEach(x => { x.classList.add(good ? 'ok' : 'bad'); if (good) x.disabled = true; else setTimeout(() => x.classList.remove('bad'), 400); });
      if (good && --left === 0) { st.matched = true; toast('All five matched'); update(); }
    };
  });
  $('#shadow').onchange = e => { st.shadowed = e.target.checked; update(); };
};

/* ---------- 3. practice ---------- */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KINDS = ['steady', 'heavy', 'free'];
const PLANS = { steady: 'The full lesson, about an hour, at a fixed time.', heavy: 'Keep the pulse: 10 minutes of audio, due cards, 3 questions, 1 spoken sentence.', free: 'The full lesson, then the thick book for as long as it stays sweet.' };
const flashcards = cards => `<div class="cards">${cards.map(c => `<details><summary>${esc(c[0])}</summary><p>${esc(c[1])}</p></details>`).join('')}</div>`;
const anki = (n, cards) => download(`Day ${no(n)} Anki cards.txt`, '#separator:tab\n#deck:Course\n' + cards.map(c => c.join('\t')).join('\n'));
// Short items, each with two or three labels to choose from. The reason appears after every tap. An item is
// kept as set * 100 + its place, in `sorted`, and also in `slips` when the first tap was wrong.
function sortView(el, day, n) {
  const st = dayState(n), P = day.practice; st.sorted ??= []; st.slips ??= [];
  const all = P.sets.flatMap((s, i) => s.items.map((_, j) => i * 100 + j));
  const left = () => all.filter(k => !st.sorted.includes(k)).length, ready = () => isDone(n, 'practice') || !left();
  const item = (x, k, labels) => { const done = st.sorted.includes(k), slip = st.slips.includes(k);
    return `<li data-k="${k}"><p class="st">${esc(x.t)}</p>${x.ar ? `<p class="ar" lang="ar">${x.ar}</p>` : ''}<div class="labels">${labels.map((l, i) => `<button data-l="${i}" ${done ? 'disabled' : ''} class="${done && i === x.a ? 'right' : ''}">${esc(l)}</button>`).join('')}</div>${done ? `<p class="because ${slip ? 'no' : ''}" tabindex="-1"><b>${slip ? 'Not that one.' : 'Yes.'}</b> ${esc(x.why)}</p>` : ''}</li>`; };
  el.innerHTML = `<h2>${esc(P.title)}</h2>${P.sets.map((s, i) => `<h3>${esc(s.title)}</h3><p class="intro">${esc(s.intro)}</p><ol class="sort">${s.items.map((x, j) => item(x, i * 100 + j, s.labels)).join('')}</ol>`).join('')}
    <h3>Flashcards</h3><p class="intro">Say the answer before you open each one.</p>${flashcards(P.cards)}
    ${P.back ? `<h3>Back from your placement</h3><p class="intro">Three things that slipped then. See whether they stay now.</p>${flashcards(P.back)}` : ''}
    <button class="hear" id="anki">Download for Anki</button>${gate(n, 'practice', false, '')}`;
  const upd = () => { save(); setGate(n, 'practice', ready(), `${left()} still to sort.`); };
  const wire = li => $$('[data-l]', li).forEach(b => b.onclick = () => {
    const k = +li.dataset.k, s = P.sets[Math.floor(k / 100)], x = s.items[k % 100];
    st.sorted.push(k); if (+b.dataset.l !== x.a) st.slips.push(k);
    li.outerHTML = item(x, k, s.labels); $(`[data-k="${k}"] .because`, el).focus({ preventScroll: true }); upd();
  });
  $$('.sort li', el).forEach(wire); upd();
  $('#anki').onclick = () => anki(n, [...P.cards, ...(P.back ?? [])]);
}
VIEWS.practice = async (el, day, n) => {
  if (day.practice.kind === 'sort') return sortView(el, day, n);
  const st = dayState(n), P = day.practice; st.plan ??= Array(7).fill(null);
  const ready = () => isDone(n, 'practice') || (st.plan.every(Boolean) && st.book);
  const waiting = () => [!st.plan.every(Boolean) && 'mark all seven days', !st.book && 'read your two pages'].filter(Boolean).join(' and ').replace(/^./, c => c.toUpperCase()) + '.';
  el.innerHTML = `<h2>Diagnose your week</h2><p class="intro">Decide now, while you are calm, so that tired you does not have to. Tap a day to change it: steady, heavy, then free.</p>
    <div class="cal"></div><ul class="plan"></ul>
    <h3>Flashcards</h3><p class="intro">Say the answer before you open each one. The download imports straight into Anki.</p>
    ${flashcards(P.cards)}
    <button class="hear" id="anki">Download for Anki</button>
    <h3>The thick book</h3><p class="intro">${esc(P.book)}</p>
    <label class="check"><input type="checkbox" id="book" ${st.book ? 'checked' : ''}><span>I read my two pages.</span></label>
    ${gate(n, 'practice', false, '')}`;
  const draw = () => {
    $('.cal', el).innerHTML = DAYS.map((d, i) => `<button class="${st.plan[i] ?? ''}" data-d="${i}" aria-label="${d}: ${st.plan[i] ?? 'not set'}"><b>${d.slice(0, 3)}</b>${st.plan[i] ?? 'tap'}</button>`).join('');
    $('.plan', el).innerHTML = DAYS.map((d, i) => st.plan[i] ? `<li><b>${d}</b><span>${PLANS[st.plan[i]]}</span></li>` : '').join('');
    $$('[data-d]', el).forEach(b => b.onclick = () => { const i = +b.dataset.d; st.plan[i] = KINDS[(KINDS.indexOf(st.plan[i]) + 1) % 3]; draw(); $(`[data-d="${i}"]`, el).focus(); });
    save(); setGate(n, 'practice', ready(), waiting());
  };
  draw();
  $('#book').onchange = e => { st.book = e.target.checked; save(); setGate(n, 'practice', ready(), waiting()); };
  $('#anki').onclick = () => anki(n, P.cards);
};

/* ---------- 4. quiz ---------- */
const SURE = [[50, 'a guess'], [70, 'leaning'], [90, 'fairly sure'], [99, 'certain']];
VIEWS.quiz = async (el, day, n) => {
  const Q = day.quiz, st = dayState(n);
  let order, k, log;
  const start = () => { order = shuffle([...Q.keys()]); k = 0; log = []; ask(); };
  const dots = () => `<div class="dots" aria-hidden="true">${order.map((_, i) => `<i class="${log[i] ? (log[i].ok ? 'ok' : 'no') : i === k ? 'cur' : ''}"></i>`).join('')}</div>`;
  function ask() {
    const q = Q[order[k]], opts = shuffle([...q.o.keys()]); let choice = null, sure = null;
    el.innerHTML = `<h2>Quiz</h2><p class="intro">Question ${k + 1} of ${Q.length}. Choose, then say how sure you are.</p>${dots()}<p class="q">${esc(q.q)}</p>
      <div class="opts">${opts.map(i => `<button data-o="${i}" aria-pressed="false">${esc(q.o[i])}</button>`).join('')}</div>
      <div class="sure"><p>How sure are you?</p><div>${SURE.map(([v, t]) => `<button data-s="${v}" aria-pressed="false">${v}%<small>${t}</small></button>`).join('')}</div></div>
      <div id="after" aria-live="polite" style="margin-top:24px"><button class="btn" id="check" disabled>Check my answer</button></div>`;
    const choose = (sel, b) => { $$(sel, el).forEach(x => { x.classList.toggle('pick', x === b); x.setAttribute('aria-pressed', x === b); }); $('#check').disabled = choice === null || sure === null; };
    $$('[data-o]', el).forEach(b => b.onclick = () => { choice = +b.dataset.o; choose('[data-o]', b); });
    $$('[data-s]', el).forEach(b => b.onclick = () => { sure = +b.dataset.s; choose('[data-s]', b); });
    $('#check').onclick = () => {
      const ok = choice === q.a; log[k] = { ok, sure };
      if (!ok) { state.errors.push({ day: n, at: Date.now(), q: q.q, mine: q.o[choice], right: q.o[q.a], why: q.why, sure }); save(); }
      $$('[data-o]', el).forEach(b => { b.disabled = true; if (+b.dataset.o === q.a) b.classList.add('right'); else if (+b.dataset.o === choice) b.classList.add('wrong'); });
      $$('[data-s]', el).forEach(b => b.disabled = true);
      $('.dots', el).outerHTML = dots();
      $('#after').innerHTML = `<div class="why ${ok ? '' : 'no'}"><b>${ok ? 'Right.' : sure >= 90 ? 'Not this one, and you were sure. That makes it worth remembering.' : 'Not this one.'}</b> ${esc(q.why)}</div><button class="btn" id="next">${k + 1 < Q.length ? 'Next question' : 'See my result'}</button>`;
      $('#next').onclick = () => { if (++k < Q.length) { ask(); el.scrollIntoView(); } else result(); };
      $('#next').focus();
    };
  }
  function result() {
    const right = log.filter(x => x.ok).length, avg = Math.round(log.reduce((s, x) => s + x.sure, 0) / log.length), pct = Math.round(right / Q.length * 100), pass = right >= PASS;
    st.tries = (st.tries ?? 0) + 1; st.score = Math.max(st.score ?? 0, right); save();
    const gap = avg - pct;
    const read = gap > 12 ? 'You felt surer than you were. Slow down on the ones that feel easy.' : gap < -12 ? 'You knew more than you gave yourself credit for.' : 'Your confidence matched your knowledge closely. That is a skill in itself.';
    el.innerHTML = `<h2>${pass ? 'Passed' : 'Not yet'}</h2><p class="score">${right}/${Q.length}</p><p class="intro">You were ${avg}% sure on average and ${pct}% right. ${read}</p>${
      right < Q.length ? '<p class="intro">Each miss is now in the error log in your Notebook.</p>' : ''}${pass ? gate(n, 'quiz', true, '') : `<div class="gate"><h3>Four right opens the next part</h3><p>Look back at the lecture for the ones you missed, then try again. The order will change.</p><button class="btn" id="again">Try again</button></div>`}`;
    if (pass) setGate(n, 'quiz', true, ''); else $('#again').onclick = start;
    el.scrollIntoView();
  }
  if (isDone(n, 'quiz')) {
    el.innerHTML = `<h2>Quiz</h2><p class="score">${st.score}/${Q.length}</p><p class="intro">Your best score. Trying again later is good spacing.</p><p style="margin-top:22px"><button class="btn quiet" id="again">Try it again</button></p>`;
    $('#again').onclick = start;
  } else start();
};

/* ---------- 5. recall ---------- */
VIEWS.recall = async (el, day, n) => {
  const st = dayState(n), fields = [...day.recall, 'One question I still have', 'One link to something I already knew']; st.recall ??= [];
  const ready = () => fields.every((_, i) => (st.recall[i] ?? '').trim().length > 2);
  el.innerHTML = `<h2>Recall</h2><p class="intro">Without looking back. Short and clumsy is fine: the effort is the point. ${HOSTED ? 'Your words are saved privately to your account and go into your Notebook.' : 'Your words stay in this browser and go into your Notebook.'}</p>
    ${fields.map((f, i) => `<label class="field">${esc(f)}<textarea data-f="${i}" rows="2">${esc(st.recall[i])}</textarea></label>`).join('')}${gate(n, 'recall', false, '')}`;
  const upd = () => setGate(n, 'recall', ready(), 'Write a few words in each box.');
  $$('textarea', el).forEach(t => t.oninput = () => { st.recall[+t.dataset.f] = t.value; save(); upd(); });
  upd();
};

/* ---------- day complete ---------- */
async function complete(n) {
  const st = dayState(n), more = n < course.published;
  main.innerHTML = sky(5, `${topbar()}<div class="wrap hero"><p class="where">${dated(n)}</p><h1>The sun is up</h1>
    <p class="lead">${n > 7 ? `Day ${no(n)}` : 'This lesson'} is complete. One more lamp is lit, and it stays lit.</p>
    <div class="stats"><div><b>${st.score}/5</b>quiz</div><div><b>${st.words?.length ?? 0}</b>new words</div><div><b>${daysFinished()}</b>${daysFinished() === 1 ? 'day' : 'days'} lit</div></div>
    ${more ? `<a class="btn lamp" href="${dayLink(n + 1)}">${kind(n + 1) === 'lesson' ? `Open Day ${no(n + 1)}` : 'Begin the placement'}</a>`
      : `<div class="ask"><p><b>Next: Day ${no(n + 1)}, “${esc(titleOf(n + 1))}”</b><br>It is being written, and opens here by itself when it is ready.</p></div>`}
    <a class="plain" href="#/">Back to the doors</a></div>`, 'finale');
}

/* ---------- placement ---------- */
// Each answer is saved as { c: option picked (null = "I don't know"), s: 1 if sure, r: 0 to 1 how right }.
const isArabic = t => /[\u0600-\u06ff]/.test(t);
const hearBtn = (ref, label) => `<button class="hear" data-ref="${ref}">${label}</button>`;
const wireHear = el => { readyClips(el); $$('[data-ref]', el).forEach(b => b.onclick = () => recite(b, b.dataset.ref)); };
async function placement(n) {
  main.innerHTML = sky(dawn(n), `${topbar()}<div class="wrap head"><p class="where">Placement, part ${placementDays().indexOf(n) + 1} of ${placementDays().length}</p><h1>${esc(titleOf(n))}</h1></div>`, 'strip') + '<div class="wrap part" id="part"></div>';
  if (course.placed && !mine(n)) return void ($('#part').innerHTML = `<h2>This part is finished</h2>${elsewhere()}`);
  await (kind(n) === 'paper' ? paperView : openView)($('#part'), n);
}
const elsewhere = () => `<p class="intro">Your placement is done and the course is already built from it, so there is nothing to do here. ${HOSTED ? 'The answers are not in your account.' : 'The answers themselves stay in the browser where you gave them.'}</p>
  <p style="margin-top:20px"><a class="btn lamp" href="#/">Go to my lesson</a></p><p style="margin-top:18px"><a href="#/pause">See them here too</a></p>`;
async function paperView(el, n) {
  const paper = await loadPaper(n), st = dayState(n), ans = st.ans ??= {};
  const items = paper.topics.flatMap(t => t.items.map((q, i) => ({ q, t, i }))); st.total = items.length;
  let reopened = -1; // an earlier question being answered again; its old answer stays until then
  const next = () => reopened >= 0 ? reopened : items.findIndex(x => !(x.q.id in ans));
  if (isDone(n, 'paper')) return paperResult(el, n, paper);
  const intro = () => {
    el.innerHTML = `<h2>Before you start</h2><p class="intro">${items.length} questions in ${paper.topics.length} topics. Each topic climbs from easy to very hard, so meeting things you do not know is expected. That is what the test is looking for.</p>
      <ul class="rules"><li><b>Do not look anything up.</b> A lucky answer only makes the course start too high.</li><li><b>Say “I don’t know” freely.</b> It is the most useful answer here.</li><li><b>Stop whenever you like.</b> Every answer is saved as you tap it. ${HOSTED ? 'Open this page on any device' : 'Come back in this same browser'} and you return to the same question.</li></ul>${browserNote()}
      <p style="margin-top:26px"><button class="btn lamp" id="go">Start</button></p>`;
    $('#go').onclick = ask;
  };
  function ask() {
    stopReciter();
    const k = next();
    if (k < 0) { (st.done ??= {}).paper = Date.now(); save(); return placement(n).then(() => scrollTo(0, 0)); }
    const { q, t, i } = items[k]; let choice = q.order ? [] : null;
    const opts = shuffle([...q.o.keys()]);
    el.innerHTML = `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${k}" aria-label="Progress"><i style="width:${k / items.length * 100}%"></i></div>
      <p class="count"><b>${esc(t.title)}</b><span>Question ${k + 1} of ${items.length}</span></p>
      <p class="q">${esc(q.q)}</p>${q.ar ? `<p class="ar show" lang="ar">${q.ar}</p>` : ''}${q.play ? `<p class="listen">${hearBtn(q.play, 'Play the ayah')}</p>` : ''}
      <div class="opts">${opts.map(o => `<button data-o="${o}" aria-pressed="false" ${isArabic(q.o[o]) ? 'class="ar" lang="ar"' : ''}>${q.order ? '<i class="num"></i>' : ''}${esc(q.o[o])}</button>`).join('')}</div>
      <div class="commit"><button class="btn" data-sure="1" disabled>I’m sure</button><button class="btn quiet" data-sure="0" disabled>I think so</button><button class="btn quiet" id="dunno">I don’t know</button></div>
      <div class="under">${k ? '<button class="undo" id="undo">Change my last answer</button>' : ''}<a class="undo" href="#/pause/${n}">Save and pause</a></div>${savedLine}`;
    wireHear(el); account.show();
    const full = () => q.order ? choice.length === q.o.length : choice !== null;
    $$('[data-o]', el).forEach(b => b.onclick = () => {
      const o = +b.dataset.o;
      if (q.order) choice = choice.includes(o) ? choice.filter(x => x !== o) : [...choice, o]; else choice = o;
      $$('[data-o]', el).forEach(x => {
        const at = q.order ? choice.indexOf(+x.dataset.o) : -1, on = q.order ? at >= 0 : x === b;
        x.classList.toggle('pick', on); x.setAttribute('aria-pressed', on); if (q.order) $('.num', x).textContent = on ? at + 1 : '';
      });
      $$('[data-sure]', el).forEach(x => x.disabled = !full());
    });
    const record = (c, s) => {
      let r = 0;
      if (c !== null && !q.order) r = c === 0 ? 1 : 0;
      if (c !== null && q.order) { let good = 0, all = 0; c.forEach((x, a) => c.slice(a + 1).forEach(y => { all++; if (x < y) good++; })); r = good === all ? 1 : Math.max(0, Math.round((good / all * 2 - 1) * 80) / 100); }
      ans[q.id] = { c, s, r, t: Date.now() }; reopened = -1; save(); ask(); scrollTo({ top: el.offsetTop - 8, behavior: 'instant' }); $('.q', el)?.focus?.();
    };
    $$('[data-sure]', el).forEach(b => b.onclick = () => record(choice, +b.dataset.sure));
    $('#dunno').onclick = () => record(null, 0);
    if ($('#undo')) $('#undo').onclick = () => { reopened = k - 1; ask(); };
  }
  if (Object.keys(ans).length) { ask(); if (welcomed !== n) toast(`Welcome back. Question ${next() + 1}.`); } else intro();
  welcomed = n;
}
let welcomed = null;
const savedLine = HOSTED ? '<p class="saved" data-saved role="status"></p>' : '';
// Apps such as chat or mail open links in a small browser of their own, which keeps its own separate memory.
const inApp = /; wv\)|FBAN|FBAV|Instagram/.test(navigator.userAgent) || (/iPhone|iPad|iPod/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent) && !navigator.standalone);
const browserNote = () => HOSTED ? '' : !storageWorks ? '<p class="note bad"><b>This browser will not remember your answers.</b> Private mode may be on. Open the site in a normal window, or keep a progress link when you pause.</p>'
  : inApp ? '<p class="note bad"><b>You are inside another app’s browser.</b> Open this page in Safari or Chrome first, so you can find your place again.</p>' : '';
async function pauseView(n) {
  const d = n && dayOpen(n) ? n : null, k = d && isStarted(d) ? answeredIn(d) : 0, any = course_days().some(x => isStarted(x) || mine(x));
  const total = d && kind(d) === 'paper' ? countItems(await loadPaper(d)) : null;
  const bring = (title, text) => `<h3>${title}</h3><p class="intro">${text} Nothing already saved here is lost.</p>
    <textarea id="in" aria-label="Progress link or results message" placeholder="Paste it here"></textarea>
    <p style="margin-top:12px"><button class="btn quiet" id="bring">Bring it in</button></p>`;
  main.innerHTML = sky(d ? dawn(d) : 1, `${topbar()}<div class="wrap head"><h1 style="margin-top:26px">${k ? 'Paused' : 'Your progress'}</h1></div>`, 'strip') + `<div class="wrap part">
    ${k ? `<h2>${esc(titleOf(d))}: ${k}${total ? ` of ${total}` : ''} saved</h2><p class="intro">Close this page whenever you like. ${total ? `When you return, you start at question ${k + 1}.` : 'When you return, everything you wrote is here.'}</p>
      <p style="margin-top:22px"><a class="btn lamp" href="${dayLink(d)}">Keep going now</a></p>` : ''}${browserNote()}
    ${HOSTED ? `${savedLine}<p class="intro" style="margin-top:10px">Open this page on any phone, tablet or computer where you are signed in to Claude, and you continue from here.</p>` : any ? `<h3>Keep a progress link</h3><p class="intro">Your answers live in this browser. Safari, a Home Screen icon and the browser inside another app each keep a separate memory. This link carries your place to any of them, or to another device. It includes what you have written, so keep it to yourself.</p>
      <div class="row" style="margin-top:16px">${navigator.share ? '<button class="btn quiet" id="share">Send it to myself</button>' : ''}<button class="btn quiet" id="copylink">Copy the link</button></div>` : ''}
    ${HOSTED ? bring('Bring answers from the GitHub site', 'Paste a progress link from there, or the results message you copied for Claude. You only need to do this once.') : bring('Bring progress here', 'Only needed if you did lessons in another browser. There, open Notebook, then the progress page, and tap “Copy the link”. Paste that link here. The results message you copied for Claude works too.')}</div>`;
  if (any && !HOSTED) {
    const link = await progressLink(); // ready before the tap, because sharing must start straight from it
    if ($('#share')) $('#share').onclick = () => navigator.share({ title: 'My Bayyinah progress', url: link }).catch(e => { if (e.name !== 'AbortError') copy(link, 'Link copied. Keep it somewhere safe.'); });
    $('#copylink').onclick = () => copy(link, 'Link copied. Keep it somewhere safe.');
  }
  $('#bring').onclick = () => bringIn($('#in').value);
}
async function bringIn(text) {
  let got = null; try { got = await readProgress(text); } catch { /* handled below */ }
  if (!got) { toast('That is not complete. Copy the whole of it and try again.'); return false; }
  const disk = readDisk(); if (disk) absorb(disk.v);
  for (const d of Object.values(got.days)) d.at ??= 1;
  absorb(got); before = content(); keep(); if (HOSTED) account.soon(0);
  toast('Your progress is here'); go('#/'); return true;
}
const VERDICT = { known: 'Known', refresh: 'Refresh', fresh: 'New' };
function judge(topic, ans) {
  const got = topic.items.map(q => ans[q.id] ?? { c: null, s: 0, r: 0 });
  const m = got.reduce((s, a) => s + a.r * (a.s ? 1 : .7), 0) / got.length;
  return { m, got, right: got.filter(a => a.r === 1).length, sure: got.filter(a => a.r === 1 && a.s).length, blind: got.filter(a => a.s && a.r < 1).length, verdict: m >= .85 ? 'known' : m >= .5 ? 'refresh' : 'fresh' };
}
// The level to start at: the first one where fewer than 70% of the points were earned.
function startLevel(paper, ans) {
  for (let l = 1; l <= 5; l++) {
    const q = paper.topics.flatMap(t => t.items).filter(x => x.l === l);
    if (q.reduce((s, x) => s + (ans[x.id]?.r ?? 0) * (ans[x.id]?.s ? 1 : .7), 0) / q.length < .7) return l;
  }
  return 6;
}
const LEVELS = ['', 'Foundations', 'Building', 'Working knowledge', 'Advanced', 'Specialist', 'Beyond this test'];
const levelText = l => l > 5 ? LEVELS[6] : `Start at level ${l} of 5: ${LEVELS[l]}`;
const topicRow = (t, j) => `<li><div class="tr"><b>${esc(t.title)}</b><span class="chip ${j.verdict}">${VERDICT[j.verdict]}</span></div>
  <div class="mix" role="img" aria-label="${j.sure} known and sure, ${j.right - j.sure} right but unsure, ${j.got.length - j.right} missed">${j.got.map(a => `<i class="${a.r === 1 ? (a.s ? 'a' : 'b') : ''}"></i>`).join('')}</div>
  <p>${{ known: 'Next: ', refresh: 'Fill the gaps, then: ', fresh: 'Begin with: ' }[j.verdict]}${esc(j.verdict === 'fresh' ? t.new : t.known)}.</p></li>`;
const legend = '<p class="legend"><i class="a"></i>right and sure <i class="b"></i>right, unsure <i></i>missed</p>';
function paperResult(el, n, paper) {
  const ans = state.days[n].ans, more = placementDays().find(d => d > n && dayOpen(d) && !dayDone(d));
  const answer = (q, a) => a.c === null ? 'You said you did not know.' : a.c === -2 ? `You missed this one${a.s ? ', and you were sure' : ''}.` : q.order ? 'Your order was different.' : `You chose: ${esc(q.o[a.c])}${a.s ? ', and you were sure' : ''}.`;
  el.innerHTML = `<h2>${levelText(startLevel(paper, ans))}</h2><p class="intro">Each block below is one question.</p>${legend}
    <ul class="topics">${paper.topics.map(t => topicRow(t, judge(t, ans))).join('')}</ul>
    <p style="margin-top:30px">${more ? `<a class="btn lamp" href="${dayLink(more)}">Next part: ${esc(titleOf(more))}</a>` : '<a class="btn lamp" href="#/level">See my level in everything</a>'}</p>
    <h3>What you missed</h3><p class="intro">Learn from these now if you like. The course will come back to them.</p>
    ${paper.topics.map(t => { const miss = t.items.filter(q => ans[q.id].r < 1); return miss.length ? `<details><summary>${esc(t.title)}, ${miss.length}</summary>${miss.map(q => `<div class="entry"><p><b>${esc(q.q)}</b></p>${q.ar ? `<p class="ar" lang="ar">${q.ar}</p>` : ''}<p class="l">${answer(q, ans[q.id])}</p><p>${q.order ? `<b>${q.o.map(esc).join(', then ')}.</b>` : `<b ${isArabic(q.o[0]) ? 'class="ar" lang="ar"' : ''}>${esc(q.o[0])}</b>`}<br>${esc(q.why)}</p></div>`).join('')}</details>` : ''; }).join('') || '<p class="entry l">Nothing at all.</p>'}`;
}
async function openView(el, n) {
  const { tasks } = await getJSON(`lessons/day-${pad3(n)}/open.json`), st = dayState(n), A = st.open ??= {}, skip = st.skip ??= {}; st.total = tasks.length;
  const filled = t => skip[t.id] || (A[t.id] ?? '').trim().length > 0, left = () => tasks.filter(t => !filled(t)).length;
  el.innerHTML = `<h2>Show your work</h2><p class="intro">Nine short tasks. Claude reads these alongside your test results. Everything is saved as you type, and you can skip any of them.</p>
    ${tasks.map((t, i) => `<section class="task" data-t="${t.id}"><h3>${i + 1}. ${esc(t.title)}</h3><p class="intro">${esc(t.intro)}</p>${t.ar ? `<p class="ar show" lang="ar" dir="rtl">${t.ar}</p>` : ''}
      ${t.play ? `<p class="plays">${t.play.map((r, k) => `<button class="hear" data-ref="${r}" aria-label="Hear ayah ${k + 1}">${k + 1}</button>`).join('')}</p>` : ''}
      ${t.timer ? `<button class="hear" data-timer="${t.timer}">Start ${t.timer} minutes</button>` : ''}
      ${t.type === 'choice' ? `<div class="opts" style="margin-top:16px">${t.options.map(o => `<button data-pick="${esc(o)}" class="${A[t.id] === o ? 'pick' : ''}" aria-pressed="${A[t.id] === o}">${esc(o)}</button>`).join('')}</div>`
        : `<textarea rows="${t.rows}" aria-label="${esc(t.title)}">${esc(A[t.id])}</textarea>`}
      <label class="skipit"><input type="checkbox" ${skip[t.id] ? 'checked' : ''}> Skip this one</label></section>`).join('')}
    <div class="gate" id="fin"></div>${savedLine}`;
  wireHear(el);
  whenJoined = () => $$('.task', el).forEach(x => { const ta = $('textarea', x); if (ta && ta !== document.activeElement) ta.value = A[x.dataset.t] ?? ''; });
  const upd = () => {
    save(); const k = left(), g = $('#fin'); g.className = `gate ${k ? '' : 'open'}`;
    g.innerHTML = `<h3>${k ? `${k} still to do` : 'That is everything'}</h3><p>${k ? 'Answer or skip each one.' : 'Now see where you stand.'}</p><button class="btn ${k ? '' : 'lamp'}" ${k ? 'disabled' : ''}>Finish the placement</button>`;
    $('button', g).onclick = () => { st.done.open = Date.now(); save(); go('#/level'); };
  };
  $$('.task', el).forEach(x => {
    const id = x.dataset.t, ta = $('textarea', x);
    if (ta) ta.oninput = () => { A[id] = ta.value; (st.openAt ??= {})[id] = Date.now(); upd(); };
    $$('[data-pick]', x).forEach(b => b.onclick = () => { A[id] = b.dataset.pick; (st.openAt ??= {})[id] = Date.now(); $$('[data-pick]', x).forEach(y => { y.classList.toggle('pick', y === b); y.setAttribute('aria-pressed', y === b); }); upd(); });
    $('.skipit input', x).onchange = e => { skip[id] = e.target.checked; (st.openAt ??= {})[id] = Date.now(); upd(); };
    const tm = $('[data-timer]', x);
    if (tm) tm.onclick = () => {
      const end = Date.now() + tm.dataset.timer * 60000; tm.disabled = true; tm.classList.add('on');
      const tick = setInterval(() => { const s = Math.round((end - Date.now()) / 1000); if (s <= 0 || !tm.isConnected) { clearInterval(tick); tm.textContent = 'Time. Finish your sentence.'; } else tm.textContent = `${clock(s)} left`; }, 500);
    };
  });
  upd();
}

/* ---------- my level ---------- */
async function level() {
  const papers = await Promise.all(placementDays().filter(n => kind(n) === 'paper').map(async n => ({ n, name: titleOf(n), paper: await loadPaper(n) })));
  const done = papers.filter(p => mine(p.n)), all = placementDays().every(mine), openDay = placementDays().find(n => kind(n) === 'open');
  const got = done.flatMap(p => Object.values(state.days[p.n].ans)), sure = got.filter(a => a.s), sureRight = sure.filter(a => a.r === 1).length;
  let msg = '';
  if (all) {
    const { tasks } = await getJSON(`lessons/day-${pad3(openDay)}/open.json`), o = state.days[openDay];
    msg = `Bayyinah placement results. Please build my course from these, starting where my knowledge runs out.\nMissed questions: x = wrong but sure, w = wrong and unsure, ? = did not know. g = right but unsure.\n\n`
      + done.map(p => { const ans = state.days[p.n].ans; return `${p.name.toUpperCase()} (${levelText(startLevel(p.paper, ans))})\n` + p.paper.topics.map(t => { const j = judge(t, ans);
        return `- ${t.title}: ${j.right}/${j.got.length}, ${j.sure} sure, ${VERDICT[j.verdict]}. ${t.items.map(q => { const a = ans[q.id]; return a.r === 1 ? (a.s ? '' : q.id + 'g') : q.id + (a.c === null ? '?' : a.s ? 'x' : 'w'); }).filter(Boolean).join(' ')}`; }).join('\n'); }).join('\n\n')
      + `\n\nWhen sure, right ${sureRight} of ${sure.length} times.\n\nIN MY OWN WORDS\n` + tasks.map(t => `[${t.title}] ${o.skip?.[t.id] ? '(skipped)' : o.open?.[t.id] ?? ''}`).join('\n');
  }
  main.innerHTML = sky(all ? 5 : Math.min(4, done.length), `${topbar()}<div class="wrap head"><h1 style="margin-top:26px">My level</h1></div>`, 'strip') + `<div class="wrap part">
    ${!all && course.placed ? elsewhere() : all && course.published > 7 ? `<div class="gate open"><h3>Your course is built from these results</h3><p>What you know is skipped, and the lessons begin where it runs out.</p><a class="btn lamp" href="#/course">See my course</a></div><p style="margin-top:14px"><button class="hear" id="send">Copy my results</button></p>` : all ? `<div class="gate open"><h3>${HOSTED ? 'Tell Claude you have finished' : 'Send your results to Claude'}</h3><p>${HOSTED ? 'Your results are saved in your account, and Claude can read them from there when you ask it to. You can also copy them.' : 'Paste them into your Claude chat.'} Week 1 will be written from them: what you know is skipped, and the lessons begin where it runs out.</p><button class="btn lamp" id="send">Copy my results</button></div>`
      : `<p class="intro">${done.length ? `${done.length} of ${papers.length} papers done. ` : ''}${isStarted(nextTest()) ? `${esc(titleOf(nextTest()))} is paused, with ${answeredIn(nextTest())} answers saved. ` : ''}Your level in a subject appears here when you finish its part.</p><p style="margin-top:20px"><a class="btn lamp" href="${dayLink(nextTest())}">${isStarted(nextTest()) || done.length ? 'Continue' : 'Begin'} the placement</a></p>`}
    ${sure.length ? `<p class="calib">When you said you were sure, you were right <b>${sureRight} of ${sure.length}</b> times.${sure.length - sureRight ? ' The others are your blind spots, and the course will visit them first.' : ''}</p>` : ''}
    ${done.length ? legend : ''}
    ${done.map(p => { const ans = state.days[p.n].ans; return `<h3>${esc(p.name)}</h3><p class="intro">${levelText(startLevel(p.paper, ans))}</p><ul class="topics">${p.paper.topics.map(t => topicRow(t, judge(t, ans))).join('')}</ul><p><a href="${dayLink(p.n)}">Review the questions you missed</a></p>`; }).join('')}</div>`;
  if ($('#send')) $('#send').onclick = () => copy(msg, 'Copied. Paste it into your Claude chat.');
}

/* ---------- my course ---------- */
function courseView() {
  const P = course.plan, now = weekOf(currentDay()), list = a => esc(a.join(', ').replace(/^./, c => c.toUpperCase())) + '.';
  const dayRow = n => { const open = dayOpen(n), done = dayDone(n); return `<li><span class="n">${n > 7 ? no(n) : n}</span>${open ? `<a href="${dayLink(n)}">${esc(titleOf(n))}</a>` : `<span>${esc(titleOf(n))}</span>`}<small>${done ? 'Done' : open ? (isStarted(n) ? 'Started' : 'Open') : n > course.published ? 'Being written' : canUnlock(n) ? `<button class="undo" data-unlock="${n}:day" aria-label="Unlock Day ${no(n)}">Unlock</button>` : ''}</small></li>`; };
  const week = w => `<details class="week" ${w === now ? 'open' : ''}><summary>Week ${w}${w ? '' : ', the placement'}</summary><ol>${Array.from({ length: 7 }, (_, i) => dayRow(w * 7 + i + 1)).join('')}</ol></details>`;
  main.innerHTML = sky(2, `${topbar()}<div class="wrap head"><h1 style="margin-top:26px">My course</h1></div>`, 'strip') + `<div class="wrap part">
    <h2>Built from your placement</h2><p class="intro">Forty-eight weeks. Up to 30 minutes of listening a lesson, and about 10 of doing. <a href="#/level">See the results behind it</a>.</p>
    <ul class="topics"><li><div class="tr"><b>Taught from the first step</b><span class="chip fresh">New</span></div><p>${list(P.new)}</p></li>
      <li><div class="tr"><b>Comes back in cards and quizzes</b><span class="chip refresh">Refresh</span></div><p>${list(P.back)}</p></li>
      <li><div class="tr"><b>Skipped, and used as a base</b><span class="chip known">Known</span></div><p>${list(P.skip)}</p></li></ul>
    <h3>Your week</h3><ol class="rhythm">${P.week.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol>
    <h3>The next twelve weeks</h3><p class="intro">There are no dates. Finish a day and the next one opens, whether that is the same evening or a week later.</p>
    ${Array.from({ length: course.titles.length }, (_, w) => week(w + 1)).join('')}${week(0)}
    <h3>The whole year</h3><ul class="topics">${P.parts.map(([when, name, text]) => `<li><div class="tr"><b>${esc(name)}</b><span class="when">${esc(when)}</span></div><p>${esc(text)}</p></li>`).join('')}</ul></div>`;
}

/* ---------- notebook ---------- */
async function notebook() {
  const notes = Object.entries(state.days).filter(([, d]) => d.recall?.some(Boolean));
  main.innerHTML = sky(1, `${topbar()}<div class="wrap head"><h1 style="margin-top:26px">Notebook</h1></div>`, 'strip') + `<div class="wrap part">
    <h2>Error log</h2><p class="intro">The most useful page here. Come back to each one after 1, 3, 7 and 21 days.</p>
    ${state.errors.length ? state.errors.slice().reverse().map(e => `<div class="entry"><p><b>${esc(e.q)}</b></p><p class="l">Day ${esc(no(e.day))}. You said “${esc(e.mine)}”, ${esc(e.sure)}% sure.</p><p>Right answer: ${esc(e.right)}. ${esc(e.why)}</p></div>`).join('') : '<p class="entry l">Empty so far. Missed quiz questions will appear here.</p>'}
    <h3>Recall notes</h3>${notes.length ? notes.map(([n, d]) => `<div class="entry"><p><b>${n > 7 ? `Day ${no(n)}` : 'First lesson'}</b></p>${d.recall.filter(Boolean).map(r => `<p>${esc(r)}</p>`).join('')}</div>`).join('') : '<p class="entry l">Your notes from the Recall part will appear here.</p>'}
    <h3>${HOSTED ? 'Your progress' : 'Move or back up your progress'}</h3>${HOSTED ? savedLine : '<p class="intro">Progress lives in this browser. A progress link carries it anywhere.</p>'}
    <p style="margin-top:16px"><a class="btn quiet" href="#/pause">Open the progress page</a></p></div>`;
}

/* ---------- routing ---------- */
const cache = {};
// The Qur'an package writes the open tanween with three codes that its own font draws as tanween. Amiri Quran has the proper signs.
const OPEN = { '\u0657': '\u08f0', '\u065e': '\u08f1', '\u0656': '\u08f2' }, mushaf = x => x.replace(/[\u0656\u0657\u065e]/g, c => OPEN[c]);
// Plain vowel signs, which a listening app can read aloud: no pause marks, no silent circles.
const plainArabic = x => x.replace(/\u0652/g, '').replace(/([\u064e-\u0650])[\u06e2\u06ed]/g, (_, v) => String.fromCharCode(v.charCodeAt(0) - 3))
  .replace(/[\u08f0-\u08f2]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x8f0 + 0x64b)).replace(/\u06e1/g, '\u0652').replace(/[\u06d6-\u06ed\u0640]/g, '').replace(/ +/g, ' ').trim();
async function getJSON(u) { return cache[u] ??= await fetch(u, { cache: HOSTED ? 'default' : 'no-cache', signal: AbortSignal.timeout?.(20000) }).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.text(); }).then(x => JSON.parse(mushaf(x))); }
const loadPaper = n => getJSON(`lessons/day-${pad3(n)}/paper.json`);
const countItems = p => p.topics.reduce((c, t) => c + t.items.length, 0);
const loadDay = n => getJSON(`lessons/day-${pad3(n)}/day.json`);
let course;
// One page is drawn at a time, so a slow one can never land on top of the page opened after it.
let drawing = Promise.resolve();
const route = opts => drawing = drawing.then(() => draw(opts));
async function draw({ stay } = {}) {
  stopAudio(); whenJoined = null;
  try {
    if (HOSTED && !course) main.innerHTML = '<p class="boot">Finding your place…</p>';
    if (HOSTED) await account.first;
    course ??= await getJSON('course.json');
    if (renew(course)) return;
    const [, page, n, step] = here();
    activeDay = page === 'day' ? +n : null; before = content();
    if (page === 'resume' && !HOSTED) { const whole = location.href; history.replaceState(null, '', location.pathname); if (await bringIn(whole)) return; return void await home(); }
    if (page === 'day') await lesson(+n, step); else if (page === 'notebook') await notebook(); else if (page === 'level') await level(); else if (page === 'course') courseView(); else if (page === 'pause') await pauseView(+n || null); else await home();
    account.show(); if (stay) return;
    scrollTo({ top: 0, behavior: 'instant' }); main.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    main.innerHTML = '<p class="boot">The lesson did not load. Check your connection.<br><br><button class="btn">Try again</button></p>'; $('.btn').onclick = () => route();
  }
}
addEventListener('hashchange', () => route());
if (HOSTED) account.start();
route();
