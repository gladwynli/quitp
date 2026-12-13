'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { quizScore, scoreBand, timerParts, nextCelebration, commonMood, thirdTask, orbProgress, timeToGo } = require('../js/logic.js');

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
