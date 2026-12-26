import { PoseLandmarker } from '@mediapipe/tasks-vision';

// The worker is created for one video and terminated on cancel, success or failure.
let pose;
const markIds = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

self.onmessage = async ({ data }) => {
  const { image, t, assets } = data;
  try {
    if (assets) {
      const [loader, binary, model] = assets;
      const wasmLoaderPath = URL.createObjectURL(new Blob([loader], { type: 'text/javascript' }));
      const wasmBinaryPath = URL.createObjectURL(new Blob([binary], { type: 'application/wasm' }));
      try {
        pose = await PoseLandmarker.createFromOptions(
          { wasmLoaderPath, wasmBinaryPath },
          {
            baseOptions: { modelAssetBuffer: new Uint8Array(model), delegate: 'CPU' },
            runningMode: 'VIDEO',
            numPoses: 2,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          },
        );
        self.postMessage({ ready: true });
      } finally {
        URL.revokeObjectURL(wasmLoaderPath);
        URL.revokeObjectURL(wasmBinaryPath);
      }
      return;
    }
    const { landmarks } = pose.detectForVideo(image, Math.round(t * 1000));
    const people = landmarks.map((body) =>
      markIds.map((i) => {
        const { x, y, visibility } = body[i];
        return [x, y, visibility ?? 0];
      }),
    );
    self.postMessage({ t, people });
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) });
  } finally {
    image?.close();
  }
};
