import { createPoseEngine } from './pose-engine.js';

const loading = createPoseEngine(true, (part) => postMessage({ t: 'progress', part }), () => postMessage({ t: 'loaded' }));
loading.then(
  (engine) => postMessage({ t: 'ready', info: engine.delegate }),
  (error) => postMessage({ t: 'failed', error: String(error) }),
);

onmessage = async ({ data }) => {
  try {
    const engine = await loading;
    postMessage({ t: 'result', ...engine.run(data.bitmap) });
  } catch (error) {
    postMessage({ t: 'result', points: null, error: String(error) });
  } finally {
    data.bitmap.close();
  }
};
