// Small Stripe client over fetch, so the functions carry no SDK. Throws Error(message) on a non-2xx reply.

const KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';

/** Flattens { a: { b: 1 }, c: [2] } into Stripe's form encoding: a[b]=1&c[0]=2 */
function form(obj: Record<string, unknown>, prefix = '', out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripe(method: 'GET' | 'POST' | 'DELETE', path: string, params: Record<string, unknown> = {}) {
  if (!KEY) throw new Error('STRIPE_SECRET_KEY is not set');
  const body = form(params);
  const url = 'https://api.stripe.com/v1' + path + (method === 'GET' && [...body].length ? '?' + body : '');
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? `Stripe ${res.status}`);
  return json;
}

/** Checks a webhook's Stripe-Signature header against the raw body. */
export async function verifyWebhook(raw: string, header: string | null, secret: string, toleranceSec = 300): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sent = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sent.length || Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${raw}`)));
  const want = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  return sent.some((sig) => {
    if (sig.length !== want.length) return false;
    let diff = 0;                                  // compare without stopping early
    for (let i = 0; i < want.length; i++) diff |= sig.charCodeAt(i) ^ want.charCodeAt(i);
    return diff === 0;
  });
}

/** Price lookup keys, created by scripts/stripe-setup.mjs. `second` is the lower price for someone who has
 *  opened Checkout before and not paid (the app shows the same rule: SECOND_PRICE in js/sync.js). */
export const PLANS: Record<string, { lookup: string; mode: 'subscription' | 'payment'; second?: string }> = {
  month: { lookup: 'quitp_month', mode: 'subscription' },
  year: { lookup: 'quitp_year', mode: 'subscription' },
  // Not on the paywall since Yearly replaced it (24 December 2026). Still accepted, so a page that was open
  // before the change charges exactly what it shows instead of failing.
  life: { lookup: 'quitp_life', mode: 'payment', second: 'quitp_life_second' },
};

/** Which plan a subscription is: Yearly is charged once a year, Monthly once a month. Read from the price, so it is
 *  right for a subscription made or changed in the Stripe dashboard too. */
export const subscriptionPlan = (sub: any): 'month' | 'year' =>
  sub?.items?.data?.[0]?.price?.recurring?.interval === 'year' ? 'year' : 'month';

/** The id of a promotion code that can be used now and takes the whole price off (FOUNDER), or null.
 *  Stripe keeps count of its uses and switches the code off when they run out. */
export async function freeCode(code: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(code)) return null;
  const promo = (await stripe('GET', '/promotion_codes', { code, active: true, limit: 1 })).data?.[0];
  if (!promo) return null;
  // Older Stripe API versions put the coupon on the code itself; newer ones give its id under `promotion`.
  let coupon = promo.coupon ?? promo.promotion?.coupon;
  if (typeof coupon === 'string') coupon = await stripe('GET', `/coupons/${coupon}`);
  return coupon?.valid && coupon.percent_off === 100 ? promo.id : null;
}

/** Has opened Checkout before (that made their Stripe customer) and never paid: gets the plan's second price. */
export const secondOffer = (row: { stripe_customer_id?: string | null; status?: string } | null) =>
  !!row?.stripe_customer_id && row.status === 'none';

/** True once a subscription is set to stop at the end of the paid period. Newer Stripe API versions also report it as cancel_at. */
export function endsAtPeriodEnd(sub: any): boolean {
  return sub?.cancel_at_period_end === true || sub?.cancel_at != null;
}

/** When the paid period ends. Newer Stripe API versions keep it on the subscription's item. */
export function periodEnd(sub: any): string | null {
  const s = sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end;
  return s ? new Date(s * 1000).toISOString() : null;
}
