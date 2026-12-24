/* The shell: the sky, whichever screen is on, the tab bar, whatever is open on top, and the toast. */
import React, { useEffect, useRef } from 'react';
import { Animated, BackHandler, Easing, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, FONTS, PAD } from './src/theme';
import { Icon, Sky, T, Tap } from './src/ui';
import { close, dropOverlay, enterApp, go, open, tick, useApp, watchAppState } from './src/store';
import { PanicButton, TABS } from './src/tabs';
import { Celebrate } from './src/pages';
import { AuthScreen } from './src/auth';
import { Onboarding } from './src/onboarding';

function Overlay({ o }) {
  const v = useRef(new Animated.Value(0)).current, inset = useSafeAreaInsets(), { height } = useWindowDimensions(), sheet = o.kind === 'sheet', shut = () => close(o.key);
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [v]);
  useEffect(() => { if (o.closing) Animated.timing(v, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => dropOverlay(o.key)); }, [o.closing]);
  const body = <o.Comp {...o.props} onClose={shut} />, rise = d => ({ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [d, 0] }) }] });
  if (!sheet) return <Animated.View accessibilityViewIsModal pointerEvents={o.closing ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: v }, rise(26)]}><Sky stars={false} y={0} />{body}</Animated.View>;
  return <View accessibilityViewIsModal pointerEvents={o.closing ? 'none' : 'auto'} style={StyleSheet.absoluteFill}>
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,.62)', opacity: v }]}><Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={shut} /></Animated.View>
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Animated.View style={[{ maxHeight: height * .9, flexShrink: 1, backgroundColor: C.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: C.line }, rise(height * .6)]}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.25)', marginTop: 12, marginBottom: 6 }} />
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: PAD, paddingBottom: inset.bottom + 22 }}>{body}</ScrollView>
      </Animated.View></KeyboardAvoidingView></View>;
}
function Toast({ t, lift }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 200, useNativeDriver: true }).start(); }, [v]);
  return <Animated.View accessibilityLiveRegion="polite" pointerEvents={t.action ? 'box-none' : 'none'} style={{ position: 'absolute', left: 24, right: 24, bottom: lift, alignItems: 'center', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 99, paddingLeft: 18, paddingRight: t.action ? 7 : 18, paddingVertical: t.action ? 7 : 11 }}><T w={600} size={14} color="#111" style={{ flexShrink: 1 }}>{t.msg}</T>
      {t.action ? <Tap onPress={t.action[1]} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 99, backgroundColor: '#111' }}><T w={700} size={13}>{t.action[0]}</T></Tap> : null}</View></Animated.View>;
}
function Tabs({ tab }) {
  const inset = useSafeAreaInsets(), Screen = TABS.find(t => t[0] === tab)[3];
  return <View style={{ flex: 1, paddingTop: inset.top }}>
    <View style={{ flex: 1 }}><Screen key={tab} />{tab === 'home' ? <PanicButton /> : null}</View>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: 'rgba(10,10,15,.94)', paddingBottom: inset.bottom }}>{TABS.map(([id, label, icon]) => <Tap key={id} on={id === tab} label={label} accessibilityRole="tab" onPress={() => go(id)} style={{ flex: 1, height: 60, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Icon name={icon} size={22} color={id === tab ? C.violet2 : '#7b7b82'} /><T w={600} size={11} color={id === tab ? '#fff' : '#8a8a90'}>{label}</T></Tap>)}</View></View>;
}
function Root() {
  const a = useApp(), inset = useSafeAreaInsets(), home = a.phase === 'home';
  useEffect(() => { enterApp(); const stop = watchAppState(), t = setInterval(() => tick(orb => open(Celebrate, { orb })), 1000); return () => { stop(); clearInterval(t); }; }, []);
  /* Android's back button: close what's on top, then go Home, then leave the app. */
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { if (a.overlays.length) { close(); return true; } if (a.phase === 'home' && a.tab !== 'home') { go('home'); return true; } return false; }); return () => h.remove(); }, []);
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <StatusBar style="light" /><Sky stars={a.phase !== 'onboarding'} y={a.phase === 'onboarding' ? 0 : .24} />
    {home ? <Tabs tab={a.tab} /> : a.phase === 'onboarding' ? <Onboarding key={a.obKey} /> : <AuthScreen key={a.phase} />}
    {a.overlays.map(o => <Overlay key={o.key} o={o} />)}
    {a.toast ? <Toast key={a.toast.id} t={a.toast} lift={inset.bottom + (a.overlays.length || !home ? 110 : 140)} /> : null}
  </View>;
}
export default function App() {
  const [ready, failed] = useFonts(FONTS);
  return <SafeAreaProvider style={{ backgroundColor: C.bg }}>{ready || failed ? <Root /> : null}</SafeAreaProvider>;
}
