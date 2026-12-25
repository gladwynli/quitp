'use strict';
/* Core: state, helpers, tab screens, render loop. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let S = blankState();
let tab = 'home';
let communityTab = 'forum';
let communitySort = 'new';

/* Saves locally and to the account (see auth.js). */
function save() { persist(); }

/* ---------- derived values ---------- */
const today = () => dayKey(Date.now());
const elapsed = () => Math.max(0, Date.now() - S.startAt);
const streakDays = () => Math.floor(elapsed() / DAY);
const bestDays = () => Math.max(S.best, streakDays());
const cleanDays = () => Math.max(0, Math.round((Date.now() - S.firstDay) / DAY) - S.relapses.length);   // every day since joining, less one per relapse
const rewirePct = () => Math.min(100, elapsed() / (GOAL_DAYS * DAY) * 100);
const quitDate = () => new Date(S.startAt + GOAL_DAYS * DAY);
const currentOrb = () => [...ORBS].reverse().find(o => streakDays() >= o.days) || ORBS[0];
const nextOrb = () => ORBS.find(o => o.days > streakDays());
/* The 30-day challenge: day 1 is the first day of the streak; it is complete after 30 full days. */
const challengeDone = () => streakDays() >= GOAL_DAYS;
const challengeDay = () => Math.min(GOAL_DAYS, streakDays() + 1);
const currentStage = () => STAGES.find(s => challengeDay() <= s[1]) || STAGES[STAGES.length - 1];
const todos = () => (S.todos[today()] = S.todos[today()] || {});
const fmtDate = (d, o) => new Date(d).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric', year: 'numeric' });

function ago(t) {
  const m = Math.max(1, Math.round((Date.now() - t) / MIN));
  if (m < 60) return m + 'm ago';
  if (m < 60 * 24) return Math.round(m / 60) + 'h ago';
  return Math.round(m / 1440) + 'd ago';
}

function dayStatus(t) {
  const k = dayKey(t);
  if (k > today()) return 'future';
  if (t < S.firstDay && k !== dayKey(S.firstDay)) return 'none';
  if (S.relapses.some(r => dayKey(r.at) === k)) return 'relapse';
  return 'clean';
}

/* ---------- small UI pieces ---------- */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-2.5 0-4-1-5.5-3L3 15a1.6 1.6 0 0 1 2.6-1.8L8 15.5"/>',
  leaf: '<path d="M5 19c0-9 5-14 15-15 0 10-5 15-13 15"/><path d="M5 19c3-5 6-8 10-10"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.800 7L4 20l1.200-4.500A8 8 0 1 1 21 12z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 21h8"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  heart: '<path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
  alert: '<path d="M10.300 3.900 1.800 18a2 2 0 0 0 1.700 3h17a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z"/><path d="M12 9v4M12 17h.01"/>',
  loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  cloud: '<path d="M7 18a4.500 4.500 0 0 1-.500-9A6 6 0 0 1 18 10.500 3.800 3.800 0 0 1 17.500 18z"/>',
  sprout: '<path d="M12 21v-9"/><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 9c0-3 2.500-5 7-5 0 3.500-2.500 5-7 5z"/>',
  wave: '<path d="M2 12c2.500-4 5-4 7.500 0s5 4 7.500 0 3.500-3 5-1"/><path d="M2 18c2.500-4 5-4 7.500 0s5 4 7.500 0 3.500-3 5-1"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
  spark: '<path d="M10 4 11.800 9.200 17 11l-5.200 1.800L10 18l-1.800-5.200L3 11l5.200-1.800z"/><path d="M18.500 3v4M16.500 5h4M19 16v3M17.500 17.500h3"/>',
  sound: '<path d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  pause: '<path d="M8.500 5v14M15.500 5v14"/>',
};
/* For a card that is tapped like a button but isn't one: reachable by keyboard and announced as a button. */
const TAP = 'role="button" tabindex="0"';
const icon = (n, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* size: a number of pixels, or any CSS length ('13.2cqw'). */
function orbHTML(o, size, cls = '') {
  return `<div class="orb ${cls}" style="--c1:${o.c[0]};--c2:${o.c[1]};--c3:${o.c[2]};--size:${typeof size === 'number' ? size + 'px' : size}"></div>`;
}

function memberCard(days) {
  return `<div class="mcard">
    <div class="mcard-top"><span class="logo sm">Untempted</span></div>
    <div class="mcard-mid"><div class="mcard-label">Active streak</div><div class="mcard-days">${days} ${days === 1 ? 'day' : 'days'}</div></div>
    <div class="mcard-bot"><div><div class="mcard-label">Name</div><div>${esc(S.name)}</div></div><div><div class="mcard-label">Free since</div><div>${fmtDate(S.startAt, { month: '2-digit', year: '2-digit' })}</div></div></div>
  </div>`;
}

let toastTimer;
/* action: [label, data-act] adds one button to the toast, e.g. Undo. */
function toast(msg, { action = null, ms = 2400 } = {}) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button" data-act="${action[1]}">${esc(action[0])}</button>` : '');
  t.classList.toggle('has-act', !!action);
  t.classList.add('in');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('in'), ms);
}

function ringSVG(pct, size = 190, stroke = 14) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs><linearGradient id="rg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7b45ee"/><stop offset="1" stop-color="#43dcf0"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#rg)" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  </svg>`;
}

function barChart(vals, labels, color = '#7b45ee') {
  const w = 320, h = 120, max = Math.max(1, ...vals), bw = w / vals.length;
  return `<svg class="chart" viewBox="0 0 ${w} ${h + 18}" role="img" aria-label="Bar chart">
    ${vals.map((v, i) => {
      const bh = Math.max(3, v / max * h);
      return `<rect x="${i * bw + bw * .2}" y="${h - bh}" width="${bw * .6}" height="${bh}" rx="${Math.min(5, bw * .3)}" fill="${color}" opacity="${v ? .55 + .45 * v / max : .25}"/>
        ${labels[i] ? `<text x="${i * bw + bw / 2}" y="${h + 14}" text-anchor="middle">${labels[i]}</text>` : ''}`;
    }).join('')}
  </svg>`;
}

/* ---------- screens ---------- */
/* Community is hidden until there are people to fill it. To bring it back, add ['community', 'Community', 'users'] here. */
const TABS = [['home', 'Home', 'home'], ['challenge', 'Challenge', 'target'], ['library', 'Library', 'book'], ['profile', 'Profile', 'user']];

/* This week, Monday to Sunday. A tick is a day that ended clean; a cross is a day with a relapse.
   Today stays open (a ring) until it is over. */
function weekRow() {
  const now = new Date(), dow = (now.getDay() + 6) % 7;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow, 12);
  let clean = 0;
  const days = 'MTWTFSS'.split('').map((l, i) => {
    const t = mon.getTime() + i * DAY, st = dayStatus(t), isToday = dayKey(t) === today();
    const ended = st === 'clean' && !isToday;
    if (ended) clean++;
    return `<div class="wday ${st} ${isToday ? 'today' : ''}"><span class="wdot">${st === 'relapse' ? icon('x', 14) : ended ? icon('check', 14) : ''}</span><span class="wl">${l}</span></div>`;
  }).join('');
  return `<div class="week" role="img" aria-label="This week: ${clean} clean ${clean === 1 ? 'day' : 'days'} so far">${days}</div>`;
}

/* The day's checklist: three things, each of which shows up somewhere else in the app. The pledge and the mood take
   seconds. The one in between is the next unread lesson, and the journal once the lessons run out.
   Each item: id saved in S.todos, label, what tapping it does, and for the lesson its id and title. */
function todoItems() {
  const third = thirdTask(LESSONS.map(l => l.id), S.lessonsDone, !!todos().lesson);
  const next = third.next && LESSONS.find(l => l.id === third.next);
  return [
    { id: 'pledge', label: 'Make today’s pledge', act: 'pledge' },
    third.id === 'lesson'
      ? { id: 'lesson', label: 'Read today’s lesson', act: 'open-lesson', lesson: next ? next.id : '', sub: next ? next.title : '' }
      : { id: 'journal', label: 'Write a line in your journal', act: 'open-journal' },
    { id: 'checkin', label: 'How are you feeling?', act: '' },
  ];
}
const MOOD_FACES = ['😣', '😕', '😐', '🙂', '😄'], MOOD_NAMES = ['Very low', 'Low', 'Okay', 'Good', 'Great'];

function homeScreen() {
  const [big, small] = timerParts(elapsed()), orb = currentOrb(), td = todos(), stage = currentStage();
  const items = todoItems(), doneN = items.filter(i => td[i.id]).length;
  const pledged = !!S.pledges[today()];
  return `
  <header class="topbar">
    <div class="logo mob-only">Untempted</div>
    <h2 class="title desk-only">Welcome back, ${esc(S.name)}</h2>
  </header>
  <div class="home-grid"><div class="home-main">
  ${weekRow()}
  <section class="hero">
    <button class="orb-wrap ringed" data-act="open-orbs" aria-label="Your orb: ${orb.name}. See all orbs">${ringSVG(rewirePct(), 214, 6)}${orbHTML(orb, 178)}</button>
    <p class="hero-label">You’ve been free for</p>
    <h1 class="hero-big" data-t="big">${big}</h1>
    <div class="hero-pill" data-t="small">${small}</div>
  </section>
  <div class="actions">
    <button data-act="pledge" class="${pledged ? 'done' : ''}"><span>${icon(pledged ? 'check' : 'hand', 22)}</span>${pledged ? 'Pledged' : 'Pledge'}</button>
    <button data-act="breathe"><span>${icon('leaf', 22)}</span>Breathe</button>
    <button data-act="open-journal"><span>${icon('pen', 22)}</span>Journal</button>
  </div>
  <button class="relapse-btn" type="button" data-act="reset">${icon('reset', 16)}I relapsed</button>
  </div><div class="home-side">

  <section class="card">
    <div class="row between"><h3>Today’s checklist</h3>${doneN === items.length ? `<span class="all-done sm">${icon('check', 14)}All done</span>` : `<span class="muted sm">${doneN}/${items.length} done</span>`}</div>
    ${todoList()}
  </section>

  <section class="card challenge" data-act="open-challenge" ${TAP}>
    <div class="row between"><h3>30-day challenge</h3><b class="accent">${challengeDone() ? 'Complete' : `Day ${challengeDay()} of ${GOAL_DAYS}`}</b></div>
    <div class="bar"><i style="width:${rewirePct()}%"></i></div>
    <div class="row between"><span class="muted sm">${challengeDone() ? '30 days free. You did it.' : `${stage[2]} · free by <b>${fmtDate(quitDate(), { month: 'short', day: 'numeric' })}</b>`}</span>${icon('chev', 16)}</div>
  </section>

  ${nextOrbCard()}

  </div></div>
  <div class="panic-space"></div>`;
}

/* Home: the orb being worked toward, how long until it and how far along. Opens the orbs page. Nothing after the last orb. */
function nextOrbCard() {
  const next = nextOrb();
  if (!next) return '';
  return `<section class="card nextorb" data-act="open-orbs" ${TAP}>
    ${orbHTML(next, 44, 'still')}
    <div class="nextorb-tx">
      <div class="row between"><h3>Next orb: ${next.name}</h3><span class="muted sm" data-t="orbleft" data-days="${next.days}">${timeToGo(next.days * DAY - elapsed())} to go</span></div>
      <div class="bar thin"><i style="width:${(orbProgress(elapsed(), currentOrb().days, next.days) * 100).toFixed(1)}%"></i></div>
    </div>
  </section>`;
}

/* The four stages of the challenge, with the orbs unlocked along the way. */
/* The path: 30 numbered stops in rows of six. Each row runs the other way to the one above, so the line
   goes across, drops down, and comes back. Stops you have reached open that day's note. A day that unlocks
   an orb shows the orb itself: lit once earned, ringed while it is the next one, grey until then. */
function challengePath() {
  const d = streakDays();
  const W = 360, H = 324, X0 = 34, STEP = (W - 2 * X0) / 5, Y0 = 34, GAP = 64, RAD = 19;      // drawing units; the box scales as one piece
  const pos = k => { const r = Math.floor(k / 6), j = k % 6; return [X0 + (r % 2 ? 5 - j : j) * STEP, Y0 + r * GAP]; };
  const f = v => v.toFixed(1);
  let lines = '', stops = '';
  for (let k = 0; k < GOAL_DAYS; k++) {
    const n = k + 1, [x, y] = pos(k), { done, here, orb, state } = pathStop(n, d, GOAL_DAYS, ORBS);
    if (k < GOAL_DAYS - 1) {                                    // the piece of line from this stop to the next, edge to edge
      const [x2, y2] = pos(k + 1), dx = Math.sign(x2 - x) * RAD, dy = Math.sign(y2 - y) * RAD;
      lines += `<line class="${d >= n ? 'walked' : ''}" x1="${f(x + dx)}" y1="${f(y + dy)}" x2="${f(x2 - dx)}" y2="${f(y2 - dy)}"/>`;
    }
    const cls = `trail-node ${done ? 'done' : here ? 'now' : ''} ${orb ? `orbstop ${state}` : ''}`;
    const at = `style="left:${f(x / W * 100)}%;top:${f(y / H * 100)}%"`;
    const what = `Day ${n}${done ? ', done' : here ? ', today' : ', locked'}${!orb ? '' : state === 'earned' ? `, ${orb.name} orb unlocked` : `, unlocks the ${orb.name} orb`}`;
    const face = orb ? `${orbHTML(orb, '13.2cqw', state === 'locked' ? 'still dim' : 'still')}<b>${n}</b>` : n;      // 13.2cqw: the stop's own width (see .orbstop)
    stops += done || here ? `<button type="button" class="${cls}" ${at} data-act="open-day" data-day="${n}" aria-label="${what}. Read this day’s note">${face}</button>`
      : `<span class="${cls}" ${at} title="${what}">${face}</span>`;
  }
  return `<div class="trail">
    <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${lines}</svg>
    ${stops}
  </div>
  <div class="trail-key"><span><i class="done"></i>Done</span><span><i class="now"></i>Today</span><span><i class="orbk"></i>New orb</span></div>`;
}

/* Five faces, one tap. `picked` is 1 to 5, or nothing. */
function moodRow(picked, act = 'mood') {
  return `<div class="moods">${MOOD_FACES.map((e, i) => `<button type="button" class="${picked === i + 1 ? 'on' : ''}" data-act="${act}" data-v="${i + 1}" aria-label="${MOOD_NAMES[i]}" aria-pressed="${picked === i + 1}">${e}</button>`).join('')}</div>`;
}

/* The day's checklist. A row that isn't done opens the thing that does it. */
function todoList() {
  const td = todos();
  return `<ul class="todo">${todoItems().map(({ id, label, act, lesson, sub }) => {
    const done = !!td[id], opens = act && !done;
    const row = `<span class="tick">${done ? icon('check', 14) : ''}</span><span class="todo-tx">${label}${sub && !done ? `<small>${esc(sub)}</small>` : ''}</span>${opens ? icon('chev', 16) : ''}`;
    if (id === 'checkin') return `<li class="has-moods ${done ? 'done' : ''}"><div class="todo-row">${row}</div>${moodRow(S.checkins[today()])}</li>`;
    return `<li class="${done ? 'done' : ''}" ${opens ? `data-act="${act}" ${lesson ? `data-id="${lesson}"` : ''} ${TAP}` : ''}>${row}</li>`;
  }).join('')}</ul>`;
}

/* The Mood card: the face picked on each day of last week and this week, Monday to Sunday like the calendar beside it.
   A day with no check-in shows its date instead. Underneath, the face picked most often this week. */
function moodCard() {
  const now = new Date(), dow = (now.getDay() + 6) % 7;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow - 7, 12).getTime();      // Monday of last week
  const thisWeek = [];
  let cells = '', any = false;
  for (let i = 0; i < 14; i++) {
    const t = start + i * DAY, k = dayKey(t), v = S.checkins[k];
    const date = new Date(t).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    if (v) { any = true; if (i >= 7) thisWeek.push(v); }
    cells += `<i class="${v ? 'face' : k > today() ? 'future' : ''} ${k === today() ? 'today' : ''}" role="img" aria-label="${date}: ${v ? MOOD_NAMES[v - 1] : 'no check-in'}">${v ? MOOD_FACES[v - 1] : new Date(t).getDate()}</i>`;
  }
  const top = commonMood(thisWeek);
  const line = top ? `This week: ${thisWeek.length > 1 ? 'mostly ' : ''}${MOOD_FACES[top - 1]} ${MOOD_NAMES[top - 1].toLowerCase()}`
    : any ? 'No check-ins yet this week.' : 'Pick a face on Home each day and it shows up here.';
  return `<section class="card">
    <div class="row between"><h3>Mood</h3><span class="muted sm">Last 2 weeks</span></div>
    <div class="cal moodcal"><b>M</b><b>T</b><b>W</b><b>T</b><b>F</b><b>S</b><b>S</b>${cells}</div>
    <p class="${top ? 'mood-line' : 'muted'}">${line}</p>
  </section>`;
}

/* Challenge tab: one big card for the challenge itself (the day you are on beside the 30 stops), the pact with
   friends under it (js/pact.js), then the record behind it. */
function challengeScreen() {
  const d = streakDays(), done = challengeDone(), stage = currentStage(), next = nextOrb();
  const plural = n => n === 1 ? 'day' : 'days';
  const urgeVals = [], urgeLabels = [];
  for (let i = 13; i >= 0; i--) { const t = Date.now() - i * DAY; urgeVals.push(S.urges[dayKey(t)] || 0); urgeLabels.push(i % 2 ? '' : new Date(t).getDate()); }
  const trig = {};
  S.relapses.forEach(r => { const t = TRIGGER_RENAMED[r.trigger] || r.trigger; trig[t] = (trig[t] || 0) + 1; });
  const trigMax = Math.max(1, ...Object.values(trig));

  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
  let cal = '';
  for (let i = 0; i < lead; i++) cal += '<i class="pad"></i>';
  for (let n = 1; n <= dim; n++) {
    const t = new Date(y, m, n, 12).getTime();
    cal += `<i class="${dayStatus(t)} ${dayKey(t) === today() ? 'today' : ''}">${n}</i>`;
  }

  const head = done
    ? `<div class="ch-info done">
        ${orbHTML(ORBS.find(o => o.days === GOAL_DAYS) || currentOrb(), 96)}
        <div class="ch-day"><b>You did it.</b></div>
        <p class="muted">${GOAL_DAYS} days free. The challenge is complete, and you’re on day ${d + 1}.</p>
      </div>`
    : `<div class="ch-info">
        <div class="ch-day"><b>Day ${challengeDay()}</b><span>of ${GOAL_DAYS}</span></div>
        <div class="bar"><i style="width:${rewirePct()}%"></i></div>
        <p class="ch-focus">${DAY_NOTES[challengeDay() - 1]}</p>
        ${next ? `<button type="button" class="ch-nextorb" data-act="open-orbs">${orbHTML(next, 44, 'still')}<span><b>${next.name} in ${next.days - d} ${plural(next.days - d)}</b><small>Your next orb</small></span></button>` : ''}
        <p class="muted sm">Free by <b>${fmtDate(quitDate(), { month: 'short', day: 'numeric' })}</b>. A relapse restarts the count.</p>
      </div>`;

  /* After day 30 the goal moves on to the next orb: 45, 60, 90, 180 days. */
  let after = '';
  if (done && next) {
    const from = currentOrb().days, later = ORBS.filter(o => o.days > next.days);
    after = `<section class="card ch-next">
        <div class="row between"><h3>Next: ${next.days} days</h3><span class="muted sm">${next.days - d} ${plural(next.days - d)} to go</span></div>
        <div class="bar"><i style="width:${Math.min(100, (d - from) / (next.days - from) * 100)}%"></i></div>
        <div class="row">${orbHTML(next, 40, 'still')}<p class="muted sm">Reach day ${next.days} to unlock <b>${next.name}</b>.${later.length ? ` After that: ${later.map(o => `${o.name} at ${o.days}`).join(', ')}.` : ''}</p></div>
      </section>`;
  } else if (done) {
    after = `<section class="card ch-next"><h3>Every orb unlocked</h3><p class="muted sm">There’s no next milestone. Every day from here is yours.</p></section>`;
  }

  return `
  <header class="topbar"><h2 class="title">30-day challenge</h2><button class="iconbtn" data-act="open-orbs" aria-label="Your orbs">${icon('trophy')}</button></header>
  <section class="card ch-hero">
    ${head}
    <div class="ch-path" role="group" aria-label="Your path: the 30 days, one stop each">${challengePath()}</div>
  </section>
  ${pactCard()}
  ${after}
  <div class="ch-record">
  <div class="stats three">
    <div class="stat"><b>${cleanDays()}</b><span>Clean days</span></div>
    <div class="stat"><b>${bestDays()}</b><span>Best streak</span></div>
    <div class="stat"><b>${Object.keys(S.pledges).length}</b><span>Pledges made</span></div>
  </div>
  <section class="card quit challenge" data-act="open-unwrapped" ${TAP}>
    <div><div class="quit-date">Your Unwrapped</div><p class="muted sm">${bestDays() >= GOAL_DAYS ? 'What it cost you, and what you’ve taken back.' : `What it cost you. The full story unlocks on day ${GOAL_DAYS}.`}</p></div>
    ${icon('spark', 30)}
  </section>
  </div>
  <div class="ch-more">
  <section class="card">
    <div class="row between"><h3>${now.toLocaleDateString(undefined, { month: 'long' })}</h3><span class="legend"><i class="clean"></i>Clean<i class="relapse"></i>Relapse</span></div>
    <div class="cal"><b>M</b><b>T</b><b>W</b><b>T</b><b>F</b><b>S</b><b>S</b>${cal}</div>
  </section>
  <section class="card">
    <h3>What trips you up</h3>
    ${Object.entries(trig).sort((a, b) => b[1] - a[1]).map(([n, c]) => `<div class="benefit"><div class="row between"><span>${esc(n)}</span><span class="muted sm">${c}×</span></div><div class="bar thin"><i style="width:${c / trigMax * 100}%;background:var(--red)"></i></div></div>`).join('') || '<p class="muted">No relapses logged. If one happens, what set it off shows up here.</p>'}
  </section>
  <section class="card"><div class="row between"><h3>Urges</h3><span class="muted sm">Last 14 days</span></div>${urgeVals.some(Boolean) ? barChart(urgeVals, urgeLabels) : '<p class="muted">No urges logged in the last two weeks.</p>'}</section>
  ${moodCard()}
  </div>`;
}

/* Card colour for each breathing exercise (hue in degrees). */
const BREATH_HUES = { calm: 172, box: 262, surf: 212 };

/* Each kind of thing has its own shape: breathing is cards with an orb, lessons are rows with a square symbol, sounds are round players. */
function libraryScreen() {
  const next = LESSONS.find(l => !S.lessonsDone.includes(l.id)) || LESSONS[0];
  return `
  <header class="topbar"><h2 class="title">Library</h2></header>
  <h4 class="sect first">Breathe</h4>
  <div class="breaths">${EXERCISES.map(x => {
    const cycle = x.phases.reduce((n, ph) => n + ph[1], 0), mins = Math.round(x.total / 30) / 2;   // to the nearest half minute
    return `<button class="breath" data-act="breathe" data-id="${x.id}" style="--h:${BREATH_HUES[x.id] || 265};--cycle:${cycle}s">
      <span class="breath-orb" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="tag">${mins} min</span>
      <b>${x.name}</b>
      <small>${x.sub}</small>
      <span class="breath-go">${icon('play', 14)} Start</span>
    </button>`;
  }).join('')}</div>
  <div class="row between sect-row lib-head"><h4 class="sect">Lessons</h4><span class="lib-prog"><span class="bar thin"><i style="width:${S.lessonsDone.length / LESSONS.length * 100}%"></i></span><span class="muted sm">${S.lessonsDone.length} of ${LESSONS.length} read</span></span></div>
  <section class="feature" data-act="open-lesson" data-id="${next.id}" style="--h:${next.hue}" ${TAP}>
    <span class="feature-ic">${icon(LESSON_ICONS[next.cat] || 'book', 34)}</span>
    <div class="feature-tx"><span class="tag">${S.lessonsDone.includes(next.id) ? 'Read again' : 'Up next'} · ${next.cat} · ${next.min} min</span><h3>${next.title}</h3></div>
    <span class="feature-go">${icon('play', 16)} Start lesson</span>
  </section>
  <div class="lessons">${LESSONS.map(l => {
    const read = S.lessonsDone.includes(l.id);
    return `<button class="lesson ${read ? 'read' : ''}" data-act="open-lesson" data-id="${l.id}" style="--h:${l.hue}">
    <span class="lesson-ic">${icon(LESSON_ICONS[l.cat] || 'book', 28)}</span>
    <span class="lesson-tx"><span class="tag">${l.cat} · ${read ? 'Read' : l.min + ' min'}</span><b>${l.title}</b></span>
    <span class="lesson-go">${icon(read ? 'check' : 'chev', read ? 14 : 18)}</span></button>`;
  }).join('')}</div>
  <h4 class="sect">Sounds</h4>
  <div class="sounds">${SOUNDS.map(x => {
    const on = playing === x.id;
    return `<button class="sound ${on ? 'playing' : ''}" data-act="sound" data-id="${x.id}">
    <span class="sound-ic">${icon(on ? 'x' : 'play', 20)}</span>
    <span class="item-tx"><b>${x.name}</b><small>${on ? 'Playing — tap to stop' : x.sub}</small></span>
    <span class="sound-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></button>`;
  }).join('')}</div>`;
}

/* Community data comes from the server; it is not part of S. */
let FEED = null, BOARD = null, STATS = null, COMM_ERR = false, COMM_LOADING = null;

function loadCommunity() {
  return COMM_LOADING || (COMM_LOADING = fetchCommunity().finally(() => { COMM_LOADING = null; }));
}
async function fetchCommunity() {
  try {
    const [feed, board, stats] = await Promise.all([DB.feed(communitySort), DB.leaderboard(), DB.stats()]);
    FEED = feed; BOARD = board; STATS = stats; COMM_ERR = false;
  } catch (e) {
    COMM_ERR = true; FEED = FEED || []; BOARD = BOARD || []; STATS = STATS || { members: 0, postsToday: 0 };
  }
  if (tab === 'community') render(true);
  refreshOverlays();
}

const avatarHue = name => (name.length * 47 + name.charCodeAt(0) * 13) % 360;
const boardRow = u => `<div class="brow ${u.me ? 'me' : ''}"><span class="rank ${u.rank <= 3 ? 'top' : ''}">${u.rank}</span><span class="avatar" style="--h:${avatarHue(u.username)}">${esc(u.username[0].toUpperCase())}</span><span class="bname">${esc(u.username)}${u.me ? ' <em>you</em>' : ''}</span><b>${u.days}d</b></div>`;

function communityScreen() {
  if (FEED === null) { loadCommunity(); }
  const loading = FEED === null;
  const rows = BOARD || [];
  let body;
  if (loading) body = '<p class="empty muted">Loading…</p>';
  else if (communityTab === 'forum') {
    body = `<div class="seg sm"><button class="${communitySort === 'new' ? 'on' : ''}" data-act="csort" data-v="new">New</button><button class="${communitySort === 'top' ? 'on' : ''}" data-act="csort" data-v="top">Top</button></div>
    ${COMM_ERR ? '<p class="empty muted">Couldn’t load the community. Check your connection and try again.</p>' : ''}
    ${FEED.map(postCard).join('') || (COMM_ERR ? '' : '<p class="empty muted">No posts yet. Be the first to share a win, a question or a tip.</p>')}`;
  } else {
    body = `<div class="board">${rows.map(boardRow).join('') || '<p class="empty muted">No members yet.</p>'}</div>`;
  }
  const top = rows.filter(u => u.rank <= 7), me = rows.find(u => u.me && u.rank > 7);
  return `
  <header class="topbar"><h2 class="title">Community</h2><button class="iconbtn solid" data-act="compose" aria-label="New post">${icon('plus')}</button></header>
  <div class="comm-grid"><div class="comm-main">
  <div class="cstats"><div><b>${STATS ? STATS.members.toLocaleString() : '–'}</b><span>members</span></div><div><b>${STATS ? STATS.postsToday : '–'}</b><span>posts today</span></div><div><b>${FEED ? FEED.filter(p => p.mine).length : '–'}</b><span>by you</span></div></div>
  <div class="seg"><button class="${communityTab === 'forum' ? 'on' : ''}" data-act="ctab" data-v="forum">Forum</button><button class="${communityTab === 'board' ? 'on' : ''}" data-act="ctab" data-v="board">Leaderboard</button></div>
  ${body}
  </div>
  <aside class="comm-side desk-only">
    <h4 class="sect">Top streaks</h4>
    <div class="board">${top.map(boardRow).join('')}${me ? boardRow(me) : ''}</div>
    <button class="btn ghost" data-act="ctab" data-v="board">Full leaderboard</button>
  </aside></div>`;
}

function postCard(p) {
  return `<article class="post" data-act="open-post" data-id="${p.id}" ${TAP}>
    <div class="post-head"><span class="avatar" style="--h:${avatarHue(p.author)}">${esc(p.author[0].toUpperCase())}</span><span><b>${esc(p.author)}</b><small>${p.author_days} day streak · ${ago(Date.parse(p.created_at))}</small></span><span class="ptag ${esc(p.tag.toLowerCase())}">${esc(p.tag)}</span></div>
    <h3>${esc(p.title)}</h3><p>${esc(p.body)}</p>
    <div class="post-foot"><button class="vote ${p.voted ? 'on' : ''}" data-act="vote" data-id="${p.id}" aria-pressed="${p.voted}">${icon('up', 16)} ${p.votes}</button><span>${icon('chat', 16)} ${p.comments}</span></div>
  </article>`;
}

function profileScreen() {
  const d = streakDays();
  const row = (act, title, sub) => `<button class="item" data-act="${act}"><span class="item-tx"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${icon('chev', 18)}</button>`;
  const page = (href, title) => `<a class="item" href="${href}" target="_blank" rel="noopener"><span class="item-tx"><b>${title}</b></span>${icon('chev', 18)}</a>`;
  const earned = ORBS.filter(o => d >= o.days).length;
  /* A small header, then four blocks. On a phone they stack: why, orbs, account, about.
     On desktop they are two columns: why + account on the left, orbs + about on the right. */
  return `
  <header class="topbar"><h2 class="title">Profile</h2></header>
  <div class="prof-head"><span class="avatar lg" style="--h:${avatarHue((ME && ME.username) || S.name || 'a')}">${esc((S.name || '?')[0].toUpperCase())}</span>
    <div class="prof-id"><b>${esc(S.name)}</b><small>${d} day streak · Free since ${fmtDate(S.startAt)}</small></div></div>
  <div class="prof-grid"><div class="prof-col">
  <div class="prof-why">
  <h4 class="sect">My why</h4>
  <section class="card why" data-act="${S.reasons ? 'open-reasons' : 'edit-profile'}" ${TAP}><p>${S.reasons ? esc(S.reasons) : '<span class="muted">Tap to write down why you’re quitting. You’ll see it in the hard moments.</span>'}</p></section>
  </div><div class="prof-acct">
  <h4 class="sect">Account</h4>
  <div class="list group">
    ${row('edit-profile', 'Your details', `${esc(S.name)}, ${esc(S.age)}`)}
    ${row('edit-username', 'Username', esc(ME ? ME.username : ''))}
    <div class="item"><span class="item-tx"><b>Signed in with Google</b><small>${esc(ME ? ME.email : '')} · only you can see this</small></span></div>
    ${membershipLine()}
    ${row('replay-onboarding', 'Retake the quiz', 'Update your goals and plan')}
    ${row('sign-out', 'Sign out', '')}
  </div>
  </div></div><div class="prof-col">
  <div class="prof-orbs">
  <div class="row between sect-row"><h4 class="sect">Your orbs <span class="sect-n">${earned} of ${ORBS.length}</span></h4><button class="link" data-act="open-orbs">See all</button></div>
  <div class="hscroll orbs">${ORBS.map(o => `<button class="orbcell ${d >= o.days ? '' : 'locked'}" data-act="open-orbs">${orbHTML(o, 62, 'still')}<b>${o.name}</b><small>${o.days ? o.days + (o.days === 1 ? ' day' : ' days') : 'Start'}</small></button>`).join('')}</div>
  </div><div class="prof-about">
  <h4 class="sect">About</h4>
  <div class="list group">
    ${page('/privacy', 'Privacy')}
    ${page('/terms', 'Terms')}
    ${CONTACT_EMAIL ? `<a class="item" href="mailto:${esc(CONTACT_EMAIL)}"><span class="item-tx"><b>Contact</b><small>${esc(CONTACT_EMAIL)}</small></span>${icon('chev', 18)}</a>` : ''}
    <button class="item danger" data-act="delete-account"><span class="item-tx"><b>Delete my account</b><small>Removes your account and everything in it</small></span>${icon('x', 18)}</button>
  </div>
  </div></div></div>
  <p class="foot muted sm">Untempted is a self-help tool, not medical advice.</p>`;
}

const SCREENS = { home: homeScreen, challenge: challengeScreen, library: libraryScreen, community: communityScreen, profile: profileScreen };

function render(keepScroll) {
  const view = $('#view'), top = view.scrollTop;
  view.innerHTML = `<div class="screen s-${tab}">${SCREENS[tab]()}</div>`;
  $('#app').dataset.tab = tab;
  view.scrollTop = keepScroll ? top : 0;
  $('#tabbar').innerHTML = TABS.map(([id, label, ic]) => `<button class="${tab === id ? 'on' : ''}" data-act="tab" data-v="${id}" ${tab === id ? 'aria-current="page"' : ''}>${icon(ic, 22)}<span>${label}</span></button>`).join('');
}

function go(t) { tab = t; render(); if (t === 'challenge') loadPact(); }     // the pact card shows what it has, then the latest

function tick() {
  const [big, small] = timerParts(elapsed());
  $$('[data-t="big"]').forEach(e => e.textContent = big);
  $$('[data-t="small"]').forEach(e => e.textContent = small);
  $$('[data-t="orbleft"]').forEach(e => e.textContent = `${timeToGo(e.dataset.days * DAY - elapsed())} to go`);
  checkMilestone();
}

function markTodo(id) { todos()[id] = true; save(); }

/* ---------- starfield ---------- */
function paintStars() {
  const c = $('#stars'), p = $('#app'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = p.clientWidth, h = p.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const x = c.getContext('2d'), r = mulberry32(7);
  x.scale(dpr, dpr);
  for (let i = 0, n = Math.round(Math.min(700, w * h / 3000)); i < n; i++) {
    x.globalAlpha = .15 + r() * .65;
    x.fillStyle = r() < .15 ? '#c9b6ff' : '#fff';
    x.beginPath(); x.arc(r() * w, r() * h, r() * 1.100 + .2, 0, 7); x.fill();
  }
}

/* ---------- actions ---------- */
const ACT = {
  tab: el => { if (el.dataset.v === 'community') FEED = null; go(el.dataset.v); },
  'tab-library': () => go('library'),
  ctab: el => { communityTab = el.dataset.v; render(true); },
  csort: el => { communitySort = el.dataset.v; FEED = null; render(true); },
  mood: el => {
    S.checkins[today()] = +el.dataset.v; markTodo('checkin'); render(true); refreshOverlays();
    toast('Check-in saved');
  },
  vote: async (el, e) => {
    e.stopPropagation();
    const p = (FEED || []).find(x => String(x.id) === el.dataset.id);
    if (!p || el.disabled) return;
    el.disabled = true;
    const on = !p.voted;
    p.voted = on; p.votes += on ? 1 : -1;       // show it straight away
    render(true); refreshOverlays();
    try { await DB.vote(p.id, on); } catch (e) { toast('Couldn’t save your vote'); }
    loadCommunity();
  },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (fn) fn(el, e);
});

/* Enter or Space on a card that acts as a button (see TAP) does what a tap does. */
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-act][role="button"]')) { e.preventDefault(); e.target.click(); }
});

function boot() {
  paintStars();
  window.addEventListener('resize', paintStars);
  render();
  setInterval(tick, 1000);
  enterApp();
}
