/* The curved surfaces of a vehicle body, as plain functions. No three.js here: both the headless generator
   (fleet.js) and the mesh builder (body-parts.js) ask the same functions, so parts, cage and picture agree.

     const S = shapeOf(d)       d is spec.look.body, see bodies.js
     S.shell(u, y)              flank, nose and tail in one sheet; u runs from the middle of the nose (0) along the
                                right side to the middle of the tail (S.U); negative u is the left side
     S.hood(s, a), S.deck(s, a) bonnet and boot lid; s -1..1 across, a 0..1 from the front backwards
     S.side(s, t, sign)         side of the cabin; s 0..1 front to back, t 0..1 belt to roof
     S.front(s, t), S.rear(s, t), S.roof(s, a)
   x forward, y up, z right; metres; the origin is on the road under the middle of this body. */

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* smooth curve through [x, value] rows sorted from front to back */
function curve(T) {
  const n = T.length;
  return x => {
    if (x >= T[0][0]) return T[0][1];
    if (x <= T[n - 1][0]) return T[n - 1][1];
    let i = 0;
    while (i < n - 2 && T[i + 1][0] > x) i++;
    const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(n - 1, i + 2)], h = c[0] - b[0];
    const t = (x - b[0]) / h, m1 = (c[1] - a[1]) / (c[0] - a[0] || 1) * h, m2 = (d[1] - b[1]) / (d[0] - b[0] || 1) * h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m2;
  };
}
const row = (T, x, c) => {
  let i = 0;
  while (i < T.length - 2 && T[i + 1][0] < x) i++;
  const a = T[i], b = T[i + 1];
  return lerp(a[c], b[c], clamp((x - a[0]) / (b[0] - a[0])));
};

export function shapeOf(d) {
  const hl = d.L / 2, hw = d.W / 2, E = 2 / d.n, N = 28, raw = [];
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI / 2;
    raw.push([hl - d.noseLen + d.noseLen * Math.cos(a) ** E, hw * Math.sin(a) ** E]);
  }
  for (let i = N; i >= 0; i--) {
    const a = i / N * Math.PI / 2;
    raw.push([-hl + d.tailLen - d.tailLen * Math.cos(a) ** E, hw * Math.sin(a) ** E]);
  }
  const waist = d.waist ?? .03;
  for (const p of raw) p[1] *= 1 - waist * (p[0] / hl) ** 2;
  let U = 0;
  const cum = raw.map((p, i) => (i ? U += Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0));
  const M = 160, tab = [];
  for (let i = 0, k = 0; i <= M; i++) {
    const u = U * i / M;
    while (k < raw.length - 2 && cum[k + 1] < u) k++;
    const t = clamp((u - cum[k]) / (cum[k + 1] - cum[k] || 1));
    tab.push([lerp(raw[k][0], raw[k + 1][0], t), lerp(raw[k][1], raw[k + 1][1], t), 0, 0]);
  }
  for (let i = 0; i <= M; i++) {
    const p = tab[Math.max(0, i - 2)], q = tab[Math.min(M, i + 2)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    tab[i][2] = (q[1] - p[1]) / l; tab[i][3] = -(q[0] - p[0]) / l;
  }
  tab[0][2] = 1; tab[0][3] = 0; tab[M][2] = -1; tab[M][3] = 0;
  const at = u => {
    const f = clamp(u / U) * M, i = Math.min(M - 1, f | 0), t = f - i, a = tab[i], b = tab[i + 1];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
  };
  const uAt = x => {
    if (x >= hl) return 0;
    if (x <= -hl) return U;
    let a = 0, b = M;
    while (b - a > 1) { const m = (a + b) >> 1; tab[m][0] > x ? a = m : b = m; }
    const p = tab[a], q = tab[b];
    return (a + clamp((x - p[0]) / (q[0] - p[0] || 1))) / M * U;
  };
  const H = curve(d.H), RA = d.archR;
  const arches = d.arches || [d.xF, d.xR];
  const shell = (us, y) => {
    const s = us < 0 ? -1 : 1, [x, z, nx, nz] = at(Math.abs(us)), h = H(x), T = clamp((y - d.sill) / (h - d.sill), -.15, 1.001);
    const fw = smooth(hl - d.noseLen * 1.05, hl - .1, x), rw = smooth(-hl + d.tailLen * 1.05, -hl + .08, x);
    const o = row(d.prof, T, 1) * (1 - fw - rw) + row(d.prof, T, 2) * fw + row(d.prof, T, 3) * rw;
    let fl = 0;
    if (d.flare) for (const xw of arches) {
      const D = Math.hypot(x - xw, y - d.r) - RA;
      if (D > -.3 && D < .3) fl += d.flare * (d.flareBox ? 1 - smooth(.03, .075, D) : Math.exp(-((D / .09) ** 2)));
    }
    return [x + nx * o, y, s * Math.max(0, z + nz * (o + fl * (1 - fw - rw * .7)))];
  };
  const top = u => shell(u, H(at(Math.abs(u))[0]));
  const zb = x => top(uAt(x))[2];
  /* the flank is cut away over the wheels: the lowest point of the sheet at x */
  const low = x => {
    let y = lerp(d.sill, d.chin ?? d.sill, smooth(hl - d.noseLen * 1.6, hl - d.noseLen * .5, x));
    y = lerp(y, d.skirt ?? y, smooth(-hl + d.tailLen * 1.6, -hl + d.tailLen * .5, x));
    for (const xw of arches) { const q = RA * RA - (x - xw) ** 2; if (q >= 0) y = Math.max(y, d.r + Math.sqrt(q)); }
    return y;
  };

  // cabin
  const zt = s => d.zR * (1 - (d.roofTaper ?? .06) * s * s), yr = s => lerp(d.yRF, d.yRR, s) + d.roofUp * 4 * s * (1 - s);
  const base = s => { const x = lerp(d.xA, d.xC, s); return [x, H(x), zb(x)]; };
  const zA = zb(d.xA), zC = zb(d.xC), bulge = d.bulge ?? .03;
  const baseTab = Array.from({ length: 25 }, (_, i) => base(i / 24));
  const baseAt = s => { const f = clamp(s) * 24, i = Math.min(23, f | 0); return mix3(baseTab[i], baseTab[i + 1], f - i); };
  const roofX = s => lerp(d.xRF, d.xRR, s);
  const side = (s, t, sg = 1) => {
    const b = baseAt(s), o = bulge * Math.sin(Math.PI * clamp(t));
    return [lerp(b[0], roofX(s), t), lerp(b[1], yr(s), t) + o * .3, sg * (lerp(b[2], zt(s), t) + o)];
  };
  const fTop = s => [d.xRF + d.bow * .6 * (1 - s * s), d.yRF + d.crown * (1 - s * s), s * zt(0)];
  const front = (s, t) => {
    const e = 1 - s * s, b = .035 * Math.sin(Math.PI * clamp(t)) * (1 - s ** 4), p = fTop(s);
    return [lerp(d.xA + d.bow * e, p[0], t) + b * .6, lerp(H(d.xA) + d.crown * e, p[1], t) + b * .8, lerp(s * zA, p[2], t)];
  };
  const rTop = s => [d.xRR - d.bow * .35 * (1 - s * s), d.yRR + d.crown * (1 - s * s), s * zt(1)];
  const rear = (s, t) => {
    const e = 1 - s * s, b = .03 * Math.sin(Math.PI * clamp(t)) * (1 - s ** 4), p = rTop(s);
    return [lerp(d.xC - d.bow * .5 * e, p[0], t) - b * .7, lerp(H(d.xC) + d.crown * .6 * e, p[1], t) + b * .7, lerp(s * zC, p[2], t)];
  };
  const roof = (s, a) => [lerp(fTop(s)[0], rTop(s)[0], a), yr(a) + d.crown * (1 - s * s), s * zt(a)];

  // bonnet and boot lid: a patch hung between four edges
  const coons = (F, K, L) => {
    const c00 = F(-1), c10 = F(1), c01 = K(-1), c11 = K(1);
    return (s, a) => {
      const f = F(s), k = K(s), l = L(-1, a), r = L(1, a), t = (s + 1) / 2, o = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        o[i] = (1 - a) * f[i] + a * k[i] + lerp(l[i], r[i], t)
          - ((1 - a) * lerp(c00[i], c10[i], t) + a * lerp(c01[i], c11[i], t));
      }
      return o;
    };
  };
  const uh = uAt(hl - d.noseLen * .42), xK = Math.min(d.xA + .05, hl - .06), uK = uAt(xK), hK = H(xK), zK = zb(xK);
  const flat = coons(s => top(s * uh), s => [xK + d.bow * (1 - s * s), hK, s * zK], (g, a) => top(g * lerp(uh, uK, a)));
  const power = d.power ?? 0; // bulge along the bonnet
  const hood = (s, a) => {
    const p = flat(s, a), q = Math.abs(s);
    p[1] += d.crown * (1 - s * s) * smooth(0, .45, a);
    p[1] += .014 * Math.exp(-(((q - .62) / .1) ** 2)) * smooth(0, .3, a) * (1 - smooth(.85, 1, a) * .6);
    p[1] += power * (1 - smooth(.22, .34, q)) * smooth(.12, .3, a) * (1 - smooth(.9, 1, a) * .5);
    return p;
  };
  const xD = Math.max(d.xC - .03, -hl + .05), ur = uAt(Math.min(-hl + d.tailLen * .42, xD - .01)), uC = uAt(xD);
  const hD = H(xD), zD = zb(xD);
  const flatR = coons(s => [xD - d.bow * .5 * (1 - s * s), hD, s * zD],
    s => top(Math.sign(s || 1) * (U - Math.abs(s) * (U - ur))), (g, a) => top(g * lerp(uC, ur, a)));
  const deck = (s, a) => { const p = flatR(s, a); p[1] += d.crown * .6 * (1 - s * s) * (1 - smooth(.6, 1, a)); return p; };
  return { d, hl, hw, U, at, uAt, H, RA, arches, shell, top, zb, low, side, front, rear, roof, roofX, hood, deck, uh, ur, uK, uC, xK, xD, zt, yr };
}
