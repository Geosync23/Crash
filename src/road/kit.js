/* Collects one vehicle while it is put together: pieces to draw, parts that come off, glass, seats, lamps, contact
   boxes and cage stations. finish() turns it into the spec that the simulation and the picture share. No three.js.

   Pieces are plain data, drawn by body-parts.js. Every piece has p (part number + 1, 0 = fixed), d (0 always drawn,
   1 not from afar, 2 only close up), col, r (roughness), k (material, see MAT):
     { s:'box', c, h, b, tp }          bevelled block, b bevel, tp taper of the top; yaw, roll, pitch optional
     { s:'cyl', a, b, r0, r1, n }      cylinder between two points, closed ends unless open
     { s:'ball', c, h, n }             ellipsoid
     { s:'tank', c, h }                lying vessel with domed ends
     { s:'sign', c, w, y, f, key }     lettered panel facing f ('+z', '-z', '+x', '-x'), key in words.js LIVERY
     { s:'hex', q }                    eight corners, bit 0 = rear, bit 1 = up, bit 2 = right
     { s:'heap', c, h }                loose material
     { s:'hull', c, h }                boat hull
     { s:'car', look, x, y, z, yaw }   a whole small car as load */
import { lattice, weigh, four, nearest } from './cage.js';

/* surface kinds understood by the shader */
export const MAT = { PLAIN: 0, PAINT: 1, SIGN: 2, HEAD: 3, TAIL: 4, INDL: 5, INDR: 6, REV: 7, BEACON: 8, CORR: 9, SKIN: 10, GLASS: 11, TYRE: 12, GLOW: 13, INSIDE: 14, WOOD: 15, CHROME: 16, METAL: 17, NEON: 18, GRID: 19 };
export const bodyMass = 75;

export class Kit {
  constructor(o = {}) { this.pieces = []; this.parts = []; this.panes = []; this.seats = []; this.lamps = []; this.hulls = []; this.wheels = []; this.load = []; this.lift = o.lift || 0; this.p = 0; }
  part(name, c, h, m, hold, price, o = {}) {
    this.parts.push({ name, c: c.slice(), h: h.map(v => Math.max(.01, v)), m, hold, price: Math.round(price), ...o });
    if (o.load) this.load.push(this.parts.length - 1);
    return this.parts.length;
  }
  add(o) { this.pieces.push({ p: 0, d: 0, r: .6, k: 0, col: '#888888', ...o }); return this; }
  box(c, h, col, o) { return this.add({ s: 'box', c, h, col, b: .02, ...o }); }
  cyl(a, b, r0, col, o = {}) { return this.add({ s: 'cyl', a, b, r0, r1: o.r1 ?? r0, col, n: 10, ...o }); }
  ball(c, h, col, o) { return this.add({ s: 'ball', c, h: Array.isArray(h) ? h : [h, h, h], col, n: 8, ...o }); }
  tank(c, h, col, o) { return this.add({ s: 'tank', c, h, col, ...o }); }
  sign(key, c, w, y, f, o) { return this.add({ s: 'sign', key, c, w, y, f, col: '#ffffff', k: MAT.SIGN, d: 1, r: .5, ...o }); }
  hex(q, col, o) { return this.add({ s: 'hex', q, col, ...o }); }
  lamp(kind, c, h, o = {}) { // a lamp with its light spot
    const k = { head: MAT.HEAD, tail: MAT.TAIL, indL: MAT.INDL, indR: MAT.INDR, rev: MAT.REV, beacon: MAT.BEACON }[kind];
    if (!o.bare) this.box(c, h, { head: '#f4f1e6', tail: '#b3140e', indL: '#f08a1a', indR: '#f08a1a', rev: '#e8e8e4', beacon: '#ff9a1a' }[kind], { k, r: .15, b: Math.min(...h) * .5, d: o.d ?? 0, p: o.p || 0 });
    this.lamps.push({ kind, c: c.slice(), dir: o.dir ?? (kind === 'head' ? 1 : -1) }); return this;
  }
  pane(name, c, u, v, strength, o = {}) { this.panes.push({ name, c, u, v, strength, part: -1, ...o }); return this.panes.length; }
  wheel(x, z, r, w, o = {}) {
    const i = this.wheels.length; this.wheels.push({ x, z, r, w, steer: !!o.steer, drive: !!o.drive, twin: !!o.twin });
    if (!o.fixed) this.part('Wheel ' + (i + 1), [x, r, z], [r, r, w / 2], o.m || r * r * w * 480, r * 11000, r * 520, { wheel: i });
    return i;
  }
  hull(x0, x1, y0, y1, w, o = {}) { this.hulls.push({ c: [(x0 + x1) / 2, (y0 + y1) / 2, 0], h: [Math.abs(x1 - x0) / 2, (y1 - y0) / 2, w], ...o }); return this; }

  finish(o) {
    const C = lattice(o.stations, { soft: o.soft, stiff: o.stiff, frame: o.frame });
    let mass = o.mass, mx = mass * o.cg[0], my = mass * o.cg[1];
    const extra = (m, x, y) => { mass += m; mx += m * x; my += m * y; };
    for (const s of this.seats) if (s.who) extra(bodyMass, s.x, s.y + .2);
    for (const i of this.load) { const p = this.parts[i]; extra(p.m, p.c[0], p.c[1]); }
    const front = Math.max(...o.stations.map(s => s.x)), cg = weigh(C, mass, [mx / mass, my / mass], (x, y) => (y < o.low ? 1.2 : .5) * (o.engine != null && Math.abs(x - o.engine) < .8 ? 2 : 1) * (x > front - .2 ? .5 : 1));
    const I = [0, 0, 0];
    for (let i = 0; i < C.m.length; i++) { const x = C.p[i * 3] - cg[0], y = C.p[i * 3 + 1] - cg[1], z = C.p[i * 3 + 2]; I[0] += C.m[i] * (y * y + z * z); I[1] += C.m[i] * (x * x + z * z); I[2] += C.m[i] * (x * x + y * y); }
    for (const p of this.parts) p.cage = four(C, p.c);
    for (const p of this.panes) p.cage = nearest(C, p.c, 4);
    for (const h of this.hulls) { h.cage = []; for (let k = 0; k < 8; k++) h.cage.push(nearest(C, h.c.map((v, a) => v + (k >> a & 1 ? 1 : -1) * h.h[a]), 1)[0]); }
    let H = 0; for (const h of this.hulls) H = Math.max(H, h.c[1] + h.h[1]);
    return { id: 0, kind: o.kind, name: o.name, color: o.color, price: Math.round(o.price / 10) * 10, L: o.L, W: o.W, H, mass, inertia: I.map(v => v * .8), cg,
      wheels: this.wheels, ...(o.hitch ? { hitch: o.hitch } : {}), ...(o.tows ? { tows: o.tows } : {}),
      cage: C, hulls: this.hulls, parts: this.parts, panes: this.panes, seats: this.seats, load: this.load, lamps: this.lamps, look: { ...o.look, pieces: this.pieces } };
  }
}
