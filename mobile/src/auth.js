/* The screens before you're in: sign in or up, check your email, pick a username, loading, offline, under 18. */
import React, { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ORBS } from '../../quitp-app/js/data';
import { C } from './theme';
import { Btn, Field, Link, Logo, Muted, Orb, Row, T } from './ui';
import { enterApp, showSignIn, signOut, startOnboarding, submitEmail, submitGoogle, submitUsername, useApp } from './store';
import { SITE } from './db';

const GOOGLE = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.900-2 13.400-5.200l-6.200-5.200C29.200 35.100 26.700 36 24 36c-5.200 0-9.600-3.300-11.300-8l-6.500 5C9.500 39.600 16.200 44 24 44z"/><path fill="#1976D2" d="M43.600 20.500H42V20H24v8h11.300c-.8 2.200-2.200 4.200-4.100 5.600l6.200 5.200C37 39.200 44 34 44 24c0-1.300-.1-2.400-.4-3.500z"/></svg>';

function Shell({ children }) {
  const i = useSafeAreaInsets();
  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: i.top + 16, paddingBottom: i.bottom + 24, paddingHorizontal: 22 }}>
    <View style={{ alignItems: 'flex-start' }}><Logo /></View><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>{children}</View></ScrollView></KeyboardAvoidingView>;
}
const Title = p => <T display size={34} center accessibilityRole="header" {...p} />, Lead = p => <T round w={600} size={17} center color={C.soft} {...p} />;
const Err = ({ children }) => (children ? <T size={14} color="#ff8a7a" accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch' }}>{children}</T> : null);

function SignIn({ reason, mode }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), signup = mode === 'signup', back = reason === 'returning', results = reason === 'results';
  /* Signing in can take this screen away; only touch it if it's still here (an error came back). */
  const run = async job => { setBusy(true); setErr(''); const e = await job(); setBusy(false); if (e) setErr(e); }, send = () => run(() => submitEmail(mode, email.trim(), pw));
  const page = path => () => WebBrowser.openBrowserAsync(SITE + path).catch(() => {});
  return <Shell>
    <View style={{ paddingVertical: 24 }}><Orb orb={ORBS[3]} size={96} /></View>
    <Title>{back ? 'Welcome back' : results ? 'Sign up to see your results' : 'Save your progress'}</Title>
    <Lead>{back ? 'Sign in to pick up where you left off.' : results ? 'Your score is ready. Create an account to see it and keep your answers, streak and plan safe on any device.' : 'Create an account so your streak, journal and plan are kept safe and follow you to any device.'}</Lead>
    <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6 }}>
      <Field placeholder="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" value={email} onChangeText={setEmail} returnKeyType="next" />
      <Field placeholder={signup ? 'Password (8+ characters)' : 'Password'} secureTextEntry autoCapitalize="none" autoComplete={signup ? 'new-password' : 'current-password'} textContentType={signup ? 'newPassword' : 'password'} value={pw} onChangeText={setPw} returnKeyType="go" onSubmitEditing={send} />
      <Err>{err}</Err><Btn disabled={busy} style={{ marginTop: 2 }} onPress={send}>{busy ? 'One moment…' : signup ? 'Create account' : 'Sign in'}</Btn></View>
    <Link onPress={() => { setErr(''); showSignIn(reason, signup ? 'signin' : 'signup'); }}>{signup ? 'Already have an account? Sign in' : 'No account yet? Create one'}</Link>
    <Btn kind="white" disabled={busy} style={{ marginTop: 0 }} icon={<SvgXml xml={GOOGLE} width={20} height={20} />} onPress={() => run(submitGoogle)}>Continue with Google</Btn>
    <Muted size={13} center>Your email stays private. We only use it to sign you in.</Muted>
    <Row style={{ gap: 18 }}><Link size={13} onPress={page('/privacy')}>Privacy</Link><Link size={13} onPress={page('/terms')}>Terms</Link><Link size={13} onPress={() => startOnboarding()}>{back ? 'Take the quiz' : 'Restart the quiz'}</Link></Row>
  </Shell>;
}
function Username() {
  const [v, set] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); setErr(''); const e = await submitUsername(v); setBusy(false); if (e) setErr(e); };
  return <Shell><Title>Pick a username</Title><Lead>It stands in for your real name. You can change it later.</Lead>
    <Field autoFocus maxLength={20} autoCapitalize="none" autoCorrect={false} autoComplete="off" placeholder="e.g. steady_river" value={v} onChangeText={set} onSubmitEditing={send} returnKeyType="go" />
    <Muted size={13} style={{ alignSelf: 'stretch' }}>3–20 characters: lowercase letters, numbers and _</Muted><Err>{err}</Err><Btn disabled={busy} style={{ marginTop: 0 }} onPress={send}>{busy ? 'One moment…' : 'Continue'}</Btn><Link onPress={signOut}>Use a different account</Link></Shell>;
}
export function AuthScreen() {
  const { phase, auth } = useApp();
  if (phase === 'signin') return <SignIn {...auth} />;
  if (phase === 'username') return <Username />;
  if (phase === 'checkemail') return <Shell><View style={{ paddingVertical: 24 }}><Orb orb={ORBS[3]} size={90} /></View><Title>Check your email</Title><Lead>We sent a link to {auth.email}. Open it, then come back here and sign in. Your answers are saved.</Lead><Btn onPress={() => showSignIn('results', 'signin')}>I’ve confirmed it</Btn></Shell>;
  if (phase === 'underage') return <Shell><Title>Sorry</Title><Lead>Untempted is for adults 18 and over.</Lead></Shell>;
  if (phase === 'offline') return <Shell><View style={{ paddingVertical: 24 }}><Orb orb={ORBS[0]} size={90} still locked /></View><Title>Can’t connect</Title><Lead>Untempted couldn’t reach its server. Check your connection, then try again.</Lead><Btn onPress={enterApp}>Try again</Btn></Shell>;
  return <Shell><View style={{ paddingVertical: 30 }}><Orb orb={ORBS[0]} size={90} /></View><Muted>Loading your progress…</Muted></Shell>;
}
