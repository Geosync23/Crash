/* The outline of the windows, sharp at any size of the paint. Instead of asking the painted picture where glass is (a cabin window of the airliner is
   ten dots wide on a phone), the relief picture carries in its alpha channel how far each dot is from the nearest edge of a pane, in metres.
   Distances can be read between the dots without steps; the skin (skin.js) cuts where they change sign.

     etch(ctx, panes)      ctx: the relief picture, finished; panes: [{ P, mx, my, inset, clip }]
                             P      corners in dots
                             mx,my  metres for each dot across and down
                             inset  dots the frame covers of the glass (0)
                             clip   [top, bottom] of the strip of the picture it belongs to, or nothing
     oval(x, y, w, h, r)   corners of a rounded window round x, y;  soft(P, r): corners cut round, both in dots
   In the picture: 1 no glass near, .75 the edge, .5 well inside the glass. */
const { min, max, hypot, floor, ceil, cos, sin, PI } = Math, REACH = .05; /* metres on each side of the edge */
export function oval(x, y, w, h, r, n = 9) {
  r = min(r, w / 2, h / 2); const P = []; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const q = (a + i / n) * PI / 2; P.push([x + sx * (w / 2 - r) + cos(q) * r, y + sy * (h / 2 - r) + sin(q) * r]); } return P;
}
export function soft(P, r, n = 6) {
  const cut = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, k = min(.5, r / l); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }, out = [];
  P.forEach((p, i) => { const a = cut(p, P[(i + P.length - 1) % P.length]), b = cut(p, P[(i + 1) % P.length]); for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([0, 1].map(e => u * u * a[e] + 2 * u * t * p[e] + t * t * b[e])); } }); return out;
}
export function etch(c, panes) {
  const W = c.canvas.width, H = c.canvas.height, B = []; let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (const { P, mx, my, clip } of panes) { const X = P.map(p => p[0]), Y = P.map(p => p[1]), gx = REACH / mx + 1, gy = REACH / my + 1, b = [max(0, floor(min(...X) - gx)), min(W, ceil(max(...X) + gx)), max(clip ? ceil(clip[0]) : 0, floor(min(...Y) - gy)), min(clip ? floor(clip[1]) : H, ceil(max(...Y) + gy))]; B.push(b); if (b[0] >= b[1] || b[2] >= b[3]) continue; x0 = min(x0, b[0]); x1 = max(x1, b[1]); y0 = min(y0, b[2]); y1 = max(y1, b[3]); }
  if (x0 >= x1) return; const w = x1 - x0, I = c.getImageData(x0, y0, w, y1 - y0), D = I.data;
  panes.forEach(({ P, mx, my, inset = 0 }, k) => {
    const [a, b, d, e] = B[k], n = P.length, off = inset * (mx + my) / 2;
    for (let y = d; y < e; y++) for (let x = a; x < b; x++) {
      /* the centre of a dot is half a dot in */ const px = x + .5, py = y + .5; let m = 1e9, ins = false; for (let i = 0, j = n - 1; i < n; j = i++) { const A = P[i], C = P[j], ex = (C[0] - A[0]) * mx, ey = (C[1] - A[1]) * my, qx = (px - A[0]) * mx, qy = (py - A[1]) * my, t = max(0, min(1, (qx * ex + qy * ey) / (ex * ex + ey * ey || 1))), u = qx - ex * t, v = qy - ey * t; m = min(m, u * u + v * v); if (A[1] > py !== C[1] > py && px < (C[0] - A[0]) * (py - A[1]) / (C[1] - A[1]) + A[0]) ins = !ins; }
      const s = (ins ? -1 : 1) * Math.sqrt(m) + off, q = Math.round(255 * (.75 + .25 * max(-1, min(1, s / REACH)))), o = ((y - y0) * w + x - x0) * 4 + 3; if (q < D[o]) D[o] = q;
    }
  });
  c.putImageData(I, x0, y0);
}
