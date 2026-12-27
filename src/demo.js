// Original illustrated shadow practice. Coordinates drive both the drawing and review.
// No user frames or recorded videos are included.
export const WIDTH = 1000,
  HEIGHT = 570,
  DURATION = 9;
const zoom = 0.925;
const leftMargin = (1 - zoom) * 500,
  topMargin = (1 - zoom) * 505;
const rad = (a) => (a * Math.PI) / 180;
const sequence = ['clear', 'smash', 'serve'];
const add = (p, x, y) => [p[0] + x, p[1] + y];
const bone = (p, l, a) => add(p, l * Math.cos(rad(a)), l * Math.sin(rad(a)));
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// time, horizontal shift, crouch, lean, racket upper arm / forearm / shaft,
// supporting arm / forearm, gaze, shoulder spread, back heel lift
const keys = [
  [0, 0, 13, 8, 56, -37, -58, 52, -26, 0, 30, 0],
  [0.38, -9, 16, 4, 88, 65, 61, 33, -40, -7, 30, 0],
  [0.78, -34, 22, -5, 158, 248, 262, 2, -41, -16, 24, 0],
  [1.1, -36, 16, -9, 182, 266, 230, -33, -60, -20, 22, 0],
  [1.26, -23, 11, -6, 201, 254, 179, -32, -52, -22, 23, 0],
  [1.37, -10, 3, -4, 235, 242, 181, -13, -44, -23, 27, 5],
  [1.47, 3, -6, 0, 255, 261, 246, 12, 13, -22, 28, 12],
  [1.53, 10, -7, 2, 262, 279, 297, 27, 42, -21, 28, 16],
  [1.61, 18, -3, 7, 288, 306, 336, 41, 83, -16, 26, 21],
  [1.73, 31, 9, 13, 342, 362, 386, 60, 132, -9, 21, 25],
  [1.93, 38, 25, 15, 400, 437, 471, 66, 150, 3, 23, 24],
  [2.18, 30, 23, 11, 422, 401, 411, 66, 85, 1, 25, 14],
  [2.61, 9, 16, 7, 411, 335, 316, 62, -12, 0, 29, 2],
  [3, 0, 13, 8, 416, 323, 302, 52, -26, 0, 30, 0],
];
export function pose(t, mode = 'clear', reference = false) {
  const rep = Math.min(2, Math.floor(t / 3)),
    u = t % 3;
  if (mode === 'auto') mode = sequence[rep];
  const i = Math.max(
    1,
    keys.findIndex((row) => row[0] > u),
  );
  const a = keys[i - 1],
    b = keys[i],
    k = (u - a[0]) / (b[0] - a[0]);
  const row = a.map((x, j) => x + (b[j] - x) * k);
  let [, dx, bend, lean, upper, lower, shaft, free, fore, gaze, spread, lift] = row;
  const prep = Math.max(0, Math.min(1, (u - 0.35) / 0.45, (1.59 - u) / 0.27));
  if (rep === 0 && !reference && mode !== 'serve' && mode !== 'backhand') {
    free += prep * 57;
    fore += prep * 40;
  }
  if (rep === 2 && !reference && mode !== 'serve') {
    const v = Math.max(0, 1 - Math.abs(u - 1.53) / 0.25);
    upper -= v * 32;
    lower += v * 12;
  }
  const striking = Math.exp(-(((u - 1.65) / 0.25) ** 2));
  if (mode === 'smash') {
    shaft += 18 * striking;
    lean += 6 * striking;
    lower += 12 * striking;
  }
  if (mode === 'drop') {
    shaft += 10 * striking;
    lower -= 8 * striking;
    lean -= 4 * striking;
  }
  if (mode === 'backhand') {
    const wind = Math.min(1, Math.max(0, (u - 0.32) / 0.45), Math.max(0, (1.52 - u) / 0.26));
    upper -= wind * 90;
    lower -= wind * 65;
    shaft -= wind * 97;
    free = 73 + 20 * wind;
    fore = 69 + 47 * wind;
    spread -= wind * 17;
  }
  if (mode === 'serve') {
    const hold = Math.min(1, Math.max(0, u / 0.55), Math.max(0, (2.9 - u) / 0.6));
    const bring = Math.exp(-(((u - 1.28) / 0.2) ** 2));
    const send = Math.exp(-(((u - 1.72) / 0.25) ** 2));
    dx = 0;
    bend = 5;
    lean = 6;
    spread = 23;
    lift = 0;
    gaze = 7;
    upper = 52 + hold * 7 + 12 * bring - 13 * send;
    lower = -37 + hold * 49 + 28 * bring - 32 * send;
    shaft = -58 + 79 * hold + 22 * bring - 25 * send;
    free = 52 + hold * 17;
    fore = -26 + hold * 27 + 50 * send;
  }
  const pelvis = [495 + dx, 352 + bend],
    neck = bone(pelvis, 98, -90 + lean);
  const head = add(neck, 7, -36);
  const rs = add(neck, -spread, -5),
    ls = add(neck, spread, 5);
  const re = bone(rs, 68, upper),
    rw = bone(re, 65, lower);
  const le = bone(ls, 65, free),
    lw = bone(le, 63, fore);
  const rh = add(pelvis, -21, 0),
    lh = add(pelvis, 21, 1);
  const ra = [394 + lift * 1.3, 491 - lift],
    la = [600, 489];
  function knee(hip, foot, len) {
    const half = mid(hip, foot),
      d = Math.hypot(hip[0] - foot[0], hip[1] - foot[1]);
    const arc = Math.sqrt(Math.max(0, len * len - (d * d) / 4));
    return add(half, (arc * (foot[1] - hip[1])) / d, (arc * (hip[0] - foot[0])) / d);
  }
  const pts = [
    add(head, 21, -4),
    add(head, 14, -10),
    add(head, 13, -10),
    head,
    head,
    ls,
    rs,
    le,
    re,
    lw,
    rw,
    lh,
    rh,
    knee(lh, la, 91),
    knee(rh, ra, 92),
    la,
    ra,
  ];
  return { pts, shaft, lean, gaze, neck, pelvis, lift };
}
// Synthetic tracks for the mixed demonstration. Only observed positions and times
// are passed to the same recognizer used for imported videos.
export function demoFlights() {
  const tracks = [];
  sequence.forEach((shot, i) => {
    const t = i * 3 + (shot === 'serve' ? 22 : 23) / 15;
    const p = pose(t, shot);
    const head = bone(p.pts[10], 103, p.shaft);
    const x = (leftMargin + head[0] * zoom) / WIDTH,
      y = (topMargin + head[1] * zoom) / HEIGHT;
    const line = (dx, dy, sign, n) =>
      Array.from({ length: n }, (_, k) => {
        const dt = (k + (sign < 0 ? 0.5 : shot === 'serve' ? 0 : 0.5)) / 30;
        return { t: t + sign * dt, x: x + (dx * dt * HEIGHT) / WIDTH, y: y + dy * dt };
      }).sort((a, b) => a.t - b.t);
    if (shot !== 'serve') tracks.push(line(1, -0.28, -1, 6));
    tracks.push(
      shot === 'serve'
        ? line(0.95, -0.35, 1, 10)
        : shot === 'clear'
          ? line(1.38, -0.43, 1, 6)
          : line(2.3, 1.23, 1, 8),
    );
  });
  return tracks;
}
export function demoData(mode = 'clear') {
  return Array.from({ length: DURATION * 15 }, (_, i) => {
    const t = i / 15;
    return {
      t,
      people: [
        pose(t, mode).pts.map(([x, y]) => [
          (leftMargin + x * zoom) / WIDTH,
          (topMargin + y * zoom) / HEIGHT,
          1,
        ]),
      ],
    };
  });
}

let court;
function drawCourt() {
  court = document.createElement('canvas');
  court.width = WIDTH * 2;
  court.height = HEIGHT * 2;
  const c = court.getContext('2d');
  c.scale(2, 2);
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(x, y, a, b, w, color) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function grad(x, y, xx, yy, ...colors) {
    const g = c.createLinearGradient(x, y, xx, yy);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  rect(0, 0, 1000, 570, grad(0, 0, 910, 210, '#102a35', '#174353', '#092635'));
  for (let i = -6; i < 13; i++) {
    let x = i * 107;
    rect(x, 0, 3, 327, '#061e2890');
    rect(x + 3, 0, 2, 327, '#84b9af14');
    for (let j = 1; j < 18; j++) rect(x + j * 6, 0, 0.65, 285, '#a4d4d209');
    rect(x + 9, 24, 84, 35, '#c8f2e30e');
    for (let j = 0; j < 4; j++) rect(x + 9 + j * 22, 25, 19, 32, '#b6f0e320');
  }
  for (let x = -150; x < 900; x += 214) {
    c.beginPath();
    c.moveTo(x, 22);
    c.lineTo(x + 89, 22);
    c.lineTo(x + 280, 378);
    c.lineTo(x - 25, 378);
    c.fillStyle = grad(0, 26, 80, 369, '#a6f8ed13', '#abf7ee00');
    c.fill();
  }
  rect(0, 63, 1000, 6, '#0a2834');
  rect(0, 70, 1000, 2, '#92cbc226');
  for (let i = 0; i < 7; i++) {
    const x = 41 + i * 153;
    c.shadowColor = '#adf5eb';
    c.shadowBlur = 17;
    rect(x, 74, 79, 3, '#d9fff1aa');
    c.shadowBlur = 0;
  }
  rect(0, 249, 1000, 80, grad(0, 249, 0, 329, '#153c46', '#0a333d'));
  rect(0, 245, 1000, 3, '#0c2734');
  rect(0, 251, 1000, 2, '#b5f2e623');
  for (let i = 0; i < 9; i++) rect(i * 143, 251, 2, 80, '#0d2938');
  c.save();
  c.transform(1, 0, -0.16, 1, 0, 0);
  c.font = 'italic 900 92px Arial';
  c.fillStyle = '#bcf4e518';
  c.fillText('01', 136, 225);
  c.restore();
  c.fillStyle = '#c6fff345';
  c.font = 'bold 13px Arial';
  c.fillText('C O U R T', 115, 150);
  for (let i = 0; i < 4; i++) {
    rect(50 + i * 90, 280, 72, 5, '#24515b');
    rect(50 + i * 90, 285, 72, 15, '#0c303d');
    rect(50 + i * 90, 301, 72, 5, '#35626a');
    rect(58 + i * 90, 306, 4, 19, '#092635');
    rect(111 + i * 90, 306, 4, 19, '#092635');
  }
  rect(0, 327, 1000, 243, grad(0, 327, 0, 570, '#128d88', '#1a9c8c', '#076364'));
  rect(0, 327, 1000, 5, '#104d58');
  for (let i = 0; i < 44; i++)
    line(500 + (i - 22) * 32, 331, 500 + (i - 22) * 83, 570, 0.6, '#9ff7db11');
  line(0, 355, 1000, 355, 3, '#ccf9e6bb');
  line(0, 366, 1000, 366, 3, '#ccf9e6bb');
  line(0, 540, 1000, 540, 6, '#ccf9e6bb');
  line(261, 355, -22, 570, 5, '#e0f8dece');
  line(301, 355, 54, 570, 4, '#e0f8dece');
  line(660, 355, 815, 570, 5, '#e0f8dece');
  line(148, 441, 722, 441, 4, '#e0f8deab');
  line(37, 387, 201, 387, 2, '#def6e2aa');
  // Side view of the net, perspective vanishes into the far right wall.
  c.save();
  c.beginPath();
  c.moveTo(833, 209);
  c.lineTo(1010, 156);
  c.lineTo(1010, 288);
  c.lineTo(833, 281);
  c.closePath();
  c.clip();
  rect(820, 145, 190, 173, '#001e2e36');
  for (let i = 0; i < 29; i++) line(832 + i * 7, 135, 832 + i * 7, 310, 1.3, '#061e26bb');
  for (let i = 0; i < 14; i++) line(832, 209 + i * 6, 1010, 156 + i * 11, 1.2, '#061e26bb');
  c.restore();
  line(831, 209, 1010, 156, 7, '#d4e7d9');
  line(831, 281, 1010, 288, 2, '#b0d0c8');
  rect(825, 199, 11, 171, '#111e30');
  rect(825, 199, 4, 171, '#849fa7');
  rect(822, 198, 16, 6, '#e9f3e0');
  rect(812, 360, 35, 12, '#132937');
  const vignette = c.createRadialGradient(493, 265, 114, 493, 265, 580);
  vignette.addColorStop(0, '#b7efe900');
  vignette.addColorStop(1, '#00101b7d');
  rect(0, 0, 1000, 570, vignette);
  let seed = 3024;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 53000; i++) rect(rand() * 1000, rand() * 570, 1, 1, '#d6fdfa0a');
}

export function drawDemo(c, t, mode = 'clear', reference = false) {
  if (!court) drawCourt();
  c.drawImage(court, 0, 0, WIDTH, HEIGHT);
  c.translate(leftMargin, topMargin);
  c.scale(zoom, zoom);
  const { pts: p, shaft, gaze, neck: n, pelvis: v, lift } = pose(t, mode, reference);
  const skin = '#ce7546',
    edge = '#884329',
    sun = '#f6ae65',
    dark = '#122137',
    ink = '#081627',
    lime = '#c5fb43';
  const path = (points, fill) => {
    c.fillStyle = fill;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
  };
  const oval = (pos, w, h, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(...pos, w, h, 0, 0, Math.PI * 2);
    c.fill();
  };
  function taper(a, b, w, r, color, shade) {
    const dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const off = (q, u) => add(q, Math.sin(dir) * u, -Math.cos(dir) * u);
    path([off(a, w), off(b, r), off(b, -r), off(a, -w)], color);
    oval(a, w, w, color);
    oval(b, r, r, color);
    if (shade) path([off(a, -w), off(b, -r), off(b, -r * 0.55), off(a, -w * 0.27)], shade);
  }
  oval([474, 504], 176, 13, '#001a2735');
  oval([408, 504], 67, 6, '#001a274a');
  oval([611, 504], 48, 5, '#001a275c');
  for (const [a, b, d] of [
    [11, 13, 15],
    [12, 14, 16],
  ]) {
    taper(p[a], p[b], 20, 12, a === 12 ? skin : edge, '#6f392b');
    const cal = add(mid(p[b], p[d]), 0, -7);
    taper(p[b], cal, 12, 13, skin, edge);
    taper(cal, p[d], 13, 7, skin, edge);
    taper(
      bone(p[d], 34, (Math.atan2(p[b][1] - p[d][1], p[b][0] - p[d][0]) * 180) / Math.PI),
      p[d],
      10,
      8,
      '#f3f9ef',
      '#adc5bd',
    );
    c.save();
    c.translate(...p[d]);
    c.rotate(d === 16 ? lift * 0.019 : 0);
    path(
      [
        [-11, -6],
        [1, -4],
        [11, -10],
        [19, 1],
        [36, 7],
        [38, 13],
        [-13, 13],
      ],
      '#f6f7ee',
    );
    path(
      [
        [-13, 10],
        [14, 8],
        [37, 6],
        [40, 11],
        [36, 16],
        [-13, 16],
      ],
      ink,
    );
    path(
      [
        [-11, 6],
        [12, 5],
        [32, 0],
        [12, 10],
        [-12, 12],
      ],
      lime,
    );
    path(
      [
        [0, -2],
        [13, 5],
        [7, 7],
        [-4, 1],
      ],
      '#184c57',
    );
    c.restore();
    taper(p[a], add(mid(p[a], p[b]), 0, 11), 25, 22, a === 11 ? ink : dark, '#070f23');
  }
  path([add(v, -40, -4), add(v, 37, -6), add(v, 39, 28), add(v, 0, 40), add(v, -40, 31)], dark);
  path(
    [
      add(v, -32, 1),
      add(p[12], -15, 0),
      add(mid(p[12], p[14]), -20, 21),
      add(mid(p[12], p[14]), -14, 22),
    ],
    lime,
  );
  taper(p[5], p[7], 14, 9, skin, edge);
  taper(p[7], p[9], 10, 6, sun, edge);
  taper(p[9], bone(p[9], 17, -22), 6, 4, skin);
  oval(p[9], 8, 8, skin);
  taper(n, p[3], 13, 12, edge);
  c.save();
  c.translate(...p[3]);
  c.rotate(rad(gaze));
  path(
    [
      [-19, -12],
      [8, -22],
      [22, -14],
      [23, -4],
      [29, 4],
      [24, 5],
      [21, 17],
      [13, 21],
      [-8, 14],
      [-20, 4],
    ],
    skin,
  );
  path(
    [
      [11, -17],
      [22, -12],
      [23, -4],
      [29, 4],
      [23, 3],
      [19, 12],
      [16, 9],
    ],
    sun,
  );
  path(
    [
      [-17, 13],
      [-29, -2],
      [-27, -15],
      [-21, -16],
      [-27, -20],
      [-12, -29],
      [-5, -27],
      [11, -30],
      [29, -22],
      [24, -13],
      [11, -8],
      [1, -10],
      [-5, 4],
      [-9, 2],
    ],
    ink,
  );
  path(
    [
      [-23, -16],
      [-11, -27],
      [13, -26],
      [19, -22],
      [-5, -21],
    ],
    '#254052',
  );
  oval([-6, 3], 5, 7, skin);
  oval([17, -3], 2, 1.8, ink);
  path(
    [
      [12, -7],
      [21, -8],
      [19, -6],
      [13, -5],
    ],
    ink,
  );
  path(
    [
      [-24, -9],
      [-2, -13],
      [22, -15],
      [23, -11],
      [-21, -4],
    ],
    '#f5f4e6',
  );
  c.restore();
  path(
    [
      add(n, -13, -12),
      add(n, 10, -10),
      add(p[5], 8, -11),
      add(p[5], 17, 16),
      add(v, 38, -15),
      add(v, 39, 5),
      add(v, -42, 6),
      add(v, -35, -16),
      add(p[6], -15, 12),
      add(p[6], -9, -10),
    ],
    '#f5f6ed',
  );
  path(
    [
      add(p[6], -5, 0),
      add(p[6], 23, 21),
      add(v, 1, -27),
      add(v, 20, -14),
      add(v, -23, -17),
      add(v, 19, 2),
      add(v, -42, 7),
      add(v, -35, -12),
    ],
    '#a6c9c7',
  );
  path(
    [
      add(n, -20, -11),
      add(n, 2, 4),
      add(n, 17, -9),
      add(n, 28, -7),
      add(n, 13, 0),
      add(n, 4, 11),
      add(n, -26, -6),
    ],
    dark,
  );
  path([add(n, 12, 23), add(n, 24, 18), add(n, 19, 24), add(n, 11, 27)], '#157876');
  taper(p[6], p[8], 14, 10, skin, edge);
  taper(p[8], p[10], 11, 6, sun, edge);
  taper(p[6], mid(p[6], p[8]), 18, 15, '#e5efe7', '#a6c0be');
  taper(mid(p[6], p[8]), mid(mid(p[6], p[8]), p[8]), 15, 14, dark, '#1d3e47');
  const cuff = mid(mid(p[8], p[10]), p[10]);
  taper(cuff, mid(cuff, p[10]), 9, 8, lime, '#82b937');
  c.save();
  c.translate(...p[10]);
  c.rotate(rad(shaft));
  taper([-10, 0], [35, 0], 5, 4, ink);
  taper([33, 0], [84, 0], 2, 2, '#f0fae4');
  c.beginPath();
  c.ellipse(105, 0, 26, 20, 0, 0, Math.PI * 2);
  c.strokeStyle = lime;
  c.lineWidth = 3;
  c.stroke();
  c.clip();
  for (let i = -7; i <= 7; i++) {
    c.strokeStyle = '#c4f3ee88';
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(73, i * 4);
    c.lineTo(137, i * 4);
    c.moveTo(105 + i * 4, -22);
    c.lineTo(105 + i * 4, 22);
    c.stroke();
  }
  c.restore();
  oval(p[10], 8, 10, skin);
}
