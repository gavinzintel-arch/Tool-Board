'use strict';
// Makes a test photo in the page: a white light panel (550 × 550 mm) seen slightly at an angle
// on a dark table, with dark tools of known size on it. Returns a PNG as a Buffer.
async function makePhoto(page, tools) {
  const url = await page.evaluate(tools => {
    const W = 1600, H = 1200, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = 'rgb(35,35,35)'; x.fillRect(0, 0, W, H);
    // panel corners in the photo (a mild perspective)
    const q = [[260, 110], [1360, 140], [1330, 1110], [230, 1080]];
    x.fillStyle = 'rgb(248,248,248)';
    x.beginPath(); q.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fill();
    // mm on the panel -> photo pixels, by bilinear interpolation of the corners (close enough to
    // the true projection for a mild angle; the tests allow for it)
    const at = (u, v) => { const s = u / 550, t = v / 550; return [0, 1].map(k => (1 - s) * (1 - t) * q[0][k] + s * (1 - t) * q[1][k] + s * t * q[2][k] + (1 - s) * t * q[3][k]); };
    x.fillStyle = 'rgb(15,15,15)';
    for (const t of tools) {
      const a = (t.rot || 0) * Math.PI / 180, c0 = Math.cos(a), s0 = Math.sin(a);
      const pts = [[-t.w / 2, -t.h / 2], [t.w / 2, -t.h / 2], [t.w / 2, t.h / 2], [-t.w / 2, t.h / 2]].map(([u, v]) => at(t.x + u * c0 - v * s0, t.y + u * s0 + v * c0));
      x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fill();
    }
    return c.toDataURL('image/png');
  }, tools);
  return Buffer.from(url.split(',')[1], 'base64');
}
module.exports = { makePhoto };
