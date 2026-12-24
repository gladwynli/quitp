/* The four tabs: Home, Challenge, Library, Profile. */
import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { DAY, DAY_NOTES, EXERCISES, GOAL_DAYS, LESSONS, LESSON_ICONS, ORBS, SOUNDS, STAGES, TRIGGER_RENAMED, dayKey } from '../../quitp-app/js/data';
import { CONTACT_EMAIL } from '../../quitp-app/js/config';
import { membershipInfo } from '../../quitp-app/js/sync';
import { commonMood, orbProgress, timeToGo, timerParts } from '../../quitp-app/js/logic';
import { C, PAD, hsl } from './theme';
import { Avatar, Bar, Card, Group, Icon, IconBtn, Item, Link, Logo, Muted, Orb, Ring, Row, Sect, T, Tap, Tick, u, useNow } from './ui';
import { app, bestDays, bump, buzz, challengeDay, challengeDone, cleanDays, currentOrb, currentStage, dayStatus, days, elapsed, fmtDate, go, markTodo, nextOrb, open, quitDate, rewirePct, signOut, startOnboarding, streakDays, toast, today, todoItems, todos, useApp } from './store';
import { SITE } from './db';
import { Breathe, Journal, Lesson, Orbs, Panic, Pledge, openUnwrapped } from './pages';
import { DaySheet, DeleteSheet, DetailsSheet, JournalSheet, MembershipSheet, ReasonsSheet, RelapseSheet, UsernameSheet } from './sheets';
import { playing, toggleSound } from './sounds';

export const MOOD_FACES = ['😣', '😕', '😐', '🙂', '😄'];
const MOOD_NAMES = ['Very low', 'Low', 'Okay', 'Good', 'Great'];
const Screen = ({ children, bottom = 28 }) => <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: 8, paddingBottom: bottom }}>{children}</ScrollView>;
const Title = ({ children, right }) => <Row between style={{ minHeight: 48, marginBottom: 6 }}><T round w={800} size={26} accessibilityRole="header">{children}</T>{right}</Row>;
const openPledge = () => (app.S.pledges[today()] ? toast('You’ve already pledged today') : open(Pledge));

/* ---------- home ---------- */
function Week() {
  const now = new Date(), dow = (now.getDay() + 6) % 7, mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow, 12).getTime();
  return <Row between style={{ paddingHorizontal: 2, paddingTop: 4 }}>{'MTWTFSS'.split('').map((l, i) => {
    const t = mon + i * DAY, st = dayStatus(t), isToday = dayKey(t) === today(), ended = st === 'clean' && !isToday;
    return <View key={i} style={{ alignItems: 'center', gap: 5 }}>
      <View style={[{ width: 34, height: 34, borderRadius: 99, borderWidth: 1.5, borderColor: 'transparent', backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
        ended && { backgroundColor: C.violet }, st === 'relapse' && { backgroundColor: 'rgba(232,65,47,.28)' }, st === 'none' && { opacity: .5 },
        st === 'future' && { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.22)' }, isToday && { borderColor: '#fff' }]}>
        {st === 'relapse' ? <Icon name="x" size={14} color={C.pink} /> : ended ? <Icon name="check" size={14} /> : null}
      </View>
      <T w={600} size={12} color={isToday ? '#fff' : C.muted}>{l}</T>
    </View>;
  })}</Row>;
}
function Clock() {
  useNow();
  const [big, small] = timerParts(elapsed());
  return <>
    <T round w={800} size={56} style={{ letterSpacing: -1.5 }}>{big}</T>
    <View style={{ marginTop: 6, paddingVertical: 6, paddingHorizontal: 16, borderRadius: 99, backgroundColor: C.card2 }}><T mono>{small}</T></View>
  </>;
}
export function Moods({ picked, onPick }) {
  return <Row between style={{ gap: 8 }}>{MOOD_FACES.map((f, i) => {
    const on = picked === i + 1;
    return <Tap key={f} on={on} label={MOOD_NAMES[i]} onPress={() => { buzz(); onPick(i + 1); }} style={[{ flex: 1, height: 50, borderRadius: 14, backgroundColor: C.card2, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
      on && { borderColor: C.violet2, backgroundColor: 'rgba(123,69,238,.3)' }, picked && !on && { opacity: .5 }]}><T size={24} lh={1.3}>{f}</T></Tap>;
  })}</Row>;
}
function Checklist() {
  const a = useApp(), td = todos(), items = todoItems(), doneN = items.filter(i => td[i.id]).length;
  const act = { pledge: openPledge, lesson: i => i.lesson && open(Lesson, { lesson: i.lesson }), journal: () => open(Journal) };
  return <Card>
    <Row between><T round w={800} size={17}>Today’s checklist</T>
      {doneN === items.length ? <Row style={{ gap: 5 }}><Icon name="check" size={14} color={C.green} /><T w={700} size={13} color={C.green}>All done</T></Row> : <Muted size={13}>{doneN}/{items.length} done</Muted>}</Row>
    {items.map(i => {
      const done = !!td[i.id], opens = act[i.id] && !done;
      const row = <Row style={{ gap: 11, paddingVertical: 8 }}><Tick on={done} />
        <View style={{ flex: 1 }}><T color={done ? C.muted : '#fff'} style={done && { textDecorationLine: 'line-through' }}>{i.label}</T>{i.sub && !done ? <Muted size={13}>{i.sub}</Muted> : null}</View>
        {opens ? <Icon name="chev" size={16} color={C.muted} /> : null}</Row>;
      if (i.id === 'checkin') return <View key={i.id} style={{ gap: 6 }}>{row}<Moods picked={a.S.checkins[today()]} onPick={v => { a.S.checkins[today()] = v; markTodo('checkin'); toast('Check-in saved'); }} /></View>;
      return opens ? <Tap key={i.id} onPress={() => act[i.id](i)}>{row}</Tap> : <View key={i.id}>{row}</View>;
    })}
  </Card>;
}
function Home() {
  const a = useApp();
  const orb = currentOrb(), next = nextOrb(), pledged = !!a.S.pledges[today()], done = challengeDone();
  const Act = ({ icon, label, onPress, on }) => <Tap onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
    <View style={[{ width: 56, height: 56, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card2, borderWidth: 1, borderColor: C.line }, on && { backgroundColor: 'rgba(61,220,151,.14)', borderColor: 'rgba(61,220,151,.5)' }]}><Icon name={icon} size={22} color={on ? C.green : '#fff'} /></View>
    <T w={600} size={13} color={C.soft}>{label}</T></Tap>;
  return <Screen bottom={96}>
    <View style={{ minHeight: 44, marginBottom: 8, justifyContent: 'center', alignItems: 'flex-start' }}><Logo /></View>
    <Week />
    <View style={{ alignItems: 'center', paddingTop: 24, paddingBottom: 6 }}>
      <Tap onPress={() => open(Orbs)} label={`Your orb: ${orb.name}. See all orbs`} style={{ marginBottom: 18 }}><Ring pct={rewirePct()} size={214} stroke={6}><Orb key={orb.id} orb={orb} size={178} /></Ring></Tap>
      <T round w={700} size={16} color="rgba(255,255,255,.8)">You’ve been free for</T>
      <Clock />
    </View>
    <Row style={{ marginTop: 18, alignItems: 'flex-start' }}>
      <Act icon={pledged ? 'check' : 'hand'} label={pledged ? 'Pledged' : 'Pledge'} on={pledged} onPress={openPledge} />
      <Act icon="leaf" label="Breathe" onPress={() => open(Breathe, { ex: EXERCISES[0] })} />
      <Act icon="pen" label="Journal" onPress={() => open(Journal)} />
    </Row>
    <Tap onPress={() => open(RelapseSheet, {}, 'sheet')} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 7, height: 40, marginTop: 18, marginBottom: 8, paddingHorizontal: 18, borderRadius: 99, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line }}><Icon name="reset" size={16} color={C.pink} /><T w={600} size={14} color={C.soft}>I relapsed</T></Tap>
    <Checklist />
    <Card onPress={() => go('challenge')}>
      <Row between><T round w={800} size={17}>30-day challenge</T><T w={700} color={C.violet2}>{done ? 'Complete' : `Day ${challengeDay()} of ${GOAL_DAYS}`}</T></Row>
      <Bar pct={rewirePct()} />
      <Row between><Muted size={13}>{done ? '30 days free. You did it.' : `${currentStage()[2]} · free by ${fmtDate(quitDate(), { month: 'short', day: 'numeric' })}`}</Muted><Icon name="chev" size={16} color={C.muted} /></Row>
    </Card>
    {next ? <Card onPress={() => open(Orbs)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Orb orb={next} size={44} still />
      <View style={{ flex: 1, gap: 8 }}><Row between><T round w={800} size={16} style={{ flexShrink: 1 }}>Next orb: {next.name}</T><Muted size={13}>{timeToGo(next.days * DAY - elapsed())} to go</Muted></Row>
        <Bar thin pct={orbProgress(elapsed(), currentOrb().days, next.days) * 100} /></View>
    </Card> : null}
  </Screen>;
}
export const PanicButton = () => <Tap onPress={() => { buzz('heavy'); open(Panic); }} style={{ position: 'absolute', left: PAD, right: PAD, bottom: 10, height: 54, borderRadius: 99, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(48,9,7,.96)', borderWidth: 2, borderColor: C.red, boxShadow: `0 0 26px -4px ${C.red}` }}>
  <Icon name="alert" color="#ff6a57" /><T round w={800} size={17} color="#ff6a57">Panic Button</T></Tap>;

/* ---------- challenge ---------- */
/* The path: 30 numbered stops in rows of six, each row running the other way to the one above. */
function Trail() {
  const { width } = useWindowDimensions(), W = Math.min(460, width - PAD * 2 - 34), k = W / 360, d = streakDays(), now = challengeDone() ? 0 : challengeDay(), R = 19;
  const pos = i => { const r = Math.floor(i / 6), j = i % 6; return [34 + (r % 2 ? 5 - j : j) * 58.4, 34 + r * 64]; };
  const miles = STAGES.map(s => s[1]);
  return <View style={{ width: W, height: 324 * k, alignSelf: 'center' }}>
    <Svg width={W} height={324 * k} viewBox="0 0 360 324" style={{ position: 'absolute' }}>{Array.from({ length: GOAL_DAYS - 1 }, (_, i) => {
      const [x, y] = pos(i), [x2, y2] = pos(i + 1), dx = Math.sign(Math.round(x2 - x)) * R, dy = Math.sign(y2 - y) * R;
      return <Line key={i} x1={x + dx} y1={y + dy} x2={x2 - dx} y2={y2 - dy} stroke={d > i ? C.violet : 'rgba(255,255,255,.16)'} strokeWidth={3} strokeLinecap="round" />;
    })}</Svg>
    {Array.from({ length: GOAL_DAYS }, (_, i) => {
      const n = i + 1, [x, y] = pos(i), done = d >= n, here = n === now, mile = miles.includes(n), size = 38 * k;
      const st = { position: 'absolute', left: x * k - size / 2, top: y * k - size / 2, width: size, height: size, borderRadius: 99, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
        borderColor: here ? '#fff' : mile ? C.violet2 : done ? C.violet : 'rgba(255,255,255,.16)', backgroundColor: here ? '#fff' : done ? C.violet : 'transparent' };
      const num = <T w={600} size={14 * k} color={here ? '#14121c' : done ? '#fff' : mile ? C.violet2 : C.muted}>{n}</T>;
      return done || here ? <Tap key={n} hitSlop={4} label={`Day ${n}${done ? ', done' : ', today'}. Read this day’s note`} onPress={() => open(DaySheet, { n }, 'sheet')} style={st}>{num}</Tap>
        : <View key={n} accessible accessibilityLabel={`Day ${n}, locked`} style={st}>{num}</View>;
    })}
  </View>;
}
const Key = ({ color, fill, children }) => <Row style={{ gap: 6 }}><View style={{ width: 11, height: 11, borderRadius: 99, borderWidth: 1.5, borderColor: color, backgroundColor: fill || 'transparent' }} /><Muted size={13}>{children}</Muted></Row>;
/* Seven across, Monday first. */
const Grid = ({ children }) => {
  const cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <T key={'h' + i} w={600} size={11} color={C.muted}>{l}</T>).concat(children), rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7).concat(Array(Math.max(0, 7 - (cells.length - i))).fill(null)));
  return <View style={{ gap: 6 }}>{rows.map((r, i) => <Row key={i} style={{ gap: 6 }}>{r.map((c, j) => <View key={j} style={{ flex: 1, alignItems: 'center' }}>{c}</View>)}</Row>)}</View>;
};
const Cell = ({ bg, today: t, dashed, color = '#fff', children, size = 12, label }) => <View accessible accessibilityLabel={label} style={{ width: 36, height: 36, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: t ? 2 : dashed ? 1.5 : 0, borderStyle: dashed && !t ? 'dashed' : 'solid', borderColor: t ? '#fff' : 'rgba(255,255,255,.14)' }}><T w={600} size={size} color={color}>{children}</T></View>;
function MonthCard() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
  const BG = { clean: 'rgba(123,69,238,.55)', relapse: 'rgba(232,65,47,.7)' };
  return <Card><Row between><T round w={800} size={17}>{now.toLocaleDateString(undefined, { month: 'long' })}</T><Row style={{ gap: 12 }}><Key color={BG.clean} fill={BG.clean}>Clean</Key><Key color={BG.relapse} fill={BG.relapse}>Relapse</Key></Row></Row>
    <Grid>{[...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => { const t = new Date(y, m, i + 1, 12).getTime(), st = dayStatus(t); return <Cell key={i} label={`${i + 1}: ${st}`} bg={BG[st] || 'rgba(255,255,255,.04)'} color={BG[st] ? '#fff' : 'rgba(255,255,255,.3)'} today={dayKey(t) === today()}>{i + 1}</Cell>; })]}</Grid></Card>;
}
function MoodCard() {
  const { S } = useApp(), now = new Date(), dow = (now.getDay() + 6) % 7, start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow - 7, 12).getTime();
  const list = Array.from({ length: 14 }, (_, i) => ({ t: start + i * DAY, v: S.checkins[dayKey(start + i * DAY)] })), week = list.slice(7).map(x => x.v).filter(Boolean), top = commonMood(week);
  return <Card><Row between><T round w={800} size={17}>Mood</T><Muted size={13}>Last 2 weeks</Muted></Row>
    <Grid>{list.map(({ t, v }, i) => { const future = dayKey(t) > today(); return <Cell key={i} label={`${fmtDate(t)}: ${v ? MOOD_NAMES[v - 1] : 'no check-in'}`} size={v ? 20 : 12} dashed={future} today={dayKey(t) === today()} bg={v ? 'rgba(123,69,238,.2)' : future ? 'transparent' : 'rgba(255,255,255,.04)'} color={v ? '#fff' : 'rgba(255,255,255,.4)'}>{v ? MOOD_FACES[v - 1] : new Date(t).getDate()}</Cell>; })}</Grid>
    {top ? <T round w={700}>This week: {week.length > 1 ? 'mostly ' : ''}{MOOD_FACES[top - 1]} {MOOD_NAMES[top - 1].toLowerCase()}</T> : <Muted>{list.some(x => x.v) ? 'No check-ins yet this week.' : 'Pick a face on Home each day and it shows up here.'}</Muted>}</Card>;
}
function UrgeCard() {
  const { S } = useApp(), list = Array.from({ length: 14 }, (_, i) => { const t = Date.now() - (13 - i) * DAY; return [S.urges[dayKey(t)] || 0, i % 2 ? new Date(t).getDate() : '']; }), max = Math.max(1, ...list.map(x => x[0])), bw = 320 / 14;
  return <Card><Row between><T round w={800} size={17}>Urges</T><Muted size={13}>Last 14 days</Muted></Row>
    {list.some(x => x[0]) ? <View style={{ aspectRatio: 320 / 138 }}><Svg width="100%" height="100%" viewBox="0 0 320 138">{list.map(([v, l], i) => { const h = Math.max(3, v / max * 120); return <React.Fragment key={i}><Rect x={i * bw + bw * .2} y={120 - h} width={bw * .6} height={h} rx={Math.min(5, h / 2)} fill={C.violet} opacity={v ? .55 + .45 * v / max : .25} />{l ? <SvgText x={i * bw + bw / 2} y={134} textAnchor="middle" fontSize={10} fontFamily="Geist-400" fill="rgba(255,255,255,.5)">{l}</SvgText> : null}</React.Fragment>; })}</Svg></View>
      : <Muted>No urges logged in the last two weeks.</Muted>}</Card>;
}
function Challenge() {
  const { S } = useApp(), d = streakDays(), done = challengeDone(), next = nextOrb(), trig = {};
  S.relapses.forEach(r => { const t = TRIGGER_RENAMED[r.trigger] || r.trigger; trig[t] = (trig[t] || 0) + 1; });
  const list = Object.entries(trig).sort((a, b) => b[1] - a[1]), max = list.length ? list[0][1] : 1, later = next ? ORBS.filter(o => o.days > next.days) : [];
  return <Screen>
    <Title right={<IconBtn name="trophy" label="Your orbs" onPress={() => open(Orbs)} />}>30-day challenge</Title>
    <Card style={{ marginTop: 0, gap: 14 }}>
      {done ? <View style={{ alignItems: 'center', gap: 14, paddingTop: 20 }}><Orb orb={ORBS.find(o => o.days === GOAL_DAYS)} size={96} /><T round w={800} size={38}>You did it.</T><Muted center>{GOAL_DAYS} days free. The challenge is complete, and you’re on day {d + 1}.</Muted></View>
        : <><Row style={{ alignItems: 'baseline' }}><T round w={800} size={46} style={{ letterSpacing: -1 }}>Day {challengeDay()}</T><T round w={700} size={20} color={C.muted}>of {GOAL_DAYS}</T></Row>
          <Bar pct={rewirePct()} /><T color={C.soft}>{DAY_NOTES[challengeDay() - 1]}</T><Muted size={13}>Free by <T w={700} size={13} color={C.muted}>{fmtDate(quitDate(), { month: 'short', day: 'numeric' })}</T>. A relapse restarts the count.</Muted></>}
      <Trail />
      <Row style={{ justifyContent: 'center', gap: 16 }}><Key color={C.violet} fill={C.violet}>Done</Key><Key color="#fff" fill="#fff">Today</Key><Key color={C.violet2}>Milestone</Key></Row>
    </Card>
    {done && next ? <Card><Row between><T round w={800} size={17}>Next: {next.days} days</T><Muted size={13}>{days(next.days - d)} to go</Muted></Row><Bar pct={(d - currentOrb().days) / (next.days - currentOrb().days) * 100} />
      <Row><Orb orb={next} size={40} still /><Muted size={13} style={{ flex: 1 }}>Reach day {next.days} to unlock {next.name}.{later.length ? ` After that: ${later.map(o => `${o.name} at ${o.days}`).join(', ')}.` : ''}</Muted></Row></Card> : null}
    {done && !next ? <Card><T round w={800} size={17}>Every orb unlocked</T><Muted size={13}>There’s no next milestone. Every day from here is yours.</Muted></Card> : null}
    <Row style={{ alignItems: 'stretch' }}>{[[cleanDays(), 'Clean days'], [bestDays(), 'Best streak'], [Object.keys(S.pledges).length, 'Pledges made']].map(([n, l]) => <Card key={l} style={{ flex: 1, padding: 14, gap: 2 }}><T round w={800} size={28}>{n}</T><Muted size={13}>{l}</Muted></Card>)}</Row>
    <Tap onPress={openUnwrapped} style={{ marginTop: 12 }}><LinearGradient colors={['#5a35ae', '#33218a', '#2b4a78']} start={{ x: 0, y: 0 }} end={{ x: 1, y: .6 }} style={{ borderRadius: 20, borderWidth: 1, borderColor: 'rgba(167,132,255,.55)', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1 }}><T round w={800} size={24}>Your Unwrapped</T><T size={13} color="rgba(255,255,255,.8)">{bestDays() >= GOAL_DAYS ? 'What it cost you, and what you’ve taken back.' : `What it cost you. The full story unlocks on day ${GOAL_DAYS}.`}</T></View><Icon name="spark" size={30} /></LinearGradient></Tap>
    <MonthCard />
    <Card><T round w={800} size={17}>What trips you up</T>{list.length ? list.map(([n, c]) => <View key={n} style={{ gap: 6 }}><Row between><T>{n}</T><Muted size={13}>{c}×</Muted></Row><Bar thin pct={c / max * 100} color={C.red} /></View>) : <Muted>No relapses logged. If one happens, what set it off shows up here.</Muted>}</Card>
    <UrgeCard /><MoodCard />
  </Screen>;
}

/* ---------- library ---------- */
const HUES = { calm: 172, box: 262, surf: 212 };
function Library() {
  const { S } = useApp(), next = LESSONS.find(l => !S.lessonsDone.includes(l.id)) || LESSONS[0], tag = { textTransform: 'uppercase', letterSpacing: .4 };
  const start = l => open(Lesson, { lesson: l }), read = l => S.lessonsDone.includes(l.id);
  return <Screen>
    <Title>Library</Title>
    <Sect style={{ marginTop: 4 }}>Breathe</Sect>
    <Row style={{ alignItems: 'stretch' }}>{EXERCISES.map(x => { const h = HUES[x.id]; return <Tap key={x.id} label={`${x.name}, ${x.sub}`} onPress={() => open(Breathe, { ex: x })} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 18, paddingHorizontal: 6, borderRadius: 18, borderWidth: 1, borderColor: hsl(h, 50, 38), backgroundColor: hsl(h, 48, 15) }}>
      <Svg width={64} height={64}><Circle cx={32} cy={32} r={20} fill="none" stroke={hsl(h, 60, 60)} strokeOpacity={.35} /><Circle cx={32} cy={32} r={14} fill="none" stroke={hsl(h, 60, 60)} strokeOpacity={.6} /><Circle cx={32} cy={32} r={8.5} fill={hsl(h, 60, 62)} /></Svg>
      <T round w={800} size={15} center lh={1.2}>{x.name.replace(' ', '\n')}</T><T w={700} size={12} color={hsl(h, 80, 80)} style={tag}>{Math.round(x.total / 30) / 2} min</T></Tap>; })}</Row>
    <Row between style={{ marginTop: 26, marginBottom: 10 }}><Sect style={{ marginTop: 0, marginBottom: 0 }}>Lessons</Sect><Row><Bar thin color={C.violet2} pct={S.lessonsDone.length / LESSONS.length * 100} style={{ width: 84 }} /><Muted size={13}>{S.lessonsDone.length} of {LESSONS.length} read</Muted></Row></Row>
    <Tap onPress={() => start(next)} style={{ borderRadius: 20, padding: 18, backgroundColor: hsl(next.hue, 55, 32), gap: 12 }}>
      <Row between style={{ alignItems: 'flex-start' }}><View style={{ flex: 1, gap: 4 }}><T w={700} size={12} color="rgba(255,255,255,.85)" style={tag}>{read(next) ? 'Read again' : 'Up next'} · {next.cat} · {next.min} min</T><T round w={800} size={22}>{next.title}</T></View>
        <View style={{ width: 56, height: 56, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.22)' }}><Icon name={LESSON_ICONS[next.cat]} size={30} /></View></Row>
      <Row style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 99, height: 42, paddingHorizontal: 18, gap: 8 }}><Icon name="play" size={15} color="#111" /><T round w={800} color="#111">Start lesson</T></Row>
    </Tap>
    {LESSONS.map(l => <Card key={l.id} onPress={() => start(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 15, padding: 14 }}>
      <View style={{ width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: hsl(l.hue, 58, 45) }}><Icon name={LESSON_ICONS[l.cat]} size={28} /></View>
      <View style={{ flex: 1, gap: 2 }}><T w={700} size={12} color={C.muted} style={tag}>{l.cat} · {read(l) ? 'Read' : `${l.min} min`}</T><T round w={800} size={16.5} color={read(l) ? 'rgba(255,255,255,.7)' : '#fff'} lh={1.25}>{l.title}</T></View>
      <View style={{ width: 28, height: 28, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: read(l) ? C.green : C.card2 }}><Icon name={read(l) ? 'check' : 'chev'} size={read(l) ? 14 : 16} color={read(l) ? '#05130c' : '#fff'} /></View></Card>)}
    <Sect>Sounds</Sect>
    <View style={{ gap: 10 }}>{SOUNDS.map(x => { const on = playing() === x.id; return <Tap key={x.id} on={on} onPress={() => { toggleSound(x.id); bump(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 99, backgroundColor: C.card, borderWidth: 1, borderColor: on ? C.cyan : C.line }}>
      <View style={{ width: 46, height: 46, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.cyan : C.card2 }}><Icon name={on ? 'pause' : 'play'} color={on ? '#04222a' : '#fff'} /></View>
      <View style={{ flex: 1 }}><T w={600}>{x.name}</T><Muted size={13}>{on ? 'Playing. Tap to stop' : x.sub}</Muted></View></Tap>; })}</View>
  </Screen>;
}

/* ---------- profile ---------- */
function Profile() {
  const { S, ME } = useApp(), d = streakDays(), m = membershipInfo(ME && ME.member), sheet = (Comp, props) => () => open(Comp, props, 'sheet');
  const page = path => () => WebBrowser.openBrowserAsync(SITE + path).catch(() => toast('Couldn’t open the page'));
  return <Screen>
    <Title>Profile</Title>
    <Row style={{ gap: 14 }}><Avatar name={S.name} /><View style={{ flex: 1 }}><T round w={800} size={21} numberOfLines={1}>{S.name || (ME && ME.username)}</T><Muted>{d} day streak · Free since {fmtDate(S.startAt)}</Muted></View></Row>
    <Sect>My why</Sect>
    <Card style={{ marginTop: 0 }} onPress={S.reasons ? sheet(ReasonsSheet) : sheet(DetailsSheet)}>{S.reasons ? <T round w={700} size={16.5}>{S.reasons}</T> : <Muted>Tap to write down why you’re quitting. You’ll see it in the hard moments.</Muted>}</Card>
    <Row between style={{ marginTop: 22, marginBottom: 6 }}><Sect style={{ marginTop: 0, marginBottom: 0 }}>Your orbs  <T w={600} size={13}>{ORBS.filter(o => d >= o.days).length} of {ORBS.length}</T></Sect><Link onPress={() => open(Orbs)}>See all</Link></Row>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ paddingHorizontal: PAD - 6 }}>{ORBS.map(o => <OrbCell key={o.id} orb={o} size={62} have={d >= o.days} onPress={() => open(Orbs)} />)}</ScrollView>
    <Sect>Account</Sect>
    <Group>
      <Item title="Your details" sub={[S.name, S.age].filter(Boolean).join(', ')} onPress={sheet(DetailsSheet)} />
      <Item title="Username" sub={ME ? ME.username : ''} onPress={sheet(UsernameSheet)} />
      <Item title="Signed in" sub={`${ME ? ME.email : ''} · only you can see this`} />
      {m ? <Item title="Membership" sub={`${m.name} · ${m.kind === 'life' ? 'Yours for good' : `${m.kind === 'ends' ? 'Ends' : 'Renews'} ${fmtDate(m.until)}`}`} onPress={m.kind === 'life' ? undefined : sheet(MembershipSheet)} /> : null}
      <Item title="Retake the quiz" sub="Update your goals and plan" onPress={() => startOnboarding()} />
      <Item title="Sign out" onPress={signOut} />
    </Group>
    <Sect>About</Sect>
    <Group>
      <Item title="Privacy" onPress={page('/privacy')} />
      <Item title="Terms" onPress={page('/terms')} />
      {CONTACT_EMAIL ? <Item title="Contact" sub={CONTACT_EMAIL} onPress={() => Linking.openURL('mailto:' + CONTACT_EMAIL).catch(() => toast('No mail app on this phone'))} /> : null}
      <Item danger title="Delete my account" sub="Removes your account and everything in it" right="x" onPress={sheet(DeleteSheet)} />
    </Group>
    <Muted size={13} center style={{ marginTop: 22 }}>Untempted is a self-help tool, not medical advice.</Muted>
  </Screen>;
}
export function OrbCell({ orb, size, have, onPress, style }) {
  const body = <><Orb orb={orb} size={size} still locked={!have} /><T w={600} size={13.5} color={have ? '#fff' : C.muted} style={{ marginTop: 8 }}>{orb.name}</T><Muted size={12}>{orb.days ? days(orb.days) : 'Start'}</Muted></>;
  const st = [{ alignItems: 'center', paddingVertical: 12, minWidth: 88 }, style];
  return onPress ? <Tap onPress={onPress} label={`${orb.name}${have ? '' : ', locked'}`} style={st}>{body}</Tap> : <View style={st}>{body}</View>;
}

export const TABS = [['home', 'Home', 'home', Home], ['challenge', 'Challenge', 'target', Challenge], ['library', 'Library', 'book', Library], ['profile', 'Profile', 'user', Profile]];
