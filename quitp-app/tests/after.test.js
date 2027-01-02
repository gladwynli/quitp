'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { afterEmail, afterSource, AFTER_SAYS } = require('../js/after.js');

test('afterEmail keeps a real address, trimmed and in lower case', () => {
  assert.equal(afterEmail('  Sam@Example.COM '), 'sam@example.com');
  assert.equal(afterEmail('a.b+c@mail.co.uk'), 'a.b+c@mail.co.uk');
});

test('afterEmail turns down what cannot be an address', () => {
  for (const bad of ['', '   ', 'sam', 'sam@', '@example.com', 'sam@example', 'sam@example.c', 'sam @example.com', 'a@b@c.com', null, undefined]) {
    assert.equal(afterEmail(bad), '', String(bad));
  }
  assert.equal(afterEmail(`${'a'.repeat(250)}@b.co`), '');
});

test('afterSource reads ?src= and falls back to "after"', () => {
  assert.equal(afterSource('?src=ClickAdilla_pop1'), 'clickadilla_pop1');
  assert.equal(afterSource(''), 'after');
  assert.equal(afterSource('?src='), 'after');
  assert.equal(afterSource('?src=<script>'), 'after');
  assert.equal(afterSource(`?src=${'x'.repeat(33)}`), 'after');
});

test('the page and the function check addresses the same way', () => {
  const fn = fs.readFileSync(path.join(__dirname, '../supabase/functions/after-email/email.ts'), 'utf8');
  const page = fs.readFileSync(path.join(__dirname, '../js/after.js'), 'utf8');
  const rule = /\/\^\[\^\\s@\]\+@\[\^\\s@\]\+\\\.\[\^\\s@\]\{2,\}\$\//;
  assert.match(fn, rule);
  assert.match(page, rule);
});

test('every error the function can answer has words on the page', () => {
  const fn = fs.readFileSync(path.join(__dirname, '../supabase/functions/after-email/index.ts'), 'utf8');
  const errors = new Set([...fn.matchAll(/error: '([a-z_]+)'/g)].map(m => m[1]));
  errors.delete('method_not_allowed');
  for (const e of errors) assert.ok(AFTER_SAYS[e], e);
});
