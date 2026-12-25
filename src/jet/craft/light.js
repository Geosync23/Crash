// The light jet: everything the simulator needs to know about this particular aircraft. Use it as the pattern for others.
import * as THREE from 'three';
import { buildJet, K, XS, near } from '../airframe.js';
import { Flight, CRUISE } from '../flight.js';
import { more, moreShots, said } from '../failures.js';
import { atlas } from './light-paint.js';
import { GearMesh, stowed } from '../gear-mesh.js';
import { crewSeat } from './jump-seat.js';
const lerp = (a, b, t) => a + (b - a) * t;
const SIDE = { L: 'Left', R: 'Right' }, OPP = { L: 'Right', R: 'Left' }, FAILS = { // button, claim line, note, price
  fire: ['Engine fire', 'Engine fire', s => `${SIDE[s]} engine alight. Hydraulics will follow.`, 640000], fuel: ['Fuel out', 'Both tanks empty', () => 'Both tanks dry. It is a glider now.', 0],
  ctl: ['Break controls', 'Flap jammed, aileron lost', s => `${OPP[s]} flap jammed down, ${SIDE[s].toLowerCase()} aileron cut loose.`, 85000], wing: ['Rip a wing off', 'Main spar cracked', s => `${SIDE[s]} wing spar cracked. It will not hold.`, 310000],
  tail: ['Snap the tail', 'Tail spar cracked', () => 'Tail is working loose.', 220000], blow: ['Cabin blowout', 'Cabin blown open', s => `${SIDE[s]} side of the cabin has let go.`, 480000], mid: ['Dead center', 'Wing box blown out', () => 'Blown out at the wing box. Nothing is holding it together.', 1100000],
  stall: ['Stall it', 'Elevator jammed up', () => 'Elevator jammed full up. Speed is going.', 60000], dive: ['Nosedive', 'Elevator jammed down', () => 'Elevator jammed full down.', 60000] };
const prof = (J, x) => { const X = J.S.x0; let i = 0; while (i < XS.length - 2 && XS[i + 1] > x) i++; const t = Math.min(1, Math.max(0, (x - XS[i]) / (XS[i + 1] - XS[i]))), at = j => { const q = J.ring[j], T = X[q[0] * 3 + 1], B = X[q[9] * 3 + 1]; return [(T - B) / 2, (T + B) / 2]; }, A = at(i), B = at(i + 1); return [lerp(A[0], B[0], t), lerp(A[1], B[1], t)]; };
export default {
  id: 'light', name: 'Light jet', price: 9800000, tank: 820, cruise: CRUISE, alt: [148, 182], len: 15, boom: 1, reach: [1.7, 7, 7], lampX: 4, puff: .04,
  build: () => { const J = buildJet(); J.cabin = n => n < J.wing.R.loops[1][0]; return J; }, Flight, fails: more(FAILS, 'light', 9800000), atlas,
  // sheets that are drawn as curved patches, how far they swell from flat, and where they sit in the paint
  round: (J, i, kd, id) => kd === K.SKIN && J.uv[i] && id[0] !== J.nose || kd === K.NAC,
  bulge(J, i, kd, q, P, [a, b, c], o) { if (kd === K.SKIN) { const [r, cy] = prof(J, q.x), d = Math.hypot(q.y - cy, q.z); if (d > .02) o.set(0, (q.y - cy) * (r / d - 1), q.z * (r / d - 1)); } else { const nm = q.z > 0 ? 1 : -1, y = q.y - .42, z = q.z - 1.78 * nm, d = Math.hypot(y, z), rA = P.map(p => Math.hypot(p.y - .42, p.z - 1.78 * nm)), r = rA[0] * a + rA[1] * b + rA[2] * c; o.set(0, y * (r / d - 1), z * (r / d - 1)); } },
  uv(kd, x, y, u, P) { if (kd === K.SKIN) return [(7.35 - x) / 14.85, y * .5]; if (kd === K.NAC) return [.5 + x * .5, .75 + y * .25]; if (kd === K.TAIL || (kd === K.FLAP && P[0].x < -5.5)) return [Math.min(.995, x) * .5, .752 + y * .246]; if (kd === K.WING || kd === K.FLAP) return [(x * .992 + .004) * .5 + (u[0][2] ? .5 : 0), .502 + y * .246]; return [-1, -1]; },
  windows(add) {
  for (const q of [.205, .795]) for (let i = 0; i < 7; i++) { const x = 3.35 - i * .97; add((X1, a) => Math.abs(X1 - x) < .42 && Math.abs(a - q) < .075, 26); } add((x, a) => x > 4.6 && x < 6.3 && (a < .13 || a > .87), 90); add((x, a) => x > 4.6 && x < 6.1 && a > .1 && a < .24, 40); add((x, a) => x > 4.6 && x < 6.1 && a > .76 && a < .9, 40);
  },
  parts: J => { const w = s => J.wing[s].loops, t = l => l.flat(); return [['Right wing', t(w('R').slice(6, 10)), 890000, 'wing'], ['Left wing', t(w('L').slice(6, 10)), 890000, 'wing'], ['Right wing tip', t(w('R').slice(12)), 60000], ['Left wing tip', t(w('L').slice(12)), 60000], ['Right engine', t(J.eng.R.rs), 1450000, 'eng'], ['Left engine', t(J.eng.L.rs), 1450000, 'eng'], ['T-tail', t(J.stab.slice(4, 7)), 420000], ['Fin', t(J.fin.slice(2, 5)), 260000], ['Cockpit', t(J.ring.slice(2, 5)), 1900000, 'nose'], ['Tail cone', t(J.ring.slice(-4)), 210000], ['Right flap', J.ctl.find(c => c.name === 'flapR').tail, 48000], ['Left flap', J.ctl.find(c => c.name === 'flapL').tail, 48000]]; },
  core: J => J.ring.slice(12, 20).flat(),
  scar: (J, side) => J.N(24, side === 'R' ? 4 : 14),
  tanks: J => ['R', 'L'].map(s => ({ id: s, nodes: J.wing[s].loops.slice(0, 4).flat(), at: J.wing[s].loops[2][3] })),
  // loose things: at(type, x, y, z, yaw, how, options)
  cargo(J, at, rr) {
    // cabin: floor height about -.48
    const F = -.13; [3.1, 2.1].forEach(x => [1, -1].forEach(s => { at('seat', x, F, .5 * s, 0, 'cabin', { hold: 1 }); })); [.6, -.4, -1.4].forEach((x, i) => [1, -1].forEach(s => at(i === 1 ? 'sofa' : 'seat', x, F, .5 * s, i % 2 ? 0 : Math.PI, 'cabin', { hold: 1 }))); [5.05].forEach(x => [1, -1].forEach(s => { at('seat', x, F - .1, .34 * s, 0, 'cabin', { hold: 1 }); at('dummy', x + .03, F - .08, .34 * s, 0, 'cabin', { hold: 1.2, who: 'Pilot' }); }));
    [[3.1, 1], [2.1, -1], [.6, 1], [-.4, -1], [-1.4, 1]].forEach(([x, s], i) => at(i === 2 ? 'adj' : 'dummy', x + .03 * (i % 2 ? 1 : 1), F + .06, .5 * s, i === 2 || i === 4 ? Math.PI : 0, 'cabin', { hold: 1.15, who: i === 2 ? 'The adjuster' : 'Passenger' }));
    crewSeat(at, 4.42, F - .02, 0, Math.PI); at('table', 1.35, -.02, .5); at('table', 1.35, -.02, -.5); at('fizz', 1.3, .2, .5); at('fizz', 1.45, .2, -.45); at('duck', 5.75, .22, 0); at('laptop', 1.35, .04, -.4); at('panel', 5.62, .06, 0, 0, 'cabin', { hold: 1.4 }); at('pedestal', 5.08, -.2, 0, 0, 'cabin', { hold: 1.2 }); for (const s of [1, -1]) { at('yoke', 5.42, .04, .34 * s, 0, 'cabin', { hold: 1 }); for (let i = 0; i < 6; i++) at('ledge', 3.0 - i * .97, -.09, .8 * s, s > 0 ? 0 : Math.PI, 'cabin'); for (let i = 0; i < 7; i++) at('strip', 3.4 - i * .95, .72, .46 * s, 0, 'cabin'); at('divider', 4.72, .16, .42 * s, 0, 'cabin', { hold: 1.1 }); at('divider', -2.35, .1, .5 * s, Math.PI, 'cabin', { hold: 1.1 }); } at('mag', 1.5, .03, .42, .4); at('mag', -.9, -.02, -.78, .1); at('tray', 1.2, .03, .55, .2); at('tray', 3.05, .0, -.8); for (let i = 0; i < 8; i++) at('glassc', 1.2 + (i % 4) * .1, .12, i < 4 ? .55 : -.55); at('galley', 4.15, .0, .5, 0, 'cabin', { hold: 1 }); at('galley', 3.7, 0, -.5, 0, 'cabin', { hold: 1 }); for (let i = 0; i < 6; i++) at('fizz', i < 3 ? 3.65 : 4.1, .47, (i < 3 ? -1 : 1) * (.38 + i % 3 * .12)); for (let i = 0; i < 8; i++) at('cushion', 3.1 - i * .6, .12, i % 2 ? .4 : -.4);
    for (let i = 0; i < 26; i++) at(['caseR', 'caseT', 'caseB', 'brief'][i % 4], -2.72 - (i % 7) * .22, -.32 + (i / 7 | 0) * .22, ((i * 7) % 5 - 2) * .17, rr(-.3, .3), 'bay'); for (let i = 0; i < 16; i++) at(i % 5 === 4 ? 'pump' : 'avio', 6.5 - (i % 4) * .22, -.52 + (i / 4 | 0) * .12 + (i % 4 < 2 ? .13 - (i % 4) * .06 : 0), ((i % 3) - 1) * .2, 0, 'bay'); at('fdr', -5.1, .15, 0, 0, 'bay', { who: 'Black box' }); at('batt', -4.6, 0, .15, 0, 'bay'); at('batt', -4.6, 0, -.15, 0, 'bay'); for (let i = 0; i < 4; i++) at('oxy', -3.9, -.2 + (i >> 1) * .22, i % 2 ? .2 : -.2, 0, 'bay'); for (let i = 0; i < 10; i++) at('pump', 1.8 - i * .42, -.72, (i % 2 ? 1 : -1) * .2, 0, 'bay');
    // engines, landing gear
    for (const s of [1, -1]) { const e = { eng: s > 0 ? 'R' : 'L' }; at('core', -3.75, .42, 1.78 * s, 0, 'eng', { ...e, hold: 1.4 }); at('fan', -2.98, .42, 1.78 * s, 0, 'eng', { ...e, hold: 1 }); for (let i = 0; i < 9; i++) at('blade', -3.05, .42 + Math.cos(i * .7) * .3, 1.78 * s + Math.sin(i * .7) * .3, 0, 'eng', e); for (let i = 0; i < 3; i++) at('pump', -3.6 - i * .25, .02, 1.78 * s, 0, 'eng', e); for (const x of [0, .19]) at('wheel', .5, -.58, (.16 + x) * s, 0, 'bay', { hold: 1 }); at('strut', -.2, -.62, .2 * s, 0, 'bay'); } at('wheel', 5.4, -.44, .1, 0, 'bay'); at('wheel', 5.4, -.44, -.1, 0, 'bay'); at('strut', 4.7, -.6, 0, 0, 'bay');
  },
  extras: (J, scene, world) => J.gear ? new GearMesh(J, scene, world, (x, z) => { const [r, cy] = prof(J, x); return cy - Math.sqrt(Math.max(0, r * r - z * z)); }) : null,
  hold(J, c) { stowed(J, c); const X = J.S.x0, N = J.N; const pool = c.how === 'eng' ? J.eng[c.eng].rs.flat() : c.how === 'wing' ? J.wing[c.side].loops.slice(1, 4).flat() : J.ring.slice(Math.max(0, near(c.x[0]) - 1), near(c.x[0]) + 2).flat(); const d = pool.map(n => [n, Math.hypot(X[n * 3] - c.x[0], X[n * 3 + 1] - c.x[1], X[n * 3 + 2] - c.x[2])]).sort((a, b) => a[1] - b[1]); if (c.how === 'cabin' || c.how === 'bay') { const i = near(c.x[0]); c.a = [N(i, 6), N(i, 12), N(Math.min(i + 1, XS.length - 2), 9)]; } else { c.a = [d[0][0], d[1][0], d[2][0]]; for (let j = 2; j < d.length; j++) { const [A, B, D] = [c.a[0], c.a[1], d[j][0]].map(n => new THREE.Vector3().fromArray(X, n * 3)); if (B.sub(A).cross(D.sub(A)).length() > .05) { c.a[2] = d[j][0]; break; } } } c.watch = [...new Set([...c.a, ...d.slice(0, 8).map(q => q[0])])]; return [c.a, c.watch]; },
  // inside: cream wall panels between these stations, darker below the dado; places to sit, in body coordinates
  liner: [-3.3, 4.75], dado: 0,
  // cameras bolted to the aircraft, several to a button: eye and look in body coordinates; `on` is the structure that carries it (else the hull round the eye)
  cams: {
    cabin: [{ name: 'Aisle, aft', eye: [-2.2, .52, 0], look: [2, 0, 0], fov: 76 }, { name: 'Aisle, front', eye: [3.8, .6, 0], look: [-1, -.05, 0], fov: 78 }, { name: 'Middle seat', eye: [.62, .5, -.5], look: [-1.6, .02, .25], fov: 78 }, { name: 'Rear corner', eye: [-2.1, .6, -.42], look: [1.6, -.12, .3], fov: 84 }],
    window: [{ name: 'Right, wing', eye: [-.62, .31, .58], look: [-.42, .17, 1.9], fov: 74 }, { name: 'Left, wing', eye: [.45, .33, -.56], look: [.2, .05, -1.9], fov: 74 }, { name: 'Left, front', eye: [3.44, .33, -.56], look: [3.0, .12, -1.9], fov: 74 }, { name: 'Right, tail', eye: [-2.38, .34, .5], look: [-2.95, .3, 1.9], fov: 76 }],
    cockpit: [{ name: 'Between them', eye: [5, .42, 0], look: [6.6, .16, 0], fov: 82 }, { name: 'Pilot\'s eyes', eye: [5.17, .53, -.33], look: [7.2, .0, -.26], fov: 78, tall: { look: [7.2, .1, -.16], fov: 98 } }],
    wing: [{ name: 'Right wing', eye: [-3.6, 1.35, 1.35], look: [-1.2, .3, 7], fov: 62, on: [-2, .9, .3] }, { name: 'Left wing', eye: [-3.6, 1.35, -1.35], look: [-1.2, .3, -7], fov: 62, on: [-2, .9, -.3] }, { name: 'Engine', eye: [-6.3, 1.5, 3], look: [-2.6, .25, 1.4], fov: 56, on: [-5.4, 1.4, 0] }, { name: 'From the tail', eye: [-6.3, 4.1, 0], look: [3, .2, 0], fov: 66, on: [-6.4, 3.3, 0] }],
    belly: [{ name: 'Main gear', eye: [-3.3, -1.05, .2], look: [1.2, -1.45, 0], fov: 74, on: [-3, -.8, 0] }, { name: 'Nose gear', eye: [2.5, -1.2, .15], look: [5.4, -1.35, 0], fov: 70, on: [2.5, -.9, 0] }, { name: 'Straight down', eye: [0, -1.25, 0], look: [.8, -9, 0], fov: 78, on: [0, -.9, 0] }],
    hold: [{ name: 'Baggage', eye: [-4.2, .62, 0], look: [-2.9, -.15, 0], fov: 86 }] },
  // camera for the first seconds after each failure; body() is fixed to the airframe, rel() to its heading
  shots: moreShots({
    fire: ({ k, sd, body, cp, ct }) => { body(-9.5 + k * .4, 2.6, 6.2 * sd, cp); body(-3, .5, 1.6 * sd, ct); return { fov: 42 }; },
    fuel: ({ k, body, cp, ct }) => { body(11 - k * .5, .7, 5, cp); body(2, 0, 0, ct); },
    ctl: ({ sd, body, cp, ct, up, UP, tilt }) => { body(-9, 2.6, 7.5 * sd, cp); body(-1, .1, 3.2 * sd, ct); return { tilt: tilt.set(...up).lerp(UP, .6) }; },
    tail: ({ k, sd, body, cp, ct }) => { body(-13 - k * .5, 3.4, 6.5 * sd, cp); body(-5.5, 2, 0, ct); return { fov: 44 }; },
    blow: ({ k, sd, body, cp, ct, F, J, X }) => { const x = X[J.ring[F.blowAt][0] * 3]; body(x + 3.5 - k * .3, 2.2, 9.5 * sd, cp); body(x, .3, 0, ct); return { fov: 44 }; },
    mid: ({ k, sd, rel, ct, focus, F, J, X }) => { rel(X[J.ring[F.blowAt][0] * 3] + 1 - k * .8, 5.5 + k * .3, 17 * sd); ct.copy(focus); return { fov: 44 }; },
    dive: ({ k, sd, rel, ct, focus }) => { rel(-7 - k * 1.2, 4, 15 * sd); ct.copy(focus); },
    stall: ({ k, sd, rel, ct, focus }) => { rel(-7 - k * 1.2, -1.5, 15 * sd); ct.copy(focus); },
    any: ({ k, sd, rel, body, ct }) => { rel(-6 - k, 2.2, 14 * sd); body(0, 0, 3 * sd, ct); },
  }, 15),
  remarks: f => said(f),
};
