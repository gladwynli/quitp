'use strict';
/* Pure helpers with no page or account behind them: the quiz score, the streak clock, and which orb to celebrate.
   Loaded as a plain script in the browser and with require() in tests. */

/* The quiz score: the answers' weights (each 0 to 1) as a share of the most they could add up to, 0 to 100.
   Null when nothing scored was answered. */
function quizScore(weights) {
  if (!weights.length) return null;
  return Math.round(weights.reduce((a, b) => a + b, 0) / weights.length * 100);
}

/* The scale is read in three even bands. */
const SCORE_BANDS = [
  { id: 'light', name: 'Light', upTo: 33 },
  { id: 'moderate', name: 'Moderate', upTo: 66 },
  { id: 'strong', name: 'Strong', upTo: 100 },
];
function scoreBand(score) { return SCORE_BANDS.find(b => score <= b.upTo) || SCORE_BANDS[SCORE_BANDS.length - 1]; }

/* How long the streak has run, as [headline, clock]. Minutes and seconds are always two digits,
   so the clock keeps its width as it ticks. */
function timerParts(ms) {
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1000);
  const two = n => String(n).padStart(2, '0'), many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (d > 0) return [many(d, 'day'), `${h}h ${two(m)}m ${two(s)}s`];
  if (h > 0) return [many(h, 'hour'), `${two(m)}m ${two(s)}s`];
  return [many(m, 'minute'), `${two(s)}s`];
}

/* Which orb, if any, to celebrate. `seen` is the day count of the last orb the user was shown (null if never checked).
   → { orb, seen }: the orb to celebrate (or null) and the marker to store.
   A first check catches up quietly. A marker above the current orb (after a relapse) drops back to it,
   so each orb is celebrated again on the way back up. */
function nextCelebration(orbs, streakDays, seen) {
  const current = [...orbs].reverse().find(o => streakDays >= o.days) || orbs[0];
  if (seen == null || current.days <= seen) return { orb: null, seen: current.days };
  return { orb: current, seen: current.days };
}

/* The mood score picked most often, given check-ins oldest first. A tie goes to the more recent one. Null with no check-ins. */
function commonMood(scores) {
  const count = {};
  let best = null;
  for (const v of scores) {
    count[v] = (count[v] || 0) + 1;
    if (best === null || count[v] >= count[best]) best = v;
  }
  return best;
}

/* The third item on the day's checklist: the next unread lesson while there is one, then the journal.
   On the day the last lesson is read it stays the lesson, so the list does not change under the user. */
function thirdTask(lessonIds, lessonsDone, lessonTickedToday) {
  const next = lessonIds.find(id => !lessonsDone.includes(id)) || null;
  return next || lessonTickedToday ? { id: 'lesson', next } : { id: 'journal' };
}

/* How far along from the current orb to the next, 0 to 1. Counts part days, so the bar moves from the first hour. */
function orbProgress(elapsedMs, fromDays, nextDays) {
  return Math.min(1, Math.max(0, (elapsedMs - fromDays * 864e5) / ((nextDays - fromDays) * 864e5)));
}

/* A wait in words: whole days (part days round up), hours inside the last day, then "under an hour". */
function timeToGo(ms) {
  if (ms < 36e5) return 'under an hour';
  const hours = Math.ceil(ms / 36e5);
  if (hours < 24) return hours + (hours === 1 ? ' hour' : ' hours');
  const days = Math.ceil(ms / 864e5);
  return days + (days === 1 ? ' day' : ' days');
}

/* A pact holds at most this many people. The server's copy is the 4 in pact_join and pact_invite. */
const PACT_SEATS = 4;

/* What the pact card shows, from the server's pact_state() answer `p`. A pact has a count of its own: it starts
   when the second person joins and goes back to day 1 when anyone in it relapses, while each person keeps their
   own streak. `todayKey` is the viewer's day key, to tell who has pledged today.
   → waiting (one person, no count yet), day (1 to goal), done, pct, members [{ username, me, days (full days of
   their own streak), pledged, out (theirs is the relapse in the news) }], seats still free, and broke: the last
   relapse while it is news, which is the day it happened and the two after, as { by, me, day, when }. */
function pactView(p, now, todayKey, goal = 30) {
  const DAY = 864e5;
  const start = p.started_at ? Date.parse(p.started_at) : null;
  const ran = start == null ? 0 : Math.max(0, now - start);
  const mine = p.members.find(m => m.me);
  let broke = null;
  if (start != null && p.broken_at) {
    const midnight = t => new Date(t).setHours(0, 0, 0, 0);
    const n = Math.round((midnight(now) - midnight(Date.parse(p.broken_at))) / DAY);
    if (n <= 2) broke = { by: p.broken_by, me: !!mine && !!p.broken_by && mine.username === p.broken_by, day: p.broken_day, when: n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago` };
  }
  return {
    waiting: start == null,
    day: Math.min(goal, Math.floor(ran / DAY) + 1),
    done: ran >= goal * DAY,
    pct: Math.min(100, ran / (goal * DAY) * 100),
    members: p.members.map(m => ({
      username: m.username, me: !!m.me,
      days: Math.floor(Math.max(0, now - Date.parse(m.streak_start)) / DAY),
      pledged: !!m.pledged && m.pledged === todayKey,
      out: !!broke && !!broke.by && m.username === broke.by,
    })),
    seats: Math.max(0, PACT_SEATS - p.members.length),
    broke,
  };
}

/* What one stop on the 30-day path shows. n: the stop's day; d: full days free; orbs: ORBS.
   → { done, here, orb, state }. done: that day is behind them; here: it is today. orb: the orb that unlocks when
   day n is finished, if one does; its state is 'earned', 'next' (the one being worked toward) or 'locked'.
   A stop can be today and the next orb at once: on day 7 the 7-day orb is still a day away. */
function pathStop(n, d, goal, orbs) {
  const done = d >= n, here = d < goal && n === d + 1;
  const orb = orbs.find(o => o.days === n);
  return { done, here, orb, state: !orb ? null : done ? 'earned' : orb === orbs.find(o => o.days > d) ? 'next' : 'locked' };
}

if (typeof module !== 'undefined') module.exports = { quizScore, scoreBand, SCORE_BANDS, timerParts, nextCelebration, commonMood, thirdTask, orbProgress, timeToGo, PACT_SEATS, pactView, pathStop };
