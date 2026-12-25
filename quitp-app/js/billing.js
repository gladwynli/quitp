'use strict';
/* Membership: the paywall plans, the pay-to-enter gate, and the trip to Stripe Checkout and back.
   Who is a member is decided on the server (the Stripe webhook writes public.memberships). */

let gatePlan = DEFAULT_PLAN;
let gateSecond = false;      // back after leaving Checkout without paying: a plan's SECOND_PRICE, if it has one (sync.js)

/* What the plan charges each period (Yearly's card shows it per month, so this is not the price on the card). */
const planCharge = id => (gateSecond && SECOND_PRICE[id]) || PLAN_LIST.find(p => p[0] === id)[5];

const plansHTML = (picked, act) => `<div class="plans">${PLAN_LIST.map(([id, n, price, sub, badge, , was]) => {
  const low = gateSecond && SECOND_PRICE[id];
  return `<button class="plan ${picked === id ? 'on' : ''}" type="button" data-act="${act}" data-v="${id}">${low ? '<em>Your price</em>' : badge ? `<em>${badge}</em>` : ''}<b>${n}</b><span class="price">${low || price}</span><small>${low ? `<s>${price}</s> · ` : was ? `<s>${was}</s> ` : ''}${sub}</small></button>`;
}).join('')}</div>`;

/* Right under the button, one short line each: the refund the Terms promise, the privacy promise (privacy.html says
   the same: no ads, no analytics or tracking cookies, data not sold), then exactly what the chosen plan charges. */
const chargeLine = id => `<p class="refund">${icon('check', 16)}<b>Not for you? Full refund within 14 days.</b></p>
  <p class="priv">${icon('lock', 14)}<span>No ads, no tracking, data never sold.</span></p>
  <p class="amount">${planCharge(id)} today, renews ${id === 'year' ? 'yearly' : 'monthly'}. Cancel anytime.</p>`;

/* Run once the signed-in user's data is loaded. Resolves true when they may use the app;
   otherwise it has put the gate (or a redirect to Stripe) in front of it. */
async function checkMembership() {
  const back = new URLSearchParams(location.search).get('checkout');
  if (back) history.replaceState(null, '', location.pathname);
  if (!PAYMENTS_LIVE) { pactOnEntry(); return true; }                 // payments not switched on yet (see config.js)
  let m;
  try { m = await DB.membership(); } catch (e) { return true; }      // can't reach the server: don't lock people out of their own data
  if (isMember(m)) { ME.member = m; pactOnEntry(); return true; }     // in: load their pact, and seat them if a friend's link brought them here
  ME.member = null;
  gateSecond = secondOffer(m);
  if (back === 'success') return confirmPayment();
  showGate(back === 'cancel' ? 'Payment cancelled. Nothing was charged.' : '');
  return false;
}

/* Back from a paid Checkout: Stripe tells the server a moment later, so wait for it. */
async function confirmPayment() {
  closeAll();
  openOverlay(authShell(`${orbHTML(ORBS[0], 90)}<p class="muted">Confirming your payment…</p>`), 'full auth locked');
  for (let n = 0; n < 16; n++) {
    await new Promise(r => setTimeout(r, 1500));
    let m = null;
    try { m = await DB.membership(); } catch (e) { /* try again */ }
    if (isMember(m)) return welcomeMember(m);
  }
  showGate('We couldn’t confirm your payment yet. If you paid, give it a minute and reload.');
  return false;
}

/* Membership has just started: off the paywall and into the app, with a line that says so. */
function welcomeMember(m, msg = `Welcome, ${S.name || ME.username}. You’re a member.`, opts) {
  ME.member = m;
  closeAll(); go('home');
  toast(msg, opts);
  pactOnEntry();
  return true;
}

function showGate(msg = '') {
  gatePlan = validPlan(S.plan);
  const ahead = quitDate() > Date.now();
  /* What they said they want back, in the order they tapped it on the goals step. Three keep the list short and the
     pay button high. Someone who picked none sees what the app has instead. */
  const want = (S.goals || []).map(i => GOALS[i]).filter(Boolean).slice(0, 3);
  closeAll();
  /* The top repeats the plan step people have just seen, date and all. No "Free" as a headline: next to prices it reads as the cost. */
  openOverlay(authShell(`
    ${ahead
      ? `<h1 class="display">${S.name ? esc(S.name) + ', your' : 'Your'} <span class="nb">30-day</span> plan is ready.</h1>
    <p class="lead">You could be free by</p><div class="plan-date">${fmtDate(quitDate())}</div>`
      : `<h1 class="display">Keep your streak going</h1>
    <p class="lead">Become a member to keep using Untempted.</p>`}
    ${want.length
      ? `<div class="want"><p class="sect">What you want back</p><ul class="paylist">${want.map(([g]) => `<li>${icon('check', 16)}${g}</li>`).join('')}</ul></div>`
      : `<ul class="paylist">${['The 30-day plan, one stage at a time', 'A streak you can watch grow', 'A Panic Button for the worst minute', 'Short lessons and a journal'].map(t => `<li>${icon('check', 16)}${t}</li>`).join('')}</ul>`}
    ${plansHTML(gatePlan, 'gate-plan')}
    <p class="errtx" role="alert">${esc(msg)}</p>
    <button class="btn violet" data-act="pay">Continue to payment</button>
    <div class="charge">${chargeLine(gatePlan)}</div>
    <p class="muted sm">Secure checkout by Stripe · <a class="link sm" href="/terms" target="_blank" rel="noopener">Terms</a> · <a class="link sm" href="/privacy" target="_blank" rel="noopener">Privacy</a></p>
    <p class="muted sm"><button class="link sm" data-act="gate-code">I have a code</button></p>
    <p class="muted sm">Paid on another account? <button class="link sm" data-act="sign-out">Sign out</button></p>`), 'full auth gate locked');
}

/* A code that makes membership free (FOUNDER). The server checks it with Stripe and opens a Checkout that totals $0;
   finishing that gives the one-off membership, kept for good. Stripe counts the uses. */
async function applyCode(form) {
  const code = form.gateCode.value.trim(), btn = $('button', form), err = $('#codeErr');
  if (!code) return form.gateCode.focus();
  btn.disabled = true; err.textContent = '';
  try {
    const { membership, url } = await DB.billing('checkout', null, code);
    // A free code: nothing to pay, so straight in. The line stays up longer than usual: it is the only receipt they see.
    if (isMember(membership)) return welcomeMember(membership, 'Code accepted. Lifetime access for\u00a0$0.', { ms: 6000 });
    location.href = url;
  } catch (e) {
    if (e.message === 'already_member') return checkMembership();
    btn.disabled = false;
    err.textContent = e.message === 'bad_code' ? 'That code isn’t valid.' : 'Couldn’t check that code. Try again.';
  }
}
document.addEventListener('submit', e => { if (e.target.id === 'codeForm') { e.preventDefault(); applyCode(e.target); } });

/* Sends the browser to Stripe Checkout for the chosen plan. */
async function startCheckout(plan) {
  try {
    const { url } = await DB.billing('checkout', validPlan(plan));
    location.href = url;
  } catch (e) {
    if (e.message === 'already_member') return checkMembership();
    showGate('Couldn’t open the payment page. Try again.');
  }
}

/* One line for the Profile tab. A monthly membership opens a sheet where it can be cancelled, or kept after all. */
function membershipLine() {
  const info = membershipInfo(ME && ME.member);
  if (!info) return '';
  const when = info.kind === 'life' ? 'Yours for good' : `${info.kind === 'ends' ? 'Ends' : 'Renews'} ${fmtDate(info.until)}`;
  const tx = `<span class="item-tx"><b>Membership</b><small>${info.name} · ${when}</small></span>`;
  return info.kind === 'life' ? `<div class="item">${tx}</div>` : `<button class="item" data-act="membership">${tx}${icon('chev', 18)}</button>`;
}

/* Cancels a monthly membership at the end of the paid period ('end'), or undoes that ('resume'). */
async function changeRenewal(el, action, done) {
  el.disabled = true;
  try {
    const { membership } = await DB.billing(action);
    ME.member = membership;
    closeOverlay(el.closest('.ov')); render(true); toast(done(membership));
  } catch (e) { el.disabled = false; toast('Couldn’t update your membership. Try again.'); }
}

Object.assign(ACT, {
  'gate-plan': el => {
    const ov = el.closest('.ov');
    gatePlan = el.dataset.v;
    $$('.plan', ov).forEach(b => b.classList.toggle('on', b === el));
    $('.charge', ov).innerHTML = chargeLine(gatePlan);
  },
  pay: async el => { el.disabled = true; await startCheckout(gatePlan); el.disabled = false; },
  'gate-code': el => {
    el.closest('p').outerHTML = `<form id="codeForm" class="code-row"><input id="gateCode" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Code"><button class="btn ghost">Apply</button></form><p class="errtx" id="codeErr" role="alert"></p>`;
    $('#gateCode').focus();
  },
  membership: () => {
    const info = membershipInfo(ME && ME.member);
    if (!info || info.kind === 'life') return;
    const day = fmtDate(info.until);
    openOverlay(sheet(info.kind === 'ends'
      ? `<h2>Your membership ends ${day}</h2>
      <p class="muted">You won’t be charged again, and you keep full access until then. Changed your mind?</p>
      <button class="btn violet" data-act="member-keep">Keep my membership</button><button class="btn ghost" data-act="close">Close</button>`
      : `<h2>Cancel your membership?</h2>
      <p class="muted">You won’t be charged again. You keep full access until ${day}.</p>
      <button class="btn red" data-act="member-end">Cancel membership</button><button class="btn ghost" data-act="close">Keep it</button>`), 'sheet');
  },
  'member-end': el => changeRenewal(el, 'end', m => `Cancelled. You have access until ${fmtDate(m.current_period_end)}.`),
  'member-keep': el => changeRenewal(el, 'resume', () => 'Your membership continues.'),
});
