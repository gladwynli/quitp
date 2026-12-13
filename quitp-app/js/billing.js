'use strict';
/* Membership: the paywall plans, the pay-to-enter gate, and the trip to Stripe Checkout and back.
   Who is a member is decided on the server (the Stripe webhook writes public.memberships). */

const PLAN_LIST = [['year', 'Yearly', '$29.99', '$2.50 / month', 'Best value'], ['month', 'Monthly', '$9.99', 'Billed monthly', ''], ['life', 'Lifetime', '$49.99', 'Pay once', '']];
const plansHTML = (picked, act) => `<div class="plans">${PLAN_LIST.map(([id, n, price, sub, badge]) =>
  `<button class="plan ${picked === id ? 'on' : ''}" type="button" data-act="${act}" data-v="${id}">${badge ? `<em>${badge}</em>` : ''}<b>${n}</b><span class="price">${price}</span><small>${sub}</small></button>`).join('')}</div>`;

let gatePlan = 'year';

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
  if (PLAN_LIST.some(p => p[0] === S.plan)) gatePlan = S.plan;
  closeAll();
  openOverlay(authShell(`
    <h1 class="display">Become a member</h1>
    <p class="lead">Pick a plan to open Untempted.</p>
    ${plansHTML(gatePlan, 'gate-plan')}
    <p class="errtx" role="alert">${esc(msg)}</p>
    <button class="btn violet" data-act="pay">Continue to payment</button>
    <p class="muted sm">Secure checkout by Stripe. Subscriptions renew until you cancel.</p>
    <button class="link" data-act="sign-out">Sign out</button>`), 'full auth gate locked');
}

/* Sends the browser to Stripe Checkout for the chosen plan. */
async function startCheckout(plan) {
  try {
    const { url } = await DB.billing('checkout', plan);
    location.href = url;
  } catch (e) {
    if (e.message === 'already_member') return checkMembership();
    showGate('Couldn’t open the payment page. Try again.');
  }
}

/* One line for the Profile tab. */
function membershipLine() {
  const m = ME && ME.member;
  if (!m) return '';
  const name = (PLAN_LIST.find(p => p[0] === m.plan) || [])[1] || 'Member';
  const until = m.plan === 'life' || !m.current_period_end ? 'Yours for good' : `Renews ${fmtDate(m.current_period_end)}`;
  return `<div class="item"><span class="item-tx"><b>Membership</b><small>${name} · ${until}</small></span></div>`;
}

Object.assign(ACT, {
  'gate-plan': el => { gatePlan = el.dataset.v; $$('.plan', el.closest('.ov')).forEach(b => b.classList.toggle('on', b === el)); },
  pay: async el => { el.disabled = true; await startCheckout(gatePlan); el.disabled = false; },
});
