/* Onboarding: welcome → quiz → about you → [sign up, for someone signed out] → score → symptoms → how it works → what you get
   → goals → signature → plan. Same steps and words as quitp-app/js/onboarding.js. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, PanResponder, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BENEFITS, DAY, EDU, GOALS, GOAL_DAYS, ORBS, QUIZ, SYMPTOMS } from '../../quitp-app/js/data';
import { SCORE_BANDS, quizScore, scoreBand } from '../../quitp-app/js/logic';
import { validPlan } from '../../quitp-app/js/sync';
import { C, PAD, alpha } from './theme';
import { Bar, Btn, Field, Icon, IconBtn, Item, Link, Logo, Muted, Orb, Ring, Row, Sect, T, Tap, Tick } from './ui';
import { app, askSignUp, buzz, finishOnboarding, fmtDate, leaveOnboarding, quitDate, showSignIn, toast, useApp } from './store';

const STEPS = ['welcome', ...QUIZ.map((_, i) => ({ quiz: i })), 'about', 'calc', 'result', 'symptoms', ...EDU.map((_, i) => ({ edu: i })), ...BENEFITS.map((_, i) => ({ benefit: i })), 'goals', 'sign', 'plan'];
const at = id => STEPS.indexOf(id);
const QUESTIONS = QUIZ.filter(q => !q.source).length;
const SCORE_LINES = {
  light: 'Your answers point to a light pull. A habit is easiest to stop before it grows.',
  moderate: 'Your answers point to a moderate pull: a real habit, though not one that runs your days.',
  strong: 'Your answers point to a strong pull. That’s common, and it’s what this plan is for.',
};
const Q = p => <T round w={800} size={27} lh={1.2} accessibilityRole="header" style={{ marginTop: 6, marginBottom: 16 }} {...p} />;
const Lead = p => <T round w={600} size={18} center color={C.soft} {...p} />;
const Mid = ({ children }) => <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>{children}</View>;
const toggle = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

function Calc({ onDone }) {
  const [p, set] = useState(0), done = useRef(false);
  useEffect(() => {
    if (p < 100) { const t = setTimeout(() => set(Math.min(100, p + 5 + Math.random() * 8)), 100); return () => clearTimeout(t); }
    const t = setTimeout(() => { if (!done.current) { done.current = true; buzz('success'); onDone(); } }, 450); return () => clearTimeout(t);
  }, [p]);
  return <Mid><Ring pct={p} size={180} stroke={12}><T round w={800} size={40}>{Math.round(p)}%</T></Ring><T display size={36}>Calculating</T><Muted size={15}>{p < 55 ? 'Adding up your answers' : 'Working out your score'}</Muted></Mid>;
}
function Signature({ paths, setPaths }) {
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: e => { const { locationX: x, locationY: y } = e.nativeEvent; setPaths(ps => [...ps, `M${x.toFixed(1)} ${y.toFixed(1)}`]); },
    onPanResponderMove: e => { const { locationX: x, locationY: y } = e.nativeEvent; setPaths(ps => [...ps.slice(0, -1), `${ps[ps.length - 1]}L${x.toFixed(1)} ${y.toFixed(1)}`]); },
  }), [setPaths]);
  return <View {...pan.panHandlers} accessibilityLabel="Signature pad" style={{ alignSelf: 'stretch', aspectRatio: 16 / 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.06)', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.3)', marginTop: 18, overflow: 'hidden' }}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width="100%" height="100%">{paths.map((d, i) => <Path key={i} d={d} fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />)}</Svg></View></View>;
}
function Score({ sc }) {
  const band = scoreBand(sc), col = { light: C.green, moderate: C.gold, strong: '#ff6a57' }[band.id];
  return <View style={{ alignSelf: 'stretch', gap: 22, paddingVertical: 24, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
    <Row style={{ alignItems: 'baseline', justifyContent: 'center' }}><T round w={800} size={88} color={col} style={{ letterSpacing: -2 }}>{sc}</T><Muted size={15}>out of 100</Muted></Row>
    <View accessible accessibilityLabel={`Your score is ${sc} out of 100, in the ${band.name.toLowerCase()} band`}><View style={{ justifyContent: 'center' }}><Row style={{ gap: 4 }}>{SCORE_BANDS.map(b => <View key={b.id} style={{ flex: 1, height: 10, borderRadius: 99, backgroundColor: b === band ? col : 'rgba(255,255,255,.12)' }} />)}</Row>
      <View style={{ position: 'absolute', left: `${Math.min(98, Math.max(2, sc))}%`, marginLeft: -11, width: 22, height: 22, borderRadius: 99, backgroundColor: '#fff', borderWidth: 4, borderColor: '#101016' }} /></View>
      <Row style={{ marginTop: 12 }}>{SCORE_BANDS.map(b => <T key={b.id} w={600} size={13} center color={b === band ? '#fff' : C.muted} style={{ flex: 1 }}>{b.name}</T>)}</Row></View></View>;
}
const Check = ({ on, onPress, color = C.violet2, children }) => <Tap on={on} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: on ? alpha(color, .24) : C.card2, borderWidth: 1.5, borderColor: on ? color : 'transparent', marginTop: 8 }}><Tick on={on} color={color} dark={false} /><T w={700}>{children}</T></Tap>;
const Pips = ({ n, i }) => <Row style={{ gap: 7, marginTop: 10 }}>{Array.from({ length: n }, (_, j) => <View key={j} style={{ width: i === j ? 22 : 8, height: 8, borderRadius: 99, backgroundColor: i === j ? '#fff' : 'rgba(255,255,255,.3)' }} />)}</Row>;

export function Onboarding() {
  const { S, ME, resume: p } = useApp(), inset = useSafeAreaInsets(), scroll = useRef(null), busy = useRef(false);
  const floor = p ? at(p.resume) : 0, [i, setI] = useState(floor), src = p || S;
  const [ans, setAns] = useState((p && p.quiz) || []), [name, setName] = useState(src.name || ''), [age, setAge] = useState(src.age ? String(src.age) : ''), [clean, setClean] = useState(String((p && p.cleanDays) || 0));
  const [symptoms, setSymptoms] = useState(src.symptoms || []), [goals, setGoals] = useState(src.goals || []), [sig, setSig] = useState([]);
  const own = quizScore(ans.map((a, q) => (QUIZ[q].a[a] || [])[1]).filter(w => typeof w === 'number')), score = own == null ? S.score : own;
  const cleanN = ME && ME.startSet ? 0 : Math.max(0, Math.min(365, Math.floor(Number(clean)) || 0));
  const st = STEPS[i], next = () => setI(n => Math.min(STEPS.length - 1, n + 1)), canLeave = !!(ME && S.onboarded && !p);
  useEffect(() => { busy.current = false; if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false }); }, [i]);

  const answers = () => {
    const habit = {}; let source = S.source;
    QUIZ.forEach((q, qi) => { if (ans[qi] == null) return; if (q.habit) habit[q.habit] = q.vals[ans[qi]]; if (q.source) source = q.a[ans[qi]][0]; });
    return { habit: habit.perWeek && habit.minutes ? habit : null, name: name.trim(), age: Number(age), cleanDays: cleanN, symptoms, goals, plan: validPlan(src.plan), score, source, quiz: ans };
  };
  const back = () => { if (i <= floor) return false; setI(st === 'result' || (st === 'symptoms' && score == null) ? at('about') : i - 1); return true; };      // never back onto the loading ring
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { if (app.overlays.length) return false; if (back()) return true; if (canLeave) { leaveOnboarding(); return true; } return false; }); return () => h.remove(); });
  const about = () => {
    const n = Number(age);
    if (!(n >= 18 && n <= 99)) return toast('Untempted is for adults 18 and over');
    if (score != null) return next();
    if (!ME) return askSignUp({ ...answers(), resume: 'symptoms' });
    setI(at('symptoms'));
  };

  let bar = null, skip = null, foot = null, body, bg = null, lock = false;
  if (st === 'welcome') {
    body = <Mid><View style={{ marginBottom: 34 }}><Orb orb={ORBS[4]} size={170} /></View><T display size={56}>Welcome.</T><Lead>Untempted is a private 30-day plan to quit porn: a streak you can watch grow, a button for the worst minute, and short lessons on what’s going on in your head.</Lead><Muted size={15}>It starts with a short quiz about your habit.</Muted></Mid>;
    foot = <><Btn onPress={next}>Start the quiz</Btn>{ME ? null : <Link onPress={() => showSignIn('returning')} style={{ marginTop: 6 }}>I already have an account</Link>}</>;
  } else if (st.quiz != null) {
    const qi = st.quiz, q = QUIZ[qi]; bar = (qi + 1) / QUIZ.length * 100; skip = () => setI(at('about'));
    body = <><T round w={800} size={16} color={C.violet2} style={{ marginTop: 8 }}>{q.source ? 'One last thing' : `Question ${qi + 1} of ${QUESTIONS}`}</T><Q>{q.q}</Q><View style={{ gap: 10 }}>{q.a.map(([t], ai) => { const on = ans[qi] === ai; return <Tap key={t} on={on} onPress={() => { if (busy.current) return; busy.current = true; buzz(); const a = [...ans]; a[qi] = ai; setAns(a); setTimeout(next, 220); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 30, borderWidth: 1.5, borderColor: on ? C.green : 'transparent', backgroundColor: on ? 'rgba(61,220,151,.16)' : C.card2 }}><View style={{ width: 30, height: 30, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.green : C.violet }}><T round w={800} size={14} color={on ? '#05130c' : '#fff'}>{ai + 1}</T></View><T round w={700} size={16.5} style={{ flex: 1 }}>{t}</T></Tap>; })}</View></>;
  } else if (st === 'about') {
    const ask = !(ME && ME.startSet);
    body = <><Q>Finally, a little about you</Q><Field label="Name" maxLength={24} autoComplete="off" value={name} onChangeText={setName} /><Field label="Age" keyboardType="number-pad" maxLength={2} value={age} onChangeText={setAge} />{ask ? <Field label="Days already clean" keyboardType="number-pad" maxLength={3} value={clean} onChangeText={setClean} /> : null}<Muted size={13} style={{ marginTop: 14 }}>Untempted is for adults 18 and over.{ask ? ' Put 0 if you’re starting today.' : ''}</Muted></>;
    foot = <Btn onPress={about}>{score == null ? 'Continue' : 'See my result'}</Btn>;
  } else if (st === 'calc') body = <Calc onDone={() => (ME ? next() : askSignUp({ ...answers(), resume: 'result' }))} />;
  else if (st === 'result') {
    const sc = score == null ? 0 : score;
    body = <Mid><T display size={36}>Your result</T><Lead>{SCORE_LINES[scoreBand(sc).id]}</Lead><Score sc={sc} /><Muted size={13} center>The score adds up your answers about how often you watch, how that has changed and how hard it has been to stop. It’s a self-reflection quiz, not a medical diagnosis.</Muted></Mid>;
    foot = <Btn onPress={next}>Check my symptoms</Btn>;
  } else if (st === 'symptoms') {
    body = <><Q style={{ marginBottom: 6 }}>Symptoms</Q><Muted size={15}>Heavy use can sit behind a lot of everyday problems. Tick anything you recognise.</Muted>{Object.entries(SYMPTOMS).map(([g, list]) => <View key={g}><Sect style={{ marginBottom: 2 }}>{g}</Sect>{list.map(x => <Check key={x} on={symptoms.includes(x)} onPress={() => setSymptoms(toggle(symptoms, x))}>{x}</Check>)}</View>)}</>;
    foot = <Btn kind="red" onPress={next}>Start my reset</Btn>;
  } else if (st.edu != null || st.benefit != null) {
    const edu = st.edu != null, list = edu ? EDU : BENEFITS, k = edu ? st.edu : st.benefit, sl = list[k];
    if (edu) bg = k === EDU.length - 1 ? ['#4a57f0', '#5a22c9', '#2a0f73'] : ['#f0553a', '#a61d12', '#6e0f08'];
    body = <Mid><View style={{ width: 130, height: 130, borderRadius: 99, marginBottom: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: edu ? 'rgba(255,255,255,.16)' : 'rgba(123,69,238,.28)' }}><Icon name={sl.icon} size={64} color={edu ? '#fff' : C.violet2} /></View><T display size={36} center>{sl.t}</T><Lead>{sl.b}</Lead><Pips n={list.length} i={k} /></Mid>;
    foot = <Btn kind={edu ? 'white' : 'violet'} onPress={next}>Next</Btn>;
  } else if (st === 'goals') {
    body = <><Q style={{ marginBottom: 6 }}>Choose your goals</Q><Muted size={15} style={{ marginBottom: 8 }}>What do you want back? Pick as many as you like.</Muted>{GOALS.map(([g, c], k) => <Check key={g} color={c} on={goals.includes(k)} onPress={() => setGoals(toggle(goals, k))}>{g}</Check>)}</>;
    foot = <Btn onPress={next}>Track these goals</Btn>;
  } else if (st === 'sign') {
    lock = true;
    body = <><T display size={36}>Sign your commitment</T><Lead center={false} style={{ marginTop: 8 }}>Promise yourself that from today you’re done.</Lead><Signature paths={sig} setPaths={setSig} /><Row between style={{ marginTop: 6 }}><Muted size={13}>Draw with your finger</Muted><Link onPress={() => setSig([])}>Clear</Link></Row></>;
    foot = <Btn onPress={() => { if (!sig.some(d => d.includes('L'))) return toast('Sign in the box to continue'); buzz('success'); next(); }}>Sign and continue</Btn>;
  } else {
    const left = ME ? Math.max(0, quitDate() - Date.now()) : Math.max(0, GOAL_DAYS - cleanN) * DAY, picked = goals.map(k => GOALS[k]).filter(Boolean);
    body = <Mid><T display size={36} center>{name.trim() ? `${name.trim()}, your` : 'Your'} 30-day plan is ready.</T>{left ? <><Lead>You could be free by</Lead><View style={{ paddingVertical: 8, paddingHorizontal: 22, borderRadius: 99, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line }}><T round w={800} size={28}>{fmtDate(Date.now() + left)}</T></View></> : <Lead>You’re already past 30 days. This keeps it going.</Lead>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>{(picked.length ? picked : GOALS.slice(0, 3)).map(([g, c]) => <View key={g} style={{ paddingVertical: 6, paddingHorizontal: 13, borderRadius: 99, borderWidth: 1, borderColor: c, backgroundColor: alpha(c, .26) }}><T w={700} size={13}>{g}</T></View>)}</View>
      <View style={{ alignSelf: 'stretch' }}>{[['target', 'The 30-day challenge, one stage at a time'], ['hand', 'A pledge every morning'], ['alert', 'The Panic Button for the hard minutes'], ['leaf', 'One breathing session a day']].map(([ic, t]) => <Item key={t} lone icon={ic} title={t} />)}</View></Mid>;
    foot = <Btn onPress={() => finishOnboarding({ ...answers(), firstRun: !!p || !S.onboarded })}>{p || !ME ? 'Start my 30 days' : 'Save my plan'}</Btn>;
  }

  return <View style={{ flex: 1 }}>{bg ? <LinearGradient colors={bg} locations={[0, .7, 1]} style={StyleSheet.absoluteFill} /> : null}
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: inset.top }}>
      <Row between style={{ gap: 14, paddingHorizontal: PAD, minHeight: 60 }}>
        {i > floor && st !== 'calc' ? <IconBtn name="back" label="Back" onPress={back} /> : canLeave && i === 0 ? <IconBtn name="x" label="Close the quiz" onPress={leaveOnboarding} /> : <View style={{ width: 40 }} />}
        {bar != null ? <Bar thin pct={bar} style={{ flex: 1 }} /> : <Logo size={20} />}{skip ? <Link onPress={skip}>Skip</Link> : <View style={{ width: 40 }} />}</Row>
      <ScrollView ref={scroll} scrollEnabled={!lock} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingTop: 10, paddingBottom: 16 }}>{body}</ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: inset.bottom + 16 }}>{foot}</View>
    </KeyboardAvoidingView></View>;
}
