'use strict';
/* Unwrapped: a tap-through story of what the habit cost and what has been taken back.
   Opened full-screen from the Challenge tab. Before a 30-day run it shows only what the habit cost and
   what 30 days would give back; after one, the whole story. Every figure comes from the user's own data:
   - S.habit (sessions a week and minutes a session, from the quiz) gives the "before" hours;
   - relapses, clean days, streaks, pledges and mood check-ins come from the app's own record. */

let uwStory = null;                       // the story on screen, if it is open

function uwStats() {
  const now = Date.now(), h = S.habit || { perWeek: 0, minutes: 0 };
  const daysIn = Math.max(1, Math.round((now - S.firstDay) / DAY));
  const session = h.minutes / 60, weekBefore = h.perWeek * session;      // hours
  const yearHours = weekBefore * 52;
  /* Now: relapses in the last 30 days (or since joining, at least a week), as hours a week */
  const win = Math.min(30, Math.max(7, daysIn));
  const recent = S.relapses.filter(r => now - r.at < win * DAY).length;
  const weekNow = Math.min(weekBefore, recent * session / (win / 7));
  const age = +S.age || 0, to30 = age > 0 && age < 28, years = to30 ? 30 - age : 10;
  /* Mood: every check-in in order, averaged into at most six points */
  const moods = Object.keys(S.checkins).sort().map(k => S.checkins[k]);
  const k = Math.min(6, moods.length);
  const mood = k < 2 ? null : Array.from({ length: k }, (_, i) => {
    const part = moods.slice(Math.floor(i * moods.length / k), Math.floor((i + 1) * moods.length / k));
    return Math.round(part.reduce((a, b) => a + b, 0) / part.length * 10) / 10;
  });
  return {
    year: new Date().getFullYear(),
    joined: new Date(S.firstDay).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
    clean: Math.max(0, daysIn - S.relapses.length),                       // same sum as the Challenge tab
    best: bestDays(),
    pledges: Object.keys(S.pledges).length,
    yearHours: Math.round(yearHours),
    lostDays: Math.round(yearHours / 24 * 10) / 10,
    books: Math.max(1, Math.round(yearHours / 6)),                        // about six hours a book
    aheadHead: to30 ? 'By 30, that’s' : 'In ten years, that’s',
    aheadDays: Math.round(yearHours * years / 24),
    weekBefore, weekNow,
    cut: weekBefore ? Math.round((1 - weekNow / weekBefore) * 100) : 0,
    back: Math.max(0, Math.round(daysIn / 7 * weekBefore - S.relapses.length * session)),
    mood,
    ahead30: Math.max(1, Math.round(weekBefore / 7 * GOAL_DAYS)),
    full: bestDays() >= GOAL_DAYS,          // the "after" half needs a month of real data; it stays open once earned
  };
}

function unwrappedScreen() {
  const u = uwStats(), one = (v) => v.toFixed(1);
  const big = (n) => n >= 1000 ? '' : 'huge';          // four digits need the smaller size to fit
  return `
  <div class="uw" id="uw" aria-roledescription="story" aria-label="Untempted Unwrapped ${u.year}">
    <div class="uw-segs" id="uwSegs" aria-hidden="true"></div>
    <div class="uw-chrome"><span class="uw-mark">UNTEMPTED UNWRAPPED ${u.year}</span></div>
    <button class="uw-close" type="button" data-act="close" aria-label="Close">${icon('x', 20)}</button>

    <section class="uw-slide t-coral">
      <div class="uw-deco uw-rings" style="left:-45cqw; bottom:-55cqw"></div>
      <h1 class="uw-head uw-r" style="--i:0">I was watching</h1>
      <p class="uw-big ${big(u.yearHours)} uw-r" style="--i:1"><span data-n="${u.yearHours}">${u.yearHours}</span></p>
      <h2 class="uw-head uw-r" style="--i:2">hours of porn a year.</h2>
      <p class="uw-note uw-r" style="--i:3">ESTIMATED FROM YOUR ANSWERS</p>
    </section>

    <section class="uw-slide t-cream">
      <div class="uw-deco uw-blob" style="right:-36cqw; top:-22cqw; opacity:.18"></div>
      <h2 class="uw-head uw-r" style="--i:0">That’s</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${u.lostDays}" data-dec="1">${one(u.lostDays)}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">full days. Every year.</h2>
      <div class="uw-days uw-r" style="--i:3" id="uwDays" data-days="${u.lostDays}" aria-hidden="true"></div>
    </section>

    <section class="uw-slide t-blue">
      <div class="uw-deco uw-stripes" style="left:-50cqw; top:6cqw"></div>
      <h2 class="uw-head uw-r" style="--i:0">Enough to read</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${u.books}">${u.books}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">${u.books === 1 ? 'book' : 'books'} a year.</h2>
    </section>

    <section class="uw-slide t-wine">
      <div class="uw-deco uw-stripes" style="left:-40cqw; bottom:10cqw"></div>
      <h2 class="uw-head uw-r" style="--i:0">${u.aheadHead}</h2>
      <p class="uw-big ${big(u.aheadDays)} uw-r" style="--i:1"><em data-n="${u.aheadDays}">${u.aheadDays}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">${u.aheadDays === 1 ? 'day' : 'days'} of my life.</h2>
    </section>

    ${u.full ? `
    <section class="uw-slide t-forest">
      <div class="uw-deco uw-blob" style="right:-30cqw; bottom:-24cqw; opacity:.22"></div>
      <h2 class="uw-head uw-r" style="--i:0">Then, on ${u.joined},</h2>
      <p class="uw-big sm uw-r" style="--i:1">I opened <em>Untempted.</em></p>
    </section>

    <section class="uw-slide t-lime">
      <div class="uw-deco uw-rings" style="left:-70cqw; top:-70cqw; opacity:.14"></div>
      <p class="uw-big pct uw-r" style="--i:0">−<span data-n="${u.cut}">${u.cut}</span>%</p>
      <h2 class="uw-head uw-r" style="--i:1">porn a week.</h2>
      <div class="uw-versus uw-r" style="--i:2">
        <div><i style="--v:100"></i><b>${one(u.weekBefore)} h</b><span class="uw-note">BEFORE</span></div>
        <div><i style="--v:${u.weekBefore ? (u.weekNow / u.weekBefore * 100).toFixed(1) : 0}"></i><b>${one(u.weekNow)} h</b><span class="uw-note">NOW</span></div>
      </div>
    </section>

    <section class="uw-slide t-ink" style="--pop:#8cf2bd">
      <p class="uw-big huge uw-r" style="--i:0"><em data-n="${u.clean}">${u.clean}</em></p>
      <h2 class="uw-head uw-r" style="--i:1">clean ${u.clean === 1 ? 'day' : 'days'}.</h2>
      <div class="uw-dots uw-r" style="--i:2" id="uwDots" role="img" aria-label="One dot for each day of ${u.year}, lit for every clean day since ${u.joined}."></div>
    </section>

    <section class="uw-slide t-gold">
      <div class="uw-deco uw-burst" style="right:-75cqw; top:-40cqw; opacity:.22"></div>
      <p class="uw-big huge uw-r" style="--i:0"><span data-n="${u.best}">${u.best}</span></p>
      <h2 class="uw-head uw-r" style="--i:1">${u.best === 1 ? 'day' : 'days'} in a row.</h2>
    </section>
    ${u.mood ? `
    <section class="uw-slide t-teal">
      <div class="uw-deco uw-rings" style="left:-50cqw; bottom:-70cqw; opacity:.18"></div>
      <h2 class="uw-head uw-r" style="--i:0">My mood</h2>
      <p class="uw-fromto uw-r" style="--i:1"><s>${one(u.mood[0])}</s><span>→</span><b class="uw-big mid"><em data-n="${u.mood[u.mood.length - 1]}" data-dec="1">${one(u.mood[u.mood.length - 1])}</em></b></p>
      <svg class="uw-line uw-r" style="--i:2" viewBox="0 0 300 130" data-line="${u.mood.join(',')}" data-max="5" aria-hidden="true"></svg>
      <p class="uw-note uw-r" style="--i:3">OUT OF 5, FROM YOUR DAILY CHECK-INS</p>
    </section>` : ''}

    <section class="uw-slide t-ink" data-last>
      <div class="uw-deco uw-burst" style="left:-25cqw; top:-95cqw; opacity:.2"></div>
      <div class="uw-recap uw-r" style="--i:0">
        <p class="uw-big pct"><span data-n="${u.back}">${u.back}</span></p>
        <h2 class="uw-head">${u.back === 1 ? 'hour' : 'hours'} taken back.</h2>
        <ul>
          <li><span>Clean days</span><b>${u.clean}</b></li>
          <li><span>Longest streak</span><b>${u.best} ${u.best === 1 ? 'day' : 'days'}</b></li>
          <li><span>Pledges made</span><b>${u.pledges}</b></li>
        </ul>
      </div>
      <div class="uw-acts uw-r" style="--i:1">
        <button class="line-btn" type="button" id="uwReplay">Replay</button>
        <button class="solid" type="button" data-act="close">Done</button>
      </div>
    </section>` : `
    <section class="uw-slide t-forest" data-last>
      <div class="uw-deco uw-blob" style="right:-30cqw; bottom:-24cqw; opacity:.22"></div>
      <h2 class="uw-head uw-r" style="--i:0">In 30 days, I take back</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${u.ahead30}">${u.ahead30}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">${u.ahead30 === 1 ? 'hour' : 'hours'}.</h2>
      <p class="uw-note uw-r" style="--i:3">THE REST OF THIS STORY UNLOCKS ON DAY ${GOAL_DAYS}</p>
      <div class="uw-acts uw-r" style="--i:4">
        <button class="line-btn" type="button" id="uwReplay">Replay</button>
        <button class="solid" type="button" data-act="close">Keep going</button>
      </div>
    </section>`}

    <button class="uw-tap prev" type="button" id="uwPrev" aria-label="Previous"></button>
    <button class="uw-tap next" type="button" id="uwNext" aria-label="Next"></button>
  </div>`;
}

function openUnwrapped() {
  const el = openOverlay(unwrappedScreen(), 'full uwov');
  mountUnwrapped($('.uw', el));
  el._onclose = () => { uwStory = null; };
}

/* Accounts made before the quiz saved these answers are asked once. */
function askHabit() {
  openOverlay(sheet(`<h2>Two quick questions</h2>
    <p class="muted">Unwrapped works its numbers out from these. Think back to before you started.</p>
    ${QUIZ.filter(q => q.habit).map(q => `<p class="label">${q.q}</p>
      <div class="chips" data-habit="${q.habit}">${q.a.map((a, i) => `<button class="chipbtn" data-act="pick-chip" data-v="${q.vals[i]}">${a[0]}</button>`).join('')}</div>`).join('')}
    <button class="btn violet" data-act="habit-save">Show my Unwrapped</button>`), 'sheet');
}

Object.assign(ACT, {
  'open-unwrapped': () => (S.habit ? openUnwrapped() : askHabit()),
  'habit-save': el => {
    const ov = el.closest('.ov'), h = {};
    $$('[data-habit]', ov).forEach(g => { const on = $('.on', g); if (on) h[g.dataset.habit] = +on.dataset.v; });
    if (!h.perWeek || !h.minutes) return toast('Answer both to continue');
    S.habit = h; save();
    closeOverlay(ov); openUnwrapped();
  },
});

/* Fill in the drawn parts and start the story. */
function mountUnwrapped(box) {
  const slides = $$('.uw-slide', box);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };

  /* Day-blocks: one for each day lost, the last one part full */
  const days = $('#uwDays', box), lost = Number(days.dataset.days), blocks = Math.max(1, Math.ceil(lost));
  days.style.setProperty('--cols', blocks <= 9 ? Math.max(7, blocks) : blocks <= 20 ? 10 : 15);
  for (let n = 0; n < blocks; n++) {
    const cell = el('i'), fill = el('b');
    fill.style.setProperty('--n', (n * Math.min(1, 14 / blocks)).toFixed(2));     // many blocks fill faster
    if (n === blocks - 1) fill.style.setProperty('--w', Math.round((lost - (blocks - 1)) * 100) + '%');
    cell.append(fill); days.append(cell);
  }

  /* The year in dots, straight from the app's own record of each day */
  {
    const year = new Date().getFullYear(), kinds = { clean: 'c', relapse: 'w', future: 'f' };
    let seen = 0;
    if ($('#uwDots', box)) for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      const kind = kinds[dayStatus(d.getTime())] || '', dot = el('i', kind);
      if (kind === 'c') dot.style.setProperty('--n', seen++);
      $('#uwDots', box).append(dot);
    }
  }

  /* Lines: up to six points, first to latest */
  const NS = 'http://www.w3.org/2000/svg';
  $$('[data-line]', box).forEach((svg) => {
    const vals = svg.dataset.line.split(',').map(Number), max = Number(svg.dataset.max || 10);
    const pts = vals.map((v, n) => [14 + n * (272 / (vals.length - 1)), 104 - (v / max) * 96]);
    const d = pts.map((p, n) => `${n ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
    const add = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); svg.append(n); return n; };
    add('path', { class: 'a', d: `${d}L286 108L14 108Z` });
    add('path', { class: 'l', d, pathLength: 1 });
    pts.forEach((p, n) => {
      add('circle', { cx: p[0], cy: p[1], r: n === pts.length - 1 ? 7 : 4.5 }).style.setProperty('--n', n);
      if (n === 0 || n === pts.length - 1) add('text', { x: p[0], y: 126, 'text-anchor': n ? 'end' : 'start' }).textContent = n ? 'NOW' : 'START';
    });
  });

  /* Count a number up when its slide comes on */
  const fmt = (v, dec) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  function countUp(slide) {
    $$('[data-n]', slide).forEach((node) => {
      const to = Number(node.dataset.n), dec = Number(node.dataset.dec || 0);
      cancelAnimationFrame(node.raf);
      if (calm) { node.textContent = fmt(to, dec); return; }
      const holder = node.closest('.uw-r'), wait = holder ? (Number(holder.style.getPropertyValue('--i')) || 0) * 220 + 250 : 0;
      const t0 = performance.now() + wait, ms = 1100;
      node.textContent = fmt(0, dec);
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - t0) / ms)), eased = 1 - (1 - p) ** 3;
        node.textContent = fmt(to * eased, dec);
        if (p < 1) node.raf = requestAnimationFrame(step);
      };
      node.raf = requestAnimationFrame(step);
    });
  }

  /* Moving through the story */
  const segBox = $('#uwSegs', box);
  const segs = slides.map(() => { const seg = el('i'); seg.append(el('b')); segBox.append(seg); return seg; });
  let at = -1;
  function show(n) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    if (n === at) return;
    at = n;
    slides.forEach((s, i) => { s.classList.toggle('is-on', i === n); s.setAttribute('aria-hidden', String(i !== n)); });
    segs.forEach((seg, i) => {
      seg.className = '';
      void seg.offsetWidth;   // restart the bar's animation
      seg.className = i < n ? 'done' : i === n ? 'now' : '';
    });
    box.style.setProperty('--chrome', getComputedStyle(slides[n]).getPropertyValue('--fg'));   // top row takes the slide's text colour
    countUp(slides[n]);
  }
  // A bar that finishes moves the story on, except on the last card
  segBox.addEventListener('animationend', () => { if (!('last' in slides[at].dataset)) show(at + 1); });

  // Tap to move, hold to pause
  let downAt = 0;
  const press = () => { downAt = performance.now(); box.classList.add('is-held'); };
  const drop = () => { box.classList.remove('is-held'); downAt = 0; };
  const lift = (dir) => {
    const quick = downAt && performance.now() - downAt < 280;
    drop();
    if (quick) show(at + dir);
  };
  [['#uwPrev', -1], ['#uwNext', 1]].forEach(([id, dir]) => {
    const zone = $(id, box);
    zone.addEventListener('pointerdown', press);
    zone.addEventListener('pointerup', () => lift(dir));
    zone.addEventListener('pointerleave', drop);
    zone.addEventListener('pointercancel', drop);
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(at + dir); });
  });
  $('#uwReplay', box).addEventListener('click', () => show(0));

  uwStory = { box, step: (dir) => show(at + dir) };
  show(0);
}

/* Arrow keys move the story while it is the top thing on screen */
document.addEventListener('keydown', (e) => {
  if (!uwStory || !uwStory.box.isConnected || topOverlay() !== uwStory.box.closest('.ov')) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight') uwStory.step(1);
  else if (e.key === 'ArrowLeft') uwStory.step(-1);
});
document.addEventListener('visibilitychange', () => {
  if (uwStory && uwStory.box.isConnected) uwStory.box.classList.toggle('is-held', document.hidden);
});
