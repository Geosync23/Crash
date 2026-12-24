// Passengers and crew. Each is a jointed body: torso, head, upper and lower arms and legs. Belted in, the torso rides its
// seat and the limbs swing from it; once the seat or belt goes, the whole body is loose and tumbles as one.
import * as THREE from 'three';
import { TYPES, addTypes, col, pad, box, cyl, COL as C } from './debris.js';
const SKIN = ['#f0c8a4', '#d9a273', '#a86f45', '#6f452b', '#e6b48c', '#87593a'], HAIR = ['#2a1c14', '#6b4427', '#c59a55', '#141210', '#8d8f8f', '#7d2f1c'], TOP = ['#e9ebe8', '#2f4d66', '#7a3b46', '#4d6350', '#c9a24b', '#3c3f46', '#b9c6cf'], LEG = ['#24303d', '#3a3a3c', '#54483a', '#1f2224'];
const blob = (x, y, z, a, b, c, k, r = .6, d = 2) => col(new THREE.IcosahedronGeometry(1, d).scale(a, b, c).translate(x, y, z), k, r);
// Icosahedra come out faceted: smooth them from their own centre so faces and shoulders look round
const smooth = (g, x, y, z, a, b, c) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const X = (p.getX(i) - x) / (a * a), Y = (p.getY(i) - y) / (b * b), Z = (p.getZ(i) - z) / (c * c), l = Math.hypot(X, Y, Z) || 1; n.setXYZ(i, X / l, Y / l, Z / l); } return g; };
let fine = 2; // sphere detail: a full airliner gets lighter people
const orb = (x, y, z, a, b, c, k, r, d) => smooth(blob(x, y, z, a, b, c, k, r, Math.min(d ?? 2, fine)), x, y, z, a, b, c);
const limb = (A, B, r0, r1, k, r = .75) => { const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), d = b.clone().sub(a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), g = new THREE.CylinderGeometry(r1, r0, l, 9, 1, true).applyQuaternion(q).translate(...a.clone().add(b).multiplyScalar(.5)); return [col(g, k, r), orb(...A, r0, r0, r0, k, r, 1), orb(...B, r1, r1, r1, k, r, 1)]; };
// seated pose relative to the seat reference point: [half size, centre, joint on parent, parent, mass]
const S = s => ({ ua: [[.06, .17, .07], [.015, .31, .225 * s], [-.01, .44, .2 * s], 0, 2.6], fa: [[.16, .055, .08], [.15, .15, .2 * s], [.04, .17, .25 * s], 'ua', 1.9], th: [[.25, .08, .085], [.24, .02, .1 * s], [.02, .0, .09 * s], 0, 8], sh: [[.09, .24, .06], [.47, -.19, .105 * s], [.45, .03, .105 * s], 'th', 4.5] });
const HEAD = [[.1, .13, .09], [.005, .635, 0], [-.01, .5, 0], 0, 5], TORSO = [-.02, .23, 0];
const at = (o, p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
let count = 0;
function outfit(i, role) {
  const k = SKIN[(i * 5 + 1) % 6], h = HAIR[(i * 7 + 2) % 6], long = i % 3 === 1 && role !== 'pilot', crew = role === 'pilot', adj = role === 'adj', top = adj ? C.red : crew ? '#f2f4f3' : TOP[(i * 3) % 7], leg = crew ? '#141c26' : LEG[i % 4], id = (fine < 2 ? 'k' : 'h') + i + '-', T = {}, O = TORSO, o = p => at(O, p), H = HEAD[1];
  const y = -.0; T[id + 'to'] = [.13, .28, .19, [orb(-.0, .12, 0, .125, .16, .185, top), orb(.0, -.04, 0, .115, .17, .155, top), orb(.0, -.2, 0, .135, .1, .17, leg), orb(-.0, .19, .13, .075, .07, .08, top, .75, 1), orb(-.0, .19, -.13, .075, .07, .08, top, .75, 1), cyl(.01, .29, 0, .048, .055, .12, k, 9), box(.0, -.135, 0, .245, .035, .31, '#17191b', .5), box(.123, -.135, 0, .012, .04, .05, C.steel, .25, .95), box(.075, .06, .075, .1, .32, .045, '#3a4147', .8).rotateX(.0),
    ...(adj || crew ? [box(.126, .06, 0, .012, .24, .04, adj ? '#161616' : '#0f1720', .6)] : []), ...(crew ? [box(-.0, .25, .15, .07, .012, .06, '#d9b24a', .4), box(-.0, .25, -.15, .07, .012, .06, '#d9b24a', .4)] : []), ...(adj ? [box(.12, .1, .085, .012, .06, .045, C.white, .5)] : [])]];
  T[id + 'he'] = [...HEAD[0], [orb(0, 0, 0, .098, .122, .082, k, .55), orb(.022, -.05, 0, .076, .072, .064, k, .55), orb(.098, -.012, 0, .018, .024, .014, k, .55, 1), orb(0, -.005, .083, .018, .03, .01, k, .6, 1), orb(0, -.005, -.083, .018, .03, .01, k, .6, 1), ...[1, -1].flatMap(s => [orb(.081, .018, .032 * s, .014, .011, .016, '#f4f2ec', .2, 1), orb(.092, .018, .032 * s, .006, .008, .008, '#1b2a30', .1, 1), box(.088, .04, .033 * s, .014, .007, .034, h, .9)]), box(.089, -.057, 0, .012, .008, .042, '#9c4b42', .6),
    orb(-.018, .035, 0, .096, .105, .09, h, .9), ...(long ? [orb(-.062, -.06, 0, .05, .14, .085, h, .9)] : i % 4 === 2 ? [orb(.03, -.088, 0, .06, .04, .056, h, .95)] : []), ...(crew ? [cyl(-.0, .115, 0, .105, .098, .045, '#0f1720', 14, 'y', .6), box(.1, .095, 0, .06, .012, .12, '#0a0d10', .2), cyl(0, .145, 0, .118, .11, .025, '#f2f4f3', 14, 'y', .6), box(.1, .118, 0, .01, .025, .03, '#d9b24a', .3)] : []), ...(adj ? [box(.09, .018, 0, .006, .034, .15, '#151515', .3)] : [])]];
  for (const s of [1, -1]) { const L = S(s), n = s > 0 ? 'R' : 'L', ua = L.ua, fa = L.fa, th = L.th, sh = L.sh, u = p => at(ua[1], p), f = p => at(fa[1], p), t = p => at(th[1], p), q = p => at(sh[1], p), short = i % 2 && !crew && !adj;
    T[id + 'ua' + n] = [...ua[0], limb(u([-.01, .43, .205 * s]), u([.04, .17, .25 * s]), .054, .043, top)]; T[id + 'fa' + n] = [...fa[0], [...limb(f([.04, .17, .25 * s]), f([.25, .125, .165 * s]), .041, .031, short ? k : top), orb(...f([.3, .12, .148 * s]), .052, .022, .034, k, .6, 1), orb(...f([.28, .135, .125 * s]), .026, .014, .014, k, .6, 1)]];
    T[id + 'th' + n] = [...th[0], limb(t([.03, .0, .092 * s]), t([.44, .035, .105 * s]), .083, .06, leg)]; T[id + 'sh' + n] = [...sh[0], [...limb(q([.45, .02, .105 * s]), q([.45, -.34, .105 * s]), .056, .04, leg), orb(...q([.505, -.385, .107 * s]), .125, .042, .046, '#1a1512', .35, 1), pad(...q([.5, -.418, .107 * s]), .24, .02, .088, '#0c0b0a', .008)]]; }
  addTypes(T); return id;
}
// turn each placed 'dummy' or 'adj' into a jointed person; the torso keeps the seat's place in the list
export function populate(L, detail) { /* detail: 2 fine, 1 lighter; by itself it goes by how many there are */
  const crowd = L.filter(c => c.type === 'dummy' || c.type === 'adj'), out = []; let n = 0; fine = detail ?? (crowd.length <= 24 ? 2 : 1);
  for (const c of crowd) { const role = c.type === 'adj' ? 'adj' : c.who === 'Pilot' ? 'pilot' : 'pax', i = role === 'adj' ? 4 : n++ % 12, id = outfit(i + (role === 'pilot' ? 20 : role === 'adj' ? 40 : 0), role), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), P = { parts: [], still: 0, live: false }, base = c.x.slice(), turn = p => [base[0] + p[0] * cs + p[2] * sn, base[1] + p[1], base[2] - p[0] * sn + p[2] * cs];
    const as = (o, type, H, ctr, J, parent, mass) => Object.assign(o, { type: id + type, h: H.slice(0, 3), r: Math.hypot(...H), x: turn(ctr), yaw: c.yaw, person: P, mass, up: parent, ja: parent && at(parent.ctr, J), jb: parent && at(ctr, J), ctr });
    c.kind = role; as(c, 'to', [.13, .28, .19], TORSO, null, null, 34); P.parts.push(c); P.body = c; const add = (type, D, up) => { const o = as({ on: false, p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], how: c.how }, type, D[0], D[1], D[2], up, D[4]); P.parts.push(o); out.push(o); return o; };
    add('he', HEAD, c); for (const s of [1, -1]) { const A = S(s), k = s > 0 ? 'R' : 'L', ua = add('ua' + k, A.ua, c), th = add('th' + k, A.th, c); add('fa' + k, A.fa, ua); add('sh' + k, A.sh, th); } }
  L.push(...out); return crowd.map(c => c.person);
}
const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const hang = c => { const u = c.up, a = rot(u.q, c.ja), b = rot(u.q, c.jb); for (let k = 0; k < 3; k++) c.p[k] = u.p[k] + a[k] - b[k]; for (let k = 0; k < 4; k++) c.q[k] = u.q[k]; };
// joints: impulses that hold each socket together, muscle tone that fades once the body is loose, and limits on bending
export function joints(people, dt) {
  for (const P of people) { if (!P.live || P.asleep) continue; const loose = P.body.on; let fast = 0;
    for (let it = 0; it < 5; it++) for (const c of P.parts) { const u = c.up; if (!u) continue; const fixed = !u.on, uq = u.q, cq = c.q, ja = c.ja, jb = c.jb, uv = u.v, uw = u.w, cv = c.v, cw = c.w;
      let x = uq[0], y = uq[1], z = uq[2], w = uq[3], p = 2 * (y * ja[2] - z * ja[1]), q = 2 * (z * ja[0] - x * ja[2]), r = 2 * (x * ja[1] - y * ja[0]); const a0 = ja[0] + w * p + y * r - z * q, a1 = ja[1] + w * q + z * p - x * r, a2 = ja[2] + w * r + x * q - y * p;
      x = cq[0]; y = cq[1]; z = cq[2]; w = cq[3]; p = 2 * (y * jb[2] - z * jb[1]); q = 2 * (z * jb[0] - x * jb[2]); r = 2 * (x * jb[1] - y * jb[0]); const b0 = jb[0] + w * p + y * r - z * q, b1 = jb[1] + w * q + z * p - x * r, b2 = jb[2] + w * r + x * q - y * p;
      const ic = 1 / c.mass, iu = fixed ? 0 : 1 / u.mass, kc = ic / (.4 * (c.r * c.r) + .003), ku = iu / (.4 * (u.r * u.r) + .003), K = ic + iu + (b0 * b0 + b1 * b1 + b2 * b2) * kc + (a0 * a0 + a1 * a1 + a2 * a2) * ku;
      const f = (e, v) => { e = e * .22 / dt; return -(v + (e < -9 ? -9 : e > 9 ? 9 : e)) / K; };
      const J0 = f(c.p[0] + b0 - u.p[0] - a0, cv[0] + cw[1] * b2 - cw[2] * b1 - uv[0] - (uw[1] * a2 - uw[2] * a1)), J1 = f(c.p[1] + b1 - u.p[1] - a1, cv[1] + cw[2] * b0 - cw[0] * b2 - uv[1] - (uw[2] * a0 - uw[0] * a2)), J2 = f(c.p[2] + b2 - u.p[2] - a2, cv[2] + cw[0] * b1 - cw[1] * b0 - uv[2] - (uw[0] * a1 - uw[1] * a0));
      cv[0] += J0 * ic; cv[1] += J1 * ic; cv[2] += J2 * ic; cw[0] += (b1 * J2 - b2 * J1) * kc; cw[1] += (b2 * J0 - b0 * J2) * kc; cw[2] += (b0 * J1 - b1 * J0) * kc; if (!fixed) { uv[0] -= J0 * iu; uv[1] -= J1 * iu; uv[2] -= J2 * iu; uw[0] -= (a1 * J2 - a2 * J1) * ku; uw[1] -= (a2 * J0 - a0 * J2) * ku; uw[2] -= (a0 * J1 - a1 * J0) * ku; } }
    for (const c of P.parts) { const u = c.up; if (u) { const [x, y, z, w] = u.q, [i, j, k, l] = c.q; let ex = w * i - x * l - y * k + z * j, ey = w * j + x * k - y * l - z * i, ez = w * k - x * j + y * i - z * l; const el = w * l + x * i + y * j + z * k, s = el < 0 ? -1 : 1, m = Math.hypot(ex, ey, ez), ang = 2 * Math.atan2(m, Math.abs(el)), g = m > 1e-5 ? s / m : 0, e = rot(u.q, [ex * g, ey * g, ez * g]), lim = c.mass === 5 ? .7 : 1.45, pull = (loose ? .5 : 7) * ang + (ang > lim ? (ang - lim) * 22 : 0), f = 1 - Math.exp(-dt * (loose ? 2.2 : 7)); for (let n = 0; n < 3; n++) c.w[n] += (u.w[n] - c.w[n]) * f - e[n] * pull * Math.min(1, dt * 9); }
      fast = Math.max(fast, Math.hypot(...c.v) + .12 * Math.hypot(...c.w)); const wl = Math.hypot(...c.w); if (wl > 28) for (let n = 0; n < 3; n++) c.w[n] *= 28 / wl; }
    if (loose && fast < .4) { P.still += dt; if (P.still > .6) { P.asleep = true; for (const c of P.parts) c.asleep = true; } } else P.still = 0; }
}
