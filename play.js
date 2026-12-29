import { spawn } from 'node:child_process';
import qrcode from 'qrcode-generator';
import { fromSettings, startServer } from './server.js';

const settings = await fromSettings();

async function open(port) {
  try {
    return await startServer(port, settings);
  } catch (error) {
    if (error.code === 'EADDRINUSE' && port < 3020) return open(port + 1);
    throw error;
  }
}

function printQr(text) {
  const qr = qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const dark = (y, x) => y >= 0 && x >= 0 && y < count && x < count && qr.isDark(y, x);
  for (let y = -2; y < count + 2; y += 2) {
    let line = '';
    for (let x = -2; x < count + 2; x += 1) {
      line += dark(y, x) ? (dark(y + 1, x) ? ' ' : '▄') : (dark(y + 1, x) ? '▀' : '█');
    }
    console.log(`  \x1b[97;40m${line}\x1b[0m`);
  }
}

const server = await open(Number(process.env.PORT) || 3000);
console.log(`\nThe game is running on this computer: http://localhost:${server.port}`);
console.log('Making a link for your phones. This can take up to a minute the first time...');

const tunnel = spawn('npx', ['--yes', 'cloudflared', 'tunnel', '--url', `http://localhost:${server.port}`], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
});
let log = '';
let link = null;
let shown = false;
const read = (chunk) => {
  log = (log + chunk).slice(-20000);
  link ??= log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0] ?? null;
  if (!link || shown || !log.includes('Registered tunnel connection')) return;
  shown = true;
  console.log(`\nScan this with your phone camera, or open:\n\n  ${link}\n`);
  printQr(link);
  console.log('\nKeep this window open while you play. Press Ctrl + C to stop the game.\n');
};
tunnel.stdout.on('data', read);
tunnel.stderr.on('data', read);
tunnel.on('error', (error) => console.log(`The phone link could not start: ${error.message}`));
tunnel.on('exit', (code) => {
  if (stopping) return;
  console.log(`\nThe phone link stopped (code ${code}). Run "npm run play" again to get a new one.`);
  if (!shown) console.log(log.split('\n').slice(-8).join('\n'));
  stop();
});

let stopping = false;
function stop() {
  stopping = true;
  tunnel.kill();
  server.close();
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
