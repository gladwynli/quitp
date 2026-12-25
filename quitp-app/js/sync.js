'use strict';
/* Pure helpers for syncing the private state object with Supabase.
   Loaded as a plain script in the browser and with require() in tests. */

/* Keys stored in user_state.data. startAt is not here: the server owns it (profiles.streak_start). */
const PRIVATE_KEYS = ['name', 'age', 'score', 'reasons', 'firstDay', 'best', 'relapses', 'pledges', 'checkins',
  'urges', 'todos', 'journal', 'goals', 'symptoms', 'lessonsDone', 'plan', 'onboarded', 'habit', 'source', 'seenOrb'];

/* The plans on sale: id, name, price shown, small print, badge, amount charged each period, and for a plan shown
   as a saving the price it is set against (struck through). Yearly's figures all come from the two amounts
   charged: $39.99 / 12 = $3.33 a month, 12 x $9.99 = $119.88, and $39.99 is 67% less than that (tests/sync.test.js
   checks them). The server's copy is PLANS in supabase/functions/_shared/stripe.ts, and the amounts charged are
   the Stripe prices made by scripts/stripe-setup.mjs. */
const PLAN_LIST = [
  ['month', 'Monthly', '$9.99', 'Billed monthly', '', '$9.99'],
  ['year', 'Yearly', '$3.33/mo', '$39.99 billed yearly', 'Save 67%', '$39.99', '$119.88'],
];
const DEFAULT_PLAN = 'year';
/* A plan saved before the list changed (Lifetime, sold until 24 December 2026) falls back to the default. */
const validPlan = p => PLAN_LIST.some(x => x[0] === p) ? p : DEFAULT_PLAN;
/* Second offer: someone who opened Checkout before and didn't pay has a memberships row still at 'none'.
   They see these prices; the server applies the same rule (secondOffer in stripe.ts) to the price it charges.
   Empty since Yearly replaced Lifetime: the second price was Lifetime's ($39), and no plan on sale has one. */
const SECOND_PRICE = {};
const secondOffer = m => !!m && m.status === 'none';

function blankState() {
  const now = Date.now();
  return {
    v: 2, onboarded: false,
    name: '', age: null, score: null, reasons: '',
    startAt: now, firstDay: now, best: 0, relapses: [],
    pledges: {}, checkins: {}, urges: {}, todos: {},
    journal: [], goals: [], symptoms: [], lessonsDone: [],
    plan: DEFAULT_PLAN,
    habit: null,          // { perWeek, minutes } from the quiz: how much they watched before joining
    source: null,         // their answer to "Where did you hear about us?"
    seenOrb: null,        // day count of the last orb they were shown a celebration for (see nextCelebration)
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
  s.plan = validPlan(s.plan);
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

/* A memberships row counts while Stripe says the subscription is running, or for good once lifetime is paid
   (Lifetime is no longer on sale, but the people who bought it keep it). */
function isMember(m) { return !!m && (m.status === 'active' || m.status === 'trialing'); }

/* What the Profile row says about a membership: its plan's name, and whether it is kept for good ('life'),
   charged again at the end of the paid period ('renews'), or cancelled and running out then ('ends'). */
function membershipInfo(m) {
  if (!isMember(m)) return null;
  const name = (PLAN_LIST.find(p => p[0] === m.plan) || [])[1] || (m.plan === 'life' ? 'Lifetime' : 'Member');
  if (m.plan === 'life' || !m.current_period_end) return { name, kind: 'life', until: null };
  return { name, kind: m.cancel_at_period_end ? 'ends' : 'renews', until: m.current_period_end };
}

/* The signed-in user's record (ME). The account is reloaded whenever the tab is shown again, but the membership is
   loaded separately (billing.js checkMembership), so a reload of the same account (prev) keeps the one it had.
   Without this the Membership row, and the cancel-before-delete step, vanish as soon as you switch tabs and back. */
function makeMe(me, user, prev) {
  const made = { id: user.id, email: user.email || '', username: me.profile.username, startSet: me.profile.start_set };
  if (prev && prev.id === user.id && prev.member !== undefined) made.member = prev.member;
  return made;
}

if (typeof module !== 'undefined') module.exports = { PRIVATE_KEYS, PLAN_LIST, DEFAULT_PLAN, validPlan, SECOND_PRICE, secondOffer, blankState, toServer, fromServer, makeSaver, isMember, membershipInfo, makeMe };
