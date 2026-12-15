'use strict';
// Synthetic photos of the calibration plate on a light panel, taken by a camera with a known lens:
// focal length f and principal point cx, cy in px, and Brown-Conrady distortion k1, k2, p1, p2.
// Each pixel is traced back through the lens to the plate's plane, so the holes come out bent exactly
// as a real lens would bend them.
const PLATE = { w: 140, h: 100, cols: 7, rows: 5, pitch: 20, edge: 10, hole: 5, mark: 9 };

function distort(L, x, y) {
  const r2 = x * x + y * y, k = 1 + L.k1 * r2 + L.k2 * r2 * r2;
  return [x * k + 2 * L.p1 * x * y + L.p2 * (r2 + 2 * x * x), y * k + L.p1 * (r2 + 2 * y * y) + 2 * L.p2 * x * y];
}
function undistort(L, xd, yd) {
  let x = xd, y = yd;
  for (let i = 0; i < 40; i++) {
    const r2 = x * x + y * y, k = 1 + L.k1 * r2 + L.k2 * r2 * r2;
    x = (xd - 2 * L.p1 * x * y - L.p2 * (r2 + 2 * x * x)) / k;
    y = (yd - L.p1 * (r2 + 2 * y * y) - 2 * L.p2 * x * y) / k;
  }
  return [x, y];
}
// rotation matrix (row-major) from a rotation about x (tiltX), then y (tiltY), then z (spin), in degrees
function rotation(tiltX = 0, tiltY = 0, spin = 0) {
  const r = d => d * Math.PI / 180, [a, b, c] = [r(tiltX), r(tiltY), r(spin)];
  const X = [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
  const Y = [Math.cos(b), 0, Math.sin(b), 0, 1, 0, -Math.sin(b), 0, Math.cos(b)];
  const Z = [Math.cos(c), -Math.sin(c), 0, Math.sin(c), Math.cos(c), 0, 0, 0, 1];
  const mul = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return o; };
  return mul(Y, mul(X, Z));
}
// a pose that puts the plate's centre on the photo's pixel (u, v), dist mm from the camera
function poseAt(L, u, v, dist, R) {
  const [x, y] = undistort(L, (u - L.cx) / L.f, (v - L.cy) / L.f), n = Math.hypot(x, y, 1);
  const c = [x / n * dist, y / n * dist, 1 / n * dist], m = [PLATE.w / 2, PLATE.h / 2];
  return { R, t: [0, 1, 2].map(i => c[i] - (R[i * 3] * m[0] + R[i * 3 + 1] * m[1])) };
}
// where the lens puts a point of the plate (mm) in the photo (px)
function project(L, pose, X, Y) {
  const { R, t } = pose, P = [0, 1, 2].map(i => R[i * 3] * X + R[i * 3 + 1] * Y + t[i]);
  const [x, y] = distort(L, P[0] / P[2], P[1] / P[2]);
  return [x * L.f + L.cx, y * L.f + L.cy];
}
function holes() {
  const o = [];
  for (let j = 0; j < PLATE.rows; j++) for (let i = 0; i < PLATE.cols; i++) o.push({ x: PLATE.edge + i * PLATE.pitch, y: PLATE.edge + j * PLATE.pitch, d: i || j ? PLATE.hole : PLATE.mark });
  return o;
}
// grey photo (Uint8Array, w × h): plate dark, holes and panel bright. rgba: also return RGBA.
function render(L, pose, w, h, { rgba = false } = {}) {
  const { R, t } = pose, nrm = [R[2], R[5], R[8]], nt = nrm[0] * t[0] + nrm[1] * t[1] + nrm[2] * t[2], hs = holes();
  const g = new Uint8Array(w * h);
  const dark = (u, v) => {
    const [x, y] = undistort(L, (u - L.cx) / L.f, (v - L.cy) / L.f), s = nt / (nrm[0] * x + nrm[1] * y + nrm[2]);
    const P = [s * x - t[0], s * y - t[1], s - t[2]], X = R[0] * P[0] + R[3] * P[1] + R[6] * P[2], Y = R[1] * P[0] + R[4] * P[1] + R[7] * P[2];
    if (X < 0 || Y < 0 || X > PLATE.w || Y > PLATE.h) return false;
    for (const o of hs) if ((X - o.x) ** 2 + (Y - o.y) ** 2 < (o.d / 2) ** 2) return false;
    return true;
  };
  // only trace pixels near the plate; the rest is panel
  const box = [[0, 0], [PLATE.w, 0], [PLATE.w, PLATE.h], [0, PLATE.h]].map(([X, Y]) => project(L, pose, X, Y));
  const x0 = Math.max(0, Math.floor(Math.min(...box.map(p => p[0])) - 4)), x1 = Math.min(w, Math.ceil(Math.max(...box.map(p => p[0])) + 4));
  const y0 = Math.max(0, Math.floor(Math.min(...box.map(p => p[1])) - 4)), y1 = Math.min(h, Math.ceil(Math.max(...box.map(p => p[1])) + 4));
  g.fill(235);
  for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) {
    let s = 0;
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) s += dark(u + a, v + b) ? 20 : 235;
    g[v * w + u] = s / 4;
  }
  if (!rgba) return g;
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = g[i]; d[i * 4 + 3] = 255; }
  return d;
}
// the guided shots (same order as LENS_SHOTS) as poses for a camera with photos w × h
function shotPoses(L, w, h, shots) {
  const tiltOf = { '': [0, 0], top: [28, 0], bottom: [-28, 0], left: [0, -28], right: [0, 28] };
  const dist = L.f * PLATE.w / (0.28 * w);// mm: the plate spans about 28 % of the photo's width
  return shots.map((s, i) => {
    const [ax, ay] = tiltOf[s.tilt];
    return poseAt(L, s.x * w, s.y * h, s.close ? dist * 0.65 : dist, rotation(ax, ay, (i * 37) % 30 - 15));
  });
}
module.exports = { PLATE, distort, undistort, rotation, poseAt, project, render, holes, shotPoses };
// several plates in one photo: grey image with each pose drawn (they must not overlap)
function renderMany(L, poses, w, h) {
  const out = new Uint8Array(w * h).fill(235);
  for (const p of poses) { const g = render(L, p, w, h); for (let i = 0; i < g.length; i++) if (g[i] < out[i]) out[i] = g[i]; }
  return out;
}
module.exports.renderMany = renderMany;
