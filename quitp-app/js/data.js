'use strict';
/* Static content: orbs, quiz, lessons, exercises. User data lives in Supabase (see sync.js, supa.js). */

const DAY = 864e5, HOUR = 36e5, MIN = 6e4;
const GOAL_DAYS = 30;

/* The 30-day challenge in four stretches: [first day, last day, name]. Days count from the start of the streak. */
const STAGES = [
  [1, 7, 'The loud week'],
  [8, 14, 'Settling down'],
  [15, 21, 'The new normal'],
  [22, 30, 'The home stretch'],
];

/* One line for each day of the challenge: what people commonly run into that day. Index 0 is day 1.
   Plain experience, not medical claims. A day's line unlocks when you reach it. */
const DAY_NOTES = [
  'The first 24 hours are the loudest. You only have to reach tonight.',
  'Your mind will offer good-sounding reasons to stop. You don’t have to argue with them.',
  'Urges often peak around now. Each one passes in ten to twenty minutes if you don’t feed it.',
  'Sleep and mood can be up and down this week. That’s common, and it settles.',
  'Boredom does more damage than desire. Have one thing ready for an empty half hour.',
  'Nights are usually the hardest part. They’re easier with the phone out of the bedroom.',
  'One week. For most people the loudest stretch is behind them now.',
  'Week two is quieter, and quiet is when people get careless. Stay boring about it.',
  'Think about your last slip. Whatever happened in the hour before it is a trigger.',
  'Double figures. The habit has gone ten days without practice.',
  'Triggers are mostly the same few situations. Naming them takes away the surprise.',
  'A rough day is the test, not the excuse. Get to tonight.',
  'By now urges tend to come less often and pass sooner. Notice that.',
  'Two weeks. You’ve been through every day of the week twice, clean.',
  'Halfway. Everything left is something you’ve already done once.',
  'An urge that turns up now is an old habit knocking, not a need.',
  'The time you used to spend has to go somewhere. Decide where before it decides for you.',
  'If things feel flat this week, that’s common. It lifts.',
  'Confidence comes from keeping promises to yourself. You’ve kept eighteen.',
  'Twenty days. Two thirds of the way there.',
  'Three weeks. What felt impossible on day one is now an ordinary day.',
  'The last stretch. The risk now is thinking you’ve got this. Stay careful.',
  'Secrets keep habits strong. Telling one person you trust weakens this one.',
  'Look back at day one. You’re further from it than it feels.',
  'Five days left. Don’t reward yourself with the thing you quit.',
  'A strong urge this late is normal. It passes the same way the first ones did.',
  'Think about what you want the day after day 30 to look like.',
  'Four weeks clean.',
  'One more night. Keep it simple.',
  'Thirty days. You did it.',
];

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

/* Onboarding quiz. w = weight toward the score (0–1); questions without w are not scored.
   habit + vals: the answer is also saved as S.habit[habit] (sessions a week, minutes a session) for Unwrapped. */
const QUIZ = [
  { q: 'How often do you typically watch porn?', habit: 'perWeek', vals: [10, 7, 3, .5], a: [['More than once a day', 1], ['About once a day', .8], ['A few times a week', .5], ['Less than once a week', .2]] },
  { q: 'How long is a typical session?', habit: 'minutes', vals: [10, 30, 60, 120], a: [['About 10 minutes'], ['About 30 minutes'], ['About an hour'], ['Two hours or more']] },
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

/* Lessons. Each one is built on published research, named under `src`; the figures in the text are
   the papers' own, and where a study was about smokers, drinkers or dieters the lesson says so.
   `todo` is the one thing to go and do. Reading time (`min`) is counted from the text below. */
const LESSONS = [
  { id: 'l1', cat: 'Basics', title: 'How an urge actually works', hue: 265, body: [
    'In 2009 two psychologists at the University of Washington brought 123 student smokers into a lab and ran them through an exercise designed to make them want a cigarette badly. One group had been taught a single technique beforehand. The other group got no instructions at all.',
    'The technique was urge surfing, and it came from Alan Marlatt, who ran the lab. You don’t argue with the urge or try to push it down. You watch it the way you’d watch a wave from the beach: where it sits in your body, how strong it is out of ten, whether it’s still rising. Then you keep watching.',
    'The result was odd. The students who surfed felt urges just as strong as everyone else’s. But over the next seven days they smoked fewer cigarettes. The urge hadn’t shrunk. What had gone was the automatic step from feeling it to obeying it.',
    'That fits the work of Kent Berridge, a neuroscientist at Michigan who has argued since the early 1990s that the brain system for wanting something is separate from the one for enjoying it. Wanting is the big one. It runs on dopamine and it is set off by cues: a time of night, a particular app, an empty house. Enjoyment is a smaller, more fragile system, and in addiction it doesn’t grow along with the wanting. How far this applies to porn is still being worked out, but you may recognise the pattern: an urge that promises far more than the thing delivers.',
    'So an urge is a forecast your brain makes when it spots a familiar cue, and the forecast is unreliable. It also runs out. People who teach urge surfing usually say an urge rarely lasts half an hour unless you feed it, and feeding it includes “just looking” and bargaining with yourself about it.',
    'Don’t take the half hour on trust. Next time one arrives, note the time, open the Panic Button and breathe with the circle. Rate the urge out of ten every couple of minutes. You’re looking for the moment it stops climbing. Once you have watched that happen a few times, the next urge is much harder to believe.',
  ],
    todo: 'Next urge, note the time and rate it out of ten every two minutes. Write down when it peaked.',
    src: ['Bowen and Marlatt, Psychology of Addictive Behaviors, 2009', 'Berridge and Robinson, American Psychologist, 2016'] },
  { id: 'l2', cat: 'Basics', title: 'The first seven days', hue: 190, body: [
    'You can read a lot online about what the first week without porn does to you: withdrawal, insomnia, mood crashes, a “flatline”. Almost none of it has been tested. One of the few real experiments was published in 2023 by researchers at Nottingham Trent University. They took 176 students, most of them women, who watched porn at least three times a week. About half were asked to stop for seven days, and everyone filled in questionnaires each night about cravings, mood and withdrawal symptoms.',
    'The two groups came out the same. There was no measurable withdrawal, no mood crash and no extra craving. The one exception, which the authors flag as tentative, was people who watched every day and already felt their use was out of control. For them, craving did rise during the week.',
    'So here is an honest forecast. If you watched a few times a week, this week may be easier than the forums led you to expect, and if it is, nothing is wrong with you. If you watched daily, expect the wanting to get louder before it gets quieter, and don’t read that as proof you can’t do this.',
    'What catches people in week one is mostly habit. When the same researchers read 104 diaries written by men on a quitting forum, the thing that kept coming up was cues. You have done this hundreds of times in the same few places and at the same few times, and for a while each of them will make the suggestion: the hour after work, the phone in bed, the moment the house goes quiet.',
    'So keep the week small. Make the pledge in the morning, when deciding is cheap. Work out which hour of your day is the dangerous one and put something else in it, for these seven days only: a phone call, the gym, a film in the living room with the door open. And lower the bar. You are not supposed to feel great by Sunday. The job this week is to get to the end of each day.',
  ],
    todo: 'Pick the most dangerous hour of your day and decide what you’ll be doing in it tomorrow.',
    src: ['Fernandez and colleagues, Archives of Sexual Behavior, 2023', 'Fernandez, Kuss and Griffiths, Archives of Sexual Behavior, 2021'] },
  { id: 'l3', cat: 'Triggers', title: 'Find your three triggers', hue: 12, body: [
    'Alan Marlatt, the psychologist who built the first serious model of relapse, spent years asking people who had gone back to drinking or smoking one question: what was happening just before? The answers were less about temptation than you’d think. In his analysis, more than half of all relapses followed either a bad mood (anger, anxiety, boredom, feeling flat) or an argument with someone.',
    'Porn follows the same pattern. When researchers surveyed more than 2,600 people about why they watch it, problematic use went with watching for pleasure, as you’d expect. It also went with watching to ease stress, to get away from a feeling, and to fill time when bored.',
    'So when you go looking for your triggers, don’t only look for things you saw. Look for the state you were in. Take your last three relapses and reconstruct the hour before each one. Where were you? What time was it? What had just happened? How did you feel, in plain words: tired, bored, wound up, lonely, turned down?',
    'Write each one as a situation. “Stress” is too vague to act on. “Sunday night, in bed, dreading Monday” is something you can plan for. You’re aiming for the three that come up most.',
    'Then give each a plan in the form “if X happens, I will do Y”. It looks too simple to matter. But across 94 studies, people who wrote plans in that form followed through markedly more often than people who only set the goal. The theory is that the decision gets made in advance, so when Sunday night arrives there is nothing left to argue about: “If it’s Sunday night and I’m in bed with my phone, the phone goes on the hallway shelf and I read.”',
    'The app helps with the list. Each time you log a relapse it asks what set it off, and the answers build up under “What trips you up” on the Challenge tab.',
  ],
    todo: 'Write three if-then plans in your journal, one for each situation.',
    src: ['Larimer, Palmer and Marlatt, Alcohol Research and Health, 1999', 'Bőthe and colleagues, Psychology of Addictive Behaviors, 2021', 'Gollwitzer and Sheeran, Advances in Experimental Social Psychology, 2006'] },
  { id: 'l4', cat: 'Triggers', title: 'Late nights and phones', hue: 230, body: [
    'Dutch psychologists have a name for the thing where it’s midnight, nothing is stopping you from sleeping, and you’re still on your phone. They call it bedtime procrastination. When they first measured it, in 2014, it went with weaker self-control in general and with not getting enough sleep.',
    'That is a bad combination for you, because tired people are worse at stopping themselves. So the late-night relapse has a predictable shape. You stay up past the point you meant to. You get more tired, which makes it harder to put the phone down, which keeps you up. You’re alone, the door is shut, and the device with everything on it is in your hand.',
    'People with a reputation for discipline turn out not to use much of it. In experiments published in 2015, people who scored high on self-control mostly got that way by avoiding temptation. Given a choice, they picked the quiet room to work in over the interesting one. They had arranged things so the fight rarely started.',
    'The bedroom version is dull and it works: the phone charges somewhere else. When researchers asked 49 people to keep their phones out of the bedroom for a week, they ended the week reporting better sleep and slightly more happiness than the 46 who carried on as normal. Slightly. Nobody’s life was transformed. But those people weren’t trying to quit anything. You’d be removing the one situation in which a lot of relapses happen.',
    'Buy a cheap alarm clock so you have no excuse. If the phone really must stay in the room, put it across the room and switch the screen to greyscale at night. Students whose phones were set to grey used them about 38 minutes less a day, probably because a grey screen is boring. And if you’re wide awake at 1am, get up and sit in a different room. Bed with a phone is the place to avoid.',
  ],
    todo: 'Tonight, charge your phone outside the bedroom. Decide now where it goes.',
    src: ['Kroese and colleagues, Frontiers in Psychology, 2014', 'Ent, Baumeister and Tice, Personality and Individual Differences, 2015', 'Hughes and Burke, Computers in Human Behavior, 2018', 'Holte and Ferraro, The Social Science Journal, 2020'] },
  { id: 'l5', cat: 'Mindset', title: 'After a relapse', hue: 330, body: [
    'In 1975 two psychologists invited dieters to what they said was a taste test. Some were asked to drink a large milkshake first. Then everyone was given ice cream to rate, as much as they liked. The dieters who’d had the milkshake ate more ice cream than the dieters who’d had none. The diet was already broken, so they carried on. Researchers later gave this a name: the what-the-hell effect.',
    'You know this one. A relapse happens, the streak is gone, and a voice says the day is ruined so you may as well make it a proper one. Alan Marlatt, who studied relapse for most of his career, thought this moment mattered more than the slip itself. A single lapse is an event. What turns it into a lost week is the conclusion you draw from it, usually that it proves something permanent about you.',
    'The evidence backs him. Researchers in Vancouver filmed newly sober members of Alcoholics Anonymous describing the last time they drank, then followed them for months. The ones whose bodies showed shame as they talked, shoulders slumped and chest caved in, were more likely to relapse and relapsed harder. What they said about feeling ashamed predicted nothing. Shame didn’t keep anyone sober.',
    'Going easy on yourself works better, and that has been tested too. In another dieting experiment, people who’d been made to eat something off their plan were told, more or less, that everyone eats like this sometimes and there was no reason to be hard on themselves. Offered more food afterwards, they ate less than dieters who’d been told nothing. Being let off didn’t make them reckless. It removed the reason to keep going.',
    'So the hour after a relapse has a short script. Close the tab. Log it here, because an honest record is worth more than a clean-looking one, and your best streak and total clean days stay where they are. Write down what was happening in the hour before. Then leave the room and do something that uses your body.',
    'For scale: when researchers followed 1,277 smokers in Ontario, their best estimate was that the average smoker makes about thirty attempts before one lasts a year. Thirty. Needing more than one go is how this normally goes.',
  ],
    todo: 'If it happens, do three things in order: log it, write down the hour before, leave the room.',
    src: ['Herman and Mack, Journal of Personality, 1975', 'Randles and Tracy, Clinical Psychological Science, 2013', 'Adams and Leary, Journal of Social and Clinical Psychology, 2007', 'Chaiton and colleagues, BMJ Open, 2016'] },
  { id: 'l6', cat: 'Mindset', title: 'Fifteen minutes with nothing to do', hue: 45, body: [
    'In 2014 psychologists at the University of Virginia sat people alone in a bare room, with no phone and no book, and asked them to do nothing but think for fifteen minutes. There was one thing in the room: a button that gave a mild electric shock. Everyone had felt the shock beforehand and said they would pay money not to feel it again.',
    'Twelve of the eighteen men pressed the button anyway. So did six of the twenty-four women. One man pressed it 190 times.',
    'That is how badly a mind wants something to do. Boredom isn’t a mild state most of us can sit out. It pushes, and it will take whatever is nearest. For a lot of people what’s nearest is a phone, and the fastest strong feeling a phone can offer is porn. When researchers asked more than 2,600 people why they watch, having nothing to do was one of the reasons that went with use getting out of hand.',
    'So some of what feels like desire is a gap. The half hour between work and dinner. Sunday afternoon. Waiting for something to download. Lying awake. Nothing in those moments is pulling you towards porn in particular. You’re being pushed away from having nothing, and porn happens to be there.',
    'The fix is embarrassingly practical. You need things that are closer than the phone and take under a minute to start. “Go for a run” doesn’t qualify, because nobody starts a run in under a minute. Shoes by the door and a ten-minute loop you always walk does. So does a guitar on a stand instead of in its case, a book left open on the sofa, twenty press-ups, a shower, a friend you can ring for no reason. Write five of your own and put the list somewhere stupid and visible, like the back of the bedroom door.',
    'There’s a slower half to this. If the same hours are empty every week, the list wears thin. Sometime this month, add one fixed thing to your week that other people expect you at: a class, a team, a shift, a regular game. Days 15 to 21 of the challenge are for exactly that.',
  ],
    todo: 'Write five things you can start in under a minute and put the list where you’ll see it tonight.',
    src: ['Wilson and colleagues, Science, 2014', 'Bőthe and colleagues, Psychology of Addictive Behaviors, 2021'] },
  { id: 'l7', cat: 'Body', title: 'Sleep, sunlight, movement', hue: 150, body: [
    'The most practical finding in this library comes from smokers. In 2007 a team at the University of Exeter collected every experiment that had tested what a single bout of exercise does to cigarette cravings. Twelve of them compared exercise with sitting still, and all twelve found the same thing: cravings dropped during the exercise and stayed down for up to fifty minutes afterwards. It didn’t take much. Fifteen minutes of light exercise was enough. So was five minutes of isometric exercise, which means tensing muscles without moving.',
    'Nobody has run that experiment with porn, so treat it as a strong hint. But it fits what an urge is, which is a state your body is in, and you can change the state. In practice, the best response to an urge is often the least sophisticated one. Stand up, leave the room, and walk round the block fast or do press-ups. Fifty minutes is a long head start.',
    'Sleep is the other lever. Tired people are worse at stopping themselves. The research says so, and you’ll have noticed it yourself at 1am. You don’t need an eleven-step sleep routine. You need a getting-up time that barely moves, weekends included, because everything else hangs off it.',
    'Daylight is what holds that in place. Light is the main signal your body clock sets itself by, and light early in the day pulls the whole cycle earlier, so you get sleepy at a sensible hour. Go outside soon after you get up, even for ten minutes, even under cloud. An overcast sky is still far brighter than your living room.',
    'The aim here is narrow. You’re not being asked to become a healthier person. You want to arrive at the hard hour of your day less tired and less wound up than you used to.',
  ],
    todo: 'Next urge, before anything else: fifteen minutes of fast walking. Then see what’s left of it.',
    src: ['Taylor, Ussher and Faulkner, Addiction, 2007', 'Pilcher and colleagues, Frontiers in Human Neuroscience, 2015', 'Blume, Garbazza and Spitschan, Somnologie, 2019'] },
  { id: 'l8', cat: 'Connection', title: 'Telling one person', hue: 290, body: [
    'Michael Slepian, a psychologist at Columbia, has spent years cataloguing what people keep secret. In his studies the average person is carrying about thirteen secrets. The surprise in his data was where the harm comes from. Having to hide a secret in conversation turned out to be rare. What people did constantly was think about it, alone: in the shower, on the bus, at 3am. And it was that, how often the mind drifted back to the secret, that went with feeling worse. How often they had to hide it made no difference.',
    'A porn habit you’re trying to quit is that kind of secret. Nobody asks, so there’s nothing to hide, and it still takes up room in your head most days. You are already paying for it.',
    'Telling one person changes that. It stops being something only you think about. It also gives you somewhere to go when an urge is at its worst, which is when you are least able to talk yourself round. In the diaries of men who had quit, support from other people came up as one of the things that made it possible. It is also what days 22 to 30 of the challenge ask of you.',
    'Choose carefully. You want someone who is hard to shock and doesn’t gossip, and it need not be the person closest to you. A brother or sister, an old friend in another city, someone older you trust. A partner is a bigger conversation, with more at stake for them, and it’s fine to start elsewhere.',
    'You don’t owe anyone the full history. One sentence does it: “I’m quitting porn, it’s harder than I expected, and I’d like to be able to text you when it’s bad.” Then say what you want from them, because they won’t know. It’s usually small: reply when I text, ask me on Sundays how it’s going, don’t make it weird.',
    'Be ready for an anticlimax. They may just say “okay”. They may say “me too”. If there is truly nobody, or this feels bigger than a habit, tell a doctor or a therapist. They have heard it before, and it stays in the room.',
  ],
    todo: 'Write the one sentence you’d say. Then decide who hears it.',
    src: ['Slepian, Chun and Mason, Journal of Personality and Social Psychology, 2017', 'Fernandez, Kuss and Griffiths, Archives of Sexual Behavior, 2021'] },
];
LESSONS.forEach(l => { l.min = Math.max(1, Math.ceil([...l.body, l.todo].join(' ').split(/\s+/).length / 220)); });   // about 220 words a minute, rounded up

/* Shown one at a time, in red, over the camera on the Panic screen. Keep each under about 30 characters (two rows at most).
   Lines that mention the streak are left out until there is one. */
const PANIC_LINES = [
  'Prove yourself right.',
  'Not worth it.',
  '5 minutes. Then shame.',
  'You said never again.',
  'Remember why you started.',
  'It never feels good after.',
  'You’ve come too far.',
  'You’ll thank yourself tomorrow.',
  'Future you is watching.',
  'The urge will pass.',
  'Put the phone down.',
  'Your streak is on the line.',
  'Leave the room.',
  'You don’t have to obey it.',
  'You are stronger than this.',
  'You’ve beaten this before.',
  'Not today.',
  'This moment counts.',
  'Look yourself in the eye.',
];

/* phases: [label, seconds, scale] */
const EXERCISES = [
  { id: 'calm', name: 'Calm breathing', sub: 'In 4 · out 4', total: 64, phases: [['Breathe in', 4, 1.25], ['Breathe out', 4, .72]] },
  { id: 'box', name: 'Box breathing', sub: '4 · 4 · 4 · 4', total: 96, phases: [['Breathe in', 4, 1.25], ['Hold', 4, 1.25], ['Breathe out', 4, .72], ['Hold', 4, .72]] },
  { id: 'surf', name: 'Urge surfing', sub: 'Slow waves for two minutes', total: 120, phases: [['Notice the urge rise', 5, 1.25], ['Let it pass through', 7, .72]] },
];

const SOUNDS = [
  { id: 'rain', name: 'Rain', sub: 'Soft and steady' },
  { id: 'ocean', name: 'Ocean', sub: 'Slow rolling waves' },
  { id: 'deep', name: 'Deep hum', sub: 'Low brown noise' },
];

const TRIGGERS = ['Boredom', 'Stress', 'Loneliness', 'Late night', 'Social media', 'Tiredness', 'Something else'];

const REMINDERS = [
  'This urge will pass whether you act on it or not.',
  'Ten minutes from now this will feel smaller.',
  'You will not feel better afterwards. You know this.',
  'Stand up. Leave the room. Put the phone down.',
  'Your streak took real effort. Protect it.',
  'Breathe out slowly. Longer than you breathe in.',
];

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
