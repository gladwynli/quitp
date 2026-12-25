'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { quizScore, scoreBand, timerParts, nextCelebration, commonMood, thirdTask, orbProgress, timeToGo, pactView, pathStop } = require('../js/logic.js');

const MIN = 6e4, HOUR = 36e5, DAY = 864e5;

test('quizScore is the share of the maximum, 0 to 100', () => {
  assert.equal(quizScore([1, 1, 1]), 100);
  assert.equal(quizScore([0, 0]), 0);
  assert.equal(quizScore([.5, 1]), 75);
});

test('quizScore has no floor: the lowest answers give a low score', () => {
  assert.equal(quizScore([.2, .2, 0, 0, .2, 0, 0, 0, 0]), 7);
});

test('quizScore with nothing answered is null', () => {
  assert.equal(quizScore([]), null);
});

test('scoreBand splits the scale into three even bands', () => {
  assert.equal(scoreBand(0).id, 'light');
  assert.equal(scoreBand(33).id, 'light');
  assert.equal(scoreBand(34).id, 'moderate');
  assert.equal(scoreBand(66).id, 'moderate');
  assert.equal(scoreBand(67).id, 'strong');
  assert.equal(scoreBand(100).id, 'strong');
});

test('scoreBand names each band in plain words', () => {
  assert.equal(scoreBand(10).name, 'Light');
  assert.equal(scoreBand(50).name, 'Moderate');
  assert.equal(scoreBand(90).name, 'Strong');
});

test('timerParts under an hour shows minutes, then seconds', () => {
  assert.deepEqual(timerParts(0), ['0 minutes', '00s']);
  assert.deepEqual(timerParts(MIN + 5000), ['1 minute', '05s']);
  assert.deepEqual(timerParts(12 * MIN + 41000), ['12 minutes', '41s']);
});

test('timerParts under a day shows hours, then minutes and seconds', () => {
  assert.deepEqual(timerParts(HOUR), ['1 hour', '00m 00s']);
  assert.deepEqual(timerParts(9 * HOUR + 36 * MIN + 2000), ['9 hours', '36m 02s']);
});

test('timerParts from a day on shows days, then the clock', () => {
  assert.deepEqual(timerParts(DAY), ['1 day', '0h 00m 00s']);
  assert.deepEqual(timerParts(6 * DAY + 9 * HOUR + 36 * MIN + 2000), ['6 days', '9h 36m 02s']);
});

test('timerParts keeps the clock the same width from one second to the next', () => {
  const a = timerParts(6 * DAY + 9 * HOUR + 36 * MIN + 9000)[1];
  const b = timerParts(6 * DAY + 9 * HOUR + 36 * MIN + 10000)[1];
  assert.equal(a.length, b.length);
});

const ORBS = [{ id: 'seed', days: 0 }, { id: 'spark', days: 1 }, { id: 'ember', days: 3 }, { id: 'tide', days: 7 }, { id: 'zenith', days: 30 }];

test('nextCelebration: an account that has never been checked is caught up without a celebration', () => {
  assert.deepEqual(nextCelebration(ORBS, 8, null), { orb: null, seen: 7 });
  assert.deepEqual(nextCelebration(ORBS, 0, undefined), { orb: null, seen: 0 });
});

test('nextCelebration: reaching a new orb celebrates it', () => {
  const r = nextCelebration(ORBS, 1, 0);
  assert.equal(r.orb.id, 'spark');
  assert.equal(r.seen, 1);
});

test('nextCelebration: several orbs passed while away celebrates only the highest', () => {
  const r = nextCelebration(ORBS, 8, 1);
  assert.equal(r.orb.id, 'tide');
  assert.equal(r.seen, 7);
});

test('nextCelebration: nothing new means nothing to celebrate', () => {
  assert.deepEqual(nextCelebration(ORBS, 5, 3), { orb: null, seen: 3 });
});

test('nextCelebration: after a relapse the marker drops, so orbs are celebrated again on the way back up', () => {
  assert.deepEqual(nextCelebration(ORBS, 0, 7), { orb: null, seen: 0 });
  assert.equal(nextCelebration(ORBS, 1, 0).orb.id, 'spark');
});

// --- the mood picked most often (the line under the faces on the Mood card)

test('commonMood is the score picked most often', () => {
  assert.equal(commonMood([4, 2, 4, 3]), 4);
});

test('commonMood with one check-in is that check-in', () => {
  assert.equal(commonMood([2]), 2);
});

test('commonMood breaks a tie in favour of the more recent check-in', () => {
  assert.equal(commonMood([2, 4]), 4);
  assert.equal(commonMood([4, 2]), 2);
  assert.equal(commonMood([3, 5, 3, 5, 1]), 5);
});

test('commonMood is null when there are no check-ins', () => {
  assert.equal(commonMood([]), null);
});

// --- the third item on the day's checklist: the next unread lesson, then the journal

const IDS = ['l1', 'l2', 'l3'];

test('thirdTask is the first lesson when nothing has been read', () => {
  assert.deepEqual(thirdTask(IDS, [], false), { id: 'lesson', next: 'l1' });
});

test('thirdTask picks the first unread lesson in list order, whatever order they were read in', () => {
  assert.deepEqual(thirdTask(IDS, ['l3', 'l1'], false), { id: 'lesson', next: 'l2' });
});

test('thirdTask becomes the journal once every lesson is read', () => {
  assert.deepEqual(thirdTask(IDS, ['l1', 'l2', 'l3'], false), { id: 'journal' });
});

test('thirdTask stays the lesson for the rest of the day the last lesson was read', () => {
  assert.deepEqual(thirdTask(IDS, ['l1', 'l2', 'l3'], true), { id: 'lesson', next: null });
});

// --- how far along the way from the current orb to the next one (the bar on the Next orb card)

const DAY_MS = 864e5;

test('orbProgress is 0 at the moment the current orb was reached', () => {
  assert.equal(orbProgress(3 * DAY_MS, 3, 7), 0);
});

test('orbProgress counts part days, so the bar moves on day one', () => {
  assert.equal(orbProgress(DAY_MS / 4, 0, 1), 0.25);
  assert.equal(orbProgress(5 * DAY_MS, 3, 7), 0.5);
});

test('orbProgress never goes below 0 or above 1', () => {
  assert.equal(orbProgress(0, 3, 7), 0);
  assert.equal(orbProgress(9 * DAY_MS, 3, 7), 1);
});

// --- how long until the next orb, in words

const HOUR_MS = 36e5;

test('timeToGo counts whole days, rounding part days up', () => {
  assert.equal(timeToGo(3 * DAY_MS), '3 days');
  assert.equal(timeToGo(1.5 * DAY_MS), '2 days');
  assert.equal(timeToGo(DAY_MS), '1 day');
});

test('timeToGo switches to hours inside the last day', () => {
  assert.equal(timeToGo(23 * HOUR_MS), '23 hours');
  assert.equal(timeToGo(2.2 * HOUR_MS), '3 hours');
  assert.equal(timeToGo(HOUR_MS), '1 hour');
});

test('timeToGo says 1 day, not 24 hours, when the hours round up to a full day', () => {
  assert.equal(timeToGo(23.5 * HOUR_MS), '1 day');
});

test('timeToGo inside the last hour is "under an hour"', () => {
  assert.equal(timeToGo(HOUR_MS / 2), 'under an hour');
  assert.equal(timeToGo(-5), 'under an hour');
});

/* ---------- pacts ---------- */

/* A pact as pact_state() returns it. Times are given as days before NOW. */
const NOW = new Date(2026, 11, 25, 15, 0).getTime();          // 25 December, 3 pm, local time
const ago = days => new Date(NOW - days * DAY).toISOString();
const pact = (startedDaysAgo, members, extra = {}) => ({
  code: 'abc123abc123', started_at: startedDaysAgo == null ? null : ago(startedDaysAgo), best_day: 0,
  broken_at: null, broken_day: null, broken_by: null,
  members: members.map(([username, streakDaysAgo, pledged = null, me = false]) => ({ username, streak_start: ago(streakDaysAgo), pledged, me })),
  ...extra,
});

test('pactView: the pact has its own day, and each person keeps theirs', () => {
  const v = pactView(pact(8.4, [['gladwyn', 11.4, '2026-12-25', true], ['jake', 8.4, '2026-12-25'], ['sam', 22.4, '2026-12-24']]), NOW, '2026-12-25');
  assert.equal(v.waiting, false);
  assert.equal(v.day, 9);
  assert.equal(v.done, false);
  assert.equal(Math.round(v.pct), 28);
  assert.deepEqual(v.members.map(m => [m.username, m.me, m.days, m.pledged, m.out]),
    [['gladwyn', true, 11, true, false], ['jake', false, 8, true, false], ['sam', false, 22, false, false]]);
  assert.equal(v.broke, null);
  assert.equal(v.seats, 1);
});

test('pactView: one person is waiting, with no count', () => {
  const v = pactView(pact(null, [['gladwyn', 3, null, true]]), NOW, '2026-12-25');
  assert.equal(v.waiting, true);
  assert.equal(v.day, 1);
  assert.equal(v.pct, 0);
  assert.equal(v.seats, 3);
});

test('pactView: a relapse is news for three days, with who, when and the day it reached', () => {
  const broken = daysAgo => pact(daysAgo, [['gladwyn', 12, null, true], ['jake', daysAgo], ['sam', 23]],
    { broken_at: ago(daysAgo), broken_day: 9, broken_by: 'jake', best_day: 9 });
  const v = pactView(broken(0.8), NOW, '2026-12-25');           // yesterday evening
  assert.equal(v.day, 1);
  assert.deepEqual(v.broke, { by: 'jake', me: false, day: 9, when: 'yesterday' });
  assert.deepEqual(v.members.map(m => m.out), [false, true, false]);
  assert.equal(pactView(broken(0.1), NOW, '2026-12-25').broke.when, 'today');
  assert.equal(pactView(broken(2.1), NOW, '2026-12-25').broke.when, '2 days ago');
  const old = pactView(broken(3.1), NOW, '2026-12-25');
  assert.equal(old.broke, null);
  assert.deepEqual(old.members.map(m => m.out), [false, false, false]);
});

test('pactView: your own relapse is marked as yours', () => {
  const v = pactView(pact(0.1, [['gladwyn', 0.1, null, true], ['jake', 9]], { broken_at: ago(0.1), broken_day: 4, broken_by: 'gladwyn' }), NOW, '2026-12-25');
  assert.equal(v.broke.me, true);
});

test('pactView: thirty full days completes it, and the day stops at 30', () => {
  const v = pactView(pact(30.2, [['gladwyn', 40, null, true], ['jake', 31]]), NOW, '2026-12-25');
  assert.equal(v.done, true);
  assert.equal(v.day, 30);
  assert.equal(v.pct, 100);
  assert.equal(pactView(pact(29.9, [['gladwyn', 40, null, true], ['jake', 31]]), NOW, '2026-12-25').done, false);
});

/* ---------- pathStop: what one stop on the 30-day path shows ---------- */
{
  const ORBS = require('../js/data.js').ORBS;
  const stop = (n, d) => pathStop(n, d, 30, ORBS);
  const orbDays = d => { const out = { earned: [], next: [], locked: [] }; for (let n = 1; n <= 30; n++) { const s = stop(n, d); if (s.orb) out[s.state].push(n); } return out; };

  test('pathStop: an orb sits on the day it unlocks, and on no other day', () => {
    assert.deepStrictEqual(Array.from({ length: 30 }, (_, i) => i + 1).filter(n => stop(n, 0).orb), [1, 3, 7, 10, 14, 21, 30]);
    assert.strictEqual(stop(7, 0).orb.days, 7);
    assert.strictEqual(stop(2, 0).orb, undefined);
    assert.strictEqual(stop(2, 0).state, null);
  });

  test('pathStop: day 5 has two orbs earned, the day-7 one next, the rest locked', () => {
    assert.deepStrictEqual(orbDays(4), { earned: [1, 3], next: [7], locked: [10, 14, 21, 30] });
    assert.deepStrictEqual([stop(4, 4).done, stop(4, 4).here], [true, false]);
    assert.deepStrictEqual([stop(5, 4).done, stop(5, 4).here], [false, true]);
    assert.deepStrictEqual([stop(6, 4).done, stop(6, 4).here], [false, false]);
  });

  test('pathStop: when today lands on an orb’s day the stop is both today and the next orb', () => {
    const s = stop(7, 6);                       // day 7: six full days done, the 7-day orb not earned yet
    assert.deepStrictEqual([s.done, s.here, s.state], [false, true, 'next']);
    const first = stop(1, 0);                   // day 1
    assert.deepStrictEqual([first.done, first.here, first.state], [false, true, 'next']);
    assert.deepStrictEqual([stop(7, 7).done, stop(7, 7).here, stop(7, 7).state], [true, false, 'earned']);
  });

  test('pathStop: once the 30 days are done every orb is earned and no stop is today', () => {
    for (const d of [30, 31, 75]) {
      assert.deepStrictEqual(orbDays(d), { earned: [1, 3, 7, 10, 14, 21, 30], next: [], locked: [] });
      assert.ok(Array.from({ length: 30 }, (_, i) => stop(i + 1, d)).every(s => s.done && !s.here));
    }
    assert.deepStrictEqual(orbDays(29), { earned: [1, 3, 7, 10, 14, 21], next: [30], locked: [] });   // day 30 itself
  });
}
