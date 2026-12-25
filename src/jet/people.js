// Passengers and crew. Each is a jointed body: torso, head, upper and lower arms and legs. Belted in, the torso rides its
// seat and the limbs swing from it; once the seat or belt goes, the whole body is loose and tumbles as one.
import * as THREE from 'three';
import { TYPES, addTypes, col, pad, box, cyl, COL as C } from './debris.js';
import { look as someone, figure, Sheet, SEAT } from '../people/figure.js';
// seated pose relative to the seat reference point: [half size, centre, joint on parent, parent, mass]
const S = s => ({ ua: [[.06, .17, .07], [.015, .31, .225 * s], [-.01, .44, .2 * s], 0, 2.6], fa: [[.16, .055, .08], [.15, .15, .2 * s], [.04, .17, .25 * s], 'ua', 1.9], th: [[.25, .08, .085], [.24, .02, .1 * s], [.02, .0, .09 * s], 0, 8], sh: [[.09, .24, .06], [.47, -.19, .105 * s], [.45, .03, .105 * s], 'th', 4.5] });
const HEAD = [[.1, .13, .09], [.005, .635, 0], [-.01, .5, 0], 0, 5], TORSO = [-.02, .23, 0];
const at = (o, p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
/* who wears what. A uniform is told by its colours and by what is worn on the head */
const gold = '#d9b24a', shoulder = (s, { slab, v, zs }) => { if (v < 2) for (const q of [1, -1]) slab(s, -.008, .463, .145 * q * zs, .055, .010, .058, '#0f1720', .6); if (!v) for (const q of [1, -1]) for (const x of [-.012, .004]) slab(s, x, .470, .145 * q * zs, .008, .004, .056, gold, .4, .5); };
const DRESS = {
  pilot: i => ({ wear: 'shirt', short: false, top: '#f1f4f4', leg: '#161f2a', skirt: false, tie: '#141c26', hat: 'pilot', hatk: '#0f1720', shoe: '#101112', extra: { body: shoulder } }),
  adj: () => ({ fem: false, wear: 'suit', coat: '#c5281e', top: '#eceeee', leg: '#24303d', tie: '#17181a', cut: 'side', hair: '#3a261a', specs: '#151515', beard: '', aged: false, extra: { body: (s, { lay, v }) => { if (!v) lay(.86, .74, -.105, -.062, '#f4f4f2', .008, .5); } } }),
  cabin: i => ({ wear: 'suit', coat: '#0c7f86', top: '#f0f1ef', leg: '#15242e', skirt: i % 3 === 0 ? undefined : false, tie: '', scarf: i % 2 ? '' : '#e8416b', hat: i % 2 ? '' : 'pillbox', hatk: '#0a666c', cut: i % 2 ? 'short' : 'bun', fem: !(i % 2), beard: '', shoe: '#101112', ...(i % 2 ? { tie: '#e8416b' } : {}), extra: { body: (s, { lay, v }) => { if (!v) lay(.83, .80, -.110, -.055, gold, .010, .3, .8); } } }),
  winch: () => ({ wear: 'jumper', top: '#e2661c', leg: '#d95f18', skirt: false, hat: 'flight', hatk: '#eef0ee', cover: true, boot: true, shoe: '#15130f', bulk: .010, extra: { body: (s, { tube, v, front, H }) => { const k = '#22282b'; tube(s, [[.385, .0, 0, .160, .206, k, 2.5], [.20, .003, 0, .162, .198, k, 2.5], [.09, .003, 0, .150, .192, k, 2.5]], [16, 10, 7, 4][v], { r: .85, top: false, end: false }); if (v < 2) tube(s, [[.285, .002, 0, .168, .206, '#e8e35a', 2.5], [.245, .002, 0, .168, .204, '#e8e35a', 2.5]], v ? 10 : 16, { r: .4, top: false, end: false }); } } }),
  driver: i => ({ wear: 'jacket', coat: '#22304a', top: '#dfe6ea', under: '#dfe6ea', leg: '#1d2430', skirt: false, tie: '#8c2b2b', hat: i % 2 ? 'cap' : '', hatk: '#1b2740', shoe: '#101112' }),
  barista: () => ({ wear: 'shirt', short: false, top: '#26292c', skirt: false, hat: '', extra: { body: (s, { lay, v }) => { if (v < 3) lay(.86, -.16, -.085, .085, '#7a3b46', .010, .9); } } }),
};
/* the same person in all four levels of detail, each part where the joints of somebody sitting want it. Shapes are kept: they are the same for everybody
   who looks like that. What has no colours of its own yet gets them from the number */
function placed(L, v) {
  const F = figure(L, SITS, v), o = {}, set = (k, s, a, tilt, J, C) => { const P = s.p; for (let i = 0; i < P.length; i += 3) P[i + 2] += -P[i + 1] * tilt; o[k] = s.turn(a, J[0] - C[0], J[1] - C[1], J[2] - C[2]); }, leg = ((L.n * 7) % 5 - 2) * .055;
  o.to = F.to.turn(.02, .022, -.23, 0); o.he = F.he; for (const s of [1, -1]) { const n = s > 0 ? 'R' : 'L', Q = S(s); set('ua' + n, F['ua' + n], .183, .178 * s, [-.01, .44, .2 * s], Q.ua[1]); set('fa' + n, F['fa' + n].roll(1.05 * s), 1.36, -.36 * s, [.04, .17, .25 * s], Q.fa[1]); set('th' + n, F['th' + n], 1.64, .035 * s, [.02, 0, .09 * s], Q.th[1]); set('sh' + n, F['sh' + n], leg * s * (L.n & 1 ? 1 : -1) + .03, 0, [.45, .03, .105 * s], Q.sh[1]); } return o;
}
const SITS = { ...SEAT, ua: .279, fa: .231, sh: .455 };
function outfit(i, role, look) {
  const id = (look ? 'w' : 'h') + i + '-'; if (!TYPES[id + 'to']) { const L = someone(look?.who ?? i * 13 + 5, look ? {} : { ...(role === 'pax' ? {} : { role, ...DRESS[role]?.(i) }) }), V = [0, 1, 2, 3].map(v => placed(L, v)), T = {}; for (const [k, h] of KINDS) { const parts = [V[0][k].geometry()]; parts.lod = V.map(q => q[k]); T[id + k] = [...h, parts]; } addTypes(T); } return id;
}
const KINDS = [['to', [.13, .28, .19]], ['he', HEAD[0]], ...['R', 'L'].flatMap((n, k) => { const Q = S(k ? -1 : 1); return ['ua', 'fa', 'th', 'sh'].map(q => [q + n, Q[q][0]]); })];
/* furniture that has levels of its own keeps them when it is turned (standing people, src/train/look-kit.js) */
export const turned = (parts, a) => { const q = parts.map(g => g.clone().rotateZ(a)); if (parts.lod) q.lod = parts.lod.map(s => s.clone().turn(a)); return q; };
/* somebody sitting, in one piece: for those who only make up the numbers */
export function sitter(who) { const L = someone(who), V = [0, 1, 2, 3].map(v => { const P = placed(L, v), s = new Sheet(); for (const [k] of KINDS) { const c = k === 'to' ? TORSO : k === 'he' ? HEAD[1] : S(k.endsWith('R') ? 1 : -1)[k.slice(0, 2)][1]; s.add(P[k].turn(0, ...c)); } return s; }), parts = [V[1].geometry()]; parts.lod = V; return parts; }
/* the ten parts of the person sitter(who) shows in one piece, for when they get up */
export function wearer(who) { const id = outfit(who, 'pax', { who }); return ['to', 'he', 'uaR', 'thR', 'faR', 'shR', 'uaL', 'thL', 'faL', 'shL'].map(k => TYPES[id + k][3]); }
// turn each placed 'dummy' or 'adj' into a jointed person; the torso keeps the seat's place in the list
export function populate(L, kinds = 12) { /* kinds: how many different passengers */
  const crowd = L.filter(c => c.type === 'dummy' || c.type === 'adj'), out = []; let n = 0, nc = 0;
  for (const c of crowd) { const role = c.type === 'adj' ? 'adj' : c.who === 'Pilot' ? 'pilot' : c.who === 'Driver' || c.who === 'Guard' ? 'driver' : c.who === 'Barista' ? 'barista' : c.kit || 'pax', i = role === 'adj' ? 4 : role !== 'pax' ? nc++ % 6 : n++ % kinds, id = outfit(i + ({ pax: 0, pilot: 100, adj: 120, cabin: 140, winch: 160, driver: 180, barista: 200 })[role], role), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), P = { parts: [], still: 0, live: false }, base = c.x.slice(), turn = p => [base[0] + p[0] * cs + p[2] * sn, base[1] + p[1], base[2] - p[0] * sn + p[2] * cs];
    const as = (o, type, H, ctr, J, parent, mass) => Object.assign(o, { type: id + type, h: H.slice(0, 3), r: Math.hypot(...H), x: turn(ctr), yaw: c.yaw, person: P, mass, up: parent, ja: parent && at(parent.ctr, J), jb: parent && at(ctr, J), ctr });
    c.kind = role; as(c, 'to', [.13, .28, .19], TORSO, null, null, 34); P.parts.push(c); P.body = c; const add = (type, D, up) => { const o = as({ on: false, p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], how: c.how }, type, D[0], D[1], D[2], up, D[4]); P.parts.push(o); out.push(o); return o; };
    add('he', HEAD, c); for (const s of [1, -1]) { const A = S(s), k = s > 0 ? 'R' : 'L', ua = add('ua' + k, A.ua, c), th = add('th' + k, A.th, c); add('fa' + k, A.fa, ua); add('sh' + k, A.sh, th); } }
  L.push(...out); return crowd.map(c => c.person);
}
const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const hang = c => { const u = c.up; const q = c.sit ? qmul(c.person.body.q, c.sit) : u.q, a = rot(u.q, c.ja), b = rot(q, c.jb); for (let k = 0; k < 3; k++) c.p[k] = u.p[k] + a[k] - b[k]; for (let k = 0; k < 4; k++) c.q[k] = q[k]; }; /* c.sit: how this limb lies in the seat (posture.js) */
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// P.held: hold on in the pose given by c.hq (a turn against the part above); P.limp: nobody is holding on (cabin-crew.js)
// joints: impulses that hold each socket together, muscle tone that fades once the body is loose, and limits on bending
export function joints(people, dt) {
  for (const P of people) { if (!P.live || P.asleep || !P.body.on) continue; /* belted in: posture.js */ const loose = P.body.on; let fast = 0;
    for (let it = 0; it < 5; it++) for (const c of P.parts) { const u = c.up; if (!u) continue; const fixed = !u.on, uq = u.q, cq = c.q, ja = c.ja, jb = c.jb, uv = u.v, uw = u.w, cv = c.v, cw = c.w;
      let x = uq[0], y = uq[1], z = uq[2], w = uq[3], p = 2 * (y * ja[2] - z * ja[1]), q = 2 * (z * ja[0] - x * ja[2]), r = 2 * (x * ja[1] - y * ja[0]); const a0 = ja[0] + w * p + y * r - z * q, a1 = ja[1] + w * q + z * p - x * r, a2 = ja[2] + w * r + x * q - y * p;
      x = cq[0]; y = cq[1]; z = cq[2]; w = cq[3]; p = 2 * (y * jb[2] - z * jb[1]); q = 2 * (z * jb[0] - x * jb[2]); r = 2 * (x * jb[1] - y * jb[0]); const b0 = jb[0] + w * p + y * r - z * q, b1 = jb[1] + w * q + z * p - x * r, b2 = jb[2] + w * r + x * q - y * p;
      const ic = 1 / c.mass, iu = fixed ? 0 : 1 / u.mass, kc = ic / (.4 * (c.r * c.r) + .003), ku = iu / (.4 * (u.r * u.r) + .003), K = ic + iu + (b0 * b0 + b1 * b1 + b2 * b2) * kc + (a0 * a0 + a1 * a1 + a2 * a2) * ku;
      const f = (e, v) => { e = e * .22 / dt; return -(v + (e < -9 ? -9 : e > 9 ? 9 : e)) / K; };
      const J0 = f(c.p[0] + b0 - u.p[0] - a0, cv[0] + cw[1] * b2 - cw[2] * b1 - uv[0] - (uw[1] * a2 - uw[2] * a1)), J1 = f(c.p[1] + b1 - u.p[1] - a1, cv[1] + cw[2] * b0 - cw[0] * b2 - uv[1] - (uw[2] * a0 - uw[0] * a2)), J2 = f(c.p[2] + b2 - u.p[2] - a2, cv[2] + cw[0] * b1 - cw[1] * b0 - uv[2] - (uw[0] * a1 - uw[1] * a0));
      cv[0] += J0 * ic; cv[1] += J1 * ic; cv[2] += J2 * ic; cw[0] += (b1 * J2 - b2 * J1) * kc; cw[1] += (b2 * J0 - b0 * J2) * kc; cw[2] += (b0 * J1 - b1 * J0) * kc; if (!fixed) { uv[0] -= J0 * iu; uv[1] -= J1 * iu; uv[2] -= J2 * iu; uw[0] -= (a1 * J2 - a2 * J1) * ku; uw[1] -= (a2 * J0 - a0 * J2) * ku; uw[2] -= (a0 * J1 - a1 * J0) * ku; } }
    for (const c of P.parts) { const u = c.up; if (u) { const [x, y, z, w] = P.held && c.hq && !loose ? qmul(u.q, c.hq) : u.q, [i, j, k, l] = c.q; let ex = w * i - x * l - y * k + z * j, ey = w * j + x * k - y * l - z * i, ez = w * k - x * j + y * i - z * l; const el = w * l + x * i + y * j + z * k, s = el < 0 ? -1 : 1, m = Math.hypot(ex, ey, ez), ang = 2 * Math.atan2(m, Math.abs(el)), g = m > 1e-5 ? s / m : 0, e = rot([x, y, z, w], [ex * g, ey * g, ez * g]), lim = c.mass === 5 ? .7 : 1.45, pull = (loose || P.limp ? .5 : P.held ? 18 : 7) * ang + (ang > lim ? (ang - lim) * 22 : 0), f = 1 - Math.exp(-dt * (loose ? 2.2 : 7)); for (let n = 0; n < 3; n++) c.w[n] += (u.w[n] - c.w[n]) * f - e[n] * pull * Math.min(1, dt * 9); }
      fast = Math.max(fast, Math.hypot(...c.v) + .12 * Math.hypot(...c.w)); const wl = Math.hypot(...c.w); if (wl > 28) for (let n = 0; n < 3; n++) c.w[n] *= 28 / wl; }
    if (loose && fast < .4) { P.still += dt; if (P.still > .6) { P.asleep = true; for (const c of P.parts) c.asleep = true; } } else P.still = 0; }
}
