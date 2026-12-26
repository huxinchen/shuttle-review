import { Input, ALL_FORMATS, BlobSource, CanvasSink, AudioBufferSink } from 'mediabunny';
import { impulses } from './shuttle.js';

export async function decoder(file, w, h) {
  if (!file || !globalThis.VideoDecoder) return null;
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video || !(await video.canDecode())) throw new Error('native fallback');
    const canvas = new CanvasSink(video, { width: w, height: h, fit: 'fill', poolSize: 3 });
    const first = await video.getFirstTimestamp();
    return { input, canvas, offset: first < 0 || first > 0.2 ? first : 0 };
  } catch {
    input.dispose();
    return null;
  }
}
export async function audioEvidence(decoder, start, end, signal) {
  if (!decoder || !globalThis.AudioDecoder) return [];
  try {
    const audio = await decoder.input.getPrimaryAudioTrack();
    if (!audio || !(await audio.canDecode())) return [];
    const sink = new AudioBufferSink(audio),
      windows = [];
    let count = 0,
      total = 0,
      prev = 0;
    for await (const { buffer, timestamp } of sink.buffers(
      start + decoder.offset,
      end + decoder.offset,
    )) {
      if (signal.aborted) return [];
      const rate = buffer.sampleRate,
        block = Math.round(rate * 0.008);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const diff = data[i] - prev;
        prev = data[i];
        total += diff * diff;
        if (++count >= block) {
          const t = timestamp + i / rate - decoder.offset - 0.004;
          if (t >= start && t <= end) windows.push({ t, v: Math.sqrt(total / count) });
          total = 0;
          count = 0;
        }
      }
    }
    return impulses(windows);
  } catch {
    return [];
  }
}

// A decoded frame can serve multiple sampling timestamps, but not multiple shuttle observations.
export async function* decode(dec, video, times, signal, waitFor) {
  let i = 0;
  if (dec) {
    try {
      for await (const frame of dec.canvas.canvasesAtTimestamps(times.map((t) => t + dec.offset))) {
        if (!frame) break;
        if (signal.aborted) return;
        yield {
          image: frame.canvas,
          t: times[i++],
          actual: frame.timestamp - dec.offset,
          fast: true,
        };
      }
    } catch {
      /* Remaining samples use the native browser decoder. */
    }
  }
  for (; i < times.length; i++) {
    if (signal.aborted) return;
    const t = times[i];
    if (Math.abs(t - video.currentTime) > 0.0001 || video.readyState < 2 || video.seeking) {
      const ready = waitFor(video, 'seeked', signal);
      video.currentTime = t;
      await ready;
    }
    yield { image: video, t, actual: t, fast: false };
  }
}
