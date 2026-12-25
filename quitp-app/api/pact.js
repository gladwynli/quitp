'use strict';
/* What a chat shows when someone pastes a pact invite link: who is asking, beside their orb.
   untempted.org/p/<code> comes here (see "rewrites" in vercel.json). A chat app reads the tags below; a person
   is sent straight on to the site at /?pact=<code>, where js/pact.js picks the invite up.
   og/pact-<orb id>.png is one picture per orb, 1200 by 630. Redraw them if an orb's colours change.
   Whatever goes wrong in here, the answer is still a page that sends the person on. */

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* Who made the invite and which orb they are on, or null when the code leads nowhere. */
async function inviter(code) {
  const { SUPA_URL, SUPA_KEY } = require('../js/config.js');
  const { ORBS, DAY } = require('../js/data.js');
  const r = await fetch(`${SUPA_URL}/rest/v1/rpc/pact_invite`, {
    method: 'POST', signal: AbortSignal.timeout(2500),
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_code: code }),
  });
  if (!r.ok) return null;
  const row = (await r.json())[0];
  if (!row) return null;
  const days = Math.floor(Math.max(0, Date.now() - Date.parse(row.streak_start)) / DAY);
  return { username: row.username, orb: ([...ORBS].reverse().find(o => days >= o.days) || ORBS[0]).id };
}

module.exports = async (req, res) => {
  /* The code arrives as ?code= from the rewrite; read it from the address too, in case it is passed on as it came. */
  const url = new URL(req.url || '/', 'http://x');
  const raw = String([].concat((req.query && req.query.code) || url.searchParams.get('code') || (/^\/p\/([^/]+)/.exec(url.pathname) || [])[1] || '')[0]);
  const code = /^[a-z0-9]{12}$/i.test(raw) ? raw.toLowerCase() : '';
  let from = null;
  if (code) try { from = await inviter(code); } catch (e) { /* the plain preview */ }

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const origin = /^[a-z0-9.-]+(:\d+)?$/i.test(host) ? `${/^(localhost|127\.)/.test(host) ? 'http' : 'https'}://${host}` : 'https://untempted.org';
  const title = from ? `${from.username} wants to make a pact with you` : 'Make a pact on Untempted';
  const to = code ? `/?pact=${code}` : '/';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
  res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#08080c">
  <meta name="robots" content="noindex">
  <title>${esc(title)}</title>
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Untempted">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="30 days, together · untempted.org">
  <meta property="og:image" content="${origin}/og/pact-${from ? from.orb : 'anchor'}.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta http-equiv="refresh" content="0; url=${to}">
</head>
<body style="background:#08080c;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:48px 20px">
  <a href="${to}" style="color:#a784ff">Open Untempted</a>
</body>
</html>
`);
};
