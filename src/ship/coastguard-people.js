// People in the care of the rescue service: how they are pulled in, climb down a net, ride in the basket and sit under a blanket.
// No drawing. Each is the same jointed body as in cargo.people; its ten parts are placed here instead of by the swimmers.
//
//   const F = new Folk(guard)
//   F.freeze(P, frame)      how the body lies now, in the axes of a vessel (0 to 7) or of the ship's halves (9, 10)
//   F.pose(t, live)         places everybody listed in guard.chain at time t; live also hands the places to the simulation
//   F.settle(P, t)          the same for one person, before they are let go
//   F.blankets              after pose(): [x, y, z, qx, qy, qz, qw, size, index] of every blanket
//   SEATS[kind][n]          [x, y, z, heading, way of sitting] in the vessel's axes
import { KIND, clamp } from './coastguard-hull.js';
import { half, sheer } from './ship.js';
const { sin, cos, sqrt, max, min, hypot, atan2, PI } = Math, HPI = PI / 2, lerp = (a, b, t) => a + (b - a) * t, ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const both = L => L.flatMap(([x, y, z, w]) => [[x, y, z, -HPI, w], [x, y, -z, HPI, w]]);
const TUBE = 1, FLOOR = 0, OPEN = 2; // on the tube with legs down; on the deck with knees up; in the basket
export const SEATS = {
  rib: both([[-1.8, 1.21, 1.08, TUBE], [1.85, 1.24, 1.0, TUBE], [-2.45, 1.21, 1.08, TUBE], [1.2, 1.21, 1.08, TUBE], [-1.15, 1.21, 1.08, TUBE], [2.5, 1.3, .8, TUBE]]),
  cutter: Array.from({ length: 104 }, (_, i) => { const r = i / 8 | 0, c = [3, 4, 2, 5, 1, 6, 0, 7][i % 8]; return [-1.35 - r * .93 + sin(i * 7.1) * .08, KIND.cutter.deck + .33, -2.52 + c * .72 + sin(i * 3.7) * .07, PI + sin(i * 5.3) * .5, FLOOR]; }),
  press: [[-3, .99, .5, 0, FLOOR], [-3, .99, -.5, 0, FLOOR], [-2.1, .99, .55, 0, FLOOR], [-2.1, .99, -.55, 0, FLOOR]],
  hook: [0, 1, 2, 3].map(i => { const a = i * HPI + PI / 4; return [cos(a) * .3, -.42, sin(a) * .3, a, OPEN]; }),
};
export const seatIn = (v, n) => v === 7 ? SEATS.hook[n] : v === 5 ? SEATS.press[n] : v === 4 ? SEATS.cutter[n] : SEATS.rib[n];
const mul = (a, b, o) => { const [x, y, z, w] = a, i = b[0], j = b[1], k = b[2], l = b[3]; o[0] = w * i + x * l + y * k - z * j; o[1] = w * j - x * k + y * l + z * i; o[2] = w * k + x * j - y * i + z * l; o[3] = w * l - x * i - y * j - z * k; return o; };
const turn = (q, v, o) => { const x = q[0], y = q[1], z = q[2], w = q[3], a = v[0], b = v[1], c = v[2], i = 2 * (y * c - z * b), j = 2 * (z * a - x * c), k = 2 * (x * b - y * a); o[0] = a + w * i + y * k - z * j; o[1] = b + w * j + z * i - x * k; o[2] = c + w * k + x * j - y * i; return o; };
const inv = q => [-q[0], -q[1], -q[2], q[3]], yawQ = h => [0, sin(-h / 2), 0, cos(h / 2)];

/* joint angles: head, then upper arm, thigh, forearm, shin for the right side and the left; [bend forward, spread]. Zero is sitting on a chair */
const A = Array.from({ length: 9 }, () => [0, 0]), put = (i, a, b = 0) => { A[i][0] = a; A[i][1] = b; };
const POSES = {
  floor(s, i) { const k = sin(s * .9 + i * 2.1) * .04, nod = i % 3 === 0 ? .25 : .05; put(0, -nod + sin(s * .5 + i) * .1); for (const e of [0, 4]) { const d = e ? -1 : 1; put(1 + e, .45 + k, -.22 * d); put(2 + e, .72, .05 * d); put(3 + e, .25, -.35 * d); put(4 + e, -.12); } return -.12; },
  tube(s, i) { const k = sin(s * 1.1 + i * 1.7) * .05; put(0, -.1 + sin(s * .6 + i) * .12); for (const e of [0, 4]) { const d = e ? -1 : 1; put(1 + e, .2 + k, -.12 * d); put(2 + e, 0, .06 * d); put(3 + e, .1, -.4 * d); put(4 + e, .05); } return -.16; },
  open(s, i) { put(0, .1); for (const e of [0, 4]) { const d = e ? -1 : 1; put(1 + e, 1.5, -.25 * d); put(2 + e, .15, .1 * d); put(3 + e, .3, 0); put(4 + e, -.55); } return .1; },
  haul(s) { put(0, .3); for (const e of [0, 4]) { const d = e ? -1 : 1, k = sin(s * 5 + d); put(1 + e, 2.1 + k * .15, .1 * d); put(2 + e, -HPI + .35 + k * .25, .1 * d); put(3 + e, -.5); put(4 + e, HPI - .7 - k * .2); } return -.25; },
  climb(s) { put(0, -.25); for (const e of [0, 4]) { const d = e ? -1 : 1, k = sin(s * 5.2 + (e ? PI : 0)); put(1 + e, 1.95 + .5 * k, .08 * d); put(2 + e, -HPI + .6 - .45 * k, .12 * d); put(3 + e, -.45 - .3 * k); put(4 + e, HPI - .95 + .5 * k); } return .05; },
  step(s) { put(0, 0); for (const e of [0, 4]) { const d = e ? -1 : 1, k = sin(s * 6 + (e ? PI : 0)); put(1 + e, .5 - .4 * k, -.2 * d); put(2 + e, -HPI + .45 + .5 * k, .05 * d); put(3 + e, .1); put(4 + e, HPI - .6 - .4 * max(0, -k)); } return -.12; },
};
const WAY = ['floor', 'tube', 'open'], Pq = Array.from({ length: 10 }, () => [0, 0, 0, 1]), Pp = Array.from({ length: 10 }, () => [0, 0, 0]), t4 = [0, 0, 0, 1], a3 = [0, 0, 0], b3 = [0, 0, 0];
const ORDER = { he: 0, uaR: 1, thR: 2, faR: 3, shR: 4, uaL: 5, thL: 6, faL: 7, shL: 8 };

export class Folk {
  constructor(g) { this.g = g; this.blankets = []; this.o = new Float32Array(70); this.F = { p: [0, 0, 0], q: [0, 0, 0, 1] }; this.E = { p: [0, 0, 0], q: [0, 0, 0, 1] }; }
  /* a frame of reference as it is shown in this picture; `now`: as the simulation has it */
  at(id, o, now) {
    const g = this.g; if (id >= 9) { const P = g.c.M.parts[id - 9] || g.c.M.parts[0], q = P.q; for (let k = 0; k < 3; k++) o.p[k] = P.pose.p[k]; for (let k = 0; k < 4; k++) o.q[k] = q[k]; return o; }
    const v = now && id < 6 ? g.B[id] : g.V[id]; for (let k = 0; k < 3; k++) o.p[k] = v.p[k]; for (let k = 0; k < 4; k++) o.q[k] = v.q[k]; return o;
  }
  freeze(P, id) { const held = this.last === undefined ? false : P.guard === id && this.g.chain.has(P.i), F = this.at(id, this.F, !held), i = inv(F.q), o = new Float32Array(70), c0 = this.g.c.cargo; P.parts.forEach((c, k) => { if (!c.on) c0.mount(c); else if (c.fr >= 0) c0.world(c); const p = c.on && c.fr < 0 ? c.p : c.P, q = c.on && c.fr < 0 ? c.q : c.Q; turn(i, [p[0] - F.p[0], p[1] - F.p[1], p[2] - F.p[2]], a3); mul(i, q, t4); o.set(a3, k * 7); o.set(t4, k * 7 + 3); }); return o; }
  /* the ten parts for a trunk at (x, y, z) turned by q, with the joint angles in A */
  body(P, x, y, z, q, o) {
    const L = P.parts; for (let i = 0; i < L.length; i++) { const c = L[i], Q = Pq[i], p = Pp[i]; if (!c.up) { p[0] = x; p[1] = y; p[2] = z; for (let k = 0; k < 4; k++) Q[k] = q[k]; } else { const u = c.ui ??= L.indexOf(c.up), n = c.an ??= ORDER[c.type.slice(c.type.lastIndexOf('-') + 1)], a = A[n][0], b = A[n][1], sx = sin(b / 2), cx = cos(b / 2), sz = sin(a / 2), cz = cos(a / 2); t4[0] = sx * cz; t4[1] = -sx * sz; t4[2] = cx * sz; t4[3] = cx * cz; mul(Pq[u], t4, Q); turn(Pq[u], c.ja, a3); turn(Q, c.jb, b3); for (let k = 0; k < 3; k++) p[k] = Pp[u][k] + a3[k] - b3[k]; } const e = i * 7; o[e] = p[0]; o[e + 1] = p[1]; o[e + 2] = p[2]; o[e + 3] = Q[0]; o[e + 4] = Q[1]; o[e + 5] = Q[2]; o[e + 6] = Q[3]; } return o;
  }
  /* seated, in the vessel's own axes */
  sit(P, v, n, s) { const [x, y, z, h, w] = seatIn(v, n), lean = POSES[WAY[w]](s, P.i), q = mul(yawQ(h), [0, 0, sin(lean / 2), cos(lean / 2)], [0, 0, 0, 1]); return this.body(P, x, y, z, q, this.s ||= new Float32Array(70)); }
  pose(t, live) {
    this.last = t; const B = this.blankets; B.length = 0; const g = this.g, L = g.c.cargo.people; for (const [i, R] of g.chain) { let r = null; for (let k = R.length - 1; k >= 0; k--) if (R[k].t <= t + 1e-6) { r = R[k]; break; } if (!r || r.k === 'let') continue; const P = L[i]; if (P) this.one(P, r, t, live, B); }
  }
  settle(P, t) { const R = this.g.chain.get(P.i), r = R?.[R.length - 1]; if (r && r.k !== 'let') this.one(P, r, t, true, null); }
  one(P, r, t, live, B) {
    const u = clamp((t - r.t) / r.T), F = this.at(r.b, this.F, false), o = this.o; if (r.b < 8 && !this.g.V[r.b].on) return; let S = null;
    if (u >= 1 && r.b !== 7) { S = r.loc; if (!S || t - r.lt > .12 || t < r.lt) { S = r.loc ||= new Float32Array(70); S.set(this.sit(P, r.b, r.seat, t)); r.lt = t; } } else S = this.sit(P, r.b, r.seat, t);
    this.world(S, F, o); if (u < 1) this.way(P, r, u, t, o);
    if (live) { const v = this.g.V[r.b].v; P.parts.forEach((c, i) => { const e = i * 7; for (let k = 0; k < 3; k++) { c.p[k] = c.P[k] = o[e + k]; c.v[k] = v[k]; } for (let k = 0; k < 4; k++) c.q[k] = c.Q[k] = o[e + 3 + k]; }); }
    else P.parts.forEach((c, i) => { const e = i * 7; for (let k = 0; k < 3; k++) c.P[k] = o[e + k]; for (let k = 0; k < 4; k++) c.Q[k] = o[e + 3 + k]; });
    if (B && r.b < 5) { const k = r.k === 'step' && r.a !== 7 ? 1 : ease((t - r.t - r.T - 1.5) / 1.4); if (k > 0) B.push([o[0], o[1], o[2], o[3], o[4], o[5], o[6], k, P.i]); }
  }
  world(S, F, o) { const p = F.p, q = F.q; for (let e = 0; e < 70; e += 7) { a3[0] = S[e]; a3[1] = S[e + 1]; a3[2] = S[e + 2]; turn(q, a3, b3); o[e] = b3[0] + p[0]; o[e + 1] = b3[1] + p[1]; o[e + 2] = b3[2] + p[2]; t4[0] = S[e + 3]; t4[1] = S[e + 4]; t4[2] = S[e + 5]; t4[3] = S[e + 6]; mul(q, t4, b4); o[e + 3] = b4[0]; o[e + 4] = b4[1]; o[e + 5] = b4[2]; o[e + 6] = b4[3]; } return o; }
  mix(a, b, u) { for (let e = 0; e < 70; e += 7) { for (let k = 0; k < 3; k++) b[e + k] = lerp(a[e + k], b[e + k], u); let d = 0, l = 0; for (let k = 3; k < 7; k++) d += a[e + k] * b[e + k]; const s = d < 0 ? -1 : 1; for (let k = 3; k < 7; k++) l += (b[e + k] = lerp(a[e + k] * s, b[e + k], u)) ** 2; l = 1 / sqrt(l || 1); for (let k = 3; k < 7; k++) b[e + k] *= l; } }
  /* on the way: o holds the seat they are going to and is replaced by where they are now */
  way(P, r, u, t, o) {
    const E = this.at(r.a, this.E, false), W = this.w ||= new Float32Array(70), M1 = this.m1 ||= new Float32Array(70), F = this.F; this.world(r.from, E, W);
    if (r.k === 'climb') return this.climb(P, r, u, t, o, W, M1);
    if (r.k === 'haul') { /* up against the side, over it, and down onto the seat */
      const K = r.b === 4 ? KIND.cutter : KIND.rib, x = clamp(r.from[0], -K.L / 2 + 1, K.L / 2 - 1), s = r.from[2] < 0 ? -1 : 1, top = K.deck + (r.b === 4 ? .9 : .95), lean = POSES.haul(t), q = mul(yawQ(-s * HPI), [0, 0, sin(lean / 2), cos(lean / 2)], [0, 0, 0, 1]), a = ease(u / .3), up = ease((u - .22) / .4); this.body(P, x, lerp(min(r.from[1], .2), top, up), s * lerp(K.B / 2 + .42, K.B / 2 - .35, ease((u - .42) / .25)), q, M1); this.world(M1, F, M1.w ||= new Float32Array(70)); this.mix(W, M1.w, a); this.mix(M1.w, o, ease((u - .68) / .32)); return;
    }
    if (r.k === 'lift') { this.mix(W, o, ease(u)); return; }
    /* step: up, across and down again */
    const y = max(W[1], o[1]) + .62, h = atan2(o[2] - W[2], o[0] - W[0]), lean = POSES.step(t), q = mul(yawQ(h), [0, 0, sin(lean / 2), cos(lean / 2)], [0, 0, 0, 1]), k = ease((u - .1) / .8); this.body(P, lerp(W[0], o[0], k), lerp(lerp(W[1], y, ease(u / .4)), o[1], ease((u - .6) / .4)), lerp(W[2], o[2], k), q, M1); this.mix(W, M1, ease(u / .3)); this.mix(M1, o, ease((u - .72) / .28));
  }
  /* over the rail with the face to the ship, down the net, and one step across */
  climb(P, r, u, t, o, W, M1) {
    const st = r.st, S = this.g.net(st), n = [S.nx, S.nz], b = this.g.V[r.b], deck = b.p[1] + 1.9, y = lerp(S.y + .55, min(S.y + .4, deck), clamp((u - .2) / .55)), h = atan2(-n[1], -n[0]), lean = POSES.climb(t), q = mul(yawQ(h), [0, 0, sin(lean / 2), cos(lean / 2)], [0, 0, 0, 1]); this.body(P, S.x + n[0] * .3, y, S.z + n[1] * .3, q, M1); this.mix(W, M1, ease(u / .2)); if (u < .2) for (let e = 1; e < 70; e += 7) M1[e] += sin(u / .2 * PI) * .45; this.mix(M1, o, ease((u - .76) / .24));
  }
}
const b4 = [0, 0, 0, 1];
/* the boarding net hangs from the rail straight down, a hand's breadth clear of the plating */
export function net(guard, st) { const M = guard.c.M, y = sheer(st.x), P = M.ofPart(st.x), m = P.pose.m, o = M.pt(st.x, y, st.sd * (half(st.x, y) + .12), [0, 0, 0], P), x = m[2] * st.sd, z = m[8] * st.sd, l = hypot(x, z) || 1; return { x: o[0], y: o[1], z: o[2], nx: x / l, nz: z / l, up: m[4] }; }
