import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, describe } from '../src/analysis.js';
import { demoData, pose } from '../src/demo.js';
import { summary, modes } from '../src/coach.js';
import { track, makeDetector, impulses, locate, reversals } from '../src/shuttle.js';
import { textReport } from '../src/session.js';

test('still manual frames remain bookmarks, even at an elevated wrist', () => {
  const f = demoData();
  for (const item of f) item.people = f[23].people;
  const r = analyze(f, 1000, 570);
  assert.equal(r.swings.length, 0);
  const s = describe(r.frames, 43, true);
  assert.ok(s.bookmark);
  assert.deepEqual(s.advice, []);
  assert.match(summary([s], 'clear', false).title, /未找到/);
});
test('motion timing changes without reversing the coaching focus', () => {
  for (const rate of [0.5, 0.65, 0.8, 1, 1.1, 1.25, 1.5, 1.75, 2]) {
    const frames = Array.from({ length: Math.floor((9 * 15) / rate) }, (_, i) => ({
      t: i / 15,
      people: [pose((i / 15) * rate).pts.map(([x, y]) => [x / 1000, y / 570, 1])],
    }));
    const r = analyze(frames, 1000, 570);
    assert.equal(r.swings.length, 3);
    assert.deepEqual(
      r.swings.map((s) => s.advice.findIndex((a) => a.kind === 'focus')),
      [0, -1, 2],
    );
  }
});
test('all five shot profiles have ordered stages, equivalent English results and a specific drill', () => {
  for (const mode of Object.keys(modes)) {
    const r = analyze(demoData(mode), 1000, 570, 'right', false, { mode, en: true });
    assert.equal(r.swings.length, 3);
    for (const s of r.swings) {
      assert.equal(s.advice.length, 5);
      const times = s.advice.filter((a) => a.at != null).map((a) => a.at);
      assert.deepEqual(
        times,
        [...times].sort((a, b) => a - b),
      );
      assert.ok(s.advice.some((a) => a.drill.includes(modes[mode][3])));
    }
    const report = textReport({
      review: r,
      en: true,
      mode,
      hand: 'right',
      demo: true,
      start: 0,
      end: 9,
    });
    assert.doesNotMatch(report, /[\u4e00-\u9fff]/);
  }
});
test('synthetic moving shuttle survives a stationary court line and a repeated frame', () => {
  const w = 320,
    h = 180,
    det = makeDetector(w, h);
  for (let i = 0; i < 16; i++) {
    const f = new Uint8Array(w * h).fill(63);
    for (let x = 0; x < w; x++) f[115 * w + x] = 247;
    const cx = 48 + 9 * (i > 7 ? i - 1 : i);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) f[(44 + y) * w + cx + x] = 242;
    det.push(i / 30, f);
  }
  const lines = track(det.rows, w / h);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].length >= 9);
  assert.ok(lines[0].every((p) => Math.abs(p.y * h - 45.5) < 1));
  assert.equal(reversals(lines, w / h).length, 0);
});
test('stationary bright points and a single flash are not shuttle tracks', () => {
  const det = makeDetector(320, 180);
  for (let i = 0; i < 12; i++) {
    const f = new Uint8Array(320 * 180).fill(i === 3 ? 210 : 8);
    f.fill(241, 300, 347);
    det.push(i / 30, f);
  }
  assert.deepEqual(track(det.rows, 320 / 180), []);
});
test('a near-wrist reversal and sharp audio cue are candidates, never automatic confirmation', () => {
  const review = analyze(demoData(), 1000, 570),
    s = review.swings[0];
  const f = review.frames[s.index],
    x = f.p[10][0],
    y = f.p[10][1] - 0.1;
  const pre = Array.from({ length: 5 }, (_, i) => ({
    x,
    y: y - (4 - i) * 0.023,
    t: s.at - (4 - i) / 30,
  }));
  const post = Array.from({ length: 5 }, (_, i) => ({
    x,
    y: y - i * 0.023,
    t: s.at + (i + 1) / 30,
  }));
  const lines = [pre, post];
  assert.equal(reversals(lines, 1000 / 570).length, 1);
  assert.equal(locate(s, review, lines, [], 1000 / 570).source, 'turn');
  const sound = impulses(
    Array.from({ length: 35 }, (_, i) => ({
      t: s.at + (i - 17) * 0.008,
      v: i === 17 ? 0.35 : 0.0001,
    })),
  );
  assert.equal(sound.length, 1);
  assert.equal(locate(s, review, lines, sound, 1000 / 570).source, 'both');
  assert.equal(locate(s, review, [], sound, 1000 / 570).source, 'audio');
  assert.equal(locate(s, review, [], [], 1000 / 570), null);
  assert.equal(
    locate(
      s,
      review,
      lines.map((l) => l.map((p) => ({ ...p, x: 0.01 }))),
      [],
      1000 / 570,
    ),
    null,
  );
});
