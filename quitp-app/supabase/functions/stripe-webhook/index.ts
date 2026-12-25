// Stripe calls this when a payment or subscription changes. It is the only thing that marks someone a member.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { endsAtPeriodEnd, periodEnd, stripe, subscriptionPlan, verifyWebhook } from '../_shared/stripe.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';

async function save(userId: string, fields: Record<string, unknown>) {
  const { error } = await admin.from('memberships').upsert({ user_id: userId, ...fields, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(error.message);
}

/** A subscription changing must never take a lifetime purchase away. */
async function hasLifetime(userId: string) {
  const { data } = await admin.from('memberships').select('plan, status').eq('user_id', userId).maybeSingle();
  return data?.plan === 'life' && data?.status === 'active';
}

async function onSubscription(sub: any) {
  let userId = sub.metadata?.user_id;
  if (!userId) {                                   // made outside the app: find the owner by customer
    const { data } = await admin.from('memberships').select('user_id').eq('stripe_customer_id', sub.customer).maybeSingle();
    userId = data?.user_id;
  }
  if (!userId || await hasLifetime(userId)) return;
  await save(userId, {
    plan: subscriptionPlan(sub),                   // 'month' or 'year'
    status: sub.status,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    current_period_end: periodEnd(sub),
    cancel_at_period_end: endsAtPeriodEnd(sub),
  });
}

Deno.serve(async (req) => {
  const raw = await req.text();
  if (!(await verifyWebhook(raw, req.headers.get('Stripe-Signature'), SECRET))) return new Response('bad signature', { status: 400 });
  const event = JSON.parse(raw);
  const obj = event.data?.object;

  try {
    if (event.type === 'checkout.session.completed') {
      const userId = obj.client_reference_id ?? obj.metadata?.user_id;
      // 'no_payment_required' is a promo code that took the price to zero.
      if (userId && obj.mode === 'payment' && ['paid', 'no_payment_required'].includes(obj.payment_status)) {
        await save(userId, { plan: 'life', status: 'active', stripe_customer_id: obj.customer, current_period_end: null, cancel_at_period_end: false });
      } else if (userId && obj.mode === 'subscription' && obj.subscription) {
        await onSubscription(await stripe('GET', `/subscriptions/${obj.subscription}`));
      }
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      await onSubscription(obj);
    }
  } catch (e) {
    console.error('stripe-webhook', event.type, e);
    return new Response('failed', { status: 500 });   // Stripe retries
  }
  return new Response('ok');
});
