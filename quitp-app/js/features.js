'use strict';
/* Overlays and features: pledge, breathing, reset, panic, journal,
   orbs, lessons, community posts, sounds, profile edits. */

/* ---------- overlay plumbing ---------- */
function openOverlay(html, cls = 'full', renderFn) {
  const el = document.createElement('div');
  el.className = 'ov ' + cls;
  el.innerHTML = html;
  if (renderFn) el._render = renderFn;
  $('#overlays').append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}
function closeOverlay(el) {
  el = el || $('#overlays').lastElementChild;
  if (!el || el._closing) return;
  el._closing = true;
  if (el._onclose) el._onclose();
  el.classList.remove('in');
  setTimeout(() => el.remove(), 260);
}
function closeAll() { $$('#overlays > .ov').forEach(closeOverlay); }

/* A full-screen page that can re-render itself after state changes. */
function openPage(renderFn, cls = '') {
  const el = openOverlay('', 'full page ' + cls, null);
  el._render = () => {
    const sc = $('.page-body', el), top = sc ? sc.scrollTop : 0;
    el.innerHTML = renderFn();
    const sc2 = $('.page-body', el);
    if (sc2) sc2.scrollTop = top;
  };
  el._render();
  return el;
}
function refreshOverlays() { $$('#overlays > .ov').forEach(el => { if (el._render && !el._closing) el._render(); }); }
const topOverlay = () => $('#overlays').lastElementChild;

const pageHead = (title, right = '') => `<header class="page-head"><button class="iconbtn" data-act="close" aria-label="Back">${icon('back')}</button><h2>${title}</h2><span class="page-right">${right}</span></header>`;
const sheet = inner => `<div class="backdrop" data-act="close"></div><div class="sheet-body" role="dialog" aria-modal="true"><span class="grab"></span>${inner}</div>`;

ACT.close = el => closeOverlay(el.closest('.ov'));

/* Desktop: clicking the dimmed area outside a dialog closes it. */
$('#overlays').addEventListener('click', e => {
  const top = topOverlay();
  if (e.target === e.currentTarget && top && !top.classList.contains('ob') && !top.classList.contains('locked')) closeOverlay(top);
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const top = topOverlay();
  if (top && !top.classList.contains('ob') && !top.classList.contains('locked')) closeOverlay(top);
});

/* ---------- pledge ---------- */
ACT.pledge = () => {
  if (S.pledges[today()]) return toast('You’ve already pledged today');
  const el = openOverlay(`
    <button class="iconbtn ov-x" data-act="close" aria-label="Close">${icon('x')}</button>
    <div class="center-col">
      <span class="badge-ic violet">${icon('hand', 34)}</span>
      <h2 class="display">Pledge for today</h2>
      <p class="muted">Not forever. Just the next 24 hours. Tonight you’ll check back in and see how it went.</p>
      <blockquote>“Today I choose not to watch. Whatever the day brings, I’ll get to tonight clean.”</blockquote>
      <button class="hold" id="holdBtn" type="button"><i></i><span>Hold to pledge</span></button>
      <p class="muted sm">Press and hold for two seconds</p>
    </div>`, 'full pledge');
  const btn = $('#holdBtn', el);
  let timer;
  const done = () => {
    S.pledges[today()] = true; markTodo('pledge');
    closeOverlay(el); render(true); toast('Pledge made. See you tonight.');
  };
  const start = () => { btn.classList.add('holding'); timer = setTimeout(done, 2000); };
  const stop = () => { btn.classList.remove('holding'); clearTimeout(timer); };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('click', e => { if (e.detail === 0) done(); });   // keyboard activation
  el._onclose = stop;
};

/* ---------- breathing ---------- */
const fmtClock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

/* Runs an exercise inside box, which holds .b-ink (canvas), .b-word and .b-label. It loops until stopped.
   Each phase moves the lungs from where they were to full (1) or empty (0); a hold keeps them where they are.
   Returns a function that stops it. */
function runBreath(box, ex) {
  const lab = $('.b-label', box), word = $('.b-word', box);
  let i = 0, timer, move = { from: 0, to: 0, at: 0, secs: 1 };
  const phase = () => {
    const p = ex.phases[i++ % ex.phases.length], full = p[2] > 1 ? 1 : 0;
    lab.textContent = p[0];
    word.textContent = full === move.to ? 'Hold' : full ? 'In' : 'Out';
    move = { from: move.to, to: full, at: performance.now(), secs: p[1] };
    timer = setTimeout(phase, p[1] * 1000);
  };
  timer = setTimeout(phase, 900);
  const stopInk = inkCircle($('.b-ink', box), (typeof BREATH_HUES !== 'undefined' && BREATH_HUES[ex.id]) || 262, now => {
    const x = Math.min(1, Math.max(0, (now - move.at) / (move.secs * 1000)));
    return move.from + (move.to - move.from) * (1 - Math.cos(Math.PI * x)) / 2;
  });
  return () => { clearTimeout(timer); stopInk(); };
}
const BREATH_STAGE = `<div class="b-stage"><canvas class="b-ink" aria-hidden="true"></canvas><span class="b-word" aria-hidden="true">Ready</span></div>
      <p class="b-label" aria-live="polite">Get comfortable</p>`;

function openBreathe(ex) {
  const el = openOverlay(`
    <button class="iconbtn ov-x" data-act="close" aria-label="Close">${icon('x')}</button>
    <div class="center-col">
      <p class="muted">${ex.name}</p>
      ${BREATH_STAGE}
      <div class="hero-pill b-count">${fmtClock(ex.total)}</div>
    </div>`, 'full breathe');
  const cnt = $('.b-count', el), stop = runBreath(el, ex);
  let left = ex.total;
  const clock = setInterval(() => {
    left--; cnt.textContent = fmtClock(Math.max(0, left));
    if (left <= 0) { markTodo('meditate'); closeOverlay(el); render(true); toast('Session complete. Nicely done.'); }
  }, 1000);
  el._onclose = () => { clearInterval(clock); stop(); };
}

/* The breathing circle: a ring of wet ink, drawn in light. It draws in tight as the lungs fill and
   spreads wide as they empty. Three layers, back to front:
     glow   – one soft halo
     wash   – a wide, half-transparent ring under the stroke
     stroke – many thin strands, each a slightly different ring, some running dry and breaking up
   level(now) says how full the lungs are, 0 to 1. Returns a function that stops the drawing. */
function inkCircle(canvas, hue, level) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, rnd = Math.random;
  const strands = Array.from({ length: 60 }, () => ({ o: (rnd() + rnd() + rnd()) / 1.5 - 1, w: 0.6 + rnd() * 2.8, a: 0.07 + rnd() * 0.3, p: rnd() * 6.283, dry: rnd() < 0.45, dash: 30 + rnd() * 160, gap: 6 + rnd() * 46, spin: (rnd() - 0.5) * 0.1 }));
  let raf = 0, shown = 0, last = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const box = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(box.width), h = Math.round(box.height);
    if (!w || !h) return;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const t = calm ? 0 : now / 1000, S = Math.min(w, h), cx = w / 2, cy = h / 2;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    shown += (level(now) - shown) * Math.min(1, dt * 8);
    const open = 1 - shown;                                    // widest with empty lungs

    const R = S * (0.2 + 0.17 * open), T = S * (0.03 + 0.026 * open);
    // The ring is never a perfect circle: it leans and shifts a little as a whole
    const lean = a => S * 0.009 * (Math.sin(a * 2 + t * 0.21) + 0.6 * Math.sin(a * 3 - t * 0.33 + 1.1));
    const ring = radius => {
      g.beginPath();
      for (let n = 0; n <= 72; n++) {
        const a = n / 72 * 6.2832, r = radius(a);
        if (n) g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.closePath();
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    // Colour: the app's own violet-to-cyan, running round the ring and turning slowly
    const sweep = g.createConicGradient(t * 0.12, cx, cy);
    sweep.addColorStop(0, '#7b45ee'); sweep.addColorStop(0.3, '#a784ff'); sweep.addColorStop(0.55, '#43dcf0'); sweep.addColorStop(0.8, '#a784ff'); sweep.addColorStop(1, '#7b45ee');

    // Glow: one soft halo under everything, wider as the circle spreads
    const soak = 0.55 + 0.45 * open;
    g.save();
    g.shadowColor = 'rgba(123, 69, 238, .85)'; g.shadowBlur = S * 0.11 * soak;
    ring(a => R + lean(a)); g.strokeStyle = sweep; g.globalAlpha = 0.5; g.lineWidth = T * 0.9; g.stroke();
    g.restore();

    // Wash, then the stroke itself: coloured strands, with a few pale ones as highlights
    g.globalAlpha = 0.28;
    ring(a => R + lean(a)); g.strokeStyle = sweep; g.lineWidth = T * 1.5; g.stroke();
    strands.forEach((k, n) => {
      const turn = t * k.spin + k.p;
      ring(a => R + lean(a) + k.o * T * 0.56 * (1 + 0.3 * Math.sin(a * 2 + k.p)) + S * 0.004 * Math.sin(a * 5 + turn * 3));
      g.setLineDash(k.dry ? [k.dash, k.gap] : []);
      g.lineDashOffset = turn * 60;
      g.strokeStyle = n % 6 ? sweep : '#f1ecff';
      g.globalAlpha = n % 6 ? k.a * 0.8 : k.a * 0.5;
      g.lineWidth = k.w * (S / 420) * (0.85 + 0.4 * open);
      g.stroke();
    });
    g.setLineDash([]); g.globalAlpha = 1;
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
ACT.meditate = () => openBreathe(EXERCISES[0]);
ACT.breathe = el => openBreathe(EXERCISES.find(x => x.id === el.dataset.id) || EXERCISES[0]);

/* ---------- reset (log a relapse) ---------- */
const UNDO_MS = 6000;
let pendingReset = null;      // a relapse just logged that can still be undone: { before, timer }

ACT.reset = () => {
  openOverlay(sheet(`
    <h2>Log a relapse?</h2>
    <p class="muted">A relapse doesn’t erase the ${streakDays()} ${streakDays() === 1 ? 'day' : 'days'} you just did. Log it honestly and start again from now.</p>
    <p class="label">What set it off?</p>
    <div class="chips" id="trigChips">${TRIGGERS.map((t, i) => `<button class="chipbtn ${i ? '' : 'on'}" data-act="pick-chip">${t}</button>`).join('')}</div>
    <textarea id="resetNote" rows="2" placeholder="Anything you want to remember about it (optional)"></textarea>
    <button class="btn red" data-act="confirm-reset">I relapsed</button>
    <button class="btn ghost" data-act="close">I’m still going</button>`), 'sheet');
};
ACT['pick-chip'] = el => { $$('.chipbtn', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); };

/* The timer restarts on screen straight away, but nothing is saved or sent until the undo window
   closes (or the page is hidden), so Undo simply puts the old values back. */
ACT['confirm-reset'] = el => {
  const ov = el.closest('.ov');
  const trigger = ($('.chipbtn.on', ov) || {}).textContent || 'Something else';
  const note = $('#resetNote', ov).value.trim().slice(0, 300);
  commitReset();                                             // an earlier one still waiting
  const before = { startAt: S.startAt, best: S.best, relapses: S.relapses.slice(), journal: S.journal.slice() };
  S.best = bestDays();
  S.relapses.unshift({ at: Date.now(), trigger, note });
  S.startAt = Date.now();
  if (note) S.journal.unshift({ id: 'j' + Date.now(), at: Date.now(), mood: 2, text: `Relapse (${trigger}). ${note}` });
  closeAll(); render();
  pendingReset = { before, timer: setTimeout(commitReset, UNDO_MS) };
  toast('Relapse logged. Day one starts now.', { action: ['Undo', 'undo-reset'], ms: UNDO_MS });
};
ACT['undo-reset'] = () => {
  if (!pendingReset) return;
  clearTimeout(pendingReset.timer);
  Object.assign(S, pendingReset.before);
  pendingReset = null;
  save();                                                    // in case something else saved in between
  render(); refreshOverlays();
  toast('Undone. Your streak is back.');
};
function commitReset() {
  if (!pendingReset) return;
  clearTimeout(pendingReset.timer);
  pendingReset = null;
  save();
  DB.resetStreak().then(at => { S.startAt = at; render(true); }).catch(() => toast('Couldn’t reach the server. Your relapse is saved on this device.'));
}
/* Leaving the page ends the undo window early, so a logged relapse is never lost. */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') commitReset(); });
window.addEventListener('pagehide', commitReset);

/* ---------- more menu ---------- */
ACT.more = () => {
  const items = [
    ['open-journal', 'pen', 'Journal', `${S.journal.length} entries`],
    ['open-orbs', 'trophy', 'Achievements', `${ORBS.filter(o => streakDays() >= o.days).length} of ${ORBS.length} orbs`],
    ['open-challenge', 'target', '30-day challenge', challengeDone() ? 'Complete' : `Day ${challengeDay()} of ${GOAL_DAYS}`],
    ['open-reasons', 'heart', 'My why', 'The reason you started'],
    ['reset', 'reset', 'I relapsed', 'Log it and start again from now'],
  ];
  openOverlay(sheet(`<h2>More</h2><div class="list flat">${items.map(([a, ic, t, s]) => `<button class="item" data-act="${a}" data-from-sheet="1"><span class="item-ic violet">${icon(ic)}</span><span class="item-tx"><b>${t}</b><small>${s}</small></span>${icon('chev', 18)}</button>`).join('')}</div>`), 'sheet');
};
/* Items opened from a sheet close the sheet first. */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-from-sheet]');
  if (el) closeOverlay(el.closest('.ov'));
}, true);

ACT['open-board'] = () => { communityTab = 'board'; go('community'); };

/* ---------- panic ---------- */
let camStream = null;
function stopCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } }

/* The Panic Button: the breathing circle starts straight away and keeps going, with the ways out underneath it. */
ACT.panic = () => {
  S.urges[today()] = (S.urges[today()] || 0) + 1; save();
  const el = openOverlay(`
    <video class="panic-cam" autoplay playsinline muted hidden></video>
    <div class="panic-tint"></div>
    <header class="panic-head"><span class="logo sm">QUITP</span><button class="iconbtn" data-act="close" aria-label="Close">${icon('x')}</button></header>
    <div class="center-col">
      ${BREATH_STAGE}
    </div>
    <div class="panic-actions">
      <button class="btn ghost-w" data-act="panic-mirror">${icon('camera', 18)} Look at yourself</button>
      <button class="btn white" data-act="panic-help">I’m thinking of relapsing</button>
      <button class="btn outline-w" data-act="reset" data-from-sheet="1">I relapsed</button>
    </div>`, 'full panicov breathing');
  const stop = runBreath(el, EXERCISES[0]);
  const done = setTimeout(() => markTodo('meditate'), 60000);      // a full minute here counts as today's breathing session
  el._onclose = () => { stop(); clearTimeout(done); stopCam(); };
};

ACT['panic-mirror'] = async el => {
  const ov = el.closest('.ov'), vid = $('.panic-cam', ov);
  if (camStream) { stopCam(); vid.hidden = true; el.lastChild.textContent = ' Look at yourself'; return; }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });   // ask for full HD; the default is 640×480, which goes soft full-screen
    vid.srcObject = camStream; vid.hidden = false;
    el.lastChild.textContent = ' Turn camera off';
  } catch (err) {
    toast('Camera isn’t available here');
  }
};

ACT['panic-help'] = () => {
  openOverlay(sheet(`
    <h2>Let’s get through the next minute</h2>
    <p class="muted">Pick one. Any of them is better than staying where you are.</p>
    <div class="list flat">
      <button class="item" data-act="meditate" data-from-sheet="1"><span class="item-ic violet">${icon('leaf')}</span><span class="item-tx"><b>Breathe for 60 seconds</b><small>Slow the body down first</small></span>${icon('chev', 18)}</button>
      <button class="item" data-act="journal-new" data-from-sheet="1"><span class="item-ic cyan">${icon('pen')}</span><span class="item-tx"><b>Write it down</b><small>Name the urge and what set it off</small></span>${icon('chev', 18)}</button>
      <button class="item" data-act="open-reasons" data-from-sheet="1"><span class="item-ic red">${icon('heart')}</span><span class="item-tx"><b>Read my why</b><small>In your own words</small></span>${icon('chev', 18)}</button>
      <button class="item" data-act="urge-passed"><span class="item-ic green">${icon('check')}</span><span class="item-tx"><b>It passed</b><small>Log the win and carry on</small></span>${icon('chev', 18)}</button>
    </div>`), 'sheet');
};
ACT['urge-passed'] = () => { closeAll(); toast('Urge beaten. That’s how it’s done.'); };

document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'commentForm') addComment(e.target);
});

/* ---------- journal ---------- */
const MOODS = ['😣', '😕', '😐', '🙂', '😄'];
function journalPage() {
  return `${pageHead('Journal', `<button class="iconbtn solid" data-act="journal-new" aria-label="New entry">${icon('plus')}</button>`)}
  <div class="page-body">${S.journal.length ? S.journal.map(j => `<article class="card entry"><div class="row between"><span class="muted sm">${fmtDate(j.at, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span>${MOODS[j.mood - 1] || ''}</span></div><p>${esc(j.text)}</p><button class="link danger" data-act="journal-del" data-id="${j.id}">Delete</button></article>`).join('') : '<p class="empty muted">Nothing here yet. Writing down an urge is one of the fastest ways to shrink it.</p>'}</div>`;
}
ACT['open-journal'] = () => openPage(journalPage);
ACT['journal-new'] = () => {
  openOverlay(sheet(`<h2>New entry</h2>
    <div class="moods" id="jMood">${MOODS.map((e, i) => `<button class="${i === 2 ? 'on' : ''}" data-act="pick-mood" data-v="${i + 1}" aria-label="Mood ${i + 1} of 5">${e}</button>`).join('')}</div>
    <textarea id="jText" rows="5" maxlength="1000" placeholder="What happened today? What helped?"></textarea>
    <button class="btn violet" data-act="journal-save">Save entry</button>`), 'sheet');
};
ACT['pick-mood'] = el => $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el));
ACT['journal-save'] = el => {
  const ov = el.closest('.ov'), text = $('#jText', ov).value.trim();
  if (!text) return toast('Write a line or two first');
  S.journal.unshift({ id: 'j' + Date.now(), at: Date.now(), mood: +($('#jMood .on', ov) || { dataset: { v: 3 } }).dataset.v, text });
  markTodo('journal'); closeOverlay(ov); refreshOverlays(); render(true); toast('Entry saved');
};
ACT['journal-del'] = el => { S.journal = S.journal.filter(j => j.id !== el.dataset.id); save(); refreshOverlays(); render(true); };

/* ---------- orbs / achievements ---------- */
function orbsPage() {
  const d = streakDays(), cur = currentOrb(), nx = nextOrb();
  return `${pageHead('Achievements')}
  <div class="page-body">
    <section class="orb-hero">${orbHTML(cur, 150)}<h2 class="display">${cur.name}</h2>
      <p class="muted">${nx ? `${nx.days - d} more ${nx.days - d === 1 ? 'day' : 'days'} to reach ${nx.name}` : 'You hold every orb.'}</p>
      ${nx ? `<div class="bar"><i style="width:${Math.min(100, (d - cur.days) / (nx.days - cur.days) * 100)}%"></i></div>` : ''}
    </section>
    <div class="orbgrid">${ORBS.map(o => `<div class="orbcell ${d >= o.days ? '' : 'locked'}">${orbHTML(o, 78, 'still')}${d >= o.days ? '' : `<span class="lockic">${icon('lock', 16)}</span>`}<b>${o.name}</b><small>${o.days ? o.days + (o.days === 1 ? ' day' : ' days') : 'Day zero'}</small></div>`).join('')}</div>
  </div>`;
}
ACT['open-orbs'] = () => openPage(orbsPage);

/* ---------- 30-day challenge: lives in its own tab (challengeScreen in app.js) ---------- */
ACT['open-challenge'] = () => go('challenge');
/* A stop on the trail you have reached: that day's note. */
ACT['open-day'] = el => {
  const n = +el.dataset.day, o = ORBS.find(o => o.days === n), earned = streakDays() >= n;
  openOverlay(sheet(`${o ? orbHTML(o, 72, earned ? 'still' : 'still dim') : ''}
    <h2>Day ${n}${o && earned ? ` · ${o.name}` : ''}</h2>
    <blockquote class="big">${DAY_NOTES[n - 1]}</blockquote>
    ${o && !earned ? `<p class="muted sm">Finish today to earn the ${o.name} orb.</p>` : ''}
    <button class="btn violet" data-act="close">${n === challengeDay() && !challengeDone() ? 'Keep going' : 'Close'}</button>`), 'sheet centered');
};

/* ---------- my why ---------- */
ACT['open-reasons'] = () => {
  openOverlay(sheet(`<span class="badge-ic red">${icon('heart', 30)}</span><h2>Why you started</h2>
    <blockquote class="big">${esc(S.reasons) || 'You haven’t written it yet.'}</blockquote>
    <button class="btn ghost" data-act="edit-profile" data-from-sheet="1">Edit</button>
    <button class="btn violet" data-act="close">I remember</button>`), 'sheet centered');
};

/* ---------- lessons ---------- */
ACT['open-lesson'] = el => {
  const l = LESSONS.find(x => x.id === el.dataset.id);
  if (!l) return;
  openPage(() => {
    const done = S.lessonsDone.includes(l.id);
    return `${pageHead('Lesson')}
    <div class="page-body reader">
      <div class="reader-art" style="--h:${l.hue}">${icon('book', 40)}</div>
      <span class="tag">${l.cat} · ${l.min} min read</span>
      <h1>${l.title}</h1>
      ${l.body.map(p => `<p>${p}</p>`).join('')}
      <aside class="reader-do"><span class="tag">Do this</span><p>${l.todo}</p></aside>
      <div class="reader-src"><span class="tag">Sources</span>${l.src.map(x => `<p>${x}</p>`).join('')}</div>
      <button class="btn ${done ? 'ghost' : 'violet'}" data-act="lesson-done" data-id="${l.id}">${done ? 'Completed ✓' : 'Mark as complete'}</button>
    </div>`;
  });
};
ACT['lesson-done'] = el => {
  if (!S.lessonsDone.includes(el.dataset.id)) S.lessonsDone.push(el.dataset.id);
  markTodo('lesson'); refreshOverlays(); render(true); toast('Lesson complete');
};

/* ---------- community posts ---------- */
let COMMENTS_FOR = {};          // postId -> comments array (null while loading)

async function loadComments(id) {
  try { COMMENTS_FOR[id] = await DB.comments(id); } catch (e) { COMMENTS_FOR[id] = []; toast('Couldn’t load replies'); }
  refreshOverlays();
}
const commentHTML = c => {
  const name = c.author ? c.author.username : 'member', mine = ME && c.author_id === ME.id;
  return `<div class="comment"><span class="avatar" style="--h:${avatarHue(name)}">${esc(name[0].toUpperCase())}</span><div><b>${esc(name)}</b> <small class="muted">${ago(Date.parse(c.created_at))}</small><p>${esc(c.body)}</p>
    ${mine ? `<button class="link danger sm" data-act="comment-del" data-id="${c.id}">Delete</button>` : `<button class="link sm" data-act="report" data-comment="${c.id}">Report</button>`}</div></div>`;
};
ACT['open-post'] = el => {
  const id = +el.dataset.id;
  COMMENTS_FOR[id] = null; loadComments(id);
  openPage(() => {
    const p = (FEED || []).find(x => x.id === id);
    if (!p) return pageHead('Post') + '<div class="page-body"><p class="empty muted">This post was removed.</p></div>';
    const list = COMMENTS_FOR[id];
    return `${pageHead('Post', p.mine ? `<button class="link danger" data-act="post-del" data-id="${p.id}">Delete</button>` : `<button class="link" data-act="report" data-post="${p.id}">Report</button>`)}
    <div class="page-body thread">${postCard(p).replace('data-act="open-post"', '')}
      <h4 class="sect">Replies</h4>
      ${list === null ? '<p class="muted">Loading…</p>' : list.map(commentHTML).join('') || '<p class="muted">No replies yet. Say something encouraging.</p>'}
    </div>
    <form class="composer" id="commentForm" data-id="${p.id}"><input name="c" autocomplete="off" maxlength="1000" placeholder="Add an encouraging reply" aria-label="Reply"><button class="iconbtn solid" aria-label="Send">${icon('send', 18)}</button></form>`;
  });
};
async function addComment(form) {
  const text = form.c.value.trim(), id = +form.dataset.id;
  if (!text) return;
  form.c.disabled = true;
  try { await DB.comment(id, text.slice(0, 1000)); } catch (e) { form.c.disabled = false; return toast('Couldn’t post your reply'); }
  await loadComments(id); loadCommunity();
}
ACT['comment-del'] = async el => {
  try { await DB.deleteComment(+el.dataset.id); } catch (e) { return toast('Couldn’t delete'); }
  const ov = el.closest('.ov'), form = ov && $('#commentForm', ov);
  if (form) await loadComments(+form.dataset.id);
  loadCommunity();
};
ACT['post-del'] = async el => {
  try { await DB.deletePost(+el.dataset.id); } catch (e) { return toast('Couldn’t delete'); }
  closeOverlay(el.closest('.ov')); FEED = (FEED || []).filter(p => p.id !== +el.dataset.id); render(true); loadCommunity();
  toast('Post deleted');
};

ACT.report = el => {
  const target = el.dataset.post ? `data-post="${el.dataset.post}"` : `data-comment="${el.dataset.comment}"`;
  openOverlay(sheet(`<h2>Report this?</h2>
    <p class="muted">Reports are anonymous. Anything reported by several members is hidden until it’s reviewed.</p>
    <textarea id="repWhy" rows="3" maxlength="200" placeholder="What’s wrong with it? (optional)"></textarea>
    <button class="btn red" data-act="report-send" ${target}>Report</button><button class="btn ghost" data-act="close">Cancel</button>`), 'sheet');
};
ACT['report-send'] = async el => {
  const ov = el.closest('.ov');
  el.disabled = true;
  try {
    await DB.report({ postId: el.dataset.post ? +el.dataset.post : null, commentId: el.dataset.comment ? +el.dataset.comment : null, reason: $('#repWhy', ov).value.trim() });
    toast('Reported. Thanks for looking out for people.');
  } catch (e) {
    if (/duplicate|unique/.test(e.message)) toast('You’ve already reported this');
    else if (/row-level security/.test(e.message)) toast('New accounts can report after their first day');
    else toast('Couldn’t send the report');
  }
  closeOverlay(ov);
};

ACT.compose = () => {
  openOverlay(sheet(`<h2>New post</h2>
    <div class="chips" id="postTag">${['Win', 'Question', 'Tip', 'Reset'].map((t, i) => `<button class="chipbtn ${i ? '' : 'on'}" data-act="pick-chip">${t}</button>`).join('')}</div>
    <input id="postTitle" maxlength="120" placeholder="Title" aria-label="Title">
    <textarea id="postBody" rows="4" maxlength="2000" placeholder="Share a win, a question or what you learned" aria-label="Post"></textarea>
    <button class="btn violet" data-act="post-save">Post</button>
    <p class="muted sm">Other members see this under your username${ME ? ` (${esc(ME.username)})` : ''}. Be kind; posts that get reported may be hidden.</p>`), 'sheet');
};
ACT['post-save'] = async el => {
  const ov = el.closest('.ov'), title = $('#postTitle', ov).value.trim(), body = $('#postBody', ov).value.trim();
  if (!title || !body) return toast('Add a title and a few words');
  el.disabled = true;
  try { await DB.post({ title: title.slice(0, 120), body: body.slice(0, 2000), tag: $('#postTag .on', ov).textContent }); }
  catch (e) { el.disabled = false; return toast('Couldn’t post. Try again.'); }
  communityTab = 'forum'; communitySort = 'new'; FEED = null;
  closeOverlay(ov); go('community'); toast('Posted');
};

/* ---------- sounds (generated noise, no audio files) ---------- */
let AC = null, playing = null, soundNodes = [];
function stopSound() { soundNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { /* already stopped */ } }); soundNodes = []; playing = null; }
function noise(brown) {
  const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w * .5;
  }
  const src = AC.createBufferSource(); src.buffer = buf; src.loop = true; return src;
}
ACT.sound = el => {
  const id = el.dataset.id, was = playing;
  stopSound();
  if (was !== id) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      AC.resume();
      const gain = AC.createGain(); gain.connect(AC.destination);
      const src = noise(id !== 'rain');
      if (id === 'rain') {
        const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
        src.connect(hp); hp.connect(gain); gain.gain.value = .16; soundNodes.push(hp);
      } else if (id === 'ocean') {
        const lfo = AC.createOscillator(), depth = AC.createGain();
        lfo.frequency.value = .11; depth.gain.value = .28; gain.gain.value = .34;
        lfo.connect(depth); depth.connect(gain.gain); lfo.start();
        src.connect(gain); soundNodes.push(lfo, depth);
      } else { src.connect(gain); gain.gain.value = .5; }
      src.start(); soundNodes.push(src, gain); playing = id;
    } catch (err) { toast('Audio isn’t available here'); }
  }
  render(true);
};

/* ---------- profile ---------- */
ACT['edit-profile'] = () => {
  openOverlay(sheet(`<h2>Your details</h2>
    <label class="label" for="pName">Name</label><input id="pName" maxlength="24" value="${esc(S.name)}">
    <label class="label" for="pAge">Age</label><input id="pAge" type="number" min="18" max="99" value="${esc(S.age)}">
    <label class="label" for="pWhy">Why are you quitting?</label><textarea id="pWhy" rows="3" maxlength="300">${esc(S.reasons)}</textarea>
    <button class="btn violet" data-act="profile-save">Save</button>`), 'sheet');
};
ACT['profile-save'] = el => {
  const ov = el.closest('.ov');
  S.name = $('#pName', ov).value.trim().slice(0, 24) || S.name;
  S.age = Math.max(18, Math.min(99, +$('#pAge', ov).value || S.age));
  S.reasons = $('#pWhy', ov).value.trim().slice(0, 300) || S.reasons;
  save(); closeOverlay(ov); render(true); toast('Saved');
};
ACT['replay-onboarding'] = () => startOnboarding();
