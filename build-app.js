import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const settings = JSON.parse(await readFile('app.settings.json', 'utf8'));
const server = (process.env.GAME_SERVER || settings.server || '').replace(/\/$/, '');
if (server && !server.startsWith('https://')) throw new Error('The game server address must start with https://');

const OUT = 'www';
const VENDOR = {
  'three/build/three.module.js': 'three/three.module.js',
  'three/build/three.core.js': 'three/three.core.js',
  'three/examples/jsm/environments/RoomEnvironment.js': 'addons/environments/RoomEnvironment.js',
  'three/examples/jsm/loaders/GLTFLoader.js': 'addons/loaders/GLTFLoader.js',
  'three/examples/jsm/utils/BufferGeometryUtils.js': 'addons/utils/BufferGeometryUtils.js',
  'three/examples/jsm/utils/SkeletonUtils.js': 'addons/utils/SkeletonUtils.js',
  'qrcode-generator/dist/qrcode.mjs': 'qr/qrcode.js',
  'onnxruntime-web/dist/ort.wasm.min.mjs': 'ort/ort.wasm.min.js',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs': 'ort/ort-wasm-simd-threaded.js',
  'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm': 'ort/ort-wasm-simd-threaded.wasm',
  '@mediapipe/tasks-vision/vision_bundle.mjs': 'vision/vision_bundle.js',
  '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js': 'vision/wasm/vision_wasm_module_internal.js',
  '@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm': 'vision/wasm/vision_wasm_module_internal.wasm',
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2': 'font/barlow-condensed-latin-600-normal.woff2',
  '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2': 'font/barlow-condensed-latin-800-italic.woff2',
};
const CSP = [
  "default-src 'self' capacitor:",
  "script-src 'self' capacitor: blob: 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' capacitor: 'unsafe-inline'",
  `connect-src 'self' capacitor: blob: data: ${server} ${server.replace(/^https/, 'wss')}`.trim(),
  "worker-src 'self' capacitor: blob:",
  "img-src 'self' capacitor: data: blob:",
  "media-src 'self' capacitor: blob:",
].join('; ');

await rm(OUT, { recursive: true, force: true });
await cp('public', OUT, { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });
for (const [from, to] of Object.entries(VENDOR)) {
  const target = join(OUT, 'vendor', to);
  await mkdir(dirname(target), { recursive: true });
  await cp(join('node_modules', from), target);
}

const change = async (file, edit) => {
  const before = await readFile(file, 'utf8');
  const after = edit(before);
  if (after !== before) await writeFile(file, after);
};
for (const file of await readdir(join(OUT, 'js'))) {
  await change(join(OUT, 'js', file), (text) => text.replace(/(\/vendor\/[\w./-]+)\.mjs/g, '$1.js'));
}
await change(join(OUT, 'js/config.js'), (text) => text.replace("const SERVER = '';", `const SERVER = ${JSON.stringify(server)};`));
await change(join(OUT, 'index.html'), (text) => text.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`));

console.log(`App files are ready. Game server: ${server || 'none yet, so only drones will work'}`);
if ((await readFile('public/privacy.html', 'utf8')).includes('CONTACT_EMAIL')) console.log('Before release: put your email in public/privacy.html.');
