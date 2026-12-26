import { analyze, describe, clock, clamp, nearest } from './analysis.js';
import { demoData, DURATION, WIDTH, HEIGHT } from './demo.js';
import { extract, waitFor, FPS } from './engine.js';
import { paint, graph, report } from './render.js';
import { icon } from './icons.js';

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
  paint($('stage'), state, pressed('bones'), pressed('trail'));
  $('seek').value = t;
  $('seek').style.setProperty('--pos', ((t - start) / (end - start)) * 100 + '%');
  $('time').innerHTML = clock(t) + ' <span>/ ' + clock(end) + '</span>';
  const f = frames[nearest(frames, t)];
  const valid = f && !f.issue && Math.abs(f.t - t) <= 0.077;
  $('readout').textContent = valid
    ? '腕高 ' + f.h.toFixed(2) + ' 倍躯干　肘角 ' + Math.round(f.elbow) + '°'
    : f?.issue === 'many'
      ? '多人入镜，跳过测量'
      : '当前帧不可测';
  const manual = swings.find((s) => s.manual && s.index === nearest(frames, t));
  $('mark').innerHTML = icon(manual ? 'close' : 'plus') + (manual ? '移除标记' : '标记当前帧');
  $('stamp').textContent = demo ? '空挥示例 · 模拟数据' : valid ? '姿态回放' : '当前帧不可测';
  if (!demo && swings[selected]?.manual && Math.abs(t - swings[selected].at) < 0.04)
    $('stamp').textContent = '手动标记';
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
  $('play').setAttribute('aria-label', playing ? '暂停' : '播放');
}
function pause() {
  playing = false;
  cancelAnimationFrame(raf);
  v.pause();
  playUI();
}
function jump(t, stop = true) {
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
    if (!pressed('loop') && s) {
      const index = state.review.swings.findIndex((a) => Math.abs(a.at - state.t) < 0.14);
      if (index >= 0 && index !== state.selected) selectSwing(index, false);
    }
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
        notify('无法播放这段视频，请尝试其他编码。');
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
  if (s.advice[state.phase].kind === 'gap') state.phase = 1;
  panel();
  redrawGraph();
  if (go) jump(s.at);
}
function panel() {
  const { swings, good, coverage, frames, hint, issues } = state.review;
  const s = swings[state.selected];
  $('total').textContent = swings.length ? '共 ' + swings.length + ' 次标记' : '尚无标记';
  $('selectbar').hidden = !s;
  $('peak').hidden = !s;
  $('left').disabled = state.selected <= 0;
  $('right').disabled = state.selected >= swings.length - 1;
  $('loop').disabled = !s;
  if (!s) setPressed('loop', false);
  $('swings').replaceChildren();
  swings.forEach((item, i) => {
    const b = document.createElement('button');
    b.textContent = '第 ' + (i + 1) + ' 次' + (item.manual ? ' *' : '');
    b.title = (item.manual ? '手动标记 ' : '腕高候选 ') + clock(item.at);
    b.setAttribute('aria-pressed', String(i === state.selected));
    b.onclick = () => selectSwing(i);
    $('swings').append(b);
  });
  const active = $('swings').children[state.selected];
  if (active)
    $('swings').scrollLeft = active.offsetLeft - ($('swings').clientWidth - active.clientWidth) / 2;
  const percent = Math.round(100 * coverage) + '%';
  const root = $('advice');
  if (!s) {
    root.innerHTML =
      '<div id="empty"><h3>没有找到清晰的挥拍高点</h3><p>' +
      hint +
      '</p><ul><li>可测帧 ' +
      good +
      ' / ' +
      frames.length +
      '（' +
      percent +
      '）</li>' +
      '<li>多人入镜 ' +
      (issues.many || 0) +
      ' 帧，未检出人物 ' +
      (issues.missing || 0) +
      ' 帧</li>' +
      '<li>关键点不清或人物偏小 ' +
      ((issues.small || 0) + (issues.arm || 0) + (issues.torso || 0)) +
      ' 帧</li></ul>' +
      '<p>单人、固定机位，尽量拍全持拍手和髋部。若有清楚画面，可以手动标记，在该位置做局部复盘。</p></div>';
    return;
  }
  $('peak').innerHTML =
    icon('locate') + (s.manual ? '回到标记帧' : '回到腕高点') + ' ' + s.at.toFixed(2) + 's';
  root.innerHTML =
    '<div class="metrics"><div>腕高 / 躯干<strong>' +
    s.height.toFixed(2) +
    '<small>×</small></strong></div>' +
    '<div>持拍侧肘角<strong>' +
    Math.round(s.angle) +
    '<small>°</small></strong></div><div title="本段视频可测帧占比">全段可测帧<strong>' +
    Math.round(coverage * 100) +
    '<small>%</small></strong></div></div>';
  s.advice.forEach((a, i) => {
    const section = document.createElement('div');
    section.className = 'stage ' + a.kind;
    const expanded = i === state.phase;
    section.innerHTML =
      '<button class="stagebtn" aria-expanded="' +
      expanded +
      '"><span class="phase">' +
      a.name +
      '</span>' +
      a.title +
      '<span class="sec">' +
      (a.at == null ? '' : icon('play') + a.at.toFixed(2) + 's') +
      '</span>' +
      icon('down') +
      '</button>' +
      (expanded ? '<p>' + a.detail + '</p>' : '');
    section.querySelector('button').onclick = () => {
      state.phase = i;
      panel();
      if (a.at != null) jump(a.at);
      else pause();
      $('advice').querySelectorAll('.stagebtn')[i].focus({ preventScroll: true });
    };
    root.append(section);
  });
  const a = s.advice[state.phase];
  const box = document.createElement('div');
  box.className = 'exercise';
  box.innerHTML =
    '<b>' +
    icon(a.kind === 'gap' ? 'info' : 'bolt') +
    (a.kind === 'gap' ? '怎么补拍' : '下一组练习') +
    '</b><p>' +
    a.drill +
    '</p>';
  root.append(box);
}

function display(input) {
  pause();
  const { demo, raw, w, h, hand, mirror, start, end, name } = input;
  state = { ...input, review: analyze(raw, w, h, hand, mirror), selected: 0, phase: 0, t: start };
  const r = state.review;
  v.hidden = demo;
  $('screen').classList.toggle('portrait', w < h);
  $('seek').min = start;
  $('seek').max = end;
  setPressed('loop', false);
  setPressed('bones', true);
  setPressed('trail', true);
  $('type').textContent = demo ? '模拟示例' : '本机分析';
  $('info').replaceChildren();
  const parts = [
    name,
    (hand === 'left' ? '左手' : '右手') + '持拍' + (mirror ? ' · 镜像' : ''),
    (end - start).toFixed(1) + ' 秒',
  ];
  for (const [i, part] of parts.entries()) {
    const el = document.createElement('span');
    el.textContent = part;
    if (i === 0) el.className = 'filename';
    else $('info').append(document.createElement('b'));
    $('info').append(el);
  }
  $('notes').textContent =
    (demo
      ? '示例使用自制动画和模拟关节数据。'
      : r.coverage < 0.65
        ? '可测帧偏少，请核对骨架后再参考建议。'
        : '') + '腕高点仅用于定位画面，不能确定真实触球。二维测量受机位和遮挡影响。';
  for (const k of ['mark', 'settings', 'reset']) $(k).hidden = demo;
  if (r.swings.length) selectSwing(0);
  else {
    panel();
    redrawGraph();
    jump(start);
  }
}
function demo() {
  pause();
  const old = v.src;
  v.removeAttribute('src');
  v.load();
  if (old.startsWith('blob:')) URL.revokeObjectURL(old);
  display({
    demo: true,
    name: '连续空挥',
    raw: demoData(),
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
  if (!f || f.issue || Math.abs(state.t - f.t) > 0.077) {
    notify('此帧关节不清楚，请换一帧再标记。');
    return;
  }
  const old = swings.findIndex((s) => s.index === i);
  if (old >= 0 && swings[old].manual) {
    swings.splice(old, 1);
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
    notify('这里已有标记。请移动到其他画面。');
    return;
  }
  const added = describe(frames, i, true);
  swings.push(added);
  swings.sort((a, b) => a.at - b.at);
  selectSwing(swings.indexOf(added));
  notify('已添加手动标记，星号表示手动选帧。');
}

ui('prev', () => jump(state.t - 1 / FPS));
ui('next', () => jump(state.t + 1 / FPS));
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
for (const id of ['bones', 'trail', 'loop'])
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
ui('reset', demo);
ui('guide', () => {
  pause();
  $('help').showModal();
});
ui('licenses', () => save('ShuttleReview-licenses.txt', __NOTICES__));
ui('export', () =>
  save('羽迹-正手高远球复盘' + (state.demo ? '-模拟示例' : '') + '.txt', report(state)),
);
$('speed').onchange = () => (v.playbackRate = Number($('speed').value));
$('seek').oninput = () => jump(Number($('seek').value));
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
    jump(state.t + (e.key === 'ArrowRight' ? 1 : -1) / FPS);
  }
});

function clearPreview() {
  loadJob?.abort();
  preview.pause();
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
  $('uploadTitle').textContent = edit ? '调整持拍手' : '导入训练视频';
  $('drop').hidden = edit;
  $('start').disabled = !edit;
  $('start').textContent = edit ? '重新计算' : '开始本机分析';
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
    fail('文件超过 300 MB，请先截取练习片段。');
    return;
  }
  if (
    !file.size ||
    (!file.type.startsWith('video/') && !/\.(mp4|m4v|webm|mov)$/i.test(file.name))
  ) {
    fail('请使用有效视频文件，建议 MP4（H.264）。');
    return;
  }
  const controller = (loadJob = new AbortController());
  try {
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
    if (preview.duration > 90) fail('当前默认选前 90 秒。可调整起止时间，最多选 90 秒。');
  } catch (e) {
    if (!controller.signal.aborted) {
      clearPreview();
      fail(e.message);
    }
  }
}
async function start() {
  fail();
  const hand = selectedHand,
    mirror = $('mirror').checked;
  if (edit) {
    if (hand !== state.hand || mirror !== state.mirror) {
      const t = state.t,
        marks = state.review.swings.filter((s) => s.manual).map((s) => s.index);
      display({ ...state, hand, mirror });
      const { frames, swings } = state.review;
      for (const i of marks)
        if (!frames[i].issue && !swings.some((s) => Math.abs(i - s.index) < 2))
          swings.push(describe(frames, i, true));
      swings.sort((a, b) => a.at - b.at);
      if (swings.length)
        selectSwing(
          nearest(
            swings.map((s) => ({ t: s.at })),
            t,
          ),
          false,
        );
      jump(t);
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
    fail('请在视频范围内选择 1–90 秒的片段。');
    return;
  }
  job = new AbortController();
  $('form').hidden = true;
  $('busy').hidden = false;
  preview.pause();
  try {
    const raw = await extract(preview, from, to, job.signal, (p, msg) => {
      $('progress').style.width = p * 100 + '%';
      $('status').textContent = msg;
    });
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
    display({ demo: false, raw, w, h, hand, mirror, start: from, end: to, name: fileName });
    clearPreview();
    modal.close();
    $('player').scrollIntoView({ block: 'nearest' });
  } catch (e) {
    fail(job.signal.aborted ? '已停止分析。可以调整设置后重试。' : e.message);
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
demo();
new ResizeObserver(() => {
  redrawGraph();
  renderFrame();
}).observe($('screen'));
new ResizeObserver(redrawGraph).observe($('graph'));
