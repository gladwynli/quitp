/* Colours and type, from :root in quitp-app/styles.css. */
export const C = {
  bg: '#08080c', surface: '#0b0b11', card: '#18181e', card2: 'rgba(255,255,255,.09)', line: 'rgba(255,255,255,.1)',
  muted: 'rgba(255,255,255,.62)', soft: 'rgba(255,255,255,.86)', violet: '#7b45ee', violet2: '#a784ff',
  red: '#e8412f', pink: '#ff8a7c', cyan: '#43dcf0', green: '#3ddc97', gold: '#f5c451', sheet: '#14141c',
};
export const PAD = 18;
export const FONTS = {
  'Geist-400': require('../assets/fonts/Geist-400.ttf'), 'Geist-600': require('../assets/fonts/Geist-600.ttf'),
  'Geist-700': require('../assets/fonts/Geist-700.ttf'), 'Geist-800': require('../assets/fonts/Geist-800.ttf'),
  'Nunito-600': require('../assets/fonts/Nunito-600.ttf'), 'Nunito-700': require('../assets/fonts/Nunito-700.ttf'),
  'Nunito-800': require('../assets/fonts/Nunito-800.ttf'), 'GeistMono-500': require('../assets/fonts/GeistMono-500.ttf'),
  Anton: require('../assets/fonts/Anton.ttf'),
};
export const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
/* #rrggbb with an opacity from 0 to 1. */
export const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
