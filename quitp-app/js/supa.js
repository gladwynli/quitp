'use strict';
/* Every network call the app makes. Each function throws Error(message) on failure. */

const DB = (() => {
  if (!window.supabase) return null;       // its script didn't load: enterApp() shows "Can't connect" and never gets as far as using DB
  const client = window.supabase.createClient(SUPA_URL, SUPA_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const uid = async () => { const s = await session(); if (!s) throw new Error('not_signed_in'); return s.user.id; };

  async function session() { return must(await client.auth.getSession()).session; }

  return {
    client,
    session,
    async signInGoogle() {
      must(await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }));
    },
    /* → true when signed in straight away, false when Supabase wants the email confirmed first. */
    async signUpEmail(email, password) {
      return !!must(await client.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })).session;
    },
    async signInEmail(email, password) { must(await client.auth.signInWithPassword({ email, password })); },
    async signOut() { must(await client.auth.signOut()); },

    /* → { profile, state, version } or null when the user has no profile yet. */
    async loadMe() {
      const id = await uid();
      const profile = must(await client.from('profiles').select('id, username, streak_start, start_set').eq('id', id).maybeSingle());
      if (!profile) return null;
      const row = must(await client.from('user_state').select('data, version').eq('user_id', id).single());
      return { profile, state: row.data, version: row.version };
    },
    async createProfile(username, age) { must(await client.rpc('create_profile', { p_username: username, p_age: age })); },
    async setStart(ms) { return Date.parse(must(await client.rpc('set_start', { p_at: new Date(ms).toISOString() }))); },
    async resetStreak() { return Date.parse(must(await client.rpc('reset_streak'))); },
    async saveState(data, expected) { return must(await client.rpc('save_state', { p_data: data, p_expected: expected })); },
    async setUsername(u) { must(await client.from('profiles').update({ username: u }).eq('id', await uid())); },
    async deleteMe() { must(await client.rpc('delete_me')); },

    /* → { plan, status, current_period_end, cancel_at_period_end } or null when the user has never started a payment. */
    async membership() {
      return must(await client.from('memberships').select('plan, status, current_period_end, cancel_at_period_end').eq('user_id', await uid()).maybeSingle());
    },
    /* action 'checkout' → { url } of a Stripe Checkout page, for `plan` or, with `code`, for a code that makes it free;
       'cancel' stops a running subscription at once (account deletion);
       'end' stops it at the end of the paid period and 'resume' undoes that, both → { membership }. Throws Error(code). */
    async billing(action, plan, code) {
      const { data, error } = await client.functions.invoke('billing', { body: { action, plan, code } });
      if (error) {
        let code = 'billing_failed';
        try { code = (await error.context.json()).error || code; } catch (e) { /* no JSON body */ }
        throw new Error(code);
      }
      return data;
    },

    async feed(sort = 'new') { return must(await client.rpc('get_feed', { p_sort: sort, p_limit: 50 })); },
    async post({ title, body, tag }) { must(await client.from('posts').insert({ title, body, tag })); },
    async deletePost(id) { must(await client.from('posts').delete().eq('id', id)); },
    async comments(postId) {
      return must(await client.from('comments').select('id, body, created_at, author_id, author:profiles(username)')
        .eq('post_id', postId).order('created_at'));
    },
    async comment(postId, body) { must(await client.from('comments').insert({ post_id: postId, body })); },
    async deleteComment(id) { must(await client.from('comments').delete().eq('id', id)); },
    async vote(postId, on) {
      if (on) must(await client.from('votes').insert({ post_id: postId }));
      else must(await client.from('votes').delete().eq('post_id', postId).eq('user_id', await uid()));
    },
    async report({ postId = null, commentId = null, reason = '' }) {
      must(await client.from('reports').insert({ post_id: postId, comment_id: commentId, reason: reason.slice(0, 200) || null }));
    },
    async leaderboard() { return must(await client.rpc('get_leaderboard')); },

    /* Pacts (see js/pact.js). pact() → the caller's pact or null; pactCreate() → its invite code, making the pact
       if there isn't one; pactInvite(code) → { username, streak_start, members, is_full } or null for a code that
       doesn't exist, and works signed out; pactJoin throws Error with bad_code, pact_full or in_a_pact in it. */
    async pact() { return must(await client.rpc('pact_state')); },
    async pactCreate() { return must(await client.rpc('pact_create')); },
    async pactInvite(code) { return (must(await client.rpc('pact_invite', { p_code: code })) || [])[0] || null; },
    async pactJoin(code) { must(await client.rpc('pact_join', { p_code: code })); },
    async pactLeave() { must(await client.rpc('pact_leave')); },
    async stats() {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const members = await client.from('profiles').select('id', { count: 'exact', head: true });
      const today = await client.from('posts').select('id', { count: 'exact', head: true }).gte('created_at', start.toISOString());
      if (members.error || today.error) throw new Error((members.error || today.error).message);
      return { members: members.count || 0, postsToday: today.count || 0 };
    },
  };
})();
