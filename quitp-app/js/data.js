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

/* Orbs: one per milestone. The names say how you are doing, from Hooked to Limitless (owner's list, 2026-12-24;
   earlier that day they were Stuck to Legend, and before that Seed to Cosmos, which the ids still are). The content
   bot's videos show these names: it keeps a copy in content_bot/assets/orbs/orbs.json, so change both together. */
const ORBS = [
  { id: 'seed',    name: 'Hooked',      days: 0,   c: ['#b9f5c4', '#2fbf71', '#0b5f43'] },
  { id: 'spark',   name: 'Tempted',     days: 1,   c: ['#ffe9a8', '#f5a524', '#b2470c'] },
  { id: 'ember',   name: 'Shaky',       days: 3,   c: ['#ffc2a8', '#f0553a', '#7a1420'] },
  { id: 'tide',    name: 'Unhooked',    days: 7,   c: ['#b8f1ff', '#2aa7e8', '#123a9a'] },
  { id: 'anchor',  name: 'Awake',       days: 10,  c: ['#d3c4ff', '#7b45ee', '#2b1273'] },
  { id: 'summit',  name: 'Steady',      days: 14,  c: ['#c8fff4', '#27c7b0', '#0c4f6b'] },
  { id: 'aurora',  name: 'Rewired',     days: 21,  c: ['#d8ffb8', '#43dcf0', '#7b45ee'] },
  { id: 'zenith',  name: 'Disciplined', days: 30,  c: ['#ffd6f3', '#e24fb8', '#5a1a8f'] },
  { id: 'nova',    name: 'Relentless',  days: 45,  c: ['#fff3c4', '#ff8a3c', '#c0206a'] },
  { id: 'eclipse', name: 'Unshakable',  days: 60,  c: ['#e6e9ff', '#5b6cff', '#0a0d3d'] },
  { id: 'halo',    name: 'Unstoppable', days: 90,  c: ['#ffffff', '#f5c451', '#b06a12'] },
  { id: 'cosmos',  name: 'Limitless',   days: 180, c: ['#ffffff', '#43dcf0', '#e24fb8'] },
];

/* Onboarding quiz. w = weight toward the score (0–1); questions without w are not scored.
   habit + vals: the answer is also saved as S.habit[habit] (sessions a week, minutes a session) for Unwrapped.
   source: the answer's text is saved as S.source. */
/* An answer's second item is its weight in the score (0 to 1); answers without one don't count towards it.
   `key` lets the result screen find an answer; `range` is the ages an answer covers; `input` means a typed number, no options.
   A third item is the line the result screen lists under "What’s behind it" when that answer is picked; only answers
   that push the score up have one. */
const QUIZ = [
  { q: 'How old were you when you started watching porn regularly?', key: 'started', range: [[0, 12], [13, 16], [17, 24], [25, 99]], a: [['12 or younger', 1, 'Started watching porn at 12 or younger'], ['13–16', .7, 'Started watching porn at 13–16'], ['17–24', .4], ['25+', .2]] },
  { q: 'How old are you now?', key: 'age', input: true },     // typed, not picked: sets OB.age
  { q: 'How often do you watch porn?', habit: 'perWeek', vals: [10, 7, 3, .5], a: [['More than once a day', 1, 'Watching porn more than once a day'], ['About once a day', .8, 'Watching porn about once a day'], ['A few times a week', .5, 'Watching porn a few times a week'], ['Less than once a week', .2]] },
  { q: 'How long do you watch porn each time?', habit: 'minutes', vals: [10, 30, 60, 120], a: [['~10 min'], ['~30 min'], ['~1 hour'], ['2+ hours']] },
  { q: 'Has the porn you watch become more extreme?', a: [['Yes', 1, 'Porn more extreme than it used to be'], ['No', 0]] },
  { q: 'Do you watch porn more often than you used to?', a: [['Yes', 1, 'Watching porn more often than before'], ['No', 0]] },
  { q: 'What usually makes you watch porn?', a: [['Stress'], ['Boredom'], ['Loneliness'], ['Being tired']] },
  { q: 'When is porn hardest to resist?', a: [['Late at night'], ['First thing in the morning'], ['When I’m home alone'], ['Any time']] },
  { q: 'Have you tried to quit porn and gone back?', key: 'tried', a: [['Many times', 1, 'Tried to quit porn many times'], ['Once or twice', .6, 'Tried to quit porn once or twice'], ['Never tried', .2]] },
  { q: 'Does porn get in the way of sleep, work or relationships?', a: [['Often', 1, 'Porn often gets in the way of sleep, work or relationships'], ['Sometimes', .5, 'Porn sometimes gets in the way of sleep, work or relationships'], ['Rarely', 0]] },
  { q: 'Where did you hear about us?', source: true, a: [['TikTok'], ['Instagram'], ['YouTube'], ['A friend'], ['Search'], ['Somewhere else']] },
];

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

/* "What happens when you quit porn" in onboarding. Each slide is something the men in EDU_SOURCE said quitting
   gave them: motivation, energy and productivity; confidence; better erections (21 of the 42 who had erection
   problems said they improved); mental clarity and focus; and regaining control, with urges easier to fight.
   Keep any new slide to what that study reports. It does not report brain fog lifting or better sleep (it mentions
   brain fog only as a possible withdrawal symptom), and its authors note these are self-reports that other
   changes may explain, so the slides say what people report, not what quitting guarantees. */
const EDU = [
  { t: 'Motivation returns', b: 'Porn gives your brain an easy reward whenever you want one. Without it, the hours and energy it took go back into the things you actually want to do, and they start to feel worth the effort.', icon: 'bolt' },
  { t: 'Confidence rises', b: 'Every day without porn is a promise to yourself that you kept. Nothing to hide from the people around you, and more proof each week that you can do hard things.', icon: 'up' },
  { t: 'Stronger erections', b: 'Many men who quit porn say their erections get stronger and sex with a real partner feels exciting again.', icon: 'heart' },
  { t: 'Mental clarity', b: 'No more late nights lost to porn, no more half your mind on the next session. People who quit often describe a clearer head and sharper focus.', icon: 'spark' },
  { t: 'Discipline strengthens', b: 'Saying no to porn is practice. Every urge you ride out makes the next one easier to beat. That’s the discipline the next 30 days are built to train.', icon: 'target' },
];

/* The study behind EDU, named under every slide: 104 journals kept by men on a porn-abstinence forum. */
const EDU_SOURCE = {
  who: 'Nottingham Trent University study',
  what: 'of men quitting porn (Archives of Sexual Behavior, 2021)',
  url: 'https://doi.org/10.1007/s10508-020-01858-w',
};

const BENEFITS = [
  { t: 'A streak you can see', b: 'A live timer, a weekly check row and an orb that grows with you make progress hard to ignore.', icon: 'flame' },
  { t: 'A button for the worst minute', b: 'When an urge peaks, the Panic Button interrupts it and walks you through the next sixty seconds.', icon: 'alert' },
];

/* Lessons. Each one is built on published research, named under `src`; the figures in the text are
   the papers' own, and where a study was about smokers, drinkers or dieters the lesson says so.
   A lesson is read one card at a time. The first card says what the reader gets out of it; the studies
   come after, as proof. On a card, `h` is its one idea, set big, and `p` the few lines under it.
   One card in each lesson puts a question first: `setup` describes the study and `ask` is what it set out
   to find. Nobody is asked to answer it; the card's `h` and `p`, shown on the next tap, are the answer.
   `todo` is the one thing to go and do, and is the last card. Reading time (`min`) is counted from the text. */
const LESSONS = [
  { id: 'l1', cat: 'Basics', title: 'How an urge actually works', hue: 265, cards: [
    { h: 'The urge doesn’t have to shrink for you to win.',
      p: 'Most people try to beat an urge by making it go away. You don’t have to. You can feel all of it and still not act on it. That was tested in a lab.' },
    { setup: 'In 2009 two psychologists at the University of Washington brought 123 student smokers into a lab and made them want a cigarette badly. Some had been taught one technique beforehand, called urge surfing. The rest got no instructions at all.',
      ask: 'Did the students who surfed feel weaker urges?',
      h: 'No. Their urges were just as strong.',
      p: 'But over the next seven days they smoked fewer cigarettes. The urge hadn’t shrunk. What had gone was the automatic step from feeling it to obeying it.' },
    { h: 'Watch it like a wave from the beach.',
      p: 'Urge surfing came from Alan Marlatt, who ran the lab. You don’t argue with the urge or try to push it down. You notice where it sits in your body, how strong it is out of ten, whether it’s still rising. Then you keep watching.' },
    { h: 'Wanting and enjoying are two separate systems.',
      p: 'Kent Berridge, a neuroscientist at Michigan, has argued this since the early 1990s. Wanting is the big one. It runs on dopamine and is set off by cues: a time of night, a particular app, an empty house. Enjoyment is smaller and more fragile, and in addiction it doesn’t grow along with the wanting. How far this applies to porn is still being worked out, but you may recognise the pattern: an urge that promises far more than the thing delivers.' },
    { h: 'An urge is a forecast, and it runs out.',
      p: 'Your brain makes it when it spots a familiar cue, and the forecast is unreliable. People who teach urge surfing usually say an urge rarely lasts half an hour unless you feed it. Feeding it includes “just looking” and bargaining with yourself about it.' },
    { h: 'Don’t take the half hour on trust.',
      p: 'Next time one arrives, note the time, open the Panic Button and breathe with the circle. Rate the urge out of ten every couple of minutes. You’re looking for the moment it stops climbing. Once you have watched that happen a few times, the next urge is much harder to believe.' },
  ],
    todo: 'Next urge, note the time and rate it out of ten every two minutes. Write down when it peaked.',
    src: ['Bowen and Marlatt, Psychology of Addictive Behaviors, 2009', 'Berridge and Robinson, American Psychologist, 2016'] },
  { id: 'l2', cat: 'Basics', title: 'The first seven days', hue: 190, cards: [
    { h: 'This week may be easier than the forums told you.',
      p: 'You can read a lot online about what the first week without porn does to you: withdrawal, insomnia, mood crashes, a “flatline”. Almost none of it has been tested. One of the few real experiments found something else.' },
    { setup: 'In 2023 researchers at Nottingham Trent University took 176 students, most of them women, who watched porn at least three times a week. About half were asked to stop for seven days. Everyone filled in questionnaires each night about cravings, mood and withdrawal symptoms.',
      ask: 'Did the ones who stopped have a worse week?',
      h: 'No. The two groups came out the same.',
      p: 'There was no measurable withdrawal, no mood crash and no extra craving. The one exception, which the authors flag as tentative, was people who watched every day and already felt their use was out of control. For them, craving did rise during the week.' },
    { h: 'So here is an honest forecast.',
      p: 'If you watched a few times a week, this week may be easier than you expected, and if it is, nothing is wrong with you. If you watched daily, expect the wanting to get louder before it gets quieter, and don’t read that as proof you can’t do this.' },
    { h: 'What catches people in week one is mostly habit.',
      p: 'When the same researchers read 104 diaries written by men on a quitting forum, the thing that kept coming up was cues. You have done this hundreds of times in the same few places and at the same few times, and for a while each of them will make the suggestion: the hour after work, the phone in bed, the moment the house goes quiet.' },
    { h: 'So keep the week small.',
      p: 'Make the pledge in the morning, when deciding is cheap. Work out which hour of your day is the dangerous one and put something else in it, for these seven days only: a phone call, the gym, a film in the living room with the door open.' },
    { h: 'You are not supposed to feel great by Sunday.',
      p: 'Lower the bar. The job this week is to get to the end of each day.' },
  ],
    todo: 'Pick the most dangerous hour of your day and decide what you’ll be doing in it tomorrow.',
    src: ['Fernandez and colleagues, Archives of Sexual Behavior, 2023', 'Fernandez, Kuss and Griffiths, Archives of Sexual Behavior, 2021'] },
  { id: 'l3', cat: 'Triggers', title: 'Find your three triggers', hue: 12, cards: [
    { h: 'You can see most of your relapses coming.',
      p: 'They don’t come out of nowhere. Find the three situations that come up most, give each one a plan, and much less is left to the moment.' },
    { setup: 'Alan Marlatt, the psychologist who built the first serious model of relapse, spent years asking people who had gone back to drinking or smoking one question: what was happening just before?',
      ask: 'Did most relapses follow a bad mood or an argument?',
      h: 'Yes. More than half of them.',
      p: 'In his analysis, more than half of all relapses followed either a bad mood (anger, anxiety, boredom, feeling flat) or an argument with someone. The answers were less about temptation than you’d think.' },
    { h: 'Porn follows the same pattern.',
      p: 'When researchers surveyed more than 2,600 people about why they watch it, problematic use went with watching for pleasure, as you’d expect. It also went with watching to ease stress, to get away from a feeling, and to fill time when bored.' },
    { h: 'Look for the state you were in.',
      p: 'Don’t only look for things you saw. Take your last three relapses and reconstruct the hour before each one. Where were you? What time was it? What had just happened? How did you feel, in plain words: tired, bored, wound up, lonely, turned down?' },
    { h: 'Write each one as a situation.',
      p: '“Stress” is too vague to act on. “Sunday night, in bed, dreading Monday” is something you can plan for. You’re aiming for the three that come up most. The app helps with the list: each time you log a relapse it asks what set it off, and the answers build up under “What trips you up” on the Challenge tab.' },
    { h: 'Then give each one an if-then plan.',
      p: '“If X happens, I will do Y.” It looks too simple to matter. But across 94 studies, people who wrote plans in that form followed through markedly more often than people who only set the goal. The decision gets made in advance, so when Sunday night arrives there is nothing left to argue about: “If it’s Sunday night and I’m in bed with my phone, the phone goes on the hallway shelf and I read.”' },
  ],
    todo: 'Write three if-then plans in your journal, one for each situation.',
    src: ['Larimer, Palmer and Marlatt, Alcohol Research and Health, 1999', 'Bőthe and colleagues, Psychology of Addictive Behaviors, 2021', 'Gollwitzer and Sheeran, Advances in Experimental Social Psychology, 2006'] },
  { id: 'l4', cat: 'Triggers', title: 'Late nights and phones', hue: 230, cards: [
    { h: 'Don’t fight the phone at midnight. Move it.',
      p: 'A lot of relapses happen in one situation: late, tired, alone, with the phone in your hand. You don’t need more willpower for that hour. You need the phone to be in another room.' },
    { setup: 'Some people score high on self-control, and psychologists wanted to know how they manage it. Their experiments were published in 2015.',
      ask: 'Do they get there by resisting temptation?',
      h: 'No. They mostly avoid it.',
      p: 'Given a choice, they picked the quiet room to work in over the interesting one. They had arranged things so the fight rarely started. People with a reputation for discipline turn out not to use much of it.' },
    { h: 'The late-night relapse has a predictable shape.',
      p: 'Dutch psychologists call it bedtime procrastination: it’s midnight, nothing is stopping you from sleeping, and you’re still on your phone. When they first measured it, in 2014, it went with weaker self-control and with not getting enough sleep. Tired people are worse at stopping themselves, so staying up makes it harder to put the phone down, which keeps you up. You’re alone, the door is shut, and the device with everything on it is in your hand.' },
    { h: 'The phone charges somewhere else.',
      p: 'It’s dull and it works. When researchers asked 49 people to keep their phones out of the bedroom for a week, they ended the week reporting better sleep and slightly more happiness than the 46 who carried on as normal. Slightly. But those people weren’t trying to quit anything. You’d be removing the one situation in which a lot of relapses happen. Buy a cheap alarm clock so you have no excuse.' },
    { h: 'If it really must stay in the room, turn it grey.',
      p: 'Put it across the room and switch the screen to greyscale at night. Students whose phones were set to grey used them about 38 minutes less a day, probably because a grey screen is boring.' },
    { h: 'Wide awake at 1am? Get up.',
      p: 'Sit in a different room. Bed with a phone is the place to avoid.' },
  ],
    todo: 'Tonight, charge your phone outside the bedroom. Decide now where it goes.',
    src: ['Kroese and colleagues, Frontiers in Psychology, 2014', 'Ent, Baumeister and Tice, Personality and Individual Differences, 2015', 'Hughes and Burke, Computers in Human Behavior, 2018', 'Holte and Ferraro, The Social Science Journal, 2020'] },
  { id: 'l5', cat: 'Mindset', title: 'After a relapse', hue: 330, cards: [
    { h: 'One slip doesn’t cost you the week. What you tell yourself next does.',
      p: 'Alan Marlatt studied relapse for most of his career, and he thought this moment mattered more than the slip itself. A single lapse is an event. What turns it into a lost week is the conclusion you draw from it, usually that it proves something permanent about you.' },
    { setup: 'In 1975 two psychologists invited dieters to what they said was a taste test. Some were asked to drink a large milkshake first. Then everyone was given ice cream to rate, as much as they liked.',
      ask: 'Did the dieters who’d had the milkshake eat more ice cream?',
      h: 'Yes. They ate more.',
      p: 'The diet was already broken, so they carried on. Researchers later named it the what-the-hell effect. You know this one: the streak is gone, and a voice says the day is ruined so you may as well make it a proper one.' },
    { h: 'Shame didn’t keep anyone sober.',
      p: 'Researchers in Vancouver filmed newly sober members of Alcoholics Anonymous describing the last time they drank, then followed them for months. The ones whose bodies showed shame as they talked, shoulders slumped and chest caved in, were more likely to relapse and relapsed harder. What they said about feeling ashamed predicted nothing.' },
    { h: 'Going easy on yourself works better.',
      p: 'In another dieting experiment, people who’d been made to eat something off their plan were told, more or less, that everyone eats like this sometimes and there was no reason to be hard on themselves. Offered more food afterwards, they ate less than dieters who’d been told nothing. Being let off didn’t make them reckless. It removed the reason to keep going.' },
    { h: 'The hour after a relapse has a short script.',
      p: 'Close the tab. Log it here, because an honest record is worth more than a clean-looking one, and your best streak and total clean days stay where they are. Write down what was happening in the hour before. Then leave the room and do something that uses your body.' },
    { h: 'Needing more than one go is how this normally goes.',
      p: 'When researchers followed 1,277 smokers in Ontario, their best estimate was that the average smoker makes about thirty attempts before one lasts a year. Thirty.' },
  ],
    todo: 'If it happens, do three things in order: log it, write down the hour before, leave the room.',
    src: ['Herman and Mack, Journal of Personality, 1975', 'Randles and Tracy, Clinical Psychological Science, 2013', 'Adams and Leary, Journal of Social and Clinical Psychology, 2007', 'Chaiton and colleagues, BMJ Open, 2016'] },
  { id: 'l6', cat: 'Mindset', title: 'Fifteen minutes with nothing to do', hue: 45, cards: [
    { h: 'Some of what feels like desire is just a gap.',
      p: 'The half hour between work and dinner. Sunday afternoon. Waiting for something to download. Lying awake. Nothing in those moments is pulling you towards porn in particular. You’re being pushed away from having nothing, and porn happens to be there.' },
    { setup: 'In 2014 psychologists at the University of Virginia sat people alone in a bare room, with no phone and no book, and asked them to do nothing but think for fifteen minutes. There was one thing in the room: a button that gave a mild electric shock. Everyone had felt the shock beforehand and said they would pay money not to feel it again.',
      ask: 'Did anyone press the button?',
      h: 'Yes. Twelve of the eighteen men did.',
      p: 'So did six of the twenty-four women. One man pressed it 190 times. That is how badly a mind wants something to do.' },
    { h: 'Boredom pushes, and it takes whatever is nearest.',
      p: 'It isn’t a mild state most of us can sit out. For a lot of people what’s nearest is a phone, and the fastest strong feeling a phone can offer is porn. When researchers asked more than 2,600 people why they watch, having nothing to do was one of the reasons that went with use getting out of hand.' },
    { h: 'You need things that are closer than the phone.',
      p: 'They have to take under a minute to start. “Go for a run” doesn’t qualify, because nobody starts a run in under a minute. Shoes by the door and a ten-minute loop you always walk does. So does a guitar on a stand instead of in its case, a book left open on the sofa, twenty press-ups, a shower, a friend you can ring for no reason.' },
    { h: 'Write five of your own.',
      p: 'Put the list somewhere stupid and visible, like the back of the bedroom door.' },
    { h: 'Then fill the empty hours for good.',
      p: 'If the same hours are empty every week, the list wears thin. Sometime this month, add one fixed thing to your week that other people expect you at: a class, a team, a shift, a regular game. Days 15 to 21 of the challenge are for exactly that.' },
  ],
    todo: 'Write five things you can start in under a minute and put the list where you’ll see it tonight.',
    src: ['Wilson and colleagues, Science, 2014', 'Bőthe and colleagues, Psychology of Addictive Behaviors, 2021'] },
  { id: 'l7', cat: 'Body', title: 'Sleep, sunlight, movement', hue: 150, cards: [
    { h: 'The best answer to an urge is often to move.',
      p: 'An urge is a state your body is in, and you can change the state. Stand up, leave the room, and walk round the block fast or do press-ups. The most practical finding in this library says so, and it comes from smokers.' },
    { setup: 'In 2007 a team at the University of Exeter collected every experiment that had tested what a single bout of exercise does to cigarette cravings. Twelve of them compared exercise with sitting still, and all twelve found the same thing: cravings dropped during the exercise and stayed down for up to fifty minutes afterwards.',
      ask: 'Did it take a hard workout?',
      h: 'No. Fifteen minutes of light exercise was enough.',
      p: 'So was five minutes of isometric exercise, which means tensing muscles without moving. Nobody has run that experiment with porn, so treat it as a strong hint. But fifty minutes is a long head start.' },
    { h: 'Sleep is the other lever.',
      p: 'Tired people are worse at stopping themselves. The research says so, and you’ll have noticed it yourself at 1am. You don’t need an eleven-step sleep routine. You need a getting-up time that barely moves, weekends included, because everything else hangs off it.' },
    { h: 'Daylight is what holds that in place.',
      p: 'Light is the main signal your body clock sets itself by, and light early in the day pulls the whole cycle earlier, so you get sleepy at a sensible hour. Go outside soon after you get up, even for ten minutes, even under cloud. An overcast sky is still far brighter than your living room.' },
    { h: 'The aim here is narrow.',
      p: 'You’re not being asked to become a healthier person. You want to arrive at the hard hour of your day less tired and less wound up than you used to.' },
  ],
    todo: 'Next urge, before anything else: fifteen minutes of fast walking. Then see what’s left of it.',
    src: ['Taylor, Ussher and Faulkner, Addiction, 2007', 'Pilcher and colleagues, Frontiers in Human Neuroscience, 2015', 'Blume, Garbazza and Spitschan, Somnologie, 2019'] },
  { id: 'l8', cat: 'Connection', title: 'Telling one person', hue: 290, cards: [
    { h: 'Tell one person and you stop carrying this alone.',
      p: 'A porn habit you’re trying to quit is a secret nobody asks about. There’s nothing to hide, and it still takes up room in your head most days. You are already paying for it.' },
    { setup: 'Michael Slepian, a psychologist at Columbia, has spent years cataloguing what people keep secret. In his studies the average person is carrying about thirteen secrets, and his data shows where the harm in a secret comes from.',
      ask: 'Is it from having to hide it in conversation?',
      h: 'No. Having to hide it turned out to be rare.',
      p: 'What people did constantly was think about it, alone: in the shower, on the bus, at 3am. And it was that, how often the mind drifted back to the secret, that went with feeling worse. How often they had to hide it made no difference.' },
    { h: 'Telling someone gives you somewhere to go.',
      p: 'It stops being something only you think about. And when an urge is at its worst, which is when you are least able to talk yourself round, there is someone to text. In the diaries of men who had quit, support from other people came up as one of the things that made it possible. It is also what days 22 to 30 of the challenge ask of you.' },
    { h: 'Choose carefully.',
      p: 'You want someone who is hard to shock and doesn’t gossip, and it need not be the person closest to you. A brother or sister, an old friend in another city, someone older you trust. A partner is a bigger conversation, with more at stake for them, and it’s fine to start elsewhere.' },
    { h: 'One sentence does it.',
      p: '“I’m quitting porn, it’s harder than I expected, and I’d like to be able to text you when it’s bad.” You don’t owe anyone the full history. Then say what you want from them, because they won’t know. It’s usually small: reply when I text, ask me on Sundays how it’s going, don’t make it weird.' },
    { h: 'Be ready for an anticlimax.',
      p: 'They may just say “okay”. They may say “me too”. If there is truly nobody, or this feels bigger than a habit, tell a doctor or a therapist. They have heard it before, and it stays in the room.' },
  ],
    todo: 'Write the one sentence you’d say. Then decide who hears it.',
    src: ['Slepian, Chun and Mason, Journal of Personality and Social Psychology, 2017', 'Fernandez, Kuss and Griffiths, Archives of Sexual Behavior, 2021'] },
];
/* The picture on a lesson card, by topic. */
const LESSON_ICONS = { Basics: 'bolt', Triggers: 'target', Mindset: 'cloud', Body: 'leaf', Connection: 'users' };
LESSONS.forEach(l => {   // about 220 words a minute, rounded up
  const words = [...l.cards.flatMap(c => [c.setup, c.ask, c.h, c.p]), l.todo].filter(Boolean).join(' ').split(/\s+/).length;
  l.min = Math.max(1, Math.ceil(words / 220));
});
/* What Listen says for a card, and the clip it is recorded in (audio/lessons/<name>.mp3). The card with the question has two:
   the question, and under <name>a its answer. `at` counts from 0; one past the last card is "Do this". */
function lessonClip(l, at, answered) {
  const c = l.cards[at], name = `${l.id}-${at + 1}`;
  if (!c) return { name, text: `Do this.\n\n${l.todo}` };
  if (c.ask && !answered) return { name, text: `${c.setup}\n\n${c.ask}` };
  return { name: c.ask ? name + 'a' : name, text: `${at ? '' : l.title + '.\n\n'}${c.h}\n\n${c.p}` };
}
const lessonClips = l => [...l.cards, null].flatMap((c, at) => c && c.ask ? [lessonClip(l, at, false), lessonClip(l, at, true)] : [lessonClip(l, at, true)]);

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
/* Lines that only make sense over the camera, left out when the Panic screen has no camera. */
const PANIC_MIRROR_ONLY = ['Look yourself in the eye.'];
/* The Panic screen without the camera opens on this every time: the question from the first moment, the answer typed
   under it. It says what the screen is for in the first second, for the person and for anyone filming it (owner, 2026-12-24). */
const PANIC_HOOK = { ask: 'About to watch porn?', say: 'Not today.' };
/* That screen also types the person's goals as sentences ("You wanted sharper focus."). A goal that needs other words in a
   sentence is listed here; the rest are the goal in small letters. */
const GOAL_SAID = { 'Better mood': 'a better mood' };

/* phases: [label, seconds, scale] */
const EXERCISES = [
  { id: 'calm', name: 'Calm breathing', sub: 'In 4 · out 4', total: 64, phases: [['Breathe in', 4, 1.25], ['Breathe out', 4, .72]] },
  { id: 'box', name: 'Box breathing', sub: '4 · 4 · 4 · 4', total: 96, phases: [['Breathe in', 4, 1.25], ['Hold', 4, 1.25], ['Breathe out', 4, .72], ['Hold', 4, .72]] },
  { id: 'surf', name: 'Urge surfing', sub: 'Slow waves for two minutes', total: 120, phases: [['Notice the urge rise', 5, 1.25], ['Let it pass through', 7, .72]] },
];

const SOUNDS = [
  { id: 'rain', name: 'Rain', sub: 'A soft, steady shower' },
  { id: 'ocean', name: 'Ocean', sub: 'Slow rolling waves' },
  { id: 'wind', name: 'Wind', sub: 'A low howl in the gusts' },
];

// How you felt first, then where you were. Names that were already here are unchanged so past relapses still tally.
const TRIGGERS = ['Boredom', 'Stress', 'Loneliness', 'Feeling low', 'Tiredness', 'Late night', 'Home alone', 'Something I saw', 'Procrastinating', 'Something else'];
// A chip that was renamed: relapses saved under the old name count under the new one.
const TRIGGER_RENAMED = { 'Social media': 'Something I saw' };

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

if (typeof module !== 'undefined') module.exports = {
  DAY, HOUR, MIN, GOAL_DAYS, STAGES, DAY_NOTES, ORBS, QUIZ, SYMPTOMS, GOALS, EDU, EDU_SOURCE, BENEFITS, LESSONS, LESSON_ICONS, lessonClip, lessonClips,
  PANIC_LINES, EXERCISES, SOUNDS, TRIGGERS, TRIGGER_RENAMED, mulberry32, dayKey,
};
