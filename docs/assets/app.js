// Bayyinah course player. No build step, no account: progress lives in this browser's localStorage.
const KEY = 'bayyinah.v1';
const STEPS = [
  { id: 'lecture', name: 'Lecture', about: 'Listen and follow the words, or read' },
  { id: 'arabic', name: 'Arabic', about: 'Five words and a short recitation' },
  { id: 'practice', name: 'Practice', about: 'A task, flashcards and your book' },
  { id: 'quiz', name: 'Quiz', about: 'Five questions, four right to pass' },
  { id: 'recall', name: 'Recall', about: 'Write what stayed with you' },
];
const HEARD_BUCKET = 5, HEARD_NEEDED = 0.9, PASS = 4;
const RECITER = 'https://everyayah.com/data/Husary_128kbps/';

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
let state = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); return validState(s) ? s : blank(); } catch { return blank(); } })();
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('This browser is not saving progress. Private mode may be on.'); } }
const dayState = n => (state.days[n] ??= { done: {} });
const isDone = (n, id) => !!state.days[n]?.done?.[id];
const doneCount = n => STEPS.filter(s => isDone(n, s.id)).length;
const dayDone = n => doneCount(n) === STEPS.length;
const stepOpen = (n, i) => i === 0 || isDone(n, STEPS[i - 1].id);
const dayOpen = n => n >= 1 && n <= course.published && (n === 1 || dayDone(n - 1));
const nextStep = n => STEPS.find(s => !isDone(n, s.id));
const daysFinished = () => Object.keys(state.days).filter(n => dayDone(n)).length;
function currentDay() { let n = 1; while (dayDone(n) && n < course.published) n++; return n; }
function finish(n, id) {
  const first = !isDone(n, id);
  if (first) { dayState(n).done[id] = Date.now(); save(); }
  if (dayDone(n)) location.hash = `#/day/${n}/complete`;
  else {
    const next = nextStep(n);
    if (first) toast(`${next.name} is open`);
    location.hash = `#/day/${n}/${next.id}`;
  }
}

/* ---------- small pieces ---------- */
let toastTimer;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600); }
async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { prompt('Copy this text:', text); }
}
function download(name, text) {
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
const topbar = `<header class="wide top"><a class="brand" href="#/">${STAR}Bayyinah</a><nav><a href="#/notebook">Notebook</a></nav></header>`;

/* ---------- home ---------- */
const HOLE = 'M18 180V84C18 54 42 44 50 20C58 44 82 54 82 84V180Z';
function door(n, i) {
  const done = dayDone(n), open = dayOpen(n), now = open && !done;
  const inside = done
    ? `<path d="M50 24V74" stroke="#ffe2a8" stroke-width="1.4"/><path d="M43 74h14l5 13-6 15H44l-6-15z" fill="#f4ac3a"/><circle cx="50" cy="90" r="24" fill="#f4ac3a" opacity=".28"/>`
    : now ? `<path d="${HOLE}" fill="url(#dawn)"/><path class="glow" d="${HOLE}" fill="url(#ray)"/>`
      : `<path d="${HOLE}" fill="#0a1130" opacity=".35"/><path d="${HOLE}" fill="url(#lattice)"/>`;
  const word = done ? 'finished' : now ? 'open' : 'locked';
  const title = course.week0[i];
  return `<div${now ? ' style="z-index:1"' : ''}><button class="door ${now ? 'now' : ''}" data-day="${n}" ${open ? '' : 'disabled'} aria-label="Day ${n}, ${esc(title)}, ${word}">
    <svg viewBox="0 0 100 180" aria-hidden="true">${inside}<path class="wall" fill-rule="evenodd" d="M0 0H100V180H0Z${HOLE}"/><path class="rim" d="${HOLE}"/></svg></button>
    <div class="doorname">${now ? '<i class="spill"></i>' : ''}<b>${n}</b>${esc(title)}</div></div>`;
}
function lampsOfTheYear() {
  let out = '';
  for (let w = 0; w < course.weeks; w++) for (let d = 0; d < 7; d++) {
    const n = w * 7 + d + 1, done = dayDone(n), now = !done && dayOpen(n);
    out += `<circle cx="${w * 20 + 10}" cy="${d * 20 + 10}" r="${done || now ? 7.5 : 5}" fill="${done ? '#f4ac3a' : now ? 'none' : '#33407c'}" ${now ? 'stroke="#f4ac3a" stroke-width="3"' : ''}/>`;
  }
  return `<svg viewBox="0 0 ${course.weeks * 20} 140" role="img" aria-label="${daysFinished()} of ${course.weeks * 7} days lit">${out}</svg>`;
}
async function home() {
  const n = currentDay(), day = await loadDay(n), step = nextStep(n), finished = !step;
  const started = doneCount(n) > 0 || state.days[n]?.pos > 1;
  const cta = finished ? `<a class="btn lamp" href="#/day/${n}/complete">Ask for Day ${n + 1}</a>`
    : `<a class="btn lamp" href="#/day/${n}/${step.id}">${started ? `Continue: ${step.name}` : `Begin Day ${n}`}</a>`;
  const first = Math.floor((n - 1) / 7) * 7 + 1;
  main.innerHTML = sky(doneCount(n), `${topbar}
    <div class="wrap hero"><p class="where">Week ${Math.floor((n - 1) / 7)}, Day ${n}</p>
      <h1>${finished ? `Day ${n} is complete` : esc(day.title)}</h1>
      <p class="lead">${finished ? 'The next door is still shut, and nothing is behind it yet. Ask for it whenever you are ready.' : esc(day.sub)}</p>${cta}</div>
    <div class="arcade">${course.week0.map((_, i) => door(first + i, i)).join('')}</div>
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="#7a5e9e"/><stop offset=".45" stop-color="#ec9884"/><stop offset="1" stop-color="#ffd990"/></linearGradient>
      <radialGradient id="ray" cx=".5" cy="1" r=".75"><stop stop-color="#fff6dc"/><stop offset="1" stop-color="#ffcf7d" stop-opacity="0"/></radialGradient>
      <pattern id="lattice" width="16" height="16" patternUnits="userSpaceOnUse" x="2" y="4"><path d="M8 0l2.3 5.7L16 8l-5.7 2.3L8 16l-2.3-5.7L0 8l5.7-2.3z" fill="none" stroke="#0a1130" stroke-width="2.6"/><path d="M-3 -3l6 6M13 13l6 6M19 -3l-6 6M3 13l-6 6" stroke="#0a1130" stroke-width="2.6"/></pattern></defs></svg>`) + `
  <section class="block wrap"><h2>Today, in five parts</h2><p class="sub">Each part opens when you finish the one before it. Dawn comes up a little with every one.</p>
    <ol class="parts">${STEPS.map((s, i) => {
      const done = isDone(n, s.id), open = stepOpen(n, i);
      return `<li><button data-go="#/day/${n}/${s.id}" ${open ? '' : 'disabled'}>${arch(done ? 'done' : open ? 'now' : '')}<span><b>${s.name}</b><small>${s.about}</small></span><span class="state">${done ? 'Done' : open ? 'Open' : 'Locked'}</span></button></li>`;
    }).join('')}</ol></section>
  <section class="block wide"><h2>A lamp for every day</h2><p class="sub">Forty-nine weeks, seven days each. A missed day never puts out a lamp you have already lit.</p>
    <div class="year">${lampsOfTheYear()}<div class="row"><span><strong>${daysFinished()}</strong> of ${course.weeks * 7} lit</span><span><strong>${state.errors.length}</strong> in your error log</span></div></div></section>
  <footer class="wrap foot">Your progress is saved in this browser only. To move it to another device, copy a backup from the <a href="#/notebook">Notebook</a>.</footer>`;
  $$('.door:not([disabled])').forEach(b => b.onclick = () => location.hash = dayDone(b.dataset.day) ? `#/day/${b.dataset.day}/lecture` : `#/day/${b.dataset.day}/${nextStep(b.dataset.day).id}`);
  $$('[data-go]').forEach(b => b.onclick = () => location.hash = b.dataset.go);
}

/* ---------- lesson shell ---------- */
const VIEWS = {};
async function lesson(n, id) {
  if (!dayOpen(n)) return void (location.hash = '#/');
  if (id === 'complete') return dayDone(n) ? complete(n) : void (location.hash = '#/');
  const i = STEPS.findIndex(s => s.id === id);
  if (i < 0 || !stepOpen(n, i)) return void (location.hash = `#/day/${n}/${(nextStep(n) ?? STEPS[0]).id}`);
  const day = await loadDay(n);
  main.innerHTML = sky(doneCount(n), `${topbar}<div class="wrap head"><p class="where">Week ${Math.floor((n - 1) / 7)}, Day ${n}</p><h1>${esc(day.title)}</h1></div>`, 'strip') + `
    <nav class="steps" aria-label="Parts of today"><ol>${STEPS.map((s, k) => {
      const done = isDone(n, s.id), open = stepOpen(n, k);
      return `<li><button data-go="#/day/${n}/${s.id}" ${open ? '' : 'disabled'} ${s.id === id ? 'aria-current="step"' : ''}>${arch(done ? 'done' : open ? 'now' : '')}${s.name}</button></li>`;
    }).join('')}</ol></nav><div class="wrap part" id="part"></div>`;
  $$('[data-go]').forEach(b => b.onclick = () => location.hash = b.dataset.go);
  await VIEWS[id]($('#part'), day, n);
}
// The card at the end of a part. `ready` decides whether it is open.
function gate(n, id, ready, waiting) {
  const next = STEPS[STEPS.findIndex(s => s.id === id) + 1];
  return `<div class="gate ${ready ? 'open' : ''}" id="gate"><h3>${ready ? (next ? `${next.name} is ready to open` : 'That is the whole day') : 'Not open yet'}</h3>
    <p>${ready ? (next ? next.about + '.' : 'Five parts, all done.') : waiting}</p>
    <button class="btn ${ready ? 'lamp' : ''}" ${ready ? '' : 'disabled'}>${next ? `Open ${next.name}` : `Finish Day ${n}`}</button></div>`;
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

VIEWS.lecture = async (el, day, n) => {
  const base = `lessons/day-${pad3(n)}/`, t = await getJSON(base + 'transcript.json'), st = dayState(n);
  if (!el.isConnected) return;
  const heard = new Set(st.heard ?? []), need = Math.ceil(t.duration / HEARD_BUCKET * HEARD_NEEDED);
  const ready = () => isDone(n, 'lecture') || heard.size >= need;
  const waiting = () => `You have heard ${Math.floor(heard.size / need * 100)}% of what you need. Skipping ahead does not count.`;
  el.innerHTML = `<h2>Lecture</h2><p class="intro">${Math.round(t.duration / 60)} minutes, a teacher and a student. The words light up as they are spoken. Tap any sentence to jump to it.</p>
    <div class="files"><a href="${base}lecture.txt" download="Day ${n} lecture.txt">Download the text</a><a href="${base}lecture.mp3" download="Day ${n} lecture.mp3">Download the audio</a></div>
    <div class="script">${t.turns.map(x => x.h ? `<h3>${esc(x.h)}</h3>`
      : x.ar ? `<div class="verse"><p class="ar" lang="ar">${x.ar}</p><a href="https://quran.com/${x.ref.replace(':', '/')}" target="_blank" rel="noopener">Qur’an ${x.ref}</a></div>`
      : `<div class="turn ${x.w}"><div class="who">${x.w === 'A' ? 'Teacher' : 'Student'}</div><p>${x.s.map(s => s.p ? `<span class="yours" data-t="${s.t}">Your turn: answer aloud</span>` : `<span class="say" data-t="${s.t}">${esc(s.x)}</span>`).join(' ')}</p></div>`).join('')}</div>
    <h3>Sources</h3><ul>${day.sources.map(([a, b]) => `<li><a href="${esc(b)}" target="_blank" rel="noopener">${esc(a)}</a></li>`).join('')}</ul>
    ${gate(n, 'lecture', ready(), waiting())}
    ${isDone(n, 'lecture') ? '' : '<p style="margin-top:18px"><button class="hear" id="readit">I read all of it instead</button></p>'}`;
  setGate(n, 'lecture', ready(), waiting());
  if ($('#readit')) $('#readit').onclick = () => finish(n, 'lecture');

  audio = new Audio(base + 'lecture.mp3'); audio.preload = 'metadata';
  const a = audio, marks = $$('[data-t]', el), times = marks.map(m => +m.dataset.t);
  playerBox.hidden = false; document.body.classList.add('playing-room');
  playerBox.innerHTML = `<div class="wrap pl"><div class="btns"><button data-skip="-15" aria-label="Back 15 seconds">−15</button><button class="play" aria-label="Play">${ICON.play}</button><button data-skip="15" aria-label="Forward 15 seconds">+15</button></div>
    <div><input type="range" min="0" max="${t.duration}" step="1" value="0" aria-label="Position in the lecture"><div class="time"><span>0:00</span><span>${clock(t.duration)}</span></div></div>
    <button class="speed" aria-label="Playback speed">1×</button></div>`;
  const play = $('.play', playerBox), bar = $('input', playerBox), now = $('.time span', playerBox), speed = $('.speed', playerBox);
  const speeds = [1, 1.25, 1.5, 1.75, 0.85];
  const setSpeed = v => { a.defaultPlaybackRate = a.playbackRate = v; speed.textContent = v + '×'; state.speed = v; };
  setSpeed(state.speed ?? 1);
  speed.onclick = () => { setSpeed(speeds[(speeds.indexOf(a.playbackRate) + 1) % speeds.length]); save(); };
  const toggle = () => a.paused ? a.play().catch(() => toast('The audio could not start. Check your connection and try again.')) : a.pause();
  const jump = s => { a.currentTime = Math.max(0, Math.min(t.duration - .5, s)); };
  if (st.pos > 1 && st.pos < t.duration - 5) { a.addEventListener('loadedmetadata', () => jump(st.pos), { once: true }); bar.value = st.pos; now.textContent = clock(st.pos); }
  play.onclick = toggle;
  $$('[data-skip]', playerBox).forEach(b => b.onclick = () => jump(a.currentTime + +b.dataset.skip));
  bar.oninput = () => jump(+bar.value);
  marks.forEach(m => m.onclick = () => { jump(+m.dataset.t); if (a.paused) toggle(); });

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
    if (Date.now() - savedAt > 4000) { savedAt = Date.now(); st.pos = s; st.heard = [...heard]; save(); }
  };
  a.onseeked = () => { st.pos = a.currentTime; save(); };
  a.onended = () => { st.pos = 0; st.heard = [...heard]; save(); };
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: day.title, artist: 'Bayyinah', album: `Day ${n}`, artwork: [{ src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    const act = (k, f) => { try { navigator.mediaSession.setActionHandler(k, f); } catch { /* unsupported */ } };
    act('play', () => a.play()); act('pause', () => a.pause());
    act('seekbackward', () => jump(a.currentTime - 15)); act('seekforward', () => jump(a.currentTime + 15));
  }
};

/* ---------- 2. arabic ---------- */
let reciter = null, reciterBtn = null;
function stopReciter() { reciter?.pause(); reciter = null; if (reciterBtn) { reciterBtn.classList.remove('on'); reciterBtn.textContent = reciterBtn.dataset.label; reciterBtn = null; } }
function recite(btn, ref) {
  const same = reciterBtn === btn; stopReciter(); if (same) return;
  const [s, v] = ref.split(':');
  reciter = new Audio(`${RECITER}${pad3(s)}${pad3(v)}.mp3`); reciterBtn = btn;
  btn.dataset.label ??= btn.textContent; btn.classList.add('on'); btn.textContent = 'Stop';
  const mine = reciter, fail = () => { if (reciter === mine) { stopReciter(); toast('The recitation did not load. It needs an internet connection.'); } };
  mine.onended = () => { if (reciter === mine) stopReciter(); };
  mine.onerror = fail; mine.play().catch(e => { if (e.name !== 'AbortError') fail(); });
}
VIEWS.arabic = async (el, day, n) => {
  const st = dayState(n), A = day.arabic; st.words ??= [];
  const ready = () => isDone(n, 'arabic') || (st.words.length === A.words.length && st.matched && st.shadowed);
  const waiting = () => [st.words.length < A.words.length && 'open every word', !st.matched && 'finish the matching', !st.shadowed && 'recite Al-Fatihah along with the reciter'].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) + '.';
  const refresh = () => { save(); setGate(n, 'arabic', ready(), waiting()); };
  const words = () => A.words.map((w, i) => `<div class="word"><button data-w="${i}" aria-expanded="${st.words.includes(i)}"><span class="ar" lang="ar">${w.ar}</span>${
    st.words.includes(i) ? `<span class="mean">${esc(w.en)}</span><br>${esc(w.tr)}` : '<span class="hint">Guess first, then tap</span>'}</button>${
    st.words.includes(i) ? `<div class="more"><p class="ar" lang="ar">${w.ayah}</p><p>${esc(w.mean)} <a href="https://quran.com/${w.ref.replace(':', '/')}" target="_blank" rel="noopener">${w.ref}</a></p><p class="note">${esc(w.note)}</p><button class="hear" data-ref="${w.ref}">Hear the full ayah</button></div>` : ''}</div>`).join('');
  el.innerHTML = `<h2>Arabic</h2><p class="intro">${esc(A.intro)}</p><div class="words"></div>
    <h3>Match them</h3><p class="intro">Tap an Arabic word, then its meaning.</p><div class="match"><div>${shuffle([...A.words.keys()]).map(i => `<button class="ar" lang="ar" data-side="ar" data-i="${i}">${A.words[i].ar}</button>`).join('')}</div><div>${shuffle([...A.words.keys()]).map(i => `<button data-side="en" data-i="${i}">${esc(A.words[i].en)}</button>`).join('')}</div></div>
    <h3>Recite ${esc(A.shadow.name)}</h3><p class="intro">Play one ayah by Shaykh al-Husary, then say it back in the same rhythm. Three times each is plenty.</p>
    <ul class="ayat">${A.shadow.ayat.map((t, i) => `<li><button class="hear" data-ref="${A.shadow.surah}:${i + 1}" aria-label="Hear ayah ${i + 1}">Hear</button><span class="ar" lang="ar">${t}</span></li>`).join('')}</ul>
    <label class="check"><input type="checkbox" id="shadow" ${st.shadowed ? 'checked' : ''}><span>I recited it along with the reciter. A teacher’s ear is still the best correction for tajweed.</span></label>
    ${gate(n, 'arabic', false, '')}`;
  const drawWords = () => {
    $('.words', el).innerHTML = words();
    $$('[data-w]', el).forEach(b => b.onclick = () => { const i = +b.dataset.w; if (!st.words.includes(i)) { st.words.push(i); stopReciter(); drawWords(); $(`[data-w="${i}"]`, el).focus({ preventScroll: true }); refresh(); } });
    $$('[data-ref]', el).forEach(b => b.onclick = () => recite(b, b.dataset.ref));
  };
  drawWords(); refresh();
  let pick = null, left = A.words.length;
  $$('.match button', el).forEach(b => {
    if (st.matched) { b.classList.add('ok'); b.disabled = true; return; }
    b.onclick = () => {
      if (!pick || pick.dataset.side === b.dataset.side) { pick?.classList.remove('pick'); pick = b; b.classList.add('pick'); return; }
      const other = pick; pick = null; other.classList.remove('pick');
      const good = other.dataset.i === b.dataset.i;
      [other, b].forEach(x => { x.classList.add(good ? 'ok' : 'bad'); if (good) x.disabled = true; else setTimeout(() => x.classList.remove('bad'), 400); });
      if (good && --left === 0) { st.matched = true; toast('All five matched'); refresh(); }
    };
  });
  $('#shadow').onchange = e => { st.shadowed = e.target.checked; refresh(); };
};

/* ---------- 3. practice ---------- */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KINDS = ['steady', 'heavy', 'free'];
const PLANS = { steady: 'The full lesson, about an hour, at a fixed time.', heavy: 'Keep the pulse: 10 minutes of audio, due cards, 3 questions, 1 spoken sentence.', free: 'The full lesson, then the thick book for as long as it stays sweet.' };
VIEWS.practice = async (el, day, n) => {
  const st = dayState(n), P = day.practice; st.plan ??= Array(7).fill(null);
  const ready = () => isDone(n, 'practice') || (st.plan.every(Boolean) && st.book);
  const waiting = () => [!st.plan.every(Boolean) && 'mark all seven days', !st.book && 'read your two pages'].filter(Boolean).join(' and ').replace(/^./, c => c.toUpperCase()) + '.';
  el.innerHTML = `<h2>Diagnose your week</h2><p class="intro">Decide now, while you are calm, so that tired you does not have to. Tap a day to change it: steady, heavy, then free.</p>
    <div class="cal"></div><ul class="plan"></ul>
    <h3>Flashcards</h3><p class="intro">Say the answer before you open each one. The download imports straight into Anki.</p>
    <div class="cards">${P.cards.map(c => `<details><summary>${esc(c[0])}</summary><p>${esc(c[1])}</p></details>`).join('')}</div>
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
  $('#anki').onclick = () => download(`Day ${n} Anki cards.txt`, '#separator:tab\n#deck:Course\n' + P.cards.map(c => c.join('\t')).join('\n'));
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
  el.innerHTML = `<h2>Recall</h2><p class="intro">Without looking back. Short and clumsy is fine: the effort is the point. Your words stay in this browser and go into your Notebook.</p>
    ${fields.map((f, i) => `<label class="field">${esc(f)}<textarea data-f="${i}" rows="2">${esc(st.recall[i])}</textarea></label>`).join('')}${gate(n, 'recall', false, '')}`;
  const upd = () => setGate(n, 'recall', ready(), 'Write a few words in each box.');
  $$('textarea', el).forEach(t => t.oninput = () => { st.recall[+t.dataset.f] = t.value; save(); upd(); });
  upd();
};

/* ---------- day complete ---------- */
async function complete(n) {
  const st = dayState(n), more = n < course.published;
  const msg = `Bayyinah: I finished Day ${n} (quiz ${st.score}/5). Please unlock Day ${n + 1}.`;
  main.innerHTML = sky(5, `${topbar}<div class="wrap hero"><p class="where">Week ${Math.floor((n - 1) / 7)}, Day ${n}</p><h1>The sun is up</h1>
    <p class="lead">Day ${n} is complete. One more lamp is lit, and it stays lit.</p>
    <div class="stats"><div><b>${st.score}/5</b>quiz</div><div><b>${st.words?.length ?? 0}</b>new words</div><div><b>${daysFinished()}</b>${daysFinished() === 1 ? 'day' : 'days'} lit</div></div>
    ${more ? `<a class="btn lamp" href="#/day/${n + 1}/lecture">Open Day ${n + 1}</a>` : `<div class="ask"><p>Day ${n + 1} has not been uploaded. To unlock it, send this to Claude:</p><p class="msg">${esc(msg)}</p><button class="btn lamp" id="ask">Copy the message</button></div>`}
    <a class="plain" href="#/">Back to the doors</a></div>`, 'finale');
  if ($('#ask')) $('#ask').onclick = () => copy(msg, 'Copied. Paste it into your Claude chat.');
}

/* ---------- notebook ---------- */
async function notebook() {
  const notes = Object.entries(state.days).filter(([, d]) => d.recall?.some(Boolean));
  main.innerHTML = sky(1, `${topbar}<div class="wrap head"><h1 style="margin-top:26px">Notebook</h1></div>`, 'strip') + `<div class="wrap part">
    <h2>Error log</h2><p class="intro">The most useful page here. Come back to each one after 1, 3, 7 and 21 days.</p>
    ${state.errors.length ? state.errors.slice().reverse().map(e => `<div class="entry"><p><b>${esc(e.q)}</b></p><p class="l">Day ${esc(e.day)}. You said “${esc(e.mine)}”, ${esc(e.sure)}% sure.</p><p>Right answer: ${esc(e.right)}. ${esc(e.why)}</p></div>`).join('') : '<p class="entry l">Empty so far. Missed quiz questions will appear here.</p>'}
    <h3>Recall notes</h3>${notes.length ? notes.map(([n, d]) => `<div class="entry"><p><b>Day ${esc(n)}</b></p>${d.recall.filter(Boolean).map(r => `<p>${esc(r)}</p>`).join('')}</div>`).join('') : '<p class="entry l">Your notes from the Recall part will appear here.</p>'}
    <h3>Move or back up your progress</h3><p class="intro">Progress lives in this browser. Copy a backup here, then paste it on your other device.</p>
    <p style="margin-top:16px"><button class="btn quiet" id="out">Copy my backup</button></p>
    <label class="field">Restore from a backup<textarea id="in" placeholder="Paste a backup here"></textarea></label>
    <p style="margin-top:12px"><button class="btn quiet" id="restore">Restore</button></p></div>`;
  $('#out').onclick = () => copy(JSON.stringify(state), 'Backup copied');
  $('#restore').onclick = () => {
    let s; try { s = JSON.parse($('#in').value); } catch { /* handled below */ }
    if (!validState(s)) return toast('That does not look like a backup. Copy the whole text and try again.');
    if (confirm('Replace the progress in this browser with the backup?')) { state = s; save(); toast('Progress restored'); location.hash = '#/'; }
  };
}

/* ---------- routing ---------- */
const cache = {};
async function getJSON(u) { return cache[u] ??= await fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }); }
const loadDay = n => getJSON(`lessons/day-${pad3(n)}/day.json`);
let course;
async function route() {
  stopAudio();
  try {
    course ??= await getJSON('course.json');
    const [, page, n, step] = location.hash.split('/');
    if (page === 'day') await lesson(+n, step); else if (page === 'notebook') await notebook(); else await home();
    scrollTo({ top: 0, behavior: 'instant' }); main.focus({ preventScroll: true });
  } catch (e) {
    console.error(e);
    main.innerHTML = '<p class="boot">The lesson did not load. Check your connection.<br><br><button class="btn" onclick="location.reload()">Try again</button></p>';
  }
}
addEventListener('hashchange', route);
route();
