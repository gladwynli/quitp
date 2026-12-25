'use strict';
/* api/pact.js: the page behind a pact invite link, which gives a chat its preview and sends a person on. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const preview = require('../api/pact.js');
const { ORBS, DAY } = require('../js/data.js');

/* Ask for an address with the database answering `rows` (an array), or failing when `rows` is an Error. */
async function ask(url, rows, extra = {}) {
  const calls = [], real = global.fetch;
  global.fetch = async (u, o) => { calls.push({ u, body: JSON.parse(o.body) }); if (rows instanceof Error) throw rows; return { ok: true, json: async () => rows }; };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  try { await preview({ url, headers: { host: 'untempted.org' }, ...extra }, res); } finally { global.fetch = real; }
  return { res, calls };
}
const row = days => [{ username: 'gladwyn', streak_start: new Date(Date.now() - days * DAY).toISOString(), members: 1, is_full: false }];

test('pact preview: names the person, shows their orb, and sends people on to the site', async () => {
  const { res, calls } = await ask('/p/abc123abc123', row(11.4));
  assert.strictEqual(res.statusCode, 200);
  assert.match(res.headers['Content-Type'], /^text\/html/);
  assert.match(res.body, /<meta property="og:title" content="gladwyn wants to make a pact with you">/);
  assert.match(res.body, /<meta property="og:image" content="https:\/\/untempted\.org\/og\/pact-anchor\.png">/);   // day 12: the 10-day orb
  assert.match(res.body, /<meta http-equiv="refresh" content="0; url=\/\?pact=abc123abc123">/);
  assert.ok(!/porn/i.test(res.body), 'the preview never says what the 30 days are without');
  assert.deepStrictEqual(calls.map(c => c.body), [{ p_code: 'abc123abc123' }]);
});

test('pact preview: the code is found however the host passes it on, and capitals are fine', async () => {
  for (const [url, extra] of [['/api/pact?code=ABC123abc123', {}], ['/api/pact', { query: { code: 'abc123abc123' } }], ['/p/abc123abc123/', {}]]) {
    const { res } = await ask(url, row(0), extra);
    assert.match(res.body, /url=\/\?pact=abc123abc123"/, url);
    assert.match(res.body, /og\/pact-seed\.png/, url);
  }
});

test('pact preview: a code that leads nowhere, or a database that is down, still sends the person on', async () => {
  for (const rows of [[], new Error('down')]) {
    const { res } = await ask('/p/abc123abc123', rows);
    assert.match(res.body, /<meta property="og:title" content="Make a pact on Untempted">/);
    assert.match(res.body, /og\/pact-anchor\.png/);
    assert.match(res.body, /url=\/\?pact=abc123abc123"/);
  }
});

test('pact preview: anything that is not a code goes to the front page, and the database is not asked', async () => {
  for (const url of ['/p/nope', '/p/%22%3E%3Cscript%3E', '/api/pact?code=abc123abc123x', '/api/pact']) {
    const { res, calls } = await ask(url, row(3));
    assert.match(res.body, /<meta http-equiv="refresh" content="0; url=\/">/, url);
    assert.ok(!res.body.includes('<script'), url);
    assert.strictEqual(calls.length, 0, url);
  }
});

test('pact preview: a name is written as text, never as markup', async () => {
  const { res } = await ask('/p/abc123abc123', [{ username: '"><b>x', streak_start: new Date().toISOString() }]);
  assert.ok(!res.body.includes('<b>x'));
  assert.match(res.body, /&#34;&#62;&#60;b&#62;x wants to make a pact with you/);
});

test('pact preview: every orb has its picture', () => {
  for (const o of ORBS) assert.ok(fs.existsSync(path.join(__dirname, '..', 'og', `pact-${o.id}.png`)), `og/pact-${o.id}.png is missing`);
});
