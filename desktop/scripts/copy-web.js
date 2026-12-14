// Copies the built installable app (../app, made by build.py) into ./web for packaging.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', '..', 'app');
const dst = path.join(__dirname, '..', 'web');
if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('app/index.html is missing. Run "python3 build.py" in the repository root first.');
  process.exit(1);
}
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: p => !p.endsWith('sw.js') });
console.log('Copied app/ to desktop/web/');
