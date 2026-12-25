// One-off setup for a Stripe account or sandbox: creates the Untempted prices and the webhook.
// Safe to run again; it skips anything that already matches, replaces a price whose amount changed here,
// and switches off prices that are no longer on sale.
//
//   STRIPE_SECRET_KEY=sk_test_… node scripts/stripe-setup.mjs https://<ref>.supabase.co/functions/v1/stripe-webhook
//
// Prints the webhook signing secret once, when the webhook is first created.

const KEY = process.env.STRIPE_SECRET_KEY;
const hookUrl = process.argv.slice(2).find(a => !a.startsWith('--'));   // not "--live"
if (!KEY) { console.error('Set STRIPE_SECRET_KEY'); process.exit(1); }
if (/^(sk|rk)_live_/.test(KEY) && !process.argv.includes('--live')) { console.error('That is a live key. Pass --live if you mean it.'); process.exit(1); }

function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v == null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v, key, out); else out.append(key, String(v));
  }
  return out;
}
async function stripe(method, path, params = {}) {
  const body = form(params);
  const res = await fetch('https://api.stripe.com/v1' + path + (method === 'GET' && [...body].length ? '?' + body : ''), {
    method, headers: { Authorization: `Bearer ${KEY}` }, body: method === 'GET' ? undefined : body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${json.error?.message}`);
  return json;
}

const PRICES = [
  { lookup: 'quitp_month', nickname: 'Monthly', amount: 999, recurring: { interval: 'month' } },
  { lookup: 'quitp_year', nickname: 'Yearly', amount: 3999, recurring: { interval: 'year' } },
  // Lifetime is off the paywall (Yearly replaced it), but billing still accepts it from a page opened before the change.
  { lookup: 'quitp_life', nickname: 'Lifetime', amount: 4900 },
  // Lifetime for someone who opened Checkout before and didn't pay (billing picks it; the app shows SECOND_PRICE).
  { lookup: 'quitp_life_second', nickname: 'Lifetime, second offer', amount: 3900 },
];
const RETIRED = [];                                // lookup keys no longer on sale: switched off if found

const existing = (await stripe('GET', '/prices', { lookup_keys: [...PRICES.map(p => p.lookup), ...RETIRED], active: true })).data;
let product = existing[0]?.product;
if (!product) {
  const found = (await stripe('GET', '/products/search', { query: "metadata['app']:'quitp'" })).data[0];
  product = (found ?? await stripe('POST', '/products', { name: 'Untempted membership', metadata: { app: 'quitp' } })).id;
}
// Checkout refuses a product with no tax code when Managed Payments is on (the default on new accounts).
// txcd_10103000 is "Software as a service (SaaS) - personal use".
await stripe('POST', `/products/${product}`, { name: 'Untempted membership', tax_code: 'txcd_10103000' });
for (const p of PRICES) {
  const have = existing.find(e => e.lookup_key === p.lookup);
  const same = have && have.unit_amount === p.amount && have.currency === 'usd' && (have.recurring?.interval ?? null) === (p.recurring?.interval ?? null);
  if (same) { console.log(`price ${p.lookup}: exists (${have.id})`); continue; }
  // A Stripe price can't change its amount: make a new one, move the lookup key to it, switch the old one off.
  const made = await stripe('POST', '/prices', { product, currency: 'usd', unit_amount: p.amount, nickname: p.nickname, lookup_key: p.lookup, transfer_lookup_key: true, recurring: p.recurring });
  if (have) await stripe('POST', `/prices/${have.id}`, { active: false });
  console.log(`price ${p.lookup}: ${have ? `replaced ${have.unit_amount} with ${p.amount}` : 'created'} (${made.id})`);
}
for (const old of existing.filter(e => RETIRED.includes(e.lookup_key))) {
  await stripe('POST', `/prices/${old.id}`, { active: false });
  console.log(`price ${old.lookup_key}: switched off (${old.id})`);
}

if (hookUrl) {
  const hooks = (await stripe('GET', '/webhook_endpoints', { limit: 100 })).data;
  if (hooks.some(h => h.url === hookUrl)) console.log('webhook: exists (its signing secret is in the Stripe dashboard)');
  else {
    const hook = await stripe('POST', '/webhook_endpoints', {
      url: hookUrl,
      enabled_events: ['checkout.session.completed', 'customer.subscription.updated', 'customer.subscription.deleted'],
    });
    console.log('webhook: created');
    console.log('STRIPE_WEBHOOK_SECRET=' + hook.secret);
  }
} else console.log('webhook: skipped (no URL given)');
