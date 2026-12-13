'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { LESSONS, lessonClips } = require('../js/data.js');

// --- lessons are read as cards: a handful each, one of them a question and its answer, the last one the thing to do

test('every lesson is five to seven cards, counting the "Do this" card at the end', () => {
  for (const l of LESSONS) {
    const n = l.cards.length + 1;
    assert.ok(n >= 5 && n <= 7, `${l.id} has ${n} cards`);
    assert.ok(l.todo && l.src.length, `${l.id} needs a todo and its sources`);
  }
});

test('every card has one idea and the few lines under it', () => {
  for (const l of LESSONS) for (const c of l.cards) assert.ok(c.h && c.p, `${l.id}: a card is missing its h or p`);
});

test('every lesson has exactly one card that opens on a question, and it is not the first card', () => {
  for (const l of LESSONS) {
    const asked = l.cards.filter(c => c.ask);
    assert.equal(asked.length, 1, `${l.id} has ${asked.length} questions`);
    assert.ok(!l.cards[0].ask, `${l.id} opens on its question`);
    assert.ok(asked[0].setup && asked[0].ask.endsWith('?'), `${l.id}: the question needs its setup`);
  }
});

test('the answer to the question starts by answering it: yes or no', () => {
  for (const l of LESSONS) assert.match(l.cards.find(c => c.ask).h, /^(Yes|No)\. /, l.id);
});

// --- Listen: one recorded clip per card (two for the card with the question: the question, then the answer)

test('every card has its narration clip, recorded from the wording the card has now', () => {
  const dir = path.join(__dirname, '..', 'audio', 'lessons');
  const noted = JSON.parse(fs.readFileSync(path.join(dir, 'clips.json'), 'utf8'));
  for (const c of LESSONS.flatMap(lessonClips)) {
    assert.ok(fs.existsSync(path.join(dir, c.name + '.mp3')), `${c.name}.mp3 is missing`);
    assert.equal(noted[c.name], createHash('sha1').update(c.text).digest('hex').slice(0, 12),
      `${c.name} was reworded after its clip was recorded; see scripts/lesson-clips.mjs`);
  }
});

test('a lesson has one clip more than it has cards, the extra one being the answer to its question', () => {
  for (const l of LESSONS) {
    const names = lessonClips(l).map(c => c.name);
    assert.equal(names.length, l.cards.length + 2, l.id);
    assert.equal(new Set(names).size, names.length, `${l.id} has two clips with one name`);
    assert.equal(names.filter(n => n.endsWith('a')).length, 1, l.id);
  }
});
