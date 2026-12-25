'use strict';
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { PRIVATE_KEYS, blankState, toServer, fromServer, makeSaver } = require('../js/sync.js');

test('blankState has no demo data', () => {
  const s = blankState();
  assert.equal(s.onboarded, false);
  assert.deepEqual(s.journal, []);
  assert.deepEqual(s.relapses, []);
  assert.equal(s.name, '');
  assert.equal(s.best, 0);
});

test('blankState carries where they heard about us and the last orb celebrated, both unset', () => {
  const s = blankState();
  assert.equal(s.source, null);
  assert.equal(s.seenOrb, null);
});

test('source and seenOrb are saved to the account', () => {
  const out = toServer({ ...blankState(), source: 'TikTok', seenOrb: 7 });
  assert.equal(out.source, 'TikTok');
  assert.equal(out.seenOrb, 7);
  const back = fromServer(out, '2026-12-01T00:00:00Z');
  assert.equal(back.source, 'TikTok');
  assert.equal(back.seenOrb, 7);
});

test('state no longer carries the unused blocker and settings', () => {
  const s = blankState();
  assert.equal('blocker' in s, false);
  assert.equal('settings' in s, false);
  assert.equal(PRIVATE_KEYS.includes('blocker'), false);
  assert.equal(PRIVATE_KEYS.includes('settings'), false);
});

test('toServer drops startAt and unknown keys', () => {
  const s = { ...blankState(), name: 'Sam', startAt: 123, posts: [1], chat: [2] };
  const out = toServer(s);
  assert.equal(out.name, 'Sam');
  assert.equal('startAt' in out, false);
  assert.equal('posts' in out, false);
  assert.equal('chat' in out, false);
  assert.deepEqual(Object.keys(out).sort(), [...PRIVATE_KEYS].sort());
});

test('fromServer fills blanks and takes startAt from streak_start', () => {
  const s = fromServer({ name: 'Sam', journal: [{ id: 'a' }] }, '2026-12-01T00:00:00Z');
  assert.equal(s.name, 'Sam');
  assert.equal(s.journal.length, 1);
  assert.deepEqual(s.pledges, {});
  assert.equal(s.startAt, Date.parse('2026-12-01T00:00:00Z'));
});

test('fromServer ignores a startAt stored in data', () => {
  const s = fromServer({ startAt: 5 }, '2026-12-01T00:00:00Z');
  assert.equal(s.startAt, Date.parse('2026-12-01T00:00:00Z'));
});

function fakeSaver(results, opts = {}) {
  const calls = [];
  const send = async (data, expected) => {
    calls.push({ data, expected });
    const r = results.shift();
    if (r instanceof Error) throw r;
    return r;
  };
  const events = { conflict: 0, errors: [] };
  const saver = makeSaver(send, {
    delay: 800,
    onConflict: () => { events.conflict++; },
    onError: e => { events.errors.push(e); },
    ...opts,
  });
  return { saver, calls, events };
}

test('saver debounces two queues into one send', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { saver, calls } = fakeSaver([1]);
    saver.setVersion(0);
    saver.queue({ ...blankState(), name: 'a' });
    saver.queue({ ...blankState(), name: 'b' });
    mock.timers.tick(800);
    await saver.flush();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].data.name, 'b');
    assert.equal(calls[0].expected, 0);
  } finally { mock.timers.reset(); }
});

test('saver sends the new version next time', async () => {
  const { saver, calls } = fakeSaver([1, 2]);
  saver.setVersion(0);
  saver.queue(blankState()); await saver.flush();
  saver.queue(blankState()); await saver.flush();
  assert.equal(calls[1].expected, 1);
});

test('saver calls onConflict when send returns null', async () => {
  const { saver, events } = fakeSaver([null]);
  saver.setVersion(3);
  saver.queue(blankState());
  await saver.flush();
  assert.equal(events.conflict, 1);
});

test('saver queues retry after failure', async () => {
  const { saver, calls, events } = fakeSaver([new Error('offline'), 1]);
  saver.setVersion(0);
  saver.queue({ ...blankState(), name: 'keep' });
  await saver.flush();
  assert.equal(events.errors.length, 1);
  await saver.flush();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].data.name, 'keep');
  assert.equal(calls[1].expected, 0);
});

test('flush with nothing queued sends nothing', async () => {
  const { saver, calls } = fakeSaver([]);
  await saver.flush();
  assert.equal(calls.length, 0);
});

test('isMember: only a running subscription or a paid lifetime counts', () => {
  const { isMember } = require('../js/sync.js');
  assert.equal(isMember(null), false);
  assert.equal(isMember({ plan: null, status: 'none' }), false);            // started checkout, never paid
  assert.equal(isMember({ plan: 'month', status: 'active' }), true);
  assert.equal(isMember({ plan: 'month', status: 'trialing' }), true);
  assert.equal(isMember({ plan: 'year', status: 'active' }), true);
  assert.equal(isMember({ plan: 'life', status: 'active' }), true);          // bought while Lifetime was on sale
  assert.equal(isMember({ plan: 'month', status: 'canceled' }), false);
  assert.equal(isMember({ plan: 'month', status: 'past_due' }), false);
});

test('two plans are on sale: monthly at $9.99 and yearly at $39.99', () => {
  const { PLAN_LIST } = require('../js/sync.js');
  assert.deepEqual(PLAN_LIST.map(p => [p[0], p[1], p[5]]), [['month', 'Monthly', '$9.99'], ['year', 'Yearly', '$39.99']]);
});

/* Yearly is shown as a monthly figure with a saving. Those are worked out from the two amounts charged,
   so this fails if one price changes and the paywall's claims are left behind. */
test('yearly: the per-month price, the struck-through price and the saving all follow from the amounts charged', () => {
  const { PLAN_LIST } = require('../js/sync.js');
  const amount = s => +s.replace(/[^0-9.]/g, '');
  const month = PLAN_LIST.find(p => p[0] === 'month'), year = PLAN_LIST.find(p => p[0] === 'year');
  const twelveMonths = amount(month[5]) * 12;
  assert.equal(year[2], `$${(amount(year[5]) / 12).toFixed(2)}/mo`);                              // $3.33/mo
  assert.equal(year[6], `$${twelveMonths.toFixed(2)}`);                                            // $119.88
  assert.equal(year[4], `Save ${Math.round((1 - amount(year[5]) / twelveMonths) * 100)}%`);        // Save 67%
  assert.equal(year[3], `${year[5]} billed yearly`);
  assert.equal(month[6], undefined);                                                               // nothing struck through on Monthly
});

test('a new account starts on a plan that is on sale', () => {
  const { PLAN_LIST } = require('../js/sync.js');
  assert.ok(PLAN_LIST.some(p => p[0] === blankState().plan));
});

test('a plan saved before the list changed (Lifetime, no longer on sale) falls back to the default', () => {
  const { validPlan } = require('../js/sync.js');
  assert.equal(blankState().plan, 'year');
  assert.equal(validPlan('life'), 'year');
  assert.equal(validPlan(undefined), 'year');
  assert.equal(validPlan('month'), 'month');
  assert.equal(validPlan('year'), 'year');
  assert.equal(fromServer({ plan: 'life' }, '2026-12-10T00:00:00Z').plan, 'year');
});

test('second offer: only someone who opened Checkout and never paid; no plan on sale has a second price', () => {
  const { secondOffer, SECOND_PRICE } = require('../js/sync.js');
  assert.equal(secondOffer(null), false);                                    // never opened Checkout
  assert.equal(secondOffer({ plan: null, status: 'none' }), true);           // opened it, didn't pay
  assert.equal(secondOffer({ plan: 'month', status: 'canceled' }), false);   // paid before
  assert.equal(secondOffer({ plan: 'life', status: 'active' }), false);
  assert.deepEqual(Object.keys(SECOND_PRICE), []);                           // it was Lifetime's; Yearly has none
});

test('membershipInfo: a lifetime membership, bought while it was on sale, is kept for good', () => {
  const { membershipInfo } = require('../js/sync.js');
  assert.deepEqual(membershipInfo({ plan: 'life', status: 'active', current_period_end: null }), { name: 'Lifetime', kind: 'life', until: null });
});

test('membershipInfo: a running monthly membership renews on its period end', () => {
  const { membershipInfo } = require('../js/sync.js');
  assert.deepEqual(membershipInfo({ plan: 'month', status: 'active', current_period_end: '2027-01-13T07:00:39+00:00', cancel_at_period_end: false }),
    { name: 'Monthly', kind: 'renews', until: '2027-01-13T07:00:39+00:00' });
});

test('membershipInfo: a running yearly membership renews on its period end', () => {
  const { membershipInfo } = require('../js/sync.js');
  assert.deepEqual(membershipInfo({ plan: 'year', status: 'active', current_period_end: '2027-12-24T07:00:39+00:00', cancel_at_period_end: false }),
    { name: 'Yearly', kind: 'renews', until: '2027-12-24T07:00:39+00:00' });
});

test('membershipInfo: a monthly membership that was cancelled ends on its period end', () => {
  const { membershipInfo } = require('../js/sync.js');
  assert.deepEqual(membershipInfo({ plan: 'month', status: 'active', current_period_end: '2027-01-13T07:00:39+00:00', cancel_at_period_end: true }),
    { name: 'Monthly', kind: 'ends', until: '2027-01-13T07:00:39+00:00' });
});

test('membershipInfo: nothing to show for someone who is not a member', () => {
  const { membershipInfo } = require('../js/sync.js');
  assert.equal(membershipInfo(null), null);
  assert.equal(membershipInfo({ plan: 'month', status: 'canceled', current_period_end: '2027-01-13T07:00:39+00:00' }), null);
});

/* The account is reloaded whenever the tab is shown again; the membership is loaded separately, once. */
const SERVER_ME = { profile: { username: 'steady', start_set: true } };
const PAID = { plan: 'month', status: 'active', current_period_end: '2027-01-13T07:00:39+00:00', cancel_at_period_end: false };

test('makeMe: reloading the same account keeps the membership that was loaded for it', () => {
  const { makeMe } = require('../js/sync.js');
  const before = { id: 'u1', email: 'a@example.com', username: 'steady', startSet: true, member: PAID };
  assert.deepEqual(makeMe(SERVER_ME, { id: 'u1', email: 'a@example.com' }, before),
    { id: 'u1', email: 'a@example.com', username: 'steady', startSet: true, member: PAID });
});

test('makeMe: a different account does not inherit the last one’s membership', () => {
  const { makeMe } = require('../js/sync.js');
  const before = { id: 'u1', email: 'a@example.com', username: 'steady', startSet: true, member: PAID };
  assert.equal(makeMe(SERVER_ME, { id: 'u2', email: 'b@example.com' }, before).member, undefined);
});

test('makeMe: the first load builds the account with no membership yet', () => {
  const { makeMe } = require('../js/sync.js');
  assert.deepEqual(makeMe(SERVER_ME, { id: 'u1' }, null), { id: 'u1', email: '', username: 'steady', startSet: true });
});
