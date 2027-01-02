// Called by the "after" page (after.html) with { email, source, website } → { sent: true } or { error }.
// Keeps the address in public.after_emails and sends one email with the link to the site, through Resend.
// Nobody is signed in yet, so the gateway check is off (config.toml) and this function guards itself:
//  - `website` is a field people never see. When it is filled in, a bot sent the form: answer "sent", do nothing.
//  - One email per address a day. A repeat answers "sent" without sending, so the page never tells anyone
//    whether an address is already kept.
//  - At most PER_IP_HOUR new addresses an hour from one IP address ("slow_down"). Only a keyed hash of the IP is kept.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { afterEmailHtml, afterEmailText, cleanEmail, cleanSource, SUBJECT } from './email.ts';

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, SERVICE_KEY, { auth: { persistSession: false } });
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
// Sent from a subdomain verified in Resend, so spam reports from ad traffic never touch the team's own mail on untempted.org.
const FROM = Deno.env.get('AFTER_EMAIL_FROM') ?? 'Untempted <hello@updates.untempted.org>';
const REPLY_TO = Deno.env.get('AFTER_EMAIL_REPLY_TO') ?? '';
const PER_IP_HOUR = 5;

// The pages allowed to call this (the same list billing uses). Anything else gets the first one back.
const SITES = (Deno.env.get('SITE_URLS') ?? 'http://localhost:4173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && SITES.includes(origin) ? origin : SITES[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

async function ipHash(ip: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip)));
  return [...sig.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function send(to: string, id: number): Promise<boolean> {
  if (!RESEND_KEY) { console.error('after-email: RESEND_API_KEY is not set'); return false; }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `after-${id}` },
      body: JSON.stringify({ from: FROM, to: [to], subject: SUBJECT, html: afterEmailHtml(), text: afterEmailText(), ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) console.error('after-email: resend', r.status, await r.text());
    return r.ok;
  } catch (e) {
    console.error('after-email: resend', e);
    return false;
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);

  let input: { email?: unknown; source?: unknown; website?: unknown };
  try { input = await req.json(); } catch { return reply({ error: 'bad_email' }, 400); }
  if (input.website) return reply({ sent: true });

  const email = cleanEmail(input.email);
  if (!email) return reply({ error: 'bad_email' }, 400);

  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const { count: repeats, error: readErr } = await admin.from('after_emails').select('id', { count: 'exact', head: true })
    .eq('email', email).eq('sent', true).gte('created_at', since(24 * 3600e3));
  if (readErr) { console.error('after-email: read', readErr); return reply({ error: 'send_failed' }, 500); }
  if (repeats) return reply({ sent: true });

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const hash = ip ? await ipHash(ip) : null;
  if (hash) {
    const { count } = await admin.from('after_emails').select('id', { count: 'exact', head: true })
      .eq('ip_hash', hash).gte('created_at', since(3600e3));
    if ((count ?? 0) >= PER_IP_HOUR) return reply({ error: 'slow_down' }, 429);
  }

  const { data: row, error: saveErr } = await admin.from('after_emails')
    .insert({ email, source: cleanSource(input.source), ip_hash: hash }).select('id').single();
  if (saveErr || !row) { console.error('after-email: save', saveErr); return reply({ error: 'send_failed' }, 500); }

  if (!(await send(email, row.id))) return reply({ error: 'send_failed' }, 502);
  await admin.from('after_emails').update({ sent: true }).eq('id', row.id);
  return reply({ sent: true });
});
