/* The three background sounds. The website makes them live with Web Audio, which phones don't have in React Native, so these
   are one-minute recordings of exactly that (buildSound in quitp-app/js/features.js), with the end faded into the start. */
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { toast } from './store';

const FILES = { rain: require('../assets/sounds/rain.m4a'), ocean: require('../assets/sounds/ocean.m4a'), wind: require('../assets/sounds/wind.m4a') };
let live = null;

/* Play even when the phone's ring switch is on silent: somebody pressed play. */
export const audible = () => setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
export const playing = () => live && live.id;
export function stopSound() { if (live) { live.player.pause(); live.player.remove(); live = null; } }
export function toggleSound(id) {
  const was = playing();
  stopSound();
  if (was === id) return;
  try {
    audible();
    const player = createAudioPlayer(FILES[id]);
    player.loop = true; player.play();
    live = { id, player };
  } catch (e) { toast('Couldn’t play this sound'); }
}
