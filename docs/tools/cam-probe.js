/* Measures what a camera shows. Runs inside the page (shot.mjs serves the whole repository), without drawing:

     node docs/tools/shot.mjs road /tmp/x "import('/docs/tools/cam-probe.js').then(m => m.run({ cam: 'auto', view: 0, sec: 30 }))"

   run({ sec, warm, act(X), step }) -> {
     hidden, out    share of samples in which the subject is behind something, or outside the picture
     small          share in which it fills less than 3 % of the height of the picture
     impacts, seen  how many collisions happened while watching, and how many of them could be seen
     cuts, shortest, mean   the cuts and the length of the shots between them, in seconds on the screen
     turn, jerk     95th percentile of turning speed (degrees a second) and of how fast that changes, without the cuts
     inside         share of samples with the lens inside something
     plan           collisions the camera went to see, and how many of them took place in front of it
     ms, worst      mean and longest time the cameras take for a picture }
   Nothing here uses the cameras' own idea of what is visible: it traces its own rays. */
const { hypot, abs, max, min, tan, acos, PI } = Math;
const quant = (L, q) => L.length ? L.slice().sort((a, b) => a - b)[min(L.length - 1, L.length * q | 0)] : 0;

/* one adapter for each mode: subject() -> { p, r, pts, skip }, block(ax, ay, az, bx, by, bz, skip), bangs() -> list */
const ROAD = X => {
  const at = (i, k) => X.S.P[i * 3 + k];
  const block = (a, b, skip, also = -1) => {
    const S = X.S, H = X.lay.height;
    for (let k = 1; k < 24; k++) {
      const t = k / 24.5, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
      if (H(x, z) > a[1] + (b[1] - a[1]) * t + .05) return true;
    }
    for (let i = 0; i < S.N; i++) {
      if (!S.mode[i] || S.group[i] === skip && skip >= 0 || S.group[i] === also && also >= 0) continue;
      if (S.kind[i] === 'lamp' || S.kind[i] === 'leg') continue; /* a thin post hides nothing for long */
      const m = i * 9, R = S.R, px = a[0] - at(i, 0), py = a[1] - at(i, 1), pz = a[2] - at(i, 2);
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; let t0 = 0, t1 = .985, ok = true;
      for (let k = 0; k < 3 && ok; k++) {
        const q = R[m + k] * px + R[m + 3 + k] * py + R[m + 6 + k] * pz, v = R[m + k] * dx + R[m + 3 + k] * dy + R[m + 6 + k] * dz;
        let A = (S.lo[i * 3 + k] * .94 - q) / v, B = (S.hi[i * 3 + k] * .94 - q) / v; if (A > B) [A, B] = [B, A];
        t0 = max(t0, A); t1 = min(t1, B); if (t0 > t1) ok = false;
      }
      if (ok) return true;
    }
    return false;
  };
  return {
    block, now: () => X.S.time, cam: X.camera, bangs: () => X.tape.bangs, cams: X.cams, hit: () => !!X.G.first,
    subject() {
      const S = X.S, i = X.cams.subject?.() ?? X.G.hero; if (Array.isArray(i)) { const g = (i.who || []).map(q => q >= 0 ? S.group[q] : -1); return { p: i, r: 2, pts: [i], skip: g[0] ?? -1, also: g[1] ?? -1 }; } if (!(i >= 0) || !S.mode[i]) return null;
      const h = [0, 1, 2].map(k => S.half[i * 3 + k]), P = (x, y, z) => S.point(i, x + S.cg[i * 3], y + S.cg[i * 3 + 1], z + S.cg[i * 3 + 2]);
      return { p: [at(i, 0), at(i, 1), at(i, 2)], r: h[0], pts: [P(0, 0, 0), P(h[0] * .7, h[1] * .3, 0), P(-h[0] * .7, h[1] * .3, 0), P(0, h[1] * .8, h[2] * .6), P(0, h[1] * .8, -h[2] * .6)], skip: S.group[i] };
    },
    inside: p => { const S = X.S; if (p[1] < X.lay.height(p[0], p[2])) return true; for (let i = 0; i < S.N; i++) if (S.mode[i] && S.inside(i, ...p, 0, 0, 0) >= 0) return true; return false; }
  };
};
export async function run({ sec = 30, warm = 0, act, step = 1 / 30, sample = .1, ad } = {}) {
  const X = window.__road || window.__jet || window.__ship || window.__tl; if (X === window.__road) X.lay = await import('/src/road/lay.js');
  const A = ad || ROAD(X), C = A.cam, G = X.G, project = p => { const v = C.position.clone().set(...p).project(C); return v; };
  G.noDraw = true; for (let t = 0; t < warm; t += step) X.tick(step); act?.(X);
  const O = { n: 0, hidden: 0, out: 0, small: 0, inside: 0, none: 0, impacts: 0, seen: 0 }, turn = [], jerk = [], cuts = [], names = {};
  let q0 = C.quaternion.clone(), p0 = C.position.clone(), w0 = 0, last = 0, next = 0, ms = 0, worst = 0, frames = 0, f0 = C.fov, was = false, bn = A.bangs().length, b0 = A.now();
  const T = A.cams, U = T?.update, st = T?.crew?.stats, s0 = st ? [st.planned, st.came] : [0, 0]; if (U) T.update = function (...a) { const t = performance.now(); U.apply(this, a); const d = performance.now() - t; ms += d; if (d > worst) worst = d; };
  for (let t = 0; t < sec; t += step) {
    X.tick(step); frames++; C.updateMatrixWorld(); C.updateProjectionMatrix();
    const w = 2 * acos(min(1, abs(C.quaternion.dot(q0)))) * 180 / PI / step, s = A.subject(), mv = C.position.distanceTo(p0), v = s?.v ? hypot(...s.v) * step : 45 * step;
    const isCut = A.cams?.cutNow ?? (mv > 6 + v * 2 || w > 420); const zoom = 45 / C.fov;
    if (isCut) { if (last > 0) cuts.push(t - last); last = t; was = true; } else { if (!was) jerk.push(abs(w - w0) / step * zoom); turn.push(w * zoom); was = false; }
    w0 = w; q0.copy(C.quaternion); p0.copy(C.position); const kn = A.cams?.kindName?.(); if (kn) names[kn] = (names[kn] || 0) + step;
    const c = [C.position.x, C.position.y, C.position.z];
    const B = A.bangs(), now = A.now(); for (const b of X.tape?.on ? B.filter(b => b.t > b0 && b.t <= now) : B.slice(bn)) { if (b.dv < 5) continue; O.impacts++; const n = project([b.x, b.y, b.z]), d = hypot(b.x - c[0], b.y - c[1], b.z - c[2]); if (n.z < 1 && abs(n.x) < 1 && abs(n.y) < 1 && 1.6 / d / tan(C.fov * PI / 360) > .012 && !(A.block(c, [b.x, b.y + .7, b.z], b.i >= 0 ? X.S?.group?.[b.i] ?? -1 : -1, b.b >= 0 ? X.S?.group?.[b.b] ?? -1 : -1))) O.seen++; /* the two that meet may hide the point where they do */ } bn = B.length; b0 = now;
    if (t < next) continue; next = t + sample; O.n++; if (A.inside?.(c)) O.inside++; if (!s) { O.none++; continue; }
    const v3 = project(s.p), d = hypot(s.p[0] - c[0], s.p[1] - c[1], s.p[2] - c[2]); if (A.cams?.within?.()) continue;
    if (v3.z > 1 || abs(v3.x) > 1 || abs(v3.y) > 1) O.out++; else if (s.pts.filter(p => A.block(c, p, s.skip, s.also)).length > s.pts.length * .7) O.hidden++;
    if (s.r / d / tan(C.fov * PI / 360) < .03) O.small++;
  }
  const N = cuts.length + (last > 0 ? 1 : 0); cuts.push(sec - last); if (U) delete T.update; G.noDraw = false; const pc = k => +(O[k] / O.n * 100).toFixed(1);
  return { hidden: pc('hidden'), out: pc('out'), small: pc('small'), inside: pc('inside'), none: pc('none'), impacts: O.impacts, seen: O.seen, cuts: N, shortest: +min(...cuts.slice(0, -1), 99).toFixed(2), mean: +(sec / (N + 1)).toFixed(1), turn: +quant(turn, .95).toFixed(0), jerk: +quant(jerk, .95).toFixed(0), ms: +(ms / frames).toFixed(3), worst: +worst.toFixed(2), plan: A.cams?.crew?.stats ? [A.cams.crew.stats.planned - s0[0], A.cams.crew.stats.came - s0[1]] : [0, 0], names: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, +v.toFixed(1)])) };
}
/* several cameras after each other in one page, each live and then in the replay of the same crash:
     suite({ cams: [['auto', 0], ['doc']], fail: 'jack', sec: 16, warm: 3, zone, cond }) -> [[name, live, replay], ...]   (highway; ?seed= sets the traffic) */
export async function suite({ cams, fail, sec = 16, warm = 3, replay = true, zone, cond }) {
  const X = window.__road, out = [];
  for (const [id, view = 0] of cams) {
    X.G.noDraw = true; if (X.tape.on) X.leave(); if (zone) X.G.zone = zone; if (cond) X.G.cond = cond; X.fresh(); X.setCam(id, view); if (X.G.cam !== id || X.G.style !== undefined) X.G.style = view;
    const live = await run({ sec, warm, act: X => X.fail(fail) }); let again = null; if (replay) { X.G.noDraw = true; X.watch(); again = await run({ sec }); } out.push([id + ':' + view, live, again]);
  }
  return out;
}
