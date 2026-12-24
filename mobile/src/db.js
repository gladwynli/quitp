/* Every network call the app makes: the phone's version of quitp-app/js/supa.js, on the same Supabase project. */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createClient } from '@supabase/supabase-js';
import { SUPA_URL, SUPA_KEY } from '../../quitp-app/js/config';

/* Phones have no WebCrypto. Without it the sign-in handshake (PKCE) would fall back to weak random numbers. */
if (Platform.OS !== 'web' && !(globalThis.crypto && globalThis.crypto.subtle)) {
  const own = globalThis.crypto || {};
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {
    getRandomValues: own.getRandomValues ? own.getRandomValues.bind(own) : Crypto.getRandomValues,
    randomUUID: Crypto.randomUUID,
    subtle: { digest: (alg, data) => Crypto.digest(typeof alg === 'string' ? alg : alg.name, data) },
  } });
}

WebBrowser.maybeCompleteAuthSession();

export const SITE = 'https://untempted.org';
export const client = createClient(SUPA_URL, SUPA_KEY, {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
});

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const session = async () => must(await client.auth.getSession()).session;
const uid = async () => { const s = await session(); if (!s) throw new Error('not_signed_in'); return s.user.id; };

export const DB = {
  session,
  /* → true once signed in, false when the person closed the browser first. The address it comes back to
     (exp://… in Expo Go) has to be on Supabase's list of allowed redirects: see mobile/README.md. */
  async signInGoogle() {
    const redirectTo = Linking.createURL('auth');
    const { url } = must(await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } }));
    const back = await WebBrowser.openAuthSessionAsync(url, redirectTo);
    if (back.type !== 'success') return false;
    const { code } = Linking.parse(back.url).queryParams || {};
    if (!code) throw new Error('google_failed');
    must(await client.auth.exchangeCodeForSession(String(code)));
    return true;
  },
  /* → true when signed in straight away, false when Supabase wants the email confirmed first. */
  async signUpEmail(email, password) {
    return !!must(await client.auth.signUp({ email, password, options: { emailRedirectTo: SITE + '/' } })).session;
  },
  async signInEmail(email, password) { must(await client.auth.signInWithPassword({ email, password })); },
  async signOut() { must(await client.auth.signOut({ scope: 'local' })); },      // this phone only: the website stays signed in

  /* → { profile, state, version } or null when the user has no profile yet. */
  async loadMe() {
    const id = await uid();
    const profile = must(await client.from('profiles').select('id, username, streak_start, start_set').eq('id', id).maybeSingle());
    if (!profile) return null;
    const row = must(await client.from('user_state').select('data, version').eq('user_id', id).single());
    return { profile, state: row.data, version: row.version };
  },
  async createProfile(username, age) { must(await client.rpc('create_profile', { p_username: username, p_age: age })); },
  async setStart(ms) { return Date.parse(must(await client.rpc('set_start', { p_at: new Date(ms).toISOString() }))); },
  async resetStreak() { return Date.parse(must(await client.rpc('reset_streak'))); },
  async saveState(data, expected) { return must(await client.rpc('save_state', { p_data: data, p_expected: expected })); },
  async setUsername(u) { must(await client.from('profiles').update({ username: u }).eq('id', await uid())); },
  async deleteMe() { must(await client.rpc('delete_me')); },

  async membership() {
    return must(await client.from('memberships').select('plan, status, current_period_end, cancel_at_period_end').eq('user_id', await uid()).maybeSingle());
  },
  /* 'end' stops a subscription at the end of the paid period, 'resume' undoes that, 'cancel' stops it now (account deletion). */
  async billing(action) {
    const { data, error } = await client.functions.invoke('billing', { body: { action } });
    if (error) throw new Error('billing_failed');
    return data;
  },
};
