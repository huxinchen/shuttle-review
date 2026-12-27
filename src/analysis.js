import { coach } from './coach.js';
import { reversals, locate } from './shuttle.js';
import { shortPush, classify } from './recognition.js';
// Times in seconds, positions in video coordinates [x / width, y / height, visibility].
// Thresholds below govern signal quality and peak selection, never performance grades.
export const visible = (p) =>
  !!p &&
  p.length >= 3 &&
  p.every(Number.isFinite) &&
  p[2] >= 0.6 &&
  p[0] >= 0 &&
  p[0] <= 1 &&
  p[1] >= 0 &&
  p[1] <= 1;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const clock = (t) => {
  const cs = Math.round(t * 100);
  return (
    String(Math.floor(cs / 6000)).padStart(2, '0') +
    ':' +
    ((cs % 6000) / 100).toFixed(2).padStart(5, '0')
  );
};
const median = (values) => {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b);
  return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null;
};
const midpoint = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
export function angle(a, b, c, w, h) {
  const x = (a[0] - b[0]) * w,
    y = (a[1] - b[1]) * h;
  const u = (c[0] - b[0]) * w,
    v = (c[1] - b[1]) * h;
  const den = Math.hypot(x, y) * Math.hypot(u, v);
  return den < 1e-6 ? null : (Math.acos(clamp((x * u + y * v) / den, -1, 1)) * 180) / Math.PI;
}

function measure({ t, people }, w, h, left, crop) {
  if (people.length !== 1) return { t, issue: people.length ? 'many' : 'missing' };
  const p = people[0];
  const [s, e, r, other] = left ? [5, 7, 9, 10] : [6, 8, 10, 9];
  if (![5, 6, 11, 12].every((i) => visible(p[i]))) return { t, p, issue: 'torso' };
  const a = midpoint(p[5], p[6]),
    b = midpoint(p[11], p[12]);
  const scale = Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h);
  if (scale < h * (crop?.h || 1) * 0.065) return { t, p, issue: 'small' };
  if (!visible(p[r]) || !visible(p[e]) || b[1] - a[1] < 0.025) return { t, p, issue: 'arm' };
  const elbow = angle(p[s], p[e], p[r], w, h);
  const level = (i) => ((a[1] - p[i][1]) * h) / scale;
  if (elbow == null || Math.abs(level(r)) > 2.15) return { t, p, issue: 'arm' };
  return {
    t,
    p,
    h: level(r),
    body: scale / h,
    dx: ((p[r][0] - a[0]) * w) / scale,
    raisedElbow: p[e][1] < p[s][1],
    free: visible(p[other]) ? level(other) : null,
    elbow,
    center: a,
    scale,
  };
}

export function nearest(frames, t) {
  if (!frames.length) return -1;
  let a = 0,
    b = frames.length - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (frames[m].t < t) a = m + 1;
    else b = m;
  }
  return a && t - frames[a - 1].t < frames[a].t - t ? a - 1 : a;
}

function candidates(frames) {
  const possible = [];
  frames.forEach((f, i) => {
    if (f.issue || f.smooth < 0.21) return;
    const nearby = frames
      .slice(Math.max(0, i - 28), i + 29)
      .filter((g) => g.run === f.run && Math.abs(g.t - f.t) <= 1.76);
    if (nearby.some((g) => Math.abs(g.t - f.t) < 0.24 && g.smooth > f.smooth)) return;
    if (nearby.filter((g) => Math.abs(g.t - f.t) < 0.155 && g.h > 0.17).length < 2) return;
    const before = nearby.filter((g) => g.t < f.t - 0.09);
    const after = nearby.filter((g) => g.t > f.t + 0.09);
    if (before.length < 2) return;
    const up = f.smooth - Math.min(...before.map((g) => g.smooth));
    const down = f.smooth - Math.min(...after.map((g) => g.smooth));
    const full = after.length >= 2 && Math.min(up, down) >= 0.24 && up + down >= 0.84;
    // Occlusion on follow-through is common. Keep only a strong, corroborated rise.
    const partial =
      after.length < 3 &&
      before.length >= 4 &&
      up >= 0.7 &&
      nearby.filter((g) => Math.abs(g.t - f.t) < 0.16 && g.h > 0.66 && g.raisedElbow).length >= 2;
    if (!full && !partial) return;
    const corroborated = f.h - f.smooth <= 0.18 ? f.h : f.smooth - 0.05;
    possible.push({ i, f, strength: corroborated + 0.1 * Math.max(0, Math.min(up, down)) });
  });
  const chosen = [];
  for (const { i, f } of possible.sort((a, b) => b.strength - a.strength)) {
    if (chosen.every((j) => Math.abs(f.t - frames[j].t) > 0.78)) chosen.push(i);
  }
  return chosen.sort((a, b) => a - b);
}

export const describe = (frames, index, manual = false, mode = 'clear', en = false) =>
  coach(frames, index, manual, mode, en);

// Recompute one shot without disturbing the other markers or user-confirmed times.
export function reviewShot(review, index, manual, mode, en, options, edit = {}) {
  const { aspect, tracks = [], sounds = [], stamps = [] } = options;
  const isPush = mode === 'auto' && shortPush(review.frames, index, review.left, aspect);
  const initial = mode === 'auto' ? (isPush ? 'serve' : 'overhead') : mode;
  const first = describe(review.frames, index, manual, initial, en);
  if (!first || first.bookmark) return first;
  const find = (s) =>
    options.flight === false ? null : locate(s, review, tracks, sounds, aspect, stamps);
  let cue = find(first);
  const prediction = mode === 'auto' ? classify(review, first, cue, aspect) : null;
  const override = prediction ? edit.override : null;
  const profile = override || prediction?.mode || mode;
  // A user-selected correction changes the coaching profile of an established
  // swing. It must not turn a measurable manual swing into an uneditable bookmark.
  const shot =
    profile === initial ? first : { ...describe(review.frames, index, false, profile, en), manual };
  if ((profile === 'serve') !== (initial === 'serve')) cue = find(shot);
  if (prediction) Object.assign(shot, { prediction, override });
  if (cue || options.flight)
    Object.assign(shot, { cue, contact: edit.contact?.source === 'manual' ? edit.contact : cue });
  return shot;
}

function service(frames, accept = () => true) {
  const options = [];
  for (let i = 2; i < frames.length - 2; i++) {
    const f = frames[i],
      a = frames[i - 2],
      b = frames[i + 2];
    if (f.issue || a.run !== f.run || b.run !== f.run || f.h > 0.16 || f.h < -1.5) continue;
    const move = Math.hypot(a.dx - b.dx, a.h - b.h);
    const delta = Math.abs(a.elbow - b.elbow);
    if (move > 0.22 && Math.abs(a.dx - b.dx) > 0.055 && delta > 4 && b.h >= a.h - 0.06 && accept(i))
      options.push({ i, t: f.t, v: move + delta / 160 });
  }
  const chosen = [];
  for (const p of options.sort((a, b) => b.v - a.v)) {
    if (chosen.every((q) => Math.abs(q.t - p.t) > 1.4)) chosen.push(p);
  }
  return chosen.sort((a, b) => a.i - b.i).map((p) => p.i);
}

export function analyze(input, w, h, hand = 'right', mirrored = false, options = {}) {
  const { mode = 'clear', en = false, crop, fps = 15 } = options;
  const left = (hand === 'left') !== mirrored;
  const frames = input.map((f) => measure(f, w, h, left, crop));
  const issues = {};
  let previous,
    run = 0,
    good = 0;
  for (const f of frames) {
    if (f.issue) {
      issues[f.issue] = (issues[f.issue] || 0) + 1;
      continue;
    }
    if (
      !previous ||
      f.t - previous.t > 2.15 / fps ||
      f.t <= previous.t ||
      Math.hypot((f.center[0] - previous.center[0]) * w, (f.center[1] - previous.center[1]) * h) >
        f.scale * 0.84 ||
      Math.max(previous.scale / f.scale, f.scale / previous.scale) > 1.62
    )
      run++;
    f.run = run;
    previous = f;
    good++;
  }
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f.issue)
      f.smooth = median(
        frames
          .slice(Math.max(i - 1, 0), i + 2)
          .filter((g) => g.run === f.run)
          .map((g) => g.h),
      );
  }
  const coverage = good / Math.max(1, frames.length);
  const indices =
    good >= 8 && coverage >= 0.2 ? (mode === 'serve' ? service(frames) : candidates(frames)) : [];
  // A fast overhead stroke may be visible for just a few frames. Never bridge a gap in
  // the pose series. Instead, require an independent reversal of a nearby shuttle track.
  if (options.tracks && mode !== 'serve' && good >= 8) {
    for (const cue of reversals(options.tracks, w / h)) {
      const neighbors = frames.filter(
        (g) => !g.issue && Math.abs(g.t - cue.t) < 0.18 && g.raisedElbow && g.h > 0.5,
      );
      const eligible = neighbors.filter((f) => {
        const wrist = f.p[left ? 9 : 10];
        const distance = Math.hypot(((wrist[0] - cue.x) * w) / h, wrist[1] - cue.y) / f.body;
        return (
          distance >= 0.24 &&
          distance <= 1.95 &&
          cue.y < wrist[1] + 0.2 * f.body &&
          neighbors.some((q) => q !== f && q.run === f.run) &&
          (frames.some(
            (q) => q.run === f.run && q.t < f.t && f.t - q.t < 0.5 && f.h - q.h > 0.42,
          ) ||
            (Math.abs(f.t - cue.t) < 0.1 &&
              f.h > 0.82 &&
              neighbors.some(
                (q) => q.run === f.run && q.t > f.t && q.t - f.t < 0.14 && f.h - q.h > 0.16,
              )))
        );
      });
      if (eligible.length && indices.every((i) => Math.abs(frames[i].t - cue.t) > 0.7)) {
        indices.push(frames.indexOf(eligible.sort((a, b) => b.h - a.h)[0]));
      }
    }
    indices.sort((a, b) => a - b);
  }
  if (mode === 'auto' && good >= 8 && coverage >= 0.2) {
    const serves = service(
      frames,
      (i) =>
        indices.every((j) => Math.abs(frames[i].t - frames[j].t) > 1.12) &&
        shortPush(frames, i, left, w / h),
    );
    indices.push(...serves);
    indices.sort((a, b) => a - b);
  }
  const opts = { ...options, aspect: w / h };
  const swings = indices.map((i) =>
    reviewShot({ frames, left }, i, false, mode, en, opts, options.edits?.get(i)),
  );
  const reason = Object.entries(issues).sort((a, b) => b[1] - a[1])[0]?.[0];
  const hints = {
    many: '画面中有多人，请裁剪到一位球员后重试。',
    missing: '没有稳定识别到人体。请在光线充足处固定相机，单人全身入镜。',
    small: '球员在画面里太小。请靠近一点，保留举拍空间。',
    arm: '持拍侧肩、肘、腕不够清楚。请检查持拍手和镜像设置。',
    torso: '肩部或髋部被挡住了。请调整机位，让躯干和双手完整入镜。',
  };
  const hint = en
    ? coverage < 0.55
      ? 'Keep one person in view. Check the crop, wrist, shoulder and hip visibility.'
      : 'No clear motion. Check the shot, hand and mirror settings, or mark a frame manually.'
    : mode === 'serve' && coverage >= 0.55
      ? '未找到清晰的肩下推送。可以暂停在发球动作附近手动标记。'
      : coverage < 0.55 || good < 8
        ? hints[reason] || '请录制一次完整动作。'
        : '没找到清楚的举腕和回落过程。检查持拍手与镜像设置，或暂停后手动标记可测画面。';
  return { frames, swings, coverage, good, issues, left, hint };
}
