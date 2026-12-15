'use strict';
// Small shapes and boards for tests. Shape outlines are in mm, centred on 0,0, like captured ones.
let n = 0;
function rectShape(w, h, extra = {}) {
  n++;
  return {
    id: 's' + n, name: 'Tool ' + n, folder: '', pts: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]],
    w, h, clr: 1, depth: 12, created: n, ...extra,
  };
}
// a w × h rectangle turned by deg degrees
function turnedRect(w, h, deg, extra = {}) {
  const s = rectShape(w, h, extra), a = deg * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  s.pts = s.pts.map(([x, y]) => [x * c - y * sn, x * sn + y * c]);
  return s;
}
function board(extra = {}) {
  return { id: 'b1', name: 'Test board', w: 300, h: 200, t: 20, margin: 8, items: [], ...extra };
}
// boxes overlap if they share area (touching edges is fine)
const overlap = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
// objects made inside the sandbox have the sandbox's prototypes; this makes them comparable
const plain = x => JSON.parse(JSON.stringify(x));
module.exports = { rectShape, turnedRect, board, overlap, close, plain };
