'use strict';
/* Pacts: doing the 30 days with up to three friends. Everyone keeps their own streak and orb. The pact has a count
   of its own, which starts when the second person joins and goes back to day 1 when anyone in it relapses.
   Here: the card on the Challenge tab, the invite link, and what someone who opens that link sees.
   The rules live in the database (supabase/migrations/20261225000000_pacts.sql); pactView in logic.js turns the
   server's answer into what the card shows. */

const PACT_KEY = 'quitp.pact-invite';   // an invite seen in the address: { code, yes }. yes = they pressed "Join the pact" on the welcome page
let PACT;                               // undefined: not loaded (or can't be); null: not in a pact; otherwise pact_state()'s answer
let PACT_USER = null;                   // whose pact PACT is, so one account never sees another's after a sign-out
let PACT_FROM = null;                   // who the invite in hand is from: pactInvite()'s answer

/* An invite link (untempted.org/p/<code>) brings people here as /?pact=<code>. Keep the code and take it out of the address bar. */
(() => {
  const q = new URLSearchParams(location.search), code = (q.get('pact') || '').toLowerCase();
  if (!q.has('pact')) return;
  if (/^[a-z0-9]{12}$/.test(code)) try { localStorage.setItem(PACT_KEY, JSON.stringify({ code, yes: false })); } catch (e) { /* private window: the invite is lost on a reload */ }
  q.delete('pact');
  history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
})();

function pactInvite() { try { return JSON.parse(localStorage.getItem(PACT_KEY)); } catch (e) { return null; } }
function pactInviteSet(v) { try { v ? localStorage.setItem(PACT_KEY, JSON.stringify(v)) : localStorage.removeItem(PACT_KEY); } catch (e) { /* ignore */ } }
const pactLink = code => `${location.origin}/p/${code}`;      // answered by api/pact.js, which gives chats a preview and sends people on to /?pact=<code>
const pactOrb = days => [...ORBS].reverse().find(o => days >= o.days) || ORBS[0];
const PACT_SEES = 'People in a pact see each other’s username, day and pledge, and when someone relapses. Anyone in it can share a picture of the pact.';

/* ---------- loading ---------- */

async function loadPact() {
  if (!ME || !DB) return;
  if (PACT_USER !== ME.id) { PACT = undefined; PACT_USER = ME.id; }
  const who = ME.id;
  let p;
  try { p = await DB.pact(); } catch (e) { return; }           // offline: keep showing what we had
  if (!ME || ME.id !== who) return;
  PACT = p;
  if (tab === 'challenge') render(true);
}
document.addEventListener('visibilitychange', () => { if (ME && document.visibilityState === 'visible' && tab === 'challenge') loadPact(); });

/* Signed out with an invite in hand: find out who it is from, so the welcome page can say so. */
async function loadPactInvite() {
  const inv = pactInvite();
  if (!inv || !DB) return;
  try { PACT_FROM = await DB.pactInvite(inv.code); } catch (e) { return; }
  if (!PACT_FROM) pactInviteSet(null);                          // a link to a pact that no longer exists: the ordinary welcome
  if (typeof OB !== 'undefined' && OB && OB.el && OB.el.isConnected && OB_STEPS[OB.i].id === 'welcome') obRender();
}

/* ---------- the card on the Challenge tab ---------- */

function pactCard() {
  if (PACT === undefined || !ME || PACT_USER !== ME.id) return '';
  if (!PACT) {
    return `<section class="card pact">
      <div class="pact-start">
        <div class="pact-pitch"><h3>Make a pact</h3>
        <p class="muted">Do the 30 days with a friend. You each keep your own count, and the pact has one of its own. If anyone relapses, the pact goes back to day 1.</p></div>
        <button class="btn violet" data-act="pact-invite">${icon('plus', 18)}Invite a friend</button>
      </div>
    </section>`;
  }
  const v = pactView(PACT, Date.now(), today(), GOAL_DAYS), b = v.broke;
  const person = m => {
    const o = pactOrb(m.days);
    const st = m.out ? `<span class="pact-st bad">${icon('reset', 14)}Relapsed ${b.when}</span>`
      : m.pledged ? `<span class="pact-st ok">${icon('check', 14)}Pledged today</span>`
      : '<span class="pact-st">No pledge yet today</span>';
    return `<div class="pact-p ${m.me ? 'me' : ''} ${m.out ? 'out' : ''}">
      ${orbHTML(o, 44, 'still')}
      <div class="pact-tx"><b><span>${esc(m.username)}</span>${m.me ? '<em>you</em>' : ''}</b><span class="muted sm">Day ${m.days + 1} · ${o.name}</span></div>
      ${st}
    </div>`;
  };
  const seat = v.seats ? `<button type="button" class="pact-p seat" data-act="pact-invite">
      <span class="pact-plus">${icon('plus', 22)}</span>
      <span class="pact-tx"><b>Invite a friend</b><span class="muted sm">Send them your link</span></span>
      <span class="pact-st desk-only">&nbsp;</span>
    </button>` : '';
  const head = v.waiting ? '<span class="muted sm">Waiting for a friend</span>'
    : `<b class="accent">${v.done ? 'Complete' : `Day ${v.day} of ${GOAL_DAYS}`}</b>`;
  const note = b ? `<div class="pact-note"><b>${b.me ? 'You' : esc(b.by || 'Someone')} relapsed ${b.when}.</b> The pact is back to day 1.${b.day > 1 ? ` It reached day ${b.day}.` : ''}</div>` : '';
  const foot = v.waiting ? 'The count starts when a friend joins. After that, if anyone relapses, the pact goes back to day 1.'
    : b ? (b.me ? 'The pact starts again from here.' : 'Your own streak and orb weren’t touched. The pact starts again from here.')
    : v.done ? `${GOAL_DAYS} days, together. The pact keeps counting for as long as you all do.`
    : 'If anyone relapses, the pact goes back to day 1. Your own streak and orb stay as they are.';
  return `<section class="card pact">
    <div class="row between pact-head"><h3>Your pact</h3>${head}</div>
    <div class="bar"><i style="width:${v.pct.toFixed(1)}%"></i></div>
    ${note}
    <div class="pact-people">${v.members.map(person).join('')}${seat}</div>
    <div class="pact-foot"><p class="muted sm">${foot}</p>
      <div class="pact-acts"><button type="button" class="link sm" data-act="pact-leave">Leave pact</button>
      ${v.waiting ? '' : `<button type="button" class="chipbtn pact-share" data-act="pact-share">${icon('send', 16)}Share</button>`}</div>
    </div>
  </section>`;
}

/* ---------- inviting ---------- */

ACT['pact-invite'] = async el => {
  let code = PACT && PACT.code;
  if (!code) {
    el.disabled = true;
    try { code = await DB.pactCreate(); } catch (e) { el.disabled = false; return toast('Couldn’t make your link. Try again.'); }
    await loadPact();
  }
  const running = PACT && PACT.started_at;
  openOverlay(sheet(`
    <h2>Invite a friend</h2>
    <p class="muted">Send this link to a friend. ${running ? 'They join the pact on the day it’s on.' : 'The pact starts on day 1 when they join.'}</p>
    <input id="pactLink" class="pact-link" readonly value="${esc(pactLink(code))}" aria-label="Your invite link">
    <button class="btn violet" data-act="pact-copy">Copy link</button>
    ${navigator.share ? '<button class="btn ghost" data-act="pact-send">Send it</button>' : ''}
    <p class="muted sm pact-sees">${PACT_SEES}</p>`), 'sheet centered');
};
async function pactCopy(text, input) {
  try { await navigator.clipboard.writeText(text); } catch (e) {
    if (!input) return toast('Couldn’t copy the link');
    input.select(); try { document.execCommand('copy'); } catch (e2) { return toast('Press and hold the link to copy it'); }
  }
  toast('Link copied');
}
ACT['pact-copy'] = el => { const input = $('#pactLink', el.closest('.ov')); return pactCopy(input.value, input); };
ACT['pact-send'] = async el => {
  const url = $('#pactLink', el.closest('.ov')).value;
  try { await navigator.share({ title: 'Untempted', text: 'Make a pact with me.', url }); } catch (e) { /* closed without sending */ }
};

/* ---------- leaving ---------- */

ACT['pact-leave'] = () => {
  const alone = PACT && PACT.members.length < 2;
  openOverlay(sheet(`
    <h2>${alone ? 'Cancel your invite?' : 'Leave the pact?'}</h2>
    <p class="muted">${alone ? 'Your link stops working. You can make a new one any time.' : 'Your own streak and orb stay as they are. The others carry on without you.'}</p>
    <button class="btn red" data-act="pact-leave-yes">${alone ? 'Cancel invite' : 'Leave pact'}</button>
    <button class="btn ghost" data-act="close">${alone ? 'Keep it' : 'Stay'}</button>`), 'sheet');
};
ACT['pact-leave-yes'] = async el => {
  el.disabled = true;
  try { await DB.pactLeave(); } catch (e) { el.disabled = false; return toast('Couldn’t reach the server. Try again.'); }
  PACT = null;
  closeOverlay(el.closest('.ov')); render(true);
};

/* ---------- arriving from an invite link ---------- */

/* The welcome page for someone who opened a friend's link signed out: who asked, and a seat for them.
   → '' when there is no invite, so onboarding shows its ordinary welcome. */
function pactWelcome() {
  const f = PACT_FROM;
  if (!f || !pactInvite() || ME) return '';
  const days = Math.floor(Math.max(0, Date.now() - Date.parse(f.streak_start)) / DAY), o = pactOrb(days);
  return obShell(`<div class="center-col grow ob-split">
      <div class="ob-art"><div class="inv-pair">
        <div class="inv-one">${orbHTML(o, 130)}<b>${esc(f.username)}</b><span>Day ${days + 1} · ${o.name}</span></div>
        <div class="inv-one"><div class="inv-seat">${icon('plus', 34)}</div><b>You</b><span>Day 1</span></div>
      </div></div>
      <div class="ob-copy">
        <p class="inv-by">${esc(f.username)} invited you</p>
        <h1 class="display xl">Make a pact.</h1>
        <p class="lead">30 days without porn, together. You each keep your own count, and the pact has one of its own. If either of you relapses, the pact goes back to day 1.</p>
        <p class="muted">${f.is_full ? 'This pact is full, but you can still start your own 30 days. ' : ''}It starts with a short quiz about your habit.</p>
      </div>
    </div>`, { foot: obBtn(f.is_full ? 'Start the quiz' : 'Join the pact', 'violet', 'pact-yes') + '<button class="link" data-act="have-account">I already have an account</button>' });
}
ACT['pact-yes'] = () => {
  const inv = pactInvite();
  if (inv) pactInviteSet(PACT_FROM && PACT_FROM.is_full ? null : { ...inv, yes: true });
  ACT['ob-next']();
};

/* Run each time a member is let into the app. Loads their pact, then deals with an invite in hand: someone who
   said yes on the welcome page is seated straight away; a member who opened a friend's link is asked first. */
async function pactOnEntry() {
  await loadPact();
  const inv = pactInvite();
  if (!inv || !ME) return;
  if (PACT && PACT.code === inv.code) return pactInviteSet(null);           // their own link, or a pact they are in already
  try { PACT_FROM = await DB.pactInvite(inv.code); } catch (e) { return; }  // offline: ask again next time
  if (!PACT_FROM) { pactInviteSet(null); return toast('That pact link no longer works.'); }
  if (inv.yes) return pactJoin(inv.code);
  pactAsk(inv.code);
}

function pactAsk(code) {
  const f = PACT_FROM, days = Math.floor(Math.max(0, Date.now() - Date.parse(f.streak_start)) / DAY);
  const taken = PACT && PACT.members.length > 1;
  const why = taken ? 'You’re already in a pact. Leave it first if you want to join this one.' : f.is_full ? 'This pact is full.' : '';
  const el = openOverlay(sheet(`
    ${orbHTML(pactOrb(days), 88, 'still')}
    <h2>${esc(f.username)} wants to make a pact with you</h2>
    <p class="muted">${why || '30 days without porn, together. You each keep your own count, and the pact has one of its own. If either of you relapses, the pact goes back to day 1.'}</p>
    ${why ? '<button class="btn violet" data-act="close">OK</button>'
      : `<button class="btn violet" data-act="pact-join" data-code="${esc(code)}">Join the pact</button>
         <button class="btn ghost" data-act="close">Not now</button>
         <p class="muted sm pact-sees">${PACT_SEES}</p>`}`), 'sheet centered');
  el._onclose = () => pactInviteSet(null);                                   // answered either way: don't ask again
}
ACT['pact-join'] = async el => { el.disabled = true; await pactJoin(el.dataset.code, el.closest('.ov')); el.disabled = false; };

async function pactJoin(code, ov) {
  const from = PACT_FROM && PACT_FROM.username;
  try { await DB.pactJoin(code); } catch (e) {
    const known = [['pact_full', 'That pact is full.'], ['in_a_pact', 'You’re already in a pact. Leave it first to join another.'], ['bad_code', 'That pact link no longer works.']].find(([k]) => e.message.includes(k));
    if (known) { pactInviteSet(null); if (ov) closeOverlay(ov); }
    return toast(known ? known[1] : 'Couldn’t join the pact. Try again.');
  }
  pactInviteSet(null);
  if (ov) closeOverlay(ov);
  await loadPact();
  if (!$$('#overlays > .ov').some(o => !o._closing)) go('challenge');         // unless something else is open on top
  toast(from ? `You’re in ${from}’s pact.` : 'You’re in the pact.');
}

/* ---------- sharing: a picture of the pact for a story or a post ---------- */

/* The picture is drawn here, on a canvas, so it can be saved as a file: 1080 by 1920, a flat colour with the pact
   on a card in the middle and room above and below for the person's own words. It never says what the 30 days
   are without. */
ACT['pact-share'] = () => {
  if (!PACT || !PACT.started_at) return;
  const el = openOverlay(sheet(`
    <h2>Share your pact</h2>
    <p class="muted">A picture of your pact for a story or a post. It doesn’t say porn anywhere.</p>
    <canvas class="pact-pic" width="1080" height="1920" role="img" aria-label="A picture of your pact"></canvas>
    <button class="btn violet" data-act="pact-save">Save the picture</button>
    ${PACT.members.length < PACT_SEATS ? '<button class="btn ghost" data-act="pact-copy-link">Copy my invite link</button>' : ''}`), 'sheet centered');
  const cv = $('canvas', el);
  pactDraw(cv).then(() => cv.toBlob(b => { cv._png = b; }, 'image/png'));   // made ahead, so saving happens inside the tap
};
ACT['pact-copy-link'] = () => PACT && pactCopy(pactLink(PACT.code));
ACT['pact-save'] = async el => {
  const cv = $('canvas', el.closest('.ov'));
  const blob = cv._png || await new Promise(r => cv.toBlob(r, 'image/png'));
  if (!blob) return toast('Couldn’t make the picture. Try again.');
  const file = new File([blob], 'untempted-pact.png', { type: 'image/png' });
  /* On a phone the system's own share sheet has Save Image and the apps to post to; elsewhere it's a download. */
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('Picture saved');
};

/* An orb as the site draws it in CSS (.orb in styles.css), without the moving swirl. x, y: its top left; d: across. */
function pactOrbOn(g, x, y, d, c) {
  const cx = x + d / 2, cy = y + d / 2, clear = hex => hex + '00';   // the same colour, see-through: a canvas fades through black otherwise
  const wash = (ax, ay, r, stops) => {
    const gr = g.createRadialGradient(ax, ay, 0, ax, ay, r);
    stops.forEach(([at, col]) => gr.addColorStop(at, col));
    g.fillStyle = gr; g.fillRect(x, y, d, d);
  };
  g.save();
  g.shadowColor = c[1] + 'aa'; g.shadowBlur = d * .3;
  g.beginPath(); g.arc(cx, cy, d / 2, 0, Math.PI * 2); g.fillStyle = c[1]; g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0;
  g.clip();
  wash(cx, cy, d * .7071, [[0, c[1]], [.92, '#07070f'], [1, '#07070f']]);
  wash(x + d * .72, y + d * .78, d * 1.0615, [[0, c[2]], [.62, clear(c[2])], [1, clear(c[2])]]);
  wash(x + d * .32, y + d * .26, d * 1.005, [[0, 'rgba(255,255,255,.95)'], [.16, c[0]], [.52, clear(c[0])], [1, clear(c[0])]]);
  const shade = g.createRadialGradient(cx - d * .1, cy - d * .14, d * .3, cx - d * .1, cy - d * .14, d * .66);   // the dark underside
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = shade; g.fillRect(x, y, d, d);
  g.restore();
}

async function pactDraw(cv) {
  const v = pactView(PACT, Date.now(), today(), GOAL_DAYS), b = v.broke;
  try { await Promise.all(['400 60px Anton', '800 60px Nunito', '700 60px Nunito', '600 30px Geist', '400 30px Geist'].map(f => document.fonts.load(f))); } catch (e) { /* draw with what there is */ }
  const W = 1080, H = 1920, g = cv.getContext('2d');
  const MUTED = 'rgba(255,255,255,.62)', ROUND = '"Nunito", "Geist", system-ui, sans-serif', BODY = '"Geist", system-ui, sans-serif';
  const box = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const text = (t, x, y, font, color, align = 'left') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
  const fit = (t, font, max) => { g.font = font; if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };

  const n = v.members.length, PAD = 58, CW = 940, X = (W - CW) / 2, IW = CW - PAD * 2, L = X + PAD;
  const ROW = 168, GAP = 22, CH = 62 + 62 + 44 + 44 + 14 + 148 + 44 + 96 + 44 + n * ROW + (n - 1) * GAP + 44 + 40 + PAD;
  let y = Math.round((H - CH) / 2);

  g.fillStyle = '#2b1273'; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 120; g.shadowOffsetY = 50;
  box(X, y, CW, CH, 84); g.fillStyle = '#0b0b12'; g.fill(); g.restore();
  g.textBaseline = 'alphabetic';

  /* the top of a site: the wordmark and the address */
  y += 62;
  g.save(); g.translate(L, y + 52); g.transform(1, 0, Math.tan(-6 * Math.PI / 180), 1, 0, 0);
  text('UNTEMPTED', 0, 0, '400 62px "Anton", Impact, sans-serif', '#fff'); g.restore();
  text('untempted.org', L + IW, y + 44, `600 33px ${BODY}`, MUTED, 'right');
  y += 62 + 44;

  text(b ? `Our pact broke on day ${b.day}` : 'Our pact', L, y + 36, `800 42px ${ROUND}`, b ? '#ff8a7c' : '#a784ff');
  y += 44 + 14;
  text(`Day ${v.day}`, L, y + 122, `800 144px ${ROUND}`, '#fff');
  const dayW = g.measureText(`Day ${v.day}`).width;
  text(`of ${GOAL_DAYS}`, L + dayW + 24, y + 122, `700 53px ${ROUND}`, MUTED);
  y += 148 + 44;

  /* the 30 days, one dot each: the ones behind them, the one they're on, the ones to come */
  const D = (IW - 14 * 16) / 15;
  for (let i = 0; i < GOAL_DAYS; i++) {
    g.beginPath(); g.arc(L + (i % 15) * (D + 16) + D / 2, y + Math.floor(i / 15) * (D + 16) + D / 2, D / 2, 0, Math.PI * 2);
    g.fillStyle = v.done || i < v.day - 1 ? '#7b45ee' : i === v.day - 1 ? '#fff' : 'rgba(255,255,255,.12)'; g.fill();
  }
  y += 96 + 44;

  for (const m of v.members) {
    const o = pactOrb(m.days);
    box(L, y, IW, ROW, 44);
    if (m.out) { g.fillStyle = 'rgba(232,65,47,.1)'; g.fill(); }
    g.lineWidth = 3; g.strokeStyle = m.out ? 'rgba(232,65,47,.55)' : 'rgba(255,255,255,.1)'; g.stroke();
    pactOrbOn(g, L + 33, y + 28, 112, o.c);
    const tx = L + 33 + 112 + 33;
    text(fit(m.username, `800 47px ${ROUND}`, L + IW - 33 - tx), tx, y + 78, `800 47px ${ROUND}`, '#fff');
    text(`Day ${m.days + 1} · ${o.name}`, tx, y + 128, `400 36px ${BODY}`, MUTED);
    y += ROW + GAP;
  }
  y += 44 - GAP;
  text(v.done ? `${GOAL_DAYS} days. Nobody slipped.` : 'If one of us slips, we start over.', W / 2, y + 32, `600 36px ${BODY}`, MUTED, 'center');
}

loadPactInvite();
