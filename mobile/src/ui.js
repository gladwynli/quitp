/* The shared pieces every screen is built from. */
import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinear, RadialGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { mulberry32 } from '../../quitp-app/js/data';
import { C, PAD, hsl } from './theme';
import { ICONS } from './icons';

/* Text. w: weight; round: Nunito rather than Geist; display: the Anton capitals. */
export function T({ w = 400, round, display, mono, size = 15, color = '#fff', center, lh, style, ...rest }) {
  const near = list => list.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
  const fontFamily = display ? 'Anton' : mono ? 'GeistMono-500' : round ? `Nunito-${near([600, 700, 800])}` : `Geist-${near([400, 600, 700, 800])}`;
  return <Text maxFontSizeMultiplier={1.2} {...rest} style={[{ fontFamily, fontSize: size, lineHeight: Math.round(size * (lh || (display ? 1.22 : size > 24 ? 1.18 : 1.42))), color },
    display && { textTransform: 'uppercase', letterSpacing: .3 }, center && { textAlign: 'center' }, style]} />;
}
export const Muted = p => <T size={14} color={C.muted} {...p} />;
export const Sect = ({ style, ...p }) => <T w={600} size={13} color={C.muted} accessibilityRole="header" style={[{ textTransform: 'uppercase', letterSpacing: 1.2, marginTop: 22, marginBottom: 10, marginHorizontal: 2 }, style]} {...p} />;
/* The skewed tail needs a little room or Android cuts the last letter. */
export const Logo = ({ size = 30 }) => <T display size={size} style={{ letterSpacing: .5, transform: [{ skewX: '-6deg' }], paddingRight: 4 }}>Untempted</T>;

export const Icon = memo(function Icon({ name, size = 20, color = '#fff', width = 2 }) {
  return <SvgXml width={size} height={size} xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`} />;
});

/* Anything tappable: dips slightly while pressed. */
export function Tap({ style, label, children, disabled, on, ...rest }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, ...(on === undefined ? {} : { selected: !!on }) }} disabled={disabled} {...rest}
    style={({ pressed }) => [style, pressed && { opacity: .75, transform: [{ scale: .985 }] }, disabled && { opacity: .5 }]}>{children}</Pressable>;
}

const BTN = { violet: C.violet, red: C.red, white: '#fff', ghost: C.card2, dark: 'rgba(8,8,14,.66)' };
export function Btn({ kind = 'violet', icon, children, style, size = 17, ...rest }) {
  const color = kind === 'white' ? '#111' : '#fff', glow = kind === 'violet' || kind === 'red';
  return <Tap {...rest} style={[u.btn, { backgroundColor: BTN[kind] }, glow && { boxShadow: `0 10px 26px -8px ${BTN[kind]}` }, style]}>
    {typeof icon === 'string' ? <Icon name={icon} size={18} color={color} /> : icon}
    <T round w={800} size={size} color={color} numberOfLines={1}>{children}</T>
  </Tap>;
}
export const IconBtn = ({ name, solid, size = 20, style, ...rest }) => <Tap hitSlop={6} {...rest} style={[u.iconbtn, solid && { backgroundColor: C.violet }, style]}><Icon name={name} size={size} /></Tap>;
export const Link = ({ children, color = C.violet2, size = 14, style, ...rest }) => <Tap hitSlop={8} {...rest} style={[{ paddingVertical: 6, paddingHorizontal: 2 }, style]}><T w={600} size={size} color={color} center>{children}</T></Tap>;

export const Card = ({ onPress, label, style, children }) => (onPress ? <Tap onPress={onPress} label={label} style={[u.card, style]}>{children}</Tap> : <View style={[u.card, style]}>{children}</View>);
export const Row = ({ between, style, ...p }) => <View {...p} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, between && { justifyContent: 'space-between' }, style]} />;
export function Bar({ pct, thin, color, style }) {
  const width = `${Math.max(0, Math.min(100, pct))}%`;
  return <View style={[{ height: thin ? 6 : 10, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.09)', overflow: 'hidden' }, style]}>
    {color ? <View style={{ width, height: '100%', borderRadius: 99, backgroundColor: color }} />
      : <LinearGradient colors={[C.violet, C.cyan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width, height: '100%', borderRadius: 99 }} />}
  </View>;
}
export const Chip = ({ on, children, onPress }) => <Tap on={on} onPress={onPress} style={[u.chip, on && { backgroundColor: 'rgba(123,69,238,.3)', borderColor: C.violet2 }]}><T w={600} size={14}>{children}</T></Tap>;
export const Tick = ({ on, color = C.green, dark = true }) => <View style={[u.tick, on && { backgroundColor: color, borderColor: color }]}>{on ? <Icon name="check" size={14} color={dark ? '#05130c' : '#fff'} /> : null}</View>;
export const Field = React.forwardRef(function Field({ label, style, ...rest }, ref) {
  return <View style={{ alignSelf: 'stretch' }}>
    {label ? <T w={600} size={13} color={C.muted} style={{ marginTop: 14, marginBottom: 6, marginHorizontal: 2 }}>{label}</T> : null}
    <TextInput ref={ref} accessibilityLabel={label || rest.placeholder} placeholderTextColor="rgba(255,255,255,.4)" selectionColor={C.violet2} keyboardAppearance="dark" maxFontSizeMultiplier={1.2} {...rest}
      style={[u.input, rest.multiline && { minHeight: 26 + 21 * (rest.rows || 3), textAlignVertical: 'top' }, style]} />
  </View>;
});
/* A row in a settings list, or a card of its own when `lone`. */
export function Item({ title, sub, icon, tint = C.violet2, onPress, right = 'chev', danger, first, lone }) {
  const body = <>
    {icon ? <View style={[u.itemIc, { backgroundColor: 'rgba(255,255,255,.09)' }]}><Icon name={icon} color={tint} /></View> : null}
    <View style={{ flex: 1 }}><T w={600} color={danger ? C.pink : '#fff'}>{title}</T>{sub ? <Muted size={13}>{sub}</Muted> : null}</View>
    {onPress && right ? <Icon name={right} size={18} color={C.muted} /> : null}
  </>;
  const st = [u.item, lone ? u.itemLone : !first && { borderTopWidth: 1, borderColor: C.line }];
  return onPress ? <Tap onPress={onPress} style={st}>{body}</Tap> : <View style={st}>{body}</View>;
}
export const Group = ({ children }) => <View style={u.group}>{React.Children.toArray(children).map((c, i) => React.cloneElement(c, { first: i === 0 }))}</View>;
export const Avatar = ({ name, size = 56 }) => {
  const n = name || 'a', h = (n.length * 47 + n.charCodeAt(0) * 13) % 360;
  return <LinearGradient colors={[hsl(h, 70, 58), hsl(h + 50, 70, 38)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }}>
    <T round w={800} size={size * .41}>{n[0].toUpperCase()}</T></LinearGradient>;
};

/* ---------- drawings ---------- */
/* The orb: a lit sphere with a glow. Same three colour layers as .orb in the website's styles.css. */
let orbN = 0;
export const Orb = memo(function Orb({ orb, size, still, locked }) {
  const id = useRef('orb' + orbN++).current, [c1, c2, c3] = orb.c, r = size / 2, glow = size * .42, full = size + glow * 2;
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const a = Animated.loop(Animated.sequence([1, 0].map(toValue => Animated.timing(float, { toValue, duration: 3000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }))));
    a.start(); return () => a.stop();
  }, [still, float]);
  const move = { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }, { scale: float.interpolate({ inputRange: [0, 1], outputRange: [1, 1.02] }) }] };
  const url = k => `url(#${id}${k})`, grad = (k, cx, cy, rr, stops) => <RadialGradient id={id + k} gradientUnits="userSpaceOnUse" cx={glow + size * cx} cy={glow + size * cy} fx={glow + size * cx} fy={glow + size * cy} r={size * rr}>
    {stops.map(([o, c, a = 1], i) => <Stop key={i} offset={o} stopColor={c} stopOpacity={a} />)}</RadialGradient>;
  return <Animated.View pointerEvents="none" style={[{ width: size, height: size }, !still && move, locked && { opacity: .38 }]}>
    <Svg width={full} height={full} style={{ position: 'absolute', left: -glow, top: -glow }}>
      <Defs>
        {grad('g', .5, .5, .5 + .42, [[.42, c2, .62], [.62, c2, .26], [1, c2, 0]])}
        {grad('a', .5, .5, .707, [[0, c2], [.92, '#07070f']])}
        {grad('b', .72, .78, 1.06, [[0, c3], [.62, c3, 0]])}
        {grad('c', .32, .26, 1.005, [[0, '#ffffff', .95], [.16, c1], [.52, c1, 0]])}
        {grad('d', .42, .38, .66, [[.55, '#000000', 0], [1, '#000000', .6]])}
      </Defs>
      {locked ? null : <Circle cx={full / 2} cy={full / 2} r={full / 2} fill={url('g')} />}
      {['a', 'b', 'c', 'd'].map(k => <Circle key={k} cx={full / 2} cy={full / 2} r={r} fill={url(k)} />)}
    </Svg>
  </Animated.View>;
});

export function Ring({ pct, size = 190, stroke = 14, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, m = size / 2;
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs><SvgLinear id="rg" x1="0" y1="1" x2="1" y2="0"><Stop offset="0" stopColor={C.violet} /><Stop offset="1" stopColor={C.cyan} /></SvgLinear></Defs>
      <Circle cx={m} cy={m} r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={stroke} />
      {pct > 0 ? <Circle cx={m} cy={m} r={r} fill="none" stroke="url(#rg)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={[c, c]} strokeDashoffset={c * (1 - pct / 100)} transform={`rotate(-90 ${m} ${m})`} /> : null}
    </Svg>
    {children}
  </View>;
}

/* The night sky behind everything: a violet glow, and the same field of stars every time. */
export const Sky = memo(function Sky({ stars = true, y = .24 }) {
  const { width: w, height: h } = useWindowDimensions();
  const r = mulberry32(7), dots = stars ? Array.from({ length: 120 }, (_, i) => ({ key: i, opacity: .15 + r() * .65, fill: r() < .15 ? '#c9b6ff' : '#fff', cx: r() * w, cy: r() * h, r: r() * 1.1 + .2 })) : [];
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><Svg width={w} height={h}>
    <Defs><RadialGradient id={'sky' + y} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={C.violet} stopOpacity={.28} /><Stop offset="1" stopColor={C.violet} stopOpacity={0} /></RadialGradient></Defs>
    <Rect x={w / 2 - 300} y={h * y - 230} width={600} height={460} fill={`url(#sky${y})`} />
    {dots.map(({ key, ...d }) => <Circle key={key} {...d} />)}
  </Svg></View>;
});

export function useNow(ms = 1000) {
  const [now, set] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export const u = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, paddingHorizontal: 20, borderRadius: 99, alignSelf: 'stretch', marginTop: 12 },
  iconbtn: { width: 40, height: 40, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card2 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 20, padding: 16, marginTop: 12, gap: 10 },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 99, backgroundColor: C.card2, borderWidth: 1, borderColor: 'transparent' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 12 },
  tick: { width: 22, height: 22, borderRadius: 99, borderWidth: 1.5, borderColor: 'rgba(255,255,255,.35)', alignItems: 'center', justifyContent: 'center' },
  input: { color: '#fff', backgroundColor: 'rgba(255,255,255,.07)', borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 14, fontFamily: 'Geist-400', fontSize: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 12, paddingHorizontal: 16 },
  itemLone: { borderWidth: 1, borderColor: C.line, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.055)', marginTop: 8 },
  itemIc: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  group: { borderWidth: 1, borderColor: C.line, borderRadius: 20, overflow: 'hidden', backgroundColor: C.card },
  quote: { padding: 18, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.055)', borderWidth: 1, borderColor: C.line, alignSelf: 'stretch', marginVertical: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 26 },
  pad: { paddingHorizontal: PAD },
});
