import { flightLayer } from './session.js';
export { textReport as report } from './session.js';
import { drawDemo } from './demo.js';
import { visible, nearest, clamp, clock } from './analysis.js';

const connections = [
  [5, 6],
  [5, 7],
  [7, 9],
  [6, 8],
  [8, 10],
  [5, 11],
  [6, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
];
const lime = '#c2ff58';
export function paint(canvas, state, showBones, trail, film = null) {
  const {
    t,
    demo,
    w,
    h,
    review: { frames, left },
  } = state;
  const c = canvas.getContext('2d');
  const bw = canvas.clientWidth || canvas.width,
    bh = canvas.clientHeight || canvas.height;
  if (!bw || !bh) return;
  const factor = film ? Math.min(2, window.devicePixelRatio || 1.25) : 1;
  const cw = Math.round(bw * factor),
    ch = Math.round(bh * factor);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  // Keep video and joint projection in the same viewport when comparing a selected player.
  const zoom = film && state.split;
  const box = zoom && state.crop ? state.crop : { x: 0, y: 0, w: 1, h: 1 };
  const scale =
    zoom && demo ? Math.max(cw / w, ch / h) : Math.min(cw / (w * box.w), ch / (h * box.h));
  const x = cw / 2 - (box.x + box.w / 2) * w * scale,
    y = ch / 2 - (box.y + box.h / 2) * h * scale;
  if (film && !demo) {
    const css =
      zoom && state.crop
        ? 'inset:auto;object-fit:fill;left:' +
          x / factor +
          'px;top:' +
          y / factor +
          'px;width:' +
          (w * scale) / factor +
          'px;height:' +
          (h * scale) / factor +
          'px'
        : '';
    if (film.dataset.viewport !== css) {
      film.style.cssText = css;
      film.dataset.viewport = css;
    }
  }
  c.resetTransform();
  c.clearRect(0, 0, cw, ch);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (demo) {
    c.save();
    drawDemo(c, t, state.mode);
    c.restore();
  }
  if (state.showFlight) flightLayer(c, state);
  const unit = (Math.max(0.72, Math.min(1.6, 650 / bw)) / scale) * factor;
  const idx = nearest(frames, t),
    f = frames[idx];
  if (!f?.p || Math.abs(f.t - t) > 1.12 / (state.fps || 15)) {
    c.restore();
    return;
  }
  const wrist = left ? 9 : 10;
  const pixel = (p) => [p[0] * w, p[1] * h];
  const arm = left ? [5, 7, 9] : [6, 8, 10];
  const radius = (clamp(Math.min(bw, bh) / 133, 2.3, 4) / scale) * factor;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const line = (a, b, width, col) => {
    c.beginPath();
    c.moveTo(...pixel(a));
    c.lineTo(...pixel(b));
    c.lineWidth = width;
    c.strokeStyle = col;
    c.stroke();
  };
  if (trail && f.run != null) {
    for (let j = Math.max(1, idx - 10); j <= idx; j++) {
      const a = frames[j - 1],
        b = frames[j];
      if (a.run !== f.run || b.run !== f.run) continue;
      c.globalAlpha = (0.88 * (11 - idx + j)) / 11;
      line(a.p[wrist], b.p[wrist], 5 * unit, '#eafa5955');
      line(a.p[wrist], b.p[wrist], 2 * unit, lime);
    }
    c.globalAlpha = 1;
  }
  if (showBones) {
    for (const [a, b] of connections) {
      if (!visible(f.p[a]) || !visible(f.p[b])) continue;
      const active = arm.includes(a) && arm.includes(b);
      line(f.p[a], f.p[b], 3.7 * unit, '#0d283358');
      line(f.p[a], f.p[b], (active ? 2.9 : 1.85) * unit, active ? lime : '#ffffffca');
    }
    f.p.forEach((p, i) => {
      if (i < 5 || !visible(p)) return;
      c.beginPath();
      c.arc(...pixel(p), radius * (i === wrist ? 1.45 : 1), 0, Math.PI * 2);
      c.fillStyle = arm.includes(i) ? lime : '#ffffff';
      c.strokeStyle = '#0c3940';
      c.lineWidth = 1.1 * unit;
      c.fill();
      c.stroke();
      if (i === wrist) {
        c.beginPath();
        c.arc(...pixel(p), radius * 2.6, 0, Math.PI * 2);
        c.strokeStyle = lime;
        c.stroke();
      }
    });
  }
  c.restore();
}

export function graph(el, state, change, seek) {
  const {
    review: { frames, swings },
    start,
    end,
    selected,
  } = state;
  const width = el.clientWidth,
    height = el.clientHeight;
  if (!width) return;
  const values = frames.filter((f) => !f.issue).map((f) => f.h);
  const min = Math.min(-0.55, ...values),
    max = Math.max(0.65, ...values);
  const y = (v) => 14 + ((max - v) / (max - min)) * (height - 20);
  const x = (t) => 12 + ((t - start) / (end - start)) * (width - 24);
  let path = '',
    fill = '',
    first,
    prev,
    last;
  function finish() {
    if (first != null) fill += 'L' + last + ',' + height + ' L' + first + ',' + height + 'Z';
    first = null;
  }
  for (const f of frames) {
    if (f.issue) {
      finish();
      continue;
    }
    if (f.run !== prev) finish();
    const at = x(f.t);
    const point = (first == null ? 'M' : 'L') + at.toFixed(1) + ',' + y(f.h).toFixed(1);
    first ??= at;
    last = at;
    prev = f.run;
    path += point;
    fill += point;
  }
  finish();
  el.innerHTML =
    '<svg viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '" role="img" aria-label="持拍腕相对肩线的高度随时间变化">' +
    '<defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#1aaf80" stop-opacity=".22"/><stop offset="100%" stop-color="#1aaf80" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="' +
    fill +
    '" fill="url(#shade)"/>' +
    '<path d="M0,' +
    y(0) +
    'H' +
    width +
    '" stroke="#93a7a3" stroke-dasharray="4 4"/>' +
    '<path d="' +
    path +
    '" fill="none" stroke="#00876b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path id="needle" stroke="#1a4544" stroke-width="1.2" d="M0,0V' +
    height +
    '"/></svg>';
  if (state.en) el.querySelector('svg').setAttribute('aria-label', 'Wrist height over time');
  swings.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.title =
      (state.en ? (s.manual ? 'Manual' : 'Motion cue') : s.manual ? '手动标记' : '动作候选') +
      ' ' +
      clock(s.at);
    b.setAttribute(
      'aria-label',
      (state.en ? 'Mark ' + (i + 1) + ' ' : '第 ' + (i + 1) + ' 次 ') + b.title,
    );
    b.setAttribute('aria-pressed', String(i === selected));
    b.style.left = x(s.at) + 'px';
    b.style.top = y(s.height) + 'px';
    b.onclick = (e) => {
      e.stopPropagation();
      change(i);
    };
    const near = swings.some((other, j) => j !== i && Math.abs(x(other.at) - x(s.at)) < 23);
    if (near && i !== selected) b.hidden = true;
    el.append(b);
  });
  el.onclick = (e) =>
    seek(
      start +
        clamp((e.clientX - el.getBoundingClientRect().left - 12) / (width - 24), 0, 1) *
          (end - start),
    );
  return (t) => el.querySelector('#needle')?.setAttribute('transform', 'translate(' + x(t) + ' 0)');
}
