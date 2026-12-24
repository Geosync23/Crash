/* Who is about to hit whom. Cheap enough to ask several times a second.

     forecast(B, sec) -> [{ a, b, t, x, y, z, speed, mass }], soonest first; t is seconds from now
       B: { n, id, x, y, z, vx, vz, ax, az, hx, hz, mass, group } plain arrays; hx, hz are half the footprint along x and z,
       ax, az how it speeds up or brakes. Bodies of one group (a truck and its trailer) never meet.
     Bodies are sorted into strips along x by how far they get in the time; only pairs that share a strip are looked at, and
     only those whose straight paths touch are followed step by step with their braking. */
const { abs, min, max, hypot, floor } = Math, STEP = .1;
const heads = new Map();
export function forecast(B, sec = 3, strip = 45) {
  const out = []; heads.clear();
  for (let i = 0; i < B.n; i++) {
    const x1 = B.x[i] + B.vx[i] * sec, a = min(B.x[i], x1) - B.hx[i], b = max(B.x[i], x1) + B.hx[i];
    for (let k = floor(a / strip); k <= floor(b / strip); k++) { let L = heads.get(k); if (!L) heads.set(k, L = []); L.push(i); }
  }
  for (const [k, L] of heads) for (let p = 0; p < L.length; p++) for (let q = p + 1; q < L.length; q++) {
    const i = L[p], j = L[q]; if (B.group[i] === B.group[j]) continue;
    const vx = B.vx[j] - B.vx[i], vz = B.vz[j] - B.vz[i], dx = B.x[j] - B.x[i], dz = B.z[j] - B.z[i], hx = B.hx[i] + B.hx[j], hz = B.hz[i] + B.hz[j];
    /* braking can add this much to the difference in speed */
    const ex = abs(B.ax[i] - B.ax[j]) * sec * .5, ez = abs(B.az[i] - B.az[j]) * sec * .5;
    if (abs(dx) - hx > (abs(vx) + ex) * sec || abs(dz) - hz > (abs(vz) + ez) * sec) continue;
    if (abs(dx) < hx && abs(dz) < hz) continue; /* touching already: that one is history */
    const t = meet(B, i, j, sec, hx, hz); if (t < 0) continue;
    const u = [at(B.x[i], B.vx[i], B.ax[i], t), at(B.x[j], B.vx[j], B.ax[j], t)], w = [at(B.z[i], B.vz[i], B.az[i], t), at(B.z[j], B.vz[j], B.az[j], t)];
    if (floor(max(min(B.x[i], u[0]), min(B.x[j], u[1])) / strip) > k && heads.get(k + 1)?.includes(i) && heads.get(k + 1)?.includes(j)) continue; /* the next strip has the same pair */
    const speed = hypot(vel(B.vx[i], B.ax[i], t) - vel(B.vx[j], B.ax[j], t), vel(B.vz[i], B.az[i], t) - vel(B.vz[j], B.az[j], t)); if (speed < 1.5) continue;
    const m = B.mass[i] * B.mass[j] / (B.mass[i] + B.mass[j]), s = B.hx[i] / hx, r = B.hz[i] / hz;
    out.push({ a: B.id[i], b: B.id[j], t, x: u[0] + (u[1] - u[0]) * s, y: (B.y[i] + B.y[j]) / 2, z: w[0] + (w[1] - w[0]) * r, speed, mass: m });
  }
  out.sort((a, b) => a.t - b.t); const seen = new Set(); return out.filter(q => { const k = min(q.a, q.b) * 65536 + max(q.a, q.b); return !seen.has(k) && seen.add(k); });
}
/* braking stops a thing, it does not send it backwards */
const at = (x, v, a, t) => { if (v * a < 0) t = min(t, -v / a); return x + v * t + a * t * t / 2; };
const vel = (v, a, t) => v * a < 0 && t > -v / a ? 0 : v + a * t;
function meet(B, i, j, sec, hx, hz) {
  for (let t = STEP; t <= sec; t += STEP) {
    if (abs(at(B.x[j], B.vx[j], B.ax[j], t) - at(B.x[i], B.vx[i], B.ax[i], t)) < hx && abs(at(B.z[j], B.vz[j], B.az[j], t) - at(B.z[i], B.vz[i], B.az[i], t)) < hz) return t - STEP / 2;
  }
  return -1;
}
/* one falling body and the ground: { t, x, y, z, speed } or null */
export function ground(p, v, height, sec = 6, g = 0) {
  let [x, y, z] = p, w = v[1];
  for (let t = 0; t < sec; t += .1) { x += v[0] * .1; z += v[2] * .1; w -= g * .1; y += w * .1; const h = height(x, z); if (y <= h) return { t: t + .1, x, y: h, z, speed: hypot(v[0], w, v[2]) }; }
  return null;
}
