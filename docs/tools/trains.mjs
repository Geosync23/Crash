// Runs and crashes trains without any graphics: the real line and land, the real failures, cars with everything that is in them.
//
//   node docs/tools/trains.mjs <train> [crashes] [first seed] [cars]     50 crashes from seed 1, four at a time; one line each and a summary
//   node docs/tools/trains.mjs bullet 1 7                          one crash, with what happened in it
//   node docs/tools/trains.mjs bullet weigh                        nodes, sheets, beams, items, triangles and build time of every car
//
// LAW='{"zip":2}' in the environment changes the tearing rules of every car for a trial (src/jet/shell.js).
//
// A crash counts as bad when a number is broken, when the train gains energy that neither the drive nor a slope can explain, when a sheet
// is thrown more than 60 m above both the ground and the line, or when anything ends up further away than its speed could have carried it.
// Needs node_modules/three (docs/development.md).
import { spawn } from 'child_process'; import { fileURLToPath } from 'url'; import os from 'os';
const FLEET = { commuter: ['fleet-commuter.js', 'commuter-look.js'], bullet: ['fleet-bullet.js', 'bullet-look.js'], lrv: ['fleet-lrv.js', 'lrv-look.js'], freight: ['fleet-freight.js', 'freight-look.js'] };
const [, me, id = 'bullet', many = '50', from = '1', cars = '', part] = process.argv, src = new URL('../../src/', import.meta.url), load = f => import(new URL(f, src));
if (many !== 'weigh' && !part && +many > 1) {
  const n = Math.min(4, os.cpus().length), t0 = Date.now(); let out = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise(done => { const p = spawn(process.execPath, [fileURLToPath(import.meta.url), id, many, from, cars, `${i}/${n}`]); let b = ''; p.stdout.on('data', d => { b += d; const L = b.split('\n'); b = L.pop(); for (const l of L) { console.log(l); if (l.startsWith(' ')) out.push(l); } }); p.stderr.on('data', d => process.stderr.write(d)); p.on('close', done); })));
  const bad = out.filter(l => l.includes('BAD')).length; console.log(`${id}: ${out.length} of ${many} crashes finished, ${bad} bad, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad || out.length < +many ? 1 : 0);
}
globalThis.matchMedia = () => ({ matches: false });
let q = 1; const seed = s => { q = Math.imul(s + 1, 2654435761) | 0; }; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const { srand } = await load('jet/shell.js'), { Train } = await load('train/sim.js'), { Load } = await load('train/load.js'), { FAILS, fire } = await load('train/failures.js'), { Track } = await load('train/track.js'), THREE = await import('three');
const haze = { hazeUniforms: {}, hazeChunk: '' }, lands = {}, land = k => lands[k] ||= (L => { const g = L.land.ground(); return { L, G: { ...g, max: g.maxHeight, height: (x, z, N, o) => N ? g.heightN(x, z, N, o) : g.base(x, z) } }; })(new Track(k)), hyp = Math.hypot;
function build(F, K, n) {
  const list = F.TRAIN.consist(n), made = list.map(([k, dir], i) => { srand(11 + i); const t0 = performance.now(), J = F.make(k); J.no = i; J.dir = dir; J.tail = dir < 0; J.ms = performance.now() - t0; return { J, dir }; }); return made;
}
if (many === 'weigh') {
  const F = await load('train/' + FLEET[id][0]), K = await load('train/' + FLEET[id][1]); seed(1); build(F, K, +from > 1 ? +from : F.TRAIN.cars); /* once to get warm */ const set = build(F, K, +from > 1 ? +from : F.TRAIN.cars), T = new Train({ cars: set, track: land('field').L, ground: land('field').G }); const sum = [0, 0, 0, 0, 0, 0];
  T.cars.forEach((c, i) => { const { S } = c.J, t0 = performance.now(), l = new (K.LOOK.Load || Load)(c, new THREE.Group(), land('field').G, haze, K.LOOK), ms = performance.now() - t0, v = [S.nn, S.nt, S.nb, l.items.length, l.tris, c.J.ms + ms]; v.forEach((x, k) => sum[k] += x); console.log(`${String(c.J.kind).padEnd(12)} ${(c.J.m / 1000).toFixed(0).padStart(4)} t  nodes ${v[0]}  sheets ${v[1]}  beams ${v[2]}  items ${v[3]}  triangles ${v[4]}${l.outer ? ' (closed ' + l.outer + ')' : ''}  built in ${v[5].toFixed(0)} ms`); });
  console.log(`all ${T.cars.length}: nodes ${sum[0]}  sheets ${sum[1]}  beams ${sum[2]}  items ${sum[3]}  triangles ${sum[4]}  ${sum[5].toFixed(0)} ms, ${T.len.toFixed(0)} m`); process.exit();
}
const F = await load('train/' + FLEET[id][0]), K = await load('train/' + FLEET[id][1]), [pi, pn] = (part || '0/1').split('/').map(Number), one = +many === 1;
for (let s = +from; s < +from + +many; s++) {
  if ((s - +from) % pn !== pi) continue; seed(s); srand(s * 7 + 1); const t0 = performance.now(), D = F.TRAIN, R = Math.random, place = R() < .7 ? 'field' : 'mountain', { L, G } = land(place); L.mend();
  const set = build(F, K, +cars || D.cars); if (process.env.LAW) for (const c of set) c.J.spec.law = { ...c.J.spec.law, ...JSON.parse(process.env.LAW) }; const notch = place === 'field' ? 2 + R() * 2.5 | 0 : 1 + R() * 2 | 0, v = Math.max(9, D.top * D.notch[notch]), T = new Train({ cars: set, track: L, ground: G, s: L.startFor(v, 5), v, top: D.top, power: D.power, brake: D.brake }), loads = T.cars.map(c => new (K.LOOK.Load || Load)(c, new THREE.Group(), G, haze, K.LOOK)); T.want = v;
  const keys = Object.keys(FAILS).filter(k => !['part', 'brakes', 'asleep', 'bomb', 'hot', 'leak', 'shift', 'head', 'rear', 'wagon', 'gates', 'pier', 'slide', 'points'].includes(k)), key = keys[R() * keys.length | 0], box = { train: T, L, G: {}, note() { }, claim() { }, mark() { }, rr: (a, b) => a + (b - a) * R(), notch() { }, later: (t, f) => soon.push([T.time + t, f]), ahead: m => T.lead.s + Math.max(m, T.v * 1.5), look: null, tear: (kind, len) => L.tear(T.lead.s + Math.max(60, T.v * 1.5), len, kind) };
  const soon = []; let bad = '', y0 = 0, e0 = 0, eMax = 0, far = 0, high = 0, fastest = 0, steps = 0, ms = 0, t1 = -1, done = false, failed = false; const energy = () => { let e = 0; for (const c of T.cars) { if (!c.soft) { e += c.M * (c.V[0] ** 2 + c.V[1] ** 2 + c.V[2] ** 2) / 2 + c.M * 9.81 * c.c[1]; continue; } const { v, w, p, nn } = c.S; for (let i = 0; i < nn; i++) e += (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2) / w[i] / 2 + 9.81 * p[i * 3 + 1] / w[i]; } return e; }, kin = () => T.cars.reduce((a, c) => a + c.M * (c.V[0] ** 2 + c.V[1] ** 2 + c.V[2] ** 2) / 2, 0); let k0 = 0;
  const H = T.h, END = 26; while (T.time < END && !done) {
    for (let i = soon.length; i--;) if (T.time >= soon[i][0]) soon.splice(i, 1)[0][1]();
    const a = performance.now(); for (let k = 0; k < 10; k++) T.step(); for (const e of T.ev.splice(0)) { if (e.k === 'wake' || e.k === 'derail') loads[T.cars.indexOf(e.car)]?.rattle(); if (one && e.k !== 'hit') console.log(`${e.t.toFixed(2)} s  ${e.k} ${e.why || ''} ${e.car ? 'car ' + (T.cars.indexOf(e.car) + 1) : 'cars ' + (e.a + 1) + ' and ' + (e.b + 1)}`); }
    T.cars.forEach((c, i) => { if (!loads[i]) return; if (!c.still) loads[i].check(10 * H, () => { }); if (loads[i].begin()) for (let k = 0; k < 2; k++) loads[i].step(5 * H, k, 2); c.S.ev.length = 0; }); if (t1 >= 0) { ms += performance.now() - a; steps += 10; }
    if (T.time > .5 && !failed) { failed = true; if (key === 'fast' ? !fire(key, box) : !fire(key, box)) T.derail(T.cars[0], 0, 'axle'); }
    if (T.first >= 0 && t1 < 0) { t1 = T.time; e0 = energy(); k0 = kin(); y0 = L.at(T.lead.s).p[1]; } if (T.first < 0 && T.time > 14) T.derail(T.cars[R() * T.cars.length | 0], R() * 2 | 0, 'axle');
    if (t1 >= 0 && T.tick % 30 === 0) { const e = energy(); if (!Number.isFinite(e)) { bad = 'broken number'; break; } eMax = Math.max(eMax, e); for (const c of T.cars) if (c.soft && !c.still) { const { p, v, nn } = c.S; for (let i = 0; i < nn; i += 3) { const o = i * 3, s2 = hyp(v[o], v[o + 1], v[o + 2]); if (s2 > fastest) fastest = s2; const h = p[o + 1] - Math.max(y0, G.base(p[o], p[o + 2])); if (h > high) high = h; } } }
    if (T.calm > 1.2 || (t1 >= 0 && T.time > t1 + 9)) done = true;
  }
  /* how far from the line and from its own car did everything get? */ let lost = 0, loose = 0; const reach = 60 + (T.fastest || v) * 9; T.cars.forEach((c, i) => { for (const l of loads[i].items) { if (l.on) loose++; if (![...l.p, ...l.q].every(Number.isFinite)) bad ||= 'broken item'; if (l.on && hyp(l.p[0] - c.c[0], l.p[2] - c.c[2]) > reach) lost++; if (l.on) far = Math.max(far, hyp(l.p[0] - c.c[0], l.p[2] - c.c[2])); if (l.on && l.p[1] < G.base(l.p[0], l.p[2]) - 3) lost++; } });
  const gain = (eMax - e0) / (k0 + 1e6), soft = T.cars.filter(c => c.soft).length; if (!bad && gain > .25) bad = 'energy'; if (!bad && high > 60) bad = 'too high'; if (!bad && lost) bad = lost + ' items lost'; const full = T.cars.filter(c => c.S.nn + 4 >= c.S.maxN).length;
  let pieces = 0; const big = []; for (const c of T.cars) if (c.soft) { const u = c.S.pieces(), n = new Map(); for (let i = 0; i < c.S.nt; i++) { const r = u[c.S.t[i * 3]]; n.set(r, (n.get(r) || 0) + 1); } pieces += n.size; big.push(Math.max(...n.values()) / c.S.nt); }
  console.log(` ${String(s).padStart(3)} ${place.padEnd(8)} ${key.padEnd(6)} ${(v * 3.6).toFixed(0).padStart(3)} km/h  soft ${soft}/${T.cars.length}  pieces ${String(pieces).padStart(4)}  largest ${big.length ? (big.reduce((a, b) => a + b, 0) / big.length * 100).toFixed(0) + ' % (' + (Math.min(...big) * 100).toFixed(0) + ')' : '-'}  loose ${String(loose).padStart(4)}, up to ${far.toFixed(0).padStart(3)} m  energy ${gain < 0 ? '' : '+'}${(gain * 100).toFixed(1)} %  highest ${high.toFixed(0)} m  fastest ${fastest.toFixed(0)}/${(T.fastest || 0).toFixed(0)} m/s  ${full ? 'full shells ' + full + '  ' : ''}${(ms / Math.max(1, steps) / H / 1000).toFixed(2)} s per s  ${((performance.now() - t0) / 1000).toFixed(1)} s${bad ? '  BAD: ' + bad : ''}`);
}
