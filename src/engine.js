// All inference assets come from the page itself or its static asset directory.
export const FPS = 15;
const TIMEOUT = 45000;
const cancelled = () => new DOMException('已停止分析', 'AbortError');

export function waitFor(target, event, signal, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const done = (err) => {
      clearTimeout(timer);
      target.removeEventListener(event, ok);
      target.removeEventListener('error', bad);
      signal?.removeEventListener('abort', stop);
      if (err) reject(err);
      else resolve();
    };
    const ok = () => done();
    const bad = () => done(new Error('视频无法解码，请使用浏览器支持的 MP4（H.264）或 WebM。'));
    const stop = () => done(cancelled());
    const timer = setTimeout(
      () => done(new Error('读取视频超时，试试截取较短的一段或转成 MP4。')),
      timeout,
    );
    target.addEventListener(event, ok);
    target.addEventListener('error', bad);
    signal?.addEventListener('abort', stop);
    if (signal?.aborted) stop();
  });
}

async function unpack(name, signal) {
  const embedded = document.getElementById('bin-' + name);
  let response;
  if (embedded) {
    const buf = atob(embedded.textContent);
    const bytes = new Uint8Array(buf.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = buf.charCodeAt(i);
    response = new Response(bytes);
  } else {
    response = await fetch('./assets/' + name + '.bin', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!response.ok) throw new Error('资源加载失败');
  }
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function extract(video, start, end, signal, progress) {
  const check = () => {
    if (signal.aborted) throw cancelled();
  };
  if (
    typeof DecompressionStream === 'undefined' ||
    typeof Worker === 'undefined' ||
    !('OffscreenCanvas' in globalThis) ||
    !('createImageBitmap' in globalThis)
  )
    throw new Error('当前浏览器缺少本机推理组件，请使用新版 Chrome 或 Edge。');
  const url = URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }));
  let worker;
  try {
    worker = new Worker(url);
    const request = (message, transfer) =>
      new Promise((resolve, reject) => {
        const done = (error, result) => {
          clearTimeout(timer);
          signal.removeEventListener('abort', stop);
          worker.onmessage = worker.onerror = null;
          if (error) reject(error);
          else resolve(result);
        };
        const failed = (msg) => {
          console.error('Pose engine:', msg);
          done(
            new Error('本机姿态模型未能运行，请打开浏览器的图形加速，或换用新版 Chrome / Edge。'),
          );
        };
        const stop = () => done(cancelled());
        const timer = setTimeout(() => failed('worker timeout'), TIMEOUT);
        worker.onmessage = ({ data }) => (data.error ? failed(data.error) : done(null, data));
        worker.onerror = (e) => failed(e.message);
        signal.addEventListener('abort', stop);
        if (signal.aborted) stop();
        else worker.postMessage(message, transfer);
      });
    progress(0, '正在载入本机姿态模型');
    let assets;
    try {
      assets = await Promise.all(['loader', 'vision', 'pose'].map((n) => unpack(n, signal)));
    } catch {
      check();
      throw new Error('载入模型失败。请检查网络，或解压离线包后打开里面的 HTML。');
    }
    await request({ assets }, assets);
    const frames = [];
    const ratio = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * ratio);
    canvas.height = Math.round(video.videoHeight * ratio);
    const ctx = canvas.getContext('2d', { alpha: false });
    const n = Math.max(1, Math.ceil((end - start) * FPS - 1e-6));
    for (let i = 0; i < n; i++) {
      check();
      const t = start + i / FPS;
      if (Math.abs(t - video.currentTime) > 0.0001 || video.readyState < 2 || video.seeking) {
        const ready = waitFor(video, 'seeked', signal);
        video.currentTime = t;
        await ready;
      }
      check();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = await createImageBitmap(canvas);
      const f = await request({ image, t }, [image]);
      frames.push(f);
      progress((i + 1) / n, '正在识别动作 · ' + (i + 1) + ' / ' + n + ' 帧');
    }
    return frames;
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
