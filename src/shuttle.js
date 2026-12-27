// White, moving, compact components. Keep court coordinates independent of the player's crop.
// An isolated bright point never makes a trajectory.
export function gray(pixels) {
  const out = new Uint8Array(pixels.length >> 2);
  for (let i = 0, j = 0; i < out.length; i++, j += 4)
    out[i] = (pixels[j] * 3 + pixels[j + 1] * 5 + pixels[j + 2] * 2) / 10;
  return out;
}
export function spots(a, b, c, w, h) {
  const mask = new Uint8Array(b.length),
    queue = new Int32Array(b.length);
  const candidates = [],
    r = Math.max(3, Math.round(w / 150));
  for (let y = r; y < h - r; y++)
    for (let x = r, i = y * w + r; x < w - r; x++, i++) {
      const v = b[i];
      if (v < 138 || v - Math.max(a[i], c[i]) < 19 || v - Math.min(a[i], c[i]) < 33) continue;
      if (4 * v - b[i - r] - b[i + r] - b[i - r * w] - b[i + r * w] < 98) continue;
      mask[i] = 1;
    }
  for (let i = w; i < b.length - w; i++) {
    if (!mask[i]) continue;
    let n = 1,
      xmin = w,
      xmax = 0,
      ymin = h,
      ymax = 0,
      mass = 0,
      sx = 0,
      sy = 0;
    mask[i] = 0;
    queue[0] = i;
    for (let j = 0; j < n; j++) {
      const k = queue[j],
        x = k % w,
        y = Math.floor(k / w);
      xmin = Math.min(xmin, x);
      ymin = Math.min(ymin, y);
      xmax = Math.max(xmax, x);
      ymax = Math.max(ymax, y);
      const value = b[k] - (a[k] + c[k]) * 0.5;
      mass += value;
      sx += x * value;
      sy += y * value;
      for (let row = -w; row <= w; row += w)
        for (let q = k + row - 1; q <= k + row + 1; q++)
          if (mask[q]) {
            mask[q] = 0;
            queue[n++] = q;
          }
    }
    const width = xmax - xmin + 1,
      height = ymax - ymin + 1;
    if (
      n < 3 ||
      n > w * w * 0.00042 ||
      Math.max(width, height) > w * 0.035 ||
      Math.max(width / height, height / width) > 5.5
    )
      continue;
    const x = sx / mass,
      y = sy / mass;
    let bright = 0;
    for (let j = 0; j < 12; j++) {
      const angle = (Math.PI * j) / 6;
      const xx = Math.round(x + Math.cos(angle) * (width * 0.57 + r)),
        yy = Math.round(y + Math.sin(angle) * (height * 0.57 + r));
      if (xx >= 0 && xx < w && yy >= 0 && yy < h && b[yy * w + xx] > 183) bright++;
    }
    if (bright > 5) continue;
    // Shoes and shirts move within much larger changing regions. Suppress busy surroundings.
    let clutter = 0,
      checked = 0;
    for (let m = -3; m <= 3; m++)
      for (let n = -3; n <= 3; n++) {
        if (Math.max(Math.abs(m), Math.abs(n)) < 2) continue;
        const xx = Math.round(x + m * r),
          yy = Math.round(y + n * r);
        if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
        const off = yy * w + xx;
        checked++;
        if (Math.abs(b[off] - a[off]) > 23 || Math.abs(b[off] - c[off]) > 23) clutter++;
      }
    if (clutter > checked * 0.18) continue;
    candidates.push({
      x: x / w,
      y: y / h,
      score: (Math.sqrt(Math.min(30, n)) * mass) / n / (1 + 0.7 * bright),
    });
  }
  return candidates.sort((p, q) => q.score - p.score).slice(0, 22);
}
export function makeDetector(w, h) {
  let a, b, t;
  const rows = [];
  return {
    push(now, frame) {
      if (b) {
        let delta = 0;
        for (let k = 0; k < frame.length; k += 29) delta += Math.abs(frame[k] - b[k]);
        if ((delta * 29) / frame.length < 0.28) {
          // A small shuttle can be the only foreground change in fixed-camera footage.
          let changed = 0;
          for (let k = 0; k < frame.length && changed < 5; k++)
            if (Math.abs(frame[k] - b[k]) > 32) changed++;
          if (changed < 5) return;
        }
      }
      if (a && b) rows.push({ t, points: spots(a, b, frame, w, h) });
      a = b;
      b = frame;
      t = now;
    },
    rows,
  };
}
const dist = (a, b, ratio) => Math.hypot((a.x - b.x) * ratio, a.y - b.y);
// Track seeds need five observations with coherent velocity. A single missed frame is allowed.
export function track(rows, ratio) {
  const proposals = [];
  for (let i = 0; i < rows.length - 3; i++)
    for (const a of rows[i].points) {
      const first = { ...a, k: i, t: rows[i].t };
      for (const b of rows[i + 1].points) {
        const delta = dist(a, b, ratio);
        if (delta < 0.006 || delta > 0.245) continue;
        const path = [first, { ...b, k: i + 1, t: rows[i + 1].t }];
        let quality = a.score + b.score;
        for (let j = i + 2; j < Math.min(i + 75, rows.length); j++) {
          const p = path.at(-2),
            q = path.at(-1);
          if (j - q.k > 2 || rows[j].t - q.t > 0.15) break;
          const dt = (rows[j].t - q.t) / (q.t - p.t);
          const pred = { x: q.x + (q.x - p.x) * dt, y: q.y + (q.y - p.y) * dt };
          const tolerance = Math.min(0.042, 0.01 + dist(p, q, ratio) * 0.36) * (j - q.k);
          let best = null,
            weight = 1;
          for (const point of rows[j].points) {
            const cost = dist(point, pred, ratio) / tolerance;
            if (cost < weight && dist(point, q, ratio) > 0.0018) {
              weight = cost;
              best = point;
            }
          }
          if (best) {
            path.push({ ...best, k: j, t: rows[j].t });
            quality += best.score * (1 - weight * 0.55);
          }
        }
        const len = path.length;
        if (
          len < 5 ||
          quality / len < 95 ||
          dist(first, path.at(-1), ratio) < 0.103 ||
          len / (path.at(-1).k - i + 1) < 0.7
        )
          continue;
        proposals.push({ path, quality: (quality / len) * Math.min(12, len) ** 1.45 });
      }
    }
  const used = new Set(),
    kept = [];
  for (const { path } of proposals.sort((a, b) => b.quality - a.quality)) {
    if (path.some((p) => used.has(p.k))) continue;
    for (const p of path) used.add(p.k);
    kept.push(path);
  }
  return kept.sort((a, b) => a[0].t - b[0].t);
}

// Estimate a meeting time inside the missing interval. Use velocities local to the
// two ends, in frame-height units, so a wide video does not bias direction changes.
function velocity(a, b, ratio) {
  const dt = b.t - a.t;
  if (!(dt > 0 && dt < 0.23)) return null;
  const x = ((b.x - a.x) * ratio) / dt,
    y = (b.y - a.y) / dt;
  return { x, y, speed: Math.hypot(x, y) };
}
export function reversals(tracks, ratio) {
  const hits = [];
  for (let i = 1; i < tracks.length; i++) {
    const pre = tracks[i - 1],
      post = tracks[i];
    const a = pre.at(-3),
      b = pre.at(-1),
      c = post[0],
      d = post[2];
    if (!a || !d || pre.length < 4 || post.length < 4) continue;
    const gap = c.t - b.t;
    if (gap < 0 || gap > 0.14 || dist(b, c, ratio) > 0.215) continue;
    const u = velocity(a, b, ratio),
      v = velocity(c, d, ratio);
    if (!u || !v || Math.min(u.speed, v.speed) < 0.36 || Math.max(u.speed, v.speed) < 0.62)
      continue;
    const dot = (u.x * v.x + u.y * v.y) / (u.speed * v.speed);
    if (dot > 0.15) continue;
    const dx = (c.x - b.x) * ratio - v.x * gap,
      dy = c.y - b.y - v.y * gap;
    const vx = u.x - v.x,
      vy = u.y - v.y;
    const dt = Math.max(0, Math.min(gap, (dx * vx + dy * vy) / (vx * vx + vy * vy)));
    const error = Math.hypot(dx - dt * vx, dy - dt * vy);
    // Two disconnected paths can have opposite velocities but never meet.
    if (error > Math.min(0.055, 0.024 + gap * 0.24)) continue;
    const x = (b.x + c.x + (dt * u.x + (dt - gap) * v.x) / ratio) / 2;
    const y = (b.y + c.y + dt * u.y + (dt - gap) * v.y) / 2;
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    hits.push({ x, y, t: b.t + dt, from: b.t, to: c.t, error, out: v, turn: true });
  }
  return hits;
}

// Measure local contrast on both sides of the attack. Merge echoes, reject
// sustained sound and do not let a later reflection replace a comparable onset.
export function impulses(windows) {
  const out = [];
  windows.forEach((f, i) => {
    const nearby = windows.slice(Math.max(0, i - 15), i + 16);
    if (
      i < 2 ||
      i + 3 >= windows.length ||
      nearby.length < 8 ||
      f.v < 0.002 ||
      nearby.some((g) => Math.abs(f.t - g.t) < 0.026 && g.v > f.v)
    )
      return;
    const sorted = nearby.map((g) => g.v).sort((a, b) => a - b);
    const floor = sorted[sorted.length >> 1] + 0.0004;
    const strength = f.v / floor;
    const before = Math.max(windows[i - 2].v, windows[i - 3]?.v || 0);
    const tail = windows.slice(i + 3, i + 8);
    if (strength < 3.4 || f.v < 1.8 * before || tail.every((g) => g.v > f.v * 0.62)) return;
    const prev = out.at(-1);
    if (prev && f.t - prev.t < 0.105) {
      if (prev.strength >= strength * 0.45) return;
      out.pop();
    }
    out.push({ t: f.t, strength });
  });
  return out;
}
const closest = (a, t) =>
  a.reduce((r, p) => (!r || Math.abs(p.t - t) < Math.abs(r.t - t) ? p : r), null);
function wristAt(sw, review, t) {
  const anchor = review.frames[sw.index];
  const ok = review.frames.filter(
    (f) => !f.issue && f.run === anchor.run && Math.abs(f.t - t) < 0.105,
  );
  const before = ok.filter((f) => f.t <= t).at(-1),
    after = ok.find((f) => f.t >= t);
  const f = closest(ok, t);
  if (!f || Math.abs(f.t - t) > 0.072) return null;
  const k = review.left ? 9 : 10;
  let [x, y] = f.p[k];
  if (before && after && after.t > before.t && after.t - before.t <= 0.115) {
    const q = (t - before.t) / (after.t - before.t);
    x = before.p[k][0] * (1 - q) + after.p[k][0] * q;
    y = before.p[k][1] * (1 - q) + after.p[k][1] * q;
  }
  return { x, y, body: f.body, h: f.h };
}
function snap(t, stamps) {
  if (!stamps?.length) return t;
  const best = stamps.reduce((a, b) => (Math.abs(a - t) <= Math.abs(b - t) ? a : b));
  return Math.abs(t - best) < 0.055 ? best : t;
}
function noiseAt(sounds, t, limit) {
  let best = null,
    value = 0;
  for (const n of sounds) {
    const dt = Math.abs(n.t - t);
    if (dt > limit || n.strength < 3.4) continue;
    const score = Math.min(1.4, Math.log(n.strength) / 3) - dt / limit;
    if (!best || score > value) {
      best = n;
      value = score;
    }
  }
  return best;
}
// Occlusion or a missed detection can split a straight pass into two tracks.
// Do not turn either side of the seam into a fresh contact cue.
function continuous(pre, post, aspect) {
  if (!pre || !post || pre.length < 4 || post.length < 4) return false;
  const b = pre.at(-1),
    c = post[0],
    dt = c.t - b.t;
  if (dt <= 0 || dt > 0.16) return false;
  const u = velocity(pre.at(-3), b, aspect),
    v = velocity(c, post[2], aspect);
  if (!u || !v || u.speed < 0.08 || v.speed < 0.08) return false;
  const cosine = (u.x * v.x + u.y * v.y) / (u.speed * v.speed);
  if (cosine < 0.66 || Math.max(u.speed, v.speed) > 2.4 * Math.min(u.speed, v.speed)) return false;
  const predicted = { x: b.x + (dt * (u.x + v.x)) / (2 * aspect), y: b.y + (dt * (u.y + v.y)) / 2 };
  return dist(predicted, c, aspect) < 0.025 + dt * 0.22;
}
export function locate(sw, review, tracks = [], sounds = [], aspect, stamps = []) {
  if (!sw || sw.bookmark) return null;
  const serve = sw.mode === 'serve',
    f = review.frames[sw.index];
  if (!f || f.issue) return null;
  const choices = [];
  const turns = reversals(tracks, aspect);
  const endpoints = [];
  const through = [];
  for (const [i, line] of tracks.entries()) {
    if (line.length < 4) continue;
    const p = line[0],
      q = line.at(-1);
    if (p.t > sw.at + 0.3 || q.t < sw.at - 0.3) continue;
    const out = velocity(p, line[2], aspect),
      incoming = velocity(line.at(-3), q, aspect);
    const stitched = continuous(tracks[i - 1], line, aspect);
    if (stitched) through.push(p);
    if (out?.speed > 0.36 && !stitched) endpoints.push({ ...p, out });
    if (incoming?.speed > 0.36 && !continuous(line, tracks[i + 1], aspect)) endpoints.push(q);
  }
  for (const p of [...turns, ...endpoints]) {
    const dt = Math.abs(p.t - sw.at);
    if (dt > (p.turn ? 0.29 : 0.19)) continue;
    const wrist = wristAt(sw, review, p.t);
    if (!wrist || (!serve && wrist.h < 0.06) || (serve && wrist.h > 0.2)) continue;
    const reach = dist(p, wrist, aspect) / wrist.body;
    const elevation = (wrist.y - p.y) / wrist.body;
    if (reach < 0.27 || reach > 1.95 || elevation < (serve ? -1.25 : -0.43)) continue;
    const n = noiseAt(sounds, p.t, p.turn ? 0.062 : 0.065);
    if (!p.turn && !n && (dt > 0.11 || !p.out || reach < 0.45 || reach > 1.75)) continue;
    if (!p.turn && turns.some((q) => Math.abs(q.t - p.t) < 0.12 && dist(q, p, aspect) < 0.16))
      continue;
    // A loud sound never pulls a visual turn away from its observed interval.
    const at = p.turn ? p.t : (n?.t ?? p.t);
    const quality =
      (p.turn ? 4 : 0) +
      (n ? 1.3 : 0) +
      (p.out ? 0.5 : 0) -
      dt * 5 -
      Math.abs(reach - 1.1) -
      (p.error || 0) * 10;
    choices.push({
      t: snap(at, stamps),
      source: n ? 'both' : p.turn ? 'turn' : 'flight',
      quality,
      turn: !!p.turn,
      out: p.out,
      reach,
      x: p.x,
      y: p.y,
      from: p.from,
      to: p.to,
      soundDelta: n ? Math.round((n.t - p.t) * 1000) : null,
      level: p.turn && n && p.to - p.from <= 0.085 ? 'strong' : p.turn || n ? 'medium' : 'weak',
    });
  }
  if (choices.length) return choices.sort((a, b) => b.quality - a.quality)[0];
  if (
    through.some((p) => {
      const wrist = wristAt(sw, review, p.t);
      return wrist && Math.abs(p.t - sw.at) < 0.14 && dist(p, wrist, aspect) < 2 * wrist.body;
    })
  )
    return null;
  // A lone transient needs visible motion on both sides of this swing.
  const local = review.frames.filter(
    (g) => g.run === f.run && !g.issue && Math.abs(g.t - sw.at) <= 0.21,
  );
  const motion = (g) => Math.hypot(g.dx - f.dx, g.h - f.h) > (serve ? 0.1 : 0.18);
  if (!local.some((g) => g.t < f.t && motion(g)) || !local.some((g) => g.t > f.t && motion(g)))
    return null;
  const near = sounds.filter((n) => Math.abs(n.t - sw.at) < 0.115 && n.strength >= 6);
  if (near.length !== 1 || !wristAt(sw, review, near[0].t)) return null;
  return { t: snap(near[0].t, stamps), source: 'audio', level: 'weak' };
}

export function evidence(cue, en = false) {
  if (!cue || cue.source === 'manual') return '';
  const label =
    {
      weak: ['线索较弱', 'Weak cue'],
      medium: ['可供复核', 'Review cue'],
      strong: ['多项吻合', 'Converging cues'],
    }[cue.level]?.[+en] || '';
  const details = [label];
  if (cue.turn) details.push(en ? 'Flight reversal' : '球路转折');
  if (cue.soundDelta != null)
    details.push((en ? 'Audio offset ' : '音画相差 ') + Math.abs(cue.soundDelta) + ' ms');
  if (cue.source === 'audio') details.push(en ? 'No matching flight' : '无匹配球路');
  return details.filter(Boolean).join(' · ');
}
