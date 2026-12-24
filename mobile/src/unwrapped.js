/* Unwrapped: a tap-through story of what the habit cost and what has been taken back. Before a 30-day run it shows only the
   cost and what 30 days would give back; after one, the whole story. The sums are uwStats() in quitp-app/js/unwrapped.js. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DAY, GOAL_DAYS } from '../../quitp-app/js/data';
import { alpha } from './theme';
import { Icon, Row, T, Tap } from './ui';
import { app, bestDays, cleanDays, dayStatus, days } from './store';

export function uwStats(S = app.S, now = Date.now()) {
  const h = S.habit || { perWeek: 0, minutes: 0 }, daysIn = Math.max(1, Math.round((now - S.firstDay) / DAY));
  const session = h.minutes / 60, weekBefore = h.perWeek * session, yearHours = weekBefore * 52;
  const win = Math.min(30, Math.max(7, daysIn)), recent = S.relapses.filter(r => now - r.at < win * DAY).length;
  const weekNow = Math.min(weekBefore, recent * session / (win / 7));
  const age = +S.age || 0, to30 = age > 0 && age < 28, years = to30 ? 30 - age : 10;
  const moods = Object.keys(S.checkins).sort().map(k => S.checkins[k]), k = Math.min(6, moods.length);
  const mood = k < 2 ? null : Array.from({ length: k }, (_, i) => { const p = moods.slice(Math.floor(i * moods.length / k), Math.floor((i + 1) * moods.length / k)); return Math.round(p.reduce((a, b) => a + b, 0) / p.length * 10) / 10; });
  return {
    year: new Date(now).getFullYear(), joined: new Date(S.firstDay).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
    clean: cleanDays(), best: bestDays(), pledges: Object.keys(S.pledges).length,
    yearHours: Math.round(yearHours), lostDays: Math.round(yearHours / 24 * 10) / 10, books: Math.max(1, Math.round(yearHours / 6)),
    aheadHead: to30 ? 'By 30, that’s' : 'In ten years, that’s', aheadDays: Math.round(yearHours * years / 24),
    weekBefore, weekNow, cut: weekBefore ? Math.round((1 - weekNow / weekBefore) * 100) : 0,
    back: Math.max(0, Math.round(daysIn / 7 * weekBefore - S.relapses.length * session)), mood,
    ahead30: Math.max(1, Math.round(weekBefore / 7 * GOAL_DAYS)), full: bestDays() >= GOAL_DAYS,
  };
}

const THEMES = { ink: ['#0e0e0e', '#f6f1e6', '#c9f560'], coral: ['#ff4f38', '#1d0a05', '#fff1d6'], cream: ['#f4ead5', '#17130d', '#ff4f38'], blue: ['#2a3cff', '#ffffff', '#f4ff5e'], wine: ['#7a0f1f', '#ffe9e4', '#ffb44c'],
  forest: ['#0c3327', '#eafff2', '#8cf2bd'], lime: ['#c9f560', '#10200a', '#0c3327'], gold: ['#f2c230', '#1c1500', '#7a0f1f'], teal: ['#0b4f58', '#e6fbff', '#7ef0e0'] };
const Ctx = React.createContext(null), useSlide = () => React.useContext(Ctx);      // { fg, bg, pop, cq }

/* Each piece of a slide rises in, one after another. */
function Rise({ i = 0, style, children }) {
  const v = useRef(new Animated.Value(0)).current, { cq } = useSlide();
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 700, delay: i * 220 + 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [v, i]);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [7 * cq, 0] }) }] }, style]}>{children}</Animated.View>;
}
/* Counts up to n once its slide is on. */
function Count({ n, dec = 0, wait = 450 }) {
  const [p, set] = useState(0);
  useEffect(() => {
    let raf; const t0 = Date.now() + wait;
    const f = () => { const x = Math.min(1, Math.max(0, (Date.now() - t0) / 1100)); set(x); if (x < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [wait]);
  return (n * (1 - (1 - p) ** 3)).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}
const Head = ({ children, i }) => { const { fg, cq } = useSlide(); return <Rise i={i}><T w={800} size={11.5 * cq} lh={1.1} color={fg} style={{ letterSpacing: -.35 * cq }}>{children}</T></Rise>; };
const Big = ({ children, i, size = 50, plain }) => { const { fg, pop, cq } = useSlide(); return <Rise i={i}><T display size={size * cq} lh={1.2} color={plain ? fg : pop} numberOfLines={size < 25 ? 3 : 1} adjustsFontSizeToFit={size >= 25} maxFontSizeMultiplier={1} style={{ letterSpacing: 0, marginVertical: size >= 25 ? -.06 * size * cq : 0 }}>{children}</T></Rise>; };
const Note = ({ children, i }) => { const { fg } = useSlide(); return <Rise i={i}><T w={600} size={12} color={alpha(fg, .65)} style={{ letterSpacing: .4 }}>{children}</T></Rise>; };

/* Background shapes, in a box 100 units wide. */
const wedge = (a, b, r0, r1) => { const p = (r, t) => `${(50 + r * Math.cos(t)).toFixed(2)} ${(50 + r * Math.sin(t)).toFixed(2)}`; return `M${p(r0, a)}L${p(r1, a)}L${p(r1, b)}L${p(r0, b)}Z`; };
const BURST = Array.from({ length: 36 }, (_, i) => wedge(i * Math.PI / 18, (i + .5) * Math.PI / 18, 15, 49)).join('');
function Deco({ kind, w, x, y, o }) {
  const { pop, cq } = useSlide(), v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 70000, easing: Easing.linear, useNativeDriver: true })); a.start(); return () => a.stop(); }, [v]);
  const spin = { transform: [{ rotate: kind === 'stripes' ? '-18deg' : v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }, h = kind === 'stripes' ? w * .17 : w;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: w * cq, height: h * cq, opacity: o, [x < 0 && kind !== 'blob' ? 'left' : 'right']: x * cq, ...(y.top != null ? { top: y.top * cq } : { bottom: y.bottom * cq }) }, spin]}>
    <Svg width="100%" height="100%" viewBox={kind === 'stripes' ? '0 0 100 17' : '0 0 100 100'}>
      {kind === 'burst' ? <Path d={BURST} fill={pop} /> : kind === 'rings' ? Array.from({ length: 12 }, (_, i) => <Circle key={i} cx={50} cy={50} r={3.6 + i * 3.9} fill="none" stroke={pop} strokeWidth={.7} />)
        : kind === 'stripes' ? Array.from({ length: 20 }, (_, i) => <Rect key={i} x={i * 5} y={0} width={2.5} height={17} fill={pop} />)
          : <Path d="M50 2C78 4 98 22 96 50C95 80 74 98 46 96C18 95 2 76 5 46C7 20 24 1 50 2Z" fill={pop} />}</Svg></Animated.View>;
}

/* One block for each day lost, the last one part full. */
function DayBlocks({ lost }) {
  const { fg, pop, cq } = useSlide(), n = Math.max(1, Math.ceil(lost)), cols = n <= 9 ? Math.max(7, n) : n <= 20 ? 10 : 15, gap = 1.6 * cq, size = (84 * cq - gap * (cols - 1)) / cols - .1;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ width: size, height: size, borderRadius: Math.min(1.6 * cq, size / 3), overflow: 'hidden', backgroundColor: alpha(fg, .12) }}><View style={{ height: '100%', width: i === n - 1 ? `${Math.round((lost - n + 1) * 100)}%` : '100%', backgroundColor: pop }} /></View>)}</View>;
}
function YearDots({ year }) {
  const { fg, pop, cq } = useSlide();
  const list = useMemo(() => { const out = []; for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d.setDate(d.getDate() + 1)) out.push(dayStatus(d.getTime())); return out; }, [year]), s = 84 / 27;
  return <Svg width={84 * cq} height={s * Math.ceil(list.length / 27) * cq} viewBox={`0 0 84 ${s * Math.ceil(list.length / 27)}`}>{list.map((k, i) => <Circle key={i} cx={(i % 27 + .5) * s} cy={(Math.floor(i / 27) + .5) * s} r={1.1} fill={k === 'clean' ? pop : k === 'relapse' ? '#ff4f38' : k === 'future' ? 'none' : fg} fillOpacity={k === 'none' ? .14 : 1} stroke={k === 'future' ? fg : 'none'} strokeOpacity={.2} strokeWidth={.25} />)}</Svg>;
}
function MoodLine({ vals }) {
  const { fg, bg, pop, cq } = useSlide(), pts = vals.map((v, n) => [14 + n * (272 / (vals.length - 1)), 104 - v / 5 * 96]), d = pts.map((p, n) => `${n ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  return <Svg width={84 * cq} height={36.4 * cq} viewBox="0 0 300 130"><Path d={`${d}L286 108L14 108Z`} fill={pop} opacity={.16} /><Path d={d} fill="none" stroke={pop} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    {pts.map((p, n) => <Circle key={n} cx={p[0]} cy={p[1]} r={n === pts.length - 1 ? 7 : 4.5} fill={bg} stroke={pop} strokeWidth={4} />)}<SvgText x={14} y={126} fontSize={11} fontFamily="Geist-700" fill={fg} opacity={.6}>START</SvgText><SvgText x={286} y={126} fontSize={11} fontFamily="Geist-700" textAnchor="end" fill={fg} opacity={.6}>NOW</SvgText></Svg>;
}
function Versus({ u }) {
  const { fg, pop, cq } = useSlide();
  return <Row style={{ height: 50 * cq, alignItems: 'flex-end', gap: 3 * cq }}>{[[u.weekBefore, 'BEFORE', 1, alpha(fg, .35)], [u.weekNow, 'NOW', u.weekBefore ? u.weekNow / u.weekBefore : 0, pop]].map(([h, l, share, c]) => <View key={l} style={{ flex: 1, gap: 4 }}>
    <View style={{ height: Math.max(1.2, share * 28) * cq, borderRadius: 3 * cq, backgroundColor: c }} /><T w={800} size={9 * cq} color={fg}>{h.toFixed(1)} h</T><T w={600} size={12} color={alpha(fg, .65)}>{l}</T></View>)}</Row>;
}
const Ends = ({ i, replay, done, label }) => { const { fg, bg } = useSlide(), st = { flex: 1, height: 50, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }; return <Rise i={i} style={{ marginTop: 14 }}><Row><Tap onPress={replay} style={[st, { borderWidth: 2, borderColor: alpha(fg, .4) }]}><T w={800} color={fg}>Replay</T></Tap><Tap onPress={done} style={[st, { backgroundColor: fg }]}><T w={800} color={bg}>{label}</T></Tap></Row></Rise>; };

function story(u, replay, done) {
  const size = n => (n >= 1000 ? 40 : 50), num = (n, dec) => <Count n={n} dec={dec} />, one = (n, a, b) => (n === 1 ? a : b);
  const cost = [
    ['coral', <Deco kind="rings" w={130} x={-45} y={{ bottom: -55 }} o={.28} />, <><Head i={0}>I was watching</Head><Big i={1} plain size={size(u.yearHours)}>{num(u.yearHours)}</Big><Head i={2}>hours of porn a year.</Head><Note i={3}>ESTIMATED FROM YOUR ANSWERS</Note></>],
    ['cream', <Deco kind="blob" w={78} x={-36} y={{ top: -22 }} o={.18} />, <><Head i={0}>That’s</Head><Big i={1}>{num(u.lostDays, 1)}</Big><Head i={2}>full days. Every year.</Head><Rise i={3}><DayBlocks lost={u.lostDays} /></Rise></>],
    ['blue', <Deco kind="stripes" w={200} x={-50} y={{ top: 16 }} o={.3} />, <><Head i={0}>Enough to read</Head><Big i={1}>{num(u.books)}</Big><Head i={2}>{one(u.books, 'book', 'books')} a year.</Head></>],
    ['wine', <Deco kind="stripes" w={200} x={-40} y={{ bottom: 10 }} o={.3} />, <><Head i={0}>{u.aheadHead}</Head><Big i={1} size={size(u.aheadDays)}>{num(u.aheadDays)}</Big><Head i={2}>{one(u.aheadDays, 'day', 'days')} of my life.</Head></>],
  ];
  if (!u.full) return [...cost, ['forest', <Deco kind="blob" w={78} x={-30} y={{ bottom: -24 }} o={.22} />, <><Head i={0}>In 30 days, I take back</Head><Big i={1}>{num(u.ahead30)}</Big><Head i={2}>{one(u.ahead30, 'hour', 'hours')}.</Head><Note i={3}>THE REST OF THIS STORY UNLOCKS ON DAY {GOAL_DAYS}</Note><Ends i={4} replay={replay} done={done} label="Keep going" /></>]];
  return [...cost,
    ['forest', <Deco kind="blob" w={78} x={-30} y={{ bottom: -24 }} o={.22} />, <><Head i={0}>Then, on {u.joined},</Head><Big i={1} size={17}>I opened Untempted.</Big></>],
    ['lime', <Deco kind="rings" w={130} x={-70} y={{ top: -70 }} o={.14} />, <><Big i={0} plain size={27}>−{num(u.cut)}%</Big><Head i={1}>porn a week.</Head><Rise i={2}><Versus u={u} /></Rise></>],
    ['ink', null, <><Big i={0}>{num(u.clean)}</Big><Head i={1}>clean {one(u.clean, 'day', 'days')}.</Head><Rise i={2}><YearDots year={u.year} /></Rise></>],
    ['gold', <Deco kind="burst" w={150} x={-75} y={{ top: -40 }} o={.22} />, <><Big i={0} plain>{num(u.best)}</Big><Head i={1}>{one(u.best, 'day', 'days')} in a row.</Head></>],
    ...(u.mood ? [['teal', <Deco kind="rings" w={130} x={-50} y={{ bottom: -70 }} o={.18} />, <><Head i={0}>My mood</Head><Big i={1} size={25}>{u.mood[0].toFixed(1)} – {num(u.mood[u.mood.length - 1], 1)}</Big><Rise i={2}><MoodLine vals={u.mood} /></Rise><Note i={3}>OUT OF 5, FROM YOUR DAILY CHECK-INS</Note></>]] : []),
    ['ink', <Deco kind="burst" w={150} x={-25} y={{ top: -95 }} o={.2} />, <><Recap u={u} /><Ends i={1} replay={replay} done={done} label="Done" /></>],
  ];
}
function Recap({ u }) {
  const { pop, cq } = useSlide(), ink = '#10200a';
  return <Rise style={{ padding: 6 * cq, borderRadius: 6 * cq, backgroundColor: pop, gap: 6 }}><T display size={34 * cq} lh={1.2} color={ink} numberOfLines={1} adjustsFontSizeToFit><Count n={u.back} /></T><T w={800} size={10.5 * cq} lh={1.1} color={ink}>{u.back === 1 ? 'hour' : 'hours'} taken back.</T>
    <View style={{ marginTop: 8 }}>{[['Clean days', u.clean], ['Longest streak', days(u.best)], ['Pledges made', u.pledges]].map(([l, v]) => <Row key={l} between style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: 'rgba(16,32,10,.2)' }}><T w={600} size={17} color={ink}>{l}</T><T w={800} size={24} color={ink}>{v}</T></Row>)}</View></Rise>;
}

/* Tap the right side to go on, the left third to go back, hold to pause. Every slide but the last moves on by itself. */
const SECS = 4;
export function Unwrapped({ onClose }) {
  const u = useMemo(() => uwStats(), []), { width, height } = useWindowDimensions(), cq = Math.min(width, height * .56) / 100, inset = useSafeAreaInsets();
  const [{ at, run }, set] = useState({ at: 0, run: 0 }), bar = useRef(new Animated.Value(0)).current, gone = useRef(0), moved = useRef(false), resume = useRef(null);
  const slides = story(u, () => set({ at: 0, run: run + 1 }), onClose), last = slides.length - 1, [bg, fg, pop] = THEMES[slides[at][0]];
  const step = way => set(s => ({ ...s, at: Math.max(0, Math.min(last, s.at + way)) }));
  const play = from => { gone.current = from; bar.setValue(from); Animated.timing(bar, { toValue: 1, duration: SECS * 1000 * (1 - from), easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => finished && at < last && step(1)); };
  useEffect(() => { play(0); return () => { clearTimeout(resume.current); bar.stopAnimation(); }; }, [at, run]);
  /* Any tap moves the story, however quick; a hold only pauses it. Letting go without having moved carries on from the same point. */
  const press = () => { moved.current = false; bar.stopAnimation(v => { gone.current = v; }); };
  const tap = e => { const way = e.nativeEvent.pageX < width * .32 ? -1 : 1; if (at + way < 0 || at + way > last) return; moved.current = true; step(way); };
  const lift = () => { clearTimeout(resume.current); resume.current = setTimeout(() => { if (!moved.current) play(gone.current); }, 60); };
  return <Ctx.Provider value={{ bg, fg, pop, cq }}><View style={{ flex: 1, backgroundColor: bg, overflow: 'hidden' }}>
    <View key={`${at}.${run}`} style={StyleSheet.absoluteFill}>
      {slides[at][1]}
      <Pressable accessibilityLabel="Next" onPressIn={press} onPress={tap} onLongPress={() => {}} delayLongPress={280} onPressOut={lift} style={StyleSheet.absoluteFill} />
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'center', gap: 3.2 * cq, width: 84 * cq, alignSelf: 'center', paddingTop: inset.top + 40, paddingBottom: inset.bottom + 20 }}>
        {at === last ? slides[at][2] : <View pointerEvents="none" style={{ gap: 3.2 * cq }}>{slides[at][2]}</View>}</View>
    </View>
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, top: inset.top + 10 }}>
      <Row style={{ gap: 4 }}>{slides.map((_, i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 3, overflow: 'hidden', backgroundColor: alpha(fg, .26) }}>{i <= at ? <Animated.View style={{ height: '100%', backgroundColor: fg, width: i < at ? '100%' : bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /> : null}</View>)}</Row>
      <Row between style={{ marginTop: 6 }}><T w={800} size={11} color={fg} style={{ letterSpacing: 2.2 }}>UNTEMPTED UNWRAPPED {u.year}</T><Tap label="Close" hitSlop={8} onPress={onClose} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="x" color={fg} /></Tap></Row>
    </View>
  </View></Ctx.Provider>;
}
