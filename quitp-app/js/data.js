'use strict';
/* Static content + seeded demo data. No backend: everything lives in localStorage. */

const DAY = 864e5, HOUR = 36e5, MIN = 6e4;
const KEY = 'quitp.v1';
const GOAL_DAYS = 90;

/* Achievements: one orb per milestone. */
const ORBS = [
  { id: 'seed',    name: 'Seed',    days: 0,   c: ['#b9f5c4', '#2fbf71', '#0b5f43'] },
  { id: 'spark',   name: 'Spark',   days: 1,   c: ['#ffe9a8', '#f5a524', '#b2470c'] },
  { id: 'ember',   name: 'Ember',   days: 3,   c: ['#ffc2a8', '#f0553a', '#7a1420'] },
  { id: 'tide',    name: 'Tide',    days: 7,   c: ['#b8f1ff', '#2aa7e8', '#123a9a'] },
  { id: 'anchor',  name: 'Anchor',  days: 10,  c: ['#d3c4ff', '#7b45ee', '#2b1273'] },
  { id: 'summit',  name: 'Summit',  days: 14,  c: ['#c8fff4', '#27c7b0', '#0c4f6b'] },
  { id: 'aurora',  name: 'Aurora',  days: 21,  c: ['#d8ffb8', '#43dcf0', '#7b45ee'] },
  { id: 'zenith',  name: 'Zenith',  days: 30,  c: ['#ffd6f3', '#e24fb8', '#5a1a8f'] },
  { id: 'nova',    name: 'Nova',    days: 45,  c: ['#fff3c4', '#ff8a3c', '#c0206a'] },
  { id: 'eclipse', name: 'Eclipse', days: 60,  c: ['#e6e9ff', '#5b6cff', '#0a0d3d'] },
  { id: 'halo',    name: 'Halo',    days: 90,  c: ['#ffffff', '#f5c451', '#b06a12'] },
  { id: 'cosmos',  name: 'Cosmos',  days: 180, c: ['#ffffff', '#43dcf0', '#e24fb8'] },
];

/* Onboarding quiz. w = weight toward the score (0–1); questions without w are not scored. */
const QUIZ = [
  { q: 'How often do you typically watch porn?', a: [['More than once a day', 1], ['About once a day', .8], ['A few times a week', .5], ['Less than once a week', .2]] },
  { q: 'How old were you when you first came across it?', a: [['12 or younger', 1], ['13 to 16', .7], ['17 to 24', .4], ['25 or older', .2]] },
  { q: 'Has what you watch become more frequent or more extreme over time?', a: [['Yes', 1], ['A little', .5], ['No', 0]] },
  { q: 'Do you turn to it when you are stressed, bored or lonely?', a: [['Often', 1], ['Sometimes', .5], ['Rarely or never', 0]] },
  { q: 'Have you tried to stop before and found you couldn’t?', a: [['Yes, many times', 1], ['Once or twice', .6], ['I haven’t tried', .2]] },
  { q: 'Do you find it harder to feel aroused without it?', a: [['Frequently', 1], ['Occasionally', .5], ['Rarely or never', 0]] },
  { q: 'Have you ever spent money on explicit content?', a: [['Yes', 1], ['No', 0]] },
  { q: 'Does it get in the way of sleep, work or study?', a: [['Often', 1], ['Sometimes', .5], ['Rarely or never', 0]] },
  { q: 'How do you usually feel afterwards?', a: [['Guilty or flat', 1], ['Indifferent', .4], ['Fine', 0]] },
  { q: 'Where did you hear about us?', a: [['TikTok'], ['Instagram'], ['YouTube'], ['A friend'], ['Search'], ['Somewhere else']] },
];
const AVG_SCORE = 40;

const SYMPTOMS = {
  Mental: ['Feeling unmotivated', 'Trouble concentrating', 'Brain fog', 'General anxiety', 'Low mood'],
  Physical: ['Tiredness and low energy', 'Low desire', 'Trouble sleeping'],
  Social: ['Low self-confidence', 'Feeling isolated', 'Avoiding people'],
  Faith: ['Feeling distant from what I believe'],
};

const GOALS = [
  ['Stronger relationships', '#e24fb8'], ['More self-confidence', '#2aa7e8'], ['Better mood', '#f5a524'],
  ['More energy', '#f0553a'], ['Sharper focus', '#27c7b0'], ['Real self-control', '#7b45ee'], ['A clearer mind', '#43dcf0'],
];

const EDU = [
  { t: 'It works like a habit loop', b: 'Cue, craving, click, relief. Each lap makes the next one easier to start, which is why “just stop” rarely lasts.', icon: 'loop' },
  { t: 'Novelty keeps you scrolling', b: 'Endless new content pulls harder than anything in ordinary life. The more you chase it, the flatter everyday things can feel.', icon: 'bolt' },
  { t: 'It costs more than time', b: 'Late nights, lost focus and the quiet distance it puts between you and the people around you all add up.', icon: 'heart' },
  { t: 'Shame keeps the loop going', b: 'Feeling bad about a slip is one of the most common reasons for the next one. Being kind to yourself is part of the method.', icon: 'cloud' },
  { t: 'Habits can be unlearned', b: 'With time away, urges usually come less often and pass faster. Every clean day is practice at being someone who doesn’t need it.', icon: 'sprout' },
];

const BENEFITS = [
  { t: 'A streak you can see', b: 'A live timer, a weekly check row and an orb that grows with you make progress hard to ignore.', icon: 'flame' },
  { t: 'A button for the worst minute', b: 'When an urge peaks, the Panic Button interrupts it and walks you through the next sixty seconds.', icon: 'alert' },
  { t: 'People on the same road', b: 'Read wins, post your own and climb the leaderboard alongside others who are quitting too.', icon: 'users' },
];

/* Fictional sample reviews for the prototype. */
const TESTIMONIALS = [
  { n: 'Marcus, 27', d: 41, t: 'The timer sounds like a small thing. It isn’t. I didn’t want to see it go back to zero.' },
  { n: 'Dev, 22', d: 18, t: 'I hit the panic button nine times in my first week. Ninth time I realised the urges were getting shorter.' },
  { n: 'Tomás, 31', d: 96, t: 'Three months in. I sleep better and I’m actually present at dinner.' },
];

const LESSONS = [
  { id: 'l1', cat: 'Basics', min: 3, title: 'How an urge actually works', hue: 265, body: [
    'An urge is a wave, not a command. It builds, it peaks, and it falls away again — usually within ten to twenty minutes if you don’t feed it.',
    'The part that feels unbearable is the peak. The trick is to have something planned for exactly that stretch: a walk, a cold glass of water, ten slow breaths, a message to a friend.',
    'Each time you ride a wave out, the next one tends to be a little smaller. You are not fighting yourself. You are retraining a habit.' ] },
  { id: 'l2', cat: 'Basics', min: 4, title: 'The first seven days', hue: 190, body: [
    'The first week is usually the loudest. Sleep can be off, moods can swing and your mind will offer you very convincing reasons to quit quitting.',
    'Keep the week simple. Pledge in the morning, keep your phone out of the bedroom at night, and get outside once a day.',
    'You don’t have to feel good this week. You only have to get to the end of each day.' ] },
  { id: 'l3', cat: 'Triggers', min: 4, title: 'Find your three triggers', hue: 12, body: [
    'Most slips are not random. They follow the same handful of situations: a time of day, a mood, a place, a particular app.',
    'Look back at your last few slips and write down what happened in the hour before each. You are looking for the pattern, not for someone to blame.',
    'Once you can name your top three triggers, you can plan for them. A plan made in a calm moment beats willpower in a hard one.' ] },
  { id: 'l4', cat: 'Triggers', min: 3, title: 'Late nights and phones', hue: 230, body: [
    'Tired brains make poor decisions, and a phone in bed is the shortest path from tired to relapse.',
    'Charge your phone outside the bedroom. If you need an alarm, buy a cheap clock. It is the single most effective change most people make.',
    'If you can’t move the phone, move the apps: log out, turn on the blocker, and put the screen in greyscale after ten.' ] },
  { id: 'l5', cat: 'Mindset', min: 5, title: 'After a slip', hue: 330, body: [
    'A slip is information. It tells you which situation you were not yet ready for. It does not erase the days you already did.',
    'What matters most is the next hour. Don’t binge because “the streak is gone anyway”. Reset the timer, write down what happened, and go and do something else.',
    'People who quit for good almost all slipped along the way. The difference is that they kept coming back.' ] },
  { id: 'l6', cat: 'Mindset', min: 4, title: 'Boredom is the real opponent', hue: 45, body: [
    'A lot of use is not about desire at all. It is about having nothing to do with a restless half hour.',
    'Make a short list of things you can start in under a minute: push-ups, a shower, a song on an instrument, a chapter of a book, a call.',
    'Keep the list where you’ll see it. Empty time is where habits live, so fill it on purpose.' ] },
  { id: 'l7', cat: 'Body', min: 3, title: 'Sleep, sunlight, movement', hue: 150, body: [
    'Urges hit hardest when you are worn down. Looking after the basics makes everything else easier.',
    'Aim for a regular bedtime, some daylight in the first hour after waking, and twenty minutes of movement that makes you breathe hard.',
    'None of this is glamorous. It works anyway.' ] },
  { id: 'l8', cat: 'Connection', min: 4, title: 'Telling one person', hue: 290, body: [
    'Secrets make habits stronger. Saying it out loud to one person you trust takes away much of its hold.',
    'You don’t need a speech. “I’m trying to quit porn and I’d like someone to check in with” is enough.',
    'If there is no one you can tell yet, the community tab is a place to start. If it feels bigger than a habit, a therapist or doctor can help.' ] },
];

/* phases: [label, seconds, scale] */
const EXERCISES = [
  { id: 'calm', name: 'Calm breathing', sub: 'In 4 · hold 4 · out 6', total: 60, phases: [['Breathe in', 4, 1.25], ['Hold', 4, 1.25], ['Breathe out', 6, .72]] },
  { id: 'box', name: 'Box breathing', sub: '4 · 4 · 4 · 4', total: 96, phases: [['Breathe in', 4, 1.25], ['Hold', 4, 1.25], ['Breathe out', 4, .72], ['Hold', 4, .72]] },
  { id: 'surf', name: 'Urge surfing', sub: 'Slow waves for two minutes', total: 120, phases: [['Notice the urge rise', 5, 1.25], ['Let it pass through', 7, .72]] },
];

const SOUNDS = [
  { id: 'rain', name: 'Rain', sub: 'Soft and steady' },
  { id: 'ocean', name: 'Ocean', sub: 'Slow rolling waves' },
  { id: 'deep', name: 'Deep hum', sub: 'Low brown noise' },
];

const TRIGGERS = ['Boredom', 'Stress', 'Loneliness', 'Late night', 'Social media', 'Tiredness', 'Something else'];

const QUOTES = [
  'You don’t have to win the whole war today. Just today.',
  'The urge is loud. It is also temporary.',
  'Every hour you hold is an hour your future self gets back.',
  'Discipline is remembering what you actually want.',
  'You are not starting over. You are starting from experience.',
  'A calm minute is stronger than a strong urge.',
  'Small days stack into a different life.',
];

const REMINDERS = [
  'This urge will pass whether you act on it or not.',
  'Ten minutes from now this will feel smaller.',
  'You will not feel better afterwards. You know this.',
  'Stand up. Leave the room. Put the phone down.',
  'Your streak took real effort. Protect it.',
  'Breathe out slowly. Longer than you breathe in.',
];

const NAMES = ['ironwill', 'north_star', 'dayone_again', 'quietriver', 'mk_reboot', 'solace22', 'steadyhands', 'lowtide', 'brickbybrick', 'novawalker', 'greyhound', 'paperboat', 'tenmorehours', 'oakheart', 'kestrel', 'runsatdawn', 'plainjoe', 'atlas_up', 'fieldnotes', 'longgame', 'moss', 'ridgeline', 'undertow', 'candle'];

const POST_TEMPLATES = [
  ['Day {d}. Didn’t think I’d get here.', 'Used the panic button twice last night and went for a run instead. Woke up proud for the first time in a while.', 'Win'],
  ['What do you do when it hits at 1am?', 'Days are fine. Nights are where I lose it. Looking for anything that has worked for someone else.', 'Question'],
  ['Relapsed after {d} days. Back on it.', 'Not going to spiral this time. Reset the timer, wrote down the trigger (boredom, again) and I’m going to the gym.', 'Reset'],
  ['Phone out of the bedroom changed everything', 'Bought a £6 alarm clock. That’s it. That’s the tip. {d} days.', 'Tip'],
  ['Anyone else feel flat around week two?', 'Energy was great for the first week and now everything feels grey. Is this normal?', 'Question'],
  ['{d} days and my focus is back', 'Read forty pages tonight without reaching for my phone. Small, but it’s been years.', 'Win'],
  ['Told my brother', 'Was terrified. He just said “proud of you, how can I help”. Tell someone. It gets lighter.', 'Win'],
  ['Cold showers: hype or help?', 'Tried it for a week. Doesn’t stop urges but it does snap me out of the loop long enough to choose.', 'Tip'],
  ['First full week', 'Seven days. Longest since I was a teenager. Thanks to everyone posting here, reading these every night helps.', 'Win'],
  ['Urges are shorter now', 'At the start they lasted an hour. On day {d} they’re maybe five minutes. Stick with it.', 'Tip'],
  ['Slipped. Feeling rough.', 'Had {d} days. Stress at work and I folded. Writing it here so I don’t hide from it.', 'Reset'],
  ['Replace, don’t just remove', 'Quitting left a hole in my evenings. Filled it with guitar. Find your thing.', 'Tip'],
];

const COMMENTS = [
  'Proud of you. Keep going.', 'This is exactly where I was a month ago. It gets easier.', 'Needed to read this today, thank you.',
  'One day at a time. You’ve got this.', 'Same here. Nights are the hardest part.', 'Huge. Don’t underestimate how big that is.',
  'Reset isn’t failure. Back at it.', 'Saving this one.', 'The alarm clock tip is real, did the same.', 'We’re all rooting for you.',
];

const SAGE_INTRO = 'Hey, I’m Sage. I’m a scripted demo companion, not a real AI or a therapist — but I’m here whenever an urge shows up. What’s going on right now?';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function dayKey(t) {
  const d = new Date(t);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* Random-but-stable demo data so every screen has something in it. */
function seedState() {
  const r = mulberry32(20261129), now = Date.now();
  const pick = a => a[Math.floor(r() * a.length)];
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));

  const startAt = now - (12 * DAY + 7 * HOUR + 23 * MIN);
  const gaps = [19, 6, 11, 4];               // earlier streak lengths, most recent first
  const relapses = [{ at: startAt, trigger: 'Late night', note: 'Phone in bed again.' }];
  let t = startAt;
  ['Stress', 'Boredom', 'Loneliness', 'Social media'].forEach((trigger, i) => {
    t -= gaps[i] * DAY;
    relapses.push({ at: t, trigger, note: '' });
  });
  const firstDay = t - 9 * DAY;

  const pledges = {}, checkins = {}, urges = {};
  for (let i = 1; i <= 60; i++) if (r() < (i <= 12 ? .88 : .6)) pledges[dayKey(now - i * DAY)] = true;
  for (let i = 1; i <= 30; i++) checkins[dayKey(now - i * DAY)] = Math.max(1, Math.min(5, Math.round(4.2 - i * .06 + (r() - .5) * 2)));
  for (let i = 0; i <= 27; i++) urges[dayKey(now - i * DAY)] = Math.max(0, Math.round(i * .09 + r() * 2.6 - (i < 5 ? .6 : 0)));

  const posts = POST_TEMPLATES.map((tpl, i) => {
    const d = int(2, 120);
    return {
      id: 'p' + i, author: NAMES[i % NAMES.length], streak: d,
      title: tpl[0].replace('{d}', d), body: tpl[1].replace('{d}', d), tag: tpl[2],
      votes: int(4, 480), comments: int(1, 42), at: now - int(8, 60 * 30) * MIN, mine: false, replies: [],
    };
  });

  const board = NAMES.map(n => ({ name: n, days: int(1, 320) }));

  return {
    v: 1, onboarded: false,
    name: 'Jordan', age: 24, score: 62,
    reasons: 'I want to be present for the people I love, and proud of how I spend my nights.',
    startAt, firstDay, best: 19, relapses,
    pledges, checkins, urges, todos: {},
    journal: [
      { id: 'j3', at: now - 1 * DAY - 3 * HOUR, mood: 4, text: 'Strong urge after work. Did the calm breathing twice and it faded. Felt good to win one.' },
      { id: 'j2', at: now - 5 * DAY, mood: 3, text: 'Restless evening. Went for a walk instead of scrolling.' },
      { id: 'j1', at: now - 12 * DAY - 2 * HOUR, mood: 2, text: 'Reset today. Late night, phone in bed. Moving the charger to the hallway.' },
    ],
    goals: [0, 2, 4], symptoms: [],
    lessonsDone: ['l1', 'l2'],
    posts, votes: {}, board,
    chat: [{ me: false, text: SAGE_INTRO }],
    blocker: { on: true, cats: { adult: true, dating: true, social: false, gambling: false }, custom: ['example-site.com'], blocked: int(24, 61) },
    settings: { reminder: true, milestones: true, discreet: false },
    plan: 'year',
  };
}
