import { inviteAfterExport } from './star.js';
import { analyze, describe, reviewShot, clock, clamp, nearest } from './analysis.js';
import { demoData, demoFlights, DURATION, WIDTH, HEIGHT } from './demo.js';
import { extract, waitFor, FPS } from './engine.js';
import { paint, graph, report } from './render.js';
import { icon } from './icons.js';
import { region } from './selection.js';
import { translate, reason } from './locale.js';
import { modes, nameOf, groupMode } from './coach.js';
import { drawPanel } from './panel.js';
import { reference, comparison, historyUI, imageReport } from './session.js';

let en = new URLSearchParams(location.search).get('lang') === 'en',
  pendingFile;
const L = (a, b) => (en ? b : a);
const $ = (id) => document.getElementById(id);
const ui = (id, fn) => $(id).addEventListener('click', fn);
const pressed = (id) => $(id).getAttribute('aria-pressed') === 'true';
const setPressed = (id, value) => $(id).setAttribute('aria-pressed', String(value));
const v = $('video'),
  preview = $('preview'),
  modal = $('upload'),
  player = $('player');
let state,
  drawNeedle,
  last = 0,
  playing = false,
  raf = 0,
  job,
  selectedHand = 'right';
let fileUrl = '',
  fileName = '',
  loadJob,
  edit = false,
  toastTimer,
  flashTimer;
for (const i of document.querySelectorAll('[data-i]')) i.innerHTML = icon(i.dataset.i);

function notify(text) {
  clearTimeout(toastTimer);
  $('toast').hidden = false;
  $('toast').textContent = text;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 3300);
}
function save(name, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/plain;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20000);
}
function renderFrame() {
  const {
    t,
    demo,
    review: { frames, swings },
    start,
    end,
    selected,
  } = state;
  state.showFlight = pressed('flight');
  if (pressed('compare')) reference($('reference'), state);
  state.split = pressed('compare');
  paint($('stage'), state, pressed('bones'), pressed('trail'), v);
  $('seek').value = t;
  $('seek').style.setProperty('--pos', ((t - start) / (end - start)) * 100 + '%');
  $('time').innerHTML = clock(t) + ' <span>/ ' + clock(end) + '</span>';
  if (!$('cueSteps').hidden) $('cueTime').textContent = clock(t);
  const f = frames[nearest(frames, t)];
  const valid = f && !f.issue && Math.abs(f.t - t) <= 1.12 / state.fps;
  $('readout').textContent = valid
    ? L('腕高 ', 'Wrist ') +
      f.h.toFixed(2) +
      L(' 倍躯干　肘角 ', '× · Elbow ') +
      Math.round(f.elbow) +
      '°'
    : f?.issue === 'many'
      ? L('多人入镜，跳过测量', 'Multiple people in view')
      : L('当前帧不可测', 'Not measurable');
  const manual = swings.find((s) => s.manual && s.index === nearest(frames, t));
  $('mark').innerHTML =
    icon(manual ? 'close' : 'plus') +
    (manual ? L('移除标记', 'Remove') : L('标记当前帧', 'Mark frame'));
  $('stamp').textContent = demo
    ? L('动作示例 · 模拟数据', 'Demo · simulated')
    : valid
      ? L('姿态回放', 'Pose replay')
      : L('当前帧不可测', 'Not measurable');
  if (!demo && swings[selected]?.manual && Math.abs(t - swings[selected].at) < 0.04)
    $('stamp').textContent = L('手动标记', 'Manual marker');
  drawNeedle?.(t);
}
function redrawGraph() {
  drawNeedle = graph($('graph'), state, selectSwing, (t) => {
    const list = state.review.swings;
    if (list.length)
      selectSwing(
        nearest(
          list.map((s) => ({ t: s.at })),
          t,
        ),
        false,
      );
    jump(t);
  });
  drawNeedle?.(state.t);
}
function playUI() {
  $('play').innerHTML = icon(playing ? 'pause' : 'play');
  $('play').setAttribute('aria-label', playing ? L('暂停', 'Pause') : L('播放', 'Play'));
}
function pause() {
  playing = false;
  cancelAnimationFrame(raf);
  v.pause();
  playUI();
}
function jump(t, stop = true, sync = false) {
  if (sync) {
    syncAt(t);
    if (
      pressed('loop') &&
      state.review.swings[state.selected] &&
      (t < state.review.swings[state.selected].start || t > state.review.swings[state.selected].end)
    )
      setPressed('loop', false);
  }
  if (stop) pause();
  state.t = clamp(t, state.start, state.end);
  if (!state.demo && Number.isFinite(v.duration)) v.currentTime = state.t;
  renderFrame();
}
function tick(now) {
  if (!playing) return;
  const dt = Math.min(0.15, (now - last) / 1000);
  last = now;
  state.t = state.demo ? state.t + dt * Number($('speed').value) : v.currentTime;
  const s = state.review.swings[state.selected];
  if (pressed('loop') && s && (state.t >= s.end || (!state.demo && v.ended))) jump(s.start, false);
  else if (state.t >= state.end || (!state.demo && v.ended)) {
    jump(state.end);
    return;
  } else {
    if (!pressed('loop') && s) syncAt(state.t);
    renderFrame();
  }
  raf = requestAnimationFrame(tick);
}
async function play() {
  if (playing) {
    pause();
    return;
  }
  const s = state.review.swings[state.selected];
  if (pressed('loop') && s && (state.t < s.start || state.t >= s.end - 0.01)) jump(s.start);
  else if (state.t >= state.end - 0.01) jump(state.start);
  playing = true;
  playUI();
  last = performance.now();
  if (!state.demo) {
    try {
      v.playbackRate = Number($('speed').value);
      await v.play();
    } catch {
      if (playing) {
        pause();
        notify(
          L('无法播放这段视频，请尝试其他编码。', 'Cannot play this video. Try another codec.'),
        );
      }
      return;
    }
  }
  if (playing) {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }
}
function selectSwing(index, go = true) {
  const s = state.review.swings[index];
  if (!s) return;
  state.selected = index;
  state.phase = Math.max(
    0,
    s.advice.findIndex((a) => a.kind === 'focus'),
  );
  if (!s.bookmark && s.advice[state.phase]?.kind === 'gap')
    state.phase =
      s.advice[2]?.kind !== 'gap'
        ? 2
        : Math.max(
            0,
            s.advice.findIndex((a) => a.kind !== 'gap'),
          );
  panel();
  redrawGraph();
  if (go) jump(s.at);
}
function syncAt(t) {
  const list = state.review.swings;
  if (!list.length) return;
  const idx = nearest(
    list.map((s) => ({ t: s.at })),
    t,
  );
  if (state.selected !== idx) selectSwing(idx, false);
}
function step(delta) {
  const times = state.stamps;
  let next = state.t + delta / state.fps;
  if (times?.length) {
    const pos = nearest(
      times.map((t) => ({ t })),
      state.t,
    );
    const offset =
      delta > 0 ? (times[pos] > state.t + 0.0005 ? 0 : 1) : times[pos] < state.t - 0.0005 ? 0 : -1;
    const nextIndex = pos + offset;
    if (times[nextIndex] != null) next = times[nextIndex];
  }
  jump(next, true, true);
}
function panel() {
  const selected = state.review.swings[state.selected];
  const canCompare = !!selected && !selected.bookmark && selected.mode !== 'overhead';
  $('refTitle').textContent =
    L('教学示意 · ', 'Illustration · ') + nameOf(selected?.mode || state.mode, en);
  if (state.baseline && groupMode(state) !== state.baseline.mode) {
    state.baseline = null;
    comparison(state);
  }
  $('compare').disabled = !canCompare;
  $('compare').title = canCompare
    ? L('按动作标记对齐教学示意', 'Align the illustration to this marker')
    : L('请先确认这次挥拍的动作类型', 'Choose a shot type for this swing first');
  if (!canCompare && pressed('compare')) setComparison(false);
  drawPanel(state, selectSwing, (i) => {
    if (pressed('team')) {
      setPressed('team', false);
      $('summary').hidden = true;
    }
    state.phase = i;
    const a = state.review.swings[state.selected].advice[i];
    panel();
    if (a.at != null) jump(a.at);
    else pause();
    $('advice').querySelectorAll('.stagebtn')[i].focus({ preventScroll: true });
  });
  const paths = $('flightList');
  paths.replaceChildren();
  for (const [i, line] of state.tracks.entries()) {
    if (!line.length) continue;
    const b = document.createElement('button');
    b.textContent = i + 1 + ' · ' + line[0].t.toFixed(2) + 's';
    b.title = L('定位球路片段 ', 'Seek flight segment ') + (i + 1);
    b.onclick = () => {
      setPressed('flight', true);
      jump(line[Math.floor(line.length / 2)].t, true, true);
    };
    paths.append(b);
  }
}
function prepareLabels() {
  translate(en);
  $('profiles').replaceChildren();
  $('action').replaceChildren();
  for (const mode of ['auto', ...Object.keys(modes)]) {
    const b = document.createElement('button');
    b.textContent = nameOf(mode, en);
    b.dataset.mode = mode;
    b.onclick = () => {
      if (state.mode === mode) return;
      if (state.demo) demo(mode);
      else {
        const t = state.t;
        const marks = state.review.swings.filter((s) => s.manual).map((s) => s.index);
        display({ ...state, mode, baseline: null, savedTypes: new Set(), marks });
        jump(t, true, true);
      }
    };
    $('profiles').append(b);
    $('action').append(new Option(nameOf(mode, en), mode));
  }
}
function meta() {
  const { demo, hand, mirror, mode, start, end, name } = state;
  $('type').textContent = demo ? L('模拟示例', 'Demo') : L('本机分析', 'On device');
  $('heading').textContent =
    mode === 'auto'
      ? L('羽毛球动作复盘', 'Badminton review')
      : nameOf(mode, en) + L('复盘', ' review');
  $('refTitle').textContent = L('教学示意 · ', 'Illustration · ') + nameOf(mode, en);
  $('info').replaceChildren();
  const parts = [
    demo
      ? mode === 'auto'
        ? L('混合练习', 'Mixed practice')
        : L('连续空挥', 'Shadow practice')
      : name,
    (hand === 'left' ? L('左手', 'Left') : L('右手', 'Right')) +
      L('持拍', '-handed') +
      (mirror ? L(' · 镜像', ' · Mirrored') : ''),
    (end - start).toFixed(1) + L(' 秒', ' s'),
  ];
  for (const [i, part] of parts.entries()) {
    const el = document.createElement('span');
    el.textContent = part;
    if (i === 0) el.className = 'filename';
    else $('info').append(document.createElement('b'));
    $('info').append(el);
  }
  for (const b of $('profiles').children)
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  $('notes').textContent =
    (demo
      ? L('示例使用自制动画和模拟关节数据。', 'Illustrated demo with simulated points. ')
      : state.review.coverage < 0.65
        ? L('可测帧偏少，请先核对骨架。', 'Low coverage. Verify the pose first. ')
        : '') +
    L(
      '二维测量和触球候选仅供回看，请以原片为准。',
      'Verify all 2-D observations and contact cues against the video.',
    );
  comparison(state);
}
function editShot(key, value) {
  const s = state.review.swings[state.selected];
  if (!s || s.bookmark) return;
  const edits = state.edits,
    edit = { ...edits.get(s.index), [key]: value };
  edits.set(s.index, edit);
  const shot = reviewShot(
    state.review,
    s.index,
    s.manual,
    state.mode,
    en,
    { ...state, aspect: state.w / state.h },
    edit,
  );
  state.review.swings[state.selected] = shot;
  state.savedTypes?.delete(s.mode);
  state.savedTypes?.delete(shot.mode);
  const phase = state.phase;
  selectSwing(state.selected, false);
  if (key === 'contact') {
    state.phase = phase;
    panel();
  }
  comparison(state);
  renderFrame();
}
function display(input) {
  pause();
  const { demo, raw, w, h, hand, mirror, start, mode, marks = [] } = input;
  state = {
    fps: FPS,
    tracks: [],
    sounds: [],
    edits: new Map(),
    ...input,
    en,
    review: analyze(raw, w, h, hand, mirror, {
      mode,
      en,
      crop: input.crop,
      fps: input.fps || FPS,
      tracks: input.tracks,
      sounds: input.sounds,
      stamps: input.stamps,
      flight: input.flight,
      edits: input.edits,
    }),
    selected: 0,
    phase: 0,
    t: start,
  };
  const r = state.review;
  for (const i of marks)
    if (r.frames[i] && !r.frames[i].issue && !r.swings.some((s) => Math.abs(i - s.index) < 2))
      r.swings.push(
        reviewShot(r, i, true, mode, en, { ...state, aspect: w / h }, state.edits.get(i)),
      );
  r.swings.sort((a, b) => a.at - b.at);
  v.hidden = demo;
  $('screen').classList.toggle('portrait', w < h);
  $('seek').min = start;
  $('seek').max = state.end;
  setPressed('loop', false);
  setPressed('bones', true);
  setPressed('trail', true);
  setPressed('flight', true);
  for (const k of ['mark', 'settings', 'reset']) $(k).hidden = demo;
  meta();
  if (r.swings.length) selectSwing(0);
  else {
    panel();
    redrawGraph();
    jump(start);
  }
}
function toggleChoice(id, other) {
  const on = !pressed(id);
  setPressed(id, on);
  $(other).hidden = !on;
  renderFrame();
}
function recalc(hand, mirror) {
  const t = state.t,
    marks = state.review.swings.filter((s) => s.manual).map((s) => s.index);
  display({
    ...state,
    hand,
    mirror,
    marks,
    edits: new Map(),
    savedTypes: new Set(),
    baseline: null,
  });
  jump(t, true, true);
}
function changeLanguage() {
  pause();
  en = !en;
  state.en = en;
  prepareLabels();
  const r = analyze(state.raw, state.w, state.h, state.hand, state.mirror, {
    mode: state.mode,
    en,
    crop: state.crop,
    fps: state.fps,
  });
  state.review.hint = r.hint;
  for (const s of state.review.swings)
    if (!s.bookmark) s.advice = describe(state.review.frames, s.index, false, s.mode, en).advice;
  meta();
  panel();
  playUI();
  redrawGraph();
  renderFrame();
}
function download(name, blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20000);
}
function setComparison(on) {
  setPressed('compare', on);
  $('modelView').hidden = !on;
  $('films').classList.toggle('split', on);
}
function install() {
  ui('language', changeLanguage);
  $('shotFix').onchange = () => {
    pause();
    const mode = $('shotFix').value;
    if (mode && !Object.hasOwn(modes, mode)) return;
    editShot('override', mode || null);
    notify(
      mode
        ? L('已修正本拍，其他动作保持不变', 'Updated this swing only')
        : L('已恢复自动识别', 'Automatic estimate restored'),
    );
  };
  ui('cuePrev', () => step(-1));
  ui('cueNext', () => step(1));
  ui('compare', () => {
    setComparison(!pressed('compare'));
    renderFrame();
  });
  ui('team', () => {
    toggleChoice('team', 'summary');
    if (pressed('team')) $('summary').scrollIntoView({ block: 'nearest' });
  });
  ui('history', () => {
    pause();
    historyUI(
      state,
      (baseline) => {
        state.baseline = baseline;
        comparison(state);
        if (baseline) {
          $('records').close();
          $('comparison').scrollIntoView({ block: 'center' });
        }
      },
      (msg) => {
        $('storageNote').textContent = msg;
      },
    );
    $('records').showModal();
  });
  ui('locate', () => {
    const s = state.review.swings[state.selected];
    if (s?.contact) jump(s.contact.t);
  });
  ui('confirm', () => {
    const s = state.review.swings[state.selected];
    if (!s || s.bookmark) return;
    pause();
    if (s.contact?.source === 'manual') editShot('contact', null);
    else if (Math.abs(state.t - s.at) > 0.7) {
      notify(L('请定位到本次标记前后 0.7 秒内', 'Seek within 0.7 s of the selected marker'));
      return;
    } else editShot('contact', { t: state.t, source: 'manual' });
  });
  ui('export', () => {
    pause();
    $('outputNote').textContent = L(
      '图片包含当前画面和选中的阶段，分享前请确认肖像隐私。文本包含全部动作和触球标记。',
      'The PNG includes the current picture. Check privacy before sharing. The text covers all markers.',
    );
    $('outputs').showModal();
  });
  ui('txt', () => {
    save('ShuttleReview-' + state.mode + (state.demo ? '-demo' : '') + '.txt', report(state));
    $('outputs').close();
    inviteAfterExport();
  });
  ui('png', async () => {
    $('png').disabled = true;
    try {
      if (!state.demo && v.seeking) await waitFor(v, 'seeked');
      const still = document.createElement('canvas');
      const factor = Math.min(1.5, 1440 / Math.max(state.w, state.h));
      still.width = Math.round(state.w * factor);
      still.height = Math.round(state.h * factor);
      paint(still, state, pressed('bones'), pressed('trail'));
      const blob = await imageReport(state, still);
      if (blob)
        download('ShuttleReview-' + state.mode + (state.demo ? '-demo' : '') + '.png', blob);
      $('outputs').close();
      if(blob)inviteAfterExport();
    } catch {
      $('outputNote').textContent = L(
        '图片导出失败，请暂停后重试',
        'Pause the video and try again.',
      );
    } finally {
      $('png').disabled = false;
    }
  });
}
function demo(mode = 'auto') {
  pause();
  const old = v.src;
  v.removeAttribute('src');
  v.load();
  if (old.startsWith('blob:')) URL.revokeObjectURL(old);
  display({
    demo: true,
    name: '模拟练习',
    tracks: mode === 'auto' ? demoFlights() : [],
    flight: mode === 'auto',
    raw: demoData(mode),
    mode,
    w: WIDTH,
    h: HEIGHT,
    hand: 'right',
    mirror: false,
    start: 0,
    end: DURATION,
  });
}
function mark() {
  pause();
  const { frames, swings } = state.review;
  const i = nearest(frames, state.t),
    f = frames[i];
  if (!f || f.issue || Math.abs(state.t - f.t) > 1.12 / state.fps) {
    notify(L('此帧关节不清楚，请换一帧再标记。', 'Joints unclear. Choose another frame.'));
    return;
  }
  const old = swings.findIndex((s) => s.index === i);
  if (old >= 0 && swings[old].manual) {
    state.savedTypes?.delete(swings[old].mode);
    swings.splice(old, 1);
    state.edits.delete(i);
    comparison(state);
    if (swings.length) selectSwing(Math.min(old, swings.length - 1), false);
    else {
      state.selected = 0;
      panel();
      redrawGraph();
    }
    renderFrame();
    return;
  }
  if (swings.some((s) => Math.abs(s.at - f.t) < 0.12)) {
    notify(L('这里已有标记。请移动到其他画面。', 'There is already a nearby marker.'));
    return;
  }
  const added = reviewShot(state.review, i, true, state.mode, en, {
    ...state,
    aspect: state.w / state.h,
  });
  state.savedTypes?.delete(added.mode);
  swings.push(added);
  swings.sort((a, b) => a.at - b.at);
  selectSwing(swings.indexOf(added));
  comparison(state);
  notify(L('已添加手动标记，星号表示手动选帧。', 'Manual marker added (*)'));
}

ui('prev', () => step(-1));
ui('next', () => step(1));
ui('left', () => selectSwing(state.selected - 1));
ui('right', () => selectSwing(state.selected + 1));
ui('peak', () => jump(state.review.swings[state.selected].at));
ui('play', play);
ui('hit', () => {
  play();
  $('flash').innerHTML = icon(playing ? 'play' : 'pause');
  $('flash').hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => ($('flash').hidden = true), 420);
});
for (const id of ['bones', 'trail', 'flight', 'loop'])
  ui(id, () => {
    setPressed(id, !pressed(id));
    renderFrame();
    if (id === 'loop' && pressed(id)) jump(state.review.swings[state.selected].start);
  });
ui('full', async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen();
    return;
  }
  if (player.classList.contains('popped')) {
    player.classList.remove('popped');
    return;
  }
  try {
    await player.requestFullscreen();
  } catch {
    player.classList.add('popped');
  }
});
ui('mark', mark);
ui('reset', () => demo(state.mode));
ui('guide', () => {
  pause();
  $('help').showModal();
});
ui('licenses', () => save('ShuttleReview-licenses.txt', __NOTICES__));
$('speed').onchange = () => (v.playbackRate = Number($('speed').value));
$('seek').oninput = () => jump(Number($('seek').value), true, true);
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))
    return;
  if (e.key === 'Escape') player.classList.remove('popped');
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    play();
  }
  if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
});

function clearPreview() {
  loadJob?.abort();
  preview.pause();
  selector.reset();
  pendingFile = null;
  preview.removeAttribute('src');
  preview.load();
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = '';
  fileName = '';
  $('file').value = '';
  $('picked').hidden = true;
}
function setHand(hand) {
  selectedHand = hand;
  for (const b of document.querySelectorAll('[data-hand]'))
    b.setAttribute('aria-pressed', String(hand === b.dataset.hand));
}
function fail(message = '') {
  $('error').textContent = message;
  $('error').hidden = !message;
}
function openForm(settings = false) {
  pause();
  clearPreview();
  fail();
  edit = settings;
  $('action').value = settings ? state.mode : 'auto';
  $('options').hidden = edit;
  $('action').parentElement.hidden = edit;
  $('uploadTitle').textContent = edit
    ? L('调整持拍手', 'Racket hand')
    : L('导入训练视频', 'Import a video');
  $('drop').hidden = edit;
  $('start').disabled = !edit;
  $('start').textContent = edit
    ? L('重新计算', 'Recalculate')
    : L('开始本机分析', 'Analyse on device');
  $('tip').hidden = edit;
  setHand(state.hand);
  $('mirror').checked = state.mirror;
  if (!modal.open) modal.showModal();
}
function closeForm() {
  if (job) {
    job.abort();
    return;
  }
  clearPreview();
  modal.close();
}
async function loadFile(file) {
  if (!file || job) return;
  if (!modal.open || edit) openForm();
  clearPreview();
  fail();
  $('start').disabled = true;
  $('drop').hidden = false;
  if (file.size > 300 * 1024 * 1024) {
    fail(L('文件超过 300 MB，请先截取练习片段。', 'Trim this file to 300 MB or less.'));
    return;
  }
  if (
    !file.size ||
    (!file.type.startsWith('video/') && !/\.(mp4|m4v|webm|mov)$/i.test(file.name))
  ) {
    fail(L('请使用有效视频文件，建议 MP4（H.264）。', 'Use a valid video such as H.264 MP4.'));
    return;
  }
  const controller = (loadJob = new AbortController());
  try {
    pendingFile = file;
    fileUrl = URL.createObjectURL(file);
    fileName = file.name;
    const ready = waitFor(preview, 'loadeddata', controller.signal);
    preview.src = fileUrl;
    await ready;
    if (
      !Number.isFinite(preview.duration) ||
      preview.duration < 1 ||
      !preview.videoWidth ||
      !preview.videoHeight
    )
      throw new Error('请使用至少 1 秒、时长可读取的视频。');
    $('filename').textContent = fileName;
    $('from').value = '0';
    $('to').value = String(Math.min(90, Math.floor(preview.duration * 100) / 100));
    $('from').max = $('to').max = String(preview.duration);
    $('drop').hidden = true;
    $('picked').hidden = false;
    $('start').disabled = false;
    if (preview.duration > 90)
      fail(
        L(
          '当前默认选前 90 秒。可调整起止时间，最多选 90 秒。',
          'First 90 seconds selected. Change the range if needed.',
        ),
      );
  } catch (e) {
    if (!controller.signal.aborted) {
      clearPreview();
      fail(reason(e.message, en));
    }
  }
}
async function start() {
  fail();
  const hand = selectedHand,
    mirror = $('mirror').checked;
  if (edit) {
    if (hand !== state.hand || mirror !== state.mirror) {
      recalc(hand, mirror);
    }
    closeForm();
    return;
  }
  if (job || !fileUrl) return;
  const from = $('from').valueAsNumber,
    to = $('to').valueAsNumber;
  if (
    !Number.isFinite(from + to) ||
    from < 0 ||
    to > preview.duration + 0.001 ||
    to - from < 0.9999 ||
    to - from > 90.0001
  ) {
    fail(L('请在视频范围内选择 1–90 秒的片段。', 'Select 1–90 seconds within the video.'));
    return;
  }
  job = new AbortController();
  $('form').hidden = true;
  $('busy').hidden = false;
  preview.pause();
  try {
    const mode = $('action').value,
      crop = selector.read(),
      flight = $('detect').checked,
      fast = $('fast').checked;
    const result = await extract(
      preview,
      from,
      to,
      job.signal,
      (p, msg) => {
        $('progress').style.width = p * 100 + '%';
        $('status').textContent = en
          ? msg
              .replace('正在载入本机姿态模型', 'Loading model')
              .replace('正在识别动作', 'Analysing')
              .replace('正在对齐关键帧', 'Aligning cues')
              .replace('帧', 'frames')
          : msg;
      },
      { mode, crop, flight, fast, file: pendingFile },
    );
    const { frames: raw, tracks, sounds, fps, stamps } = result;
    if (job.signal.aborted) return;
    const old = v.src;
    const w = preview.videoWidth,
      h = preview.videoHeight;
    const ready = waitFor(v, 'loadeddata', job.signal);
    v.src = fileUrl;
    try {
      await ready;
    } catch (e) {
      if (old) v.src = old;
      else v.removeAttribute('src');
      throw e;
    }
    if (old.startsWith('blob:')) URL.revokeObjectURL(old);
    fileUrl = '';
    display({
      demo: false,
      raw,
      w,
      h,
      hand,
      mirror,
      start: from,
      end: to,
      name: fileName,
      mode,
      crop,
      flight,
      fast,
      tracks,
      sounds,
      fps,
      stamps,
    });
    clearPreview();
    modal.close();
    $('player').scrollIntoView({ block: 'nearest' });
    if (state.review.swings.length) inviteAfterExport();
  } catch (e) {
    fail(
      job.signal.aborted
        ? L('已停止分析。可以调整设置后重试。', 'Analysis stopped. Adjust settings and try again.')
        : reason(e.message, en),
    );
  } finally {
    job = null;
    $('form').hidden = false;
    $('busy').hidden = true;
  }
}
ui('import', () => openForm());
ui('settings', () => openForm(true));
ui('start', start);
ui('stop', () => job?.abort());
for (const id of ['drop', 'again']) ui(id, () => $('file').click());
$('file').onchange = () => loadFile($('file').files[0]);
for (const b of document.querySelectorAll('[data-hand]')) b.onclick = () => setHand(b.dataset.hand);
for (const d of document.querySelectorAll('dialog')) {
  const close = () => (d === modal ? closeForm() : d.close());
  d.querySelector('.close').onclick = close;
  d.oncancel = (e) => {
    e.preventDefault();
    close();
  };
}
for (const id of ['from', 'to'])
  $(id).onchange = () => {
    const t = $(id).valueAsNumber;
    if (Number.isFinite(t) && t >= 0 && t <= preview.duration) preview.currentTime = t;
  };
for (const key of ['dragover', 'drop'])
  window.addEventListener(key, (e) => {
    e.preventDefault();
    if (key === 'drop' && !job && !$('help').open) loadFile(e.dataTransfer.files[0]);
  });
const selector = region($, L);
prepareLabels();
install();
demo();
new ResizeObserver(() => {
  redrawGraph();
  renderFrame();
}).observe($('screen'));
new ResizeObserver(redrawGraph).observe($('graph'));
