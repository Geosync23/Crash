// The Dolphin, a VIP helicopter: everything the simulator needs to know about it.
import * as THREE from 'three';
import { K } from '../airframe.js';
import { buildDolphin, prof, near, XS } from './dolphin-airframe.js';
import { Flight, CRUISE } from './dolphin-flight.js';
import { more, moreShots, said } from '../failures.js';
import { atlas, uv, windows } from './dolphin-paint.js';
import { Blur } from './dolphin-blur.js';
import { cargo, hold as hold0 } from './dolphin-fittings.js';
import { GearMesh, together, stowed } from '../gear-mesh.js';
const hold = (J, c) => { stowed(J, c); return hold0(J, c); };
const SIDE = { L: 'Left', R: 'Right' };
const FAILS = { // button, claim line, note, price
  fire: ['Engine fire', 'Engine fire', s => `${SIDE[s]} engine alight. The other one has noticed.`, 1150000],
  fuel: ['Fuel out', 'Both engines out', () => 'Both engines out. The rotor will turn for as long as we keep falling.', 0],
  tailrotor: ['Tail fan out', 'Tail fan failed', () => 'Tail fan gone. Passengers may notice the view repeating.', 390000],
  blade: ['Throw a blade', 'Rotor blade thrown', () => 'One blade has left. The other three disagree about what to do.', 210000],
  boom: ['Snap the boom', 'Tail boom cracked', () => 'Tail boom is working loose.', 620000],
  mast: ['Lose the rotor', 'Rotor mast failed', () => 'Mast bearing gone. The rotor intends to continue alone.', 1400000],
  gearbox: ['Seize gearbox', 'Main gearbox seized', () => 'Gearbox seized. The cabin will now do the turning.', 980000],
  blow: ['Cabin blowout', 'Cabin blown open', s => `The champagne fridge has let go. ${SIDE[s]} side went with it.`, 540000],
  bird: ['Goose strike', 'Windscreen, one goose', () => 'A goose has joined the flight deck. It has no licence.', 96000],
  dive: ['Nosedive', 'Cyclic jammed forward', () => 'Cyclic jammed full forward.', 60000] };
// smooth corner normals, so cowlings and fins bulge between their flat sheets
const normals = J => { if (J.nrm) return J.nrm; const { S } = J, X = S.x0, fn = [], v = n => new THREE.Vector3().fromArray(X, n * 3), t0 = J.base.t; for (let i = 0; i < S.nt; i++) { const a = v(t0[i * 3]), b = v(t0[i * 3 + 1]), c = v(t0[i * 3 + 2]); fn.push(b.sub(a).cross(c.sub(a)).normalize()); } return J.nrm = (i, n) => { const s = new THREE.Vector3(); for (const t of S.adjT[n]) if (S.kind[t] === S.kind[i] && fn[t].dot(fn[i]) > .55) s.addScaledVector(fn[t], S.area[t]); return s.normalize(); }; };
const cache = new WeakMap(), corners = (J, i) => { let m = cache.get(J); if (!m) cache.set(J, m = []); return m[i] ||= [0, 1, 2].map(k => normals(J)(i, J.base.t[i * 3 + k])); }, d = new THREE.Vector3(), e = new THREE.Vector3();
export default {
  id: 'dolphin', name: 'Dolphin', price: 10200000, tank: 890, cruise: CRUISE, alt: [95, 130], len: 14, boom: .85, reach: [1.4, 5.2, 6], lampX: -9, puff: .07,
  liner: [-1.27, 3.46], dado: .02,
  // cameras bolted to the aircraft, several to a button: eye and look in body coordinates; `on` is the structure that carries it (else the hull round the eye)
  cams: {
    cabin: [{ name: 'Aisle, aft', eye: [-1.02, .5, 0], look: [1.6, .06, 0], fov: 80 }, { name: 'Aisle, front', eye: [1.4, .74, 0], look: [-1, -.12, .02], fov: 84 }, { name: 'Middle seat', eye: [-.06, .44, -.5], look: [1.6, .05, .35], fov: 82 }, { name: 'Rear corner', eye: [-1.06, .66, -.24], look: [1.4, -.12, .3], fov: 88 }],
    window: [{ name: 'Right, middle', eye: [.16, .3, .66], look: [.5, .1, 2], fov: 74 }, { name: 'Left, middle', eye: [.02, .34, -.56], look: [.3, 0, -2], fov: 76 }, { name: 'Left, front', eye: [.9, .36, -.55], look: [1.5, .05, -2.1], fov: 76 }, { name: 'Right, rear', eye: [-1.06, .34, .74], look: [-1.3, .1, 2.1], fov: 76 }],
    cockpit: [{ name: 'Between them', eye: [1.96, .5, 0], look: [3.7, .12, 0], fov: 84 }, { name: 'Pilot\'s eyes', eye: [2.56, .42, -.42], look: [4.6, -.1, -.35], fov: 80 }],
    wing: [{ name: 'Right side', eye: [-3.4, 1.5, 1.9], look: [1.4, .9, -.6], fov: 62, on: [-2.6, .7, .2] }, { name: 'Left side', eye: [-3.4, 1.5, -1.9], look: [1.4, .9, .6], fov: 62, on: [-2.6, .7, -.2] }, { name: 'Engines', eye: [-4.4, 1.65, .5], look: [-1, 1.15, .1], fov: 56, on: [-3.6, .7, 0] }, { name: 'From the tail', eye: [-7.2, 2.75, 0], look: [1.5, .7, 0], fov: 66, on: [-7, 1.6, 0] }],
    belly: [{ name: 'Main gear', eye: [-2.7, -.9, .1], look: [.8, -1.3, 0], fov: 76, on: [-2.6, -.4, 0] }, { name: 'Nose gear', eye: [.9, -1.2, .12], look: [3.2, -1.3, 0], fov: 72, on: [1, -.9, 0] }, { name: 'Straight down', eye: [0, -1.25, 0], look: [.6, -8, 0], fov: 78, on: [0, -.9, 0] }],
    hold: [{ name: 'Baggage', eye: [-2.55, .42, 0], look: [-1.5, -.25, 0], fov: 86 }] },
  build: buildDolphin, Flight, fails: more(FAILS, 'dolphin', 10200000), atlas, uv, windows, cargo, hold,
  round: (J, i, kd) => kd === K.SKIN && J.base.t[i * 3] !== J.nose || kd === K.NAC,
  bulge(J, i, kd, q, P, w, o) {
    if (kd === K.SKIN && Math.min(...w) < 1e-6 && Math.abs(Math.max(...w) - .5) < 1e-6) { // middle of a frame member: keep it under the skin, whose own points are at thirds
      const [m, n] = [0, 1, 2].filter(k => w[k] > .1).map(k => P[k]), t = new THREE.Vector3(), sum = new THREE.Vector3(); for (const u of [1 / 3, 2 / 3]) { this.swell(J, i, kd, t.copy(m).lerp(n, u), P, w, o); sum.addScaledVector(o, .5); } const [top, bot] = prof(q.x); o.copy(sum).add(d.set(0, (top + bot) / 2 - q.y, -q.z).setLength(.007)); return;
    }
    this.swell(J, i, kd, q, P, w, o); if (Math.min(...w) < .001) o.add(d.copy(q).sub(P[0]).multiplyScalar(3).sub(e.copy(P[1]).sub(P[0])).sub(e.copy(P[2]).sub(P[0])).setLength(.004)); // neighbours overlap by a hair, or daylight shows through the seams
  },
  swell(J, i, kd, q, P, w, o) {
    if (kd === K.SKIN) { const [t, b, hw, n] = prof(q.x), cy = (t + b) / 2, hh = (t - b) / 2, y = q.y - cy, s = (Math.abs(y / hh) ** n + Math.abs(q.z / hw) ** n) ** (-1 / n) - 1; o.set(0, y * s, q.z * s); return; }
    const N = corners(J, i); o.set(0, 0, 0); for (let k = 0; k < 3; k++) o.addScaledVector(N[k], d.copy(P[k]).sub(q).dot(N[k]) * w[k] * .8);
  },
  extras: (J, scene, world) => together(new Blur(J, scene), J.gear && new GearMesh(J, scene, world, (x, z) => { const [t, b, w, n] = prof(x); return (t + b) / 2 - (t - b) / 2 * Math.max(0, 1 - Math.min(1, Math.abs(z) / w) ** n) ** (1 / n); })), // optional: { update(F, speed, ox, oy, oz), dispose() }, once per drawn frame
  parts: J => [...J.blades.map((B, i) => [`Rotor blade no. ${i + 1}`, B.st.slice(1).flat(), 118000]), ['Rotor head', J.blades.flatMap(B => B.st[0]), 640000, 'rotor'], ['Tail fan and fin', [...J.duct.outR, ...J.duct.outL, ...J.fin.flat()], 520000, 'tail'], ['Stabiliser', J.stab.flat(), 84000], ['Right end plate', J.plate.R.flat(), 9500], ['Left end plate', J.plate.L.flat(), 9500], ['Right engine', J.eng.R.rs.flat(), 1050000, 'eng'], ['Left engine', J.eng.L.rs.flat(), 1050000, 'eng'], ['Flight deck', J.ring.slice(1, 5).flat(), 1300000, 'nose'], ['Gearbox fairing', J.fair.slice(2).flatMap(r => r.slice(1, 6)), 46000]],
  core: J => J.ring.slice(9, 15).flat(),
  scar: (J, side) => J.N(near(-1.64), side === 'R' ? 1 : -1),
  tanks: J => [[near(1.24), 'fwd'], [near(-.2), 'aft']].map(([i, id]) => ({ id, nodes: J.ring.slice(i - 1, i + 3).flatMap(r => r.slice(7, 14)), at: J.N(i, 10) })),
  shots: moreShots({
    fire: ({ k, sd, body, cp, ct }) => { body(-7 + k * .35, 3.3, 5.2 * sd, cp); body(-1.2, 1, .3 * sd, ct); return { fov: 42 }; },
    fuel: ({ k, sd, body, cp, ct }) => { body(9.5 - k * .5, 1.2, 5.5 * sd, cp); body(0, .7, 0, ct); return { fov: 46 }; },
    tailrotor: ({ k, sd, rel, ct, focus }) => { rel(-11 - k * .8, 3.2, 9 * sd); ct.copy(focus); return { fov: 44 }; },
    blade: ({ k, sd, rel, ct, focus }) => { rel(9 - k * .5, 6.5, 13 * sd); ct.copy(focus).y += 1.4; return { fov: 48 }; },
    boom: ({ k, sd, body, cp, ct }) => { body(-12 - k * .5, 3, 6.5 * sd, cp); body(-4.6, .6, 0, ct); return { fov: 44 }; },
    mast: ({ k, sd, rel, ct, focus }) => { rel(-9 - k, 3.5 + k * 1.2, 14 * sd); ct.copy(focus).y += 1.5 + Math.min(3, k); return { fov: 50 }; },
    gearbox: ({ k, sd, rel, ct, focus }) => { rel(7 - k, 5, 11 * sd); ct.copy(focus).y += .8; return { fov: 46 }; },
    blow: ({ k, sd, body, cp, ct, F }) => { const x = XS[F.blowAt]; body(x + 3 - k * .3, 1.8, 8 * sd, cp); body(x, .1, 0, ct); return { fov: 44 }; },
    bird: ({ k, sd, body, cp, ct }) => { body(9.5 - k * .4, .9, 4 * sd, cp); body(2.6, .2, 0, ct); return { fov: 38 }; },
    dive: ({ k, sd, rel, ct, focus }) => { rel(-6 - k * 1.1, 4, 13 * sd); ct.copy(focus); },
    any: ({ k, sd, rel, body, ct }) => { rel(-6 - k, 2.4, 12 * sd); body(0, .4, 0, ct); },
  }, 14),
  remarks(f, G) { const r = said(f); if (f.bird) r.push('The goose had right of way.'); if (f.mast) r.push('Rotor recovered separately. It landed better than the rest.'); if (f.tailrotor) r.push('Passengers were shown the scenery from every side, several times.'); if (f.blade) r.push('Policy covers four blades. Three were in attendance.'); if (f.gearbox) r.push('The gearbox is under warranty. The helicopter is not.'); if (f.boom) r.push('The tail is filed under a different postcode.'); if (f.blow) r.push('The champagne is not covered. The fridge is under investigation.'); return r; },
};
