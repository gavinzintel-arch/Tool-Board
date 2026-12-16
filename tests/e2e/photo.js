'use strict';
// Makes a test photo in the page: a white light panel (550 × 550 mm) seen slightly at an angle
// on a dark table, with dark tools of known size on it. Returns a PNG as a Buffer.
// Options: plate {x, y, rot} lays the calibration plate there (its top-left corner, in panel mm);
// A tool with shiny (mm) is drawn as a polished one: see below.
// frame (mm) lays a grey frame strip over two edges: see below.
// glow (mm) makes the lit area look that much bigger on every side, as a glowing panel edge does.
async function makePhoto(page, tools, { plate = null, glow = 0, frame = 0 } = {}) {
  const url = await page.evaluate(({ tools, plate, glow, frame }) => {
    const W = 1600, H = 1200, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = 'rgb(35,35,35)'; x.fillRect(0, 0, W, H);
    // panel corners in the photo (a mild perspective), and the projection from panel mm to photo px
    const q = [[260, 110], [1360, 140], [1330, 1110], [230, 1080]], src = [[0, 0], [550, 0], [550, 550], [0, 550]];
    const A = [], b = [];
    for (let i = 0; i < 4; i++) { const [X, Y] = src[i], [u, v] = q[i]; A.push([X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]); b.push(u, v); }
    for (let i = 0; i < 8; i++) { let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < 8; r++) { const f = A[r][i] / A[i][i]; for (let k = i; k < 8; k++) A[r][k] -= f * A[i][k]; b[r] -= f * b[i]; } }
    const h = new Array(8); for (let i = 7; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < 8; k++) s -= A[i][k] * h[k]; h[i] = s / A[i][i]; }
    const at = (X, Y) => { const w = h[6] * X + h[7] * Y + 1; return [(h[0] * X + h[1] * Y + h[2]) / w, (h[3] * X + h[4] * Y + h[5]) / w]; };
    const poly = (pts, fill) => { x.fillStyle = fill; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...at(...p)) : x.moveTo(...at(...p)))); x.closePath(); x.fill(); };
    poly([[-glow, -glow], [550 + glow, -glow], [550 + glow, 550 + glow], [-glow, 550 + glow]], 'rgb(248,248,248)');
    // frame: a grey frame strip over the panel's left and bottom edges, `frame` mm wide at one end and
    // a third of that at the other, as when the corner handles take in part of the panel's frame
    if (frame) { poly([[0, 0], [frame / 3, 0], [frame, 550], [0, 550]], 'rgb(130,130,130)'); poly([[0, 550 - frame], [550, 550 - frame / 3], [550, 550], [0, 550]], 'rgb(130,130,130)'); }
    for (const t of tools) {
      const a = (t.rot || 0) * Math.PI / 180, c0 = Math.cos(a), s0 = Math.sin(a);
      const box = (w, h, fill, dx = 0) => poly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v]) => [t.x + (u + dx) * c0 - v * s0, t.y + (u + dx) * s0 + v * c0]), fill);
      // shiny: a polished tool, w × h overall, whose sides mirror the panel as a grey band `shiny` mm wide,
      // with bright highlight streaks inside the dark core
      if (t.shiny) {
        box(t.w, t.h, 'rgb(180,180,180)'); box(t.w - 2 * t.shiny, t.h - 2 * t.shiny, 'rgb(15,15,15)');
        box(1.5, t.h * 0.6, 'rgb(200,200,200)', -t.w / 4); box(1, t.h * 0.4, 'rgb(170,170,170)', t.w / 5);
      } else box(t.w, t.h, 'rgb(15,15,15)');
    }
    if (plate) { // 140 × 100 mm, holes 5 mm (9 mm at the first) on a 20 mm grid starting 10 mm in
      const a = (plate.rot || 0) * Math.PI / 180, c0 = Math.cos(a), s0 = Math.sin(a), P = ([u, v]) => [plate.x + u * c0 - v * s0, plate.y + u * s0 + v * c0];
      poly([[0, 0], [140, 0], [140, 100], [0, 100]].map(P), 'rgb(20,20,20)');
      for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
        const r = (i || j ? 5 : 9) / 2, cx = 10 + 20 * i, cy = 10 + 20 * j, pts = [];
        for (let k = 0; k < 48; k++) pts.push(P([cx + r * Math.cos(k * Math.PI / 24), cy + r * Math.sin(k * Math.PI / 24)]));
        poly(pts, 'rgb(248,248,248)');
      }
    }
    return c.toDataURL('image/png');
  }, { tools, plate, glow, frame });
  return Buffer.from(url.split(',')[1], 'base64');
}
module.exports = { makePhoto };
