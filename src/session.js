import { nameOf, summary, groupMode } from './coach.js';
import { clock } from './analysis.js';
import { reasonFor, recognitionLabel } from './recognition.js';
import { evidence } from './shuttle.js';
import { drawDemo, WIDTH, HEIGHT } from './demo.js';
const key = 'shuttle.review.history.v2',
  storage = () => window.localStorage;
const mean = (swings, k) =>
  swings.length ? swings.reduce((n, s) => n + s[k], 0) / swings.length : 0;
export function snapshot(state) {
  const { review, hand, demo, mirror } = state,
    mode = groupMode(state),
    swings = review.swings.filter((s) => !s.bookmark && s.mode === mode && mode !== 'overhead');
  return {
    id: crypto.randomUUID(),
    at: Date.now(),
    mode,
    hand,
    mirror,
    demo,
    count: swings.length,
    height: +mean(swings, 'height').toFixed(2),
    angle: Math.round(mean(swings, 'angle')),
    coverage: Math.round(review.coverage * 100),
    verified: swings.filter((s) => s.contact?.source === 'manual').length,
  };
}
export function records() {
  try {
    const entries = JSON.parse(storage().getItem(key) || '[]');
    return entries
      .filter(
        (s) =>
          s &&
          ['clear', 'drop', 'serve', 'backhand', 'smash'].includes(s.mode) &&
          [s.at, s.count, s.height, s.angle, s.coverage].every(Number.isFinite) &&
          Math.abs(s.at) < 8.64e15,
      )
      .slice(0, 40);
  } catch {
    return [];
  }
}
export function put(entries) {
  try {
    storage().setItem(key, JSON.stringify(entries.slice(0, 40)));
    return true;
  } catch {
    return false;
  }
}
export function historyUI(state, onCompare, notify) {
  const el = document.getElementById('sessions'),
    en = state.en,
    L = (a, b) => (en ? b : a);
  const list = records();
  document.getElementById('storageNote').textContent = L(
    '只保存本机指标，不保存文件名、原片或骨架。最多保留 40 组，示例和实拍分开比较。',
    'Up to 40 sets of local metrics. No filenames, video or skeletons are saved. Compare demo and real sets separately.',
  );
  const current = snapshot(state);
  if (state.mode === 'auto') {
    const note = document.getElementById('storageNote');
    note.textContent =
      (current.count
        ? L(
            '本次只保存「' +
              nameOf(current.mode) +
              '」的 ' +
              current.count +
              ' 拍。切换到其他动作可分别保存。',
            'Saving ' +
              current.count +
              ' × ' +
              nameOf(current.mode, true) +
              ' only. Select another type to save it separately. ',
          )
        : L('请先确认动作类型。', 'Confirm a shot type first. ')) + note.textContent;
  }
  const save = document.getElementById('record');
  const saved = state.savedTypes?.has(current.mode);
  save.disabled = !current.count || saved;
  save.textContent = saved ? L('已保存', 'Saved') : L('保存本组数据', 'Save set');
  save.onclick = () => {
    if (!put([current, ...records()])) {
      notify(L('浏览器未允许本地存储', 'Browser storage unavailable'));
      return;
    }
    (state.savedTypes ??= new Set()).add(current.mode);
    historyUI(state, onCompare, notify);
  };
  el.replaceChildren();
  if (!list.length) {
    el.textContent = L('尚无训练记录', 'No saved sets yet');
    return;
  }
  for (const s of list) {
    const card = document.createElement('section'),
      date = document.createElement('strong'),
      line = document.createElement('p'),
      compare = document.createElement('button'),
      del = document.createElement('button');
    date.textContent =
      (s.demo ? L('示例 · ', 'Demo · ') : '') +
      nameOf(s.mode, en) +
      ' · ' +
      new Date(s.at).toLocaleString(en ? 'en-GB' : 'zh-CN');
    line.textContent =
      s.count +
      L(' 次　平均腕高 ', ' swings · Mean wrist ') +
      s.height +
      '×　' +
      L('平均肘角 ', 'Mean elbow ') +
      s.angle +
      '°';
    const valid =
      s.demo === current.demo &&
      s.mode === current.mode &&
      s.hand === current.hand &&
      current.count;
    compare.textContent = valid
      ? L('与当前组对比', 'Compare with current set')
      : L('需相同动作、手别和来源', 'Match shot, hand and source');
    compare.disabled = !valid;
    compare.onclick = () => onCompare(s);
    del.textContent = L('删除', 'Delete');
    del.onclick = () => {
      if (!del.dataset.confirm) {
        del.dataset.confirm = '1';
        del.textContent = L('确认删除', 'Confirm delete');
        return;
      }
      if (!put(records().filter((x) => x.id !== s.id))) return;
      if (state.baseline?.id === s.id) onCompare(null);
      state.savedTypes?.delete(s.mode);
      historyUI(state, onCompare, notify);
    };
    card.append(date, line, compare, del);
    el.append(card);
  }
}
export function comparison(state) {
  const box = document.getElementById('comparison'),
    before = state.baseline;
  box.hidden = !before;
  if (!before) return;
  const now = snapshot(state),
    en = state.en;
  const row = (name, k, u) =>
    '<div><span>' + name + '</span><b>' + before[k] + u + ' → ' + now[k] + u + '</b></div>';
  box.innerHTML =
    '<div class="bar"><h2>' +
    (en ? 'Previous → current' : '上次记录 → 当前组') +
    '</h2><button class="textbtn">' +
    (en ? 'Close' : '关闭对比') +
    '</button></div><div class="paired">' +
    row(en ? 'Swings' : '动作数', 'count', '') +
    row(en ? 'Mean wrist' : '平均腕高', 'height', '×') +
    row(en ? 'Mean elbow' : '平均肘角', 'angle', '°') +
    row(en ? 'Coverage' : '可测帧', 'coverage', '%') +
    '</div><p>' +
    (en
      ? 'Use the same camera angle. Higher values do not imply improvement.'
      : '请在相同机位与动作下比较。角度和腕高变大不一定代表动作改善。') +
    '</p>';
  box.querySelector('button').onclick = () => {
    state.baseline = null;
    box.hidden = true;
  };
}
export function reference(canvas, state) {
  const s = state.review.swings[state.selected];
  const ctx = canvas.getContext('2d');
  let t = state.t;
  if (s && !s.bookmark) {
    const mid = s.contact?.t ?? s.at;
    const dt = t - mid;
    t =
      1.53 +
      dt * (dt < 0 ? 1.15 / Math.max(0.3, mid - s.start) : 1.25 / Math.max(0.3, s.end - mid));
  } else t = t % 3;
  ctx.save();
  if (state.review.left) {
    ctx.translate(WIDTH, 0);
    ctx.scale(-1, 1);
  }
  drawDemo(ctx, Math.max(0, Math.min(2.98, t)), s?.mode || state.mode, true);
  ctx.restore();
}
export function flightLayer(c, state) {
  const paths = state.tracks || [];
  if (!paths.length) return;
  const { w, h, t } = state;
  const unit = w / 650;
  c.save();
  c.strokeStyle = '#ffa544';
  c.fillStyle = '#ffba63';
  c.lineWidth = unit * 2.3;
  c.shadowColor = '#3e270e';
  c.shadowBlur = 3;
  for (const line of paths) {
    const visible = line.filter((p) => p.t <= t + 0.02 && p.t >= t - 0.55);
    if (!visible.length) continue;
    c.beginPath();
    for (const p of visible) c.lineTo(p.x * w, p.y * h);
    c.stroke();
    const p = visible.at(-1);
    if (Math.abs(p.t - t) < 0.08) {
      c.beginPath();
      c.arc(p.x * w, p.y * h, unit * 6, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(p.x * w, p.y * h, unit * 2, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}
export const source = (type, en) =>
  ({
    turn: ['球路转折', 'Direction change'],
    audio: ['声音候选', 'Sound cue'],
    flight: ['球路候选', 'Flight cue'],
    both: ['声音与球路候选', 'Audio + flight cue'],
    manual: ['手动确认', 'Confirmed manually'],
  })[type]?.[+en] || '';

export function textReport(state) {
  const {
      en = false,
      demo,
      mode = 'clear',
      hand,
      mirror,
      start,
      end,
      review: { swings, frames, good, coverage, hint },
    } = state,
    L = (a, b) => (en ? b : a);
  const output = [
    L('羽迹 · ', 'Shuttle Review · ') +
      nameOf(mode, en) +
      (demo ? L('（模拟示例）', ' (simulated demo)') : ''),
    (hand === 'left' ? L('左手持拍', 'Left') : L('右手持拍', 'Right')) +
      (mirror ? L(' · 镜像', ' · Mirrored') : '') +
      ' · ' +
      clock(start) +
      ' – ' +
      clock(end),
    L('可测帧 ', 'Usable frames ') +
      good +
      '/' +
      frames.length +
      ' (' +
      Math.round(coverage * 100) +
      '%)',
    L('球路片段 ', 'Flight segments ') + (state.tracks?.length || 0),
    '',
  ];
  if (!swings.length) output.push(hint);
  const coach = summary(swings, mode, en);
  output.push(coach.title, coach.detail, '');
  swings.forEach((s, i) => {
    output.push(
      L('第 ' + (i + 1) + ' 次', 'Rep ' + (i + 1)) +
        ' · ' +
        (s.manual ? L('手动标记', 'Manual marker') : L('动作候选', 'Motion cue')) +
        ' ' +
        clock(s.at) +
        ' · ' +
        L('腕高 ', 'Wrist ') +
        s.height.toFixed(2) +
        '× · ' +
        L('肘角 ', 'Elbow ') +
        Math.round(s.angle) +
        '°',
    );
    if (s.bookmark) output.push(L('书签，缺少动作依据', 'Bookmark only. Insufficient motion.'));
    if (s.prediction)
      output.push(
        recognitionLabel(s, en) +
          ' · ' +
          nameOf(s.mode, en) +
          ' · ' +
          reasonFor(s, en) +
          (s.override
            ? L('（原判 ', ' (original ') + nameOf(s.prediction.mode, en) + L('）', ')')
            : ''),
      );
    if (s.contact)
      output.push(
        source(s.contact.source, en) +
          ' ' +
          clock(s.contact.t) +
          ' ' +
          evidence(s.contact, en) +
          (s.contact.turn ? ' · ' + clock(s.contact.from) + ' – ' + clock(s.contact.to) : ''),
      );
    for (const a of s.advice)
      output.push(
        a.name + ' ' + (a.at == null ? '' : clock(a.at) + ' ') + a.title,
        a.detail,
        a.drill,
      );
    output.push('');
  });
  output.push(
    L(
      '腕高按躯干长度归一化。二维测量和触球候选均需对照原片核实。',
      'Wrist height is in torso lengths. Check projected angles and contact cues against your video.',
    ),
    'https://github.com/huxinchen/shuttle-review',
  );
  return output.join('\r\n');
}
export function imageReport(state, stage) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d');
  const { en, demo, mode, t, review, selected } = state,
    s = review.swings[selected],
    L = (a, b) => (en ? b : a);
  const w = 1080;
  canvas.width = w;
  canvas.height = 1410;
  ctx.fillStyle = '#f3f7f6';
  ctx.fillRect(0, 0, w, canvas.height);
  function line(txt, x, y, size, col = '#0d3029', weight = 600) {
    ctx.font = weight + ' ' + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = col;
    ctx.fillText(txt, x, y, w - 2 * x);
  }
  line(L('羽迹   /   挥拍复盘', 'SHUTTLE REVIEW   /   2.1'), 56, 73, 34, '#04795f', 700);
  line(
    nameOf(s?.mode || mode, en) +
      (s?.prediction ? ' · ' + recognitionLabel(s, en) : '') +
      '  ·  ' +
      clock(t) +
      (demo ? L('  模拟示例', '  Simulated demo') : ''),
    56,
    145,
    49,
  );
  const v = document.getElementById('video');
  ctx.fillStyle = '#10292b';
  ctx.fillRect(56, 184, 968, 565);
  const draw = (img) => {
    const iw = img.videoWidth || img.width,
      ih = img.videoHeight || img.height,
      scale = Math.min(968 / iw, 565 / ih);
    ctx.drawImage(img, (w - iw * scale) / 2, 184 + (565 - ih * scale) / 2, iw * scale, ih * scale);
  };
  if (!demo) draw(v);
  // Match object-fit:contain and the stage's letterbox when composing a portrait shot.
  const f = Math.min(stage.width / state.w, stage.height / state.h),
    ww = state.w * f,
    hh = state.h * f;
  const k = Math.min(968 / ww, 565 / hh);
  ctx.drawImage(
    stage,
    (stage.width - ww) / 2,
    (stage.height - hh) / 2,
    ww,
    hh,
    (w - ww * k) / 2,
    184 + (565 - hh * k) / 2,
    ww * k,
    hh * k,
  );
  let a = s?.advice[state.phase];
  const info = summary(review.swings, mode, en);
  line(
    s
      ? L('标记 ', 'Marker ') +
          clock(s.at) +
          '    ' +
          L('腕高 ', 'Wrist ') +
          s.height.toFixed(2) +
          '×     ' +
          L('肘角 ', 'Elbow ') +
          Math.round(s.angle) +
          '°     ' +
          L('可测帧 ', 'Coverage ') +
          Math.round(review.coverage * 100) +
          '%'
      : L('缺少清晰动作', 'No clear swing'),
    56,
    817,
    32,
  );
  line(
    a ? a.name + '   /   ' + a.title : s?.bookmark ? L('仅作书签', 'Bookmark only') : info.title,
    56,
    897,
    38,
    '#00765a',
    700,
  );
  let y = 958;
  function block(txt, color) {
    let s = '';
    for (const char of en ? txt.split(/(?<=\s)/) : [...txt]) {
      ctx.font = '450 30px "Segoe UI","Microsoft YaHei",sans-serif';
      if (ctx.measureText(s + char).width > 949) {
        line(s, 56, y, 30, color, 450);
        s = '';
        y += 43;
      }
      s += char;
    }
    if (s) line(s, 56, y, 30, color, 450);
    y += 56;
  }
  if (a) {
    block(a.detail, '#38514e');
    block(a.drill, '#05785e');
  } else
    block(
      s?.bookmark
        ? L('动作依据不足，不做技术判断。', 'Not enough motion for a review.')
        : review.hint,
      '#38514e',
    );
  if (s?.contact)
    line(
      source(s.contact.source, en) + '  ' + clock(s.contact.t) + '  ' + evidence(s.contact, en),
      56,
      1276,
      28,
      '#486763',
    );
  line(
    L('二维观察，仅供回看', '2-D observations for review') +
      '   ·   huxinchen.github.io/shuttle-review',
    56,
    1351,
    26,
    '#5f7871',
    450,
  );
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
