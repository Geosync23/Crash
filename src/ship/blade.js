/* The giant blade: it hangs over the ship where somebody wants it, falls, and goes through her like paper. Used by failures.js.
     const B = new Blade(scene, ctx)    ctx: that of the Mishaps
     B.aim = x        where it hangs, metres along the ship from the middle; null when nobody is aiming     LEAST, MOST: how far to the ends
     B.pose(o)        where it hangs now     B.drop(b)  it has let go (b is the falling body)               B.cut(h)   one structural step; false when done
   The cut is a real one. Every corner of the plating where sheets from both sides of the line meet is divided as soon as the edge has gone past it, and whatever
   still spans the gap is severed. From there on the simulation of a broken hull takes over (sort() and snap() in ship-sim.js). */
import * as THREE from 'three';
import { SCRAP } from '../jet/debris.js';
const { abs, max, min, hypot, sqrt } = Math, R = Math.random, rr = (a, b) => a + (b - a) * R();
export const LEAST = -26, MOST = 25, HANG = 31; /* height of its edge over the keel while it hangs */
const W = 10.5, H = 13, SLANT = 3.2, BEVEL = 1.9, T = .34, edge = z => -H / 2 + (z / W + 1) / 2 * SLANT; /* the edge is slanted, as it should be */
/* steel plate with a ground edge, a beam along the top, two shackles; forward is +x like everything on board */
export function bladeShape(box, cyl) {
  const P = [], N = [], C = [], quad = (L, c) => { const [a, b, d] = L.map(p => new THREE.Vector3(...p)), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), k = new THREE.Color(c); for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...L[i]); N.push(n.x, n.y, n.z); C.push(k.r, k.g, k.b); } };
  for (const s of [1, -1]) { const f = L => s > 0 ? L : L.slice().reverse(), x = T * s, y0 = edge(-W) + BEVEL, y1 = edge(W) + BEVEL, top = H / 2; quad(f([[x, y0, -W], [x, top, -W], [x, top, W], [x, y1, W]]), '#c3ccd0'); quad(f([[0, edge(-W), -W], [x, y0, -W], [x, y1, W], [0, edge(W), W]]), '#ffffff'); quad(f([[x + .02 * s, top - 2.6, -W], [x + .02 * s, top - 1.5, -W], [x + .02 * s, top - 1.5, W], [x + .02 * s, top - 2.6, W]]), '#d92a20'); }
  for (const z of [W, -W]) { const f = L => z > 0 ? L : L.slice().reverse(), e = edge(z); quad(f([[-T, e + BEVEL, z], [T, e + BEVEL, z], [T, H / 2, z], [-T, H / 2, z]]), '#7b868b'); quad(f([[-T, e + BEVEL, z], [0, e, z], [0, e, z], [T, e + BEVEL, z]]), '#cfd7da'); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return [g, box(0, H / 2 + .35, 0, 1.5, 1.1, W * 2 + .8, '#1d2326', .5, .6), ...[-W * .62, W * .62].map(z => cyl(0, H / 2 + 1.5, z, .5, .7, 1.3, '#1d2326', 10, 'y', .5, .6))];
}
export class Blade {
  constructor(scene, c) {
    this.c = c; this.aim = null; this.job = null;
    /* where it is going to fall: a red curtain that shows which decks it meets, and its lower edge drawn through everything */
    const mat = o => new THREE.MeshBasicMaterial({ color: '#ff2a1c', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o }), box = (w, h, d, m) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.frustumCulled = false; this.group.add(e); return e; };
    this.group = new THREE.Group(); this.group.visible = false; this.group.renderOrder = 60; scene.add(this.group); const veil = box(.05, 1, 1, mat({ opacity: .20 })), line = mat({ opacity: .85, depthTest: false }); veil.scale.set(1, HANG, 15); veil.position.y = HANG / 2; for (const z of [-7.5, 7.5]) { const e = box(.16, HANG, .16, line); e.position.set(0, HANG / 2, z); } for (const y of [0, 9]) { const e = box(.16, .16, 15, line); e.position.y = y; } this.group.children.forEach(e => { e.renderOrder = 60; });
  }
  reset() { this.aim = null; this.job = null; this.group.visible = false; }
  /* it hangs square to her, straight up whatever the swell does to her */
  pose() { const { M } = this.c, P = M.ofPart(this.aim ?? 0), m = P.pose.m, o = M.pt(this.aim ?? 0, 0, 0, [0, 0, 0]), a = Math.atan2(-m[6], m[0]), top = M.pt(this.aim ?? 0, 9, 0, [0, 0, 0]); return { p: [top[0], o[1] + HANG + H / 2, top[2]], q: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], a }; }
  show() { const on = this.aim !== null && !this.job; this.group.visible = on; if (!on) return null; const e = this.pose(); this.group.position.set(e.p[0], e.p[1] - HANG - H / 2, e.p[2]); this.group.quaternion.set(...e.q); return { k: 'blade', id: -1, p: e.p, q: e.q }; }
  drop(b) {
    const { M, S } = this.c, X = this.aim, x0 = S.x0, L = []; this.aim = null; b.X = X; if (M.parts.length < 2) { M.crackAt = X; M.win = [X - 13, X - 1.2, X + 1.2, X + 13]; /* which two pieces are the ship from now on: those next to the cut */ }
    for (let i = 0; i < S.nn; i++) if (abs(x0[i * 3] - X) < 3.2) L.push(i); L.sort((i, j) => x0[j * 3 + 1] - x0[i * 3 + 1]); this.job = { b, X, L, n: 0, rang: false, tick: 0 };
  }
  /* on which side of the line a sheet lies */
  fore(t, X) { const { S } = this.c, T3 = t * 3; return (S.x0[S.t[T3] * 3] + S.x0[S.t[T3 + 1] * 3] + S.x0[S.t[T3 + 2] * 3]) / 3 > X; }
  side(i, X) { const T = this.c.S.adjT[i]; return T?.length ? this.fore(T[0], X) : this.c.S.x0[i * 3] > X; }
  cut(h) {
    const j = this.job; if (!j) return false; const { M, S, G, cargo, tape, bits } = this.c, { b, X, L } = j, P = M.ofPart(X), m = P.pose.m, v = P.vel, p = S.p, gate = i => { const o = i * 3, z = (p[o] - b.p[0]) * m[2] + (p[o + 2] - b.p[2]) * m[8]; return b.p[1] + edge(max(-W, min(W, z))); }, met = []; j.t = (j.t || 0) + h;
    b.v[0] = v[0]; b.v[2] = v[2]; /* it falls beside a moving ship, not behind her */
    const rest = []; for (const i of L) { if (p[i * 3 + 1] < gate(i) && j.t < 9) { rest.push(i); continue; } const T = S.adjT[i]; if (!T?.length) continue; const s = T.map(t => this.fore(t, X)); if (s.some(q => q) && s.some(q => !q)) { const n0 = S.nn; if (S.divide(i, s)) { j.n++; met.push(i); for (let n = n0; n < S.nn; n++) met.push(n); } } } j.L = rest;
    if (met.length) { if (!j.rang) { j.rang = true; G.shake = max(G.shake, .7); G.boomReal = G.real; cargo.rouse(); tape.mark('bang', 'The blade'); } M.lastHit = M.time;
      for (const i of met) { const o = i * 3, s = this.side(i, X) ? 1 : -1; for (let k = 0; k < 3; k++) S.v[o + k] += m[k * 3] * s * 1.6; S.v[o + 1] -= 2.4; S.dmg[i] = min(1.2, S.dmg[i] + .15); if (R() < .5) bits.add(SCRAP, p[o], p[o + 1], p[o + 2], S.v[o] + rr(-7, 7), rr(1, 11), S.v[o + 2] + rr(-7, 7), rr(.05, .3), 12); if (S.ev.length < 200 && R() < .3) S.ev.push([1, p[o], p[o + 1], p[o + 2], S.v[o], S.v[o + 1] + 3, S.v[o + 2]]); } }
    /* frames, wires and struts that still reach across */
    if (++j.tick % 6 === 0 || !rest.length) for (let e = 0; e < S.nb; e++) { if (!S.on[e]) continue; const a = S.ba[e], c = S.bb[e], xa = S.x0[a * 3], xc = S.x0[c * 3]; if (min(xa, xc) > X + 3.2 || max(xa, xc) < X - 3.2 || this.side(a, X) === this.side(c, X) || p[a * 3 + 1] < gate(a) || p[c * 3 + 1] < gate(c)) { if (rest.length || min(xa, xc) > X || max(xa, xc) < X || this.side(a, X) === this.side(c, X)) continue; } if (S.riv[e]) { S.popped += S.riv[e]; S.pop(e); } S.on[e] = 0; S.riv[e] = 0; }
    /* whoever and whatever stood on the line is parted to one side or the other */
    for (const c of cargo.items) { if (c.up || c.boat || c.bl === b.id) continue; const dx = (c.P[0] - b.p[0]) * m[0] + (c.P[2] - b.p[2]) * m[6]; if (abs(dx) > 1.3 || c.P[1] < b.p[1] - H / 2 || c.P[1] > b.p[1] + H / 2) continue; c.bl = b.id; cargo.loosen(c); const s = (dx < 0 ? -1 : 1) * rr(2, 5); c.v[0] += m[0] * s; c.v[2] += m[6] * s; c.v[1] += rr(0, 2.5); }
    if (rest.length) return true; /* a wedge has gone through: both ends are pushed off, most of all where it was */ for (let i = 0; i < S.nn; i++) { const d = S.x0[i * 3] - X, s = (this.side(i, X) ? 1 : -1) * (1.5 + 1.1 * max(0, 1 - abs(d) / 12)); for (let k = 0; k < 3; k++) S.v[i * 3 + k] += m[k * 3] * s; }
    S.tears++; M.quiet = 0; this.job = null; return false;
  }
}
