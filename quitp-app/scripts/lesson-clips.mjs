// The narration behind Listen: one recorded clip for each lesson card, in audio/lessons/.
// They were made with ElevenLabs: voice "George" (JBFqnCBsd6RMkjVDRZzb), model eleven_multilingual_v2,
// stability .55, similarity .75, then saved as 64 kbps mono MP3.
//
//   node scripts/lesson-clips.mjs            lists, as JSON, the clips that are missing or whose card has been
//                                            reworded since it was recorded, with the text to record
//   node scripts/lesson-clips.mjs --stamp    after recording: notes the wording each clip on disk was made from
//
// audio/lessons/clips.json holds a fingerprint of the text behind each clip. tests/lessons.test.js fails when a
// card's wording and its clip have drifted apart.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { LESSONS, lessonClips } = createRequire(import.meta.url)('../js/data.js');
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'audio', 'lessons');
const NOTE = path.join(DIR, 'clips.json');
const fingerprint = text => createHash('sha1').update(text).digest('hex').slice(0, 12);

const clips = LESSONS.flatMap(lessonClips);
const onDisk = c => fs.existsSync(path.join(DIR, c.name + '.mp3'));

if (process.argv.includes('--stamp')) {
  const noted = Object.fromEntries(clips.filter(onDisk).map(c => [c.name, fingerprint(c.text)]));
  fs.writeFileSync(NOTE, JSON.stringify(noted, null, 1) + '\n');
  console.log(`${Object.keys(noted).length} of ${clips.length} clips noted`);
} else {
  const noted = fs.existsSync(NOTE) ? JSON.parse(fs.readFileSync(NOTE, 'utf8')) : {};
  const todo = clips.filter(c => !onDisk(c) || noted[c.name] !== fingerprint(c.text));
  console.log(JSON.stringify(todo, null, 1));
  console.error(`${todo.length} of ${clips.length} clips to record, ${todo.reduce((n, c) => n + c.text.length, 0)} characters`);
}
