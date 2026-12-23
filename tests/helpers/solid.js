'use strict';
// Lets buildModel run in Node: a small canvas that fills and strokes polygons with antialiasing (4 × 4 samples
// per pixel), and a check that a triangle list is a closed solid, on the 32-bit numbers an STL holds.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const earcutSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'vendor', 'earcut', 'earcut.min.js'), 'utf8');
const box = vm.createContext({});
vm.runInContext(earcutSrc, box);

function canvas() {
  let ctx = null;
  const cv = { width: 0, height: 0, style: {}, getContext: () => ctx || (ctx = make()) };
  function make() {
    let T = [1, 1, 0, 0], path = [], clip = null, px = null;
    const stack = [], N = 4;
    const buf = () => px || (px = new Float32Array(cv.width * cv.height));
    const P = (x, y) => [x * T[0] + T[2], y * T[1] + T[3]];
    // inside(x, y) in pixels, over the box around pts grown by r
    const paint = (pts, r, inside) => {
      const a = buf(), w = cv.width, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const x0 = Math.max(0, Math.floor(Math.min(...xs) - r)), x1 = Math.min(w, Math.ceil(Math.max(...xs) + r));
      const y0 = Math.max(0, Math.floor(Math.min(...ys) - r)), y1 = Math.min(cv.height, Math.ceil(Math.max(...ys) + r));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        let n = 0;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const X = x + (i + 0.5) / N, Y = y + (j + 0.5) / N;
          if (clip && (X < clip[0] || Y < clip[1] || X > clip[2] || Y > clip[3])) continue;
          if (inside(X, Y)) n++;
        }
        const c = n / (N * N), k = y * w + x;
        a[k] = c2d.globalCompositeOperation === 'destination-out' ? a[k] * (1 - c) : a[k] + c * (1 - a[k]);
      }
    };
    const inPoly = p => (x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const c2d = {
      globalCompositeOperation: 'source-over', lineWidth: 1, font: '10px x',
      setTransform(a, b, c, d, e, f) { T = [a, d, e, f]; },
      save() { stack.push([T, clip, c2d.globalCompositeOperation]); },
      restore() { [T, clip, c2d.globalCompositeOperation] = stack.pop(); },
      beginPath() { path = []; }, moveTo(x, y) { path.push(P(x, y)); }, lineTo(x, y) { path.push(P(x, y)); }, closePath() {},
      rect(x, y, w, h) { path = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)]; },
      clip() { clip = [path[0][0], path[0][1], path[2][0], path[2][1]]; },
      fill() { if (path.length) paint(path, 0, inPoly(path)); },
      fillRect(x, y, w, h) { const p = [P(x, y), P(x + w, y + h)]; paint(p, 0, (X, Y) => X >= p[0][0] && X < p[1][0] && Y >= p[0][1] && Y < p[1][1]); },
      stroke() {
        const r = c2d.lineWidth * T[0] / 2, p = path;
        paint(p, r, (x, y) => p.some((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return (x - a[0] - t * dx) ** 2 + (y - a[1] - t * dy) ** 2 <= r * r; }));
      },
      clearRect() { buf().fill(0); }, fillText() {}, translate() {}, rotate() {},
      measureText: t => ({ width: String(t).length * 6 }),
      getImageData(x, y, w, h) { const a = buf(), d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d[i * 4 + 3] = a[i] * 255; return { data: d, width: w, height: h }; },
    };
    return c2d;
  }
  return cv;
}

// use with load(): gives the modules this canvas and the real earcut
function solid(load, names) {
  const r = load({ names, window: { earcut: box.earcut } });
  const plain = r.dom.document.createElement;
  r.dom.document.createElement = t => (t === 'canvas' ? canvas() : plain(t));
  return r;
}

// problems: open edges, edges shared by more than two faces, and triangles without area (all 0 for a clean solid)
function checkSolid(tris) {
  const id = new Map(), V = [], E = new Map();
  const v = p => { const q = p.map(Math.fround).map(x => x + 0), k = q.join(); if (!id.has(k)) { id.set(k, V.length); V.push(q); } return id.get(k); };
  let flat = 0, volume = 0, up = 0, down = 0;
  const parent = [], root = i => { while (parent[i] !== i) i = parent[i]; return i; };
  for (let i = 0; i < tris.length; i += 3) {
    const t = [0, 1, 2].map(k => v(tris[i + k])), [a, b, c] = t.map(k => V[k]);
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (Math.hypot(...n) < 1e-9) flat++;
    if (n[2] > 0) up += n[2] / 2; else down -= n[2] / 2;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
    for (const k of t) if (parent[k] === undefined) parent[k] = k;
    for (let k = 0; k < 3; k++) {
      const p = t[k], q = t[(k + 1) % 3], key = Math.min(p, q) + ',' + Math.max(p, q), e = E.get(key) || E.set(key, [0, 0]).get(key);
      e[p < q ? 0 : 1]++; parent[root(p)] = root(q);
    }
  }
  let open = 0, shared = 0;
  for (const [a, b] of E.values()) if (a !== b) open++; else if (a > 1) shared++;
  return { open, shared, flat, volume, up, down, pieces: new Set(V.map((_, i) => root(i))).size };
}
module.exports = { solid, checkSolid };
