import { icon } from './icons.js';
import { modes, nameOf, summary } from './coach.js';
import { source } from './session.js';
import { clock } from './analysis.js';
import { reasonFor, recognitionLabel } from './recognition.js';
import { evidence } from './shuttle.js';
const $ = (id) => document.getElementById(id);
export function drawPanel(state, selectSwing, openPhase) {
  const {
      en,
      mode,
      review: { swings, good, coverage, frames, hint, issues },
    } = state,
    L = (a, b) => (en ? b : a);
  const s = swings[state.selected];
  const showType = !!s?.prediction && !s.bookmark;
  $('shot').hidden = !showType;
  if (showType) {
    $('shotName').textContent = nameOf(s.mode, en);
    $('shotLabel').textContent = recognitionLabel(s, en);
    $('shot').classList.toggle('tentative', !!s.prediction.tentative && !s.override);
    $('shotReason').textContent = reasonFor(s, en);
    const select = $('shotFix');
    select.replaceChildren(
      new Option(s.override ? L('恢复自动', 'Reset to auto') : L('修正本拍', 'Correct shot'), ''),
    );
    for (const key of Object.keys(modes)) select.append(new Option(nameOf(key, en), key));
    select.value = s.override || '';
  }
  $('total').textContent = L('共 ' + swings.length + ' 个标记', swings.length + ' markers');
  $('selectbar').hidden = !s;
  $('peak').hidden = !s;
  $('left').disabled = state.selected <= 0;
  $('right').disabled = state.selected >= swings.length - 1;
  $('loop').disabled = !s;
  if (!s) $('loop').setAttribute('aria-pressed', 'false');
  const list = $('swings');
  list.replaceChildren();
  swings.forEach((item, i) => {
    const b = document.createElement('button');
    b.textContent =
      (item.bookmark
        ? L('书签 ', 'Pin ') + (i + 1)
        : L('第 ' + (i + 1) + ' 次', 'Rep ' + (i + 1))) + (item.manual ? ' *' : '');
    b.title =
      (item.manual ? L('手动标记 ', 'Manual ') : L('动作候选 ', 'Motion ')) + clock(item.at);
    if (item.prediction) {
      b.title += ' · ' + nameOf(item.mode, en);
      const line = document.createElement('small');
      line.textContent = nameOf(item.mode, en);
      b.append(line);
    }
    b.setAttribute('aria-pressed', String(i === state.selected));
    b.onclick = () => selectSwing(i);
    list.append(b);
  });
  const active = list.children[state.selected];
  if (active) list.scrollLeft = active.offsetLeft - (list.clientWidth - active.clientWidth) / 2;
  const percent = Math.round(100 * coverage) + '%';
  const root = $('advice');
  const coach = summary(swings, mode, en);
  const models = {
    clear: 'https://www.sikana.tv/en/sport/badminton/how-to-hit-a-forehand-overhead-clear',
    serve: 'https://www.youtube.com/watch?v=kWnD4bw82Wo',
    backhand: 'https://www.badmintonbible.com/shots/rearcourt/backhand/clears',
    smash: 'https://shuttletime.bwfbadminton.com/video-clips',
    drop: 'https://www.badminton.org.au/wp-content/uploads/2022/11/1.-BWF-ST-Teachers-Manual_Inclusivity_ENGLISH.pdf#page=76',
  };
  const lesson = document.querySelector('.asidefoot a');
  lesson.hidden = !models[s?.mode || mode];
  if (!lesson.hidden) lesson.href = models[s?.mode || mode];
  const actual = swings.filter((a) => !a.bookmark);
  const all = actual.map((a) => a.height),
    spread =
      all.length > 1 && new Set(actual.map((a) => a.mode)).size === 1
        ? (Math.max(...all) - Math.min(...all)).toFixed(2)
        : null;
  const triggered = actual.filter((a) => a.advice.some((v) => v.kind === 'focus'));
  $('summary').innerHTML =
    '<h3>' +
    coach.title +
    '</h3><p>' +
    coach.detail +
    '</p><div class="counts">' +
    L('可复盘 ', 'Reviewed ') +
    actual.length +
    L(' 次 · 缺少部分画面 ', ' · Incomplete ') +
    actual.filter((a) => a.advice.some((b) => b.kind === 'gap')).length +
    (spread ? L(' · 腕高极差 ', ' · Wrist range ') + spread + '×' : '') +
    '</div>';
  if (mode === 'auto') {
    for (const m of new Set(actual.map((s) => s.mode))) {
      const line = document.createElement('p');
      const guide = summary(
        actual.filter((s) => s.mode === m),
        m,
        en,
      );
      line.textContent = nameOf(m, en) + ' · ' + guide.title + '　' + guide.detail;
      $('summary').append(line);
    }
  }
  if (triggered.length && mode !== 'auto') {
    const btn = document.createElement('button');
    btn.className = 'textbtn';
    btn.textContent = L('查看建议对应画面', 'Review the cue');
    btn.onclick = () => {
      const sw =
        triggered.find((w) => w.advice.some((a) => a.title === coach.title)) || triggered[0];
      selectSwing(swings.indexOf(sw));
      openPhase(
        Math.max(
          0,
          sw.advice.findIndex((a) => a.title === coach.title),
        ),
      );
    };
    $('summary').append(btn);
  }
  $('impact').hidden = !state.flight;
  $('flight').hidden = !state.tracks?.length;
  const contact = s?.contact,
    confirmed = contact?.source === 'manual';
  $('impactLabel').textContent =
    (state.demo ? L('触球复核 · 模拟', 'Simulated contact') : L('触球复核', 'Contact review')) +
    ' · ' +
    (state.tracks?.length || 0) +
    L(' 段球路', ' flight segments');
  $('locate').hidden = !contact;
  if (contact) $('locate').textContent = source(contact.source, en) + ' ' + clock(contact.t);
  $('evidence').hidden = !contact || confirmed;
  $('evidence').textContent =
    evidence(contact, en) +
    (contact?.turn ? '　' + clock(contact.from) + ' – ' + clock(contact.to) : '');
  $('cueSteps').hidden = !s || !!s.bookmark;
  $('cueTime').textContent = clock(state.t);
  $('impactHint').textContent =
    !s || s.bookmark
      ? L('请先标记一次可见挥拍', 'Mark a visible swing first')
      : confirmed
        ? L('以你的标记为准', 'Confirmed by you')
        : contact
          ? L('点时间定位，逐帧核对后确认', 'Seek the cue and check the frame')
          : L('自动依据不足，可逐帧手动确认', 'No reliable cue. Verify manually.');
  $('confirm').hidden = !s || s.bookmark;
  $('confirm').textContent = confirmed ? L('撤销确认', 'Undo') : L('确认当前帧', 'Confirm frame');
  if (!s) {
    root.innerHTML =
      '<div id="empty"><h3>' +
      L('没有找到清晰的挥拍', 'No clear swing detected') +
      '</h3><p>' +
      hint +
      '</p><ul><li>' +
      L('可测帧 ', 'Usable frames ') +
      good +
      ' / ' +
      frames.length +
      ' (' +
      percent +
      ')</li>' +
      '<li>' +
      L('多人入镜 ', 'Multiple people ') +
      (issues.many || 0) +
      L(' 帧，未检出人物 ', ' · No person ') +
      (issues.missing || 0) +
      '</li><li>' +
      L('关节不清或人物偏小 ', 'Obscured or too small ') +
      ((issues.small || 0) + (issues.arm || 0) + (issues.torso || 0)) +
      '</li></ul><p>' +
      L(
        '检查持拍手和选框。若有清晰画面，可暂停后手动标记。',
        'Check the hand and player region. Pause to add a marker on a visible swing.',
      ) +
      '</p></div>';
    return;
  }
  $('peak').innerHTML =
    icon('locate') +
    (s.manual ? L('回到标记 ', 'Marker ') : L('动作候选 ', 'Motion ')) +
    s.at.toFixed(2) +
    's';
  root.innerHTML =
    '<div class="metrics"><div>' +
    L('标记腕高', 'Wrist at mark') +
    '<strong>' +
    s.height.toFixed(2) +
    '<small>×</small></strong></div>' +
    '<div>' +
    L('标记肘角', 'Elbow at mark') +
    '<strong>' +
    Math.round(s.angle) +
    '<small>°</small></strong></div><div>' +
    L('全段可测帧', 'Coverage') +
    '<strong>' +
    Math.round(coverage * 100) +
    '<small>%</small></strong></div></div>';
  if (s.bookmark) {
    root.innerHTML +=
      '<div id="empty"><h3>' +
      L('已保存画面书签', 'Frame bookmarked') +
      '</h3><p>' +
      L(
        '该帧附近缺少与所选动作相符的连续运动，只用于定位，不生成纠错建议。',
        'Not enough movement around this frame to offer coaching. Use this bookmark to seek.',
      ) +
      '</p></div>';
    return;
  }
  s.advice.forEach((a, i) => {
    const section = document.createElement('div'),
      expanded = i === state.phase;
    section.className = 'stage ' + a.kind;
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
    section.querySelector('button').onclick = () => openPhase(i);
    root.append(section);
  });
  const a = s.advice[state.phase];
  const box = document.createElement('div');
  box.className = 'exercise';
  box.innerHTML =
    '<b>' +
    icon(a.kind === 'gap' ? 'info' : 'bolt') +
    (a.kind === 'gap' ? L('怎么补拍', 'Camera tip') : L('下一组练习', 'Next drill')) +
    '</b><p>' +
    a.drill +
    '</p>';
  root.append(box);
}
