// Shot cues are estimates, not calibrated probabilities. Every input is an observation
// in the selected video. Work in torso lengths and within one unbroken pose sequence.
const local = (frames, f, pre, post) =>
  frames.filter((g) => !g.issue && g.run === f.run && g.t >= f.t - pre && g.t <= f.t + post);
const distance = (a, b) => Math.hypot(a.dx - b.dx, a.h - b.h);
const median = (a) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : null);
const span = (f, ratio) => (Math.abs(f.p[6][0] - f.p[5][0]) * ratio) / f.body;
const lean = (g, ratio) => ((g.center[0] - (g.p[11][0] + g.p[12][0]) * 0.5) * ratio) / g.body;

// A low wrist alone is also present during recovery. Require a compact push,
// a quiet trunk, paired hands in preparation and no overhead motion nearby.
export function shortPush(frames, i, left, ratio) {
  const f = frames[i];
  if (!f || f.issue || f.h > -0.16 || f.h < -1.3) return false;
  const window = local(frames, f, 0.63, 0.52);
  const pre = window.filter((g) => g.t < f.t - 0.05),
    post = window.filter((g) => g.t > f.t + 0.05);
  if (pre.length < 3 || post.length < 3 || window.some((g) => g.h > 0.22 || g.raisedElbow))
    return false;
  if (
    window.some(
      (g) =>
        Math.hypot((g.center[0] - f.center[0]) * ratio, g.center[1] - f.center[1]) > 0.48 * f.body,
    )
  )
    return false;
  const paired = pre.filter((g) => {
    if (g.free == null || g.free > 0.16 || g.free < -1.16) return false;
    const dx = ((g.p[9][0] - g.p[10][0]) * ratio) / g.body;
    return Math.hypot(dx, g.h - g.free) < 0.86;
  });
  if (paired.length < 2) return false;
  // Separate a serve from the arms rising together after an overhead finish.
  const settled = pre.some(
    (g, k) => k > 0 && distance(g, pre[k - 1]) < 1.15 * (g.t - pre[k - 1].t),
  );
  if (!settled) return false;
  const a = pre.slice(-4),
    b = post.slice(0, 4);
  const push = median(b.map((g) => g.dx)) - median(a.map((g) => g.dx));
  const rise = median(b.map((g) => g.h)) - median(a.map((g) => g.h));
  const crossed = pre.some((g) => g.dx * (g.p[left ? 5 : 6][0] - g.center[0]) < 0);
  const release = b.some(
    (g) => g.free != null && g.free < median(paired.map((u) => u.free)) - 0.075,
  );
  return (
    (release ||
      (crossed &&
        b.some((g) => g.free != null && g.free <= median(paired.map((p) => p.free)) + 0.04))) &&
    Math.abs(push) > 0.06 &&
    rise > -0.045 &&
    Math.hypot(push, rise) > 0.22 &&
    Math.hypot(push, rise) < 1.35
  );
}

const reasons = {
  push: [
    '双手在肩下靠近，持拍腕小幅前送',
    'Hands close below the shoulders, followed by a short push',
  ],
  turn: ['引拍时肩线收窄，持拍腕由低处上举', 'Narrowing shoulder line and a low-to-high wind-up'],
  cross: ['引拍跨过身体中线，持拍腕随后上举', 'Cross-body wind-up followed by an upward reach'],
  rise: ['手腕上举，出球轨迹明显上扬', 'Raised wrist with a rising outgoing path'],
  down: ['高位挥拍，出球轨迹快速向下', 'Overhead motion with a fast descending path'],
  soft: ['高位挥拍，出球缓慢下落', 'Overhead motion with a slower descending path'],
  power: [
    '挥拍后手腕快速下落，躯干前倾变化明显',
    'Rapid downward follow-through and change of trunk lean',
  ],
  hold: ['手腕高位停留，随挥幅度较小', 'Wrist stays high with a short follow-through'],
  reach: [
    '高位伸展后完整随挥，未见清晰出球',
    'High reach and full follow-through without clear flight',
  ],
  close: [
    '过顶动作相似，出球方向或快慢不够清楚',
    'Similar overhead motions. Flight direction or pace is ambiguous',
  ],
  sparse: ['可测姿态太少，请核对原片', 'Too few visible poses. Check the footage'],
  side: ['球路上扬，正反手依据有限', 'Rising flight. Limited evidence of racket side'],
};
export function reasonFor(s, en = false) {
  if (!s?.prediction) return '';
  if (s.override) return en ? 'Corrected for this swing only' : '已单独修正这一拍';
  return reasons[s.prediction.reason]?.[+en] || '';
}
export function recognitionLabel(s, en = false) {
  if (s?.override) return en ? 'Manual' : '已修正';
  if (!s?.prediction) return en ? 'Selected' : '指定动作';
  if (s.mode === 'overhead') return en ? 'Check shot' : '待确认';
  return s.prediction.tentative ? (en ? 'Tentative' : '初判') : en ? 'Estimated' : '自动识别';
}
export function classify(review, sw, cue, ratio) {
  const pick = (mode, reason, tentative = false) => ({ mode, reason, tentative });
  if (sw.mode === 'serve') return pick('serve', 'push', !cue?.out);
  const f = review.frames[sw.index];
  const window = local(review.frames, f, 0.72, 0.45);
  const pre = window.filter((g) => g.t < f.t - 0.115),
    post = window.filter((g) => g.t > f.t + 0.06);
  const loaded = pre.slice(-7);
  const out = cue?.out;
  // Use only outgoing tracks already matched to this wrist. Direction is projected
  // onto the image plane. The speed ratio here is not a physical shuttle speed.
  const supported = out && (cue.turn || cue.source === 'both' || Math.abs(cue.t - f.t) < 0.095);
  const slope = supported ? out.y / out.speed : 0;
  const pace = supported ? out.speed / f.body : 0;
  const side = review.left ? 5 : 6;
  const across = loaded.filter(
    (g) =>
      Math.abs(g.dx) > 0.25 &&
      span(g, ratio) > 0.23 &&
      g.dx * (g.p[side][0] - g.center[0]) < 0 &&
      g.h < 0.65,
  );
  const turned = loaded.filter(
    (g) => span(g, ratio) < span(f, ratio) * 0.64 && g.h < 0.25 && g.free != null && g.free < -0.25,
  );
  const high = f.h > 0.47;
  const back = high && (turned.length >= 2 || across.length >= 3);
  if (back && (!supported || slope < -0.1))
    return pick('backhand', turned.length >= 2 ? 'turn' : 'cross', !supported);
  if (high && supported && slope < -0.2 && pace >= 2.0)
    return pick('clear', pre.length < 2 ? 'side' : 'rise', pre.length < 2 || !cue.turn);
  if (high && supported && slope >= 0.22 && pace >= 10.5)
    return pick('smash', 'down', pre.length < 2 || !cue.turn);
  if (high && supported && slope >= 0.075 && pace >= 1.6 && pace <= 7.6)
    return pick('drop', 'soft', pre.length < 2 || !cue.turn);
  if (!high || loaded.length < 3 || post.length < 3) return pick('overhead', 'sparse', true);
  if (supported) return pick('overhead', 'close', true);
  const finish = post.filter((g) => g.t <= f.t + 0.34);
  const wind = loaded.filter((g) => g.h > 0.28).length >= 2;
  const fall = Math.max(0, ...finish.map((g) => (f.h - g.h) / (g.t - f.t)));
  const trunk = Math.max(
    0,
    ...finish.map((g) => Math.abs(lean(g, ratio) - median(loaded.map((a) => lean(a, ratio))))),
  );
  if (wind && fall > 5.2 && trunk > 0.41 && f.raisedElbow) return pick('smash', 'power', true);
  if (
    wind &&
    f.h > 0.75 &&
    post.at(-1).t - f.t > 0.34 &&
    post.every((g) => g.h > 0.33) &&
    Math.max(...finish.map((g) => distance(f, g))) < 1.2
  )
    return pick('drop', 'hold', true);
  if (
    wind &&
    f.h > 0.92 &&
    f.elbow > 147 &&
    post.some((g) => g.h < 0.1) &&
    trunk < 0.41 &&
    loaded.some((g) => g.free != null && g.free > 0.05)
  )
    return pick('clear', 'reach', true);
  return pick('overhead', 'close', true);
}
