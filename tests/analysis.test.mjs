import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, angle, clock, nearest, describe, visible } from '../src/analysis.js';
import { demoData, WIDTH as W, HEIGHT as H } from '../src/demo.js';
import { report } from '../src/render.js';

const review = (frames) => analyze(frames, W, H);
test('angle uses actual frame aspect ratio, rejects coincident points', () => {
  assert.equal(Math.round(angle([0.5, 0.3], [0.5, 0.5], [0.6, 0.3], 1000, 500)), 45);
  assert.equal(angle([0.2, 0.1], [0.2, 0.1], [0.7, 0.6], 250, 500), null);
  assert.equal(visible([0.2, 0.2, 0.599]), false);
  assert.equal(visible([Infinity, 1, 1]), false);
  assert.equal(visible([1.02, 1, 1]), false);
});
test('three independent rises give distinct feedback, timestamps and evidence', () => {
  const r = review(demoData());
  assert.equal(r.good, 135);
  assert.deepEqual(
    r.swings.map((s) => s.index),
    [23, 68, 113],
  );
  assert.deepEqual(
    r.swings.map((s) => s.advice.map((a) => a.kind)),
    [
      ['focus', 'seen', 'seen', 'seen', 'seen'],
      ['seen', 'seen', 'seen', 'seen', 'seen'],
      ['seen', 'seen', 'focus', 'seen', 'seen'],
    ],
  );
  for (const s of r.swings)
    for (const a of s.advice) {
      assert.ok(a.at >= s.start && a.at <= s.end);
      assert.ok(r.frames.some((f) => f.t === a.at && !f.issue));
    }
});
test('left-hand reversal and mirrored recording lead to the same physical wrist', () => {
  const frames = demoData();
  for (const {
    people: [p],
  } of frames)
    for (let i = 5; i <= 15; i += 2) [p[i], p[i + 1]] = [p[i + 1], p[i]];
  const a = analyze(frames, W, H, 'left'),
    b = analyze(frames, W, H, 'right', true);
  assert.equal(a.swings.length, 3);
  assert.deepEqual(a.swings, b.swings);
  assert.deepEqual(a.swings, review(demoData()).swings);
});
test('static pose and isolated tracking spike do not count as swings', () => {
  const f = demoData();
  for (const row of f) row.people = f[0].people;
  assert.equal(review(f).swings.length, 0);
  f[32] = demoData()[23];
  f[32].t = 32 / 15;
  assert.equal(review(f).swings.length, 0);
});
test('low coverage, two people and tiny torso suppress automatic results', () => {
  const data = demoData();
  data.forEach((f, i) => {
    if (i < 13 || i > 32) f.people = [];
  });
  assert.equal(review(data).swings.length, 0);
  assert.equal(review(data).good, 20);
  const many = demoData();
  many.forEach((f) => f.people.push(f.people[0]));
  assert.equal(review(many).issues.many, many.length);
  const small = demoData();
  for (const f of small) for (const p of f.people[0]) p[1] *= 0.1;
  assert.equal(review(small).issues.small, 135);
  assert.equal(describe(review(many).frames, 0), null);
});
test('a strong rise can survive occlusion, without fabricated follow-through', () => {
  const short = demoData().slice(0, 24);
  const r = review(short);
  assert.equal(r.swings.length, 1);
  assert.equal(r.swings[0].advice[4].kind, 'gap');
  const gap = demoData().slice(0, 44);
  for (const f of gap.slice(24, 30)) f.people = [];
  const d = review(gap);
  assert.equal(d.swings[0].advice[4].at, null);
  assert.notEqual(d.frames[23].run, d.frames[30].run);
});
test('obscured free arm and sparse evidence get a retake instead of a personal judgment', () => {
  const frames = demoData();
  frames.forEach((f) => (f.people[0][9][2] = 0.2));
  const r = review(frames);
  assert.ok(r.swings.every((s) => s.advice[0].kind === 'gap'));
  assert.equal(describe(r.frames, 0, true).bookmark, true);
});
test('a missing body, a jump and an interrupted clock do not bridge measurements', () => {
  const f = demoData().slice(0, 9);
  f[3].t = 1.7;
  for (const p of f[6].people[0]) p[0] += 0.2;
  f[7].people = [];
  const r = review(f);
  assert.equal(r.issues.missing, 1);
  assert.notEqual(r.frames[2].run, r.frames[3].run);
  assert.notEqual(r.frames[5].run, r.frames[6].run);
  assert.equal(nearest([], 1), -1);
  assert.equal(nearest(r.frames.slice(0, 3), 0.125), 2);
  assert.equal(clock(59.996), '01:00.00');
});
test('text export preserves manual vs sample labels and never embeds a path', () => {
  const r = review(demoData());
  r.swings.push(describe(r.frames, 53, true));
  const text = report({
    demo: true,
    review: r,
    hand: 'right',
    start: 0,
    end: 9,
    name: 'sensitive-name',
  });
  for (const piece of ['模拟示例', '手动标记', '00:01.53', '试试先举起'])
    assert.ok(text.includes(piece));
  assert.ok(!text.includes('sensitive-name'));
});
