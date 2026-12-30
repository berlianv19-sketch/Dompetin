import fs from 'node:fs';

const targets = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons'];

fs.rmSync('www', { recursive: true, force: true });
fs.mkdirSync('www', { recursive: true });

for (const item of targets) {
  if (!fs.existsSync(item)) {
    console.warn('[copy-web] Lewati, tidak ada:', item);
    continue;
  }
  fs.cpSync(item, 'www/' + item, { recursive: true });
}

console.log('[copy-web] www/ siap dipakai Capacitor.');