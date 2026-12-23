'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../helpers/load');
const lp = require('../helpers/lensphoto');

const { api: c } = load({
  names: ['lensDistort', 'lensUndistort', 'lensDstPx', 'lensSrcPx', 'lensFor', 'undistortRGBA', 'lensMaxShift', 'calibrateLens', 'lensVerdict',
    'estFocal', 'plateTilt', 'calibrateLensPlates', 'findPlates', 'checkPlates', 'LENS_PLATE_SPOTS', 'platesSVG', 'rvOf', 'rvRotate', 'LENS_SHOTS', 'checkShot', 'shotSVG', 'findPlate', 'fitHomography', 'hApply', 'greyOf', 'PLATE'],
});

// a phone-like lens with clear barrel distortion and a slightly off-centre principal point
const W = 960, H = 720;
const CAM = { f: 780, cx: 490, cy: 350, k1: -0.18, k2: 0.06, p1: 0.001, p2: -0.0008 };

// how differently two lens models straighten the frame, in px. Corrected photos may differ by a
// homography (a different focal length or centre only changes the plate's homography), so that is fitted out.
function fieldError(A, B, w = W, h = H) {
  const a = [], b = [];
  for (let v = 0; v <= h; v += h / 8) for (let u = 0; u <= w; u += w / 8) { a.push(c.lensDstPx(A, u, v)); b.push(c.lensDstPx(B, u, v)); }
  const G = c.fitHomography(a, b);
  return Math.max(...a.map((p, i) => { const q = c.hApply(G, p[0], p[1]); return Math.hypot(q[0] - b[i][0], q[1] - b[i][1]); }));
}
// hole centres of a plate pose, as the calibration takes them
function viewOf(pose, noise = 0, seed = 1) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const obj = lp.holes().map(o => [o.x, o.y]);
  return { obj, img: obj.map(([X, Y]) => { const p = lp.project(CAM, pose, X, Y); return [p[0] + rnd() * noise * 2, p[1] + rnd() * noise * 2]; }) };
}

test('distorting and undistorting a point are inverses', () => {
  for (const [x, y] of [[0, 0], [0.3, -0.2], [-0.55, 0.42], [0.6, 0.45]]) {
    const [xd, yd] = c.lensDistort(CAM, x, y), [u, v] = c.lensUndistort(CAM, xd, yd);
    assert.ok(Math.hypot(u - x, v - y) < 1e-9, `${x},${y} -> ${u},${v}`);
    const [pu, pv] = c.lensSrcPx(CAM, ...c.lensDstPx(CAM, x * 500 + 480, y * 500 + 360));
    assert.ok(Math.hypot(pu - (x * 500 + 480), pv - (y * 500 + 360)) < 1e-6);
  }
});

test('rotation vectors survive a round trip, half turns included', () => {
  for (const r of [[0, 0, 0], [0.1, -0.2, 0.3], [0, 0, Math.PI], [Math.PI * 0.7, 0.2, -0.4]]) {
    const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => c.rvRotate(r, e));
    const M = [R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]], back = c.rvOf(M);
    for (const p of [[1, 2, 3], [-4, 0.5, 2]]) {
      const a = c.rvRotate(r, p), b = c.rvRotate(back, p);
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9, `${r} vs ${back}`);
    }
  }
});

test('a profile is scaled to smaller photos, turned for portrait photos, and refused for other shapes', () => {
  const prof = { w: 4000, h: 3000, f: 3200, cx: 2010, cy: 1490, k1: -0.12, k2: 0.03, p1: 0.0007, p2: -0.0004 };
  const half = c.lensFor(prof, 2000, 1500);
  assert.equal(half.f, 1600); assert.equal(half.cx, 1005); assert.equal(half.cy, 745); assert.equal(half.turned, false);
  // portrait: the same sensor turned a quarter clockwise. A point turned with the photo must land on the
  // turned position of where the landscape profile puts it.
  const port = c.lensFor(prof, 3000, 4000);
  assert.equal(port.turned, true);
  for (const [u, v] of [[100, 200], [3900, 2900], [2500, 700]]) {
    const [a, b] = c.lensDstPx(prof, u, v), [pu, pv] = c.lensDstPx(port, 3000 - v, u);
    assert.ok(Math.hypot(pu - (3000 - b), pv - a) < 1e-6, `${pu},${pv} vs ${3000 - b},${a}`);
  }
  assert.equal(c.lensFor(prof, 1920, 1080), null);
  assert.equal(c.lensFor(null, 1920, 1080), null);
});

test('the fit recovers a known lens from hole centres with 0.1 px of noise', () => {
  const poses = lp.shotPoses(CAM, W, H, c.LENS_SHOTS), views = poses.map((p, i) => viewOf(p, 0.1, i + 1));
  const r = c.calibrateLens(views, W, H);
  assert.ok(r.rms < 0.1, `rms ${r.rms}`);
  assert.ok(Math.abs(r.cam.f - CAM.f) < 8, `f ${r.cam.f}`);
  assert.ok(Math.abs(r.cam.k1 - CAM.k1) < 0.02, `k1 ${r.cam.k1}`);
  const e = fieldError(r.cam, CAM);
  assert.ok(e < 0.3, `the fitted lens straightens the frame ${e.toFixed(3)} px differently from the true one`);
  assert.equal(r.per.length, views.length);
  // the tilted shots come out tilted, the flat ones flat
  c.LENS_SHOTS.forEach((s, i) => { if (s.tilt) assert.ok(r.tilts[i] > 20, `${s.id} ${r.tilts[i]}`); else assert.ok(r.tilts[i] < 3, `${s.id} ${r.tilts[i]}`); });
});

test('the fit needs at least three photos', () => {
  const v = viewOf(lp.poseAt(CAM, 480, 360, 400, lp.rotation(0, 0, 0)));
  assert.throws(() => c.calibrateLens([v, v], W, H), /at least 3/);
});

test('focal length guess from tilted homographies is close', () => {
  const poses = lp.shotPoses({ ...CAM, k1: 0, k2: 0, p1: 0, p2: 0, cx: W / 2, cy: H / 2 }, W, H, c.LENS_SHOTS);
  const Hs = poses.map(p => { const v = lp.holes().map(o => [o.x, o.y]); return c.fitHomography(v, v.map(([X, Y]) => lp.project({ ...CAM, k1: 0, k2: 0, p1: 0, p2: 0, cx: W / 2, cy: H / 2 }, p, X, Y))); });
  const f = c.estFocal(Hs, W, H);
  assert.ok(Math.abs(f - CAM.f) < 1, `f ${f}`);
});

// ---------- whole photos ----------
// the twelve guided shots, photographed through the distorted lens (rendered once, ~4 s)
const shots = lp.shotPoses(CAM, W, H, c.LENS_SHOTS).map(pose => ({ pose, g: lp.render(CAM, pose, W, H) }));

test('every guided shot taken as drawn passes its check', () => {
  c.LENS_SHOTS.forEach((s, i) => {
    const found = c.findPlate(shots[i].g, W, H, 5), chk = c.checkShot(s, found, W, H);
    assert.equal(found && found.n, 35, s.id);
    assert.equal(chk.state, 'pass', `${s.id}: ${chk.notes.join(' ')}`);
  });
});

test('calibrating from distorted photos recovers the lens to well under a pixel', () => {
  const views = shots.map(s => c.findPlate(s.g, W, H, 5)).map(f => ({ obj: f.obj, img: f.holes }));
  const r = c.calibrateLens(views, W, H);
  assert.ok(r.rms < 0.25, `rms ${r.rms}`);
  const e = fieldError(r.cam, CAM);
  assert.ok(e < 0.6, `field error ${e.toFixed(3)} px`);
  assert.ok(c.lensVerdict(r.rms, W).ok);
  // the edges of this lens move by many pixels, so the correction matters
  assert.ok(c.lensMaxShift(r.cam, W, H) > 20);
});

test('a wrong shot gets told what to fix, and a photo without the plate fails', () => {
  const S = Object.fromEntries(c.LENS_SHOTS.map((s, i) => [s.id, i])), F = i => c.findPlate(shots[i].g, W, H, 5);
  // the centred flat photo offered as the top-left corner shot
  let chk = c.checkShot(c.LENS_SHOTS[S.tl], F(S.c), W, H);
  assert.equal(chk.state, 'warn');
  assert.ok(chk.notes.some(n => /further left/.test(n)) && chk.notes.some(n => /further up/.test(n)), chk.notes.join(' '));
  // a flat photo offered as a tilted shot, and a tilted one as a flat shot
  chk = c.checkShot(c.LENS_SHOTS[S.ct], F(S.c), W, H);
  assert.ok(chk.notes.some(n => /Tilt the plate more/.test(n)), chk.notes.join(' '));
  chk = c.checkShot(c.LENS_SHOTS[S.c], F(S.ct), W, H);
  assert.ok(chk.notes.some(n => /Lay the plate flat/.test(n)), chk.notes.join(' '));
  // the normal shot offered as the close-up
  chk = c.checkShot(c.LENS_SHOTS[S.cc], F(S.c), W, H);
  assert.ok(chk.notes.some(n => /closer/.test(n)), chk.notes.join(' '));
  assert.equal(c.checkShot(c.LENS_SHOTS[0], null, W, H).state, 'fail');
});

test('taking out the lens distortion first makes the plate fit a straight grid', () => {
  // the plate in a corner of the frame, where the lens bends it most
  const pose = lp.poseAt(CAM, 0.2 * W, 0.22 * H, CAM.f * 140 / (0.28 * W), lp.rotation(0, 0, 5));
  const rgba = lp.render(CAM, pose, W, H, { rgba: true });
  const before = c.findPlate(c.greyOf(rgba, W, H), W, H, 5);
  const fixed = c.undistortRGBA(rgba, W, H, CAM), after = c.findPlate(c.greyOf(fixed, W, H), W, H);
  assert.ok(before && after, 'plate found both times');
  assert.ok(before.err > 0.15, `before ${before.err}`);
  assert.ok(after.err < before.err / 4, `fit error ${before.err.toFixed(3)} mm before, ${after.err.toFixed(3)} mm after`);
  // after correction, the holes sit where an ideal pinhole camera puts them
  for (let k = 0; k < after.obj.length; k++) {
    const [X, Y] = after.obj[k], P = [0, 1, 2].map(i => pose.R[i * 3] * X + pose.R[i * 3 + 1] * Y + pose.t[i]);
    const u = CAM.f * P[0] / P[2] + CAM.cx, v = CAM.f * P[1] / P[2] + CAM.cy;
    assert.ok(Math.hypot(after.holes[k][0] - u, after.holes[k][1] - v) < 0.35, `hole ${k}`);
  }
});

test('each shot has a diagram', () => {
  assert.equal(c.LENS_SHOTS.length, 12);
  assert.equal(new Set(c.LENS_SHOTS.map(s => s.id)).size, 12);
  for (const s of c.LENS_SHOTS) {
    const svg = c.shotSVG(s);
    assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    assert.equal((svg.match(/<circle /g) || []).length, 35);
    assert.ok(!/NaN|undefined/.test(svg), s.id);
  }
});

test('the shot diagrams in docs/ are the ones the app draws', () => {
  const fs = require('fs'), path = require('path');
  for (const s of c.LENS_SHOTS) {
    const file = path.join(__dirname, '..', '..', 'docs', 'lens-shots', `${s.id}.svg`);
    assert.equal(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), c.shotSVG(s) + '\n', `regenerate with node docs/make-shot-diagrams.js (${s.id})`);
  }
});

// ---------- quick mode: several plates in one photo ----------
// plates lying on one panel, seen by a camera a little off square, centred on the spots given (shares of the frame)
function panelPoses(L, spots, w = W, h = H) {
  const R = lp.rotation(4, -3, 0), n = [R[2], R[5], R[8]], dist = L.f * 140 / (0.24 * w), c0 = lp.poseAt(L, w / 2, h / 2, dist, R).t;
  const p0 = [0, 1, 2].map(i => c0[i] + R[i * 3] * 70 + R[i * 3 + 1] * 50), np = n[0] * p0[0] + n[1] * p0[1] + n[2] * p0[2];
  return spots.map(sp => {
    const [x, y] = lp.undistort(L, (sp.x * w - L.cx) / L.f, (sp.y * h - L.cy) / L.f), s = np / (n[0] * x + n[1] * y + n[2]);
    return { R, t: [0, 1, 2].map(i => [x, y, 1][i] * s - (R[i * 3] * 70 + R[i * 3 + 1] * 50)) };
  });
}
const LENS = { ...CAM, p1: 0, p2: 0 };

test('a fit whose photos never reach the frame\'s corners is flagged, however small its error', () => {
  const dist = CAM.f * 140 / (0.28 * W), mid = [];
  for (let i = 0; i < 6; i++) mid.push(viewOf(lp.poseAt(CAM, W / 2 + i * 5, H / 2, dist, lp.rotation(25 * Math.cos(i), 25 * Math.sin(i), i * 8)), 0.1, i + 1));
  const r = c.calibrateLens(mid, W, H);
  assert.ok(c.lensVerdict(r.rms, W).ok, `the error alone looks fine: ${r.rms}`);
  assert.equal(r.gaps.length, 4, r.gaps.join());
  const all = c.calibrateLens(lp.shotPoses(CAM, W, H, c.LENS_SHOTS).map((p, i) => viewOf(p, 0.1, i + 1)), W, H);
  assert.equal(all.gaps.length, 0, all.gaps.join());
});

test('quick mode: finds five plates in one photo and recovers the lens from them', () => {
  const g = lp.renderMany(LENS, panelPoses(LENS, c.LENS_PLATE_SPOTS), W, H);
  const found = c.findPlates(g, W, H);
  assert.equal(found.length, 5);
  for (const f of found) assert.equal(f.n, 35);
  const chk = c.checkPlates(found, W, H);
  assert.equal(chk.state, 'pass', chk.notes.join(' '));
  const r = c.calibrateLensPlates(found.map(f => ({ obj: f.obj, img: f.holes })), W, H);
  assert.equal(r.mode, 'plates');
  assert.ok(r.rms < 0.25, `rms ${r.rms}`);
  // the focal length is only a typical value, but the photo is straightened the same: the difference is a homography
  const e = fieldError(r.cam, LENS);
  assert.ok(e < 0.6, `field error ${e.toFixed(3)} px`);
});

test('quick mode: a missing corner plate is pointed out, and too few plates fail', () => {
  const g = lp.renderMany(LENS, panelPoses(LENS, c.LENS_PLATE_SPOTS.filter(s => s.id !== 'br')), W, H);
  const found = c.findPlates(g, W, H);
  assert.equal(found.length, 4);
  const chk = c.checkPlates(found, W, H);
  assert.equal(chk.state, 'warn');
  assert.ok(chk.notes.some(n => /bottom-right corner/.test(n)), chk.notes.join(' '));
  assert.equal(c.checkPlates(found.slice(0, 2), W, H).state, 'fail');
  assert.equal(c.checkPlates([], W, H).state, 'fail');
  assert.ok(/<svg /.test(c.platesSVG()) && (c.platesSVG().match(/<circle /g) || []).length === 5 * 35);
});

test('quick-mode diagram in docs/ is the one the app draws', () => {
  const fs = require('fs'), path = require('path');
  // a Windows checkout may turn line ends into CRLF
  assert.equal(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'lens-shots', 'plates.svg'), 'utf8').replace(/\r\n/g, '\n'), c.platesSVG() + '\n');
});
