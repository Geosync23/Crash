/* What the looks of the newer trains have in common: how things are fixed to a car, which sheets make up a window, people on their feet,
   curved paintwork. No game state in here.
     light()                       true on a phone or when low quality was asked for (also usable without a browser: false)
     holder(o)                     -> hold(J, c) for Load: ties a thing to three points of the shell near its place, by c.how:
                                      'front' | 'rear'  the car's ends      'side'  the wall beside it, inside     'out'  the nearest sheet, outside
                                      'roof'  the ridge    'floor' | 'under'  the floor                             'node' c.at = [a, b, d], given points
     panes(J, list, y0, y1)        -> windows for Load and effects: list of [x, half width, side or 0 for both, number of splinters]
     noseGlass(J, wall, x, w)      -> the same for a windscreen in an end wall
     shape(k, y, points, colour, relief, both)   a filled outline on the unrolled side; a point with four numbers is the end of a curve
     type(name, [hx, hy, hz], parts)             registers furniture once (src/jet/debris.js)
     bent(prof, w, y0, y1, cy, z0, thick, tint, hole, z)   a panel that follows the side of a body; sideOf(prof): its half width by height
     ring(prof, d, out, in, colour)              a gangway hood round the whole outline, d long
     outside(at)                   the same `at`, but everything placed with it is marked out: true: it stands outside the body, so it is
                                   worth a shadow and is seen from afar; all other items are furniture
     standing(c)                   turns a seated person into a standing one; c.reach: one hand up at a strap or pole             */
import * as THREE from 'three';
import { TYPES, addTypes, box, cyl, pad, pill, glow, col, COL } from '../jet/debris.js';
import { turned } from '../jet/people.js';
import { K } from './body.js';

export { TYPES, box, cyl, pad, pill, glow, col, COL };

export function light() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('q');
    return q === 'low' || q === 'phone' || !!globalThis.matchMedia?.('(pointer:coarse)').matches;
  } catch { return false; }
}

export const type = (name, half, parts) => addTypes({ [name]: [...half, parts] });

/* ---- fixing things to the shell ---- */
const nearest = (J, i, y, z, pick) => {
  const X = J.S.x0; let b = 0, m = 1e9;
  for (let a = 0; a < J.NA; a++) {
    if (pick && !pick(a)) continue;
    const o = J.ring[i][a] * 3, d = Math.hypot(X[o + 1] - y, X[o + 2] - z);
    if (d < m) { m = d; b = a; }
  }
  return b;
};
export function holder(o = {}) {
  return (J, c) => {
    if (c.stand && c.person && !c.person.stood) standing(c);
    if (c.how === 'node') return [c.at, c.watchAt || c.at];
    const { N, XS, NA, NR } = J, [x, y, z] = c.x, h = NA >> 1; let i = 0;
    for (let q = 1; q < NR; q++) if (Math.abs(XS[q] - x) < Math.abs(XS[i] - x)) i = q;
    i = Math.max(1, Math.min(NR - 2, i));
    const j = x > XS[i] ? i - 1 : i + 1; let a;
    if (c.how === 'front' || c.how === 'rear') {
      const e = c.how === 'front' ? 0 : NR - 1, n = c.how === 'front' ? 1 : NR - 2, w = J.walls.find(q => q.i === e);
      a = [N(e, h - 2), N(e, h + 2), N(n, h)];
      return [a, [...a, N(e, h), ...(w ? [w.mid] : [])]];
    }
    if (c.how === 'side' || c.how === 'out') {
      const q = nearest(J, i, y, z, o.pick);
      a = [N(i, q - 1), N(i, q + 1), N(j, q)];
      return [a, [...a, N(i, q), N(j, q - 1), N(j, q + 1)]];
    }
    if (c.how === 'roof') { a = [N(i, 1), N(i, -1), N(j, 0)]; return [a, [...a, N(j, 1), N(j, -1), N(i, 0)]]; }
    a = [N(i, h - 2), N(i, h + 2), N(j, h)];
    return [a, [...a, N(i, h), N(j, h - 1), N(j, h + 1)]];
  };
}

export const outside = at => (t, x, y, z, yaw = 0, how = 'out', o = {}) => at(t, x, y, z, yaw, how, { ...o, out: true });

/* ---- windows ---- */
export function panes(J, list, y0, y1) {
  const { S } = J, X = S.x0, L = [];
  for (const [x, w, only, n] of list) for (const s of only ? [only] : [1, -1]) {
    const t = []; let zz = 0;
    for (let i = 0; i < S.nt; i++) {
      const kd = S.kind[i]; if (kd !== K.SKIN && kd !== K.SIDE && kd !== K.ROOF) continue;
      let a = 0, b = 0, c = 0;
      for (let k = 0; k < 3; k++) { const o = S.t[i * 3 + k] * 3; a += X[o] / 3; b += X[o + 1] / 3; c += X[o + 2] / 3; }
      if (Math.abs(a - x) < w + .22 && b > y0 - .25 && b < y1 + .25 && c * s > .3) { t.push(i); zz = Math.max(zz, Math.abs(c)); }
    }
    if (t.length) L.push({ t, x, y: (y0 + y1) / 2, z: zz * s, w, n: n || 22 });
  }
  return L;
}
export function noseGlass(J, wall, x, w, y0 = 1.85, n = 60) {
  const X = J.S.x0, t = J.walls[wall].T.filter(i => {
    let b = 0; for (let k = 0; k < 3; k++) b += X[J.S.t[i * 3 + k] * 3 + 1] / 3; return b > y0;
  });
  return { t, x, y: 2.5, z: 0, w, n };
}

/* ---- paint ---- */
export function shape(k, y, pts, colour, relief) {
  k.both((c, r) => {
    const s = r ? relief : colour; if (!s) return;
    c.fillStyle = s; c.beginPath();
    pts.forEach((p, i) => {
      if (!i) c.moveTo(k.X(p[0]), k.Y(y(p[1])));
      else if (p.length > 2) c.quadraticCurveTo(k.X(p[0]), k.Y(y(p[1])), k.X(p[2]), k.Y(y(p[3])));
      else c.lineTo(k.X(p[0]), k.Y(y(p[1])));
    });
    c.closePath(); c.fill();
  });
}
/* an end wall in metres: f(colour, relief) sets the paint, rr draws a rounded box, say writes text */
export function ends(k, n, draw) {
  k.face(n, (c, r) => {
    const f = (a, b) => { c.fillStyle = r ? b : a; };
    const rr = (x, y, w, h, q = .04) => { c.beginPath(); c.roundRect(x, y, w, h, q); c.fill(); };
    const say = (s, x, y, size, a, font = '800') => {
      if (r) return; c.save(); c.scale(1, -1); c.fillStyle = a; c.font = `${font} ${size}px Archivo, Arial, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, -y); c.restore();
    };
    draw({ c, r, f, rr, say });
  });
}

/* ---- panels that follow the bent side of a body ----
   w long, from height y0 to y1, coloured by height; hole: [half width, from, to]. Local origin: (0, cy, z0) */
export const sideOf = prof => y => { const h = prof.length / 2; for (let i = 1; i < h; i++) { const [z1, a] = prof[i], [z2, b] = prof[i + 1]; if (y <= a && y >= b) return z1 + (z2 - z1) * ((a - y) / (a - b || 1)); } return prof[h - 2][0]; };
export function bent(prof, w, y0, y1, cy, z0, th, tint, hole, z, r = .2, m = .08) {
  const ys = [y0, y1, ...(hole ? [hole[1], hole[2]] : []), ...prof.slice(0, prof.length / 2 + 1).map(p => p[1])].filter(y => y >= y0 && y <= y1).sort((a, b) => a - b).filter((y, i, L) => !i || y - L[i - 1] > .02);
  const X = hole ? [-w / 2, -hole[0], hole[0], w / 2] : [-w / 2, w / 2], byC = new Map();
  const quad = (c, a, b, d, e) => { if (!byC.has(c)) byC.set(c, []); byC.get(c).push(...a, ...b, ...d, ...a, ...d, ...e); };
  for (let i = 0; i < ys.length - 1; i++) for (let j = 0; j < X.length - 1; j++) {
    const a = ys[i], b = ys[i + 1], ym = (a + b) / 2; if (hole && j === 1 && ym > hole[1] && ym < hole[2]) continue;
    const za = z(a) - z0, zb = z(b) - z0, l = X[j], q = X[j + 1], c = tint(ym), A = a - cy, B = b - cy;
    quad(c, [l, A, za], [q, A, za], [q, B, zb], [l, B, zb]); quad('#c9ccc8', [q, A, za - th], [l, A, za - th], [l, B, zb - th], [q, B, zb - th]);
    if (!j) quad(c, [l, A, za - th], [l, A, za], [l, B, zb], [l, B, zb - th]); if (j === X.length - 2) quad(c, [q, A, za], [q, A, za - th], [q, B, zb - th], [q, B, zb]);
  }
  for (const [y, u] of [[y0, 0], [y1, 1]]) { const q = z(y) - z0, Y = y - cy, a = [-w / 2, Y, q], b = [w / 2, Y, q], d = [w / 2, Y, q - th], e = [-w / 2, Y, q - th]; if (u) quad(tint(y), a, b, d, e); else quad(tint(y), e, d, b, a); }
  return [...byC].map(([c, P]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return col(g, c, r, m); });
}
/* a ring round the whole body, for the gap between two cars */
export function ring(prof, d, out, inn, c, n = 5) {
  const Y = prof.map(p => p[1]), hy = (Math.max(...Y) - Math.min(...Y)) / 2, my = Math.min(...Y) + hy, hz = Math.max(...prof.map(p => p[0]));
  const P = [], N = prof.length, sc = (p, k) => [p[0] * (1 + k / hz), my + (p[1] - my) * (1 + k / hy)], q = (a, b, e, f) => P.push(...a, ...b, ...e, ...a, ...e, ...f);
  for (let i = 0; i < n; i++) { const xa = -d / 2 + d * i / n, xb = xa + d / n, k = i % 2 ? out : out - .045; for (let a = 0; a < N; a++) { const A = sc(prof[a], k), B = sc(prof[(a + 1) % N], k), G = sc(prof[a], inn), H = sc(prof[(a + 1) % N], inn), v = (x, p) => [x, p[1] - my, p[0]]; q(v(xa, A), v(xa, B), v(xb, B), v(xb, A)); if (!i || i === n - 1) { const x = i ? xb : xa; if (i) q(v(x, A), v(x, B), v(x, H), v(x, G)); else q(v(x, G), v(x, H), v(x, B), v(x, A)); } q(v(xa, G), v(xb, G), v(xb, H), v(xa, H)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return col(g, c, .8, .05);
}


/* ---- people on their feet ----
   The figures of src/jet/people.js are made sitting. Each limb hangs from a joint, so turning a limb's own shape and moving its joint is
   all it takes. Hip height above the soles: STAND */
export const STAND = .89;
const TORSO = [-.02, .23, 0];
const spin = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
function limb(c, a, joint, from, tag) {
  /* joint: the new place of its upper joint; from: the middle of the part above, both as seen from the seat */
  const name = c.type + tag, [hx, hy, hz, parts] = TYPES[c.type];
  if (!TYPES[name]) {
    const s = Math.abs(Math.sin(a)), q = Math.abs(Math.cos(a));
    addTypes({ [name]: [hx * q + hy * s, hx * s + hy * q, hz, turned(parts, a)] });
  }
  c.type = name; c.h = TYPES[name].slice(0, 3); c.jb = spin(c.jb, a);
  const middle = add(joint, c.jb, -1); c.ja = add(joint, from, -1);
  return middle;
}
export function standing(c) {
  const P = c.person; P.stood = true;
  const kids = P.parts.filter(q => q.up === c && q.mass !== 5);
  for (const q of kids) {
    const s = Math.sign(q.ctr[2]), leg = q.mass === 8, up = !leg && c.reach && s > 0;
    const low = P.parts.find(o => o.up === q);
    if (leg) {
      const m = limb(q, -Math.PI / 2, [.02, 0, .09 * s], TORSO, 'st');
      const knee = add([.02, 0, .09 * s], spin([.43, .03, .015 * s], -Math.PI / 2));
      limb(low, 0, knee, m, 'st');
    } else if (up) {
      const A = 2.35, sh = [-.01, .44, .2 * s], m = limb(q, A, sh, TORSO, 'up');
      limb(low, 1.15, add(sh, spin([.05, -.27, .05 * s], A)), m, 'up');
    } else {
      const A = -.35, sh = [-.01, .44, .2 * s], m = limb(q, A, sh, TORSO, 'dn');
      limb(low, -1.0, add(sh, spin([.05, -.27, .05 * s], A)), m, 'dn');
    }
  }
}
