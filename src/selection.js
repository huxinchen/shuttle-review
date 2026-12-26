// The selection is expressed in original video coordinates, including on portrait videos.
export function region($, L) {
  const box = $('region'),
    video = $('preview');
  let selected = null,
    anchor = null;
  function dims() {
    const scale = Math.min(
      box.clientWidth / video.videoWidth,
      box.clientHeight / video.videoHeight,
    );
    const w = video.videoWidth * scale,
      h = video.videoHeight * scale;
    return { x: (box.clientWidth - w) / 2, y: (box.clientHeight - h) / 2, w, h };
  }
  function point(e) {
    const rect = box.getBoundingClientRect(),
      d = dims();
    return [
      Math.max(0, Math.min(1, (e.clientX - rect.left - d.x) / d.w)),
      Math.max(0, Math.min(1, (e.clientY - rect.top - d.y) / d.h)),
    ];
  }
  function draw() {
    if (box.hidden || !box.clientWidth || !video.videoWidth) return;
    box.width = box.clientWidth * 2;
    box.height = box.clientHeight * 2;
    const c = box.getContext('2d'),
      d = dims();
    c.scale(2, 2);
    c.fillStyle = '#061e2380';
    c.fillRect(0, 0, box.clientWidth, box.clientHeight);
    const s = selected || { x: 0, y: 0, w: 1, h: 1 },
      args = [d.x + s.x * d.w, d.y + s.y * d.h, s.w * d.w, s.h * d.h];
    c.clearRect(...args);
    c.strokeStyle = '#beff5e';
    c.lineWidth = 2;
    c.strokeRect(...args);
  }
  function toggle(on) {
    anchor = null;
    box.hidden = !on;
    video.controls = !on;
    $('crop').setAttribute('aria-pressed', String(on));
    $('crop').textContent = on
      ? L('完成框选', 'Done')
      : selected
        ? L('修改选框', 'Edit region')
        : L('框选球员', 'Select player');
    $('uncrop').hidden = !selected;
    $('cropHint').textContent = on
      ? L('拖动框住活动区域', 'Drag around the player')
      : selected
        ? L('已限定识别区域', 'Fixed crop')
        : '';
    draw();
  }
  $('crop').onclick = () => {
    video.pause();
    toggle(box.hidden);
  };
  $('uncrop').onclick = () => {
    selected = null;
    toggle(false);
  };
  box.onpointerdown = (e) => {
    box.setPointerCapture(e.pointerId);
    anchor = point(e);
  };
  box.onpointermove = (e) => {
    if (!anchor) return;
    const [x, y] = point(e);
    selected = {
      x: Math.min(x, anchor[0]),
      y: Math.min(y, anchor[1]),
      w: Math.abs(x - anchor[0]),
      h: Math.abs(y - anchor[1]),
    };
    draw();
  };
  box.onpointerup = (e) => {
    if (!anchor) return;
    box.onpointermove(e);
    anchor = null;
    if (selected.w < 0.08 || selected.h < 0.15) {
      selected = null;
      toggle(true);
      $('cropHint').textContent = L('选框太小，请重新拖动', 'Too small. Drag again.');
      return;
    }
    toggle(true);
  };
  box.onpointercancel = () => {
    anchor = null;
    selected = null;
    toggle(true);
  };
  new ResizeObserver(draw).observe(video);
  return {
    read: () => (selected ? { ...selected } : undefined),
    reset: () => {
      selected = null;
      toggle(false);
    },
  };
}
