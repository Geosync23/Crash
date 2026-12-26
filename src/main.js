import { CarCams, IDS } from './car-cams.js';
import { Clock, trail } from './cams/steady.js';
import { Replay, crashSpeed, boomSpeed } from './replay.js';
import { CarEars } from './car-hear.js';
import { Frames } from './frames.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { World, Body, H, PUSH, srand, rnd, boxStatic, poleStatic, rampStatic } from './physics.js';
import { attach } from './car-solver.js';
import { CARS } from './garage.js';
import { Car, template, PART_INFO } from './car.js';
import { Stage, CarView } from './view.js';
import { Sparks, Smoke, thick, GlassSet, Chunks, TriGrid } from './fx.js';
import { Pacer } from './pace.js';
import { gfx } from './gfx.js';
import { Screen } from './screen.js';
import { Bar } from './ui/bar.js';
import { MISHAPS, TOOLS, Mischief } from './car-mishaps.js';
import { flip } from './cams/invert.js';
import { Claim } from './ui/claim.js';
import { Pulse, carPages } from './claim-cars.js';

const $ = id => document.getElementById(id), rr = (a, b) => a + (b - a) * Math.random(), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const money = n => '$' + Math.round(n).toLocaleString('en-US'), D = Math.PI / 180, MPH = 2.23694, KPH = 3.6;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tl.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('tl.' + k, JSON.stringify(v)); } catch { } } };

// ---- tests -----------------------------------------------------------------
// car rows: model, x, z, heading in degrees, speed in m/s, colour index
const c = (key, x, z, deg, v, col = 0) => ({ t: 'car', key, x, z, yaw: deg * D, v, color: CARS[key].colors[col] }), p = (key, x, z, deg = 0) => ({ t: 'prop', key, x, z, yaw: deg * D });
const TESTS = [
  ['Offset head-on', () => [c('sedan', -21, .4, 0, 31, 0), c('coupe', 21, -.4, 180, 31, 0)]],
  ['Concrete wall', () => [c('hatch', -20, 0, 0, 25, 0), p('wall', 1.2, 0)]],
  ['T-bone', () => [c('suv', -21, 0, 0, 24, 1), c('sedan', .3, 15.4, 90, 17.5, 2)]],
  ['Lamp post', () => [c('coupe', -21, .25, 0, 31, 1), p('pole', 1, 0)]],
  ['Ramp', () => [c('sedan', -21, 0, 0, 18.5, 1), p('ramp', -8, 0), c('hatch', .6, .3, 90, 0, 2), c('suv', 3.9, -.2, 90, 0, 0), c('van', 14.6, 0, 90, 0, 0)]],
  ['Tailgater', () => [c('van', -22, 0, 0, 30, 3), c('hatch', -1.5, .1, 0, 0, 2), c('sedan', 3.4, -.1, 2, 0, 2), c('suv', 9, .1, -3, 0, 1)]],
  ['Four-way stop', () => [c('sedan', -20, -1, 0, 23, 2), c('coupe', 20, 1, 180, 23, 0), c('suv', -1.3, 20, 90, 23, 2), c('hatch', 1.3, -20, 270, 23, 0)]],
];
/* Downtown: the main crossing is at 0, 0; traffic keeps right. Each scene names the spot it is about */
const TOWN = [
  ['Red light', () => [c('sedan', -25, 7.6, 0, 26, 2), c('suv', 3.6, 26, 90, 17, 1), c('hatch', -3.8, -17, 270, 0, 0), c('van', 21, -3.4, 180, 0, 3)]],
  ['Shop front', () => [c('suv', 35.5, -19, 270, 25, 0), c('hatch', 45, 8.6, 0, 0, 2)], [35.5, 4]],
  ['Head-on', () => [c('sedan', -25, .5, 0, 29, 0), c('coupe', 25, -.5, 180, 29, 1), c('hatch', -14, 7.6, 0, 0, 1)]],
  ['Rush hour', () => [c('van', -26, 7.5, 0, 27, 3), c('hatch', -4, 7.6, 0, 0, 2), c('sedan', 1.6, 7.4, 2, 0, 2), c('suv', 7.8, 7.6, -2, 0, 1), c('coupe', 26, -3.4, 180, 21, 0), c('sedan', 9, -3.7, 176, 0, 0)]],
  ['Getaway', () => [c('coupe', -4, -21, 231, 34, 1), c('sedan', -19, 7.6, 0, 0, 2), c('suv', 12, -3.2, 180, 14, 0)], [-14, 2]],
  ['First floor, please', () => [c('hatch', 35.5, -29, 270, 34, 0), p('ramp', 35.5, -5, 270)], [35.5, -4]],
  ['Four-way', () => [c('sedan', -24, 7.6, 0, 23, 2), c('coupe', 24, -3.2, 180, 22, 0), c('suv', 3.6, 26, 90, 19, 2), c('van', -3.6, -24, 270, 22, 3)]],
];
const tests_ = () => G.town ? TOWN : TESTS;
const PROPS = { wall: { name: 'Concrete wall', hx: .45, hz: 2.6, h: 1.5 }, pole: { name: 'Lamp post', hx: .16, hz: .16, h: 6 }, ramp: { name: 'Launch ramp', hx: 4, hz: 1.5, h: 1.3 } };

const G = { mode: 'load', items: [], sel: -1, cars: [], views: [], glass: [], loose: [], ts: 1, tsUser: 'auto', cam: 'auto', real: 0, acc: 0, shake: 0, total: 0, shown: 0, unit: store.get('unit', 'mph'), belts: true, town: false, org: [0, 0], claims: [], test: 0, best: store.get('best', 0) };
let cams = null, street = null, rep, stage, view, W, sparks, smoke, chunks, controls, grid = new TriGrid(), overlay, focus = new THREE.Vector3(0, .6, 0);
const spd = v => Math.round(v * (G.unit === 'mph' ? MPH : KPH)), unitName = () => G.unit === 'mph' ? 'mph' : 'km/h';

// ---- world <-> scene -------------------------------------------------------
const propMeshes = [];
function propMesh(o) {
  const g = new THREE.Group(), K = PROPS[o.key], con = new THREE.MeshStandardMaterial({ color: '#8f8c84', roughness: .9 }), add = (geo, m, x = 0, y = 0, z = 0) => { const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; g.add(e); return e; };
  if (o.key === 'wall') {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#93908a'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .07})`; x.fillRect(Math.random() * 512, Math.random() * 256, rr(1, 7), rr(1, 5)); } x.save(); x.beginPath(); x.rect(0, 0, 512, 46); x.clip(); for (let i = -2; i < 14; i++) { x.fillStyle = i % 2 ? '#15171a' : '#d99a10'; x.beginPath(); x.moveTo(i * 44, 46); x.lineTo(i * 44 + 44, 46); x.lineTo(i * 44 + 88, 0); x.lineTo(i * 44 + 44, 0); x.fill(); } x.restore(); x.fillStyle = '#1b1d1f'; x.font = '700 60px Archivo, sans-serif'; x.textAlign = 'center'; x.fillText('IMMOVABLE', 256, 160); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: .88 }); const b = add(new THREE.BoxGeometry(K.hx * 2, K.h, K.hz * 2), [m, m, con, con, con, con], 0, K.h / 2); b.material = [m, m, con, con, con, con]; add(new THREE.BoxGeometry(1.5, .22, K.hz * 2 + .3), con, .25, .11); 
  } else if (o.key === 'pole') { const s = new THREE.MeshStandardMaterial({ color: '#59636a', metalness: .8, roughness: .45 }); add(new THREE.CylinderGeometry(.11, .16, K.h, 20), s, 0, K.h / 2); add(new THREE.CylinderGeometry(.3, .34, .16, 20), con, 0, .08); add(new THREE.CylinderGeometry(.05, .06, 1.9, 10).rotateZ(Math.PI / 2), s, .8, K.h - .1); add(new THREE.BoxGeometry(.8, .12, .3), s, 1.7, K.h - .12); const l = add(new THREE.BoxGeometry(.7, .03, .24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2ad').multiplyScalar(4) }), 1.7, K.h - .2); l.castShadow = false; }
  else { // curved kicker with cleats
    const s = new THREE.MeshStandardMaterial({ color: '#c7920f', roughness: .55, metalness: .3, side: THREE.DoubleSide }), k = new THREE.MeshStandardMaterial({ color: '#23282a', metalness: .7, roughness: .5, side: THREE.DoubleSide }), L = 8, wd = 3, h = K.h, Y = t => h * t * t, sh = new THREE.Shape(); sh.moveTo(-L / 2, 0); for (let i = 1; i <= 6; i++) sh.lineTo(-L / 2 + L * i / 6, Y(i / 6)); sh.lineTo(L / 2, 0); sh.closePath(); add(new THREE.ExtrudeGeometry(sh, { depth: wd, bevelEnabled: false }), k, 0, 0, -wd / 2);
    for (let i = 0; i < 6; i++) { const a = Y(i / 6), b = Y((i + 1) / 6), q = Math.atan2(b - a, L / 6), e = add(new THREE.BoxGeometry(Math.hypot(L / 6, b - a) + .01, .02, wd), s, -L / 2 + L * (i + .5) / 6, (a + b) / 2 + .004); e.rotation.z = q; for (const f of [.25, .75]) { const r = add(new THREE.BoxGeometry(.05, .02, wd * .94), k, -L / 2 + L * (i + f) / 6, a + (b - a) * f + .016); r.rotation.z = q; } }
    for (const z of [-1.2, 0, 1.2]) for (const x of [1, 2.4, 3.7]) add(new THREE.BoxGeometry(.08, Y((x + 4) / 8), .08), s, x, Y((x + 4) / 8) / 2, z * 1.26);
  }
  g.position.set(o.x, 0, o.z); g.rotation.y = o.yaw; return g;
}
const statics = o => { const k = PROPS[o.key]; return o.key === 'wall' ? boxStatic(o.x, o.z, k.hx, k.h / 2, k.hz, o.yaw) : o.key === 'pole' ? poleStatic(o.x, o.z, k.hx, k.h) : rampStatic(o.x, o.z, 8, 3, k.h, o.yaw); };

function build() {
  for (const v of G.views) v.dispose(); for (const g of G.glass) g.dispose(); for (const m of propMeshes.splice(0)) stage.scene.remove(m);
  if (rep.on) rep.exit(); rep.reset(); W.reset(); if (G.town) street.begin(G.org); G.cars = []; G.views = []; G.glass = []; G.loose = []; sparks.clear(); smoke.clear(); chunks.clear(); stage.clearPaint = true; stage.pN = 0; srand(20240 + G.items.length);
  G.items.forEach(o => { if (o.t === 'car') { const q = new Car(W, o.key, CARS[o.key], { x: o.x, z: o.z, yaw: o.yaw, speed: o.v, color: o.color, belts: G.belts }); o.car = q; index(q); G.cars.push(q); G.views.push(o.view = new CarView(stage, q, G.cars.length - 1)); G.glass.push(new GlassSet(stage.scene, q)); } else { W.statics.push(...[statics(o)].flat()); o.mesh = propMesh(o); stage.scene.add(o.mesh); propMeshes.push(o.mesh); } });
  Object.assign(G, { acc: 0, real: 0, total: 0, shown: 0, claims: [], first: -1, firstReal: 0, near: false, plastic: 0, peak: 0, blown: 0, report: false, shake: 0, glassN: 0, shot: -1, asided: false }); pulse.reset();
  hudT = 0; G.ramped = G.items.some(o => o.key === 'ramp'); G.still = 0; W.calm = false;
  stage.fin.uniforms.uW.value.z = -1; for (const f of stage.flash) f.intensity = 0;
}
function index(q) { // what each breakable beam belongs to
  const m = q.beamOf = new Map(); for (const p of q.panels) for (const k of ['hinge', 'latch', 'seat']) for (const e of p[k]) m.set(e, [k, p]); for (const w of q.wheels) { for (const e of w.links) m.set(e, ['link', w]); m.set(w.strut, ['strut', w]); } q.T.dummies.forEach((d, i) => { for (const e of d.belts) if (e >= 0) m.set(e + q.b0, ['belt', i]); }); q.beltN = [0, 0];
  for (const p of q.T.panes) { const e = p.edge.map(x => q.point(x)); p.rest = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]].map(([a, b]) => Math.hypot(e[a][0] - e[b][0], e[a][1] - e[b][1], e[a][2] - e[b][2])); }
}

// ---- prediction for the planner and the director ---------------------------
const obb = (o, t) => { if (o.q) return o.q; const car = o.t === 'car', d = car ? CARS[o.key] : PROPS[o.key], v = car ? o.v * t : 0, C = Math.cos(o.yaw), S = -Math.sin(o.yaw); return { x: o.x + C * v, z: o.z + S * v, C, S, a: car ? d.L / 2 : d.hx, b: car ? d.W / 2 : d.hz }; };
function hitTest(A, B) { const dx = B.x - A.x, dz = B.z - A.z; for (const [x, z] of [[A.C, A.S], [-A.S, A.C], [B.C, B.S], [-B.S, B.C]]) { const r = q => q.a * Math.abs(q.C * x + q.S * z) + q.b * Math.abs(-q.S * x + q.C * z); if (Math.abs(dx * x + dz * z) > r(A) + r(B)) return false; } return true; }
function predict() { const I = G.town ? [...G.items, ...street.boxes().map(q => ({ t: 'house', q }))] : G.items; for (let t = 0; t < 4; t += 1 / 120) { const B = I.map(o => obb(o, t)); for (let i = 0; i < I.length; i++) for (let j = i + 1; j < I.length; j++) { if (I[i].t !== 'car' && I[j].t !== 'car') continue; if (!(I[i].v || I[j].v) || I[i].key === 'ramp' || I[j].key === 'ramp') continue; if (hitTest(B[i], B[j])) return { t, ...(I[j].q ? { x: clamp(B[i].x, B[j].x - B[j].a, B[j].x + B[j].a), z: clamp(B[i].z, B[j].z - B[j].b, B[j].z + B[j].b), house: B[j].name } : { x: (B[i].x * B[j].b + B[j].x * B[i].b) / (B[i].b + B[j].b), z: (B[i].z * B[j].b + B[j].z * B[i].b) / (B[i].b + B[j].b) }), i, j }; } } return null; }

/* glass, smoke, sparks and scraps are drawn once, unseen, before anything happens: the graphics chip prepares each kind of object the
   first time it meets one, and that should not be the moment of impact */
let warmed = ''; function warm() {
  const key = G.town ? 'town' : 'hall'; if (warmed.includes(key)) return; warmed += key; const kept = []; smoke.add(0, 0, -50, 0, 0, 0, 0, .1);
  stage.scene.traverse(o => { if (!o.isMesh && !o.isSprite && !o.isPoints) return; const g = o.geometry; kept.push([o, o.visible, o.count, g?.instanceCount, o.frustumCulled]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; if (g?.isInstancedBufferGeometry && !(g.instanceCount > 0)) g.instanceCount = 1; });
  try { stage.render(G.real, focus); stage.render(G.real, focus); } catch (e) { console.warn('warm-up', e); } for (const [o, v, c, n, f] of kept) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; if (o.geometry?.isInstancedBufferGeometry) o.geometry.instanceCount = n; } smoke.clear();
}
// ---- run -------------------------------------------------------------------
function start() {
  if (!G.items.some(o => o.t === 'car' && o.v > 0)) { note('Every vehicle is parked. Give one some speed.'); return; }
  G.items.forEach(o => { if (o.view) o.view.group.visible = true; }); build(); G.pred = predict(); G.propHit = !!G.pred && (G.items[G.pred.j]?.t !== 'car' || G.items[G.pred.i]?.t !== 'car'); G.mode = 'run'; G.sel = -1; overlay.group.visible = false; warm(); for (const q of G.cars) q.launch(); G.bent = 0; G.energy = kinetic(); stage.floorU.uGrid.value = 1; G.simT = 0; ui(); cams.restart(); setCam(G.cam, cams.view()); setTs(G.tsUser);
}
function back() { G.mode = 'setup'; build(); overlay.group.visible = true; stage.fin.uniforms.uBars.value = 0; controls.enabled = true; stage.camera.up.set(0, 1, 0); stage.camera.fov = 42; stage.camera.near = .1; stage.camera.updateProjectionMatrix(); refresh(); homeCam(); ui(); }
function claim(q, name, price) { rep.event(() => feed(name, price)); q.claims.push([name, price]); G.claims.push(name); feed(name, price); }

function onBreak(i) {
  const q = G.cars.find(k => i >= k.b0 && i < k.b1); if (!q) return; const m = q.beamOf.get(i); if (!m) return; const [k, o] = m;
  if (k === 'latch' && !o.open) open(q, o); else if (k === 'hinge' || k === 'seat') { const l = o.hinge.filter(e => W.on[e]).length; if (!o.loose && l <= o.hinges0 * .3) detach(q, o); else if (!o.open && o.latch.length && o.seat.filter(e => !W.on[e]).length > o.seat.length * .5) open(q, o); }
  else if (k === 'link' || k === 'strut') { const n = o.links.filter(e => W.on[e]).length; if (o.on && (n <= 2 || (!W.on[o.strut] && n <= 3))) dropWheel(q, o); } else if (k === 'belt') { if (++q.beltN[o] === 12) claim(q, 'Occupant ' + (o ? 'B' : 'A') + ' unbelted', 0); }
}
function open(q, o) { o.open = true; for (const e of o.latch) W.on[e] = 0; for (const e of o.seat) W.bt[e] = PUSH; }
function detach(q, o) { o.loose = o.open = true; for (const k of ['hinge', 'latch', 'seat']) for (const e of o[k]) W.on[e] = 0; const p = q.parts.find(x => x.pid === o.pid); p.loose = W.time; q.lost++; claim(q, PART_INFO[o.pid][0] + ' separated', PART_INFO[o.pid][1] * (q.d.price > 9e4 ? 5 : 1)); const am = q.T.mir[o.pid]; if (am && q.attOn[am]) dropAtt(q, q.T.atts[am]); }
function dropWheel(q, w) {
  w.on = false; const v = [0, 1, 2].map(k => (W.v[w.in * 3 + k] + W.v[w.out * 3 + k]) / 2), i = G.views[G.cars.indexOf(q)], m = i.looseWheel(w), ax = [w.ax, w.ay, w.az], r = w.r, M = 21;
  const b = new Body({ p: [w.cx, w.cy, w.cz], q: m.quaternion.toArray(), v: [v[0], v[1] + rr(.3, 1.6), v[2]], w: ax.map(a => -a * w.w), m: M, I: [M * r * r * .3, M * r * r * .3, M * r * r * .56], wheel: [r, w.wd / 2 - .02], rad: r, e: .55, mu: .8, car: q }); W.bodies.push(b); G.loose.push([m, b]); rep.event(() => { w.on = false; m.visible = true; }); for (const e of [...w.links, w.strut]) W.on[e] = 0;
  for (const n of [w.in, w.out, w.top, w.bot, w.rear]) { W.w[n] = 0; W.v.fill(0, n * 3, n * 3 + 3); W.p[n * 3 + 1] = -100; } q.lost++; claim(q, `${w.front ? 'Front' : 'Rear'} ${w.side > 0 ? 'right' : 'left'} wheel departed`, q.d.price * .014 + 180);
}
function dropAtt(q, a, kick = 0) {
  q.attOn[a.id] = 0; const V = G.views[G.cars.indexOf(q)], m = V.looseAtt(a), o = q.point([a.cell, ...a.stu]), x = q.point(a.fx), y = q.point(a.fy), X = new THREE.Vector3(x[0] - o[0], x[1] - o[1], x[2] - o[2]).normalize(), Z = X.clone().cross(new THREE.Vector3(y[0] - o[0], y[1] - o[1], y[2] - o[2])).normalize(), Y = Z.clone().cross(X), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)), [hx, hy, hz] = a.h, v = q.point([a.cell, ...a.stu], W.v), M = a.m, I = [hy * hy + hz * hz, hx * hx + hz * hz, hx * hx + hy * hy].map(s => M * (s / 3 + .0004)), pts = []; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) pts.push([i * hx, j * hy, k * hz]);
  const b = new Body({ p: [o[0], Math.max(o[1], .05), o[2]], q: Q.toArray(), v: [v[0] * rr(.8, 1.15) + rr(-1.5, 1.5), v[1] + rr(.5, 3), v[2] * rr(.8, 1.15) + rr(-1.5, 1.5)], w: [rr(-9, 9), rr(-9, 9), rr(-9, 9)], m: M, I, pts, rad: Math.hypot(hx, hy, hz), e: .25, car: q, metal: /Exhaust|Battery|rail/.test(a.name) }); W.bodies.push(b); G.loose.push([m, b]); rep.event(() => { q.attOn[a.id] = 0; m.visible = true; }); if (a.name !== 'Bread crate' || !q.bread) claim(q, a.name === 'Bread crate' ? 'Bread, assorted' : a.name + ' missing', a.price); if (a.name === 'Bread crate') q.bread = 1;
}
function breakPane(q, p, burst) {
  if (q.paneState[p.id] >= 2) return; q.paneState[p.id] = 2; rep.event(() => { q.paneState[p.id] = 2; }); G.shards = true; const m = q.point(p.mid), cc = q.centre(); let d = [m[0] - cc[0], m[1] - cc[1] + .1, m[2] - cc[2]]; const l = Math.hypot(...d) || 1; d = d.map(x => x / l); G.glass[G.cars.indexOf(q)].shatter(p, burst, d); G.glassN += p.shards.length; const v = q.point(p.mid, W.v); for (let i = 0; i < 14; i++) sparks.add(m[0] + rr(-.3, .3), m[1] + rr(-.15, .15), m[2] + rr(-.3, .3), v[0] + d[0] * rr(1, 5) + rr(-2, 2), v[1] + rr(0, 3), v[2] + d[2] * rr(1, 5) + rr(-2, 2), rr(.15, .5), .0025, 1);
  claim(q, p.name + ' shattered', p.price * (q.d.price > 9e4 ? 3 : 1));
}
function inspect(q) { // deformation-driven failures, once a frame after first contact
  const T = q.T, dm = i => W.dmg[i + q.n0], c = q.vel();
  for (const p of T.panes) { const s = q.paneState[p.id]; if (s >= 2) continue; const e = p.edge.map(x => q.point(x)); let m = 0;[[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]].forEach(([a, b], i) => { m = Math.max(m, Math.abs(Math.hypot(e[a][0] - e[b][0], e[a][1] - e[b][1], e[a][2] - e[b][2]) / p.rest[i] - 1)); }); const lamp = p.kind === 'lamp' || p.kind === 'tail';
    if (p.kind === 'screen') { if (m > .06) breakPane(q, p, 3.5); else if (m > .012 && s < 1) { q.paneState[p.id] = 1; rep.event(() => { q.paneState[p.id] = 1; }); claim(q, 'Windscreen cracked', 120); } } else if (m > (lamp ? .13 : .028)) breakPane(q, p, lamp ? 3 : 2.2); }
  for (const a of T.atts) if (a && q.attOn[a.id]) { let s = 0; for (const n of a.nodes) s += dm(n); if (s / 8 > a.thr) dropAtt(q, a); }
  for (const w of q.wheels) if (w.on) { const o = (T.N(w.front ? T.iF : T.iR, w.side > 0 ? 3 : 1, 0) + q.n0) * 3; const l = (T.N(w.front ? T.iF : T.iR, 1, 0) + q.n0) * 3, r = (T.N(w.front ? T.iF : T.iR, 3, 0) + q.n0) * 3, rx = W.p[r] - W.p[l], ry = W.p[r + 1] - W.p[l + 1], rz = W.p[r + 2] - W.p[l + 2], k = (rx * w.ax + ry * w.ay + rz * w.az) / Math.hypot(rx, ry, rz), out = ((w.cx - W.p[o]) * rx + (w.cy - W.p[o + 1]) * ry + (w.cz - W.p[o + 2]) * rz) * w.side; if (k < .5 || out < 0 || Math.hypot(W.p[o] - w.cx, W.p[o + 1] - w.cy, W.p[o + 2] - w.cz) > .85) dropWheel(q, w); }
  T.dummies.forEach((d, i) => { const h = (d.nodes.hd + q.n0) * 3, p = T.panes.find(p => p.kind === 'screen'), m = q.point(p.mid), dist = Math.hypot(W.p[h] - m[0], W.p[h + 1] - m[1], W.p[h + 2] - m[2]), rel = Math.hypot(W.v[h] - c[0], W.v[h + 1] - c[1], W.v[h + 2] - c[2]); if (dist < .42 && rel > 4) breakPane(q, p, 5); const cc = q.centre(), out = Math.hypot(W.p[h] - cc[0], W.p[h + 1] - cc[1], W.p[h + 2] - cc[2]); if (out > 2.7 && !(q.out ||= [])[i]) { q.out[i] = 1; q.parts.find(x => x.pid === 10 + i).noself = false; q.parts.find(x => x.pid === 10 + i).loose = W.time; claim(q, `Occupant ${i ? 'B' : 'A'} left the vehicle`, 0); } });
  let fr = 0; for (const j of [1, 2, 3]) for (const k of [0, 1]) fr += dm(T.N(0, j, k)) / 6; q.front = fr; if (fr > .45 && !q.leak) { q.leak = W.time; claim(q, 'Radiator emptied', 610); } if (!q.fire && fr > .9 && q.topSpeed > 24 && q.leak && W.time > q.leak + .7 && G.cars.indexOf(q) % 2 === 1) { q.fire = W.time; claim(q, 'Engine bay fire', q.d.price * .08); }
}
function monitor(h) { // 10 ms windows: deceleration, first contact, drivetrain
  for (const q of G.cars) {
    const v = q.vel(), L = q.vPrev; q.vPrev = v; q.topSpeed = Math.max(q.topSpeed, Math.hypot(...v)); if (!L || W.time < .06) continue; const g = Math.hypot(v[0] - L[0], v[1] - L[1], v[2] - L[2]) / h / 9.81; q.g = g; if (g > q.peakG) q.peakG = g; if (g > 15 && !q.bags) q.bags = .001;
    let touched = q.hitAt >= 0; if (!touched) { if (g > (G.ramped ? 16 : q.poked && W.time - q.poked < 1.5 ? 25 : 7)) touched = true; /* a pothole is not the crash either */ else for (let i = q.n0; i < q.n0 + 60 && !q.poked; i += 3) if (W.dmg[i] > .04) { touched = true; break; } if (G.town && G.ramped && touched && !street.struck && !W.pn) { touched = false; for (let i = q.n0; i < q.n1; i++) W.dmg[i] = 0; } /* the ramp is not the crash */ if (!touched && G.town && street.struck && g > 3) touched = true; if (touched) { q.hitAt = W.time; if (G.first < 0) { G.first = W.time; G.firstReal = G.real; const c = q.centre(), P = G.pred; if (!P || Math.hypot(c[0] - P.x, c[2] - P.z) > 6) G.pred = { ...P, t: W.time, x: c[0], z: c[2] }; /* it met something other than was planned */ } } }
    const hit = q.hitAt >= 0; for (const w of q.wheels) { w.drive = hit || !q.speed ? 0 : (q.speed / w.r - w.w) * 60; w.brake = hit ? (W.time - q.hitAt > .25 ? 520 : 60) : q.speed ? 0 : 900; }
  } pulse.look(W, G.cars);
}

const tmp = new THREE.Vector3(), spin = new THREE.Quaternion();
function effects(dt, steps) {
  const E = W.ev; W.ev = []; ears.take(E);
  for (const [k, x, y, z, vx, vy, vz, a] of E) {
    if (k === 0) { sparks.burst(x, y + .02, z, vx * .55, .8, vz * .55, 1 + (a * 3 | 0), 1.6); stage.mark(x - vx * .012, z - vz * .012, x + vx * .012, z + vz * .012, .03 + a * .03, .1, .5 * a + .15, 0); if (Math.random() < .12) smoke.add(0, x, .08, z, vx * .2, .3, vz * .2, .12, { a: .5 }); }
    else if (k === 1) sparks.burst(x, y, z, vx, vy + .6, vz, 1 + (a * 4 | 0), 4.5); else if (k === 2) { sparks.burst(x, y, z, vx, vy + .5, vz, 1 + (a * 3 | 0), 3.5); if (Math.random() < .15) smoke.add(0, x, y, z, vx * .1, .3, vz * .1, .2, { a: .8 }); }
    else if (k === 4) { if (Math.random() < .3) smoke.add(0, x, .05, z, 0, .2, 0, .1, { a: .5 }); } else if (k === 5) { for (let i = 0; i < 8; i++) smoke.add(1, x, .1, z, rr(-2, 2), rr(0, 1), rr(-2, 2), .16); }
  }
  // debris and sparks are paid for by the metal actually crumpling this frame
  const dW = (W.plastic - G.plastic) / 1000; G.plastic = W.plastic; const [ix, iy, iz] = W.impactAt;
  if (dW > .05 && steps && !W.calm && G.still === 0) {
    const n = Math.min(60, dW * 3.2), q = G.cars.reduce((b, k) => { const e = k.centre(), d = (e[0] - ix) ** 2 + (e[2] - iz) ** 2; return d < b[1] ? [k, d] : b; }, [null, 1e9])[0], v = q ? q.vel() : [0, 0, 0]; sparks.burst(ix, iy, iz, v[0] * .35, 1, v[2] * .35, n + Math.random() | 0, 7.5); for (let i = Math.min(9, dW * .5 + Math.random()) | 0; i > 0; i--) chunks.add([ix + rr(-.4, .4), iy + rr(-.2, .3), iz + rr(-.4, .4)], [v[0] * .5 + rr(-5, 5), rr(.5, 5.5), v[2] * .5 + rr(-5, 5)], rr(.012, .055), Math.random() < .45 && q ? q.color : Math.random() < .5 ? '#0e0f10' : '#7d8286');
    if (Math.random() < dW * .25) smoke.add(0, ix, iy, iz, v[0] * .3 + rr(-1, 1), rr(.2, 1.2), v[2] * .3 + rr(-1, 1), rr(.2, .45), { a: .8 }); if (dW > 2) { const f = stage.flash[1]; f.position.set(ix, iy + .4, iz); f.color.set('#ffb35c'); f.intensity = Math.min(20, f.intensity + dW * 2); } G.shake = Math.min(1, G.shake + dW * .012);
  }
  W.impact = W.impactMax = 0;
  for (const q of G.cars) {
    for (const w of q.wheels) { if (!w.on) continue; if (w.slip > 1.6 && w.load > 300) { const o = w.lx; if (o !== undefined && Math.hypot(o - w.cx, w.lz - w.cz) < 1.5) stage.mark(o, w.lz, w.cx, w.cz, w.wd * .8, clamp(w.load / 7000, .1, .6), 0, 0); if (Math.random() < dt * 16 * clamp(w.slip / 9)) smoke.add(1, w.cx, .1, w.cz, rr(-.4, .4), .4, rr(-.4, .4), .22, { a: .55 }); } w.lx = w.cx; w.lz = w.cz; }
    const T = q.T, f = (T.N(0, 2, 1) + q.n0) * 3, X = W.p[f], Y = W.p[f + 1], Z = W.p[f + 2], age = W.time - q.leak;
    if (q.leak && age < 14) { if (Math.random() < dt * 22 * Math.exp(-age * .16)) smoke.add(2, X + rr(-.3, .3), Y + .15, Z + rr(-.3, .3), rr(-.4, .4), rr(.8, 2), rr(-.4, .4), .16); if (Y < 1.6 && Math.random() < dt * 16 * Math.exp(-age * .3)) stage.blob(X + rr(-.35, .35) * Math.min(1.6, .5 + age * .3), Z + rr(-.35, .35) * Math.min(1.6, .5 + age * .3), rr(.04, .16), 0, 0, .3); }
    if (q.fire) { const a = W.time - q.fire, k = clamp(a / 2) * (a > 16 ? Math.max(0, 1 - (a - 16) / 5) : 1), e = (T.N(T.iF, 2, 2) + q.n0) * 3; const V = G.views[G.cars.indexOf(q)]; V.uni.uSoot.value = Math.max(V.uni.uSoot.value, clamp(a / 14) * .45); if (Math.random() < dt * 34 * k) smoke.add(4, W.p[e] + rr(-.45, .45), W.p[e + 1] + .05, W.p[e + 2] + rr(-.4, .4), rr(-.3, .3), rr(.6, 1.6), rr(-.3, .3), .26); if (Math.random() < dt * 13 * k) smoke.add(3, W.p[e] + rr(-.3, .3), W.p[e + 1] + .7, W.p[e + 2] + rr(-.3, .3), rr(-.2, .2), 1.6, rr(-.2, .2), .4); const F = stage.flash[0]; F.position.set(W.p[e], W.p[e + 1] + .7, W.p[e + 2]); F.color.set('#ff7a22'); F.intensity = Math.max(F.intensity, k * (15 + 7 * Math.sin(G.real * 21) + 5 * Math.sin(G.real * 47))); }
  }
}
// kinetic energy in kJ; the metal can never absorb more than the crash has given up
function kinetic() { let e = 0; const { v, w, nn } = W; for (let i = 0; i < nn; i++) if (w[i] > 0) e += (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2) / w[i]; return e / 2000; }
function bent() { return G.bent = Math.max(G.bent || 0, Math.min(W.plastic / 1000, G.energy - kinetic())); }
function detonate(star) {
  if (G.mode !== 'run' || rep.on || G.blown >= 3) return; const q = star || G.cars.slice().sort((a, b) => (b.peakG - (b.blown || 0) * 1e4) - (a.peakG - (a.blown || 0) * 1e4))[0]; q.blown = 1; G.blown++; const [x, y, z] = q.centre(); if (G.first < 0) { G.first = W.time; G.firstReal = G.real; }
  for (const k of G.cars) { const c = k.centre(), d = Math.hypot(c[0] - x, c[2] - z); if (d < 5) { for (const p of k.panels) for (const e of [...p.hinge, ...p.latch]) W.fb[e] *= k === q ? .12 : .5; for (const p of k.T.panes) breakPane(k, p, 9 * (1 - d / 7)); for (const e of k.T.dummies.flatMap(d => d.belts)) if (e >= 0 && k === q) W.fb[e + k.b0] *= .2; k.hitAt = k.hitAt < 0 ? W.time : k.hitAt; } }
  G.still = 0; W.calm = false; G.energy -= kinetic(); W.blast(x, .1, z, 9, 17); if (G.town) street.blast([x, .8, z], 6.5, 1.6); G.energy += kinetic(); const V = G.views[G.cars.indexOf(q)]; V.uni.uSoot.value = .75; q.fire = W.time - 2; for (const a of q.T.atts) if (a && q.attOn[a.id] && Math.random() < .7) dropAtt(q, a);
  for (let i = 0; i < 46; i++) { const a = rr(0, 6.28), s = rr(1, 9); smoke.add(4, x + Math.cos(a) * .8, y + rr(-.3, .6), z + Math.sin(a) * .8, Math.cos(a) * s, rr(1, 8), Math.sin(a) * s, rr(.5, 1.1), { life: rr(1.1, 2), grow: 1.9 }); } for (let i = 0; i < 40; i++) { const a = rr(0, 6.28), s = rr(1, 8); smoke.add(3, x + Math.cos(a), y + rr(0, 1), z + Math.sin(a), Math.cos(a) * s, rr(1, 6), Math.sin(a) * s, rr(.6, 1.2), { life: 1.7, grow: 1.7 }); } for (let i = 0; i < 30; i++) { const a = i / 30 * 6.28; smoke.add(0, x + Math.cos(a) * 2, .15, z + Math.sin(a) * 2, Math.cos(a) * 17, .5, Math.sin(a) * 17, .5, { grow: 1.5 }); }
  sparks.burst(x, y, z, 0, 5, 0, 700, 19); for (let i = 0; i < 90; i++) chunks.add([x + rr(-1, 1), y + rr(-.3, .6), z + rr(-1, 1)], [rr(-13, 13), rr(3, 14), rr(-13, 13)], rr(.015, .09), Math.random() < .4 ? q.color : '#131415'); stage.blob(x, z, 2.6, 5, 0, 0); stage.blob(x, z, 1.7, 5, 0, 0);
  const F = stage.flash[1]; F.position.set(x, 1.6, z); F.color.set('#ffb066'); F.intensity = 300; G.shake = 1.6; G.shock = { t: 0, p: new THREE.Vector3(x, .6, z) }; G.boomReal = G.real; G.boomP = G.shock.p; rep.boom(G.boomP); claim(q, 'Fuel tank, spontaneous', q.d.price * .35); ui();
}

// ---- time and camera -------------------------------------------------------
function timeScale() { const a = pace(); return cams.slow && G.tsUser === 'auto' && G.mode === 'run' ? Math.min(a, cams.slow) : a; }
function pace() {
  if (G.tsUser !== 'auto') return +G.tsUser;
  if (G.boomReal !== undefined) { const b = G.real - G.boomReal; if (b < 5) return boomSpeed(b); }
  if (G.first < 0) return G.near ? .06 : 1;
  return crashSpeed(G.real - G.firstReal);
}
function setCam(m, n) { /* the camera in use, asked for again, shows its next view */
  const L = cams.views(m).length; if (n !== undefined) G.view[m] = Math.max(0, Math.min(L - 1, n | 0)); else if (m === G.cam && L > 1) G.view[m] = (cams.view(m) + 1) % L; if (L > 1) store.set('views', G.view); if (m !== G.cam) cams.setTrack(m !== 'place' || cams.places.on === 'ride'); G.cam = m; G.cutCam = true; controls.enabled = G.mode !== 'run' || cams.free; if (cams.free) controls.target.copy(focus); stage.camera.fov = 42; stage.camera.near = .1; stage.camera.updateProjectionMatrix(); if (G.mode === 'run') stage.fin.uniforms.uBars.value = 0; cams.T?.show(); }
function homeCam() { // stand behind the first moving vehicle and look down the course to the predicted contact
  const o = G.items.find(o => o.t === 'car' && o.v > 0) || G.items[0], P = G.pred || { x: G.org[0], z: G.org[1] }; if (!o) return; let dx = P.x - o.x, dz = P.z - o.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const k = innerWidth < innerHeight ? 1.5 : 1;
  stage.camera.position.set(o.x - dx * 6.2 * k + dz * 4.6 * k, 3.1 * k, o.z - dz * 6.2 * k - dx * 4.6 * k); controls.target.set(o.x + dx * 5, .3, o.z + dz * 5); controls.update();
}
G.focus_ = focus; const cp = new THREE.Vector3(), ct = new THREE.Vector3();
function camera(rt, st) {
  const C = stage.camera; let w = 0; tmp.set(0, 0, 0); for (const q of G.cars) { const e = q.centre(), m = .15 + (q.hitAt >= 0 ? 1 : 0) + (q.speed > 0 ? .4 : 0); tmp.x += e[0] * m; tmp.y += e[1] * m; tmp.z += e[2] * m; w += m; } tmp.multiplyScalar(1 / Math.max(w, .01)); focus.lerp(tmp, G.mode === 'run' && !G.snap ? 1 - Math.exp(-rt * 4) : 1);
  if (G.mode !== 'run') { controls.update(); return; } const lead = G.cars.reduce((a, b) => b.speed > a.speed ? b : a), P = G.pred || { t: 1.2, x: G.org[0], z: G.org[1] }; let cut = false, sway = 1;
  cams.host.tick(); G.views.forEach((v, i) => v.folk.hide(cams.eyes?.[0] === i ? cams.eyes[1] : -1)); if (cams.owns) { if (cams.run(rt, G.cutCam || G.snap)) { const e = cams.eyes; if (!e) { G.cutCam = false; G.shot = 99; shakes(C, rt, /^(top|news|over)$/.test(G.cam) ? 0 : .5); return; } } else { setCam('auto', 0); } } G.cutCam = false;
  if (cams.free) { cams.fly(rt, focus); sway = .3; }
  else if (cams.eyes) { const who = G.cars[cams.eyes[0]], d = who.T.dummies[cams.eyes[1]].nodes, at = n => { const o = (n + who.n0) * 3; return new THREE.Vector3(W.p[o], W.p[o + 1], W.p[o + 2]); }, h = at(d.hd), r = at(d.sr).sub(at(d.sl)).normalize(), u = h.clone().sub(at(d.sp)).normalize(), f = u.clone().cross(r); C.position.copy(h).addScaledVector(f, .14).addScaledVector(u, .06); C.up.copy(u).lerp(new THREE.Vector3(0, 1, 0), .4).normalize(); C.lookAt(h.x + f.x, h.y + f.y - .12, h.z + f.z); if (C.fov !== 82) { C.fov = 82; C.near = .03; C.updateProjectionMatrix(); } G.shot = 92; return; }
  else { // director
    const t = G.real - G.firstReal, f = [Math.cos(lead.yaw), -Math.sin(lead.yaw)], e = lead.centre(); let s; const wide = Math.max(1, 1.25 / C.aspect);
    if (G.first < 0) s = W.time < P.t - .3 ? 0 : 1; else if (G.boomReal !== undefined && G.real - G.boomReal < 5.6) s = 6; else s = t < 3.4 ? 1 : t < 6.6 ? 2 : t < 11 ? 3 : 4; cut = s !== G.shot; if (cut) { G.shot = s; G.shotT = G.real; } const k = G.real - G.shotT; let focus = G.focus_; if (G.town && G.first >= 0) { const star = G.cars.filter(q => q.hitAt >= 0).sort((a, b) => b.peakG - a.peakG)[0]; if (star) { const c = star.centre(), d = Math.hypot(c[0] - focus.x, c[2] - focus.z); if (d > 5) focus = (G.starAt ||= new THREE.Vector3()).set(c[0], c[1], c[2]); } }
    if (s === 0) { cp.set(e[0] + f[0] * 4.6 - f[1] * 2.3, .55, e[2] + f[1] * 4.6 + f[0] * 2.3); ct.set(e[0] + f[0] * .4, .72, e[2] + f[1] * .4); }
    else if (s === 1) { const a = -lead.yaw + (G.propHit ? 2.05 : 1.28) - k * .11; cp.set(P.x + Math.cos(a) * 6.1 * wide, 1.05 + k * .1, P.z + Math.sin(a) * 6.1 * wide); ct.set(P.x, .7, P.z); }
    else if (s === 2) { const a = -lead.yaw - 1.95 + k * .16; cp.set(focus.x + Math.cos(a) * 5.4 * wide, 2.1, focus.z + Math.sin(a) * 5.4 * wide); ct.set(focus.x, .75, focus.z); }
    else if (s === 6) { const a = -lead.yaw + 1.2 + k * .08; cp.set(G.boomP.x + Math.cos(a) * 12 * wide, 1.7 + k * .3, G.boomP.z + Math.sin(a) * 12 * wide); ct.set(G.boomP.x, 1.7, G.boomP.z); }
    else { const a = -lead.yaw + (s === 3 ? .75 : 2.3) + k * .07; const R = (s === 3 ? 8.8 : 8) * wide; cp.set(focus.x + Math.cos(a) * R, s === 3 ? 4.2 : 2.5, focus.z + Math.sin(a) * R); ct.set(focus.x, .5, focus.z); }
  }
  if (G.town && !cams.free) { const e = lead.centre(), v = lead.vel(), l = Math.hypot(v[0], v[2]); if (l > 6 && G.shot !== 1 || !G.way) G.way = [Math.cos(lead.yaw), -Math.sin(lead.yaw)]; const at = G.shot === 1 && G.first < 0 ? ct : tmp.set(e[0], e[1], e[2]), k = street.clear(cp, at, G.way); if (k === 2) ct.set(e[0], e[1] + .1, e[2]); if (k !== G.dodged) { G.dodged = k; cut = true; } }
  if (!cams.free) { C.up.set(0, 1, 0); const z = cut || G.snap ? 1 : 1 - Math.exp(-rt * (G.shot === 0 || G.shot > 89 ? 14 : 7)); C.position.lerp(cp, z); G.look = G.look || new THREE.Vector3(); G.look.lerp(ct, z); C.lookAt(G.look); }
  shakes(C, rt, sway);
}
function shakes(C, rt, sway) {
  const slo = G.mode === 'run' ? clamp(G.ts / .07, .15) : 1; G.shT = (G.shT || 0) + rt * slo; const s = G.shake * G.shake * .13 * sway * slo * gfx.v.shake, t = G.shT * 31; C.position.x += Math.sin(t * 1.7) * s; C.position.y = Math.max(.18, C.position.y + Math.sin(t * 2.3 + 1) * s); C.rotateZ(Math.sin(t * 1.3 + 2) * s * .25);
}

// ---- main loop -------------------------------------------------------------
let last = 0; const app = { on: true };
export function active(on) { app.on = on; if (!on) ears.snd.rest(); if (on && stage) view.size(); }
const clock = new Clock(), pacer = new Pacer(); function frame(now) {
  requestAnimationFrame(frame); if (!app.on || G.moving) { last = now; return; } if (!view.due(now)) return; const most = view.most(G.tsUser !== 'auto'), rt = Math.min(most, (now - last) / 1000 || .016); last = now; const t0 = performance.now(); tick(clock.even(rt, most)); view.quiet = !!G.locked; view.keepUp(rt, (performance.now() - t0) / 1000);
}
const ears = new CarEars(() => ({ W, G, rep, camera: stage.camera, on: app.on }));
export function tick(rt) {
  G.real += rt; let steps = 0, st = 0;
  if (rep.on) { G.snap = rep.want !== undefined; st = rep.play(rt); }
  else if (G.mode === 'run') {
    G.ts = lerp(G.ts, timeScale(), G.first < 0 && G.near ? 1 : 1 - Math.exp(-rt * 14)); const want = timeScale(); if (G.tsUser === '0') G.ts = 0; else if (Math.abs(G.ts - want) < want * .03) G.ts = want; pacer.free = !!G.locked; const acc0 = G.acc; G.acc += pacer.next(rt, G.ts, H, view.asked(G.tsUser !== 'auto')); if (W.tick % 4 === 0) W.fine = G.ts < .3; const t0 = performance.now();
    while (G.acc >= H) { G.acc -= H; if (G.still > 1.2) W.idle(); else W.step(); steps++; if (W.tick % 12 === 0) monitor(12 * H); if (W.broken.length) { for (const i of W.broken) onBreak(i); W.broken.length = 0; } rep.tick(); if (!G.near && G.first < 0) { if (W.pn > 0 || G.town && (W.tick & 7) === 0 && street.near(W) || W.statics.some(s => !s.ramp ? W.parts.some(q => !q.dummy && q.box[3] > s.box[0] && q.box[0] < s.box[3] && q.box[5] > s.box[2] && q.box[2] < s.box[5] && q.box[1] < s.box[4]) : false)) { G.near = true; if (G.tsUser === 'auto') { G.acc = 0; break; } } } if ((steps & 3) === 0 && pacer.over(t0)) { G.acc %= H; break; } }
    pacer.done(steps, performance.now() - t0); if (G.town) street.step(steps * H); st = Math.max(0, steps * H + G.acc - acc0); if (G.first >= 0 && W.time > G.first + 1 && G.cars.every(q => Math.hypot(...q.vel()) < .35) && !(G.town && !street.resting && W.time < G.first + 25)) { G.still += st; W.calm = G.still > .35; } else if (G.still < 1.2) { G.still = 0; W.calm = false; }
    if (G.first >= 0) for (const q of G.cars) if (q.hitAt >= 0) { inspect(q); if (q.bags) q.bags += st; }
  }
  if (G.shards) { if (rep.frags(W.time, true)) G.shards = false; }
  if (!rep.on && (st > 0 || G.mode !== 'run')) { const d = st || rt, sd = steps * H; const aw = G.glass.some(g => g.F.awake || g.count !== g.last) || chunks.F.awake; if (aw && sd) grid.build(W); if (sd) { for (let r = sd; r > 1e-6; r -= 1 / 120) { const e = Math.min(r, 1 / 120); for (const g of G.glass) g.step(e, grid); chunks.step(e, grid, W); rep.frags(W.time - r + e); } } if (sd || G.mode !== 'run') effects(sd, steps); sparks.step(d); }
  // draw between physics steps: everything is shown where it was `lag` seconds before its last step
  const lag = W.lag = G.mode === 'run' && !rep.on && G.still <= 1.2 ? H - G.acc : 0; W.retreat(lag);
  for (const g of G.glass) g.sync(lag); chunks.sync(lag); sparks.exposure(G.mode === 'run' ? G.ts : 1);
  G.views.forEach(v => { const q = v.car, L = v.uni.uLamp.value; L.y = G.mode === 'run' && q.hitAt >= 0 ? 1.2 : .3; L.z = q.hitAt >= 0 && Math.sin(G.real * 9) > 0 ? 1 : .12; if (G.mode === 'run') v.update(); });
  for (const [m, b] of G.loose) { const k = b.asleep || !W.fine ? 0 : lag; m.position.set(b.p[0] - b.v[0] * k, b.p[1] - b.v[1] * k, b.p[2] - b.v[2] * k); m.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); if (k) { spin.set(-b.w[0] * k / 2, -b.w[1] * k / 2, -b.w[2] * k / 2, 1).normalize(); m.quaternion.premultiply(spin); } }
  if (!rep.on) G.shake *= Math.exp(-rt * 2.6); if (!rep.on) for (const f of stage.flash) f.intensity *= Math.exp(-rt * (f.intensity > 100 ? 3.2 : 7)); cams.grip.before(stage.camera); cams.slow = 0; camera(rt, st); cams.hold(rt); ears.frame(st, rt); { const t = G.mode === 'run' ? cams.tag : '', e = $('camtag'); if (e.textContent !== t) { e.textContent = t; e.hidden = !t; } } G.snap = false; W.restore(); smoke.step(rep.on ? 0 : st || (G.mode === 'run' ? 0 : rt), stage.camera.position);
  const U = stage.fin.uniforms; U.uCA.value = lerp(U.uCA.value, .006 + G.shake * .018, .2); if (G.shock) { if (!rep.on) G.shock.t += st; tmp.copy(G.shock.p).project(stage.camera); U.uW.value.set(tmp.x / 2 + .5, tmp.y / 2 + .5, G.shock.t * 2.4, Math.max(0, 1 - G.shock.t * 2)); if (!rep.on && G.shock.t > .6) { G.shock = null; U.uW.value.z = -1; } } U.uBars.value = lerp(U.uBars.value, G.mode === 'run' && G.cam === 'auto' && G.first < 0 ? .07 : 0, .12);
  if (G.mode === 'run') hud(); else drawOverlay(); stage.render(G.real, focus);
}

// ---- planner overlay: paths, impact marker, handles ------------------------
function makeOverlay() {
  const g = new THREE.Group(); stage.scene.add(g); const mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, depthWrite: false, toneMapped: false });
  const path = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#ff9db0') } }, vertexShader: 'attribute float ln;varying vec2 q;varying float L;void main(){q=uv;L=ln;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;varying float L;uniform float t;uniform vec3 c;void main(){float x=q.x*L-t*3.-abs(q.y-.5)*-.9;float a=smoothstep(.42,.46,fract(x))*smoothstep(.0,.08,.5-abs(q.y-.5));gl_FragColor=vec4(c*1.1,a*.75*smoothstep(0.,.06,q.x));}' });
  const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0), ln = new THREE.InstancedBufferAttribute(new Float32Array(8), 1); pg.setAttribute('ln', ln); const paths = new THREE.InstancedMesh(pg, path, 8); paths.frustumCulled = false; paths.renderOrder = 2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 64).rotateX(-Math.PI / 2), mat('#ffffff')), hit = new THREE.Mesh(new THREE.RingGeometry(.5, .62, 4, 1).rotateX(-Math.PI / 2), mat('#ff3b30')), hit2 = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.05, 48).rotateX(-Math.PI / 2), mat('#ff3b30')), hand = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .1, 24), mat('#ffffff')), stem = new THREE.Mesh(new THREE.PlaneGeometry(1, .05).rotateX(-Math.PI / 2), mat('#ffffff')); for (const m of [ring, hit, hit2, hand, stem]) { m.renderOrder = 3; g.add(m); } g.add(paths); overlay = { group: g, paths, ln, path, ring, hit, hit2, hand, stem };
}
function refresh() { G.pred = predict(); const n = $('when'); n.textContent = G.pred ? `${G.pred.house ? G.pred.house : 'Contact'} in ${G.pred.t.toFixed(2)} s` : 'No contact on this course'; save(); }
function save() { store.set(G.town ? 'scene-town' : 'scene', { org: G.org, items: G.items.map(({ t, key, x, z, yaw, v, color }) => ({ t, key, x, z, yaw, v, color })), belts: G.belts, test: G.test }); }
function drawOverlay() {
  const O = overlay, m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); O.path.uniforms.t.value = G.real; let n = 0; const T = G.pred ? G.pred.t : 1; for (const o of G.items) if (o.t === 'car' && o.v > 0 && n < 8) { const a = CARS[o.key].L / 2 + .1, L = o.v * T, f = [Math.cos(o.yaw), -Math.sin(o.yaw)]; q.setFromAxisAngle(Y, o.yaw); m.compose(new THREE.Vector3(o.x + f[0] * a, .02, o.z + f[1] * a), q, new THREE.Vector3(L, 1, 1.1)); O.paths.setMatrixAt(n, m); O.ln.array[n++] = L; } O.paths.count = n; O.paths.instanceMatrix.needsUpdate = O.ln.needsUpdate = true;
  O.hit.visible = O.hit2.visible = !!G.pred; if (G.pred) { O.hit.position.set(G.pred.x, .03, G.pred.z); O.hit2.position.copy(O.hit.position); O.hit2.scale.setScalar(1 + .12 * Math.sin(G.real * 5)); O.hit.rotation.y = G.real; }
  const o = G.items[G.sel]; O.ring.visible = O.hand.visible = O.stem.visible = !!o; if (o) { const r = o.t === 'car' ? CARS[o.key].L * .58 : Math.max(PROPS[o.key].hx, PROPS[o.key].hz) + .5, f = [Math.cos(o.yaw), -Math.sin(o.yaw)]; O.ring.position.set(o.x, .025, o.z); O.ring.scale.setScalar(r); O.hand.position.set(o.x - f[0] * (r + 1), .08, o.z - f[1] * (r + 1)); O.stem.position.set(o.x - f[0] * (r + .35), .026, o.z - f[1] * (r + .35)); O.stem.rotation.y = o.yaw; O.stem.scale.set(.8, 1, 1); }
}
function pointer(cv) {
  const rc = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at = (e, y = 0) => { rc.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), stage.camera); pl.constant = -y; const v = new THREE.Vector3(); return rc.ray.intersectPlane(pl, v); }; let drag = null;
  const pick = e => { if (G.sel >= 0) { const g = at(e, .08); if (g && g.distanceTo(overlay.hand.position) < .65) return ['turn', G.sel]; } for (const y of [.9, .5, 0]) { const g = at(e, y); if (g) for (let i = 0; i < G.items.length; i++) { const b = obb(G.items[i], 0), dx = g.x - b.x, dz = g.z - b.z; if (Math.abs(dx * b.C + dz * b.S) < b.a + .2 && Math.abs(-dx * b.S + dz * b.C) < b.b + .2) return ['move', i, g.x - b.x, g.z - b.z, y]; } } return null; };
  cv.addEventListener('pointerdown', e => { if (G.mode !== 'setup' || !e.isPrimary) return; const h = pick(e); if (h) { drag = h; G.sel = h[1]; controls.enabled = false; cv.setPointerCapture(e.pointerId); inspector(); } else drag = ['none', e.clientX, e.clientY]; });
  cv.addEventListener('pointermove', e => { if (G.mode !== 'setup') return; if (!drag) { cv.style.cursor = pick(e) ? 'grab' : ''; return; } if (drag[0] === 'none') return; const o = G.items[drag[1]], g = at(e, drag[4] || 0); if (!g) return; if (drag[0] === 'move') { o.x = clamp(Math.round((g.x - drag[2]) * 20) / 20, G.org[0] - 27, G.org[0] + 27); o.z = clamp(Math.round((g.z - drag[3]) * 20) / 20, G.org[1] - 27, G.org[1] + 27); } else { let a = Math.atan2(-(o.z - g.z), o.x - g.x) / D; a = Math.round(a / (e.shiftKey ? 1 : 5)) * (e.shiftKey ? 1 : 5); o.yaw = a * D; } place(o); });
  const up = e => { if (drag && drag[0] === 'none' && Math.hypot(e.clientX - drag[1], e.clientY - drag[2]) < 5) { G.sel = -1; inspector(); } if (drag) controls.enabled = true; drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
}
function place(o) { if (o.t === 'car') { Object.assign(o.car, { x: o.x, z: o.z, yaw: o.yaw }); o.car.pose(); o.view.update(); } else { o.mesh.position.set(o.x, 0, o.z); o.mesh.rotation.y = o.yaw; } G.test = -1; tests(); refresh(); }

// ---- interface -------------------------------------------------------------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function tests() { $('tests').innerHTML = $('tests2').innerHTML = tests_().map(([n], i) => `<button data-test="${i}" aria-pressed="${i === G.test}">${n}</button>`).join(''); }
function loadTest(i) { G.test = i; G.items = tests_()[i][1](); G.org = tests_()[i][2] || [0, 0]; G.sel = -1; tests(); build(); refresh(); homeCam(); inspector(); }
function add(key, prop) { const cars = G.items.filter(o => o.t === 'car').length; if (!prop && cars >= 6) { note('Six vehicles is the limit for now.'); return; } if (prop && G.items.length - cars >= 6) { note('Six obstacles is the limit for now.'); return; } let x = G.org[0], z = G.org[1] + 6; const busy = () => G.items.some(o => Math.hypot(o.x - x, o.z - z) < 4); for (let k = 0; busy() && k < 40; k++) { x = G.org[0] + (k % 7 - 3) * 5; z = G.org[1] + 6 + (k / 7 | 0) * 4.5; } G.items.push(prop ? p(key, x, z, 0) : c(key, x, z, 0, 22, G.items.length % 4)); G.test = -1; G.sel = G.items.length - 1; tests(); build(); refresh(); inspector(); }
function inspector() {
  const o = G.items[G.sel], e = $('inspect'); e.hidden = !o || G.mode !== 'setup'; if (e.hidden) return; const car = o.t === 'car', d = car ? CARS[o.key] : PROPS[o.key];
  e.innerHTML = `<h2>${esc(d.name)}</h2>${car ? `<p>${esc(d.blurb)}</p><dl><div><dt>Kerb weight</dt><dd>${d.mass.toLocaleString('en-US')} kg</dd></div><div><dt>Insured value</dt><dd>${money(d.price)}</dd></div></dl>
    <label for="sp">Speed <output id="spo">${spd(o.v)} ${unitName()}</output></label><input id="sp" type="range" min="0" max="60" step="0.5" value="${o.v}">
    <div class="sw" role="group" aria-label="Paint">${d.colors.map((k, i) => `<button data-col="${k}" style="--c:${k}" aria-pressed="${k === o.color}" aria-label="Paint ${i + 1}"></button>`).join('')}</div>` : '<p>Does not move. Has never moved.</p>'}
    <div class="row"><button data-turn="-15" aria-label="Turn left">Turn left</button><button data-turn="15" aria-label="Turn right">Turn right</button><button id="del">Remove</button></div>`;
}
let noteT; function note(s) { const n = $('note'); n.textContent = s; n.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => n.hidden = true, 3200); }
function feed(name, price) { const f = $('feed'), e = document.createElement('li'); e.innerHTML = `<span>${esc(name)}</span><b>${price ? money(price) : 'n/a'}</b>`; f.prepend(e); while (f.children.length > 6) f.lastChild.remove(); }
function cost(q) { let s = 0, n = 0; const T = q.T; for (let i = q.n0; i < q.n0 + T.bodyN; i++) { s += Math.min(1, W.dmg[i]); n++; } q.crumple = s / n; return Math.min(q.d.price * 1.6, q.d.price * Math.min(1, q.crumple * 2.1) + q.claims.reduce((a, b) => a + b[1], 0)); }
const rate = () => bar.rate(G.tsUser === '0' ? 0 : G.ts, rep.on ? 1 : pacer.k);
// ---- replay deck -----------------------------------------------------------
function reel() {
  const s = rep.stat, t = rep.t - Math.max(0, rep.firstT); $('sum').textContent = money(s.total); $('pg').textContent = s.peak.toFixed(0) + ' g'; $('kj').textContent = Math.round(s.bent).toLocaleString('en-US') + ' kJ'; $('gl').textContent = Math.round(s.glass).toLocaleString('en-US'); rate();
  if (!rep.hold) $('scrub').value = rep.t; $('clock').textContent = rep.firstT < 0 ? `${rep.t.toFixed(3)} s` : `${t < 0 ? '\u2212' : '+'}${Math.abs(t).toFixed(3)} s`; if (rep.done && G.tsUser !== '0' && !rep.hold) { G.lastTs = G.tsUser; setTs('0'); }
}
function watch() {
  if (G.mode !== 'run' || rep.on) return; if (!rep.ready) { note('Nothing recorded yet. Let it roll for a moment.'); return; } $('report').hidden = true; rep.enter(); G.tsUser = 'auto'; G.shot = -1; bar.replay(true); const e = $('scrub'), a = rep.T[0], b = rep.end; e.min = a; e.max = b; setTs('auto');
  const at = (t, k, n) => `<i class="${k}" title="${n}" style="left:${clamp((t - a) / (b - a)) * 100}%"></i>`; $('ticks').innerHTML = G.cars.filter(q => q.hitAt >= 0).map(q => at(q.hitAt, 'hit', esc(q.d.name) + ' hit')).join('') + rep.booms.map(x => at(x.t, 'bang', 'Detonation')).join('');
}
function leave() { if (!rep.on) return; rep.exit(); G.snap = true; setTs(G.tsUser); offAir(); }
function offAir() { bar.replay(false); }
function toggle() { if (G.tsUser !== '0') { G.lastTs = G.tsUser; setTs('0'); } else { if (rep.on && rep.done) rep.want = Math.max(rep.T[0], rep.firstT - .8); setTs(G.lastTs || 'auto'); } }
let frames = null;
let hudT = 0;
function hud() {
  if (rep.on) { reel(); return; } if (W.time > 0) rep.stats(G.total, Math.max(0, ...G.cars.map(q => q.peakG)), G.bent);
  if (G.real - hudT > .05) { hudT = G.real; G.total = G.cars.reduce((a, q) => a + cost(q), 0) + (G.town ? street.cost() : 0); G.shown = Math.abs(G.total - G.shown) < 40 ? G.total : lerp(G.shown, G.total, .22); $('sum').textContent = money(G.shown); const g = Math.max(0, ...G.cars.map(q => q.peakG)); $('pg').textContent = g.toFixed(0) + ' g'; $('kj').textContent = Math.round(bent()).toLocaleString('en-US') + ' kJ'; $('gl').textContent = G.glassN.toLocaleString('en-US'); rate(); }
  { const w = G.first >= 0 && G.real - G.firstReal > 4; bar.after((w || G.report) && $('report').hidden, w || G.report); if (G.first >= 0 && !G.asided) { G.asided = true; bar.aside(true); } if ($('replay').disabled === !!rep.ready) $('replay').disabled = !rep.ready; }
  if (!G.report && G.first >= 0 && G.real - G.firstReal > 12 && W.time - G.first > 3 && G.tsUser !== '0' && (G.boomReal === undefined || G.real - G.boomReal > 8)) report(); if (!G.report && G.first < 0 && W.time > 7) report();
}
const REMARKS = q => { const r = []; if (q.out?.some(Boolean)) r.push('Occupant exited via the windscreen. Policy covers doors only.'); if (q.blown) r.push('Claimant states the vehicle "just did that". Under review.'); if (q.fire && !q.blown) r.push('Vehicle continued to depreciate after impact, by burning.'); const wl = q.wheels.filter(w => !w.on).length; if (wl) r.push(`${wl} wheel${wl > 1 ? 's' : ''} no longer party to this policy.`); if (q.bread) r.push('Bread not covered. Bread is never covered.'); if (q.peakG > 60) r.push('Dummy has requested a transfer.'); if (q.crumple < .03) r.push('Will buff out.'); if (q.speed === 0 && q.crumple >= .03) r.push('Was parked. Regrettable.'); if (q.crumple > .3) r.push('Boot space reduced. Bonnet space also reduced.'); if (!r.length) r.push('Driver describes conditions as "fine until then".'); return r[0]; };
const pulse = new Pulse(); let deck = null; /* what the pages after the form are made of */
function report() {
  G.report = true; const tot = G.cars.reduce((a, q) => a + cost(q), 0) + (G.town ? street.cost() : 0), rec = tot > G.best; if (rec) { G.best = tot; store.set('best', Math.round(tot)); } $('report').hidden = false; $('stamp').textContent = G.cars.some(q => cost(q) > q.d.price * .6) ? 'Total loss' : tot > 500 ? 'Repairable' : 'No claim'; $('rt').textContent = money(tot); $('rb').textContent = rec ? 'Highest claim on this machine' : `Highest claim: ${money(G.best)}`;
  $('rows').innerHTML = G.cars.map(q => { const C = cost(q); return `<section><h3><i style="background:${esc(q.color)}"></i>${esc(q.d.name)}<b>${money(C)}</b></h3><div class="bar"><span style="width:${clamp(C / q.d.price) * 100}%"></span></div><p>${Math.round(clamp(C / q.d.price, 0, 9.99) * 100)}% of value, ${spd(q.topSpeed)} ${unitName()} top speed, ${q.peakG.toFixed(0)} g peak, ${q.lost} major part${q.lost === 1 ? '' : 's'} lost</p><p class="rem">${esc(REMARKS(q))}</p></section>`; }).join('') + (G.town ? street.hurt().map(([n, c, up]) => `<section><h3><i style="background:#8f8c84"></i>${esc(n)}<b>${money(c)}</b></h3><p class="rem">${up < .9 ? 'No longer the building it was.' : up < 1 ? 'Now has a drive-through.' : 'Open for business. Also open in general.'}</p></section>`).join('') : '');
  (deck ||= new Claim($('report'), { store, id: () => 'cars' })).open(G.claims, tot, h => carPages(h, { K: pulse, W, G, cost, spd, unit: unitName(), hurt: G.town ? street.hurt() : [] }));
}
function ui() {
  if (!rep.on) offAir();
  const r = G.mode === 'run'; document.body.dataset.mode = G.mode; $('setup').hidden = r; $('run').hidden = !r; $('report').hidden = true; if (r && !G.first >= 0) $('feed').innerHTML = ''; if (G.mode === 'setup') { G.boomReal = undefined; $('feed').innerHTML = ''; } bar.planning(!r); bar.aside(G.first >= 0 && r); inspector(); $('belts').setAttribute('aria-pressed', G.belts); $('replay').disabled = !rep.ready; bar.refresh();
}
/* choosing a speed while paused is only choosing: Play is what starts it */
function pickTs(v) { if (G.tsUser !== '0' || v === '0') { if (v === '0' && G.tsUser !== '0') G.lastTs = G.tsUser; return setTs(v); } G.lastTs = v; setTs('0'); }
function setTs(v) { G.tsUser = v; bar.time(v, G.lastTs); }
/* the bar, its trays, the menu and the keys: ui/bar.js */
let bar = null, mischief = null; const again = () => { G.boomReal = undefined; start(); };
function controls_() {
  mischief = new Mischief({ G, rep, sparks, rr, get W() { return W; }, camera: () => stage.camera, work: f => { G.energy -= kinetic(); f(); G.energy += kinetic(); }, claim, detonate, dropWheel, breakPane, detach, dropAtt });
  bar = new Bar($('cars'), {
    p: '', store, active: () => app.on, go: start, back,
    places: { list: () => [['hall', 'Test hall', 'A clean floor and a wall that does not move.'], ['town', 'Downtown', 'Corners, shop windows, other people.']], get: () => G.town ? 'town' : 'hall', set: async id => { if (rep.on) leave(); if (G.mode === 'run') back(); await goPlace(id); } },
    five: { id: 'test', word: 'Test', icon: 'test', tray: '<h3>Run another test</h3><div class="strip" id="tests2" role="group" aria-label="Tests"></div>' }, six: { id: 'edit', word: 'Edit', icon: 'edit', act: back },
    touch: { tools: TOOLS, set: id => { G.tool = id; }, on: on => { $('view').style.cursor = on ? 'crosshair' : ''; if (on && !cams.free) setCam('orbit'); } },
    fails: { list: () => MISHAPS, quick: MISHAPS.map(f => f.id), fire: k => { if (!mischief.fire(k)) note('Not now.'); ui(); }, state: k => ({ off: G.mode !== 'run' || rep.on || !mischief.can(k) }) },
    pause: toggle, again, watch, leave, report: () => report(), ts: pickTs, step: n => frames.step(n), camera: () => { const m = IDS[(IDS.indexOf(G.cam) + 1) % IDS.length]; setCam(m, cams.view(m)); },
    keys: { x: () => detonate(), t: () => { if (cams.free) cams.setTrack(!cams.track); } }, plan: { delete: () => $('del')?.click(), backspace: () => $('del')?.click() }, help: [['X', 'Detonate'], ['Delete', 'Remove what is selected while planning'], ['Escape', 'From a test back to planning']] });
  bar.panel.add({ id: 'start', title: 'Test', note: () => tests_()[G.test]?.[0] || 'Your own', items: [{ kind: 'choice', label: 'Set-up', list: () => tests_().map(([n], i) => [i, n]), get: () => G.test, set: i => { pickTest(i); } }, { kind: 'switch', label: 'Seat belts', hint: 'From the next run on.', get: () => G.belts, set: on => { G.belts = on; $('belts').setAttribute('aria-pressed', on); save(); } }] })
    .add({ id: 'replays', title: 'Replays', items: [{ kind: 'text', text: () => rep.on ? 'Playing back this crash.' : G.mode === 'run' && rep.ready ? 'This test is being recorded.' : 'Nothing recorded yet.' }, { kind: 'buttons', label: 'This crash', hint: 'Car tests cannot be saved to a file yet.', list: () => [{ id: 'watch', text: rep.on ? 'Exit' : 'Watch replay', off: G.mode !== 'run' || !rep.ready }], pick: () => { rep.on ? leave() : watch(); if (innerWidth < 900) bar.panel.close(); } }] })
    .add(gfx.section(() => view)).add(ears.snd.menu()).add({ id: 'look', title: 'Display', items: [{ kind: 'choice', label: 'Units', list: () => [['mph', 'mph'], ['kph', 'km/h']], get: () => G.unit, set: v => { G.unit = v; store.set('unit', v); ui(); } }] });
}
/* a test chosen while another one runs starts at once */
function pickTest(i) { const run = G.mode === 'run'; if (rep.on) leave(); if (run) back(); loadTest(i); if (run) again(); bar.panel.refresh(); }
function wire() {
  const on = (id, f) => $(id).addEventListener('click', f); $('palette').innerHTML = Object.entries(CARS).map(([k, d]) => `<button data-add="${k}">${d.name}</button>`).join('') + Object.entries(PROPS).map(([k, d]) => `<button data-prop="${k}">${d.name}</button>`).join(''); cams.tray($('cams'), setCam); 
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = b.dataset, o = G.items[G.sel]; if (s.place) goPlace(s.place); if (s.test) pickTest(+s.test); if (s.add) add(s.add); if (s.prop) add(s.prop, 1); if (s.col && o) { o.color = s.col; o.view.setColor(s.col); inspector(); save(); } if (s.turn && o) { o.yaw -= s.turn * D; place(o); } if (b.id === 'del' && o) { G.items.splice(G.sel, 1); G.sel = -1; G.test = -1; tests(); build(); refresh(); inspector(); } });
  $('inspect').addEventListener('input', e => { if (e.target.id !== 'sp') return; const o = G.items[G.sel]; o.v = +e.target.value; o.car.speed = o.v; $('spo').textContent = `${spd(o.v)} ${unitName()}`; refresh(); });
  on('go', start); on('edit2', back);
  on('belts', () => { G.belts = !G.belts; ui(); save(); }); 
  { let dx = 0, dy = 0; const v = $('view'); v.addEventListener('pointerdown', e => { dx = e.isPrimary ? e.clientX : -99; dy = e.clientY; }); v.addEventListener('pointerup', e => { if (e.isPrimary && bar.touching && G.mode === 'run' && !rep.on && Math.hypot(e.clientX - dx, e.clientY - dy) < 9 && !mischief.touch(G.tool, e.clientX, e.clientY)) note('Nothing there to break.'); }); }
  const e = $('scrub'); e.addEventListener('input', () => { rep.hold = true; rep.want = +e.value; }); for (const k of ['change', 'pointerup', 'blur']) e.addEventListener(k, () => { rep.hold = false; });
  frames = new Frames($('reel'), { t: () => rep.t, zero: () => Math.max(rep.T[0], rep.firstT), range: () => [rep.T[0], rep.end], live: () => rep.on, go: t => { rep.want = t; }, play: () => { if (G.tsUser === '0') toggle(); }, run: () => rep.T, place: t => (t - rep.T[0]) / Math.max(1e-3, rep.end - rep.T[0]), pause: () => { if (G.tsUser !== '0') toggle(); } });
  addEventListener('resize', () => app.on && view.size());
}
/* the hall or the town. The town shares its land with the flying maps, so if one of those is open the page starts over */
export const inTown = () => !!street;
const places = () => { for (const b of document.querySelectorAll('[data-place]')) b.setAttribute('aria-pressed', (b.dataset.place === 'town') === G.town); };
async function goPlace(id, first) {
  const town = id === 'town'; if (town === G.town || G.moving) return; store.set('place', id); if (town && !street && window.tlLand) { const u = new URLSearchParams(location.search); u.set('app', 'cars'); location.replace(location.pathname + '?' + u); return; }
  G.moving = true; if (town && !street) { const L = $('load'); L.hidden = false; const say = async (f, m) => { $('prog').style.width = f * 100 + '%'; if (m) $('msg').textContent = m; await new Promise(r => setTimeout(r, 0)); }; try { await say(.01, 'Closing the road'); const { Street } = await import('./street.js'), t = new Street({ stage, W, smoke, sparks, chunks }); await t.load(say); street = t; rep.town = t.track; } catch (e) { console.error(e); store.set('place', 'hall'); if (!first) L.hidden = true; G.moving = false; note('Downtown would not load.'); return; } if (!first) L.hidden = true; }
  G.moving = false; G.town = town; if (town) street.open(); else { street?.close(); W.town = null; } graphics(null, gfx.v); const s = store.get(town ? 'scene-town' : 'scene', null); if (s && Array.isArray(s.items) && s.items.length && s.items.every(o => (o.t === 'car' ? CARS : PROPS)[o.key]) && (!town || Array.isArray(s.org))) { G.items = s.items.map(o => ({ ...o })); G.org = s.org || [0, 0]; G.test = s.test ?? -1; if (!first) { tests(); build(); refresh(); homeCam(); inspector(); } } else if (first) { G.test = 0; G.items = tests_()[0][1](); G.org = [0, 0]; } else loadTest(0); places();
}
function graphics(C, v) { thick.k = v.thick; sparks.m.geometry.instanceCount = Math.ceil(sparks.n * v.sparks); if (!C || C.has('water') || C.has('res')) stage.mirrorOn = v.water > 1; const L = street?.land; if (L) { L.shadowK = v.reach; L.treeK = v.trees; L.grassK = v.grass; } for (const k of ['reach', 'trees', 'grass']) view.has[street?.on ? 'add' : 'delete'](k); view.shadows(); }
export async function boot() {
  const keys = Object.keys(CARS), msg = $('msg'), meter = $('prog'); const paint = () => new Promise(r => setTimeout(r, 20));
  try { stage = new Stage($('view')); } catch (e) { msg.textContent = 'This needs WebGL 2, which this browser has switched off.'; console.error(e); return; }
  W = new World(); if (!new URLSearchParams(location.search).has('js')) attach(W); sparks = new Sparks(stage.scene); smoke = new Smoke(stage.scene); chunks = new Chunks(stage.scene); pointer($('view')); view = stage.view = new Screen({ id: 'cars', R3: stage.renderer, comp: stage.composer, camera: stage.camera, bloom: stage.bloom, fin: stage.fin, sun: () => street?.on && street.land?.sun || stage.sun, k: 1.25, part: 1, shade: 2, coarse: .024, fine: .024, has: ['thick', 'sparks', 'mirror', 'ripple'], sized: d => stage.sized(d), live: () => app.on, kept: () => pacer.k, lower: s => { if (s < .65) stage.mirrorOn = false; }, change: graphics }); view.start(); controls = flip(new OrbitControls(stage.camera, $('view'))); controls.enableDamping = true; controls.maxPolarAngle = 1.53; controls.minDistance = 2.5; controls.maxDistance = 48; makeOverlay();
  rep = new Replay({ G, W, stage, sparks, smoke, chunks, onRewind: () => { $('feed').innerHTML = ''; } }); chunks.tap = (i, a, b, c) => rep.on || rep.ev.push([W.time, () => chunks.look(i, a, b, c)]);
  for (let i = 0; i < keys.length; i++) { msg.textContent = `Building ${CARS[keys[i]].name}`; meter.style.width = `${(i + .5) / keys.length * 100}%`; await paint(); template(keys[i], CARS[keys[i]]); } meter.style.width = '100%'; msg.textContent = 'Fuelling'; await paint();
  const s = store.get('scene', null); G.test = 0; G.items = TESTS[0][1](); if (s && Array.isArray(s.items) && s.items.length && s.items.every(o => (o.t === 'car' ? CARS : PROPS)[o.key])) { G.items = s.items.map(o => ({ ...o })); G.belts = s.belts !== false; G.test = s.test ?? -1; }
  cams = new CarCams({ G, W, rep, stage, controls, focus, street: () => street }); Object.assign(G.view, store.get('views', {}));
  controls_(); wire(); bar.tool('kick'); if (store.get('place', 'hall') === 'town') await goPlace('town', true); places(); tests(); build(); G.mode = 'setup'; refresh(); homeCam(); ui();  window.__tl = { ears, bar, gfx, view, get mischief() { return mischief; }, tick, cams, get street() { return street; }, goPlace, get sel() { return G.sel; }, rep, watch, leave, G, W, stage, tick, start, back, loadTest, detonate, setCam, setTs, get smoke() { return smoke; }, sparks, chunks }; if (!new URLSearchParams(location.search).has('manual')) requestAnimationFrame(frame);
}
