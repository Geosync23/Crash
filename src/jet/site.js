/* Somewhere to put it down when there is no runway: what a crew can see from where they are.
   find(F, q)   the best strip within reach, as a rough runway { id: 'field', x, z, heading, elev, len, rough, belly, slope, cost },
                or null. q: { glide, ratio (metres forward per metre down), len, half (half the width needed), R (turning circle),
                turn (how far round they would go), near, far (metres), straight (land the way you arrive), keep (strip chosen before) }
   rate(G, s, q) what a strip costs: slope, bumps, trees, hedges, walls, rock, shoreline and whatever stands in the approach
   ahead(F, o)  high ground in front: null, or { up: climb rate wanted, force: climbing will not do, turn: -1, 0 or 1 }
   Trees and buildings are looked up in a raster of 8 m squares made once per map. */
const { abs, min, max, cos, sin, atan2, hypot, floor, sqrt, tan } = Math, T = 4096, N = 512, wrapA = a => atan2(sin(a), cos(a)), clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const MAPS = new WeakMap(), none = () => 0;
/* height of whatever grows or stands at a spot, m */
export function clutter(G) {
  let m = MAPS.get(G); if (m && m.D === G.D) return m.at; if (!G || !G.D) return none; const L = [new Uint8Array(N * N), G.two ? new Uint8Array(N * N) : null], put = (l, x, z, h) => { const o = (floor(z / 8) & 511) << 9 | floor(x / 8) & 511; if (L[l][o] < h) L[l][o] = h; };
  for (let k = 0; k < G.nT; k++) { const x = G.D[k * 4], z = G.D[k * 4 + 1], v = G.D[k * 4 + 3], sp = floor(v / 64), h = max(2, v - sp * 64), f = G.mark0 ? G.mark0[k] : 0; if (f !== 90) put(0, x, z, h); if (G.two && f !== 45) put(1, x, z, h); }
  for (const b of G.solids ? G.solids.list : []) { const h = clamp(b.y1 - G.base(b.x, b.z), 3, 250), r = 6; for (let u = -b.hl - r; u <= b.hl + r; u += 5) for (let v = -b.hw - r; v <= b.hw + r; v += 5) { const x = b.x + u * b.c - v * b.s, z = b.z + u * b.s + v * b.c; put(0, x, z, h); if (G.two && !b.home) put(1, x, z, h); } }
  const at = (x, z) => L[G.two && !G.home(x, z) ? 1 : 0][(floor(z / 8) & 511) << 9 | floor(x / 8) & 511]; MAPS.set(G, { D: G.D, at }); return at;
}
export function rate(G, s, q, quick, best = 1e9) {
  const c = cos(s.heading), k = sin(s.heading), tall = clutter(G), step = quick ? 36 : 12, n = Math.ceil(s.len / step), half = q.half, y0 = G.height(s.x, s.z); let cost = 0, wet = 0, dry = 0, a = null, b = null, side = 0, last = y0, seen = 0;
  for (let i = quick ? 0 : -2; i <= n; i++) {
    const d = i * step, x = s.x + c * d, z = s.z + k * d, y = G.height(x, z), late = 1 - .6 * max(0, d) / s.len; if (b !== null) cost += abs(y - 2 * b + a) * (quick ? 1.5 : 7) * late; else if (a !== null) b = a; a = b === null ? y : b; b = y; if (i === 0) { a = b = y; } last = y;
    for (const w of quick ? [0] : [-half, -half * .5, 0, half * .5, half]) { const h = tall(x - k * w, z + c * w); if (h) cost += (h > 4.5 ? quick ? 22 : 15 : 7) * late * (abs(w) > half * .8 ? .6 : 1); }
    if (!quick) side += abs(G.height(x - k * half, z + c * half) - G.height(x + k * half, z - c * half)) / (2 * half);
    if (!(i & 1)) { const t = G.kind ? G.kind(x, z) : 0; seen++; if (t === 4) wet++; else { dry++; if (t === 2) cost += 12 * late; } } if (cost > best) return 1e9;
  }
  const g = (last - y0) / s.len; cost += max(0, -g - .012) * 700 + max(0, g - .04) * 450 + side / (n + 3) * 160 + (wet && dry ? 45 * min(1, min(wet, dry) / 2) + 15 : 0); s.elev = y0; s.rise = g; s.belly = wet > dry * 3 + 1; if (s.belly) cost += q.wet || 0; if (cost > best) return 1e9;
  const sl = s.slope; for (let d = quick ? 90 : 24; d < min(1500, q.out || 1500); d += quick ? 90 : 30) { const x = s.x - c * d, z = s.z - k * d; let top = G.base(x, z) + tall(x, z); if (!quick && d < 700) for (const w of [-half, half]) top = max(top, G.base(x - k * w, z + c * w) + tall(x - k * w, z + c * w)); const over = top + min(12, 2 + d * .02) - (y0 + 1 + d * sl); if (over > 0) cost += min(40, over * (d < 150 ? 2 : 3)); if (cost > best) return 1e9; }
  return s.cost = cost;
}
/* mostly wood, whatever they call it */
const overgrown = (G, s) => { const tall = clutter(G); let n = 0; for (let d = 0; d < 300; d += 25) if (tall(s.x + cos(s.heading) * d, s.z + sin(s.heading) * d) > 6) n++; return n > 5; };
export function find(F, q) {
  const G = F.g, p = F.pos, trk = atan2(F.vel[2], F.vel[0]); if (!G || !G.height || !G.base) return null; const top = [], h0 = max(8, F.agl), R = q.R || 400, tries = q.straight ? [0] : [0, .22, -.22, .45, -.45];
  const reach = (d, turn, y) => { const L = d + R * abs(turn) * .7, h = p[1] - y; if (q.glide) { if (h < 4) return null; const s = h / L; return s < 1 / q.ratio || s > (q.steep || .24) ? null : s; } return h / L > (q.steep || .13) ? null : clamp(h / L, .0524, .1); };
  const near = q.near ?? 200, far = q.far, M = 7;
  for (let i = 0; i <= 26; i++) { const tn = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .13; if (abs(tn) > q.turn) continue; for (let j = 0; j < M; j++) { const d = near + (far - near) * ((j + .5) / M), b = trk + tn; if (abs(tn) > .35 && d < 2 * R * sin(min(1.57, abs(tn) / 2)) + 250) continue; const x = p[0] + cos(b) * d, z = p[2] + sin(b) * d, slope = reach(d, tn, G.height(x, z)); if (slope === null) continue; for (const o of tries) { if (abs(o) > .3 && d < 700) continue; const s = { id: 'field', x, z, heading: b + o, len: q.len, slope }, extra = abs(tn) * 7 + abs(o) * 6 + (q.glide ? abs(slope * q.ratio - 1.5) * 9 : j * 1.5), c = rate(G, s, q, true, top.length > 11 ? top[11][0] - extra : 1e9); if (c < 1e8) { top.push([c + extra, s, extra, tn, d]); top.sort((a, b) => a[0] - b[0]); top.length = min(12, top.length); } } } }
  /* the open stretches this country was given: known by heart, from either end */
  for (const [a, b, c, k, hl] of G.strips || []) for (const e of [1, -1]) for (const o of [12, 110, 220]) { const u = -e * (hl - o), x0 = a + c * u, z = b + k * u, x = x0 + T * Math.round((p[0] - x0) / T), d = hypot(x - p[0], z - p[2]), brg = atan2(z - p[2], x - p[0]), tn = wrapA(brg - trk), hd = atan2(k * e, c * e), t2 = wrapA(hd - brg); if (d < near * .8 || d > far * 1.25 || abs(tn) > q.turn || abs(t2) > (q.straight ? .12 : d > 900 ? .75 : d > 450 ? .4 : .15) || abs(tn) > .35 && d < 2 * R * sin(min(1.57, abs(tn) / 2)) + 250) continue;
    const slope = reach(d, abs(tn) + abs(t2), G.height(x, z)); if (slope === null) continue; const s = { id: 'field', x, z, heading: hd, len: min(q.len, 2 * hl - o), slope }, extra = abs(tn) * 7 + abs(t2) * 8 - 22, w = rate(G, s, q, true); if (w < 1e8) { top.push([w + extra, s, extra]); top.sort((m, n) => m[0] - n[0]); top.length = min(12, top.length); } }
  let best = null, bs = 1e9; const look = (s0, extra, dx, dw, da) => { const c = cos(s0.heading), k = sin(s0.heading), s = { ...s0, x: s0.x + c * dx - k * dw, z: s0.z + k * dx + c * dw, heading: s0.heading + da }, e = extra + abs(da) * 20, v = rate(G, s, q, false, bs - e); if (v < 1e8 && v + e < bs) { bs = v + e; best = s; s.total = bs; } };
  if (q.keep) { const s = { ...q.keep }, d = hypot(s.x - p[0], s.z - p[2]); if (reach(d, wrapA(atan2(s.z - p[2], s.x - p[0]) - trk), G.height(s.x, s.z)) !== null || h0 < 60) look(s, -25, 0, 0, 0); }
  for (const [c, s, e] of top) for (const dx of [0, -70, 70]) for (const dw of [0, -24, 24, -48, 48]) look(s, e, dx, dw, 0); if (best) { const b = best, e = best.total - best.cost; if (!q.keep || b.x !== q.keep.x) for (const da of q.straight ? [] : [-.12, -.06, .06, .12]) for (const dw of [0, -12, 12]) look(b, e, 0, dw, da); }
  return best ? { ...best, width: 40, aim: 0, rough: true, what: best.belly ? 'water' : overgrown(G, best) ? 'trees' : ['field', 'tarmac', 'rock', 'snow', 'water'][G.kind ? G.kind(best.x + cos(best.heading) * 60, best.z + sin(best.heading) * 60) : 0] } : null;
}
/* o: { floor: metres to keep below them, can: climb rate they can manage, bank, last: the side chosen before, rate: how fast they are turning now, rad/s, far: seconds to look ahead } */
export function ahead(F, o) {
  const G = F.g, p = F.pos, v = F.vel; if (!G || !G.base) return null; const V = max(15, hypot(v[0], v[2])), trk = atan2(v[2], v[0]), om = 9.81 * tan(o.bank || .4) / V;
  const need = w => { let x = p[0], z = p[2], a = trk, n = -1e9; for (let t = 1.5; t <= (o.far || 25); t += 1.5) { if (abs(a - trk) < 2.6) a += w * 1.5; x += cos(a) * V * 1.5; z += sin(a) * V * 1.5; n = max(n, (G.base(x, z) + o.floor - p[1]) / (t + 1)); } return n; };
  const s = need(0), w0 = abs(o.rate || 0) > .015 ? clamp(o.rate, -om * 1.3, om * 1.3) : 0, now = w0 ? need(w0) : s, easy = o.can * (o.last !== undefined ? .4 : .75);
  if (now <= 0) return null; if (now < easy) return { up: now + .6, turn: 0, force: false }; const l = need(-om), r = need(om); let turn = s <= min(l, r) + 1 ? 0 : l < r ? -1 : 1; if (o.last && abs(l - r) < 6 && s > easy) turn = o.last; return { up: min(o.can, max(.6, min(now, s, l, r) + 1)), turn, force: true };
}
