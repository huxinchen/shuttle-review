import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, reviewShot } from '../src/analysis.js';
import { demoData, demoFlights, pose } from '../src/demo.js';
import { snapshot, textReport } from '../src/session.js';
import { impulses, locate, reversals } from '../src/shuttle.js';
import { reasonFor } from '../src/recognition.js';
const aspect = 1000 / 570;
const auto = (raw, tracks = [], opts = {}) =>
  analyze(raw, 1000, 570, 'right', false, { mode: 'auto', tracks, ...opts });
const flights = (s, f, speed, fall) => {
  const x = f.p[10][0] + 0.05,
    y = f.p[10][1] - 0.094;
  const segment = (dx, dy, sign) =>
    Array.from({ length: 6 }, (_, i) => {
      const dt = (i + 0.5) / 30;
      return { t: s.at + dt * sign, x: x + (dx * dt) / aspect, y: y + dy * dt };
    }).sort((a, b) => a.t - b.t);
  return [segment(0.85, -0.17, -1), segment(speed, fall, 1)];
};
test('mixed practice uses the same per-shot classifier, with or without labels in the UI', () => {
  const raw = demoData('auto'),
    tracks = demoFlights();
  const results = auto(raw, tracks);
  assert.deepEqual(
    results.swings.map((s) => s.mode),
    ['clear', 'smash', 'serve'],
  );
  assert.ok(
    results.swings.every(
      (s) => s.contact && s.advice.length === 5 && s.contact.source !== 'manual',
    ),
  );
  const en = auto(raw, tracks, { en: true });
  assert.deepEqual(
    en.swings.map((s) => s.prediction),
    results.swings.map((s) => s.prediction),
  );
  const state = {
    review: en,
    mode: 'auto',
    hand: 'right',
    demo: true,
    en: true,
    start: 0,
    end: 9,
    selected: 0,
  };
  const report = textReport(state);
  assert.doesNotMatch(report, /[\u4e00-\u9fff]/);
  assert.match(report, /Backhand short serve/);
  assert.match(report, /Forehand smash/);
  assert.equal(snapshot(state).count, 1);
  assert.equal(snapshot({ ...state, selected: 1 }).mode, 'smash');
});
test('same posture can give three different shot estimates depending on outgoing flight', () => {
  const raw = demoData().slice(0, 45);
  const base = auto(raw),
    s = base.swings[0],
    f = base.frames[s.index];
  assert.equal(s.mode, 'overhead');
  for (const [dx, dy, mode] of [
    [1.1, -0.4, 'clear'],
    [2.3, 1.1, 'smash'],
    [0.8, 0.2, 'drop'],
    [1.45, 0.2, 'overhead'],
  ]) {
    const [out] = auto(raw, flights(s, f, dx, dy)).swings;
    assert.equal(out.mode, mode);
    assert.equal(out.contact.source, 'turn');
    assert.ok(reasonFor(out));
  }
});
test('automatic profiles detect backhand preparation and compact short pushes', () => {
  for (const mode of ['serve', 'backhand']) {
    const raw = demoData(mode);
    assert.deepEqual(
      auto(raw).swings.map((s) => s.mode),
      [mode, mode, mode],
    );
    for (const {
      people: [p],
    } of raw)
      for (let i = 5; i <= 15; i += 2) [p[i], p[i + 1]] = [p[i + 1], p[i]];
    for (const [hand, mirror] of [
      ['left', false],
      ['right', true],
    ]) {
      const r = analyze(raw, 1000, 570, hand, mirror, { mode: 'auto' });
      assert.deepEqual(
        r.swings.map((s) => s.mode),
        [mode, mode, mode],
      );
    }
  }
});
test('low movement, stationary bookmarks and single-arm recovery are not automatic serves', () => {
  const raw = demoData('serve');
  for (const f of raw) f.people[0][9][2] = 0;
  assert.equal(auto(raw).swings.length, 0);
  const still = demoData().map((f) => ({ ...f, people: raw[0].people }));
  const r = auto(still);
  assert.equal(r.swings.length, 0);
  assert.equal(reviewShot(r, 20, true, 'auto', false, { aspect }).bookmark, true);
});
test('correction survives reanalysis and does not erase contact or alter another swing', () => {
  const raw = demoData('auto'),
    tracks = demoFlights(),
    r = auto(raw, tracks);
  const index = r.swings[1].index;
  const edits = new Map([[index, { override: 'drop', contact: { t: 4.55, source: 'manual' } }]]);
  const corrected = auto(raw, tracks, { edits, flight: true });
  assert.deepEqual(
    corrected.swings.map((s) => s.mode),
    ['clear', 'drop', 'serve'],
  );
  assert.equal(corrected.swings[1].prediction.mode, 'smash');
  assert.equal(corrected.swings[1].contact.t, 4.55);
  assert.ok(corrected.swings[1].advice.some((a) => a.drill.includes('吊球')));
  assert.deepEqual(auto(raw, tracks).swings, r.swings);
});
test('trajectory meeting is inside the gap and snaps to a sampled frame, not a delayed echo', () => {
  const raw = demoData().slice(0, 45);
  const r = auto(raw),
    s = r.swings[0],
    f = r.frames[s.index];
  const lines = flights(s, f, 2.4, 1.05);
  const [hit] = reversals(lines, aspect);
  assert.ok(Math.abs(hit.t - s.at) < 1e-6);
  assert.ok(hit.from < hit.t && hit.to > hit.t);
  const stamps = [s.at - 0.025, s.at + 0.008, s.at + 0.041];
  const cue = locate(s, r, lines, [{ t: s.at + 0.04, strength: 10 }], aspect, stamps);
  assert.equal(cue.source, 'both');
  assert.equal(cue.t, stamps[1]);
  assert.equal(cue.soundDelta, 40);
  assert.equal(cue.level, 'strong');
  assert.equal(
    locate(s, r, lines, [{ t: s.at + 0.14, strength: 500 }], aspect, stamps).source,
    'turn',
  );
  const disconnected = lines.map((line, i) => line.map((p) => ({ ...p, y: p.y + i * 0.09 })));
  assert.equal(reversals(disconnected, aspect).length, 0);
});
test('echoes, a sustained noise, competing sounds and a missing wrist are handled conservatively', () => {
  const series = Array.from({ length: 61 }, (_, i) => ({
    t: i * 0.008,
    v: i === 20 ? 0.22 : i === 31 ? 0.16 : 0.002,
  }));
  const cues = impulses(series);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].t, 0.16);
  assert.equal(
    impulses(series.map((p, i) => ({ ...p, v: i > 15 && i < 44 ? 0.25 : 0.001 }))).length,
    0,
  );
  const r = auto(demoData()),
    s = r.swings[1];
  const sounds = [
    { t: s.at - 0.08, strength: 15 },
    { t: s.at + 0.07, strength: 25 },
  ];
  assert.equal(locate(s, r, [], sounds, aspect), null);
  assert.equal(locate(s, r, [], [{ t: s.at + 0.135, strength: 230 }], aspect), null);
  const lines = flights(s, r.frames[s.index], 1.5, -0.6);
  r.frames[s.index].issue = 'arm';
  assert.equal(locate(s, r, lines, sounds, aspect), null);
});
test('fast sampling does not mislabel the return to ready position as a new serve', () => {
  for (const m of ['auto', 'backhand', 'clear', 'smash', 'drop', 'serve']) {
    const raw = Array.from({ length: 90 }, (_, i) => ({
      t: i / 10,
      people: [pose(i / 10, m).pts.map(([x, y]) => [x / 1000, y / 570, 1])],
    }));
    const r = auto(raw, m === 'auto' ? demoFlights() : [], { fps: 10 });
    assert.equal(r.swings.length, 3, m);
    assert.equal(
      r.swings.filter((s) => s.mode === 'serve').length,
      m === 'auto' ? 1 : m === 'serve' ? 3 : 0,
    );
  }
});
test('a straight flight split by a dropped frame is not a contact, even with a sound cue', () => {
  const r = auto(demoData()),
    s = r.swings[0],
    f = r.frames[s.index];
  const segments = [-1, 1].map((sign) =>
    Array.from({ length: 6 }, (_, i) => {
      const dt = ((i + 1) * sign) / 30;
      return { t: s.at + dt, x: f.p[10][0] + 0.04 + dt / aspect, y: f.p[10][1] - 0.12 + dt * 0.14 };
    }).sort((a, b) => a.t - b.t),
  );
  assert.equal(reversals(segments, aspect).length, 0);
  assert.equal(locate(s, r, segments, [], aspect), null);
  assert.equal(locate(s, r, segments, [{ t: s.at, strength: 30 }], aspect), null);
});
