'use strict';
/* Pure helpers for syncing the private state object with Supabase.
   Loaded as a plain script in the browser and with require() in tests. */

/* Keys stored in user_state.data. startAt is not here: the server owns it (profiles.streak_start). */
const PRIVATE_KEYS = ['name', 'age', 'score', 'reasons', 'firstDay', 'best', 'relapses', 'pledges', 'checkins',
  'urges', 'todos', 'journal', 'goals', 'symptoms', 'lessonsDone', 'blocker', 'settings', 'plan', 'onboarded', 'habit'];

function blankState() {
  const now = Date.now();
  return {
    v: 2, onboarded: false,
    name: '', age: null, score: null, reasons: '',
    startAt: now, firstDay: now, best: 0, relapses: [],
    pledges: {}, checkins: {}, urges: {}, todos: {},
    journal: [], goals: [], symptoms: [], lessonsDone: [],
    blocker: { on: false, cats: { adult: true, dating: false, social: false, gambling: false }, custom: [], blocked: 0 },
    settings: { reminder: true, milestones: true, discreet: false },
    plan: 'year',
    habit: null,          // { perWeek, minutes } from the quiz: how much they watched before joining
  };
}

function toServer(S) {
  const out = {};
  for (const k of PRIVATE_KEYS) out[k] = S[k] === undefined ? blankState()[k] : S[k];
  return out;
}

function fromServer(data, streakStart) {
  const s = { ...blankState() };
  for (const k of PRIVATE_KEYS) if (data && data[k] !== undefined) s[k] = data[k];
  s.startAt = Date.parse(streakStart) || Date.now();
  return s;
}

/* Debounced, versioned saver. send(data, expectedVersion) resolves to the new version,
   or null when the server copy changed underneath us (another device saved first). */
function makeSaver(send, { delay = 800, onConflict = () => {}, onError = () => {} } = {}) {
  let version = null, pending = null, timer = null, inflight = null;

  async function flush() {
    clearTimeout(timer); timer = null;
    if (inflight) await inflight;
    if (!pending) return;
    const data = pending;
    pending = null;
    inflight = (async () => {
      try {
        const v = await send(data, version);
        if (v == null) onConflict();
        else version = v;
      } catch (e) {
        if (!pending) pending = data;     // keep it for the next try unless something newer is queued
        onError(e);
      }
    })();
    await inflight;
    inflight = null;
  }

  return {
    queue(S) {
      pending = toServer(S);
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    setVersion(v) { version = v; },
    hasPending() { return !!pending; },
  };
}

/* A memberships row counts while Stripe says the subscription is running, or for good once lifetime is paid. */
function isMember(m) { return !!m && (m.status === 'active' || m.status === 'trialing'); }

if (typeof module !== 'undefined') module.exports = { PRIVATE_KEYS, blankState, toServer, fromServer, makeSaver, isMember };
