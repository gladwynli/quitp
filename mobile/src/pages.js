/* Full-screen pages opened over the tabs: pledge, breathing, panic, journal, orbs, a lesson, and the new-orb moment. */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { createAudioPlayer } from 'expo-audio';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EXERCISES, GOAL_DAYS, ORBS, PANIC_LINES, lessonClip } from '../../quitp-app/js/data';
import { C, PAD, hsl } from './theme';
import { CLIPS } from './clips';
import { Bar, Btn, Card, Icon, IconBtn, Link, Logo, Muted, Orb, Row, T, Tap, u } from './ui';
import { app, buzz, close, currentOrb, days, fmtDate, markTodo, nextOrb, open, save, streakDays, toast, today, useApp } from './store';
import { audible, stopSound } from './sounds';
import { HabitSheet, JournalSheet, PanicSheet } from './sheets';
import { MOOD_FACES, OrbCell } from './tabs';
import { Unwrapped } from './unwrapped';

export function Frame({ children, style }) {
  const i = useSafeAreaInsets();
  return <View style={[{ flex: 1, paddingTop: i.top, paddingBottom: i.bottom }, style]}>{children}</View>;
}
const CloseX = ({ onPress }) => <Row style={{ justifyContent: 'flex-end', padding: 14 }}><IconBtn name="x" label="Close" onPress={onPress} /></Row>;
const Head = ({ title, right, onClose }) => <Row style={{ gap: 12, paddingHorizontal: PAD, paddingVertical: 10 }}><IconBtn name="back" label="Back" onPress={onClose} /><T round w={800} size={20} style={{ flex: 1 }} accessibilityRole="header">{title}</T>{right}</Row>;
const Body = p => <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: 28 }} {...p} />;

/* ---------- pledge ---------- */
export function Pledge({ onClose }) {
  const fill = useRef(new Animated.Value(0)).current, over = useRef(false);
  const finish = () => {
    if (over.current) return;
    over.current = true; buzz('success');
    app.S.pledges[today()] = true; markTodo('pledge'); onClose(); toast('Pledge made. See you tonight.');
  };
  const down = () => { buzz(); Animated.timing(fill, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => finished && finish()); };
  const up = () => { if (!over.current) Animated.timing(fill, { toValue: 0, duration: 250, useNativeDriver: false }).start(); };
  return <Frame><CloseX onPress={onClose} />
    <View style={[u.center, { paddingBottom: 60 }]}>
      <View style={{ width: 72, height: 72, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(123,69,238,.28)' }}><Icon name="hand" size={34} color={C.violet2} /></View>
      <T display size={36} center>Pledge for today</T>
      <Muted size={15} center>Not forever. Just the next 24 hours. Tonight you’ll check back in and see how it went.</Muted>
      <View style={u.quote}><T round w={600} size={17}>“Today I choose not to watch. Whatever the day brings, I’ll get to tonight clean.”</T></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hold to pledge" accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={finish} onPressIn={down} onPressOut={up}
        style={{ alignSelf: 'stretch', height: 62, borderRadius: 99, overflow: 'hidden', borderWidth: 1, borderColor: C.violet2, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.violet, width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        <T round w={800} size={17}>Hold to pledge</T>
      </Pressable>
      <Muted size={13}>Press and hold for two seconds</Muted>
    </View></Frame>;
}

/* ---------- breathing ---------- */
const INK = 'rgb(236,230,255)', ACircle = Animated.createAnimatedComponent(View);
/* A circle of pale light that fills and empties with the breath; two faint rings trail its edge. Loops until it is taken away. */
export function BreathStage({ ex }) {
  const { width, height } = useWindowDimensions(), size = Math.min(width * .86, height * .42, 380);
  const lungs = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const [say, setSay] = useState({ word: 'Ready', label: 'Get comfortable' });
  useEffect(() => {
    let i = 0, at = 0, timer;
    const phase = () => {
      const [label, secs, scale] = ex.phases[i++ % ex.phases.length], full = scale > 1 ? 1 : 0, hold = full === at;
      setSay({ word: hold ? 'Hold' : full ? 'In' : 'Out', label });
      if (!hold) buzz();
      lungs.forEach((v, n) => Animated.timing(v, { toValue: full, duration: secs * 1000, delay: n * 260, easing: Easing.inOut(Easing.sin), useNativeDriver: true }).start());
      at = full; timer = setTimeout(phase, secs * 1000);
    };
    timer = setTimeout(phase, 900);
    return () => { clearTimeout(timer); lungs.forEach(v => v.stopAnimation()); };
  }, [ex, lungs]);
  const d = size * .83, ring = (v, st) => <ACircle style={[{ position: 'absolute', width: d, height: d, borderRadius: d, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [.2 / .415, 1] }) }] }, st]} />;
  return <>
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size * .86, height: size * .86, borderRadius: size, borderWidth: 1, borderColor: 'rgba(236,230,255,.22)' }} />
      <ACircle style={{ position: 'absolute', width: d, height: d, transform: [{ scale: lungs[0].interpolate({ inputRange: [0, 1], outputRange: [.2 / .415, 1] }) }] }}>
        <Svg width={d} height={d}><Defs><RadialGradient id="breath" cx="50%" cy="50%" r="50%">{[[0, .03], [.6, .07], [.9, .16], [1, .3]].map(([o, a]) => <Stop key={o} offset={o} stopColor={INK} stopOpacity={a} />)}</RadialGradient></Defs><Circle cx={d / 2} cy={d / 2} r={d / 2} fill="url(#breath)" /></Svg></ACircle>
      {ring(lungs[2], { borderWidth: 1, borderColor: 'rgba(236,230,255,.18)' })}
      {ring(lungs[1], { borderWidth: 1, borderColor: 'rgba(236,230,255,.3)' })}
      {ring(lungs[0], { borderWidth: 2, borderColor: 'rgba(236,230,255,.95)', boxShadow: '0 0 26px 2px rgba(150,112,255,.8)' })}
      <T round w={800} size={24}>{say.word}</T>
    </View>
    <T round w={700} size={20} center accessibilityLiveRegion="polite">{say.label}</T>
  </>;
}
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
export function Breathe({ ex, onClose }) {
  const [left, setLeft] = useState(ex.total);
  useEffect(() => { const end = Date.now() + ex.total * 1000, t = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000); return () => clearInterval(t); }, [ex]);
  useEffect(() => { if (left === 0) { buzz('success'); onClose(); toast('Session complete. Nicely done.'); } }, [left === 0]);
  return <Frame><CloseX onPress={onClose} /><View style={[u.center, { paddingBottom: 50 }]}><Muted size={15}>{ex.name}</Muted><BreathStage ex={ex} />
    <View style={{ paddingVertical: 7, paddingHorizontal: 16, borderRadius: 99, backgroundColor: C.card2 }}><T mono>{clock(left)}</T></View></View></Frame>;
}

/* ---------- panic: the mirror, with the ways out underneath ---------- */
/* One short line at a time, in red, in a new order each time round, with the streak among them once there is one. */
function PanicLines() {
  const [line, setLine] = useState(''), v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = streakDays(), lines = d >= 1 ? [...PANIC_LINES, `${days(d)} clean. Don’t waste ${d === 1 ? 'it' : 'them'}.`] : PANIC_LINES.filter(l => !/streak/i.test(l));
    let queue = [], last = '', timer;
    const show = () => {
      if (!queue.length) { queue = lines.map(l => [Math.random(), l]).sort((a, b) => a[0] - b[0]).map(x => x[1]); if (queue[0] === last) queue.push(queue.shift()); }
      setLine(last = queue.shift());
      Animated.spring(v, { toValue: 1, speed: 28, bounciness: 9, useNativeDriver: true }).start();
      timer = setTimeout(() => { Animated.timing(v, { toValue: 0, duration: 350, useNativeDriver: true }).start(); timer = setTimeout(show, 450); }, 3200);
    };
    timer = setTimeout(show, 1200);
    return () => clearTimeout(timer);
  }, [v]);
  return <Animated.View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.22, 1] }) }] }}>
    <T display size={37} center color="#f5331f" style={{ textShadowColor: 'rgba(0,0,0,.85)', textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 } }}>{line}</T></Animated.View>;
}
export function Panic({ onClose }) {
  const [perm, ask] = useCameraPermissions(), [mirror, setMirror] = useState(true), [asked, setAsked] = useState(0), [minute, setMinute] = useState(false);
  useEffect(() => { app.S.urges[today()] = (app.S.urges[today()] || 0) + 1; save(); const t = setTimeout(() => setMinute(true), 60000); return () => clearTimeout(t); }, []);
  const noCamera = () => { setMirror(false); toast('Camera isn’t available here'); };
  /* Ask for the camera whenever the mirror is wanted. Until it's on, and if it's refused, the breathing is there instead. */
  useEffect(() => {
    if (!mirror || !perm || perm.granted) return;
    let here = true;
    ask().then(r => here && !r.granted && noCamera(), () => here && noCamera());
    return () => { here = false; };
  }, [mirror, asked, !!perm, perm && perm.granted]);
  const live = mirror && perm && perm.granted;
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    {live ? <><CameraView style={StyleSheet.absoluteFill} facing="front" mirror mute onMountError={noCamera} />
      <LinearGradient pointerEvents="none" colors={['rgba(5,5,10,.5)', 'transparent', 'transparent', 'rgba(5,5,10,.65)']} locations={[0, .26, .76, 1]} style={StyleSheet.absoluteFill} /></> : null}
    <Frame>
      <Row between style={{ padding: 16 }}><Logo size={20} /><IconBtn name="x" label="Close" onPress={onClose} /></Row>
      {live ? <PanicLines /> : null}
      <View style={[u.center, live && { justifyContent: 'flex-end' }]}>
        {live ? null : <BreathStage ex={EXERCISES[0]} />}
        {minute ? <T center color={C.soft} style={{ marginBottom: 10 }}>One minute down. Stay as long as you need.</T> : null}
      </View>
      <Row style={{ paddingHorizontal: PAD, paddingBottom: 20, gap: 8 }}>
        <Btn kind={live ? 'dark' : 'ghost'} size={15} icon={live ? 'leaf' : 'camera'} style={{ flex: 1, marginTop: 0, paddingHorizontal: 8 }} onPress={() => { setMirror(!live); if (!live) setAsked(asked + 1); }}>{live ? 'Breathe' : 'Look at yourself'}</Btn>
        <Btn kind="white" size={15} style={{ flex: 1, marginTop: 0, paddingHorizontal: 8 }} onPress={() => open(PanicSheet, {}, 'sheet')}>I need more help</Btn>
      </Row>
    </Frame>
  </View>;
}

/* ---------- journal ---------- */
export function Journal({ onClose }) {
  const { S } = useApp();
  return <Frame><Head title="Journal" onClose={onClose} right={<IconBtn solid name="plus" label="New entry" onPress={() => open(JournalSheet, {}, 'sheet')} />} />
    <Body>{S.journal.length ? S.journal.map(j => <Card key={j.id}><Row between><Muted size={13}>{fmtDate(j.at, { weekday: 'short', month: 'short', day: 'numeric' })}</Muted><T>{MOOD_FACES[j.mood - 1] || ''}</T></Row><T>{j.text}</T>
      <Link color={C.pink} style={{ alignSelf: 'flex-start' }} onPress={() => {
        const at = S.journal.indexOf(j);
        S.journal = S.journal.filter(x => x !== j); save();
        toast('Entry deleted', { action: ['Undo', () => { app.S.journal.splice(at, 0, j); save(); app.toast = null; }], ms: 5000 });
      }}>Delete</Link></Card>)
      : <Muted size={15} center style={{ paddingVertical: 40, paddingHorizontal: 20 }}>Nothing here yet. Writing down an urge is one of the fastest ways to shrink it.</Muted>}</Body></Frame>;
}

/* ---------- orbs ---------- */
export function Orbs({ onClose }) {
  useApp();
  const d = streakDays(), cur = currentOrb(), nx = nextOrb(), { width } = useWindowDimensions(), w = (width - PAD * 2 - 12) / 3;
  return <Frame><Head title="Orbs" onClose={onClose} /><Body>
    <View style={{ alignItems: 'center', gap: 12, paddingTop: 50, paddingBottom: 26 }}><Orb orb={cur} size={150} /><T display size={36} style={{ marginTop: 18 }}>{cur.name}</T>
      <Muted size={15}>{nx ? `${nx.days - d} more ${nx.days - d === 1 ? 'day' : 'days'} to reach ${nx.name}` : 'You hold every orb.'}</Muted>
      {nx ? <Bar pct={(d - cur.days) / (nx.days - cur.days) * 100} style={{ width: '70%' }} /> : null}</View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{ORBS.map(o => <OrbCell key={o.id} orb={o} size={72} have={d >= o.days} style={{ width: w, paddingVertical: 18, borderRadius: 18, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(255,255,255,.055)', overflow: 'hidden' }} />)}</View>
  </Body></Frame>;
}

/* ---------- a new orb ---------- */
export function Celebrate({ orb, onClose }) {
  const whole = orb.days === GOAL_DAYS, nx = ORBS.find(o => o.days > orb.days), pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { buzz('success'); Animated.spring(pop, { toValue: 1, speed: 5, bounciness: 12, useNativeDriver: true }).start(); }, [pop]);
  return <View style={{ flex: 1 }}><LinearGradient colors={[orb.c[2], C.bg]} locations={[0, .75]} style={[StyleSheet.absoluteFill, { opacity: .8 }]} /><Frame>
    <View style={u.center}><Animated.View style={{ marginBottom: 40, transform: [{ scale: pop }] }}><Orb orb={orb} size={190} /></Animated.View>
      <T w={700} size={13} color={orb.c[0]} style={{ textTransform: 'uppercase', letterSpacing: 1.6 }}>{whole ? 'Challenge complete' : 'New orb'}</T>
      <T display size={56} center>{whole ? `${GOAL_DAYS} days.` : orb.name}</T>
      <T round w={600} size={18} center color={C.soft}>{whole ? 'You did it.' : `You reached ${days(orb.days)}.`} {orb.name} is yours.</T>
      {nx ? <Muted center>Next is {nx.name}, at {nx.days} days.</Muted> : null}</View>
    <View style={{ padding: 22 }}>{whole ? <Btn kind="white" onPress={() => { onClose(); openUnwrapped(); }}>See your Unwrapped</Btn> : null}<Btn kind={whole ? 'ghost' : 'white'} onPress={onClose}>Keep going</Btn></View>
  </Frame></View>;
}

/* ---------- a lesson, one card at a time ---------- */
/* Tap the card (or Next) to go on, its left edge to go back. One card asks a question first and shows the answer on the next tap.
   Listen plays each card's recorded clip and turns the cards as it goes. */
export function Lesson({ lesson: l, onClose }) {
  const [{ at, told, dir }, setPos] = useState({ at: 0, told: false, dir: 1 }), [on, setOn] = useState(false);
  const { S } = useApp(), { width } = useWindowDimensions(), slide = useRef(new Animated.Value(1)).current, sound = useRef(null), scroll = useRef(null);
  const c = l.cards[at], n = l.cards.length + 1, asking = !!(c && c.ask && !told), done = S.lessonsDone.includes(l.id), hue = hsl(l.hue, 90, 76);
  const step = way => setPos(p => {
    const card = l.cards[p.at];
    if (card && card.ask && p.told !== way > 0) return { ...p, told: way > 0, dir: way };
    const to = p.at + way;
    if (to < 0 || to > l.cards.length) return p;
    return { at: to, told: way < 0, dir: way };                         // going back onto the question card shows its answer first
  });
  useEffect(() => { slide.setValue(0); Animated.timing(slide, { toValue: 1, duration: 260, easing: Easing.out(Easing.ease), useNativeDriver: true }).start(); if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false }); }, [at, told]);

  const { name } = lessonClip(l, at, told);
  const hush = () => { const s = sound.current; if (s) { sound.current = null; clearTimeout(s.timer); s.sub.remove(); s.player.remove(); } };
  useEffect(() => {
    const s = sound.current;
    if (!on) { if (s) { clearTimeout(s.timer); s.player.pause(); } return; }
    if (s && s.name === name && !s.over) { s.player.play(); return; }     // was paused part-way: carry on from there
    hush();
    try {
      stopSound(); audible();
      const player = createAudioPlayer(CLIPS[name]), mine = { name, player, over: false };
      mine.sub = player.addListener('playbackStatusUpdate', st => {
        if (!st.didJustFinish || mine.over) return;
        mine.over = true;
        mine.timer = setTimeout(() => (at < l.cards.length ? step(1) : setOn(false)), 450);
      });
      sound.current = mine; player.play();
    } catch (e) { setOn(false); toast('Couldn’t play this lesson'); }
  }, [on, name]);
  useEffect(() => hush, []);

  const finish = () => { if (!done) S.lessonsDone.push(l.id); markTodo('lesson'); buzz('success'); onClose(); toast('Lesson complete'); };
  const H = p => <T round w={800} size={29} lh={1.16} style={{ letterSpacing: -.4 }} {...p} />, P = p => <T size={18} lh={1.55} color={C.soft} {...p} />;
  return <Frame>
    <Row style={{ gap: 14, paddingHorizontal: PAD, paddingVertical: 10 }}><IconBtn name="x" label="Close lesson" onPress={onClose} />
      <Row accessible accessibilityLabel={`Card ${at + 1} of ${n}`} style={{ flex: 1, justifyContent: 'center', gap: 6 }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ width: i === at ? 22 : 7, height: 7, borderRadius: 99, backgroundColor: i === at ? hue : i < at ? C.muted : 'rgba(255,255,255,.2)' }} />)}</Row>
      <Tap on={on} onPress={() => setOn(!on)} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingHorizontal: 13, borderRadius: 99, backgroundColor: on ? '#fff' : C.card2 }}><Icon name={on ? 'pause' : 'sound'} size={18} color={on ? '#111' : '#fff'} /><T w={700} size={14} color={on ? '#111' : '#fff'}>{on ? 'Pause' : 'Listen'}</T></Tap></Row>
    <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
      <Pressable accessible={false} onPress={e => step(e.nativeEvent.pageX < width * .28 ? -1 : 1)} style={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: PAD + 4, paddingVertical: 14 }}>
        <Animated.View style={{ gap: 16, opacity: slide, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [22 * dir, 0] }) }] }}>
          {!c ? <><T w={700} size={14} color={hue}>Do this</T><H>{l.todo}</H><View style={{ gap: 4, marginTop: 10, paddingTop: 16, borderTopWidth: 1, borderColor: C.line }}><T w={700} size={11} color={C.muted}>SOURCES</T>{l.src.map(x => <Muted key={x} size={13}>{x}</Muted>)}</View></>
            : asking ? <><P>{c.setup}</P><H>{c.ask}</H></>
              : <>{c.ask ? <Muted size={15.5}>{c.ask}</Muted> : at ? null : <T w={700} size={14} color={hue}>{l.title}</T>}<H>{c.h}</H><P>{c.p}</P></>}
        </Animated.View>
      </Pressable>
    </ScrollView>
    <Row style={{ paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 18 }}>
      {at || told ? <IconBtn name="back" label="Previous card" onPress={() => step(-1)} style={{ width: 54, height: 54 }} /> : null}
      <Btn kind={c ? 'violet' : done ? 'ghost' : 'violet'} style={{ flex: 1, marginTop: 0 }} onPress={c ? () => step(1) : finish}>{c ? 'Next' : done ? 'Done' : 'Finish lesson'}</Btn>
    </Row>
  </Frame>;
}

/* ---------- Unwrapped ---------- */
/* Accounts made before the quiz saved these answers are asked once. */
export const openUnwrapped = () => (app.S.habit ? open(Unwrapped) : open(HabitSheet, { then: () => open(Unwrapped) }, 'sheet'));
