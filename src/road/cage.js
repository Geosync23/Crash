/* The cage: a few dozen mass points and links that carry a vehicle's shape. No three.js.

     lattice(stations)     stations from the front backwards, each { x, lv:[[y, halfWidth, dx?], ...], cut? }: levels from
                           the floor up, dx leans a level forward or back, `cut` lists levels with no cell behind them
       -> { p, m, links, stiff, cells }   cells: 8 point numbers each, bit 0 = rear, bit 1 = upper, bit 2 = right side
     weigh(cage, mass, cg) spreads the mass so that sum and centre are exact; every point stays positive
     bind(cage, x, y, z)   -> { i:[8], w:[8] } weights that reproduce the point and follow the cage smoothly
     carry(points, b, out) the place of a bound point for the present cage points (any Float32Array of 3 n)
     nearest(cage, c, n)   the n closest cage points
   Weights add up to 1 and are exact at rest, so a rigid move of the cage is a rigid move of everything bound to it. */

export function lattice(st, o = {}) {
  const P = [], id = [], cells = [];
  st.forEach((s, i) => {
    id[i] = s.lv.map(l => {
      const n = P.length / 3;
      for (const g of [-1, 1]) P.push(s.x + (l[2] || 0), l[0], g * l[1]);
      return n;
    });
  });
  for (let i = 0; i + 1 < st.length; i++) {
    for (let k = 0; k + 1 < Math.min(id[i].length, id[i + 1].length); k++) {
      if (st[i].cut && st[i].cut.includes(k)) continue;
      const a = id[i], b = id[i + 1];
      cells.push(a[k], b[k], a[k + 1], b[k + 1], a[k] + 1, b[k] + 1, a[k + 1] + 1, b[k + 1] + 1);
    }
  }
  const p = new Float32Array(P), n = p.length / 3, links = [], stiff = [], have = new Set();
  const front = Math.max(...st.map(s => s.x)), rear = Math.min(...st.map(s => s.x)), soft = o.soft ?? .16;
  for (let c = 0; c < cells.length; c += 8) for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
    const A = cells[c + a], B = cells[c + b], key = Math.min(A, B) * 256 + Math.max(A, B);
    if (have.has(key)) continue;
    have.add(key);
    const x = (p[A * 3] + p[B * 3]) / 2, f = (front - x) / (front - rear), d = a ^ b;
    const bits = (d & 1) + (d >> 1 & 1) + (d >> 2 & 1);
    let k = f < soft ? .3 : f > 1 - soft * .8 ? .4 : 1.6;
    if (o.frame && a < 8 && !(a & 2) && !(b & 2)) k = Math.max(k, o.frame);
    links.push(A, B); stiff.push(k * (bits === 1 ? 1 : bits === 2 ? .6 : .4) * (o.stiff || 1));
  }
  return { p, m: new Float32Array(n), links: new Uint16Array(links), stiff: new Float32Array(stiff), cells: new Uint8Array(cells) };
}

/* exponential weights: base share times exp(b x + c y), solved so the first moments come out right */
export function weigh(C, mass, cg, share) {
  const n = C.m.length, { p } = C, w = new Float64Array(n);
  let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 3]); x1 = Math.max(x1, p[i * 3]); y0 = Math.min(y0, p[i * 3 + 1]); y1 = Math.max(y1, p[i * 3 + 1]); }
  const tx = Math.max(x0 + (x1 - x0) * .2, Math.min(x1 - (x1 - x0) * .2, cg[0])), ty = Math.max(y0 + (y1 - y0) * .1, Math.min(y1 - (y1 - y0) * .15, cg[1]));
  let b = 0, c = 0, S = 1;
  for (let it = 0; it < 60; it++) {
    let mx = 0, my = 0, xx = 0, xy = 0, yy = 0; S = 0;
    for (let i = 0; i < n; i++) {
      const x = p[i * 3] - tx, y = p[i * 3 + 1] - ty;
      w[i] = (share ? share(p[i * 3], p[i * 3 + 1]) : 1) * Math.exp(b * x + c * y);
      S += w[i]; mx += w[i] * x; my += w[i] * y; xx += w[i] * x * x; xy += w[i] * x * y; yy += w[i] * y * y;
    }
    mx /= S; my /= S; xx = xx / S - mx * mx; xy = xy / S - mx * my; yy = yy / S - my * my;
    if (Math.abs(mx) + Math.abs(my) < 1e-7) break;
    const D = xx * yy - xy * xy || 1e-9, db = -(yy * mx - xy * my) / D, dc = -(xx * my - xy * mx) / D, k = Math.min(1, 1.5 / (Math.abs(db) + Math.abs(dc) + 1e-9));
    b += db * k; c += dc * k;
  }
  for (let i = 0; i < n; i++) C.m[i] = w[i] / S * mass;
  return [tx, ty, 0];
}

const sides = new WeakMap();
function sideCells(C) { // the cells seen from the side: both flanks share the same x and y
  let L = sides.get(C); if (L) return L;
  L = []; const { p, cells } = C;
  for (let c = 0; c < cells.length; c += 8) {
    const q = [];
    for (let k = 0; k < 4; k++) q.push(p[cells[c + k] * 3], p[cells[c + k] * 3 + 1]);
    L.push(q);
  }
  sides.set(C, L); return L;
}

/* finds the cell and the place in it: out = [s, t, u] (rear, up, right), each 0..1 inside */
const LIM = 12;
export function locate(C, x, y, z, out) {
  const L = sideCells(C), { p, cells } = C; let best = 1e9, bc = 0, bs = 0, bt = 0;
  for (let c = 0; c < L.length; c++) {
    const q = L[c]; let s = .5, t = .5;
    let miss = 0;
    for (let it = 0; it < 9; it++) {
      const ex = q[0] + (q[2] - q[0]) * s, ey = q[1] + (q[3] - q[1]) * s, fx = q[4] + (q[6] - q[4]) * s, fy = q[5] + (q[7] - q[5]) * s;
      const rx = ex + (fx - ex) * t - x, ry = ey + (fy - ey) * t - y;
      const ax = (q[2] - q[0]) * (1 - t) + (q[6] - q[4]) * t, ay = (q[3] - q[1]) * (1 - t) + (q[7] - q[5]) * t, bx = fx - ex, by = fy - ey;
      const D = ax * by - ay * bx || 1e-9;
      s -= (rx * by - ry * bx) / D; t -= (ax * ry - ay * rx) / D;
      s = s < -LIM ? -LIM : s > 1 + LIM ? 1 + LIM : s; t = t < -LIM ? -LIM : t > 1 + LIM ? 1 + LIM : t;
      miss = rx * rx + ry * ry;
      if (miss < 1e-12) break;
    }
    const o = Math.max(-s, s - 1, 0) + Math.max(-t, t - 1, 0) + (miss > 1e-7 ? 50 : 0);
    if (o < best - 1e-6) { best = o; bc = c; bs = s; bt = t; if (o === 0) break; }
  }
  const k = bc * 8, W = (a, b) => (a ? bs : 1 - bs) * (b ? bt : 1 - bt);
  let zl = 0, zr = 0;
  for (let j = 0; j < 4; j++) { const w = W(j & 1, j >> 1); zl += w * p[cells[k + j] * 3 + 2]; zr += w * p[cells[k + j + 4] * 3 + 2]; }
  if (zr < .05) { zr = .05; zl = -.05; }
  out[0] = bs; out[1] = bt; out[2] = (z - zl) / (zr - zl); return bc;
}
const T = [0, 0, 0];
export function bind(C, x, y, z) {
  const c = locate(C, x, y, z, T) * 8, i = [], w = [];
  for (let k = 0; k < 8; k++) { i.push(C.cells[c + k]); w.push((k & 1 ? T[0] : 1 - T[0]) * (k & 2 ? T[1] : 1 - T[1]) * (k & 4 ? T[2] : 1 - T[2])); }
  return { i, w };
}
export function carry(P, b, out = [0, 0, 0]) {
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < 8; k++) { const o = b.i[k] * 3, w = b.w[k]; x += P[o] * w; y += P[o + 1] * w; z += P[o + 2] * w; }
  out[0] = x; out[1] = y; out[2] = z; return out;
}
export function nearest(C, c, n) {
  const d = [];
  for (let i = 0; i < C.m.length; i++) d.push([(C.p[i * 3] - c[0]) ** 2 + (C.p[i * 3 + 1] - c[1]) ** 2 + (C.p[i * 3 + 2] - c[2]) ** 2, i]);
  d.sort((a, b) => a[0] - b[0]); return d.slice(0, n).map(e => e[1]);
}
/* four near points that do not lie in one plane, so they give a turning frame */
export function four(C, c) {
  const L = nearest(C, c, 10), P = i => [C.p[i * 3], C.p[i * 3 + 1], C.p[i * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(...a);
  const A = P(L[0]), o = [L[0], L[1]], e = sub(P(L[1]), A); let n = null;
  for (const i of L.slice(2)) {
    const f = sub(P(i), A), q = x(e, f);
    if (o.length === 2) { if (len(q) > .12 * len(e) * len(f)) { o.push(i); n = q; } }
    else if (Math.abs(n[0] * f[0] + n[1] * f[1] + n[2] * f[2]) > .1 * len(n) * len(f)) { o.push(i); break; }
  }
  for (const i of L) if (o.length < 4 && !o.includes(i)) o.push(i);
  return o;
}
