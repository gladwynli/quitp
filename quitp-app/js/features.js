'use strict';
/* Overlays and features: pledge, breathing, reset, panic, journal,
   blocker, orbs, lessons, community posts, sounds, profile edits. */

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
  if (e.target === e.currentTarget && top && !top.classList.contains('ob')) closeOverlay(top);
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const top = topOverlay();
  if (top && !top.classList.contains('ob')) closeOverlay(top);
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

function openBreathe(ex) {
  const el = openOverlay(`
    <button class="iconbtn ov-x" data-act="close" aria-label="Close">${icon('x')}</button>
    <div class="center-col">
      <p class="muted">${ex.name}</p>
      <div class="b-stage"><div class="b-orb"></div></div>
      <h2 class="display b-label">Get comfortable</h2>
      <div class="hero-pill b-count">${fmtClock(ex.total)}</div>
    </div>`, 'full breathe');
  const orb = $('.b-orb', el), lab = $('.b-label', el), cnt = $('.b-count', el);
  let i = 0, left = ex.total, t1, t2;
  const phase = () => {
    const p = ex.phases[i++ % ex.phases.length];
    lab.textContent = p[0];
    orb.style.transitionDuration = p[1] + 's';
    orb.style.transform = `scale(${p[2]})`;
    t1 = setTimeout(phase, p[1] * 1000);
  };
  t1 = setTimeout(phase, 900);
  t2 = setInterval(() => {
    left--; cnt.textContent = fmtClock(Math.max(0, left));
    if (left <= 0) { markTodo('meditate'); closeOverlay(el); render(true); toast('Session complete. Nicely done.'); }
  }, 1000);
  el._onclose = () => { clearTimeout(t1); clearInterval(t2); };
}
ACT.meditate = () => openBreathe(EXERCISES[0]);
ACT.breathe = el => openBreathe(EXERCISES.find(x => x.id === el.dataset.id) || EXERCISES[0]);

/* ---------- reset (log a relapse) ---------- */
ACT.reset = () => {
  openOverlay(sheet(`
    <h2>Reset your timer?</h2>
    <p class="muted">A slip doesn’t erase the ${streakDays()} ${streakDays() === 1 ? 'day' : 'days'} you just did. Log it honestly and start again from now.</p>
    <p class="label">What set it off?</p>
    <div class="chips" id="trigChips">${TRIGGERS.map((t, i) => `<button class="chipbtn ${i ? '' : 'on'}" data-act="pick-chip">${t}</button>`).join('')}</div>
    <textarea id="resetNote" rows="2" placeholder="Anything you want to remember about it (optional)"></textarea>
    <button class="btn red" data-act="confirm-reset">Reset timer</button>
    <button class="btn ghost" data-act="close">I’m still going</button>`), 'sheet');
};
ACT['pick-chip'] = el => { $$('.chipbtn', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); };
ACT['confirm-reset'] = el => {
  const ov = el.closest('.ov');
  const trigger = ($('.chipbtn.on', ov) || {}).textContent || 'Something else';
  const note = $('#resetNote', ov).value.trim().slice(0, 300);
  S.best = bestDays();
  S.relapses.unshift({ at: Date.now(), trigger, note });
  S.startAt = Date.now();
  if (note) S.journal.unshift({ id: 'j' + Date.now(), at: Date.now(), mood: 2, text: `Reset (${trigger}). ${note}` });
  save();
  closeAll(); render();
  toast('Timer reset. Day one starts now.');
  DB.resetStreak().then(at => { S.startAt = at; render(true); }).catch(() => toast('Couldn’t reach the server. Your reset is saved on this device.'));
};

/* ---------- more menu ---------- */
ACT.more = () => {
  const items = [
    ['open-journal', 'pen', 'Journal', `${S.journal.length} entries`],
    ['open-orbs', 'trophy', 'Achievements', `${ORBS.filter(o => streakDays() >= o.days).length} of ${ORBS.length} orbs`],
    ['open-challenge', 'target', '28-day challenge', `Day ${Math.min(28, streakDays())} of 28`],
    ['open-blocker', 'shield', 'Content blocker', S.blocker.on ? 'On' : 'Off'],
    ['open-reasons', 'heart', 'My why', 'The reason you started'],
    ['open-board', 'users', 'Leaderboard', 'See where you rank'],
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

ACT.panic = () => {
  S.urges[today()] = (S.urges[today()] || 0) + 1; save();
  const lines = [S.reasons, ...REMINDERS];
  const el = openOverlay(`
    <video class="panic-cam" autoplay playsinline muted hidden></video>
    <div class="panic-tint"></div>
    <header class="panic-head"><span class="logo sm">QUITP</span><button class="iconbtn" data-act="close" aria-label="Close">${icon('x')}</button></header>
    <div class="center-col">
      <h1 class="panic-title">STOP.</h1>
      <p class="panic-sub">Don’t go back to zero.</p>
      <p class="panic-line" id="panicLine">${esc(lines[0])}</p>
      <div class="panic-streak">${icon('flame', 18)} ${streakDays()} ${streakDays() === 1 ? 'day' : 'days'} on the line</div>
    </div>
    <div class="panic-actions">
      <button class="btn ghost-w" data-act="panic-mirror">${icon('camera', 18)} Look at yourself</button>
      <button class="btn white" data-act="panic-help">I’m thinking of relapsing</button>
      <button class="btn outline-w" data-act="reset" data-from-sheet="1">I relapsed</button>
    </div>`, 'full panicov');
  let i = 0;
  const line = $('#panicLine', el);
  const t = setInterval(() => {
    line.classList.add('out');
    setTimeout(() => { line.textContent = lines[++i % lines.length]; line.classList.remove('out'); }, 350);
  }, 3600);
  el._onclose = () => { clearInterval(t); stopCam(); };
};

ACT['panic-mirror'] = async el => {
  const ov = el.closest('.ov'), vid = $('.panic-cam', ov);
  if (camStream) { stopCam(); vid.hidden = true; el.lastChild.textContent = ' Look at yourself'; return; }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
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
  if (e.target.id === 'blockForm') addBlocked(e.target);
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

/* ---------- blocker (interface only) ---------- */
const BLOCK_CATS = [['adult', 'Adult sites', 'Known explicit domains'], ['dating', 'Dating and hookup apps', 'Common trigger apps'], ['social', 'Explicit social feeds', 'Filters flagged accounts and tags'], ['gambling', 'Gambling', 'Betting and casino sites']];
function blockerPage() {
  const b = S.blocker;
  return `${pageHead('Content blocker', '<span class="demo-tag">list only</span>')}
  <div class="page-body">
    <section class="card shieldcard ${b.on ? 'on' : ''}">
      <span class="badge-ic ${b.on ? 'green' : ''}">${icon('shield', 34)}</span>
      <h3>${b.on ? 'Protection is on' : 'Protection is off'}</h3>
      <p class="muted sm">${b.blocked} attempts blocked this month</p>
      <label class="bigswitch"><input type="checkbox" class="switch" data-block="on" ${b.on ? 'checked' : ''}> <span>${b.on ? 'Turn off' : 'Turn on'}</span></label>
    </section>
    <h4 class="sect">Categories</h4>
    <div class="list">${BLOCK_CATS.map(([k, t, s]) => `<label class="item"><span class="item-tx"><b>${t}</b><small>${s}</small></span><input type="checkbox" class="switch" data-block="${k}" ${b.cats[k] ? 'checked' : ''} ${b.on ? '' : 'disabled'}></label>`).join('')}</div>
    <h4 class="sect">Your blocklist</h4>
    <form class="composer inline" id="blockForm"><input name="d" autocomplete="off" maxlength="80" placeholder="Add a site, e.g. example.com" aria-label="Site to block"><button class="iconbtn solid" aria-label="Add">${icon('plus', 18)}</button></form>
    <div class="list">${b.custom.map((d, i) => `<div class="item"><span class="item-tx"><b>${esc(d)}</b></span><button class="iconbtn" data-act="block-del" data-i="${i}" aria-label="Remove ${esc(d)}">${icon('x', 16)}</button></div>`).join('') || '<p class="empty muted">No custom sites yet.</p>'}</div>
    <p class="muted sm foot">A website can’t block other sites, so this saves your list and settings only. Use your phone’s or browser’s built-in content filters to enforce it.</p>
  </div>`;
}
ACT['open-blocker'] = () => openPage(blockerPage);
document.addEventListener('change', e => {
  const k = e.target.dataset && e.target.dataset.block;
  if (!k) return;
  if (k === 'on') S.blocker.on = e.target.checked; else S.blocker.cats[k] = e.target.checked;
  save(); refreshOverlays(); render(true);
});
function addBlocked(form) {
  const d = form.d.value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) return toast('Enter a site like example.com');
  if (!S.blocker.custom.includes(d)) S.blocker.custom.unshift(d);
  save(); refreshOverlays();
}
ACT['block-del'] = el => { S.blocker.custom.splice(+el.dataset.i, 1); save(); refreshOverlays(); };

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

/* ---------- 28-day challenge ---------- */
function challengePage() {
  const d = Math.min(28, streakDays());
  return `${pageHead('28-day challenge')}
  <div class="page-body">
    <section class="card"><h3>${d >= 28 ? 'Challenge complete' : `Day ${d} of 28`}</h3><p class="muted sm">Four clean weeks, one day at a time. A reset sends you back to day zero.</p><div class="bar"><i style="width:${d / 28 * 100}%"></i></div></section>
    <div class="cgrid">${Array.from({ length: 28 }, (_, i) => `<div class="${i < d ? 'on' : i === d ? 'now' : ''}">${i < d ? icon('check', 16) : i + 1}</div>`).join('')}</div>
    <h4 class="sect">Weekly focus</h4>
    <div class="list">${[['Week 1', 'Get through each day. Pledge every morning.'], ['Week 2', 'Name your three triggers and plan for them.'], ['Week 3', 'Fill the empty hours with something you chose.'], ['Week 4', 'Tell one person. Make it real.']].map(([t, s], i) => `<div class="item ${d >= (i + 1) * 7 ? 'done-item' : ''}"><span class="item-ic ${d >= (i + 1) * 7 ? 'green' : 'violet'}">${icon(d >= (i + 1) * 7 ? 'check' : 'target')}</span><span class="item-tx"><b>${t}</b><small>${s}</small></span></div>`).join('')}</div>
  </div>`;
}
ACT['open-challenge'] = () => openPage(challengePage);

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
