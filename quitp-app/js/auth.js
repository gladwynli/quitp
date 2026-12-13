'use strict';
/* Accounts: sign-in screen, username screen, loading the signed-in user's data and keeping it saved.
   Flow: quiz (signed out) → Google or email + password → pick a username → profile created → score and the rest of onboarding → paywall → home. */

let ME = null;                 // { id, email, username, startSet, member? } once signed in with a profile (sync.js makeMe)
const PENDING_KEY = 'quitp.pending';
const cacheKey = () => 'quitp.v2:' + ME.id;

const SAVER = makeSaver((data, expected) => DB.saveState(data, expected), {
  onConflict: () => reloadMe('Updated from your other device'),
  onError: () => toast('Couldn’t save. Will retry.'),
});

/* Called by app.js save(): cache locally and queue a server save. */
function persist() {
  if (!ME) return;
  try { localStorage.setItem(cacheKey(), JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
  SAVER.queue(S);
}

function readPending() { try { return JSON.parse(sessionStorage.getItem(PENDING_KEY)); } catch (e) { return null; } }
function writePending(p) { try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } }
function clearPending() { try { sessionStorage.removeItem(PENDING_KEY); } catch (e) { /* ignore */ } }

function applyMe(me, user) {
  ME = makeMe(me, user, ME);
  S = fromServer(me.state, me.profile.streak_start);
  SAVER.setVersion(me.version);
}

async function reloadMe(msg) {
  try {
    const [me, sess] = [await DB.loadMe(), await DB.session()];
    if (!me || !sess) return;
    applyMe(me, sess.user);
    render(true); refreshOverlays();
    if (msg) toast(msg);
  } catch (e) { /* offline: keep what we have */ }
}

/* ---------- screens ---------- */
function authShell(inner) {
  return `<div class="auth-wrap"><div class="logo">Untempted</div><div class="auth-card center-col">${inner}</div></div>`;
}

/* reason 'returning' opens on "Sign in"; otherwise on "Create account". mode overrides it when switching.
   reason 'results' is the screen between the quiz and its score. */
function showSignIn(reason, mode, err = '', email = '') {
  closeAll();
  const returning = reason === 'returning';
  mode = mode || (returning ? 'signin' : 'signup');
  const signup = mode === 'signup';
  openOverlay(authShell(`
    ${orbHTML(ORBS[3], 120)}
    <h1 class="display">${returning ? 'Welcome back' : reason === 'results' ? 'Sign up to see your results' : 'Save your progress'}</h1>
    <p class="lead">${returning ? 'Sign in to pick up where you left off.' : reason === 'results' ? 'Your score is ready. Create an account to see it and keep your answers, streak and plan safe on any device.' : 'Create an account so your streak, journal and plan are kept safe and follow you to any device.'}</p>
    <form id="emailForm" class="fields" data-mode="${mode}" data-reason="${reason || ''}" novalidate>
      <input id="authEmail" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="Email" aria-label="Email" value="${esc(email)}" required>
      <input id="authPw" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'Password (8+ characters)' : 'Password'}" aria-label="Password" minlength="8" required>
      <p class="errtx" id="authErr" role="alert">${esc(err)}</p>
      <button class="btn violet">${signup ? 'Create account' : 'Sign in'}</button>
    </form>
    <button class="link" data-act="auth-mode" data-mode="${signup ? 'signin' : 'signup'}" data-reason="${reason || ''}">${signup ? 'Already have an account? Sign in' : 'No account yet? Create one'}</button>
    <p class="auth-or muted sm">or</p>
    <button class="btn white google" data-act="google">${GOOGLE_ICON}Continue with Google</button>
    <p class="muted sm">Your email stays private. We only use it to sign you in. <a class="link sm" href="/privacy" target="_blank" rel="noopener">Privacy</a> and <a class="link sm" href="/terms" target="_blank" rel="noopener">Terms</a>.</p>
    ${returning ? '<button class="link" data-act="auth-quiz">New here? Take the quiz</button>' : ''}`), 'full auth');
}

const AUTH_ERRORS = [
  [/invalid login credentials/i, 'Wrong email or password.'],
  [/already registered|already exists/i, 'There’s already an account with that email. Sign in instead.'],
  [/email not confirmed/i, 'Confirm your email first: check your inbox for the link.'],
  [/password/i, 'Use a password of at least 8 characters.'],
  [/rate limit|too many/i, 'Too many tries. Wait a minute and try again.'],
  [/invalid.*email|email.*invalid/i, 'That email doesn’t look right.'],
];

async function submitEmailAuth(form) {
  const mode = form.dataset.mode, reason = form.dataset.reason || undefined;
  const email = form.authEmail.value.trim(), password = form.authPw.value;
  const fail = msg => showSignIn(reason, mode, msg, email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter your email address.');
  if (password.length < 8) return fail(mode === 'signup' ? 'Use a password of at least 8 characters.' : 'Enter your password.');
  const btn = $('button.btn', form); btn.disabled = true;
  try {
    if (mode === 'signup') {
      if (!(await DB.signUpEmail(email, password))) {
        closeAll();
        return openOverlay(authShell(`${orbHTML(ORBS[3], 90)}<h1 class="display">Check your email</h1>
          <p class="lead">We sent a link to ${esc(email)}. Open it to finish creating your account.</p>`), 'full auth');
      }
    } else {
      await DB.signInEmail(email, password);
    }
  } catch (e) {
    const hit = AUTH_ERRORS.find(([re]) => re.test(e.message));
    return fail(hit ? hit[1] : 'Couldn’t sign in. Try again.');
  }
  await enterApp();          // same path as returning from Google: username screen for new accounts, home for existing ones
}

function showUsername(err = '', value = '') {
  closeAll();
  openOverlay(authShell(`
    <h1 class="display">Pick a username</h1>
    <p class="lead">It stands in for your real name. You can change it later.</p>
    <form id="unameForm" class="fields">
      <input id="uname" maxlength="20" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. steady_river" value="${esc(value)}" aria-label="Username">
      <p class="muted sm">3–20 characters: lowercase letters, numbers and _</p>
      <p class="errtx" id="unameErr" role="alert">${esc(err)}</p>
      <button class="btn violet">Continue</button>
    </form>
    <button class="link" data-act="sign-out">Use a different account</button>`), 'full auth');
  const i = $('#uname'); if (i) i.focus();
}

function showLoading() {
  closeAll();
  openOverlay(authShell(`${orbHTML(ORBS[0], 90)}<p class="muted">Loading your progress…</p>`), 'full auth');
}

/* The server can't be reached and there is nothing saved on this device to show instead. */
function showOffline() {
  closeAll();
  openOverlay(authShell(`
    ${orbHTML(ORBS[0], 90, 'still dim')}
    <h1 class="display">Can’t connect</h1>
    <p class="lead">Untempted couldn’t reach its server. Check your connection, then try again.</p>
    <button class="btn violet" data-act="retry">Try again</button>`), 'full auth locked');
}

const USERNAME_ERRORS = {
  bad_username: 'Use 3–20 lowercase letters, numbers or _',
  username_taken: 'That username is taken. Try another.',
};

async function submitUsername(form) {
  const username = form.uname.value.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return showUsername(USERNAME_ERRORS.bad_username, username);
  const p = readPending();
  if (!p) return startOnboarding();
  const btn = $('button.btn', form); btn.disabled = true;
  try {
    await DB.createProfile(username, p.age);
  } catch (e) {
    const code = Object.keys(USERNAME_ERRORS).find(k => e.message.includes(k));
    if (code) return showUsername(USERNAME_ERRORS[code], username);
    if (e.message.includes('under_18')) return underAge();
    if (!e.message.includes('profile_exists')) { btn.disabled = false; return toast('Couldn’t create your account. Try again.'); }
  }
  try {
    await DB.setStart(Date.now() - (p.cleanDays || 0) * DAY);
  } catch (e) { /* already set (e.g. a retry): keep the server value */ }
  await finishSignup(p);
}

async function finishSignup(p) {
  const sess = await DB.session(), me = await DB.loadMe();
  applyMe(me, sess.user);
  Object.assign(S, { name: p.name, age: p.age, score: p.score, symptoms: p.symptoms, goals: p.goals, plan: p.plan, reasons: S.reasons || p.reasons || '', onboarded: true, firstDay: S.startAt, habit: p.habit || S.habit, source: p.source || S.source });
  persist();
  await SAVER.flush();
  clearPending();
  closeAll(); go('home');
  if (p.resume) return resumeOnboarding(p);    // signed up partway through onboarding: show the result and the rest, then the paywall
  if (!PAYMENTS_LIVE) return toast(`Welcome, ${S.name || ME.username}. Day one starts now.`);
  if (await checkMembership()) return toast(`Welcome back, ${S.name || ME.username}.`);   // already paid (e.g. a second device)
  /* otherwise checkMembership has put the paywall up: signed in first, then pay */
}

async function underAge() {
  clearPending();
  try { await DB.signOut(); } catch (e) { /* already signed out */ }
  closeAll();
  openOverlay(authShell(`<h1 class="display">Sorry</h1><p class="lead">Untempted is for adults 18 and over.</p>`), 'full auth');
}

/* Onboarding hands over here when the quiz is done. */
async function afterOnboarding(answers) {
  if (ME) {                                   // signed-in user replaying the quiz
    Object.assign(S, { name: answers.name, age: answers.age, score: answers.score, symptoms: answers.symptoms, goals: answers.goals, plan: answers.plan, habit: answers.habit || S.habit, source: answers.source || S.source });
    save(); closeAll(); go('home');
    if (!answers.firstRun) { toast('Saved'); checkMembership(); return; }
    if (!PAYMENTS_LIVE) return toast(`Welcome, ${S.name || ME.username}. Day one starts now.`);
    if (await checkMembership()) toast(`Welcome, ${S.name || ME.username}.`);   // already paid; otherwise the paywall is up
    return;
  }
  writePending(answers);
  if (await DB.session()) showUsername(); else showSignIn();
}

/* ---------- boot ---------- */
async function enterApp() {
  if (!window.supabase) return showOffline();       // the sign-in library didn't load: nothing can be saved or fetched
  let sess;
  try { sess = await DB.session(); } catch (e) { sess = null; }
  if (!sess) {
    const p = readPending();
    if (p) showSignIn(p.resume === 'result' ? 'results' : undefined); else startOnboarding();
    return;
  }
  const cached = (() => { try { return JSON.parse(localStorage.getItem('quitp.v2:' + sess.user.id)); } catch (e) { return null; } })();
  if (cached && cached.onboarded) { S = cached; render(); } else showLoading();
  let me;
  try { me = await DB.loadMe(); } catch (e) {
    if (cached) return toast('Offline. Showing your last saved data.');
    return showOffline();
  }
  if (!me) {
    if (readPending()) showUsername(); else startOnboarding();
    return;
  }
  applyMe(me, sess.user);
  closeAll(); render();
  if (!S.onboarded) return startOnboarding();
  await checkMembership();
}

document.addEventListener('visibilitychange', async () => {
  if (!ME) return;
  if (document.visibilityState === 'hidden') return SAVER.flush();
  if (!SAVER.hasPending()) reloadMe();
});
window.addEventListener('pagehide', () => { if (ME) SAVER.flush(); });

/* ---------- account actions ---------- */
Object.assign(ACT, {
  google: async el => {
    el.disabled = true;
    try { await DB.signInGoogle(); } catch (e) { el.disabled = false; toast('Couldn’t reach Google. Try again.'); }
  },
  'auth-quiz': () => startOnboarding(),
  'auth-mode': el => { const e = $('#authEmail'); showSignIn(el.dataset.reason || undefined, el.dataset.mode, '', e ? e.value.trim() : ''); },
  retry: () => location.reload(),
  'have-account': () => showSignIn('returning'),
  'sign-out': async () => {
    try { await SAVER.flush(); await DB.signOut(); } catch (e) { /* signing out anyway */ }
    if (ME) try { localStorage.removeItem(cacheKey()); } catch (e) { /* ignore */ }
    ME = null; clearPending(); S = blankState();
    showSignIn('returning');
  },
  'edit-username': () => {
    openOverlay(sheet(`<h2>Username</h2>
      <p class="muted sm">It stands in for your real name. 3–20 lowercase letters, numbers or _.</p>
      <input id="newUname" maxlength="20" autocapitalize="none" spellcheck="false" value="${esc(ME.username)}" aria-label="Username">
      <button class="btn violet" data-act="username-save">Save</button>`), 'sheet');
  },
  'username-save': async el => {
    const ov = el.closest('.ov'), u = $('#newUname', ov).value.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return toast(USERNAME_ERRORS.bad_username);
    try { await DB.setUsername(u); } catch (e) {
      return toast(/duplicate|unique/.test(e.message) ? USERNAME_ERRORS.username_taken : 'Couldn’t save. Try again.');
    }
    ME.username = u; closeOverlay(ov); render(true); toast('Username updated');
  },
  'delete-account': () => {
    openOverlay(sheet(`<h2>Delete your account?</h2>
      <p class="muted">This permanently deletes your account and everything in it: your streak, journal and check-ins${TABS.some(t => t[0] === 'community') ? ', and anything you posted' : ''}.${ME.member && ME.member.plan !== 'life' ? ' Your membership is cancelled.' : ''} It can’t be undone.</p>
      <button class="btn red" data-act="delete-account-yes">Delete everything</button><button class="btn ghost" data-act="close">Cancel</button>`), 'sheet');
  },
  'delete-account-yes': async el => {
    el.disabled = true;
    if (ME.member && ME.member.plan !== 'life') {          // stop the subscription first, or it would keep charging
      try { await DB.billing('cancel'); } catch (e) { el.disabled = false; return toast('Couldn’t cancel your membership. Try again.'); }
    }
    try { await DB.deleteMe(); } catch (e) { el.disabled = false; return toast('Couldn’t delete. Try again.'); }
    try { localStorage.removeItem(cacheKey()); } catch (e) { /* ignore */ }
    try { await DB.signOut(); } catch (e) { /* session already gone */ }
    ME = null; S = blankState(); clearPending();
    closeAll(); startOnboarding(); toast('Your account was deleted');
  },
});

document.addEventListener('submit', e => {
  if (e.target.id === 'unameForm') { e.preventDefault(); submitUsername(e.target); }
  else if (e.target.id === 'emailForm') { e.preventDefault(); submitEmailAuth(e.target); }
});

const GOOGLE_ICON = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

boot();
