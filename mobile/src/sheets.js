/* Everything that slides up from the bottom. Each gets onClose from the overlay host. */
import React, { useState } from 'react';
import { View } from 'react-native';
import { DAY_NOTES, ORBS, QUIZ, TRIGGERS } from '../../quitp-app/js/data';
import { membershipInfo } from '../../quitp-app/js/sync';
import { C } from './theme';
import { Btn, Chip, Field, Icon, Item, Muted, Orb, T, u } from './ui';
import { app, challengeDay, challengeDone, changeRenewal, changeUsername, closeAll, days, deleteAccount, fmtDate, logRelapse, markTodo, open, save, streakDays, toast, buzz } from './store';
import { Moods } from './tabs';

const H = p => <T round w={800} size={22} accessibilityRole="header" style={{ marginTop: 8, marginBottom: 6 }} {...p} />;
const Label = p => <T w={600} size={13} color={C.muted} style={{ marginTop: 14, marginHorizontal: 2 }} {...p} />;
const Heart = () => <View style={{ alignSelf: 'center', width: 72, height: 72, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(232,65,47,.22)' }}><Icon name="heart" size={30} color={C.pink} /></View>;
/* A button that waits for its work and can't be pressed twice. */
function Busy({ run, ...p }) {
  const [busy, set] = useState(false);
  return <Btn {...p} disabled={busy} onPress={async () => { set(true); try { await run(); } finally { set(false); } }} />;
}

export function RelapseSheet({ onClose }) {
  const [trigger, pick] = useState(''), [note, setNote] = useState('');
  return <><H>Log a relapse?</H>
    <Muted size={15}>A relapse doesn’t erase the {days(streakDays())} you just did. Log it honestly and start again from now.</Muted>
    <Label>What set it off? (optional)</Label>
    <View style={u.chips}>{TRIGGERS.map(t => <Chip key={t} on={trigger === t} onPress={() => pick(trigger === t ? '' : t)}>{t}</Chip>)}</View>
    <Field multiline rows={2} maxLength={300} value={note} onChangeText={setNote} placeholder="Anything you want to remember about it (optional)" />
    <Btn kind="red" onPress={() => logRelapse(trigger || 'Something else', note.trim())}>I relapsed</Btn><Btn kind="ghost" onPress={onClose}>I’m still going</Btn></>;
}
export function PanicSheet({ onClose }) {
  const swap = Comp => () => { onClose(); open(Comp, {}, 'sheet'); };
  return <><H>Let’s get through the next minute</H><Muted size={15}>Pick one. Any of them is better than staying where you are.</Muted><View style={{ marginTop: 6 }}>
    <Item lone icon="pen" tint={C.cyan} title="Write it down" sub="Name the urge and what set it off" onPress={swap(JournalSheet)} />
    <Item lone icon="heart" tint={C.pink} title="Read my why" sub="In your own words" onPress={swap(ReasonsSheet)} />
    <Item lone icon="check" tint={C.green} title="It passed" sub="Log the win and carry on" onPress={() => { buzz('success'); closeAll(); toast('Urge beaten. That’s how it’s done.'); }} /></View></>;
}
export function JournalSheet({ onClose }) {
  const [mood, setMood] = useState(3), [text, setText] = useState('');
  return <><H>New entry</H><Moods picked={mood} onPick={setMood} />
    <Field multiline rows={5} maxLength={1000} style={{ marginTop: 10 }} value={text} onChangeText={setText} placeholder="What happened today? What helped?" />
    <Btn onPress={() => {
      if (!text.trim()) return toast('Write a line or two first');
      app.S.journal.unshift({ id: 'j' + Date.now(), at: Date.now(), mood, text: text.trim() }); markTodo('journal'); onClose(); toast('Entry saved');
    }}>Save entry</Btn></>;
}
export function ReasonsSheet({ onClose }) {
  return <><Heart /><H center style={{ marginTop: 14 }}>Why you started</H><View style={u.quote}><T round w={600} size={20} center>{app.S.reasons || 'You haven’t written it yet.'}</T></View>
    <Btn kind="ghost" onPress={() => { onClose(); open(DetailsSheet, {}, 'sheet'); }}>Edit</Btn><Btn onPress={onClose}>I remember</Btn></>;
}
export function DaySheet({ n, onClose }) {
  const o = ORBS.find(x => x.days === n), earned = streakDays() >= n;
  return <>{o ? <View style={{ alignItems: 'center', paddingVertical: 20 }}><Orb orb={o} size={72} still locked={!earned} /></View> : null}
    <H center>Day {n}{o && earned ? ` · ${o.name}` : ''}</H><View style={u.quote}><T round w={600} size={20} center>{DAY_NOTES[n - 1]}</T></View>
    {o && !earned ? <Muted size={13} center>Finish today to earn the {o.name} orb.</Muted> : null}
    <Btn onPress={onClose}>{n === challengeDay() && !challengeDone() ? 'Keep going' : 'Close'}</Btn></>;
}
export function DetailsSheet({ onClose }) {
  const { S } = app, [name, setName] = useState(S.name), [age, setAge] = useState(S.age ? String(S.age) : ''), [why, setWhy] = useState(S.reasons);
  return <><H>Your details</H><Field label="Name" maxLength={24} value={name} onChangeText={setName} /><Field label="Age" keyboardType="number-pad" maxLength={2} value={age} onChangeText={setAge} />
    <Field label="Why are you quitting?" multiline maxLength={300} value={why} onChangeText={setWhy} />
    <Btn onPress={() => {
      const T2 = app.S;
      T2.name = name.trim() || T2.name; T2.age = Math.max(18, Math.min(99, Number(age) || T2.age)); T2.reasons = why.trim() || T2.reasons;
      save(); onClose(); toast('Saved');
    }}>Save</Btn></>;
}
export function UsernameSheet({ onClose }) {
  const [v, set] = useState(app.ME ? app.ME.username : '');
  return <><H>Username</H><Muted>It stands in for your real name. 3–20 lowercase letters, numbers or _.</Muted>
    <Field placeholder="Username" style={{ marginTop: 10 }} maxLength={20} autoCapitalize="none" autoCorrect={false} value={v} onChangeText={set} /><Busy run={async () => { if (await changeUsername(v)) onClose(); }}>Save</Busy></>;
}
export function MembershipSheet({ onClose }) {
  const m = membershipInfo(app.ME && app.ME.member);
  if (!m) return null;
  const ends = m.kind === 'ends', day = fmtDate(m.until), go = async () => { if (await changeRenewal(ends ? 'resume' : 'end')) onClose(); };
  return <><H>{ends ? `Your membership ends ${day}` : 'Cancel your membership?'}</H>
    <Muted size={15}>{ends ? 'You won’t be charged again, and you keep full access until then. Changed your mind?' : `You won’t be charged again. You keep full access until ${day}.`}</Muted>
    <Busy kind={ends ? 'violet' : 'red'} run={go}>{ends ? 'Keep my membership' : 'Cancel membership'}</Busy><Btn kind="ghost" onPress={onClose}>{ends ? 'Close' : 'Keep it'}</Btn></>;
}
export function DeleteSheet({ onClose }) {
  const m = app.ME && app.ME.member;
  return <><H>Delete your account?</H><Muted size={15}>This permanently deletes your account and everything in it: your streak, journal and check-ins, here and on the website.{m && m.plan !== 'life' ? ' Your membership is cancelled.' : ''} It can’t be undone.</Muted>
    <Busy kind="red" run={deleteAccount}>Delete everything</Busy><Btn kind="ghost" onPress={onClose}>Cancel</Btn></>;
}
export function HabitSheet({ onClose, then }) {
  const [h, set] = useState({});
  return <><H>Two quick questions</H><Muted size={15}>Unwrapped works its numbers out from these. Think back to before you started.</Muted>
    {QUIZ.filter(q => q.habit).map(q => <View key={q.habit}><Label>{q.q}</Label><View style={u.chips}>{q.a.map(([t], i) => <Chip key={t} on={h[q.habit] === q.vals[i]} onPress={() => set({ ...h, [q.habit]: q.vals[i] })}>{t}</Chip>)}</View></View>)}
    <Btn onPress={() => { if (!h.perWeek || !h.minutes) return toast('Answer both to continue'); app.S.habit = h; save(); onClose(); then(); }}>Show my Unwrapped</Btn></>;
}
