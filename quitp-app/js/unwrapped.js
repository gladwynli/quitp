'use strict';
/* Unwrapped tab: a tap-through year-in-review story, ported from kanso/unwrapped.html.
   Clean days, longest streak, the join date and the year of dots come from the app state.
   Viewing hours, the before/after split and the two rising lines are sample figures. */

const UW = {
  watchedHours: 212,                      // hours this year, before and after joining
  lostDays: 8.8,                          // the same, as whole days
  books: 35,
  daysBy30: 150,
  weekBefore: 8.7, weekNow: 0.9,          // hours a week
  confidence: [3.1, 3.8, 4.9, 5.6, 6.7, 7.4],
  realSex: [4.0, 4.2, 5.1, 6.0, 7.1, 7.8],
};

let uwStory = null;                       // the story on screen, if the tab is open

function uwStats() {
  const now = Date.now(), year = new Date().getFullYear();
  const daysIn = Math.max(1, Math.round((now - S.firstDay) / DAY));
  const first = (a) => a[0], last = (a) => a[a.length - 1];
  return {
    year,
    joined: new Date(S.firstDay).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
    clean: Math.max(0, daysIn - S.relapses.length),                       // same sum as the Progress tab
    best: bestDays(),
    cut: Math.round((1 - UW.weekNow / UW.weekBefore) * 100),
    back: Math.round(daysIn / 7 * (UW.weekBefore - UW.weekNow)),
    confidenceUp: Math.round((last(UW.confidence) / first(UW.confidence) - 1) * 100),
  };
}

function unwrappedScreen() {
  const u = uwStats(), one = (v) => v.toFixed(1);
  const rising = (title, vals) => `
      <h2 class="uw-head uw-r" style="--i:0">${title}</h2>
      <p class="uw-fromto uw-r" style="--i:1"><s>${one(vals[0])}</s><span>→</span><b class="uw-big mid"><em data-n="${vals[vals.length - 1]}" data-dec="1">${one(vals[vals.length - 1])}</em></b></p>
      <svg class="uw-line uw-r" style="--i:2" viewBox="0 0 300 130" data-line="${vals.join(',')}" aria-hidden="true"></svg>`;
  return `
  <div class="uw" id="uw" aria-roledescription="story" aria-label="QUITP Unwrapped ${u.year}">
    <div class="uw-segs" id="uwSegs" aria-hidden="true"></div>
    <div class="uw-chrome"><span class="uw-mark">QUITP UNWRAPPED</span><span class="uw-mark">${u.year}</span></div>

    <section class="uw-slide t-coral">
      <div class="uw-deco uw-rings" style="left:-45cqw; bottom:-55cqw"></div>
      <h1 class="uw-head uw-r" style="--i:0">I watched</h1>
      <p class="uw-big huge uw-r" style="--i:1"><span data-n="${UW.watchedHours}">${UW.watchedHours}</span></p>
      <h2 class="uw-head uw-r" style="--i:2">hours of porn this year.</h2>
    </section>

    <section class="uw-slide t-cream">
      <div class="uw-deco uw-blob" style="right:-36cqw; top:-22cqw; opacity:.18"></div>
      <h2 class="uw-head uw-r" style="--i:0">That’s</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${UW.lostDays}" data-dec="1">${one(UW.lostDays)}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">full days. Gone.</h2>
      <div class="uw-days uw-r" style="--i:3" id="uwDays" aria-hidden="true"></div>
    </section>

    <section class="uw-slide t-blue">
      <div class="uw-deco uw-stripes" style="left:-50cqw; top:6cqw"></div>
      <h2 class="uw-head uw-r" style="--i:0">Enough to read</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${UW.books}">${UW.books}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">books.</h2>
    </section>

    <section class="uw-slide t-wine">
      <div class="uw-deco uw-stripes" style="left:-40cqw; bottom:10cqw"></div>
      <h2 class="uw-head uw-r" style="--i:0">By 30, that’s</h2>
      <p class="uw-big huge uw-r" style="--i:1"><em data-n="${UW.daysBy30}">${UW.daysBy30}</em></p>
      <h2 class="uw-head uw-r" style="--i:2">days of my life.</h2>
    </section>

    <section class="uw-slide t-forest">
      <div class="uw-deco uw-blob" style="right:-30cqw; bottom:-24cqw; opacity:.22"></div>
      <h2 class="uw-head uw-r" style="--i:0">Then, on ${u.joined},</h2>
      <p class="uw-big sm uw-r" style="--i:1">I opened <em>QUITP.</em></p>
    </section>

    <section class="uw-slide t-lime">
      <div class="uw-deco uw-rings" style="left:-70cqw; top:-70cqw; opacity:.14"></div>
      <p class="uw-big pct uw-r" style="--i:0">−<span data-n="${u.cut}">${u.cut}</span>%</p>
      <h2 class="uw-head uw-r" style="--i:1">porn a week.</h2>
      <div class="uw-versus uw-r" style="--i:2">
        <div><i style="--v:100"></i><b>${one(UW.weekBefore)} h</b><span class="uw-note">BEFORE</span></div>
        <div><i style="--v:${(UW.weekNow / UW.weekBefore * 100).toFixed(1)}"></i><b>${one(UW.weekNow)} h</b><span class="uw-note">NOW</span></div>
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

    <section class="uw-slide t-teal">
      <div class="uw-deco uw-rings" style="left:-50cqw; bottom:-70cqw; opacity:.18"></div>
      ${rising('Confidence', UW.confidence)}
    </section>

    <section class="uw-slide t-plum">
      <div class="uw-deco uw-blob" style="right:-40cqw; top:-26cqw; opacity:.2"></div>
      ${rising('Real sex', UW.realSex)}
    </section>

    <section class="uw-slide t-ink" data-last>
      <div class="uw-deco uw-burst" style="left:-25cqw; top:-95cqw; opacity:.2"></div>
      <div class="uw-recap uw-r" style="--i:0">
        <p class="uw-big pct"><span data-n="${u.back}">${u.back}</span></p>
        <h2 class="uw-head">hours taken back.</h2>
        <ul>
          <li><span>Clean days</span><b>${u.clean}</b></li>
          <li><span>Longest streak</span><b>${u.best} ${u.best === 1 ? 'day' : 'days'}</b></li>
          <li><span>Confidence</span><b>+${u.confidenceUp}%</b></li>
        </ul>
      </div>
      <div class="uw-acts uw-r" style="--i:1">
        <button class="line-btn" type="button" id="uwReplay">Replay</button>
        <button class="solid" type="button" data-act="tab" data-v="progress">See progress</button>
      </div>
    </section>

    <button class="uw-tap prev" type="button" id="uwPrev" aria-label="Previous"></button>
    <button class="uw-tap next" type="button" id="uwNext" aria-label="Next"></button>
  </div>`;
}

/* Fill in the drawn parts and start the story. Runs after every render of the tab. */
function mountUnwrapped() {
  const box = $('#uw');
  if (!box) { uwStory = null; return; }
  const slides = $$('.uw-slide', box);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };

  /* Day-blocks: one for each day lost, the last one part full */
  const blocks = Math.ceil(UW.lostDays);
  $('#uwDays').style.setProperty('--cols', blocks);
  for (let n = 0; n < blocks; n++) {
    const cell = el('i'), fill = el('b');
    fill.style.setProperty('--n', n);
    if (n === blocks - 1) fill.style.setProperty('--w', Math.round((UW.lostDays - (blocks - 1)) * 100) + '%');
    cell.append(fill); $('#uwDays').append(cell);
  }

  /* The year in dots, straight from the app's own record of each day */
  {
    const year = new Date().getFullYear(), kinds = { clean: 'c', relapse: 'w', future: 'f' };
    let seen = 0;
    for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      const kind = kinds[dayStatus(d.getTime())] || '', dot = el('i', kind);
      if (kind === 'c') dot.style.setProperty('--n', seen++);
      $('#uwDots').append(dot);
    }
  }

  /* Rising lines: six monthly points on a 0–10 scale, ending this month */
  const NS = 'http://www.w3.org/2000/svg', today0 = new Date();
  const months = Array.from({ length: 6 }, (_, n) => new Date(today0.getFullYear(), today0.getMonth() - 5 + n, 1).toLocaleDateString('en-US', { month: 'short' }).toUpperCase());
  $$('[data-line]', box).forEach((svg) => {
    const vals = svg.dataset.line.split(',').map(Number);
    const pts = vals.map((v, n) => [14 + n * (272 / (vals.length - 1)), 104 - (v / 10) * 96]);
    const d = pts.map((p, n) => `${n ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
    const add = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); svg.append(n); return n; };
    add('path', { class: 'a', d: `${d}L286 108L14 108Z` });
    add('path', { class: 'l', d, pathLength: 1 });
    pts.forEach((p, n) => {
      add('circle', { cx: p[0], cy: p[1], r: n === pts.length - 1 ? 7 : 4.5 }).style.setProperty('--n', n);
      add('text', { x: p[0], y: 126, 'text-anchor': 'middle' }).textContent = months[n];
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
  const segBox = $('#uwSegs');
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
    const zone = $(id);
    zone.addEventListener('pointerdown', press);
    zone.addEventListener('pointerup', () => lift(dir));
    zone.addEventListener('pointerleave', drop);
    zone.addEventListener('pointercancel', drop);
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(at + dir); });
  });
  $('#uwReplay').addEventListener('click', () => show(0));

  uwStory = { box, step: (dir) => show(at + dir) };
  show(0);
}

/* Arrow keys move the story while its tab is showing and nothing is open on top of it */
document.addEventListener('keydown', (e) => {
  if (!uwStory || !uwStory.box.isConnected || $('#overlays').childElementCount) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight') uwStory.step(1);
  else if (e.key === 'ArrowLeft') uwStory.step(-1);
});
document.addEventListener('visibilitychange', () => {
  if (uwStory && uwStory.box.isConnected) uwStory.box.classList.toggle('is-held', document.hidden);
});
