// Turns a vehicle definition into (a) a node/beam structure and (b) a detailed mesh embedded in it.
import { World, SOLID, PUSH, STRUT, ROPE, METAL, FLESH, RUBBER, PLASTIC } from './physics.js';
import { Geo, V } from './geo.js';
const { mix, add, sub, cross, norm, dot } = V;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const table = (T, x) => { // smooth interpolation through [x, value] rows, either direction
  const f = T[0][0] < T[T.length - 1][0] ? 1 : -1; let i = 0; while (i < T.length - 2 && (T[i + 1][0] - x) * f < 0) i++;
  const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)], h = c[0] - b[0], t = clamp((x - b[0]) / h);
  const m1 = (c[1] - a[1]) / (c[0] - a[0] || 1) * h, m2 = (d[1] - b[1]) / (d[0] - b[0] || 1) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m2;
};
const lin = (T, x, c) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const a = T[i], b = T[i + 1], t = clamp((x - a[0]) / (b[0] - a[0])); return lerp(a[c], b[c], t); };

export const PART = { body: 0, hood: 1, lid: 2, dFR: 3, dFL: 4, dRR: 5, dRL: 6, bF: 7, bR: 8, hub: 9 };
export const PART_INFO = [
  ['Body shell', 0], ['Bonnet', 1150], ['Boot lid', 980], ['Front right door', 1420], ['Front left door', 1420], ['Rear right door', 1310], ['Rear left door', 1310], ['Front bumper', 860], ['Rear bumper', 790],
];

function surfaces(d) {
  const hl = d.L / 2, hw = d.W / 2, tab = [], raw = [];
  const E = 2 / d.n;
  for (let i = 0; i <= 60; i++) { const a = (i / 60) ** 1.0 * Math.PI / 2; raw.push([hl - d.noseLen + d.noseLen * Math.cos(a) ** E, hw * Math.sin(a) ** E]); }
  for (let i = 60; i >= 0; i--) { const a = i / 60 * Math.PI / 2; raw.push([-hl + d.tailLen - d.tailLen * Math.cos(a) ** E, hw * Math.sin(a) ** E]); }
  for (const p of raw) p[1] *= 1 - .03 * (p[0] / hl) ** 2 - (p[0] < 0 ? .015 * (p[0] / hl) ** 2 : 0);
  let U = 0; const cum = raw.map((p, i) => i ? U += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0), M = 500;
  for (let i = 0, k = 0; i <= M; i++) { const u = U * i / M; while (k < raw.length - 2 && cum[k + 1] < u) k++; const t = (u - cum[k]) / (cum[k + 1] - cum[k] || 1); tab.push([lerp(raw[k][0], raw[k + 1][0], t), lerp(raw[k][1], raw[k + 1][1], t)]); }
  const at = u => { const f = clamp(u / U) * M, i = Math.min(M - 1, f | 0), t = f - i, a = tab[i], b = tab[i + 1]; const p = tab[Math.max(0, i - 6)], q = tab[Math.min(M, i + 7)]; const n = norm([-(q[1] - p[1]), 0, q[0] - p[0]]); if (u < U * .012) return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), 1, 0]; if (u > U * .988) return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -1, 0]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), -n[0], -n[2]]; };
  const uAt = x => { let a = 0, b = U; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; at(m)[0] > x ? a = m : b = m; } return (a + b) / 2; };
  const H = x => table(d.H, x), RA = d.r + .055;
  // signed u: positive is the right-hand side
  const shell = (us, y) => {
    const s = us < 0 ? -1 : 1, [x, z, nx, nz] = at(Math.abs(us)), h = H(x), t = (y - d.sill) / (h - d.sill), fw = sm(hl - d.noseLen * 1.05, hl - .1, x), rw = sm(-hl + d.tailLen * 1.05, -hl + .08, x);
    const T = clamp(t, -.12, 1.001), side = lin(d.prof, T, 1), o = side * (1 - fw - rw) + lin(d.prof, T, 2) * fw + lin(d.prof, T, 3) * rw; let fl = 0;
    for (const xw of [d.xF, d.xR]) { const D = Math.hypot(x - xw, y - d.r) - RA; if (Math.abs(D) < .3) fl += d.flare * Math.exp(-((D / .085) ** 2)) * (1 - fw - rw * .7); }
    return [x + nx * o, y, s * (Math.max(0, z + nz * (o + fl)))];
  };
  const top = (u) => { const x = at(Math.abs(u))[0]; return shell(u, H(x)); };
  const zb = x => { const p = top(uAt(x)); return p[2]; };
  const Hh = x => H(clamp(x, -hl + .1, hl));
  const sBase = s => { const x = lerp(d.xA, d.xC, s); return [x, Hh(x), zb(x)]; };
  const yr = s => lerp(d.yRF, d.yRR, s) + d.roofUp * 4 * s * (1 - s), zt = s => d.zR * (1 - .06 * s * s), cr = d.crown * .9;
  const sTop = s => [lerp(d.xRF, d.xRR, s), yr(s), zt(s)];
  const side = (s, t, sg = 1) => { const p = mix(sBase(s), sTop(s), t), b = .03 * Math.sin(Math.PI * clamp(t)); return [p[0], p[1] + b * .3, sg * (p[2] + b)]; };
  const fBase = s => [d.xA + d.bow * (1 - s * s), H(d.xA) + d.crown * (1 - s * s), s * zb(d.xA)], fTop = s => [d.xRF + d.bow * .6 * (1 - s * s), d.yRF + cr * (1 - s * s), s * zt(0)];
  const front = (s, t) => { const p = mix(fBase(s), fTop(s), t), b = .035 * Math.sin(Math.PI * clamp(t)) * (1 - s ** 4); return [p[0] + b * .6, p[1] + b * .8, p[2]]; };
  const rBase = s => [d.xC - d.bow * .5 * (1 - s * s), H(d.xC) + d.crown * .6 * (1 - s * s), s * zb(d.xC)], rTop = s => [d.xRR - d.bow * .35 * (1 - s * s), d.yRR + cr * (1 - s * s), s * zt(1)];
  const rear = (s, t) => { const p = mix(rBase(s), rTop(s), t), b = .03 * Math.sin(Math.PI * clamp(t)) * (1 - s ** 4); return [p[0] - b * .7, p[1] + b * .7, p[2]]; };
  const roof = (s, a) => [lerp(fTop(s)[0], rTop(s)[0], a), yr(a) + cr * (1 - s * s), s * zt(a)];
  const coons = (F, K, S) => (s, a) => { // F,K: s -> point at a=0,1 ; S: (sign,a) -> point
    const f = F(s), k = K(s), l = S(-1, a), r = S(1, a), t = (s + 1) / 2, c00 = F(-1), c10 = F(1), c01 = K(-1), c11 = K(1);
    return [0, 1, 2].map(i => (1 - a) * f[i] + a * k[i] + lerp(l[i], r[i], t) - ((1 - a) * lerp(c00[i], c10[i], t) + a * lerp(c01[i], c11[i], t)));
  };
  const uh = uAt(hl - d.noseLen * .42), xK = d.xA + .055, uK = uAt(xK);
  const hoodFlat = coons(s => top(s * uh), s => [xK + d.bow * (1 - s * s), H(xK), s * zb(xK)], (g, a) => top(g * lerp(uh, uK, a)));
  const hood = (s, a) => { const p = hoodFlat(s, a), q = Math.abs(s); return [p[0], p[1] + d.crown * (1 - s * s) * sm(0, .45, a) + .016 * Math.exp(-(((q - .62) / .1) ** 2)) * sm(0, .3, a) * (1 - sm(.85, 1, a) * .6), p[2]]; };
  const ur = U - uAt(-hl + d.tailLen * .42), uC = U - uAt(d.xC - .03);
  const topR = u => top(Math.sign(u || 1) * (U - Math.abs(u)));
  const deckFlat = coons(s => [d.xC - .03 - d.bow * .5 * (1 - s * s), H(d.xC - .03), s * zb(d.xC - .03)], s => topR(s * ur), (g, a) => topR(g * lerp(uC, ur, a)));
  const deck = (s, a) => { const p = deckFlat(s, a); return [p[0], p[1] + d.crown * .6 * (1 - s * s) * (1 - sm(.6, 1, a)), p[2]]; };
  const shellR = (v, y) => shell((v < 0 ? -1 : 1) * (U - Math.abs(v)), y); // measured from rear centre
  return { U, at, uAt, H, RA, shell, shellR, top, zb, side, front, rear, roof, hood, deck, ur, uh, hl, hw, zt, yr };
}

const normalOf = (fn, a, b, ea = .004, eb = .004) => { const u = sub(fn(a + ea, b), fn(a - ea, b)), v = sub(fn(a, b + eb), fn(a, b - eb)); return norm(cross(u, v)); };

function structure(d, S) {
  const W = new World(900, 14000, 3000), cells = [], cellPart = [], K = d.stiff * d.mass / 1450;
  const part = (id, o = {}) => W.addPart({ pid: id, ...o }), T = { W, cells, cellPart, d };
  const beamed = new Set(); const beam = (a, b, k, z, fy, fb, ty, L, mx) => { const q = a < b ? a * 1000 + b : b * 1000 + a; if (beamed.has(q)) return -1; beamed.add(q); return W.addBeam(a, b, k, z, fy, fb, ty, L, mx); };
  const at = i => [W.p[i * 3], W.p[i * 3 + 1], W.p[i * 3 + 2]];
  // boundary faces of a set of cells become collision triangles
  const skin = (list, lim) => {
    const F = new Map(), Q = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];
    for (const c of list) { const g = c.reduce((s, i) => add(s, at(i), .125), [0, 0, 0]); for (const f of Q) { const n = f.map(i => c[i]), key = [...n].sort((a, b) => a - b).join(); F.has(key) ? F.set(key, null) : F.set(key, [n, g]); } }
    for (const e of F.values()) { if (!e) continue; const [n, g] = e, P = n.map(at), nn = cross(sub(P[1], P[0]), sub(P[2], P[0])); const f = dot(nn, sub(P[0], g)) < 0 ? [n[0], n[3], n[2], n[1]] : n; W.addTri(f[0], f[1], f[2], lim); W.addTri(f[0], f[2], f[3], lim); }
  };
  const PAIRS = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) PAIRS.push([a, b, [0, 1, 1, 2, 1, 2, 2, 3][a ^ b]]);

  // ---- monocoque lattice
  const xs = [], hl = S.hl, q = .34, front0 = hl - .1;
  xs.push(front0); if (front0 - (d.xF + q) > .42) xs.push((front0 + d.xF + q) / 2 + .02); xs.push(d.xF + q, d.xF, d.xF - q);
  const c0x = d.xF - q, c1x = d.xR + q, nc = Math.round((c0x - c1x) / .42); for (let i = 1; i < nc; i++) xs.push(lerp(c0x, c1x, i / nc));
  xs.push(c1x, d.xR, d.xR - q); if (d.xR - q + hl > .3) xs.push(-hl + .1);
  const near = x => xs.reduce((b, v, i) => Math.abs(v - x) < Math.abs(xs[b] - x) ? i : b, 0), iF = near(d.xF), iR = near(d.xR), rA = near(d.xA), rC = near(d.xC);
  const ny = 4, zf = [-1, -.52, 0, .52, 1], ids = {}, body = part(PART.body), key = (i, j, k) => i * 100 + j * 10 + k;
  const N = (i, j, k) => ids[key(i, j, k)], total = xs.length * 15 + (rC - rA + 1) * 5, eng = i => i === iF || i === iF + 1 || false;
  const mBody = (d.mass - 190 * K - 200 - 175) / total;
  xs.forEach((x, i) => { const h = S.H(x), z = Math.max(S.at(S.uAt(x))[1] * .965, d.W * .3); for (let k = 0; k < 3; k++) for (let j = 0; j <= ny; j++) { const isE = eng(i) && j > 0 && j < 4 && k < 2; ids[key(i, j, k)] = W.addNode(x, [d.sill + .02, lerp(d.sill, h, .52), h - .015][k] + (k === 2 ? d.crown * .7 * (1 - zf[j] ** 2) : 0), zf[j] * z * (k === 0 ? .96 : 1), mBody + (isE ? 190 * K / 12 : 0), .035); } });
  for (let i = rA; i <= rC; i++) { const a = (i - rA) / (rC - rA); for (let j = 0; j <= ny; j++) { const p = S.roof(zf[j], a); ids[key(i, j, 3)] = W.addNode(p[0], p[1] - .015, p[2], mBody * .8, .03); } }
  body.n1 = W.nn;
  const bc = []; const cell = (i, j, k) => { const c = [N(i, j, k), N(i + 1, j, k), N(i, j + 1, k), N(i + 1, j + 1, k), N(i, j, k + 1), N(i + 1, j, k + 1), N(i, j + 1, k + 1), N(i + 1, j + 1, k + 1)]; bc.push(c); cells.push(c); cellPart.push(PART.body); };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < 2; k++) cell(i, j, k);
  for (let i = rA; i < rC; i++) for (let j = 0; j < ny; j++) cell(i, j, 2);
  const engine = []; for (const i of [iF, iF + 1]) for (let j = 1; j < 4; j++) for (let k = 0; k < 2; k++) engine.push(N(i, j, k));
  engine.forEach((a, x) => engine.forEach((b, y) => { if (y > x) beam(a, b, 5e6 * K, .3, 9e5, 1e12); }));
  for (const c of bc) for (const [a, b, dg] of PAIRS) {
    const A = at(c[a]), B = at(c[b]), x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, roofy = y > S.H(x) + .05;
    let fy = x > d.xF - q ? 8500 + 5500 * sm(hl, d.xF, x) : x < d.xR + q ? 10500 : 34000; if (roofy) fy = 15000; if (dg === 2) fy *= .55; if (dg === 3) fy *= .4;
    beam(c[a], c[b], (roofy ? 1.6e6 : 2.6e6) * K * (dg === 1 ? 1 : .6), .22, fy * K);
  }
  skin(bc, .42); body.t1 = W.nt;

  // ---- hung panels: two-layer sheets on hinges and latches
  const panels = [], bodyN = body.n1;
  const sheet = (pid, fn, ns, nt, s0, s1, t0, t1, thick, mass, out, link, o = {}) => {
    const p = part(pid), n = [], fs = .02; const cnt = (ns + 1) * (nt + 1) * 2;
    for (let l = 0; l < 2; l++) for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) { const s = lerp(s0, s1, i / ns), t = lerp(t0, t1, j / nt); let nn = normalOf(fn, s, clamp(t, t0 + .01, t1 - .01)); const P = fn(s, t); if (dot(nn, out(P)) < 0) nn = nn.map(x => -x); n.push(W.addNode(...add(P, nn, l ? -thick : -.004), mass / cnt, .02, METAL)); }
    p.n1 = W.nn; const id = (i, j, l) => n[l * (ns + 1) * (nt + 1) + j * (ns + 1) + i], cs = [];
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const c = [id(i, j, 0), id(i + 1, j, 0), id(i, j + 1, 0), id(i + 1, j + 1, 0), id(i, j, 1), id(i + 1, j, 1), id(i, j + 1, 1), id(i + 1, j + 1, 1)]; cs.push(c); cells.push(c); cellPart.push(pid); }
    for (const c of cs) for (const [a, b, dg] of PAIRS) beam(c[a], c[b], o.k || 5e5, .25, (o.fy || 1700) * (dg === 1 ? 1 : .6));
    skin(cs, .07); p.t1 = W.nt;
    const info = { pid, hinge: [], latch: [], seat: [], loose: false, open: false, hinges0: 0 };
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) {
      const kind = link(i / ns, j / nt, i, j); if (!kind) continue; const a = id(i, j, 1), P = at(a), nb = [];
      for (let b = 0; b < bodyN; b++) { const B = at(b); nb.push([Math.hypot(B[0] - P[0], B[1] - P[1], B[2] - P[2]), b]); } nb.sort((x, y) => x[0] - y[0]);
      const [k, fy, fb, mx] = { hinge: [9e5, 5000, 8500, .22], latch: [7e5, 1e12, o.latch || 7000, 9], seat: [2.2e5, 2600, 9000, .6], mount: [5e5, 2600, 3900, .16] }[kind];
      for (const [, b] of nb.slice(0, 4)) { const e = beam(a, b, k * K, .35, fy * K, fb * K, SOLID, 0, mx); if (e >= 0) info[kind === 'mount' ? 'hinge' : kind].push(e); }
    }
    info.hinges0 = info.hinge.length; panels.push(info); return p;
  };
  const upv = () => [0, 1, 0];
  sheet(PART.hood, S.hood, 4, 4, -.98, .98, .015, .985, .06, 17, upv, (s, t, i, j) => t === 1 ? (i !== 2 ? 'hinge' : null) : t === 0 && i > 0 && i < 4 ? 'latch' : (i === 0 || i === 4) ? 'seat' : null, { fy: 1500, latch: 3800 });
  const uT = S.ur * .78, hatch = d.lid === 'hatch', tb = d.tailBumperTop;
  const lidF = (s, t) => t < 1 ? (hatch ? S.rear(s, 1 - t) : S.deck(s, t)) : S.shellR(s * lerp(S.ur, uT, .6), lerp(S.H(-hl + .02), tb + .01, clamp(t - 1, .02, 1)));
  sheet(PART.lid, lidF, 4, 4, -.96, .96, .02, 2, .06, 19, p => hatch ? [-1, .4, 0] : [-.5, .8, 0], (s, t, i, j) => t === 0 ? (i !== 2 ? 'hinge' : null) : t === 1 && i > 0 && i < 4 ? 'latch' : (i === 0 || i === 4) ? 'seat' : null, { fy: 1700 });
  const sx = x => (d.xA - x) / (d.xA - d.xC), sill = d.sill + .08;
  const doorF = (xa, xb, g) => (s, t) => { const x = lerp(xa, xb, s); return t <= 1 ? S.shell(g * S.uAt(x), lerp(sill, S.H(x) - .001, t)) : S.side(clamp(sx(x), .02, 1), t - 1, g); };
  const doors = [[PART.dFR, d.xD0, d.xB, 1], [PART.dFL, d.xD0, d.xB, -1]]; if (d.door2) doors.push([PART.dRR, d.xB, d.xD2, 1], [PART.dRL, d.xB, d.xD2, -1]);
  for (const [pid, xa, xb, g] of doors) sheet(pid, doorF(xa, xb, g), 2, 3, .01, .99, 0, 1.96, .09, 26, () => [0, .1, g], (s, t, i, j) => s === 0 && j < 3 ? 'hinge' : s === 1 && (j === 1 || j === 2) ? 'latch' : 'seat', { fy: 3800, k: 8e5, latch: 6500 });
  const uf = S.uAt(d.xF + S.RA) - .015, ub = S.U - S.uAt(d.xR - S.RA) - .015;
  T.uf = uf; T.ub = ub;
  const outF = p => [p[0] - d.xF, 0, p[2]], outR = p => [p[0] - d.xR, 0, p[2]];
  sheet(PART.bF, (s, t) => S.shell(s * uf, lerp(d.chin, d.bumperTop, t)), 8, 1, -1, 1, 0, 1, .1, 13, outF, () => 'mount', { fy: 2400 });
  sheet(PART.bR, (s, t) => S.shellR(s * ub, lerp(d.chin + .02, tb, t)), 8, 1, -1, 1, 0, 1, .1, 13, outR, () => 'mount', { fy: 2400 });

  // ---- wheels: five-node uprights on double wishbones, toe link and coil-over
  const hub = part(PART.hub), wheels = [], wd = d.W > 1.9 ? .245 : .215, M4 = d.mass / 4 - 45, links = [];
  for (const [ii, xw] of [[iF, d.xF], [iR, d.xR]]) for (const g of [1, -1]) {
    const z = d.W / 2 - wd / 2 - .012, r = d.r, y = r - .012, J = g > 0 ? 3 : 1, O = g > 0 ? 4 : 0, n = (a, b, c) => W.addNode(xw + a, b, g * (z + c), 9, .06, RUBBER);
    const nin = n(0, y, -.09), out = n(0, y, .09), yb = clamp(d.sill + .01, r - .15, r - .04), yt = clamp(W.p[N(ii, J, 1) * 3 + 1] - .02, r + .1, r + .26), t = n(0, yt, -.08), b = n(0, yb, -.08), rr = n(-.15, yb, -.08), all = [nin, out, t, b, rr];
    all.forEach((a, i) => all.forEach((c, j) => { if (j > i) beam(a, c, 3e6, .3); })); 
    const lk = (a, c) => beam(a, c, 2.4e6 * K, .3, 20000 * K, 60000 * K, SOLID, 0, .1);
    const li = [lk(b, N(ii - 1, J, 0)), lk(b, N(ii + 1, J, 0)), lk(t, N(ii - 1, J, 1)), lk(t, N(ii + 1, J, 1)), lk(rr, N(ii + 1, J, 0))];
    const top = N(ii, O, 2), A = at(b), B = at(top), l = Math.hypot(...sub(A, B)), cs = (B[1] - A[1]) / l, ks = 34000 * d.mass / 1450;
    const st = beam(b, top, ks, 3100 * d.mass / 1450, 1e12, 60000 * K, STRUT, l + M4 * 9.81 / (ks * cs) * (d.pre ? d.pre[ii === iF ? 0 : 1] : 1));
    wheels.push({ in: nin, out, top: t, bot: b, rear: rr, side: g, r, r0: r, wd, I: .5 * 22 * r * r * 1.4, w: 0, ang: 0, links: li, strut: st, front: ii === iF, x: xw, z: g * z, y, on: true, drive: 0, brake: 0 });
    links.push(...li.map(e => ({ e, r: .017, m: 'arm' })), { e: st, r: .05, m: 'coil' });
  }
  hub.n1 = W.nn;

  // ---- test dummies: 13-node ragdolls held by belts
  const dummies = [], hipY = clamp(d.yRF - .9, d.sill + .13, d.sill + .5), hipX = Math.min(d.xRF - .28, lerp(d.xA, d.xB, .78));
  for (const g of [-1, 1]) {
    const p = part(10 + (g > 0 ? 1 : 0), { noself: true, dummy: true }), z = g * d.W * .205, lean = d.yRF < 1.25 ? .2 : .1;
    const nd = (x, y, zz, m, r) => W.addNode(hipX + x, hipY + y, z + zz, m, r, FLESH);
    const pl = nd(0, 0, -.1, 10, .1), pr = nd(0, 0, .1, 10, .1), sl = nd(-lean, .5, -.17, 9, .08), sr = nd(-lean, .5, .17, 9, .08), sp = nd(-lean - .06, .3, 0, 9, .1), hd = nd(-lean + .03, .73, 0, 5.5, .11), el = nd(.06, .28, -.24, 2.2, .05), er = nd(.06, .28, .24, 2.2, .05), hl_ = nd(.33, .36, -.13, 1.3, .05), hr = nd(.33, .36, .13, 1.3, .05), kl = nd(.42, .11, -.12, 5, .07), kr = nd(.42, .11, .12, 5, .07), fy_ = Math.max(-.2, d.sill + .1 - hipY), fl = nd(.8, fy_, -.12, 2.5, .06), fr = nd(.8, fy_, .12, 2.5, .06);
    p.n1 = W.nn; const R = (a, b, k = 6e5) => beam(a, b, k, .5);
    for (const [a, b] of [[pl, pr], [sl, sr], [pl, sl], [pr, sr], [pl, sr], [pr, sl], [sp, pl], [sp, pr], [sp, sl], [sp, sr], [sl, el], [sr, er], [el, hl_], [er, hr], [pl, kl], [pr, kr], [kl, fl], [kr, fr]]) R(a, b);
    R(hd, sl, 5e4); R(hd, sr, 5e4); R(hd, sp, 3e4);
    const lim = (a, b, f) => { const A = at(a), B = at(b); beam(a, b, 6e4, .5, 1e12, 1e12, PUSH, Math.hypot(...sub(A, B)) * f); };
    lim(hd, pl, .8); lim(hd, pr, .8); lim(kl, sl, .5); lim(kr, sr, .5); lim(hl_, sl, .5); lim(hr, sr, .5); lim(fl, pl, .55); lim(fr, pr, .55); lim(kl, kr, .5); lim(el, er, .6);
    const belts = []; const bc4 = (a, k, fb, c = 4) => { const P = at(a), nb = []; for (let b = 0; b < bodyN; b++) { const B = at(b); if (B[0] > P[0] + .5) continue; nb.push([Math.hypot(...sub(B, P)), b]); } nb.sort((x, y) => x[0] - y[0]); for (const [, b] of nb.slice(0, c)) belts.push(beam(a, b, k, .5, 3200, fb)); };
    bc4(pl, 9e4, 15000); bc4(pr, 9e4, 15000); bc4(sl, 5e4, 12000); bc4(sr, 5e4, 12000); bc4(sp, 3e4, 9000);
    for (const f of [fl, fr, kl, kr]) for (const b of [N(near(d.xF - q), 1, 0), N(near(d.xF - q), 3, 0), N(near(d.xF - q), 2, 1)]) { const A = at(f), B = at(b); beam(f, b, 8e4, .5, 1e12, 1e12, PUSH, Math.hypot(...sub(A, B)) * .75); }
    for (const [f, k] of [[fl, 5e3], [fr, 5e3], [kl, 4e3], [kr, 4e3], [hl_, 900], [hr, 900]]) { const A = at(f), nb = []; for (let b = 0; b < bodyN; b++) { const B = at(b); nb.push([Math.hypot(...sub(A, B)), b]); } nb.sort((x, y) => x[0] - y[0]); for (const [, b] of nb.slice(0, 5)) { const e = beam(f, b, k, .6, 1e12, 1e12); if (e >= 0) belts.push(e); } } // muscle tone
    for (const f of [hd, fl, fr, hl_, hr]) for (const j of [1, 3]) for (const i of [rA, Math.min(rA + 2, rC)]) { const b = N(i, j, 3); beam(f, b, 3e4, .5, 1e12, 1e12, PUSH, f === hd ? .13 : .3); }
    dummies.push({ nodes: { pl, pr, sl, sr, sp, hd, el, er, hl: hl_, hr, kl, kr, fl, fr }, belts, part: p.id, seatZ: z });
  }
  return Object.assign(T, { S, N, xs, iF, iR, rA, rC, panels, wheels, links, dummies, wd, hipX, hipY, sx, sill, uT, hatch, doors, engine, bodyN, cabin: [N(near(d.xB), 0, 0), N(near(d.xB), 4, 0), N(near(d.xB), 2, 0), N(near(d.xB), 0, 1), N(near(d.xB), 4, 1)] });
}

function mesh(T) {
  const { S, d, sill, sx, uT, hatch, uf, ub, wd } = T, g = new Geo(), { hl, H, RA, U, uAt } = S, B = PART.body, panes = [], atts = [null], G = .0035;
  const att = (name, price, thr, m = 3) => { atts.push({ name, price, thr, m }); return atts.length - 1; };
  const sh = (fn, a0, a1, ylo, yhi, ns, nt, o = {}) => { const f = (s, t) => { const u = lerp(a0, a1, s), x = (fn === S.shell ? S.at(Math.abs(u)) : S.at(U - Math.abs(u)))[0], a = typeof ylo === 'function' ? ylo(x) : ylo, b = typeof yhi === 'function' ? yhi(x) : yhi, y = lerp(a, b, t); const p = fn(u, y); if (o.in) { const n = normalOf(fn, u, clamp(y, d.sill + .02, H(x) - .02), .02, .01), c = [p[0] - T.d.xF * .3 * Math.sign(p[0]), 0, p[2]], q = dot(n, c) < 0 ? 1 : -1; return add(p, n, q * o.in); } return p; }; return g.patch(f, ns, nt, { out: p => [p[0] * (Math.abs(p[0]) > hl - d.noseLen ? 1 : .02), .02, p[2]], flange: .025, ...o }); };
  const pane = (kind, part, fn, r, size, price, name) => { const id = panes.length + 1; panes.push({ id, kind, part, fn, r, size, price, name }); return id; };
  const archY = xw => x => { const q = RA * RA - (x - xw) ** 2; return d.r + Math.sqrt(Math.max(0, q)); };
  const bt = d.bumperTop, tb = d.tailBumperTop, top = x => H(x), sides = [1, -1];
  const uF1 = uAt(d.xF + RA), uF2 = uAt(d.xF - RA), uD0 = uAt(d.xD0), uB = uAt(d.xB), uD2 = uAt(d.xD2), uR1 = uAt(d.xR + RA), uR2 = uAt(d.xR - RA);
  const ease = t => .5 - .5 * Math.cos(Math.PI * t);

  // ---- outer skin
  for (const s of sides) {
    g.on(B).mat('paint');
    sh(S.shell, s * uF1, s * uF2, archY(d.xF), top, 22, 9, { ease }); sh(S.shell, s * uF2, s * (uD0 - G), sill, top, 4, 14);
    const uL = uF1 - .06;
    sh(S.shell, s * uL, s * uF1, bt + G, top, 4, 7);
    const qx = d.door2 ? uD2 : uB; sh(S.shell, s * (qx + G), s * uR1, sill, top, 6 + Math.round((uR1 - qx) * 8), 14); sh(S.shell, s * uR1, s * uR2, archY(d.xR), top, 22, 9, { ease }); sh(S.shell, s * uR2, s * (U - S.ur * 1.12), tb + G, top, 6, 7);
    g.mat('plastic'); sh(S.shell, s * uF2, s * uR1, d.sill - .02, sill - G, 16, 2);
    // wheel-arch liners
    g.mat('under'); for (const xw of [d.xF, d.xR]) g.patch((a, t) => { const q = lerp(-.12, Math.PI + .12, a), z = d.W / 2 * .96; return [xw + Math.cos(q) * (RA + .008), d.r + Math.sin(q) * (RA + .008), s * lerp(z, z - .36, t)]; }, 16, 1, { out: p => [xw - p[0], d.r - p[1], 0] });
    for (const xw of [d.xF, d.xR]) g.patch((a, t) => { const q = lerp(-.12, Math.PI + .12, a); return [xw + Math.cos(q) * RA * t, d.r + Math.sin(q) * RA * t, s * (d.W / 2 * .96 - .36)]; }, 16, 2, { out: () => [0, 0, s] });
    if (d.lid !== 'x') { // arch lip trim
      g.mat(d.name.includes('Landlord') ? 'plastic' : 'paint');
      if (d.name.includes('Landlord')) for (const xw of [d.xF, d.xR]) g.patch((a, t) => { const q = lerp(-.1, Math.PI + .1, a), R = RA + lerp(-.004, .055, t), x = xw + Math.cos(q) * R, y = d.r + Math.sin(q) * R, p = S.shell(s * uAt(x), Math.max(y, d.sill)); return [x, y, p[2] + s * .012]; }, 20, 1, { out: () => [0, 0, s], flange: .02 });
    }
  }
  // front face
  const lampTop = x => H(x) - .055 - .03 * sm(0, 1, (H(hl) - bt) / .3), uG = Math.min(.42, S.uh * .52), uH0 = uG + .035, uH1 = uF1 - .06, c0 = d.chin + .075, c1 = bt - .13;
  g.on(B).mat('paint'); sh(S.shell, -uH1, uH1, x => lampTop(x) + G, top, 44, 5);
  for (const s of sides) { g.mat('paint'); sh(S.shell, s * uG, s * uH0, bt + G, lampTop, 2, 4); }
  const aG = att('Radiator grille', 320, .5, 3);
  g.on(PART.bF, aG).mat('ink'); sh(S.shell, -uG, uG, bt + G, lampTop, 20, 3, { in: .05 });
  g.mat('chrome'); for (let i = 0; i < 4; i++) { const y = lerp(bt + .02, lampTop(hl) - .012, i / 3); g.tube(Array.from({ length: 15 }, (_, k) => add(S.shell(lerp(-uG, uG, k / 14), y), [-.012, 0, 0])), .0045, 5); }
  g.ball(add(S.shell(.001, lerp(bt, lampTop(hl), .5)), [.0, 0, 0]), .036, 12, .4);
  g.on(PART.bF).mat('plastic'); sh(S.shell, -uf, uf, d.chin, c0, 40, 2); g.mat('paint'); sh(S.shell, -uf, uf, c1, bt - G, 48, 5);
  const uI = S.uh * .72; for (const s of sides) { sh(S.shell, s * uI, s * uf, c0, c1, 14, 4); }
  g.mat('ink'); sh(S.shell, -uI, uI, c0, c1, 24, 3, { in: .06 }); g.mat('plastic'); for (let i = 0; i < 3; i++) { const y = lerp(c0, c1, (i + .5) / 3); g.tube(Array.from({ length: 13 }, (_, k) => add(S.shell(lerp(-uI, uI, k / 12), y), [-.02, 0, 0])), .008, 5); }
  for (const s of sides) { const p = S.shell(s * uI * .86, (c0 + c1) / 2); g.mat('chrome').lathe(add(p, [-.03, 0, 0]), [1, 0, 0], [[0, .045], [.025, .045], [.025, .036], [.0, .02]], 18, true); g.mat('head').ball(add(p, [-.022, 0, 0]), .026, 10, .5); }
  { const aP = att('Number plate', 25, .22, .4); g.on(PART.bF, aP).mat('plate'); const p = S.shell(0, c1 + .05); g.box([p[0] + .012, c1 + .055, 0], [.01, .1, .46]); g.mat('ink'); for (let i = 0; i < 7; i++) if (i !== 3) { const z = -.17 + i * .056; g.box([p[0] + .018, c1 + .055 + (i % 2 ? .012 : 0), z], [.004, i % 2 ? .032 : .058, .012]); g.box([p[0] + .018, c1 + .055 + (i % 3 - 1) * .022, z + .012], [.004, .012, .032]); } }
  // headlamps: housing, projector, light bar and a clear cover that can shatter
  const lampIds = [];
  for (const s of sides) {
    const a0 = s * (uH0 + G), a1 = s * (uH1 - G); g.on(B).mat('ink'); sh(S.shell, a0, a1, bt + G, x => lampTop(x), 12, 3, { in: .07 }); g.mat('gloss'); 
    for (const f of [.3, .62]) { const u = lerp(a0, a1, f), x = S.at(Math.abs(u))[0], y = lerp(bt, lampTop(x), .52), r = Math.min(.046, (lampTop(x) - bt) * .34), p = add(S.shell(u, y), [-.045, 0, -s * .012]); g.mat('chrome').lathe(p, [1, 0, s * .12], [[-.02, r * .5], [.02, r * 1.05], [.026, r * 1.12], [.02, r * 1.2]], 18); g.mat('head').ball(add(p, [.004, 0, 0]), r * .8, 12, .55); }
    g.mat('head').tube(Array.from({ length: 10 }, (_, k) => { const u = lerp(a0, a1, .04 + .92 * k / 9), x = S.at(Math.abs(u))[0]; return add(S.shell(u, lampTop(x) - .022), [-.022, 0, -s * .012]); }), .006, 5);
    g.mat('amber').tube(Array.from({ length: 5 }, (_, k) => { const u = lerp(a0, a1, .5 + .3 * k / 4); return add(S.shell(u, bt + .03), [-.022, 0, -s * .02]); }), .007, 5);
    const F = (q, t) => { const u = lerp(a0, a1, q), x = S.at(Math.abs(u))[0]; return S.shell(u, lerp(bt + G, lampTop(x) - G, t)); }; lampIds.push(pane('lamp', B, F, [0, 1, 0, 1], .07, 480, 'Headlamp'));
  }
  // bonnet and cowl
  g.on(PART.hood).mat('paint'); g.patch((s, a) => S.hood(s, a), 26, 20, { s0: -.992, s1: .992, t0: .006, t1: .994, out: () => [0, 1, 0], flange: .025 }); g.mat('under'); g.patch((s, a) => add(S.hood(s, a), [0, -.028 - .012 * (Math.sin(s * 9) * Math.sin(a * 9) > 0 ? 1 : 0), 0]), 18, 12, { s0: -.95, s1: .95, t0: .04, t1: .96, out: () => [0, -1, 0] });
  if (d.name.includes('Stiletto')) { g.mat('ink'); for (const s of sides) for (let i = 0; i < 4; i++) { const p = S.hood(s * .42, .52 + i * .06); g.box(add(p, [0, .004, 0]), [.018, .008, .2]); } }
  g.on(B).mat('plastic'); g.patch((s, t) => { const a = S.hood(s, .994), b = S.front(s, .03); return add(mix(a, b, t), [0, -.012, 0]); }, 20, 2, { s0: -1, s1: 1, out: () => [0, 1, 0] });
  { const aW = att('Wiper', 38, .3, .3); for (const z0 of [-.55, .08]) { g.on(B, aW).mat('ink'); const p0 = add(S.front(z0, .02), [.02, .012, 0]), p1 = add(S.front(z0 + .42, .07), [.02, .014, 0]); g.tube([p0, p1], .007, 5); g.tube([add(S.front(z0 + .12, .05), [.015, .016, 0]), add(S.front(z0 + .74, .1), [.015, .016, 0])], .005, 4); } }

  // ---- greenhouse
  const sA = .075, sC = d.cPil, sB = sx(d.xB), cargoB = d.cargo ? sB - .012 : sB, FT = .925;
  const gl = (s, t) => t;
  g.on(B); g.mat('paint'); g.patch((s, a) => S.roof(s, a), 18, 16, { s0: -1, s1: 1, out: () => [0, 1, 0] });
  for (const s of sides) {
    const sd = (a, t) => S.side(a, t, s), O = { out: () => [0, .1, s], flange: .02 };
    g.on(B).mat('paint'); g.patch(sd, 2, 10, { s0: 0, s1: sA - .03, ...O }); g.patch(sd, 14, 10, { s0: Math.max(sC, sB + .012), s1: 1, ...O }); g.patch((q, t) => S.front(s * lerp(.915, 1, q), t), 2, 10, { out: () => [1, .6, 0] });
    if (!hatch) g.patch((q, t) => S.rear(s * lerp(.88, 1, q), t), 2, 10, { out: () => [-1, .6, 0] });
    g.mat('gloss'); g.patch(sd, 20, 1, { s0: sA, s1: sC, t0: .0, t1: .035, out: () => [0, .1, s] });
    g.mat('plastic'); g.tube(Array.from({ length: 14 }, (_, i) => add(S.side(i / 13, 1, s), [0, .004, 0])), .009, 5);
    // inner pillar
    g.mat('dash'); g.tube([.0, .3, .6, .95].map(t => add(S.side(sB, t, s), [0, 0, -s * .05])), .035, 6);
    const D1 = s > 0 ? PART.dFR : PART.dFL, D2 = s > 0 ? PART.dRR : PART.dRL, frame = (P, a, b) => { g.on(P).mat('paint'); g.patch(sd, 10, 1, { s0: a, s1: b, t0: FT, t1: .992, ...O }); };
    const win = (P, a, b, nm) => pane('side', P, sd, [a, b, .035, FT], .062, 340, nm);
    frame(D1, sA - .028, sB - .003); g.patch(sd, 1, 8, { s0: sA - .028, s1: sA, t0: 0, t1: FT, ...O }); g.mat('gloss'); g.patch(sd, 1, 8, { s0: sB - .028, s1: sB - .003, t0: 0, t1: FT, ...O });
    win(D1, sA, sB - .028, 'Front side window');
    if (sC > sB + .05) { const P2 = d.door2 ? D2 : B; frame(P2, sB + .003, sC - .003); g.on(P2).mat('gloss'); g.patch(sd, 1, 8, { s0: sB + .003, s1: sB + .028, t0: 0, t1: FT, ...O }); g.patch(sd, 1, 8, { s0: sC - .02, s1: sC - .003, t0: 0, t1: FT, ...O }); win(P2, sB + .028, sC - .02, 'Rear side window'); }
    // ---- doors
    const door = (P, xa, xb) => {
      g.on(P).mat('paint'); const ua = uAt(xa) + G, ubb = uAt(xb) - G; sh(S.shell, s * ua, s * ubb, sill + G, top, 14, 16);
      g.mat('dash'); sh(S.shell, s * (ua + .04), s * (ubb - .04), sill + .05, x => H(x) - .05, 8, 5, { in: .085, out: () => [0, 0, -s] });
      g.mat('cloth'); { const p = S.shell(s * lerp(ua, ubb, .5), lerp(sill, H(xa), .62)); g.box([p[0], p[1], p[2] - s * .11], [(ubb - ua) * .6, .05, .06]); }
      const xh = lerp(xa, xb, .86), p = S.shell(s * uAt(xh), lerp(sill, H(xh), .8)); g.mat('gloss').box([p[0], p[1], p[2] + s * .001], [.2, .05, .012]); g.mat('chrome').tube([[p[0] + .1, p[1], p[2] + s * .004], [p[0] + .07, p[1] + .004, p[2] + s * .03], [p[0] - .07, p[1] + .004, p[2] + s * .03], [p[0] - .1, p[1], p[2] + s * .004]], .011, 6);
    };
    door(D1, d.xD0, d.xB); if (d.door2) door(D2, d.xB, d.xD2);
    // mirror
    const aM = att('Door mirror', 210, .2, 1.4), mz = S.zb(d.xA - .12), mc = [d.xA - .14, H(d.xA) + .12, s * (mz + .16)]; T.mir = T.mir || {}; T.mir[D1] = aM; g.on(B, aM).mat('plastic').tube([[d.xA - .16, H(d.xA) + .02, s * mz], [mc[0], mc[1] - .05, mc[2] - s * .06]], .02, 6); g.mat('paint').lathe(mc, [1, 0, 0], [[-.045, .092], [-.03, .1], [0, .1], [.03, .09], [.05, .072], [.064, .045], [.07, .02], [.071, .001]].map(([a, r]) => [a, r]), 18); g.mat('chrome').lathe(mc, [-1, 0, 0], [[.04, .097], [.041, .001]], 18, true);
  }
  g.on(B).mat('gloss'); g.patch(S.front, 20, 1, { s0: -.915, s1: .915, t0: 0, t1: .04, out: () => [1, .6, 0] }); g.patch(S.front, 20, 1, { s0: -.915, s1: .915, t0: .95, t1: 1, out: () => [1, .6, 0] });
  pane('screen', B, S.front, [-.915, .915, .04, .95], .085, 780, 'Windscreen');
  { const P = hatch ? PART.lid : B, a = hatch ? .9 : .88; g.on(P).mat(hatch ? 'paint' : 'gloss'); g.patch(S.rear, 20, 1, { s0: -a, s1: a, t0: hatch ? .9 : .94, t1: .996, out: () => [-1, .6, 0], flange: .02 }); g.patch(S.rear, 20, 1, { s0: -a, s1: a, t0: 0, t1: .05, out: () => [-1, .6, 0] }); if (hatch) for (const s of sides) g.patch((q, t) => S.rear(s * lerp(a, .995, q), t), 2, 10, { t1: .996, out: () => [-1, .6, 0], flange: .02 }); pane('side', P, S.rear, [-a, a, .05, hatch ? .9 : .94], .062, 520, 'Rear screen'); }

  // ---- tail
  g.on(PART.lid).mat('paint'); g.patch(S.deck, 24, hatch ? 3 : 10, { s0: -.992, s1: .992, t0: .01, t1: .996, out: () => [0, 1, 0], flange: .02 }); const yTL = tb + (H(-hl) - tb) * .34, tlT = x => H(x) - .05 - (H(-hl) - tb) * .1;
  sh(S.shellR, -uT, uT, tb + G, top, 30, 8, { out: () => [-1, 0, 0] });
  { const yb = lerp(yTL, tlT(-hl), .5); g.mat('chrome').tube(Array.from({ length: 17 }, (_, k) => add(S.shellR(lerp(-uT * .94, uT * .94, k / 16), yb + .035), [-.004, 0, 0])), .008, 6); const q = S.shellR(.001, yb - .03); g.ball([q[0] - .002, yb - .035, 0], .034, 12, .4); g.mat('ink'); for (let i = 0; i < 5; i++) { const u = uT * (.5 + i * .075), e = S.shellR(u, yb - .035); g.box([e[0] - .004, yb - .035, e[2]], [.01, .036, .008 + (i % 2) * .012]); }
    const t = S.rear(0, .97); g.mat('tail').box([t[0] - .012, t[1] - .02, 0], [.02, .016, .26]); }
  for (const s of sides) {
    const a0 = s * (uT + G), a1 = s * S.ur * 1.12; g.on(B).mat('paint'); const O = { out: p => [-1, 0, p[2]] }; sh(S.shellR, a0, a1, tlT, top, 6, 3, O); sh(S.shellR, a0, a1, tb + G, yTL, 6, 3, O);
    g.mat('ink'); sh(S.shellR, a0, a1, yTL, tlT, 8, 2, { in: .05, ...O }); g.mat('tail'); for (let i = 0; i < 3; i++) g.tube(Array.from({ length: 8 }, (_, k) => { const u = lerp(a0, a1, .06 + .88 * k / 7), x = S.at(U - Math.abs(u))[0]; return add(S.shellR(u, lerp(yTL, tlT(x), .2 + i * .3)), [.02, 0, -s * .015]); }), .012, 6);
    const F = (q, t) => { const u = lerp(a0, a1, q), x = S.at(U - Math.abs(u))[0]; return S.shellR(u, lerp(yTL + G, tlT(x) - G, t)); }; lampIds.push(pane('tail', B, F, [0, 1, 0, 1], .06, 290, 'Tail lamp'));
  }
  if (d.spoiler) { const aS = att('Rear wing', 2900, .3, 5), y = H(-hl + .25) + .17, x = -hl + .2; g.on(PART.lid, aS).mat('paint'); g.patch((s, t) => { const a = t * Math.PI * 2, z = lerp(-.78, .78, s); return [x + Math.cos(a) * .13 - .02 * (2 * s - 1) ** 2, y + Math.sin(a) * .016 + Math.cos(a) * -.018 - .03 * (2 * s - 1) ** 4, z]; }, 20, 12, { out: p => [0, p[1] - y, 0] }); for (const z of [-.45, .45]) g.mat('gloss').box([x + .02, y - .1, z], [.13, .19, .014]); for (const z of [-.78, .78]) g.box([x, y - .01, z], [.29, .1, .01]); g.on(B).mat('tail').tube(Array.from({ length: 15 }, (_, k) => add(S.shellR(lerp(-uT, uT, k / 14), lerp(yTL, tlT(-hl), .7)), [-.004, 0, 0])), .008, 5); }
  g.on(PART.bR).mat('paint'); sh(S.shellR, -ub, ub, d.chin + .16, tb - G, 44, 6, { out: outR => [outR[0] - d.xR, 0, outR[2]] }); g.mat('plastic'); sh(S.shellR, -ub, ub, d.chin + .02, d.chin + .16 - G, 40, 3, { out: p => [p[0] - d.xR, 0, p[2]] });
  g.mat('ink'); sh(S.shellR, -ub * .42, ub * .42, d.chin + .03, d.chin + .15, 20, 2, { in: -.006, flange: 0, out: p => [-1, 0, 0] }); g.mat('plastic'); for (const z of [-.36, -.18, 0, .18, .36]) { const q = S.shellR(Math.sign(z || 1) * Math.max(.001, Math.abs(z)), d.chin + .08); g.box([q[0] - .004, d.chin + .085, q[2]], [.06, .1, .012]); } g.mat('tail'); for (const s of sides) g.tube([0, 1, 2, 3].map(k => add(S.shellR(s * ub * (.52 + k * .05), d.chin + .2), [-.004, 0, 0])), .013, 6);
  { const aP = att('Number plate', 25, .22, .4), p = S.shellR(.001, tb - .09); g.on(PART.bR, aP).mat('yellow').box([p[0] - .012, tb - .09, 0], [.01, .1, .46]); g.mat('ink'); for (let i = 0; i < 7; i++) if (i !== 3) g.box([p[0] - .018, tb - .09, -.17 + i * .056], [.004, .055, i % 2 ? .012 : .03]); }
  if (d.rails) for (const s of sides) { const a = att('Roof rail', 260, .35, 2.5); g.on(B, a).mat('alloy').tube([.08, .12, .5, .88, .92].map((t, i) => add(S.side(t, 1, s), [0, i % 4 ? .055 : .0, -s * .05])), .014, 6); }
  g.on(B).mat('ink').tube([S.roof(0, .92), add(S.roof(0, .92), [-.05, .13, 0])], .004, 4);

  // ---- under the skin: tub, engine bay, driveline, cabin
  const fl = d.sill + .03, fwX = d.xF - .3, zi = d.W / 2 - .1, hy = H(d.xF); g.on(B).mat('under');
  g.box([(hl - .25 - hl + .25) / 2, fl, 0], [d.L - .55, .03, d.W * .56]); g.box([(d.xF - RA + d.xR + RA) / 2, fl, 0], [d.xF - d.xR - 2 * RA - .04, .035, d.W * .9]);
  g.box([d.xA + .02, (fl + H(d.xA)) / 2, 0], [.03, H(d.xA) - fl - .03, d.W * .84]); for (const s of sides) { { const xe = Math.min(hl - .4, d.xF + .3), z = s * (d.W / 2 - .3); g.patch((a, t) => { const x = lerp(d.xA, xe, a); return [x, lerp(fl + .12, H(x) - .07, t), z]; }, 8, 1, { out: () => [0, 0, s] }); } g.box([(-hl + .2 + d.xR + .3) / 2, (fl + H(d.xR)) / 2, s * zi * .62], [d.xR + .3 + hl - .2, H(d.xR) - fl - .1, .02]); }
  if (!d.cargo && !hatch) g.box([d.xC + .1, (fl + H(d.xC)) / 2, 0], [.03, H(d.xC) - fl - .06, d.W * .8]);
  // radiator pack and crash beam
  const ry = H(hl - .33) - .09; g.mat('iron').box([hl - .33, (fl + .06 + ry) / 2, 0], [.05, ry - fl - .06, d.W * .52]); g.mat('steel'); for (let i = 0; i < 9; i++) g.box([hl - .3, fl + .1 + i * (ry - fl - .14) / 8, 0], [.012, .008, d.W * .5]); g.box([hl - .2, bt - .07, 0], [.05, .1, d.W * .68]); g.box([-hl + .17, tb - .09, 0], [.05, .1, d.W * .66]);
  // engine
  const ex = d.xF - .1, ey = fl + .1, eh = Math.min(.5, hy - ey - .1); g.mat('iron').box([ex, ey + eh * .3, 0], [.52, eh * .6, .3]); g.mat('steel').box([ex, ey + eh * .72, 0], [.5, eh * .24, .34]); g.mat(d.price > 9e4 ? 'red' : 'plastic').box([ex, ey + eh * .92, 0], [.46, eh * .16, .24]);
  g.mat('chrome'); for (let i = 0; i < 4; i++) { const x = ex - .17 + i * .115; g.mat('copper').tube([[x, ey + eh * .72, .16], [x, ey + eh * .7, .25], [x - .02, ey + eh * .4, .28], [ex - .2, ey + eh * .22, .28]], .019, 7); g.mat('alloy').tube([[x, ey + eh * .78, -.16], [x, ey + eh * .92, -.26], [x, ey + eh * .8, -.33]], .021, 7); g.mat('ink').ball([x, ey + eh * 1.02, 0], .018, 6); }
  g.mat('alloy').tube([[ex - .22, ey + eh * .8, -.33], [ex + .2, ey + eh * .8, -.33]], .045, 10); for (const [y, z, r] of [[.25, 0, .075], [.6, .08, .05], [.62, -.09, .045]]) g.mat('steel').lathe([ex + .27, ey + eh * y, z], [1, 0, 0], [[0, r], [.015, r * .86], [.03, r], [.03, .01]], 18, true);
  g.mat('rubber').tube([[ex + .3, ey + eh * .8, .1], [ex + .42, ey + eh * .85, .16], [hl - .36, ey + eh * .8, .2]], .024, 8); g.tube([[ex + .3, ey + eh * .2, -.1], [hl - .36, ey + .08, -.2]], .024, 8);
  g.mat('iron').box([d.xF - .5, fl + .1, 0], [.42, .2, .24]);
  { const a = att('Battery', 140, .7, 9); g.on(B, a).mat('ink').box([d.xF - .32, hy - .2, -d.W * .27], [.17, .17, .22]); g.mat('red').box([d.xF - .28, hy - .105, -d.W * .27 - .07], [.03, .02, .03]); g.mat('blue').box([d.xF - .28, hy - .105, -d.W * .27 + .07], [.03, .02, .03]); }
  { const a = att('Air filter', 85, .6, 2); g.on(B, a).mat('plastic').box([d.xF + .12, hy - .17, -d.W * .26], [.24, .13, .2]); g.tube([[d.xF, hy - .17, -d.W * .2], [d.xF - .06, hy - .16, -.3]], .035, 8); }
  g.on(B).mat('blue').box([d.xF + .02, hy - .2, d.W * .27], [.14, .13, .13]); g.mat('red').cyl([d.xF + .02, hy - .135, d.W * .27], [d.xF + .02, hy - .115, d.W * .27], .025, 10);
  // driveline and exhaust
  g.mat('steel').cyl([d.xF - .7, fl + .02, 0], [d.xR + .1, fl + .02, 0], .032, 8); g.mat('iron').ball([d.xR, fl + .06, 0], .11, 10); g.mat('steel').cyl([d.xR, d.r, -zi + .1], [d.xR, d.r, zi - .1], .02, 8); g.cyl([d.xF, d.r, -zi + .1], [d.xF, d.r, zi - .1], .018, 8);
  { const a = att('Exhaust', 640, .85, 14); g.on(B, a).mat('rust').tube([[ex - .2, ey + eh * .2, .28], [d.xF - .6, fl - .03, .24], [d.xR + .5, fl - .035, .24], [d.xR - .1, fl + .03, .3], [-hl + .3, fl + .02, .42]], .026, 8); g.mat('steel').tube([[d.xR + .75, fl - .045, .24], [d.xR + .7, fl - .045, .24], [d.xR + .4, fl - .045, .24], [d.xR + .35, fl - .045, .24]], [.03, .075, .075, .03], 12); g.mat('chrome'); for (const z of d.spoiler ? [.42, .52] : [.42]) g.tube([[-hl + .32, fl + .02, z], [-hl + .02, fl + .015, z]], .036, 12, false); }
  // cabin
  const seat = (x, z, wdt = .46) => { const y = T.hipY - .13; g.mat(d.spoiler ? 'leather' : 'cloth'); g.box([x + .13, y, z], [.5, .13, wdt], 0, .1); g.box([x - .2, y + .33, z], [.13, .62, wdt * .94], 0, .2); for (const s of sides) { g.box([x - .16, y + .28, z + s * wdt * .45], [.17, .5, .07], 0, .2); g.box([x + .15, y + .06, z + s * wdt * .47], [.42, .09, .06], 0, .1); } g.box([x - .3, y + .74, z], [.08, .17, .24], 0, .2); g.mat('steel').cyl([x - .27, y + .6, z - .06], [x - .27, y + .7, z - .06], .008, 5); g.cyl([x - .27, y + .6, z + .06], [x - .27, y + .7, z + .06], .008, 5); };
  g.on(B); for (const s of sides) seat(T.hipX, s * d.W * .205); if (d.seatRows > 1) { for (const s of sides) seat(Math.max(T.hipX - .88, d.xR + .25), s * d.W * .19, .5); } 
  const dy = H(d.xA) - .06, dx = d.xA - .16; g.mat('dash').patch((s, t) => { const a = lerp(-.2, 1.9, t), z = lerp(-1, 1, s); return [dx + .1 - Math.sin(a) * .22 - (1 - z * z) * .0 + .06, dy - .15 + Math.cos(a) * .17, z * S.zb(d.xA) * .95]; }, 16, 8, { out: p => [-1, 1, 0] });
  g.mat('head'); g.mat(['#0a2a3a', .1, 0, 1, 0, 3]).box([dx - .1, dy - .07, 0], [.02, .13, .24]); const wc = [T.hipX + .46, T.hipY + .3, -d.W * .205], ax = norm([-.88, .48, 0]);
  { const ring = Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 2, e2 = norm(cross(ax, [0, 0, 1])); return add(add(wc, [0, 0, 1], Math.cos(a) * .18), e2, Math.sin(a) * .18); }); g.mat('ink').tube(ring, .015, 7, false); g.ball(wc, .055, 10, .6); for (const k of [0, 12, 18]) g.tube([wc, ring[k]], .013, 5); g.mat('dash').cyl(wc, add(wc, ax, -.38), .028, 8); }
  g.mat('ink').cyl([T.hipX + .3, fl + .1, 0], [T.hipX + .28, fl + .32, 0], .012, 6); g.ball([T.hipX + .28, fl + .33, 0], .026, 8); g.mat('dash').box([T.hipX + .15, fl + .1, 0], [.75, .16, .2]);
  g.patch((s, a) => add(S.roof(s, a), [0, -.035, 0]), 8, 6, { s0: -.97, s1: .97, t0: .03, t1: .97, out: () => [0, -1, 0] });
  if (d.cargo) { g.mat(['#c08a4e', .85, 0, 0, 0, 0]); for (let i = 0; i < 9; i++) { const a = att('Bread crate', 34, .16, 4); g.on(B, a).mat(['#c08a4e', .85, 0, 0, 0, 0]); const c = [-.55 - (i % 3) * .5, fl + .22 + (i / 3 | 0) * .36, (i * 7 % 3 - 1) * .5]; g.box(c, [.42, .28, .42]); g.mat(['#d9a860', .9, 0, 0, 0, 0]); for (let k = 0; k < 3; k++) g.ball(add(c, [-.12 + k * .12, .15, 0]), .08, 7); } }

  // ---- glazing sheets
  const glass = new Geo(); for (const p of panes) { const [a, b, c, e] = p.r, w = Math.hypot(...sub(p.fn(a, .5 * (c + e)), p.fn(b, .5 * (c + e)))), h = Math.hypot(...sub(p.fn((a + b) / 2, c), p.fn((a + b) / 2, e))); p.w = w; p.h = h; glass.on(p.part, 0, p.id).mat(p.kind === 'tail' ? 'tail' : 'glass'); const c0_ = p.fn((a + b) / 2, (c + e) / 2); glass.patch(p.fn, Math.max(4, Math.ceil(w / .09)), Math.max(3, Math.ceil(h / .09)), { s0: a, s1: b, t0: c, t1: e, out: q => [q[0] * (p.kind === 'side' && Math.abs(c0_[2]) > .3 ? .05 : 1), .3, q[2]] }); }
  return { g, glass, panes, atts };
}

// ---- embed any point of the rest shape in the nearest lattice cell of its part (inverse trilinear map)
function embedder(T) {
  const { W, cells, cellPart } = T, by = {}; const P = i => [W.p[i * 3], W.p[i * 3 + 1], W.p[i * 3 + 2]];
  cells.forEach((c, i) => { const q = c.map(P), g = q.reduce((s, x) => add(s, x, .125), [0, 0, 0]); (by[cellPart[i]] ||= []).push({ i, q, g }); });
  const evalC = (q, s, t, u) => { const w = [(1 - s) * (1 - t) * (1 - u), s * (1 - t) * (1 - u), (1 - s) * t * (1 - u), s * t * (1 - u), (1 - s) * (1 - t) * u, s * (1 - t) * u, (1 - s) * t * u, s * t * u], o = [0, 0, 0]; for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) o[k] += q[i][k] * w[i]; return o; };
  const jac = (q, s, t, u) => { const S = 1 - s, X = 1 - t, Y = 1 - u, A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0]; for (let k = 0; k < 3; k++) { const a = q[0][k], b = q[1][k], c = q[2][k], d = q[3][k], e = q[4][k], f = q[5][k], g = q[6][k], h = q[7][k]; A[k] = (b - a) * X * Y + (d - c) * t * Y + (f - e) * X * u + (h - g) * t * u; B[k] = (c - a) * S * Y + (d - b) * s * Y + (g - e) * S * u + (h - f) * s * u; C[k] = (e - a) * S * X + (f - b) * s * X + (g - c) * S * t + (h - d) * s * t; } return [A, B, C]; };
  const find = (p, part) => {
    const L = by[part] || by[0]; const near = []; for (const c of L) { const d = (c.g[0] - p[0]) ** 2 + (c.g[1] - p[1]) ** 2 + (c.g[2] - p[2]) ** 2; if (near.length < 7) { near.push([d, c]); near.sort((a, b) => a[0] - b[0]); } else if (d < near[6][0]) { near[6] = [d, c]; near.sort((a, b) => a[0] - b[0]); } }
    let best = null, be = 1e9;
    for (const [, c] of near) { let s = .5, t = .5, u = .5; for (let k = 0; k < 7; k++) { const e = sub(p, evalC(c.q, s, t, u)); if (Math.abs(e[0]) + Math.abs(e[1]) + Math.abs(e[2]) < 2e-5) break; const [a, b, d] = jac(c.q, s, t, u), bd = cross(b, d), det = dot(a, bd) || 1e-9; s += clamp(dot(e, bd) / det, -.7, .7); t += clamp(dot(e, cross(d, a)) / det, -.7, .7); u += clamp(dot(e, cross(a, b)) / det, -.7, .7); s = clamp(s, -2, 3); t = clamp(t, -2, 3); u = clamp(u, -7, 8); } const o = Math.max(0, -s, s - 1) + Math.max(0, -t, t - 1) + Math.max(0, -u, u - 1) + Math.hypot(...sub(p, evalC(c.q, s, t, u))) * 5; if (o < be) { be = o; best = [c.i, s, t, u, c]; } if (o < 1e-4) break; }
    return best;
  };
  return { find, jac };
}

const cache = {};
export function template(key, d) {
  if (cache[key]) return cache[key];
  const S = surfaces(d), T = structure(d, S), M = mesh(T), E = embedder(T);
  const bake = g => {
    const n = g.part.length, cell = new Float32Array(n), stu = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const p = [g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]], q = E.find(p, g.part[i]), J = E.jac(q[4].q, q[1], q[2], q[3]), N = [g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2]]; cell[i] = q[0]; for (let k = 0; k < 3; k++) { stu[i * 3 + k] = q[k + 1]; nor[i * 3 + k] = dot(J[k], N); } }
    return { n, cell, stu, nor, P: new Float32Array(g.P), N: new Float32Array(g.N), C: new Float32Array(g.C), M: new Float32Array(g.M), I: new Float32Array(g.I), U: new Float32Array(g.U), idx: new Uint32Array(g.idx) };
  };
  T.solid = bake(M.g); T.glass = bake(M.glass); T.panes = M.panes; T.atts = M.atts; T.find = E.find;
  M.atts.forEach((a, id) => { // rest box and anchor nodes of every detachable part
    if (!a) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let v = 0; for (let i = 0; i < T.solid.n; i++) if (T.solid.I[i * 3] === id) { for (let k = 0; k < 3; k++) { const x = T.solid.P[i * 3 + k]; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } v = M.g.part[i]; }
    a.id = id; a.c = lo.map((x, k) => (x + hi[k]) / 2); a.h = lo.map((x, k) => Math.max(.008, (hi[k] - x) / 2)); a.part = v; const q = E.find(a.c, v); a.cell = q[0]; a.stu = q.slice(1, 4); a.nodes = T.cells[q[0]];
    const e = .1; a.fx = E.find(add(a.c, [e, 0, 0]), v); a.fy = E.find(add(a.c, [0, e, 0]), v);
  });
  // shatter pattern for each pane: jittered polygons with their own rest frames
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const p of T.panes) {
    const nx = Math.max(3, Math.round(p.w / p.size)), ny = Math.max(2, Math.round(p.h / p.size)), [a, b, c, e] = p.r, pt = []; p.shards = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const jx = i && i < nx ? (R() - .5) * .72 : 0, jy = j && j < ny ? (R() - .5) * .72 : 0; pt.push(p.fn(lerp(a, b, (i + jx) / nx), lerp(c, e, (j + jy) / ny))); }
    const poly = v => { const g = v.reduce((s, x) => add(s, x, 1 / v.length), [0, 0, 0]); let n = norm(cross(sub(v[1], v[0]), sub(v[2], v[0]))), t = norm(sub(v[1], v[0])); const bn = cross(n, t); const l = v.map(x => { const q = sub(x, g); return [dot(q, t), dot(q, bn)]; }); p.shards.push({ g, l, r: Math.max(...l.map(x => Math.hypot(...x))), a: E.find(g, p.part), t: E.find(add(g, t, .05), p.part), b: E.find(add(g, bn, .05), p.part) }); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, v = [pt[q], pt[q + 1], pt[q + nx + 2], pt[q + nx + 1]]; if (R() < .55) { if (R() < .5) { poly([v[0], v[1], v[2]]); poly([v[0], v[2], v[3]]); } else { poly([v[0], v[1], v[3]]); poly([v[1], v[2], v[3]]); } } else poly(v); }
    p.anchor = T.cells[E.find(p.fn((a + b) / 2, (c + e) / 2), p.part)[0]]; p.edge = [[a, c], [b, c], [a, e], [b, e]].map(([x, y]) => E.find(p.fn(x, y), p.part)); p.mid = E.find(p.fn((a + b) / 2, (c + e) / 2), p.part);
  }
  const nc = T.cells.length; T.cellTex = new Float32Array(nc * 8); T.cells.forEach((c, i) => c.forEach((n, k) => T.cellTex[i * 8 + k] = n));
  return cache[key] = T;
}

// ---- place a copy of a template in the world
export class Car {
  constructor(world, key, d, o) {
    const T = this.T = template(key, d), B = T.W, W = this.world = world; this.key = key; this.d = d; Object.assign(this, { x: 0, z: 0, yaw: 0, speed: 0, color: d.colors[0], belts: true }, o);
    const n0 = this.n0 = W.nn, b0 = this.b0 = W.nb; this.parts = [];
    for (const q of B.parts) { const p = W.addPart({ car: this, pid: q.pid, noself: q.noself, dummy: q.dummy }); p.n0 = q.n0 + n0; for (let i = q.n0; i < q.n1; i++) W.addNode(0, 0, 0, 1 / B.w[i], B.r[i], B.mat[i]); p.n1 = W.nn; for (let t = q.t0; t < q.t1; t++) W.addTri(B.tri[t * 3] + n0, B.tri[t * 3 + 1] + n0, B.tri[t * 3 + 2] + n0, B.lim[t]); p.t1 = W.nt; this.parts.push(p); }
    const nb = B.nb; W.ba.set(B.ba.subarray(0, nb).map(x => x + n0), b0); W.bb.set(B.bb.subarray(0, nb).map(x => x + n0), b0); for (const k of ['L', 'L0', 'k', 'c', 'fy', 'fb', 'mx', 'bt', 'on']) W[k].set(B[k].subarray(0, nb), b0); W.nb += nb; this.b1 = W.nb; this.n1 = W.nn;
    if (!this.belts) for (const q of T.dummies) for (const e of q.belts) W.fb[b0 + e] = 700;
    this.wheels = T.wheels.map(q => { const c = { ...q, links: q.links.map(e => e + b0), strut: q.strut + b0 }; for (const k of ['in', 'out', 'top', 'bot', 'rear']) c[k] += n0; W.wheels.push(c); return c; });
    this.panels = T.panels.map(p => ({ ...p, hinge: p.hinge.map(e => e + b0), latch: p.latch.map(e => e + b0), seat: p.seat.map(e => e + b0) }));
    this.paneState = new Float32Array(32); this.attOn = new Float32Array(40).fill(1); this.claims = []; this.hitAt = -1; this.peakG = 0; this.vPrev = null; this.lost = 0; this.topSpeed = this.speed; this.fire = 0; this.bags = 0; this.crush = 0;
    this.pose();
  }
  pose() { const { world: W, T } = this, c = Math.cos(this.yaw), s = Math.sin(this.yaw), n = T.W.nn, q = T.W.p; for (let i = 0; i < n; i++) { const x = q[i * 3], z = q[i * 3 + 2], o = (this.n0 + i) * 3; W.p[o] = this.x + x * c + z * s; W.p[o + 1] = q[i * 3 + 1]; W.p[o + 2] = this.z - x * s + z * c; } for (const w of this.wheels) { const a = w.in * 3, b = w.out * 3; w.cx = (W.p[a] + W.p[b]) / 2; w.cy = (W.p[a + 1] + W.p[b + 1]) / 2; w.cz = (W.p[a + 2] + W.p[b + 2]) / 2; } }
  launch() { const v = this.speed, W = this.world, vx = Math.cos(this.yaw) * v, vz = -Math.sin(this.yaw) * v; for (let i = this.n0; i < this.n1; i++) { W.v[i * 3] = vx; W.v[i * 3 + 1] = 0; W.v[i * 3 + 2] = vz; } for (const w of this.wheels) w.w = v / w.r; }
  centre() { const P = this.world.p, o = [0, 0, 0], c = this.T.cabin; for (const i of c) for (let k = 0; k < 3; k++) o[k] += P[(i + this.n0) * 3 + k] / c.length; return o; }
  vel() { const P = this.world.v, o = [0, 0, 0], c = this.T.cabin; for (const i of c) for (let k = 0; k < 3; k++) o[k] += P[(i + this.n0) * 3 + k] / c.length; return o; }
  // deformed position (and node velocity) of an embedded point
  point(e, V = this.world.p) { const c = this.T.cells[e[0]], s = e[1], t = e[2], u = e[3], w = [(1 - s) * (1 - t) * (1 - u), s * (1 - t) * (1 - u), (1 - s) * t * (1 - u), s * t * (1 - u), (1 - s) * (1 - t) * u, s * (1 - t) * u, (1 - s) * t * u, s * t * u], o = [0, 0, 0]; for (let i = 0; i < 8; i++) { const n = (c[i] + this.n0) * 3; for (let k = 0; k < 3; k++) o[k] += V[n + k] * w[i]; } return o; }
}
