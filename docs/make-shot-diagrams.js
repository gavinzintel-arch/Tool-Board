// Writes the shot diagrams used by docs/lens-calibration.md from the app's own drawing code, so the
// guide always shows what the app shows. Run: node docs/make-shot-diagrams.js
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../tests/helpers/load');
const { api } = load({ names: ['LENS_SHOTS', 'shotSVG', 'platesSVG'] });
const dir = path.join(__dirname, 'lens-shots');
fs.mkdirSync(dir, { recursive: true });
for (const s of api.LENS_SHOTS) fs.writeFileSync(path.join(dir, s.id + '.svg'), api.shotSVG(s) + '\n');
if (api.platesSVG) fs.writeFileSync(path.join(dir, 'plates.svg'), api.platesSVG() + '\n');
console.log('Wrote', fs.readdirSync(dir).length, 'diagrams to', path.relative(process.cwd(), dir) || '.');
