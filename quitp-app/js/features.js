'use strict';
/* Overlays and features: pledge, breathing, reset, panic, journal,
   orbs and milestones, lessons, community posts, sounds, profile edits. */

/* ---------- overlay plumbing ---------- */
/* Every overlay is a dialog: focus moves into it when it opens and back to where it was when it closes. */
function openOverlay(html, cls = 'full', renderFn) {
  const el = document.createElement('div');
  el.className = 'ov ' + cls;
  el.innerHTML = html;
  el.tabIndex = -1;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el._back = document.activeElement;
  if (renderFn) el._render = renderFn;
  $('#overlays').append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  el.focus({ preventScroll: true });
  return el;
}
function closeOverlay(el) {
  el = el || $('#overlays').lastElementChild;
  if (!el || el._closing) return;
  el._closing = true;
  if (el._onclose) el._onclose();
  el.classList.remove('in');
  if (el.contains(document.activeElement) && el._back && el._back.isConnected) el._back.focus({ preventScroll: true });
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
const sheet = inner => `<div class="backdrop" data-act="close"></div><div class="sheet-body"><span class="grab"></span>${inner}</div>`;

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

/* Tab stays inside the overlay on top. */
document.addEventListener('keydown', e => {
  const top = topOverlay();
  if (e.key !== 'Tab' || !top) return;
  const stops = $$('button, [href], input, textarea, select, [tabindex="0"]', top).filter(x => !x.disabled && x.getClientRects().length);
  const first = stops[0], last = stops[stops.length - 1], at = document.activeElement;
  if (!stops.length) e.preventDefault();
  else if (!top.contains(at) || at === top) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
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

/* Runs an exercise inside box, which holds .b-art (canvas), .b-word and .b-label. It loops until stopped.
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
  const stopOrb = breathOrb($('.b-art', box), now => {
    const x = Math.min(1, Math.max(0, (now - move.at) / (move.secs * 1000)));
    return move.from + (move.to - move.from) * (1 - Math.cos(Math.PI * x)) / 2;
  });
  return () => { clearTimeout(timer); stopOrb(); };
}
const BREATH_STAGE = `<div class="b-stage"><canvas class="b-art" aria-hidden="true"></canvas><span class="b-word" aria-hidden="true">Ready</span></div>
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
    if (left <= 0) { closeOverlay(el); toast('Session complete. Nicely done.'); }
  }, 1000);
  el._onclose = () => { clearInterval(clock); stop(); };
}

/* The breathing orb: one circle of pale light that grows as the lungs fill and settles as they empty.
   Back to front:
     outer ring – where a full breath ends; it lights as the orb reaches it
     body       – a soft, see-through fill, so the camera on the Panic screen still shows through
     echoes     – two faint rings that trail the edge: inside it on the way in, outside it on the way out
     edge       – the bright rim, with the only colour in the drawing: a violet glow
   level(now) says how full the lungs are, 0 to 1. Returns a function that stops the drawing. */
function breathOrb(canvas, level) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, INK = '236, 230, 255';
  const echo = [0, 0];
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

    const S = Math.min(w, h), cx = w / 2, cy = h / 2;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    shown += (level(now) - shown) * Math.min(1, dt * 8);
    echo[0] += (shown - echo[0]) * Math.min(1, dt * 3.2);
    echo[1] += (shown - echo[1]) * Math.min(1, dt * 1.9);

    const circle = r => { g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); };
    const size = l => S * (0.2 + 0.215 * l), r = size(shown);               // never smaller than the word in the middle
    const near = Math.min(1, Math.max(0, (shown - 0.86) / 0.14)), full = near * near * (3 - 2 * near);

    g.lineWidth = 1;
    g.strokeStyle = `rgba(${INK}, ${0.16 + 0.38 * full})`; circle(S * 0.43); g.stroke();

    const body = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    body.addColorStop(0, `rgba(${INK}, .03)`); body.addColorStop(0.6, `rgba(${INK}, .07)`); body.addColorStop(0.9, `rgba(${INK}, .16)`); body.addColorStop(1, `rgba(${INK}, .3)`);
    g.fillStyle = body; circle(r); g.fill();

    if (!calm) echo.forEach((e, n) => { g.strokeStyle = `rgba(${INK}, ${0.3 - n * 0.12})`; circle(size(e)); g.stroke(); });

    g.save();
    g.shadowColor = 'rgba(150, 112, 255, .95)'; g.shadowBlur = S * 0.07 * dpr * (0.45 + 0.55 * shown);
    g.strokeStyle = `rgba(${INK}, .95)`; g.lineWidth = 1.7; circle(r); g.stroke();
    g.restore();
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
ACT.breathe = el => openBreathe(EXERCISES.find(x => x.id === el.dataset.id) || EXERCISES[0]);

/* ---------- reset (log a relapse) ---------- */
const UNDO_MS = 6000;
let pendingReset = null;      // a relapse just logged that can still be undone: { before, timer }

ACT.reset = () => {
  openOverlay(sheet(`
    <h2>Log a relapse?</h2>
    <p class="muted">A relapse doesn’t erase the ${streakDays()} ${streakDays() === 1 ? 'day' : 'days'} you just did. Log it honestly and start again from now.</p>
    <p class="label">What set it off? (optional)</p>
    <div class="chips" id="trigChips">${TRIGGERS.map(t => `<button type="button" class="chipbtn" data-act="pick-chip" aria-pressed="false">${t}</button>`).join('')}</div>
    <textarea id="resetNote" rows="2" placeholder="Anything you want to remember about it (optional)"></textarea>
    <button class="btn red" data-act="confirm-reset">I relapsed</button>
    <button class="btn ghost" data-act="close">I’m still going</button>`), 'sheet');
};
ACT['pick-chip'] = el => { $$('.chipbtn', el.parentElement).forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); };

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
  DB.resetStreak().then(at => { S.startAt = at; render(true); loadPact(); }).catch(() => toast('Couldn’t reach the server. Your relapse is saved on this device.'));
}
/* Leaving the page ends the undo window early, so a logged relapse is never lost. */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') commitReset(); });
window.addEventListener('pagehide', commitReset);

/* ---------- sheets that hand over to something else ---------- */
/* Items opened from a sheet close the sheet first. */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-from-sheet]');
  if (el) closeOverlay(el.closest('.ov'));
}, true);

ACT['open-board'] = () => { communityTab = 'board'; go('community'); };

/* ---------- panic ---------- */
let camStream = null;
function stopCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } }

/* The Panic Button opens on the mirror: the camera, full screen, with the ways out underneath it. Breathing is one of
   them: it swaps the camera for the orb, and the same button swaps back. (.mirror on the overlay is the camera side.)
   If the camera is refused or missing, it opens on the words instead (.words): lines typed big, with the streak ticking
   under them, and the same button swaps between the words and breathing. */
ACT.panic = () => {
  S.urges[today()] = (S.urges[today()] || 0) + 1; save();
  const el = openOverlay(`
    <video class="panic-cam" autoplay playsinline muted hidden></video>
    <div class="panic-tint"></div>
    <header class="panic-head"><span class="logo sm">Untempted</span><button class="iconbtn" data-act="close" aria-label="Close">${icon('x')}</button></header>
    <div class="center-col">
      ${BREATH_STAGE}
      <p class="panic-say" aria-live="polite"></p>
      <p class="panic-sr" aria-live="polite"></p>
      <div class="panic-clock"><small>Clean for</small><b></b></div>
      <p class="panic-note" aria-live="polite"></p>
    </div>
    <div class="panic-actions">
      <button class="btn ghost-w" data-act="panic-swap"></button>
      <button class="btn white" data-act="panic-help">I need more help</button>
    </div>`, 'full panicov');
  const done = setTimeout(() => { $('.panic-note', el).textContent = 'One minute down. Stay as long as you need.'; }, 60000);
  el._onclose = () => { if (el._stopBreath) el._stopBreath(); if (el._stopLines) el._stopLines(); clearTimeout(done); stopCam(); };
  panicMirror(el);
};

/* Shows the camera. If there isn't one, or it's refused, the screen goes to the words, and stays off the camera after that. */
async function panicMirror(ov) {
  const vid = $('.panic-cam', ov), here = () => ov.isConnected && ov.classList.contains('mirror');
  if (ov._stopBreath) { ov._stopBreath(); ov._stopBreath = null; }
  ov.classList.remove('words'); ov.classList.add('mirror');
  $('[data-act="panic-swap"]', ov).innerHTML = `${icon('leaf', 18)} Breathe`;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });   // ask for full HD; the default is 640×480, which goes soft full-screen
    if (!here()) return stream.getTracks().forEach(t => t.stop());   // closed, or swapped to breathing, while the browser was still asking
    stopCam(); camStream = stream;
    vid.srcObject = stream; vid.hidden = false;
    if (ov._stopLines) ov._stopLines();
    ov._stopLines = panicLines(ov);
  } catch (err) {
    if (!here()) return;
    ov._noCam = true;
    panicWords(ov);
  }
}
/* Puts the camera or the words away and starts the breathing from the top. */
function panicBreathe(ov) {
  const vid = $('.panic-cam', ov);
  stopCam(); vid.hidden = true; vid.srcObject = null;
  if (ov._stopLines) { ov._stopLines(); ov._stopLines = null; }
  ov.classList.remove('mirror', 'words');
  $('[data-act="panic-swap"]', ov).innerHTML = ov._noCam ? `${icon('bolt', 18)} Motivation` : `${icon('camera', 18)} Look at yourself`;
  $('.b-word', ov).textContent = 'Ready'; $('.b-label', ov).textContent = 'Get comfortable';
  ov._stopBreath = runBreath(ov, EXERCISES[0]);
}
/* The screen without the camera: the words, with "Breathe" to swap to the orb. */
function panicWords(ov) {
  const vid = $('.panic-cam', ov);
  stopCam(); vid.hidden = true; vid.srcObject = null;
  if (ov._stopBreath) { ov._stopBreath(); ov._stopBreath = null; }
  if (ov._stopLines) { ov._stopLines(); ov._stopLines = null; }
  ov.classList.remove('mirror'); ov.classList.add('words');
  $('[data-act="panic-swap"]', ov).innerHTML = `${icon('leaf', 18)} Breathe`;
  ov._stopLines = panicType(ov);
}
/* The motivation lines, with the streak among them once there is one. */
const streakLine = d => `${d} ${d === 1 ? 'day' : 'days'} clean. Don’t waste ${d === 1 ? 'it' : 'them'}.`;
function panicLineSet() {
  const d = streakDays();
  return d >= 1 ? [...PANIC_LINES, streakLine(d)] : PANIC_LINES.filter(l => !/streak/i.test(l));
}
/* The words: each line typed out big in the middle, held a moment with the cursor blinking, then taken back fast. The
   whole line is set from the start with the untyped part see-through, so nothing moves while it types. Each time the
   screen opens it starts on the hook, the question there at once and the answer typed under it. After that the lines
   come in a new order each time round, and every third one is one of the person's goals, one at a time, as a sentence.
   The streak ticks under them. With reduced motion the lines appear whole. Screen readers get each line once, from
   .panic-sr, not a letter at a time. Returns a function that stops it all. */
function panicType(ov) {
  const el = $('.panic-say', ov), sr = $('.panic-sr', ov), clock = $('.panic-clock b', ov);
  const lines = panicLineSet().filter(l => l !== PANIC_HOOK.say && !PANIC_MIRROR_ONLY.includes(l));
  const goals = (S.goals || []).map(i => GOALS[i] && GOALS[i][0]).filter(Boolean);
  const goalLine = i => { const g = goals[i % goals.length]; return (i % 2 ? 'Do it for ' : 'You wanted ') + (GOAL_SAID[g] || g.toLowerCase()) + '.'; };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer, ticker;
  const wait = ms => new Promise(r => { timer = setTimeout(r, ms); });   // once stopped, the pending wait never ends, so nothing more is drawn
  const draw = (line, n, ask = '') => {
    // the word around the cursor stays whole (from the last space or hyphen to the next), or the cursor could split it across two lines
    const ws = Math.max(line.lastIndexOf(' ', n - 1), line.lastIndexOf('-', n - 1)) + 1;
    const sp = line.indexOf(' ', n), hy = line.indexOf('-', n);
    const we = Math.min(sp < 0 ? line.length : sp, hy < 0 ? line.length : hy + 1);
    el.innerHTML = `<span>${ask && `<span class="ask">${esc(ask)}</span>`}${esc(line.slice(0, ws))}<span class="w">${esc(line.slice(ws, n))}<span class="caret"></span><span class="rest">${esc(line.slice(n, we))}</span></span><span class="rest">${esc(line.slice(we))}</span></span>`;
  };
  const play = async (line, hold, ask) => {
    sr.textContent = ask ? `${ask} ${line}` : line;
    el.classList.remove('idle');
    if (still) draw(line, line.length, ask);
    else for (let n = 1; n <= line.length; n++) { draw(line, n, ask); await wait(/[.,!?]/.test(line[n - 1]) ? 110 : 22 + Math.random() * 18); }
    el.classList.add('idle');
    await wait(still ? hold + 1500 : hold);
    el.classList.remove('idle');
    if (!still) for (let n = line.length - 1; n >= 0; n--) { draw(line, n, ask); await wait(9); }
    el.innerHTML = '<span><span class="caret"></span></span>';
    await wait(200);
  };
  const pad = n => String(n).padStart(2, '0');
  const tick = () => {
    const s = Math.floor(elapsed() / 1000);
    clock.innerHTML = `${Math.floor(s / 86400)}<i>d</i>${pad(Math.floor(s / 3600) % 24)}<i>h</i>${pad(Math.floor(s / 60) % 60)}<i>m</i>${pad(s % 60)}<i>s</i>`;
  };
  tick(); ticker = setInterval(tick, 1000);
  el.setAttribute('aria-hidden', 'true');
  const hook = !ov._hooked; ov._hooked = true;
  if (hook) draw(PANIC_HOOK.say, 0, PANIC_HOOK.ask); else el.innerHTML = '<span><span class="caret"></span></span>';
  (async () => {
    if (hook) { await wait(350); await play(PANIC_HOOK.say, 1800, PANIC_HOOK.ask); } else await wait(300);
    let queue = [], last = '', count = 0, goalAt = 0;
    for (;;) {
      if (!queue.length) { queue = [...lines].sort(() => Math.random() - 0.5); if (queue[0] === last) queue.push(queue.shift()); }   // never the same line twice running
      await play(goals.length && count++ % 3 === 1 ? goalLine(goalAt++) : (last = queue.shift()), 1100);
    }
  })();
  return () => { clearTimeout(timer); clearInterval(ticker); el.innerHTML = ''; el.classList.remove('idle'); el.removeAttribute('aria-hidden'); sr.textContent = ''; };
}
/* The lines on the mirror: one short line at a time, in red, across the top of the picture. Each one lands hard and
   holds for about three seconds. They start a moment after the camera comes on and keep going, in a new order each time
   round, with the streak among them once there is one. Returns a function that stops them. */
function panicLines(ov) {
  const el = $('.panic-say', ov), lines = panicLineSet();
  let queue = [], timer;
  const show = () => {
    if (!queue.length) {
      queue = [...lines].sort(() => Math.random() - 0.5);
      if (queue[0] === el.textContent) queue.push(queue.shift());   // never the same line twice running
    }
    el.textContent = queue.shift();
    el.classList.add('in');
    timer = setTimeout(() => { el.classList.remove('in'); timer = setTimeout(show, 450); }, 3200);
  };
  timer = setTimeout(show, 1200);
  return () => { clearTimeout(timer); el.classList.remove('in'); el.textContent = ''; };
}
ACT['panic-swap'] = el => {
  const ov = el.closest('.ov');
  if (ov.classList.contains('mirror') || ov.classList.contains('words')) panicBreathe(ov);
  else if (ov._noCam) panicWords(ov);
  else panicMirror(ov);
};

ACT['panic-help'] = () => {
  openOverlay(sheet(`
    <h2>Let’s get through the next minute</h2>
    <p class="muted">Pick one. Any of them is better than staying where you are.</p>
    <div class="list flat">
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
function journalPage() {
  return `${pageHead('Journal', `<button class="iconbtn solid" data-act="journal-new" aria-label="New entry">${icon('plus')}</button>`)}
  <div class="page-body">${S.journal.length ? S.journal.map(j => `<article class="card entry"><div class="row between"><span class="muted sm">${fmtDate(j.at, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span>${MOOD_FACES[j.mood - 1] || ''}</span></div><p>${esc(j.text)}</p><button class="link danger" data-act="journal-del" data-id="${j.id}">Delete</button></article>`).join('') : '<p class="empty muted">Nothing here yet. Writing down an urge is one of the fastest ways to shrink it.</p>'}</div>`;
}
ACT['open-journal'] = () => openPage(journalPage);
ACT['journal-new'] = () => {
  openOverlay(sheet(`<h2>New entry</h2>
    <div id="jMood">${moodRow(3, 'pick-mood')}</div>
    <textarea id="jText" rows="5" maxlength="1000" placeholder="What happened today? What helped?"></textarea>
    <button class="btn violet" data-act="journal-save">Save entry</button>`), 'sheet');
};
ACT['pick-mood'] = el => $$('button', el.parentElement).forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); });
ACT['journal-save'] = el => {
  const ov = el.closest('.ov'), text = $('#jText', ov).value.trim();
  if (!text) return toast('Write a line or two first');
  S.journal.unshift({ id: 'j' + Date.now(), at: Date.now(), mood: +($('#jMood .on', ov) || { dataset: { v: 3 } }).dataset.v, text });
  markTodo('journal'); closeOverlay(ov); refreshOverlays(); render(true); toast('Entry saved');
};
ACT['journal-del'] = el => { S.journal = S.journal.filter(j => j.id !== el.dataset.id); save(); refreshOverlays(); render(true); };

/* ---------- orbs ---------- */
function orbsPage() {
  const d = streakDays(), cur = currentOrb(), nx = nextOrb();
  return `${pageHead('Orbs')}
  <div class="page-body">
    <section class="orb-hero">${orbHTML(cur, 150)}<h2 class="display">${cur.name}</h2>
      <p class="muted">${nx ? `${nx.days - d} more ${nx.days - d === 1 ? 'day' : 'days'} to reach ${nx.name}` : 'You hold every orb.'}</p>
      ${nx ? `<div class="bar"><i style="width:${Math.min(100, (d - cur.days) / (nx.days - cur.days) * 100)}%"></i></div>` : ''}
    </section>
    <div class="orbgrid">${ORBS.map(o => `<div class="orbcell ${d >= o.days ? '' : 'locked'}">${orbHTML(o, 78, 'still')}${d >= o.days ? '' : `<span class="lockic">${icon('lock', 16)}</span>`}<b>${o.name}</b><small>${o.days ? o.days + (o.days === 1 ? ' day' : ' days') : 'Day zero'}</small></div>`).join('')}</div>
  </div>`;
}
ACT['open-orbs'] = () => openPage(orbsPage);

/* ---------- milestones: a moment when a new orb is reached ---------- */
/* Called every second by tick(). Does nothing while another screen is on top or a relapse can still be undone. */
function checkMilestone() {
  if (!ME || !S.onboarded || pendingReset || $('#overlays').childElementCount) return;
  const r = nextCelebration(ORBS, streakDays(), S.seenOrb);
  if (r.seen === S.seenOrb) return;
  S.seenOrb = r.seen; save();
  if (r.orb) { render(true); celebrate(r.orb); }       // redraw first, so the screen behind shows the new orb
}

function celebrate(orb) {
  const whole = orb.days === GOAL_DAYS, nx = ORBS.find(o => o.days > orb.days);
  const days = `${orb.days} ${orb.days === 1 ? 'day' : 'days'}`;
  openOverlay(`
    <div class="center-col">
      <div class="cele-orb">${orbHTML(orb, 190)}</div>
      <p class="cele-tag">${whole ? 'Challenge complete' : 'New orb'}</p>
      <h2 class="display xl">${whole ? `${GOAL_DAYS} days.` : orb.name}</h2>
      <p class="lead">${whole ? `You did it. ${orb.name} is yours.` : `You reached ${days}. ${orb.name} is yours.`}</p>
      ${nx ? `<p class="muted">Next is ${nx.name}, at ${nx.days} days.</p>` : ''}
    </div>
    <div class="cele-acts">
      ${whole ? `<button class="btn white" data-act="open-unwrapped" data-from-sheet="1">See your Unwrapped</button><button class="btn ghost" data-act="close">Keep going</button>`
        : `<button class="btn white" data-act="close">Keep going</button>`}
    </div>`, 'full cele').style.cssText = `--c1:${orb.c[0]};--c2:${orb.c[1]};--c3:${orb.c[2]}`;
}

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
/* A lesson is read one card at a time. Next, or a tap on the card, moves on; the round button, or a tap on the
   card's left edge, goes back. One card puts a question first and gives the study's answer on the next tap, and
   the last card is the thing to do. READING is the lesson that is open: which card it is on, and whether that
   question has been answered yet. */
let READING = null;

ACT['open-lesson'] = el => {
  const l = LESSONS.find(x => x.id === el.dataset.id);
  if (!l) return;
  const R = READING = { l, at: 0, told: false, on: false, turn: 0, move: '' };
  R.page = openPage(() => lessonHTML(R), 'lesson-page');
  R.page.style.setProperty('--h', l.hue);
  R.page._onclose = () => { hush(); if (READING === R) READING = null; };
  if (canSpeak) speechSynthesis.getVoices();          // starts the device's list of voices loading, in case Listen has to fall back on one
};

function lessonHTML(R) {
  const { l, at, on } = R, c = l.cards[at], n = l.cards.length + 1;
  const asking = c && c.ask && !R.told, done = S.lessonsDone.includes(l.id);
  let card;
  if (!c) card = `<span class="lc-kicker">Do this</span><h1>${l.todo}</h1>
        <div class="lc-src"><span class="tag">Sources</span>${l.src.map(x => `<p>${x}</p>`).join('')}</div>`;
  else if (asking) card = `<p>${c.setup}</p><h1>${c.ask}</h1>`;
  else card = `${c.ask ? `<p class="lc-asked">${c.ask}</p>`
    : at ? '' : `<span class="lc-kicker">${l.title}</span>`}<h1>${c.h}</h1><p>${c.p}</p>`;
  return `<header class="page-head lc-head">
      <button class="iconbtn" data-act="close" aria-label="Close lesson">${icon('x')}</button>
      <span class="lc-dots" role="img" aria-label="Card ${at + 1} of ${n}">${Array.from({ length: n }, (_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</span>
      <button class="lc-listen ${on ? 'on' : ''}" data-act="lesson-listen" aria-pressed="${on}">${icon(on ? 'pause' : 'sound', 18)}${on ? 'Pause' : 'Listen'}</button>
    </header>
    <div class="lc-stage" data-act="lesson-tap"><div class="lc-card ${R.move}" aria-live="polite">${card}</div></div>
    <footer class="lc-foot">
      ${at ? `<button class="lc-back" data-act="lesson-back" aria-label="Previous card">${icon('back')}</button>` : ''}
      ${!c ? `<button class="btn ${done ? 'ghost' : 'violet'}" data-act="lesson-done" data-id="${l.id}">${done ? 'Done' : 'Finish lesson'}</button>`
    : '<button class="btn violet" data-act="lesson-next">Next</button>'}
    </footer>`;
}

/* Redraws the open lesson after something in it changed. The keyboard keeps its place, and with Listen on the card is read aloud. */
function lessonShow(move = '') {
  const R = READING, held = R.page.contains(document.activeElement) && document.activeElement.dataset.act;
  R.move = move; R.page._render(); R.move = '';
  if (held) ($(`[data-act="${held}"]`, R.page) || $('.lc-foot .btn', R.page) || R.page).focus({ preventScroll: true });
  if (R.on) lessonRead();
}
/* One card on (1) or back (-1). The question and its answer share a card: going on from the question shows the answer, going back from the answer shows the question. */
function lessonStep(dir) {
  const R = READING, c = R && R.l.cards[R.at];
  if (!R) return;
  if (c && c.ask && R.told !== dir > 0) { R.told = dir > 0; return lessonShow(dir > 0 ? 'up' : 'rev'); }
  const to = R.at + dir;
  if (to < 0 || to > R.l.cards.length) return;
  R.at = to;
  lessonShow(dir > 0 ? 'fwd' : 'rev');
}
ACT['lesson-next'] = () => lessonStep(1);
ACT['lesson-back'] = () => lessonStep(-1);
ACT['lesson-tap'] = (el, e) => {
  if (String(getSelection())) return;                 // text was being selected, not tapped
  const box = el.getBoundingClientRect();
  lessonStep(e.clientX - box.left < box.width * .28 ? -1 : 1);
};
ACT['lesson-done'] = el => {
  if (!S.lessonsDone.includes(el.dataset.id)) S.lessonsDone.push(el.dataset.id);
  markTodo('lesson'); closeOverlay(el.closest('.ov')); render(true); toast('Lesson complete');
};
/* Arrow keys turn the cards while the lesson is the top thing on screen. */
document.addEventListener('keydown', e => {
  if (!READING || topOverlay() !== READING.page) return;
  if (e.key === 'ArrowRight') lessonStep(1);
  else if (e.key === 'ArrowLeft') lessonStep(-1);
});

/* Listen plays the lesson's narration and turns the cards as it goes. Every card has its own recorded clip in
   audio/lessons, and the card with the question has a second one for its answer (see lessonClip in data.js). */
function lessonRead() {
  const R = READING, turn = ++R.turn;
  const { name, text } = lessonClip(R.l, R.at, R.told);
  const live = () => READING === R && R.turn === turn && R.on;      // still open, still on this card, still listening
  const next = () => setTimeout(() => {
    if (!live()) return;
    if (R.at < R.l.cards.length) lessonStep(1); else { R.on = false; lessonShow(); }
  }, 450);
  const a = R.clip = R.clip || new Audio();
  hush();
  a.onended = next;
  a.onerror = () => { if (live()) lessonSpeak(text, next, live); };
  if (a.dataset.name !== name) { a.dataset.name = name; a.src = `audio/lessons/${name}.mp3`; }
  else if (a.error) return lessonSpeak(text, next, live);
  else if (a.ended) a.currentTime = 0;                               // otherwise it was paused part-way, and carries on from there
  a.play().catch(err => { if (err.name === 'NotAllowedError' && live()) lessonQuiet(); });
}
function hush() {
  if (READING && READING.clip) READING.clip.pause();
  if (canSpeak) speechSynthesis.cancel();
}
function lessonQuiet() { READING.on = false; lessonShow(); toast('Couldn’t play this lesson'); }

/* If a clip won't load, the device's own voice reads that card instead, a sentence at a time (some browsers cut a
   long passage off part-way through). The voice is the one the device is set to, if that speaks English. Otherwise a
   British one is asked for, the lessons being written in British English; asking a Mac for American English by
   language alone can get one of its joke voices. */
const canSpeak = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function lessonSpeak(text, next, live) {
  if (!canSpeak) return lessonQuiet();
  const own = speechSynthesis.getVoices().find(v => v.default), voice = own && /^en/i.test(own.lang) ? own : null;
  READING.said = text.match(/[^.!?]+[.!?]+[”’)]*\s*|[^.!?]+$/g).map(s => new SpeechSynthesisUtterance(s.trim()));     // kept, so they aren't thrown away mid-speech
  READING.said.forEach((u, i, all) => {
    u.voice = voice; u.lang = voice ? voice.lang : 'en-GB'; u.rate = .95;
    u.onerror = ev => { if (live() && ev.error !== 'interrupted' && ev.error !== 'canceled') lessonQuiet(); };
    if (i === all.length - 1) u.onend = next;
    speechSynthesis.speak(u);
  });
}
ACT['lesson-listen'] = () => {
  const R = READING;
  R.on = !R.on;
  if (!R.on) { R.turn++; hush(); }
  lessonShow();
};
window.addEventListener('pagehide', hush);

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

/* ---------- sounds (generated in the browser, no audio files) ---------- */
let AC = null, playing = null, live = null;       // live: the sound that is playing now, { out, nodes }
const NOISE = {};                                 // noise loops, made once each

/* A stereo loop of noise. white is hiss, pink is softer (less treble), brown is a low rumble, and drops is
   separate short ticks. The end is cross-faded into the start, so the loop point can't be heard. */
function noiseLoop(ctx, kind, secs) {
  const sr = ctx.sampleRate, key = kind + secs + '@' + sr;
  if (NOISE[key]) return NOISE[key];
  const n = Math.round(sr * secs), fade = Math.round(sr * .3), buf = ctx.createBuffer(2, n, sr), tick = Math.exp(-1 / (sr * .006));
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(n + fade), d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, env = 0;
    for (let i = 0; i < n + fade; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + .02 * w) / 1.02; raw[i] = last * 3.5; }
      else if (kind === 'pink') {
        b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
        b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
      } else if (kind === 'drops') {
        if (Math.random() < 60 / sr) env = Math.max(env, Math.random() ** 2);      // about 60 drops a second on each side, most of them faint
        raw[i] = w * env; env *= tick;
      } else raw[i] = w * .5;
    }
    for (let i = 0; i < n; i++) {
      const a = i / fade * Math.PI / 2;
      d[i] = i < fade ? raw[i] * Math.sin(a) + raw[n + i] * Math.cos(a) : raw[i];
    }
  }
  return NOISE[key] = buf;
}

/* Builds one sound out of noise, filters and slow waves. Everything ends up in `out`, which starts silent and fades in. */
function buildSound(ctx, id) {
  const out = ctx.createGain(), nodes = [out];
  const keep = n => (nodes.push(n), n);
  const chain = (...ns) => ns.reduce((a, b) => (a.connect(b), b));
  const loop = (kind, secs) => { const s = keep(ctx.createBufferSource()); s.buffer = noiseLoop(ctx, kind, secs); s.loop = true; s.start(); return s; };
  const filter = (type, hz, q) => { const f = keep(ctx.createBiquadFilter()); f.type = type; f.frequency.value = hz; if (q) f.Q.value = q; return f; };
  const gain = v => { const g = keep(ctx.createGain()); g.gain.value = v; return g; };
  const slow = hz => { const o = keep(ctx.createOscillator()); o.frequency.value = hz; o.start(); return o; };

  if (id === 'rain') {
    // A light shower heard from indoors: the sharp hiss is rolled off, single drops patter over it, and there is a little warmth underneath.
    chain(loop('pink', 9), filter('highpass', 450), filter('lowpass', 4500), gain(.22), out);
    chain(loop('drops', 7), filter('bandpass', 2400, .6), gain(.3), out);
    chain(loop('brown', 11), filter('lowpass', 160), gain(.02), out);
  } else if (id === 'ocean') {
    // The swell is two slow waves of different lengths, so no two breakers are alike. Each one rises quickly and draws back slowly.
    const shape = ctx.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, .35, .12]));
    const swell = keep(ctx.createWaveShaper());                          // turns the waves into 0..1, with long quiet troughs
    swell.curve = Float32Array.from({ length: 257 }, (_, i) => (i / 256) ** 2);
    [[.097, .62], [.061, .38]].forEach(([hz, amt]) => { const o = slow(hz); o.setPeriodicWave(shape); chain(o, gain(amt), swell); });
    // The wave: louder and brighter as it breaks.
    const wash = filter('lowpass', 420), washLevel = gain(.09);
    chain(loop('pink', 9), wash, washLevel, out);
    chain(swell, gain(1500), wash.frequency);
    chain(swell, gain(.6), washLevel.gain);
    // Foam hissing as the water draws back, a moment after the wave breaks.
    const foamLevel = gain(0), late = keep(ctx.createDelay(3));
    late.delayTime.value = 1.6;
    chain(loop('white', 5), filter('highpass', 2500), filter('lowpass', 7000), foamLevel, out);
    chain(swell, late, gain(.12), foamLevel.gain);
    // The deep water underneath, always there.
    const deep = gain(.14);
    chain(loop('brown', 11), filter('lowpass', 220), deep, out);
    chain(swell, gain(.1), deep.gain);
  } else {
    // Wind. Gusts are three slow waves that never line up the same way twice; a stronger gust is louder and whistles higher.
    const gust = gain(1);
    [[.043, .5], [.071, .3], [.127, .2]].forEach(([hz, amt]) => chain(slow(hz), gain(amt), gust));
    // The howl: narrow bands of the noise ring, like wind through a gap. The second one wanders a little on its own.
    const air = loop('pink', 9), wander = chain(slow(.19), gain(.25));
    [[440, 18, 2], [700, 26, .9]].forEach(([hz, q, level], i) => {
      const band = filter('bandpass', hz, q), g = gain(level);
      chain(air, band, g, out);
      chain(gust, gain(700), band.detune);
      chain(gust, gain(level * .8), g.gain);
      if (i) chain(wander, gain(300), band.detune);
    });
    // The body of the wind: a broad rush that swells with the gusts.
    const rush = filter('lowpass', 600), rushLevel = gain(.28);
    chain(air, rush, rushLevel, out);
    chain(gust, gain(350), rush.frequency);
    chain(gust, gain(.17), rushLevel.gain);
  }
  out.gain.value = 0;
  out.gain.setTargetAtTime(1, ctx.currentTime, .6);                      // fades in over a couple of seconds
  return { out, nodes };
}

function stopSound() {
  playing = null;
  if (!live) return;
  const { out, nodes } = live;
  live = null;
  out.gain.setTargetAtTime(0, AC.currentTime, .1);                       // a short fade, so stopping doesn't click
  setTimeout(() => nodes.forEach(n => { try { if (n.stop) n.stop(); n.disconnect(); } catch (e) { /* already stopped */ } }), 700);
}
ACT.sound = el => {
  const id = el.dataset.id, was = playing;
  stopSound();
  if (was !== id) {
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      AC.resume();
      live = buildSound(AC, id);
      live.out.connect(AC.destination);
      playing = id;
    } catch (err) { toast('Audio isn’t available here'); }
  }
  render(true);
};

/* ---------- profile ---------- */
ACT['edit-profile'] = () => {
  openOverlay(sheet(`<h2>Your details</h2>
    <label class="label" for="pName">Name</label><input id="pName" maxlength="24" value="${esc(S.name)}">
    <label class="label" for="pAge">Age</label><input id="pAge" type="number" min="13" max="99" value="${esc(S.age)}">
    <label class="label" for="pWhy">Why are you quitting?</label><textarea id="pWhy" rows="3" maxlength="300">${esc(S.reasons)}</textarea>
    <button class="btn violet" data-act="profile-save">Save</button>`), 'sheet');
};
ACT['profile-save'] = el => {
  const ov = el.closest('.ov');
  S.name = $('#pName', ov).value.trim().slice(0, 24) || S.name;
  S.age = Math.max(13, Math.min(99, +$('#pAge', ov).value || S.age));
  S.reasons = $('#pWhy', ov).value.trim().slice(0, 300) || S.reasons;
  save(); closeOverlay(ov); render(true); toast('Saved');
};
ACT['replay-onboarding'] = () => startOnboarding();
