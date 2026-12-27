import { decoder, decode, audioEvidence } from './decode.js';
import { gray, makeDetector, track } from './shuttle.js';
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

export async function extract(video, start, end, signal, progress, options = {}) {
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
  let worker, dec;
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

    const { file, crop = { x: 0, y: 0, w: 1, h: 1 }, flight = false, fast = false } = options;
    const frames = [],
      w = video.videoWidth,
      h = video.videoHeight;
    const ratio = Math.min(1, (flight ? 960 : 768) / Math.max(w, h));
    const dw = Math.max(2, Math.round(w * ratio)),
      dh = Math.max(2, Math.round(h * ratio));
    const full = document.createElement('canvas');
    full.width = dw;
    full.height = dh;
    const read = full.getContext('2d', { alpha: false, willReadFrequently: true });
    const detector = flight ? makeDetector(dw, dh) : null;
    const canvas = document.createElement('canvas');
    const poseScale = Math.min(1, (fast ? 512 : 768) / Math.max(w * crop.w, h * crop.h));
    canvas.width = Math.max(2, Math.round(w * crop.w * poseScale));
    canvas.height = Math.max(2, Math.round(h * crop.h * poseScale));
    const ctx = canvas.getContext('2d', { alpha: false });
    const fps = fast ? 10 : FPS,
      rate = flight ? 30 : fps,
      stride = rate / fps;
    const n = Math.max(1, Math.ceil((end - start) * rate - 1e-6));
    const times = Array.from({ length: n }, (_, i) => start + i / rate);
    dec = await decoder(file, dw, dh);
    check();
    let processed = 0,
      actualPrev = -Infinity,
      usingFast = false;
    const stamps = [];
    for await (const sample of decode(dec, video, times, signal, waitFor)) {
      check();
      const { actual } = sample;
      // Use the presentation time of the decoded frame for both wrist and shuttle.
      const t = Math.max(start, actual);
      usingFast ||= sample.fast;
      if (actual > actualPrev + 1e-5) {
        stamps.push(Math.max(start, actual));
        if (detector) {
          read.drawImage(sample.image, 0, 0, dw, dh);
          detector.push(Math.max(start, actual), gray(read.getImageData(0, 0, dw, dh).data));
        }
        actualPrev = actual;
      }
      if (processed % stride === 0 && (!frames.length || t > frames.at(-1).t + 0.001)) {
        const iw = sample.fast ? dw : w,
          ih = sample.fast ? dh : h;
        ctx.drawImage(
          sample.image,
          crop.x * iw,
          crop.y * ih,
          crop.w * iw,
          crop.h * ih,
          0,
          0,
          canvas.width,
          canvas.height,
        );
        const image = await createImageBitmap(canvas);
        const f = await request({ image, t }, [image]);
        f.people = f.people.map((points) =>
          points.map(([x, y, v]) => [
            x * crop.w + crop.x,
            y * crop.h + crop.y,
            x < 0 || x > 1 || y < 0 || y > 1 ? 0 : v,
          ]),
        );
        frames.push(f);
      }
      processed++;
      if (processed % stride === 1 || stride === 1)
        progress(
          (processed / n) * 0.97,
          '正在识别动作 · ' + frames.length + ' / ' + Math.ceil(n / stride) + ' 帧',
        );
    }
    check();
    const tracks = detector ? track(detector.rows, w / h) : [];
    progress(0.98, '正在对齐关键帧');
    const sounds = flight ? await audioEvidence(dec, start, end, signal) : [];
    check();
    return { frames, tracks, sounds, fps, stamps, usingFast };
  } finally {
    dec?.input.dispose();
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
