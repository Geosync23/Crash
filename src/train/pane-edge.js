/* Window outlines of the railway cars, sharp at any size of the paint. While a car's relief picture is being painted this listens in: every
   spot of glass or open doorway is remembered as an outline, and so is everything painted over it afterwards (bars, wipers, frames). At the
   end the alpha channel of the picture gets the distance from each dot to the nearest edge, in metres, as jet/craft/glass.js does for aircraft;
   the skin cuts where that distance changes sign, so no painter has to list the windows a second time.

     const e = listen(ctx, open)     open(style) -> true if this colour is glass or a hole
     e.scale(mx, my, box)            metres for each dot across and down, and the part of the picture [x0, y0, x1, y1] painted next
     e.done()                        writes the alpha channel: 1 no opening near, .75 the edge, .5 well inside
   Known shapes: fillRect, and paths of moveTo, lineTo, rect, roundRect, ellipse, arc, quadraticCurveTo, filled or stroked. */
const { min, max, floor, ceil, hypot, cos, sin, PI, sqrt } = Math, REACH = .05, ROUND = 7;

export function listen(c, open) {
  let path = [], mx = 1, my = 1, box = [0, 0, c.canvas.width, c.canvas.height]; const ops = [], T = Object.getPrototypeOf(c);
  const put = (x, y) => { const m = c.getTransform(); return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]; };
  const last = () => path[path.length - 1], start = (...p) => path.push({ P: p, shut: false });
  const oval = (x, y, rx, ry, a, b) => { const n = ceil(4 * ROUND * Math.abs(b - a) / (2 * PI)) + 1; return Array.from({ length: n }, (_, i) => put(x + rx * cos(a + (b - a) * i / (n - 1)), y + ry * sin(a + (b - a) * i / (n - 1)))); };
  const rounded = (x, y, w, h, r) => {
    if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } const q = min(r, w / 2, h / 2), P = [];
    if (!(q > 0)) return [put(x, y), put(x + w, y), put(x + w, y + h), put(x, y + h)];
    [[x + w - q, y + h - q], [x + q, y + h - q], [x + q, y + q], [x + w - q, y + q]].forEach(([a, b], k) => P.push(...oval(a, b, q, q, k * PI / 2, (k + 1) * PI / 2))); return P;
  };
  const note = (list, style, wide) => {
    const hole = open(style); if (!hole && !ops.length) return;
    for (const { P, shut } of list) { if (P.length < 2) continue; const m = c.getTransform(), w = wide ? c.lineWidth * sqrt(Math.abs(m.a * m.d - m.b * m.c)) * sqrt(mx * my) / 2 : 0; ops.push({ P: P.slice(), shut: shut || !wide, hole, w, wide, mx, my, box }); }
  };
  const over = (name, f) => { c[name] = function (...a) { f(...a); return T[name].apply(c, a); }; };
  over('beginPath', () => { path = []; });
  over('moveTo', (x, y) => start(put(x, y)));
  over('lineTo', (x, y) => { if (!path.length) start(); last().P.push(put(x, y)); });
  over('closePath', () => { if (path.length) last().shut = true; });
  over('quadraticCurveTo', (a, b, x, y) => { const p = last().P, s = p[p.length - 1], q = put(a, b), e = put(x, y); for (let i = 1; i <= ROUND; i++) { const t = i / ROUND, u = 1 - t; p.push([0, 1].map(k => u * u * s[k] + 2 * u * t * q[k] + t * t * e[k])); } });
  over('rect', (x, y, w, h) => path.push({ P: rounded(x, y, w, h, 0), shut: true }));
  over('roundRect', (x, y, w, h, r) => path.push({ P: rounded(x, y, w, h, typeof r === 'number' ? r : r?.[0] || 0), shut: true }));
  over('ellipse', (x, y, rx, ry, turn, a, b) => path.push({ P: oval(x, y, rx, ry, a, b), shut: Math.abs(b - a) > 6.28 }));
  over('arc', (x, y, r, a, b) => path.push({ P: oval(x, y, r, r, a, b), shut: Math.abs(b - a) > 6.28 }));
  over('fill', () => note(path, c.fillStyle, false));
  over('stroke', () => note(path, c.strokeStyle, true));
  over('fillRect', (x, y, w, h) => note([{ P: rounded(x, y, w, h, 0), shut: true }], c.fillStyle, false));
  over('strokeRect', (x, y, w, h) => note([{ P: rounded(x, y, w, h, 0), shut: true }], c.strokeStyle, true));

  return {
    ops,
    scale(a, b, area) { mx = a; my = b; box = area || [0, 0, c.canvas.width, c.canvas.height]; },
    done() {
      for (const k of ['beginPath', 'moveTo', 'lineTo', 'closePath', 'quadraticCurveTo', 'rect', 'roundRect', 'ellipse', 'arc', 'fill', 'stroke', 'fillRect', 'strokeRect']) delete c[k];
      const W = c.canvas.width, H = c.canvas.height, F = new Float32Array(W * H).fill(REACH), holes = []; if (!ops.some(o => o.hole)) return;
      for (const o of ops) {
        const X = o.P.map(p => p[0]), Y = o.P.map(p => p[1]), g = REACH + o.w, x0 = max(0, ceil(o.box[0]), floor(min(...X) - g / o.mx - 1)), x1 = min(W, floor(o.box[2]), ceil(max(...X) + g / o.mx + 1)), y0 = max(0, ceil(o.box[1]), floor(min(...Y) - g / o.my - 1)), y1 = min(H, floor(o.box[3]), ceil(max(...Y) + g / o.my + 1));
        if (x0 >= x1 || y0 >= y1) continue;
        if (o.hole) { holes.push([x0, x1, y0, y1]); carve(F, W, o, x0, x1, y0, y1); }
        else for (const h of holes.slice()) { const a = max(x0, h[0]), b = min(x1, h[1]), d = max(y0, h[2]), e = min(y1, h[3]); if (a < b && d < e) carve(F, W, o, a, b, d, e); }
      }
      const I = c.getImageData(0, 0, W, H), D = I.data; for (let i = 0; i < F.length; i++) if (F[i] < REACH) D[i * 4 + 3] = Math.round(255 * (.75 + .25 * max(-1, F[i] / REACH)));
      c.putImageData(I, 0, 0);
    },
  };
}

/* a hole takes away (the smaller distance counts), paint on top of it fills up again */
function carve(F, W, o, x0, x1, y0, y1) {
  const { P, hole, w, wide, shut, mx, my } = o, n = P.length, E = [];
  for (let i = shut ? 0 : 1, j = shut ? n - 1 : 0; i < n; j = i++) { const ax = P[j][0] * mx, ay = P[j][1] * my, ex = P[i][0] * mx - ax, ey = P[i][1] * my - ay, l = ex * ex + ey * ey; if (l > 1e-12) E.push(ax, ay, ex, ey, l); }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = y * W + x; if (hole ? F[k] <= -REACH : F[k] >= REACH) continue;
    const px = (x + .5) * mx, py = (y + .5) * my; let m = 1e9, inside = false;
    for (let i = 0; i < E.length; i += 5) {
      const ex = E[i + 2], ey = E[i + 3], qx = px - E[i], qy = py - E[i + 1], t = max(0, min(1, (qx * ex + qy * ey) / E[i + 4])), u = qx - ex * t, v = qy - ey * t; m = min(m, u * u + v * v);
      if (qy < 0 !== qy - ey < 0 && qx < ex * qy / ey) inside = !inside;
    }
    const s = wide ? sqrt(m) - w : inside ? -sqrt(m) : sqrt(m); F[k] = hole ? min(F[k], s) : max(F[k], -s);
  }
}
