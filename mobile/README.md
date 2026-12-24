# Untempted: mobile app (prototype)

A native version of `../quitp-app` for iPhone and Android, made with Expo SDK 58. It runs in Expo Go.
It uses the same Supabase project as the website, so accounts, streaks and journals are shared. **There is no separate test database: signing up here makes a real account.**

## Run it on your phone

1. Install **Expo Go** from the App Store or Play Store.
2. `cd mobile`, then `npm install`, then `npm start`.
3. Scan the QR code (iPhone: with the Camera app. Android: from inside Expo Go). Phone and computer need the same Wi-Fi; if that doesn't work, use `npm run tunnel`.

## Google sign-in

Email sign-in works as it is. Google has to be told where to send people back to: in Supabase, under Authentication → URL Configuration → Redirect URLs, add the `exp://<your computer's address>:8081/--/auth` address the app is running on.
`exp://**` would cover every address, but it also allows any other Expo project as a redirect on the live project, so remove it when you're done. A real build uses `untempted://auth` instead.

## How it fits with the website

- **Shared, not copied:** content, streak rules, saving and settings are imported from `../quitp-app/js` (`data.js`, `logic.js`, `sync.js`, `config.js`), and lesson audio from `../quitp-app/audio`. Change them there and both change.
- **Rebuilt for phones:** every screen, in `src/`. A few small sums are repeated because the website's files that hold them also touch the page: the streak helpers in `src/store.js`, `uwStats` in `src/unwrapped.js`, the icons in `src/icons.js`.
- **Sounds:** `assets/sounds` are recordings of the website's generated rain, ocean and wind.

## Not in the prototype

- **Paywall.** Nobody is locked out and nothing is sold here. Existing memberships show in Profile. Apple and Google have their own rules for selling memberships inside an app, so this needs a decision before a store release.
- **Community.** The website has it switched off, so it wasn't ported.
