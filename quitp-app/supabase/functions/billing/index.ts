// Called by the signed-in app. { action: 'checkout', plan } → { url } of a Stripe Checkout page.
// { action: 'checkout', code } is for a code that makes membership free: no payment page, membership starts at once
// → { membership, url } (url is the app's own page, for a copy of the app from before this that still expects one).
// { action: 'cancel' } stops any running subscription at once (used before an account is deleted).
// { action: 'end' } stops it at the end of the paid period; { action: 'resume' } undoes that. Both → { membership }.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { endsAtPeriodEnd, freeCode, periodEnd, PLANS, redeemFreeCode, secondOffer, stripe } from '../_shared/stripe.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

// Pages Checkout may send people back to. Anything else falls back to the first one.
const SITES = (Deno.env.get('SITE_URLS') ?? 'http://localhost:4173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && SITES.includes(origin) ? origin : SITES[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  // Who is asking: the token is checked with Supabase Auth, not just decoded.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return reply({ error: 'not_signed_in' }, 401);

  let input: { action?: string; plan?: string; code?: string };
  try { input = await req.json(); } catch { return reply({ error: 'bad_request' }, 400); }

  const { data: row, error: readErr } = await admin.from('memberships').select('*').eq('user_id', user.id).maybeSingle();
  if (readErr) return reply({ error: 'server_error' }, 500);

  try {
    if (input.action === 'cancel') {
      if (row?.stripe_subscription_id && ['active', 'trialing', 'past_due', 'unpaid', 'paused'].includes(row.status)) {
        await stripe('DELETE', `/subscriptions/${row.stripe_subscription_id}`);
      }
      return reply({ ok: true });
    }

    if (input.action === 'end' || input.action === 'resume') {
      if (!row?.stripe_subscription_id || !['active', 'trialing', 'past_due'].includes(row.status)) return reply({ error: 'no_subscription' }, 409);
      const sub = await stripe('POST', `/subscriptions/${row.stripe_subscription_id}`, { cancel_at_period_end: input.action === 'end' });
      const membership = { plan: row.plan, status: sub.status, current_period_end: periodEnd(sub), cancel_at_period_end: endsAtPeriodEnd(sub) };
      const { error } = await admin.from('memberships').update({ ...membership, updated_at: new Date().toISOString() }).eq('user_id', user.id);
      if (error) return reply({ error: 'server_error' }, 500);
      return reply({ membership });
    }

    if (input.action === 'checkout') {
      // A code that makes it free gives the one-off membership (kept for good) at $0. A code on Monthly or Yearly
      // would only cover the first payment, and the card would be charged when it renewed.
      const code = typeof input.code === 'string' ? input.code.trim() : '';
      const planId = code ? 'life' : input.plan ?? '';
      const plan = PLANS[planId];
      if (!plan) return reply({ error: 'bad_plan' }, 400);
      if (row && ['active', 'trialing'].includes(row.status)) return reply({ error: 'already_member' }, 409);
      const promo = code ? await freeCode(code) : null;
      if (code && !promo) return reply({ error: 'bad_code' }, 400);

      // Back for a second try: the lower price, when the plan has one. Decided here, never by the browser.
      const second = !promo && plan.second && secondOffer(row) ? plan.second : null;
      const prices = await stripe('GET', '/prices', { lookup_keys: [second ?? plan.lookup], active: true, limit: 1 });
      const price = prices.data?.[0];
      if (!price) return reply({ error: 'price_missing' }, 500);

      let customer = row?.stripe_customer_id;
      if (!customer) {
        customer = (await stripe('POST', '/customers', { email: user.email, metadata: { user_id: user.id } })).id;
        const { error } = await admin.from('memberships').upsert({ user_id: user.id, stripe_customer_id: customer }, { onConflict: 'user_id' });
        if (error) return reply({ error: 'server_error' }, 500);
      }

      const site = origin && SITES.includes(origin) ? origin : SITES[0];
      const meta = { user_id: user.id, plan: planId, ...(second ? { offer: 'second' } : {}), ...(promo ? { code } : {}) };

      // A free code: nothing to pay, so no Checkout page. Stripe records a $0 order and counts the use; membership
      // starts here. (Every other membership is started by the webhook, once Stripe says the money arrived.)
      if (promo) {
        try {
          await redeemFreeCode(promo, customer, price.id, `code-${user.id}-${promo}`, meta);
        } catch (e) {
          if (!(await freeCode(code))) return reply({ error: 'bad_code' }, 400);   // its last use went a moment ago
          throw e;
        }
        const membership = { plan: 'life', status: 'active', current_period_end: null, cancel_at_period_end: false };
        const { error } = await admin.from('memberships').upsert({ user_id: user.id, stripe_customer_id: customer, ...membership, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) return reply({ error: 'server_error' }, 500);
        return reply({ membership, url: `${site}/?checkout=success` });
      }

      const session = await stripe('POST', '/checkout/sessions', {
        mode: plan.mode,
        customer,
        client_reference_id: user.id,
        line_items: [{ price: price.id, quantity: 1 }],
        metadata: meta,
        // Checkout's own code field shows on a one-off payment only (Lifetime): on Monthly or Yearly, a one-time
        // code would run out and the card would be charged.
        ...(plan.mode === 'payment' ? { allow_promotion_codes: true } : {}),
        ...(plan.mode === 'subscription' ? { subscription_data: { metadata: meta } } : { payment_intent_data: { metadata: meta } }),
        success_url: `${site}/?checkout=success`,
        cancel_url: `${site}/?checkout=cancel`,
      });
      return reply({ url: session.url });
    }

    return reply({ error: 'bad_action' }, 400);
  } catch (e) {
    console.error('billing', input.action, e);
    return reply({ error: 'stripe_error' }, 502);
  }
});
