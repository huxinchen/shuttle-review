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
export function paint(canvas, state, showBones, trail) {
  const {
    t,
    demo,
    w,
    h,
    review: { frames, left },
  } = state;
  const c = canvas.getContext('2d');
  const bw = canvas.clientWidth,
    bh = canvas.clientHeight;
  if (!bw || !bh) return;
  const factor = Math.min(2, window.devicePixelRatio || 1.25);
  const cw = Math.round(bw * factor),
    ch = Math.round(bh * factor);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const scale = Math.min(cw / w, ch / h),
    x = (cw - w * scale) / 2,
    y = (ch - h * scale) / 2;
  c.resetTransform();
  c.clearRect(0, 0, cw, ch);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  if (demo) {
    c.save();
    drawDemo(c, t);
    c.restore();
  }
  const unit = (Math.max(0.72, Math.min(1.6, 650 / bw)) / scale) * factor;
  const idx = nearest(frames, t),
    f = frames[idx];
  if (!f?.p || Math.abs(f.t - t) > 0.077) {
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
  swings.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.title = (s.manual ? '手动标记' : '腕高点') + ' ' + clock(s.at);
    b.setAttribute('aria-label', '第 ' + (i + 1) + ' 次 ' + b.title);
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

export function report(state) {
  const {
    demo,
    hand,
    mirror,
    start,
    end,
    review: { swings, frames, good, coverage, hint },
  } = state;
  const out = [
    '羽迹 · 正手高远球复盘' + (demo ? '（模拟示例）' : ''),
    '',
    (hand === 'left' ? '左手' : '右手') +
      '持拍 · ' +
      (mirror ? '已镜像' : '未镜像') +
      ' · ' +
      clock(start) +
      ' – ' +
      clock(end),
    '可测帧 ' +
      good +
      ' / ' +
      frames.length +
      '（' +
      Math.round(100 * coverage) +
      '%） · 标记 ' +
      swings.length +
      ' 次',
    '腕高以双肩中点为零，用躯干长度归一化。角度为二维投影。',
    '',
  ];
  if (!swings.length) out.push(hint);
  swings.forEach((s, i) => {
    out.push(
      '第 ' +
        (i + 1) +
        ' 次 · ' +
        (s.manual ? '手动标记' : '腕高候选') +
        ' ' +
        clock(s.at) +
        ' · 腕高 ' +
        s.height.toFixed(2) +
        ' 倍躯干 · 肘角 ' +
        Math.round(s.angle) +
        '°',
    );
    for (const a of s.advice)
      out.push(
        '  ' + a.name + '  ' + (a.at == null ? '' : clock(a.at) + '  ') + a.title,
        '  ' + a.detail,
        '  ' + a.drill,
      );
    out.push('');
  });
  out.push(
    '仅供动作回看。手腕高点不等同触球时刻。未检测球速、球路、握拍和拍面，不提供技术评级。',
    '教学参考 · BWF Shuttle Time 正手高远球',
    'https://www.badminton.org.au/wp-content/uploads/2022/11/1.-BWF-ST-Teachers-Manual_Inclusivity_ENGLISH.pdf#page=74',
    'https://github.com/huxinchen/shuttle-review',
  );
  return out.join('\r\n');
}
