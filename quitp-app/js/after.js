'use strict';
/* The "after" page (after.html): the "email it to yourself" form. The address goes to the after-email function
   (supabase/functions/after-email), which keeps it and sends one email with the link to the site. */

/* The address as the server will keep it, or '' when it can't be one. The server checks the same way. */
function afterEmail(raw) {
  const e = String(raw || '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : '';
}

/* Which ad brought the person here: ?src= in the address (letters, digits, - and _), else "after". */
function afterSource(search) {
  const s = new URLSearchParams(search || '').get('src') || '';
  return /^[a-z0-9_-]{1,32}$/i.test(s) ? s.toLowerCase() : 'after';
}

/* What the page says for each answer the function can give, other than "sent". */
const AFTER_SAYS = {
  bad_email: 'That email doesn’t look right. Check it and try again.',
  slow_down: 'Too many tries from here. Wait a little and try again.',
  send_failed: 'Couldn’t send it just now. Try again in a minute.',
};

if (typeof module !== 'undefined') module.exports = { afterEmail, afterSource, AFTER_SAYS };

if (typeof document !== 'undefined') (() => {
  const form = document.getElementById('later');
  const input = document.getElementById('laterEmail');
  const button = form.querySelector('button[type=submit]');
  const hint = document.getElementById('laterHint');
  const sent = document.getElementById('sent');
  const usual = hint.textContent;

  const say = (text, bad) => { hint.textContent = text; hint.classList.toggle('bad', !!bad); };
  input.addEventListener('input', () => { if (hint.classList.contains('bad')) say(usual, false); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const email = afterEmail(input.value);
    if (!email) { say(AFTER_SAYS.bad_email, true); input.focus(); return; }

    button.disabled = true; button.textContent = 'Sending…';
    let answer = {};
    try {
      const r = await fetch(`${SUPA_URL}/functions/v1/after-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPA_KEY },
        body: JSON.stringify({ email, source: afterSource(location.search), website: form.website.value }),
        signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(15000) : undefined,
      });
      answer = await r.json().catch(() => ({}));
    } catch { answer = { error: 'send_failed' }; }
    button.disabled = false; button.textContent = 'Send';

    if (answer.sent) { form.hidden = true; sent.hidden = false; return; }
    say(AFTER_SAYS[answer.error] || AFTER_SAYS.send_failed, true);
  });

  document.getElementById('again').addEventListener('click', () => {
    sent.hidden = true; form.hidden = false; say(usual, false);
    input.value = ''; input.focus();
  });
})();
