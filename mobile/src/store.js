/* The app's state and everything that changes it. The rules are the website's (app.js, auth.js, features.js);
   the shared helpers and content are imported from quitp-app/js, not copied.
   `app` is one plain object that is changed in place; bump() redraws whatever called useApp(). */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { DAY, GOAL_DAYS, MIN, ORBS, STAGES, LESSONS, dayKey } from '../../quitp-app/js/data';
import { blankState, fromServer, isMember, makeMe, makeSaver } from '../../quitp-app/js/sync';
import { nextCelebration, thirdTask } from '../../quitp-app/js/logic';
import { DB, client } from './db';

export const app = {
  S: blankState(),
  ME: null,                 // { id, email, username, startSet, member? } once signed in with a profile
  phase: 'loading',         // loading | offline | onboarding | signin | checkemail | username | underage | home
  auth: {},                 // for signin: { reason, mode }; for checkemail: { email }
  resume: null,             // answers to carry on from after signing up partway through onboarding
  obKey: 0,
  tab: 'home',
  overlays: [],
  toast: null,
};

let version = 0;
const subs = new Set();
export function bump() { version++; subs.forEach(f => f()); }
const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export function useApp() { useSyncExternalStore(subscribe, () => version, () => version); return app; }

/* ---------- small feedback ---------- */
export const buzz = (kind = 'light') => {
  const go = kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
  go.catch(() => {});      // not every phone has it
};
let toastTimer;
export function toast(msg, { action = null, ms = 2400 } = {}) {
  clearTimeout(toastTimer);
  app.toast = { msg, action, id: Date.now() + Math.random() };
  toastTimer = setTimeout(() => { app.toast = null; bump(); }, ms);
  bump();
}

/* ---------- overlays: full-screen pages and bottom sheets, in a stack ---------- */
let nextKey = 1;
export function open(Comp, props = {}, kind = 'full') { app.overlays = [...app.overlays, { key: nextKey++, Comp, props, kind }]; bump(); }
/* Marks it as closing; the host plays the exit and then calls dropOverlay. */
export function close(key) {
  const o = key ? app.overlays.find(x => x.key === key) : app.overlays.filter(x => !x.closing).pop();
  if (!o || o.closing) return;
  app.overlays = app.overlays.map(x => (x === o ? { ...x, closing: true } : x)); bump();
}
export function dropOverlay(key) { app.overlays = app.overlays.filter(x => x.key !== key); bump(); }
export function closeAll() { app.overlays = app.overlays.map(x => ({ ...x, closing: true })); bump(); }

export function go(tab) { app.tab = tab; bump(); }
function show(phase, auth = {}) { app.phase = phase; app.auth = auth; app.overlays = []; bump(); }

/* ---------- derived values (same sums as quitp-app/js/app.js) ---------- */
export const today = () => dayKey(Date.now());
export const elapsed = () => Math.max(0, Date.now() - app.S.startAt);
export const streakDays = () => Math.floor(elapsed() / DAY);
export const bestDays = () => Math.max(app.S.best, streakDays());
export const cleanDays = () => Math.max(0, Math.round((Date.now() - app.S.firstDay) / DAY) - app.S.relapses.length);
export const rewirePct = () => Math.min(100, elapsed() / (GOAL_DAYS * DAY) * 100);
export const quitDate = () => new Date(app.S.startAt + GOAL_DAYS * DAY);
export const currentOrb = () => [...ORBS].reverse().find(o => streakDays() >= o.days) || ORBS[0];
export const nextOrb = () => ORBS.find(o => o.days > streakDays());
export const challengeDone = () => streakDays() >= GOAL_DAYS;
export const challengeDay = () => Math.min(GOAL_DAYS, streakDays() + 1);
export const currentStage = () => STAGES.find(s => challengeDay() <= s[1]) || STAGES[STAGES.length - 1];
export const todos = () => app.S.todos[today()] || {};
export const fmtDate = (d, o) => new Date(d).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric', year: 'numeric' });
export const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
export function dayStatus(t) {
  const { S } = app, k = dayKey(t);
  if (k > today()) return 'future';
  if (t < S.firstDay && k !== dayKey(S.firstDay)) return 'none';
  if (S.relapses.some(r => dayKey(r.at) === k)) return 'relapse';
  return 'clean';
}
export function todoItems() {
  const third = thirdTask(LESSONS.map(l => l.id), app.S.lessonsDone, !!todos().lesson);
  const next = third.next && LESSONS.find(l => l.id === third.next);
  return [
    { id: 'pledge', label: 'Make today’s pledge' },
    third.id === 'lesson' ? { id: 'lesson', label: 'Read today’s lesson', lesson: next, sub: next ? next.title : '' }
      : { id: 'journal', label: 'Write a line in your journal' },
    { id: 'checkin', label: 'How are you feeling?' },
  ];
}

/* ---------- saving ---------- */
const PENDING_KEY = 'quitp.pending';
const CACHE = 'quitp.v2:', cacheKey = id => CACHE + id;
const cache = () => AsyncStorage.setItem(cacheKey(app.ME.id), JSON.stringify(app.S)).catch(() => {});
/* One saver per signed-in stretch. forget() swaps in a new one, and the old one can no longer send: whatever it still held
   belongs to the account that just left and must never be written into the next one. */
function newSaver() {
  const mine = makeSaver(async (data, expected) => (mine === SAVER ? DB.saveState(data, expected) : expected), {
    onConflict: () => { if (mine === SAVER) reloadMe('Updated from your other device'); },
    onError: () => { if (mine === SAVER) toast('Couldn’t save. Will retry.'); },
  });
  return mine;
}
let SAVER = newSaver();
export function save() {
  if (app.ME) {
    cache();
    SAVER.queue(app.S);
  }
  bump();
}
export function markTodo(id) { app.S.todos[today()] = { ...todos(), [id]: true }; save(); }

/* Answers given before there is an account. They outlive the app being closed, because confirming an email means leaving it. */
async function readPending() {
  try { const p = JSON.parse(await AsyncStorage.getItem(PENDING_KEY)); return p && Date.now() - p.savedAt < DAY ? p : null; } catch (e) { return null; }
}
const writePending = p => AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, savedAt: Date.now() })).catch(() => {});
const clearPending = () => AsyncStorage.removeItem(PENDING_KEY).catch(() => {});

function applyMe(me, user) {
  app.ME = makeMe(me, user, app.ME);
  app.S = fromServer(me.state, me.profile.streak_start);
  SAVER.setVersion(me.version);
  cache();                                                   // so the app opens offline even before anything is changed here
}
async function reloadMe(msg) {
  try {
    const me = await DB.loadMe(), sess = await DB.session();
    if (!me || !sess || pendingReset || (!msg && SAVER.hasPending())) return;      // something changed here while it was loading: keep that
    applyMe(me, sess.user); bump();
    if (msg) toast(msg);
  } catch (e) { /* offline: keep what we have */ }
}

/* ---------- getting in ---------- */
export function startOnboarding(resume = null) { app.resume = resume; app.obKey++; show('onboarding'); }
export const showSignIn = (reason, mode) => show('signin', { reason, mode: mode || (reason === 'returning' ? 'signin' : 'signup') });

export async function enterApp() {
  let sess = null;
  try { sess = await DB.session(); } catch (e) { /* treated as signed out */ }
  const pending = await readPending();
  if (!sess) return pending ? showSignIn(pending.resume === 'result' ? 'results' : undefined) : startOnboarding();
  let cached = null;
  try { cached = JSON.parse(await AsyncStorage.getItem(cacheKey(sess.user.id))); } catch (e) { /* nothing saved here */ }
  if (cached && cached.onboarded) { app.S = cached; show('home'); } else show('loading');
  let me;
  try { me = await DB.loadMe(); } catch (e) {
    if (cached && cached.onboarded) return toast('Offline. Showing your last saved data.');
    return show('offline');
  }
  if (!me) return pending ? show('username') : startOnboarding();
  applyMe(me, sess.user);
  clearPending();
  if (!app.S.onboarded) return startOnboarding();
  if (app.phase !== 'home') show('home'); else bump();
  loadMembership();
}

/* The prototype never locks anyone out. It only reads the membership, to show it in Profile. The website's paywall sells
   through Stripe, and Apple and Google have their own rules for that inside an app, so it needs a decision first. */
async function loadMembership() {
  try { const m = await DB.membership(); if (app.ME) { app.ME.member = isMember(m) ? m : null; bump(); } } catch (e) { /* the row just isn't shown */ }
}

const AUTH_ERRORS = [
  [/invalid login credentials/i, 'Wrong email or password.'],
  [/already registered|already exists/i, 'There’s already an account with that email. Sign in instead.'],
  [/email not confirmed/i, 'Confirm your email first: check your inbox for the link.'],
  [/rate limit|too many/i, 'Too many tries. Wait a minute and try again.'],
  [/invalid.*email|email.*invalid/i, 'That email doesn’t look right.'],
  [/password/i, 'Use a password of at least 8 characters.'],
  [/network|fetch/i, 'Couldn’t connect. Check your internet and try again.'],
];
/* → an error to show, or nothing when it worked and the app has moved on. */
export async function submitEmail(mode, email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter your email address.';
  if (password.length < 8) return mode === 'signup' ? 'Use a password of at least 8 characters.' : 'Enter your password.';
  try {
    if (mode !== 'signup') await DB.signInEmail(email, password);
    else if (!(await DB.signUpEmail(email, password))) { show('checkemail', { email }); return; }
  } catch (e) {
    const hit = AUTH_ERRORS.find(([re]) => re.test(e.message));
    return hit ? hit[1] : 'Couldn’t sign in. Try again.';
  }
  await enterApp();
}
export async function submitGoogle() {
  try { if (!(await DB.signInGoogle())) return; } catch (e) { return 'Google sign-in didn’t work. Try again, or use your email.'; }
  await enterApp();
}

const USERNAME_ERRORS = { bad_username: 'Use 3–20 lowercase letters, numbers or _', username_taken: 'That username is taken. Try another.' };
const goodUsername = u => /^[a-z0-9_]{3,20}$/.test(u);
export async function submitUsername(raw) {
  const username = raw.trim().toLowerCase();
  if (!goodUsername(username)) return USERNAME_ERRORS.bad_username;
  const p = await readPending();
  if (!p) { startOnboarding(); return; }
  try { await DB.createProfile(username, p.age); } catch (e) {
    const code = Object.keys(USERNAME_ERRORS).find(k => e.message.includes(k));
    if (code) return USERNAME_ERRORS[code];
    if (e.message.includes('under_18')) { clearPending(); try { await DB.signOut(); } catch (err) { /* already out */ } show('underage'); return; }
    if (!e.message.includes('profile_exists')) return 'Couldn’t create your account. Try again.';
  }
  try { await DB.setStart(Date.now() - (p.cleanDays || 0) * DAY); } catch (e) { /* already set (a retry): keep the server's */ }
  try { await finishSignup(p); } catch (e) { return 'Couldn’t load your account. Try again.'; }
}
async function finishSignup(p) {
  const sess = await DB.session(), me = await DB.loadMe();
  applyMe(me, sess.user);
  const { S } = app;
  Object.assign(S, { name: p.name, age: p.age, score: p.score, symptoms: p.symptoms, goals: p.goals, plan: p.plan, onboarded: true, firstDay: S.startAt, habit: p.habit || S.habit, source: p.source || S.source });
  save(); await SAVER.flush(); clearPending();
  app.tab = 'home';
  if (p.resume) return startOnboarding(p);
  show('home'); welcome();
}
const welcome = () => toast(`Welcome, ${app.S.name || app.ME.username}. Day one starts now.`);

/* Signed out and the quiz part is done: keep the answers and ask for an account. */
export async function askSignUp(answers) { await writePending(answers); showSignIn(answers.resume === 'result' ? 'results' : undefined); }

/* The end of onboarding. */
export async function finishOnboarding(a) {
  if (!app.ME) {
    await writePending(a);
    if (await DB.session().catch(() => null)) show('username'); else showSignIn();
    return;
  }
  const { S } = app;
  Object.assign(S, { name: a.name, age: a.age, score: a.score, symptoms: a.symptoms, goals: a.goals, plan: a.plan, habit: a.habit || S.habit, source: a.source || S.source, onboarded: true });
  save(); app.tab = 'home'; show('home');
  if (a.firstRun) welcome(); else toast('Saved');
  loadMembership();
}
export function leaveOnboarding() { show('home'); }

/* ---------- account ---------- */
/* Takes everything personal off this phone. It looks for saved copies by name rather than by app.ME, which isn't set
   when the app was opened offline. */
async function forget() {
  SAVER = newSaver();
  app.ME = null; app.S = blankState(); app.tab = 'home';
  try { await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter(k => k.startsWith(CACHE) || k === PENDING_KEY)); } catch (e) { /* storage unavailable */ }
}
export async function signOut() {
  await commitReset();
  try { await SAVER.flush(); await DB.signOut(); } catch (e) { /* signing out anyway */ }
  await forget(); showSignIn('returning');
}
export async function changeUsername(raw) {
  const u = raw.trim().toLowerCase();
  if (!goodUsername(u)) return toast(USERNAME_ERRORS.bad_username);
  try { await DB.setUsername(u); } catch (e) { return toast(/duplicate|unique/.test(e.message) ? USERNAME_ERRORS.username_taken : 'Couldn’t save. Try again.'); }
  app.ME.username = u; toast('Username updated');
  return true;
}
export async function deleteAccount() {
  /* Always asked, whatever this phone believes about the membership: an overdue subscription doesn't count as a member but
     would keep charging. The server does nothing when there is nothing to cancel. */
  try { await DB.billing('cancel'); } catch (e) { return toast('Couldn’t check your membership. Try again.'); }
  try { await DB.deleteMe(); } catch (e) { return toast('Couldn’t delete. Try again.'); }
  try { await DB.signOut(); } catch (e) { /* session already gone */ }
  await forget(); startOnboarding(); toast('Your account was deleted');
}
export async function changeRenewal(action) {
  try { app.ME.member = (await DB.billing(action)).membership; } catch (e) { toast('Couldn’t update your membership. Try again.'); return false; }
  toast(action === 'end' ? `Cancelled. You have access until ${fmtDate(app.ME.member.current_period_end)}.` : 'Your membership continues.');
  return true;
}

/* ---------- relapse, with a few seconds to undo ---------- */
const UNDO_MS = 6000;
let pendingReset = null;
export function logRelapse(trigger, note) {
  commitReset();
  const { S } = app, now = Date.now();
  const before = { startAt: S.startAt, best: S.best, relapses: S.relapses.slice(), journal: S.journal.slice() };
  S.best = bestDays();
  S.relapses.unshift({ at: now, trigger, note });
  S.startAt = now;
  if (note) S.journal.unshift({ id: 'j' + now, at: now, mood: 2, text: `Relapse (${trigger}). ${note}` });
  pendingReset = { before, timer: setTimeout(commitReset, UNDO_MS) };
  closeAll();
  toast('Relapse logged. Day one starts now.', { action: ['Undo', undoRelapse], ms: UNDO_MS });
}
function undoRelapse() {
  if (!pendingReset) return;
  clearTimeout(pendingReset.timer);
  Object.assign(app.S, pendingReset.before);
  pendingReset = null;
  save(); toast('Undone. Your streak is back.');
}
async function commitReset() {
  if (!pendingReset) return;
  clearTimeout(pendingReset.timer); pendingReset = null;
  save();
  try { app.S.startAt = await DB.resetStreak(); save(); } catch (e) { toast('Couldn’t reach the server. Your relapse is saved on this device.'); }
}

/* ---------- once a second ---------- */
let shown = '';
/* Redraws when the day, the streak or the hour turns over (the clock on Home ticks by itself), and celebrates a new orb. */
export function tick(celebrate) {
  const at = [today(), streakDays(), Math.floor(elapsed() / (60 * MIN))].join();
  if (at !== shown) { shown = at; bump(); }
  if (!app.ME || app.phase !== 'home' || !app.S.onboarded || pendingReset || app.overlays.length) return;
  const r = nextCelebration(ORBS, streakDays(), app.S.seenOrb);
  if (r.seen === app.S.seenOrb) return;
  app.S.seenOrb = r.seen; save();
  if (r.orb) celebrate(r.orb);
}

/* Leaving the app saves everything at once; coming back picks up changes made on other devices. */
export function watchAppState() {
  let away = false;
  const sub = AppState.addEventListener('change', async st => {
    if (st === 'background') {
      away = true; client.auth.stopAutoRefresh();
      commitReset(); if (app.ME) SAVER.flush();
    } else if (st === 'active') {
      client.auth.startAutoRefresh();
      if (!away) return;
      away = false;
      if (!app.ME) return;
      if (SAVER.hasPending()) await SAVER.flush(); else reloadMe();
    }
  });
  return () => sub.remove();
}
