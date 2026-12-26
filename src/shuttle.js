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
// Track seeds need four observations with coherent velocity. A single missed frame is allowed.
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

// Use a reversal only when two independently tracked segments meet in space and time.
export function reversals(tracks, ratio) {
  const hits = [];
  for (let i = 1; i < tracks.length; i++) {
    const pre = tracks[i - 1],
      post = tracks[i];
    const a = pre.at(-3),
      b = pre.at(-1),
      c = post[0],
      d = post[2];
    if (!a || !d || c.t - b.t > 0.115 || c.t < b.t || dist(b, c, ratio) > 0.14) continue;
    const inLen = dist(b, a, ratio),
      outLen = dist(c, d, ratio);
    if (Math.min(inLen, outLen) < 0.035) continue;
    const dot =
      ((b.x - a.x) * (d.x - c.x) * ratio ** 2 + (b.y - a.y) * (d.y - c.y)) / (inLen * outLen);
    if (dot < 0.15) hits.push({ t: b.t, x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 });
  }
  return hits;
}

// Sound is corroboration only. Do not label a short noise as confirmed contact.
export function impulses(windows) {
  const out = [];
  windows.forEach((f, i) => {
    const nearby = windows.slice(Math.max(0, i - 14), i + 15);
    if (
      nearby.length < 6 ||
      f.v < 0.002 ||
      nearby.some((g) => Math.abs(f.t - g.t) < 0.055 && g.v > f.v)
    )
      return;
    const sorted = nearby.map((g) => g.v).sort((a, b) => a - b);
    const strength = f.v / (sorted[sorted.length >> 1] + 0.0004);
    if (strength >= 3.4 && f.v >= (windows[i - 2]?.v || 0) * 1.75) out.push({ t: f.t, strength });
  });
  return out;
}
export function locate(sw, review, tracks, sounds, aspect) {
  if (!sw || sw.bookmark) return null;
  const near = tracks.flatMap((line) =>
    line.filter((p, j) => Math.abs(p.t - sw.at) < 0.33 && (j < 2 || j >= line.length - 2)),
  );
  const noises = sounds.filter((n) => Math.abs(n.t - sw.at) < 0.23);
  const turns = reversals(tracks, aspect);
  const choices = [];
  for (const p of near) {
    const frames = review.frames.filter((g) => !g.issue && Math.abs(g.t - p.t) < 0.09);
    if (!frames.length) continue;
    const f = frames.sort((a, b) => Math.abs(a.t - p.t) - Math.abs(b.t - p.t))[0];
    const [x, y] = f.p[review.left ? 9 : 10],
      wrist = { x, y };
    const distance = dist(p, wrist, aspect) / f.body;
    if (distance < 0.24 || distance > 1.95 || p.y > y + 0.48 * f.body) continue;
    const noise = noises.find((n) => Math.abs(n.t - p.t) < 0.09);
    const turn = turns.find((q) => Math.abs(p.t - q.t) < 0.075 && dist(p, q, aspect) < 0.15);
    if (!turn && !noise && Math.abs(p.t - sw.at) > 0.15) continue;
    choices.push({
      t: noise?.t ?? turn?.t ?? p.t,
      source: noise ? 'both' : turn ? 'turn' : 'flight',
      quality:
        Math.abs(distance - 1) + Math.abs(p.t - sw.at) * 4 - (noise ? 2 : 0) - (turn ? 2 : 0),
    });
  }
  if (choices.length) return choices.sort((a, b) => a.quality - b.quality)[0];
  const n = noises.sort((a, b) => b.strength - a.strength)[0];
  return n && n.strength >= 5 ? { t: n.t, source: 'audio' } : null;
}
