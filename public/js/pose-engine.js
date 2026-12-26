import { download } from './loader.js';

export async function createPoseEngine(worker, onProgress, onLoaded) {
  const { FilesetResolver, PoseLandmarker } = await import('/vendor/vision/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('/vendor/vision/wasm', worker);
  const [wasm, model] = await download([files.wasmBinaryPath, '/models/pose.task'], onProgress);
  onLoaded?.();
  files.wasmBinaryPath = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
  const make = (delegate) => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model.slice(), delegate },
    runningMode: 'IMAGE',
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.55,
  });
  let delegate = 'GPU';
  const landmarker = await make('GPU').catch(() => {
    delegate = 'CPU';
    return make('CPU');
  });
  return {
    delegate,
    run(image) {
      const start = performance.now();
      const { landmarks } = landmarker.detect(image);
      const points = landmarks[0]?.map((l) => [l.x, l.y, l.visibility ?? 1]) ?? null;
      return { points, ms: performance.now() - start };
    },
  };
}
