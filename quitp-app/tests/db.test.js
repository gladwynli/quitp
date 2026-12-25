'use strict';
/* Database tests: run against the live Supabase DB (SUPABASE_DB_URL), every test
   inside a transaction that is rolled back, so nothing is left behind. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Pool } = require('pg');

const url = process.env.SUPABASE_DB_URL;
let pool;
before(() => { pool = new Pool({ connectionString: url, max: 4 }); });
after(() => pool && pool.end());

const run = { skip: !url && 'SUPABASE_DB_URL not set' };

/* Runs fn(db) in a transaction that is always rolled back. */
async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const db = {
      q: (sql, p) => c.query(sql, p),
      async user(ageHours = 48) {
        const id = randomUUID();
        await c.query('reset role');
        await c.query(`insert into auth.users (id, email, aud, role, created_at, updated_at)
          values ($1, $2, 'authenticated', 'authenticated', now() - make_interval(hours => $3), now())`,
          [id, id.slice(0, 8) + '@test.local', ageHours]);
        return id;
      },
      async as(uid) {
        await c.query('reset role');
        await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: 'authenticated' })]);
        await c.query('set local role authenticated');
      },
      async admin() { await c.query('reset role'); },
      /* Expects the statement to fail with a message matching re. */
      async fails(sql, p, re) {
        await c.query('savepoint s');
        let err = null;
        try { await c.query(sql, p); } catch (e) { err = e; }
        await c.query('rollback to savepoint s');
        assert.ok(err, `expected failure: ${sql}`);
        if (re) assert.match(err.message, re);
      },
      /* Creates a signed-up user with a profile; leaves the session as that user. */
      async member(name, ageHours = 48) {
        const id = await this.user(ageHours);
        await this.as(id);
        await c.query('select public.create_profile($1, 30)', [name]);
        return id;
      },
    };
    await fn(db);
  } finally {
    await c.query('rollback').catch(() => {});
    c.release();
  }
}

test('create_profile rejects under 13', run, () => tx(async db => {
  await db.as(await db.user());
  await db.fails("select public.create_profile('kid_user', 12)", [], /under_13/);
}));

test('create_profile accepts 13', run, () => tx(async db => {
  await db.as(await db.user());
  await db.q("select public.create_profile('teen_user', 13)");
}));

test('create_profile rejects bad username', run, () => tx(async db => {
  await db.as(await db.user());
  await db.fails("select public.create_profile('Bad Name!', 30)", [], /bad_username/);
}));

test('create_profile rejects a taken username', run, () => tx(async db => {
  await db.member('same_name');
  await db.as(await db.user());
  await db.fails("select public.create_profile('same_name', 30)", [], /username_taken/);
}));

test('user A cannot read user B user_state', run, () => tx(async db => {
  const b = await db.member('user_b');
  await db.q(`select public.save_state('{"journal":[1]}'::jsonb, 0)`);
  await db.member('user_a');
  const r = await db.q('select * from public.user_state where user_id = $1', [b]);
  assert.equal(r.rowCount, 0);
}));

test('client cannot update streak_start', run, () => tx(async db => {
  const a = await db.member('cheater');
  await db.fails("update public.profiles set streak_start = '2010-01-01' where id = $1", [a], /permission denied/);
}));

test('client can rename itself but not others', run, () => tx(async db => {
  const b = await db.member('other_one');
  const a = await db.member('renamer');
  await db.q("update public.profiles set username = 'renamed' where id = $1", [a]);
  const r = await db.q("update public.profiles set username = 'hijack' where id = $1", [b]);
  assert.equal(r.rowCount, 0);
  const mine = await db.q('select username from public.profiles where id = $1', [a]);
  assert.equal(mine.rows[0].username, 'renamed');
}));

test('set_start clamps to 365 days and only works once', run, () => tx(async db => {
  await db.member('starter');
  const r = await db.q("select extract(epoch from now() - public.set_start('2000-01-01')) / 86400 as days");
  assert.ok(Math.abs(Number(r.rows[0].days) - 365) < 0.01, `days=${r.rows[0].days}`);
  await db.fails("select public.set_start(now())", [], /start_already_set/);
}));

test('reset_streak sets streak_start to now', run, () => tx(async db => {
  const a = await db.member('resetter');
  await db.q("select public.set_start(now() - interval '20 days')");
  await db.q('select public.reset_streak()');
  const r = await db.q('select extract(epoch from now() - streak_start) as s from public.profiles where id = $1', [a]);
  assert.ok(Number(r.rows[0].s) < 5);
}));

test('save_state conflict returns null', run, () => tx(async db => {
  const a = await db.member('saver');
  const v0 = (await db.q('select version from public.user_state where user_id = $1', [a])).rows[0].version;
  assert.equal(v0, '0');
  const v1 = (await db.q(`select public.save_state('{"n":1}'::jsonb, $1) as v`, [v0])).rows[0].v;
  assert.equal(v1, '1');
  const v2 = (await db.q(`select public.save_state('{"n":2}'::jsonb, $1) as v`, [v0])).rows[0].v;
  assert.equal(v2, null);
  const data = (await db.q('select data from public.user_state where user_id = $1', [a])).rows[0].data;
  assert.deepEqual(data, { n: 1 });
}));

test('cannot post as someone else', run, () => tx(async db => {
  const b = await db.member('victim');
  await db.member('impostor');
  await db.fails("insert into public.posts (author_id, title, body, tag) values ($1, 't', 'b', 'Win')", [b], /row-level security/);
}));

test('post limits and tags are enforced', run, () => tx(async db => {
  await db.member('limits');
  await db.fails("insert into public.posts (title, body, tag) values (repeat('x', 121), 'b', 'Win')", [], /check/);
  await db.fails("insert into public.posts (title, body, tag) values ('t', 'b', 'Spam')", [], /check/);
}));

test('hidden post invisible to others, visible to author', run, () => tx(async db => {
  const a = await db.member('hider');
  const id = (await db.q("insert into public.posts (title, body, tag) values ('t', 'b', 'Win') returning id")).rows[0].id;
  await db.admin();
  await db.q('update public.posts set hidden = true where id = $1', [id]);
  await db.as(a);
  assert.equal((await db.q('select 1 from public.posts where id = $1', [id])).rowCount, 1);
  await db.member('viewer');
  assert.equal((await db.q('select 1 from public.posts where id = $1', [id])).rowCount, 0);
}));

test('three reports hide a post', run, () => tx(async db => {
  await db.member('reported');
  const id = (await db.q("insert into public.posts (title, body, tag) values ('t', 'b', 'Win') returning id")).rows[0].id;
  for (const n of ['rep_one', 'rep_two', 'rep_three']) {
    await db.member(n);
    await db.q('insert into public.reports (post_id, reason) values ($1, $2)', [id, 'spam']);
  }
  await db.admin();
  assert.equal((await db.q('select hidden from public.posts where id = $1', [id])).rows[0].hidden, true);
}));

test('new account cannot report', run, () => tx(async db => {
  await db.member('poster');
  const id = (await db.q("insert into public.posts (title, body, tag) values ('t', 'b', 'Win') returning id")).rows[0].id;
  await db.member('fresh_acct', 1);
  await db.fails('insert into public.reports (post_id) values ($1)', [id], /row-level security/);
}));

test('get_feed counts votes and flags voted/mine', run, () => tx(async db => {
  const a = await db.member('author_x');
  const id = (await db.q("insert into public.posts (title, body, tag) values ('hello', 'b', 'Tip') returning id")).rows[0].id;
  await db.q("insert into public.comments (post_id, body) values ($1, 'c')", [id]);
  await db.member('voter_x');
  await db.q('insert into public.votes (post_id) values ($1)', [id]);
  const row = (await db.q('select * from public.get_feed($1, $2) where id = $3', ['new', 50, id])).rows[0];
  assert.equal(row.author, 'author_x');
  assert.equal(row.votes, 1);
  assert.equal(row.comments, 1);
  assert.equal(row.voted, true);
  assert.equal(row.mine, false);
  await db.as(a);
  const mine = (await db.q('select * from public.get_feed($1, $2) where id = $3', ['new', 50, id])).rows[0];
  assert.equal(mine.mine, true);
  assert.equal(mine.voted, false);
}));

test('get_leaderboard ranks by streak and marks me', run, () => tx(async db => {
  await db.member('long_streak');
  await db.q("select public.set_start(now() - interval '300 days')");
  await db.member('short_streak');
  const rows = (await db.q('select * from public.get_leaderboard()')).rows;
  const long = rows.find(r => r.username === 'long_streak'), me = rows.find(r => r.me);
  assert.equal(long.days, 300);
  assert.equal(me.username, 'short_streak');
  assert.ok(long.rank < me.rank);
}));

test('anon cannot call RPCs', run, () => tx(async db => {
  await db.q('set local role anon');
  await db.fails('select public.reset_streak()', [], /permission denied/);
}));

test('delete_me cascades posts', run, () => tx(async db => {
  const a = await db.member('leaver');
  await db.q("insert into public.posts (title, body, tag) values ('bye', 'b', 'Win')");
  await db.q('select public.delete_me()');
  await db.admin();
  assert.equal((await db.q('select 1 from auth.users where id = $1', [a])).rowCount, 0);
  assert.equal((await db.q('select 1 from public.posts where author_id = $1', [a])).rowCount, 0);
}));
