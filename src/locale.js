const texts = {
  修正本拍: 'Correct shot',
  '‹ 上一帧': '‹ Previous',
  '下一帧 ›': 'Next ›',
  羽迹: 'Shuttle Review',
  羽毛球挥拍分析: 'Badminton',
  视频仅在本机处理: 'On-device video',
  使用指南: 'Guide',
  训练记录: 'History',
  导出报告: 'Export',
  导入视频: 'Import video',
  同步对照: 'Compare',
  本组总结: 'Coach',
  骨架: 'Pose',
  轨迹: 'Wrist',
  球路: 'Shuttle',
  肩线: 'Shoulders',
  持拍手腕高度: 'Racket wrist height',
  点击曲线定位画面: 'Click to seek',
  动作指导: 'Coaching',
  教学示范: 'Lesson',
  调整持拍手: 'Change hand',
  清空并返回示例: 'Clear & reset',
  下载离线版: 'Offline ZIP',
  选择本机视频: 'Select a video',
  '或拖入文件 · 推荐 MP4（H.264）': 'or drop a file · H.264 MP4 recommended',
  框选球员: 'Select player',
  恢复全画面: 'Full frame',
  换视频: 'Replace',
  '开始（秒）': 'Start (seconds)',
  '结束（秒）': 'End (seconds)',
  练习动作: 'Shot',
  持拍手: 'Racket hand',
  右手: 'Right',
  左手: 'Left',
  '视频已左右镜像（例如镜像自拍）': 'The video is mirrored horizontally',
  '分析球路与击球声（实验功能）': 'Shuttle and impact analysis (beta)',
  '快速模式 · 姿态每秒采样 10 帧': 'Fast mode · 10 pose samples/s',
  '固定机位，手腕与双脚完整入镜。多人画面请框选一位球员的活动区域。单文件最多 300 MB，每次可选 1–90 秒。':
    "Keep the camera fixed. Include wrists and feet. For a group, draw around one player's movement area. Choose 1–90 s, up to 300 MB per file.",
  '请保持页面在前台。原视频始终保留在你的设备上。':
    'Keep this tab in front. The video stays on your device.',
  停止分析: 'Stop',
  'BWF Shuttle Time 教师手册 ↗': 'BWF Shuttle Time manual ↗',
  下载组件许可: 'Download licenses',
  保存本组数据: 'Save set',
  '分享图片 · PNG': 'Share image · PNG',
  '完整报告 · TXT': 'Full report · TXT',
  'GitHub 源码': 'Source on GitHub',
  动作回放与姿态叠加: 'Pose replay',
  播放或暂停: 'Play or pause',
  播放进度: 'Position',
  '上一采样帧（←）': 'Previous sample (←)',
  上一采样帧: 'Previous sample',
  '下一采样帧（→）': 'Next sample (→)',
  下一采样帧: 'Next sample',
  '播放 / 暂停（空格）': 'Play or pause (Space)',
  循环当前挥拍片段: 'Loop this swing',
  回放速度: 'Speed',
  全屏: 'Fullscreen',
  上一次挥拍: 'Previous swing',
  下一次挥拍: 'Next swing',
  选择挥拍: 'Select swing',
  关闭: 'Close',
};
const original = [];
export function translate(en) {
  if (!original.length) {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode;
      if (el.parentElement?.tagName === 'SCRIPT') continue;
      const s = el.data.trim();
      if (Object.hasOwn(texts, s))
        original.push([el, 'data', el.data, el.data.replace(s, texts[s])]);
    }
    for (const el of document.querySelectorAll('[aria-label],[title]'))
      for (const attr of ['aria-label', 'title']) {
        const s = el.getAttribute(attr);
        if (s && texts[s]) original.push([el, attr, s, texts[s]]);
      }
  }
  for (const [el, attr, cn, eng] of original) {
    const s = en ? eng : cn;
    if (attr === 'data') el.data = s;
    else el.setAttribute(attr, s);
  }
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  document.title = en ? 'Shuttle Review · Badminton' : '羽迹 · 羽毛球挥拍分析';
  document.getElementById('language').textContent = en ? '中文' : 'EN';
  document.getElementById('instructions').innerHTML = en
    ? '<h3>Record a practice set</h3><p>Select your racket hand. Auto estimates each shot from wrist motion, shoulder rotation and outgoing shuttle flight. Use Correct shot to change just one. An ambiguous overhead can be reviewed without a specific label. Choose a fixed profile for single-shot practice. Keep a fixed camera, with one second before and after each swing. If others are present, pause the preview and draw a box covering your movement area. It stays fixed. Check the green racket arm and mirror option.</p><h3>Review evidence</h3><p>Use Compare for a synchronized illustration. It illustrates the sequence, not an exact target angle. Select one of five phases for feedback. Space plays or pauses, arrows step through samples. Wrist height is relative to shoulder midpoint in torso lengths. Markers are search hints. A bookmark with insufficient motion receives no coaching.</p><h3>Shuttle and contact</h3><p>The orange path estimates a moving white shuttle on a contrasting background. The interval spans the flight samples around a possible turn. An isolated noise is weak evidence. Mixed sets are saved by selected shot type. Verify it frame by frame and confirm it manually. Flashing lights, other courts, echoes and occlusion may mislead the detector. No speed, technique grade or service legality is inferred.</p><h3>Local processing</h3><p>Use a recent Chrome or Edge with graphics acceleration. Only data you explicitly save goes into local history. Videos and frames are not uploaded or stored. Exported PNGs include the current picture. Demo data is simulated. External resources require internet.</p>'
    : '<h3>拍一组完整挥拍</h3><p>导入时默认逐拍自动识别。选择实际持拍手，固定机位，拍全双脚与举起的手腕，动作前后各留一秒。多人时暂停预览，框选一位球员的活动区域。选框固定，不会跨场跟人。检查绿色持拍臂，必要时调整镜像。</p><h3>逐拍识别</h3><p>根据肩腕动作和出球轨迹估计球型。点“修正本拍”只改当前动作，也能恢复自动结果。初判和待确认的动作请结合球路复核。整段练同一球型时可在上方指定动作。混合练习的训练记录按当前球型分别保存。</p><h3>看证据再练习</h3><p>点同步对照查看教学分解动画，按动作标记对齐，仅供观察顺序。点五个阶段定位画面。空格播放，方向键查看相邻采样画面。腕高以双肩中点为零，用躯干长度归一化。静止画面可以加书签，不生成动作指导。</p><h3>核对击球时刻</h3><p>橙线表示推测的白色羽毛球轨迹。程序在持拍手附近估计两段球路相遇的时间，匹配短促声音。时间范围是相邻的球路观测点。只有响声时线索较弱。用左右键核对后，可手动确认或撤销。浅色背景、多人、移动机位、回声和遮挡容易造成误检。程序不能判断发力、球速、发球是否合法或技术等级。</p><h3>本机处理</h3><p>建议使用支持图形加速的新版 Chrome 或 Edge。视频和姿态数据不上传。仅主动保存的指标会进入本机记录。刷新后原片和标记不保留。分享图片包含当前画面，转发前注意肖像隐私。示例为模拟数据，外链需要联网。</p>';
}
export function reason(msg, en) {
  if (!en) return msg;
  if (msg.includes('模型') || msg.includes('推理'))
    return 'Could not run the local model. Check asset access and graphics acceleration in Chrome or Edge.';
  if (msg.includes('超时')) return 'Video read timed out. Try a shorter H.264 MP4.';
  if (/[\u4e00-\u9fff]/.test(msg))
    return 'Could not decode this video. Use a playable MP4 or WebM at least one second long.';
  return msg;
}
