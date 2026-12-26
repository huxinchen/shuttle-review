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

function measure({ t, people }, w, h, left) {
  if (people.length !== 1) return { t, issue: people.length ? 'many' : 'missing' };
  const p = people[0];
  const [s, e, r, other] = left ? [5, 7, 9, 10] : [6, 8, 10, 9];
  if (![5, 6, 11, 12].every((i) => visible(p[i]))) return { t, p, issue: 'torso' };
  const a = midpoint(p[5], p[6]),
    b = midpoint(p[11], p[12]);
  const scale = Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h);
  if (scale < h * 0.065) return { t, p, issue: 'small' };
  if (!visible(p[r]) || !visible(p[e]) || b[1] - a[1] < 0.025) return { t, p, issue: 'arm' };
  const elbow = angle(p[s], p[e], p[r], w, h);
  const level = (i) => ((a[1] - p[i][1]) * h) / scale;
  if (elbow == null || Math.abs(level(r)) > 2.15) return { t, p, issue: 'arm' };
  return {
    t,
    p,
    h: level(r),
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
      .slice(Math.max(0, i - 18), i + 19)
      .filter((g) => g.run === f.run && Math.abs(g.t - f.t) <= 1.05);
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

export function describe(frames, index, manual = false) {
  const f = frames[index];
  if (!f || f.issue) return null;
  const window = (from, to) =>
    frames.filter((g) => g.run === f.run && g.t - f.t >= from - 1e-5 && g.t - f.t <= to + 1e-5);
  const prep = window(-0.85, -0.14),
    top = window(-0.075, 0.075),
    tail = window(0.32, 0.83);
  const sides = prep.filter((g) => g.free != null);
  const advice = [];
  const missing = (name, detail, drill) =>
    advice.push({ name, title: '需要补拍', detail, drill, at: null, kind: 'gap' });
  const review = (name, title, detail, drill, at, focus = false) =>
    advice.push({ name, title, detail, drill, at, kind: focus ? 'focus' : 'seen' });
  const ref = manual ? '标记帧' : '高点';
  if (sides.length < 4 || sides.length < prep.length * 0.6 || f.t - sides[0].t < 0.44) {
    missing(
      '准备',
      '前段没有连续看清非持拍手，暂时无法判断它的准备位置。',
      '让两只手都留在画面里，挥拍前多拍一秒。',
    );
  } else {
    const raised = sides.filter((g) => g.free > 0);
    const best = sides.reduce((a, b) => (a.free >= b.free ? a : b));
    const count = raised.length;
    const lowered = top.filter((g) => g.free != null);
    const drop = lowered.length >= 2 && best.free - median(lowered.map((g) => g.free)) > 0.3;
    if (count >= 2)
      review(
        '准备',
        drop ? '留意双臂配合' : '回看非持拍手回收',
        '准备段有 ' +
          count +
          ' 帧非持拍手腕高于肩线。' +
          (drop ? '到' + ref + '附近，这只手已经回落。' : '对照前挥画面，看看这只手如何回收。'),
        '先侧身举起非持拍臂，前挥时自然收回。慢做 3 次，回放检查两臂能否连贯配合。',
        best.t,
      );
    else
      review(
        '准备',
        '试试先举起非持拍手',
        '准备段看清了 ' +
          sides.length +
          ' 帧，' +
          (count ? '只有 1 帧' : '没有一帧') +
          '看到非持拍手腕高于肩线。先核对是否被身体遮挡。',
        '先做 3 次慢速空挥。侧身时用非持拍手指向假想来球，再随前挥自然收回。',
        best.t,
        true,
      );
  }
  const approach = window(-0.48, -0.12);
  if (approach.length < 3 || top.length < 2) {
    missing(
      '前挥',
      '可用的连续帧不足，无法比较前挥时的肘角变化。',
      '从侧前方拍摄，确保持拍侧肩、肘和手腕都入镜。',
    );
  } else {
    const a = Math.round(median(approach.map((g) => g.elbow))),
      b = Math.round(median(top.map((g) => g.elbow)));
    const opened = b - a >= 12;
    review(
      '前挥',
      opened ? '观察向上伸展' : '对照前挥的伸展过程',
      '持拍侧肘角从约 ' +
        a +
        '° 变为 ' +
        b +
        '°（' +
        ref +
        '附近）。' +
        (opened ? '画面里能看到肘部打开。' : '画面未显示明显的肘角增大，先核对拍摄方向。'),
      '放慢引拍，朝持拍肩前上方自然伸展，再顺势随挥。不要刻意锁肘。换相同机位复拍 3 次。',
      f.t,
      !opened,
    );
  }
  if (tail.length < 4 || tail.at(-1).t - f.t < 0.58) {
    missing(
      '还原',
      '后段缺少连续画面，无法观察随挥后的衔接。',
      '拍完挥拍继续录一秒，保留双脚和下一次准备姿势。',
    );
  } else {
    const low = tail.filter((g) => g.h <= 0);
    const crossed = low.length >= 2;
    review(
      '还原',
      crossed ? '检查下一拍的准备' : '回看随挥与还原',
      crossed
        ? ref +
            '后约 ' +
            (low[0].t - f.t).toFixed(2) +
            ' 秒的采样画面中，持拍手腕已回到肩线或以下。'
        : '在' + ref + '后这段可见画面里，持拍手腕大多还在肩线上方。请回看后续动作。',
      '做一次轻松空挥，顺势随挥后回到准备姿势，再接下一拍。连续做 3 次，检查衔接是否自然。',
      crossed ? low[0].t : tail.at(-1).t,
      !crossed,
    );
  }
  return {
    index,
    manual,
    at: f.t,
    height: f.h,
    angle: f.elbow,
    advice,
    start: Math.max(frames[0].t, f.t - 1.08),
    end: Math.min(frames.at(-1).t, f.t + 1.12),
  };
}

export function analyze(input, w, h, hand = 'right', mirrored = false) {
  const left = (hand === 'left') !== mirrored;
  const frames = input.map((f) => measure(f, w, h, left));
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
      f.t - previous.t > 0.146 ||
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
  const indices = good >= 8 && coverage >= 0.2 ? candidates(frames) : [];
  const swings = indices.map((i) => describe(frames, i));
  const reason = Object.entries(issues).sort((a, b) => b[1] - a[1])[0]?.[0];
  const hints = {
    many: '画面中有多人，请裁剪到一位球员后重试。',
    missing: '没有稳定识别到人体。请在光线充足处固定相机，单人全身入镜。',
    small: '球员在画面里太小。请靠近一点，保留举拍空间。',
    arm: '持拍侧肩、肘、腕不够清楚。请检查持拍手和镜像设置。',
    torso: '肩部或髋部被挡住了。请调整机位，让躯干和双手完整入镜。',
  };
  const hint =
    coverage < 0.55 || good < 8
      ? hints[reason] || '请录制一次完整动作。'
      : '没找到清楚的举腕和回落过程。检查持拍手与镜像设置，或暂停后手动标记可测画面。';
  return { frames, swings, coverage, good, issues, left, hint };
}
