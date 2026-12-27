// Explanations use only measured, time-linked evidence. The profile is chosen by the player.
export const modes = {
  clear: [
    '正手高远球',
    'Forehand clear',
    '先侧身举起非持拍臂，向持拍肩前上方做轻松空挥。连续 3 次，比较举腕和回收顺序。',
    'Turn side-on, lift the free arm, then reach above and slightly in front of the racket shoulder. Compare the sequence on three easy swings.',
  ],
  smash: [
    '正手杀球',
    'Forehand smash',
    '先用慢速空挥串联引拍、向前上方伸展和随挥，再练 3 次定点下压。看落点，不用加力。',
    'Link the wind-up, overhead reach and follow-through at low speed. Aim three controlled shots down to one target.',
  ],
  drop: [
    '正手吊球',
    'Forehand drop',
    '高远球和吊球交替各练 3 次，回看引拍是否相似，再观察球能否落到网前目标区。',
    'Alternate three clears and three drops. Compare the wind-up and check whether the drop lands near the net.',
  ],
  backhand: [
    '反手高远球',
    'Backhand clear',
    '慢速练习转身引肘、反手向上伸展和转回准备。拍 3 次，检查手肘和球拍是否都能看清。',
    'Practise turning, leading with the elbow, reaching up on the backhand and turning back. Film three reps with elbow and racket visible.',
  ],
  serve: [
    '反手短发球',
    'Backhand short serve',
    '把球放在身前，做小幅引拍，轻推过网。连续发 5 个球，记录落入前场目标区的次数。',
    'Hold the shuttle in front. Use a short backswing and gentle push. Count how many of five serves reach your front-court target.',
  ],
};
export const stageNames = [
  ['准备', 'Set-up'],
  ['引拍', 'Wind-up'],
  ['前挥', 'Swing'],
  ['随挥', 'Finish'],
  ['还原', 'Reset'],
];
const general = {
  auto: ['自动识别', 'Auto', '选择一拍查看识别依据。', 'Select a swing to review the evidence.'],
  overhead: [
    '过顶挥拍',
    'Overhead',
    '请核对出球方向、引拍与随挥，再确认本拍动作。',
    'Check outgoing flight, wind-up and finish before selecting this shot.',
  ],
};
export const nameOf = (m, en = false) => (modes[m] || general[m])[+en];
export const drillOf = (m, en = false) => (modes[m] || general[m])[2 + Number(en)];
export function groupMode(state) {
  return state.mode === 'auto' ? state.review.swings[state.selected]?.mode || 'auto' : state.mode;
}
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const wristDist = (a, b) => Math.hypot(a.dx - b.dx, a.h - b.h);
const best = (list, value) => list.reduce((a, b) => (value(a) >= value(b) ? a : b));
export function coach(frames, index, manual, mode, en) {
  const f = frames[index];
  if (!f || f.issue) return null;
  const L = (cn, eng) => (en ? eng : cn);
  const serve = mode === 'serve',
    back = mode === 'backhand';
  const row = {
    index,
    manual,
    mode,
    at: f.t,
    height: f.h,
    angle: f.elbow,
    advice: [],
    start: Math.max(frames[0].t, f.t - 1.08),
    end: Math.min(frames.at(-1).t, f.t + 1.12),
  };
  const adjacent = frames.filter((g) => !g.issue && g.run === f.run && Math.abs(g.t - f.t) <= 1.85);
  const pre = adjacent.filter((g) => g.t < f.t - 0.055);
  const post = adjacent.filter((g) => g.t > f.t + 0.055);
  const near = adjacent.filter((g) => Math.abs(g.t - f.t) <= 0.55);
  const moving = near.filter((g) => wristDist(g, f) > (serve ? 0.095 : 0.24)).length >= 2;
  // A manual bookmark is still useful on a stationary frame. Do not invent a swing.
  if (manual && (!moving || near.length < 6 || (!serve && f.h < 0.1) || (serve && f.h > 0.22))) {
    return { ...row, bookmark: true };
  }
  const height = Math.max(0.3, f.smooth ?? f.h);
  const baseline = serve ? 0.4 : Math.min(0, height - 0.6);
  const findEdge = (list, sign) => {
    if (serve) return 0.72;
    const edge = list.find((g) => sign * (g.t - f.t) > 0.13 && g.h < baseline + 0.12);
    return edge ? Math.min(1.8, Math.max(0.36, Math.abs(edge.t - f.t))) : 1.08;
  };
  const lead = findEdge([...pre].reverse(), -1),
    fall = findEdge(post, 1);
  const preLen = Math.max(0.45, lead),
    endLen = Math.max(0.66, Math.min(1.55, fall * 1.85));
  row.start = Math.max(frames[0].t, f.t - preLen - 0.13);
  row.end = Math.min(frames.at(-1).t, f.t + endLen + 0.16);
  const prep = pre.filter(
    (g) => g.t >= f.t - preLen - 0.06 && g.t <= f.t - Math.max(0.1, lead * 0.18),
  );
  const early = prep.filter((g) => g.t <= f.t - lead * 0.27);
  const tail = post.filter((g) => g.t <= f.t + endLen + 0.04);
  const top = near.filter(
    (g) => Math.abs(g.t - f.t) <= (serve ? 0.1 : 0.14) && (serve || g.h > height - 0.23),
  );
  const add = (at, cn, eng, detail, details, drill, exercise, flag = false) => {
    const name = stageNames[row.advice.length][+en];
    row.advice.push({
      name,
      at: at?.t ?? null,
      title: L(cn, eng),
      detail: L(detail, details),
      drill: L(drill, exercise),
      kind: !at ? 'gap' : flag ? 'focus' : 'seen',
    });
  };
  const gap = () =>
    add(
      null,
      '需要补拍',
      'More footage needed',
      '这段没有足够的连续关节数据，暂不评价。',
      'There are too few consecutive measurements to assess this phase.',
      '从侧前方完整拍摄，动作前后各留一秒，肩、肘、腕和髋部保持入镜。',
      'Film from a fixed oblique angle with an extra second before and after. Keep shoulders, elbows, wrists and hips visible.',
    );
  const drill = modes[mode] || general[mode];
  const sides = prep.filter((g) => g.free != null);
  if (early.length < 3 || (sides.length < Math.max(3, prep.length * 0.55) && !back)) gap();
  else if (serve || back || mode === 'overhead') {
    const base = early[0];
    add(
      base,
      serve ? '看起始持球位置' : back ? '看转身前的准备' : '检查准备姿态',
      serve ? 'Starting position' : back ? 'Before the turn' : 'Check setup',
      '准备段持拍手腕相对肩线高度为 ' +
        base.h.toFixed(2) +
        ' 倍躯干。' +
        (serve ? '手腕不能代表球的高度。' : '回看准备时是否能看清持拍手。'),
      'Wrist height at setup was ' +
        base.h.toFixed(2) +
        ' torso lengths relative to the shoulders. ' +
        (serve ? 'This does not measure the shuttle.' : 'Check visibility through setup.'),
      drill[2],
      drill[3],
    );
  } else {
    const highest = best(sides, (g) => g.free),
      count = sides.filter((g) => g.free > 0).length;
    const lifted = count >= 2;
    add(
      highest,
      lifted ? '留意双臂配合' : '试试先举起非持拍手',
      lifted ? 'Check arm coordination' : 'Review the free arm',
      '看清非持拍手的 ' +
        sides.length +
        ' 帧中，有 ' +
        count +
        ' 帧手腕高于肩线。' +
        (lifted ? '回看前挥时它如何收回。' : '先核对遮挡，再对照示范中的举臂动作。'),
      'In ' +
        count +
        ' of ' +
        sides.length +
        ' visible setup frames the free wrist was above shoulder level. ' +
        (lifted
          ? 'Review how it returns.'
          : 'Check for occlusion before comparing to the example.'),
      '侧身时用非持拍手指向假想来球，前挥时自然收回。慢做 3 次，检查两臂能否连贯配合。',
      'Turn side-on and point toward an imaginary shuttle. Bring the free arm back during the swing. Compare three slow attempts.',
      !lifted,
    );
  }
  const wind = pre.filter(
    (g) => g.t > f.t - lead * 0.78 - 0.08 && g.t > (row.advice[0].at ?? -Infinity),
  );
  if (wind.length < 2) gap();
  else {
    const bend = serve ? best(wind, (g) => wristDist(g, f)) : best(wind, (g) => -g.elbow);
    const a = Math.round(bend.elbow);
    add(
      bend,
      serve ? '看短引拍幅度' : back ? '回看反手引肘' : '检查引拍衔接',
      serve ? 'Compact preparation' : back ? 'Check elbow lead' : 'Wind-up timing',
      '这帧持拍侧肘角约 ' +
        a +
        '°，距标记点 ' +
        (f.t - bend.t).toFixed(2) +
        ' 秒。回放前后画面对照节奏。',
      'Elbow angle was about ' +
        a +
        '° here, ' +
        (f.t - bend.t).toFixed(2) +
        ' s before the marker. Review the transition in motion.',
      drill[2],
      drill[3],
    );
  }
  const approach = serve ? wind : prep.filter((g) => g.h <= height * 0.86 && g.h >= height * 0.21);
  const base = approach.length >= 2 ? approach : prep;
  if (base.length < 2 || top.length < 2) gap();
  else if (serve) {
    const travel = wristDist(
      best(wind.length ? wind : prep, (g) => wristDist(g, f)),
      f,
    );
    add(
      f,
      '对照短发球的轻推',
      'Review the push',
      '手腕相对肩部的位移约为 ' + travel.toFixed(2) + ' 倍躯干。结合录像核对向前的轻推。',
      'The wrist moved about ' +
        travel.toFixed(2) +
        ' torso lengths relative to the shoulder midpoint. Review the push in the video.',
      drill[2],
      drill[3],
    );
  } else {
    const a = Math.round(med(base.map((g) => g.elbow))),
      b = Math.round(med(top.map((g) => g.elbow)));
    const folded = base.some((g) => g.elbow > b + 14 && g.h > height * 0.5);
    const opened = b - a >= 12 && !folded && b >= 148;
    add(
      f,
      opened ? '观察向上伸展' : '对照前挥的伸展过程',
      opened ? 'Review upward reach' : 'Compare the reach',
      '引拍至标记附近，二维肘角中位数从 ' +
        a +
        '° 变为 ' +
        b +
        '°。' +
        (opened ? '画面里能看到肘部打开。' : '请对比伸展过程，先核对机位和手臂遮挡。'),
      'Median projected elbow angle changed from ' +
        a +
        '° to ' +
        b +
        '° near the marker. ' +
        (opened
          ? 'Extension is visible.'
          : 'Check camera angle and occlusion before judging the reach.'),
      (back
        ? '回看反手引肘，'
        : mode === 'overhead'
          ? '核对抬臂过程，'
          : '向持拍肩前上方自然伸展，') +
        '避免刻意锁肘。' +
        drill[2],
      'Reach naturally without locking the elbow. ' + drill[3],
      !opened,
    );
  }
  const follow = tail.filter((g) => g.t <= f.t + Math.min(endLen * 0.84, fall + 0.08));
  if (follow.length < 3) gap();
  else {
    const away = best(follow, (g) => wristDist(g, f));
    const span = wristDist(away, f).toFixed(2);
    add(
      away,
      serve ? '看推送后的停拍' : '顺势完成随挥',
      serve ? 'After the push' : 'Follow through',
      '标记后，持拍手腕相对双肩中点移动约 ' + span + ' 倍躯干。请核对这段动作是否连贯。',
      'After the marker, wrist displacement relative to the shoulder midpoint reached ' +
        span +
        ' torso lengths. Check the continuity.',
      serve
        ? '轻推后把拍子留在身前，再接一次准备动作。'
        : '慢速串联引拍和随挥，顺势收拍，复拍 3 次检查衔接。',
      serve
        ? 'After the push, keep the racket in front and get ready.'
        : 'Connect the wind-up to a natural finish. Film three slow repetitions.',
    );
  }
  const later = tail.filter((g) => g.t - f.t >= endLen * 0.52);
  if (later.length < 3 || later.at(-1).t - f.t < Math.min(0.52, endLen * 0.72)) gap();
  else {
    const last = later.at(-1);
    add(
      last,
      '检查下一拍的准备',
      'Reset for the next shot',
      '标记后 ' +
        (last.t - f.t).toFixed(2) +
        ' 秒，腕高为 ' +
        last.h.toFixed(2) +
        ' 倍躯干。回看双脚和球拍是否已为下一拍做好准备。',
      (last.t - f.t).toFixed(2) +
        ' s later the wrist height is ' +
        last.h.toFixed(2) +
        '. Check the feet and racket before the next shot.',
      '随挥后回到准备姿势，再接下一拍。连续练 3 次，检查两次动作之间的衔接。',
      'Get ready after each shot. Repeat three times and check the transition.',
    );
  }
  return row;
}

export function summary(swings, mode, en) {
  const valid = swings.filter((s) => !s.bookmark);
  if (mode === 'auto' && valid.length) {
    const counts = [...Object.keys(modes), 'overhead']
      .map((m) => [m, valid.filter((s) => s.mode === m).length])
      .filter(([, count]) => count);
    const detail = counts.map(([m, n]) => nameOf(m, en) + ' × ' + n).join(' · ');
    const pending = valid.filter((s) => !s.override && s.prediction?.tentative).length;
    return {
      title: en ? 'Shots in this set' : '本组动作分布',
      detail:
        detail +
        (pending
          ? en
            ? '. Review ' + pending + ' tentative results.'
            : '。建议复核 ' + pending + ' 次初判或待确认动作。'
          : ''),
    };
  }
  if (!valid.length)
    return {
      title: en ? 'No motion evidence' : '未找到可复盘的动作',
      detail: en ? 'Check the framing and shot profile.' : '请先核对选人、持拍手和动作类型。',
    };
  const phases = stageNames
    .map((label, i) => {
      const list = valid.map((s) => s.advice[i]).filter((a) => a && a.kind !== 'gap');
      return { i, count: list.length, flags: list.filter((a) => a.kind === 'focus') };
    })
    .sort((a, b) => b.flags.length - a.flags.length);
  const focus = phases[0];
  if (focus.flags.length)
    return {
      title: focus.flags[0].title,
      detail:
        (en
          ? focus.flags.length + ' of ' + focus.count + ' visible reps. '
          : focus.count + ' 次可观察动作中有 ' + focus.flags.length + ' 次值得回看。') +
        focus.flags[0].drill,
    };
  const gaps = phases.filter((p) => p.count === 0);
  if (gaps.length)
    return {
      title: en ? 'Capture the missing phases' : '优先补齐缺失画面',
      detail:
        gaps.map((p) => stageNames[p.i][+en]).join(' / ') +
        (en
          ? ' could not be evaluated. Leave an extra second before and after the shot.'
          : '缺少画面。请固定机位，动作前后各留一秒。'),
    };
  return { title: en ? 'Practice focus' : '下一组的重点', detail: drillOf(mode, en) };
}
