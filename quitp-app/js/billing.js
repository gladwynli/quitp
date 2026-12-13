'use strict';
/* Membership: the paywall plans, the pay-to-enter gate, and the trip to Stripe Checkout and back.
   Who is a member is decided on the server (the Stripe webhook writes public.memberships). */

const plansHTML = (picked, act) => `<div class="plans">${PLAN_LIST.map(([id, n, price, sub, badge]) =>
  `<button class="plan ${picked === id ? 'on' : ''}" type="button" data-act="${act}" data-v="${id}">${badge ? `<em>${badge}</em>` : ''}<b>${n}</b><span class="price">${price}</span><small>${sub}</small></button>`).join('')}</div>`;

let gatePlan = DEFAULT_PLAN;

/* Run once the signed-in user's data is loaded. Resolves true when they may use the app;
   otherwise it has put the gate (or a redirect to Stripe) in front of it. */
async function checkMembership() {
  const back = new URLSearchParams(location.search).get('checkout');
  if (back) history.replaceState(null, '', location.pathname);
  if (!PAYMENTS_LIVE) return true;                                    // payments not switched on yet (see config.js)
  let m;
  try { m = await DB.membership(); } catch (e) { return true; }      // can't reach the server: don't lock people out of their own data
  if (isMember(m)) { ME.member = m; return true; }
  ME.member = null;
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
    if (isMember(m)) {
      ME.member = m;
      closeAll(); go('home');
      toast(`Welcome, ${S.name || ME.username}. You’re a member.`);
      return true;
    }
  }
  showGate('We couldn’t confirm your payment yet. If you paid, give it a minute and reload.');
  return false;
}

function showGate(msg = '') {
  gatePlan = validPlan(S.plan);
  closeAll();
  openOverlay(authShell(`
    <h1 class="display">Become a member</h1>
    <p class="lead">Pick a plan to open Untempted.</p>
    <ul class="paylist">${['The 30-day challenge, stage by stage', 'Live streak timer and orbs', 'Panic Button and breathing', 'Lessons, journal and Unwrapped'].map(t => `<li>${icon('check', 16)}${t}</li>`).join('')}</ul>
    ${plansHTML(gatePlan, 'gate-plan')}
    <p class="errtx" role="alert">${esc(msg)}</p>
    <button class="btn violet" data-act="pay">Continue to payment</button>
    <p class="muted sm">Secure checkout by Stripe. Subscriptions renew until you cancel.</p>
    <button class="link" data-act="sign-out">Sign out</button>`), 'full auth gate locked');
}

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
  'gate-plan': el => { gatePlan = el.dataset.v; $$('.plan', el.closest('.ov')).forEach(b => b.classList.toggle('on', b === el)); },
  pay: async el => { el.disabled = true; await startCheckout(gatePlan); el.disabled = false; },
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
