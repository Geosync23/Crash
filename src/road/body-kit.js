/* Fits a rolled body (bodies.js) into a Kit: which panels come off, where the glass, seats and lamps sit, and which
   stations the cage needs. Used for whole cars and for the cabs of lorries. No three.js. */
import { shapeOf, clamp, lerp } from './shape.js';
import { MAT } from './kit.js';

const span = pts => { // middle and half size of a cloud of points
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (const p of pts) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); }
  return [[0, 1, 2].map(k => (a[k] + b[k]) / 2), [0, 1, 2].map(k => (b[k] - a[k]) / 2)];
};
const grid = (f, a0, a1, b0, b1) => { const P = []; for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) P.push(f(lerp(a0, a1, i / 3), lerp(b0, b1, j / 3))); return P; };

export function fit(K, look, R, o = {}) {
  const d = look.body, S = shapeOf(d), ox = o.ox || 0, ids = look.ids = {}, V = look.price / 100, hl = d.L / 2, cab = o.cab, big = d.W > 2.25;
  look.ox = ox; look.hasCab = !!cab;
  const put = (key, name, pts, m, hold, price, extra) => { const [c, h] = span(pts); c[0] += ox; h[2] = Math.max(h[2], .025); return ids[key] = K.part(name, c, h, m, hold, price, extra); };
  const sB = x => clamp((d.xA - x) / (d.xA - d.xC)), km = d.W * d.L / 8;
  // front
  const yb = look.yb = Math.min(d.r * 1.62 + (big ? .12 : 0), S.H(hl) - .1), ybR = look.ybR = cab ? 0 : Math.min(d.r * 1.72, S.H(-hl) - .15);
  const uB = look.uB = Math.max(.12, S.uAt(Math.min(d.xF + S.RA + .015, hl - d.noseLen * .35))), uBR = look.uBR = S.uAt(d.xR - S.RA - .015);
  put('bumpF', 'Front bumper', [...grid(S.shell, -uB, uB, d.chin, yb), [hl + .04, yb, 0]], 7 * km, 420, V * 1.6 + 90);
  if (!cab) put('bumpR', 'Rear bumper', [...grid((u, y) => S.shell(u, y), uBR, S.U, d.skirt, ybR), ...grid((u, y) => S.shell(-u, y), uBR, S.U, d.skirt, ybR)], 6 * km, 420, V * 1.4 + 80);
  if (hl - d.xA > .4) put('hood', look.rearEngine ? 'Luggage lid' : 'Bonnet', grid(S.hood, -.84, .84, .04, .97), 13 * km, 820, V * 2.6 + 120);
  // doors
  const door = (key, name, xa, xb, s) => put(key, name, [...grid((x, t) => S.shell(s * S.uAt(x), lerp(Math.max(S.low(x), d.sill + .05), S.H(x), t)), xa, xb, 0, 1), ...(look.open ? [] : grid((q, t) => S.side(q, t, s), sB(xa), sB(xb), 0, .95))], 19 * km / Math.max(1, d.L / 5), 1150, V * 2.4 + 160, { hinge: [xa + ox, S.H(xa) * .7, s * S.zb(xa)] });
  look.panesR = [];
  const doors = look.doorsAt = []; // [x front, x rear, key]
  if (look.kind !== 'bus') {
    doors.push([look.door0, look.xB, 'doorF']);
    if (look.doors === 4) doors.push([look.limo ? look.xD1 : look.xB, look.xD2, 'doorB']);
  } else doors.push([look.door0, look.xB, 'doorF']);
  for (const [xa, xb, key] of doors) for (const [s, n] of [[1, 'R'], [-1, 'L']]) if (look.kind !== 'bus' || s > 0) door(key + n, (key === 'doorF' ? 'Front ' : 'Rear ') + (s > 0 ? 'right door' : 'left door'), xa, xb, s);
  if (look.kind !== 'bus' && hl - d.xA > .4) for (const [s, n] of [[1, 'R'], [-1, 'L']]) put('wing' + n, s > 0 ? 'Right front wing' : 'Left front wing', grid((x, t) => S.shell(s * S.uAt(x), lerp(S.low(x), S.H(x), t)), Math.min(hl - .1, d.xF + S.RA + .1), look.door0 + .01, 0, 1), 5 * km, 700, V * 1.7 + 90);
  // back
  if (!cab) {
    const uT = look.uT = S.U * 0 + Math.max(.3, d.W * .5 * (look.rear === 'deck' ? .58 : .74)), tail = (v, y) => S.shell((v < 0 ? -1 : 1) * (S.U - Math.abs(v)), y), H0 = S.H(-hl);
    if (look.rear === 'deck') put('lid', 'Boot lid', [...grid(S.deck, -.86, .86, .03, 1), ...grid(tail, -uT, uT, ybR + .02, H0)], 11 * km, 760, V * 2 + 110);
    else if (look.rear === 'hatch' || look.rear === 'bus') put('lid', look.hearse ? 'Rear door' : 'Tailgate', [...grid(tail, -uT, uT, ybR + .02, H0), ...(look.open ? [] : grid(S.rear, -.9, .9, 0, .97))], 21 * km, 1000, V * 2.8 + 180);
    else if (look.rear === 'cargo') for (const [s, n] of [[1, 'R'], [-1, 'L']]) put('lid' + n, s > 0 ? 'Right rear door' : 'Left rear door', [...grid((v, y) => tail(s * v, y), .01, uT, ybR + .02, H0), ...grid((q, t) => S.rear(s * q, t), .02, .9, 0, .97)], 17 * km, 980, V * 1.8 + 140);
    else if (look.rear === 'bed') { put('lid', 'Tailgate', grid(tail, -uT * 1.05, uT * 1.05, ybR + .02, H0), 16 * km, 820, V * 1.7 + 130); }
  }
  // glass, first the screens, then the sides
  const glass = (key, name, f, a0, a1, b0, b1, st, part) => {
    const c = f((a0 + a1) / 2, (b0 + b1) / 2), p = f(a1, (b0 + b1) / 2), q = f(a0, (b0 + b1) / 2), e = f((a0 + a1) / 2, b1), g = f((a0 + a1) / 2, b0);
    c[0] += ox; ids['g' + key] = K.pane(name, c, [0, 1, 2].map(i => (p[i] - q[i]) / 2), [0, 1, 2].map(i => (e[i] - g[i]) / 2), st, { part: (part || 0) - 1 });
  };
  glass('front', 'Windscreen', S.front, -.92, .92, .04, look.open ? .8 : .93, big ? 520 : 300);
  const tiers = look.tiers = look.decks > 1 ? [[.05, .37], [.56, .92]] : [[.06, .92]];
  if (!look.open) {
    if (!cab && look.rear !== 'cargo') glass('rear', 'Rear window', S.rear, -.86, .86, .08, .88, 150, look.rear === 'hatch' || look.rear === 'bus' ? ids.lid : 0);
    if (look.rear === 'cargo' && !look.ice) for (const [s, n] of [[1, 'R'], [-1, 'L']]) glass('lid' + n, 'Rear door glass', (q, t) => S.rear(s * q, t), .1, .8, .1, .55, 110, ids['lid' + n]);
    const W = look.win = [], cl = d.xA - d.xC, pil = (big ? .13 : .095) / cl, last = 1 - Math.min(.14, .1 / cl + (look.rear === 'deck' ? .05 : .015));
    if (look.kind === 'bus' || look.windows) {
      const from = look.kind === 'bus' ? 0 : look.xB, n = look.windows - (look.kind === 'bus' ? 0 : 1), s0 = sB(from);
      if (look.kind !== 'bus') W.push([sB(look.door0) + .02, s0 - pil / 2, 'doorF', 0]);
      const a0 = look.kind === 'bus' ? sB(look.xB) : s0; if (look.kind === 'bus') W.push([.012, a0 - pil / 3, 'doorF', 0]);
      const m = look.kind === 'bus' ? n - 1 : n;
      for (let i = 0; i < m; i++) W.push([lerp(a0, last, i / m) + pil / 3, lerp(a0, last, (i + 1) / m) - pil / 3, 'win' + i, 0]);
      if (tiers.length > 1) for (let i = 0; i < n; i++) W.push([lerp(.012, last, i / n) + .008, lerp(.012, last, (i + 1) / n) - .008, 'up' + i, 1]);
    } else {
      W.push([Math.max(.02, sB(look.door0) + .012), sB(look.xB) - pil / 2, 'doorF', 0]);
      if (look.limo) W.push([sB(look.xB) + pil / 2, sB(look.xD1) - pil / 2, 'mid', 0], [sB(look.xD1) + pil / 2, sB(look.xD2) - pil / 2, 'doorB', 0]);
      else if (look.doors === 4) W.push([sB(look.xB) + pil / 2, sB(look.xD2) - pil / 2, 'doorB', 0]);
      const e = look.doors === 4 ? sB(look.xD2) : sB(look.xB);
      if (!cab && !look.cargo && (last - e) * cl > .3) W.push([e + pil * .7, last, 'quarter', 0]);
    }
    for (const [a, b, key, tier] of W) for (const [s, n] of [[1, 'R'], [-1, 'L']]) glass(key + n, 'Side window', (q, t) => S.side(q, t, s), a, b, ...tiers[tier], 95, ids[key + n]);
  } else look.win = [];
  // mirrors
  for (const [s, n] of [[1, 'R'], [-1, 'L']]) {
    const x = Math.min(look.door0 - .02, d.xA - .05), y = S.H(x) + (big ? .55 : .06), z = S.zb(x) + (big ? .2 : .11);
    ids['mir' + n] = K.part(s > 0 ? 'Right mirror' : 'Left mirror', [x + ox, y, s * z], [.06, big ? .22 : .07, .1], big ? 3 : 1.1, 45, V * .35 + 40);
    if (big) { K.box([x + ox, y, s * z], [.05, .24, .11], '#141516', { p: ids['mir' + n], b: .03, r: .5 }); K.cyl([x + ox, y + .2, s * (z - .22)], [x + ox, y + .2, s * z], .014, '#141516', { p: ids['mir' + n], d: 1, n: 5 }); }
    else K.box([x + ox, y, s * z], [.05, .055, .085], look.mirror ? look.paint : '#17181a', { p: ids['mir' + n], b: .03, tp: .1, r: .35, k: look.mirror ? MAT.PAINT : 0 });
    K.box([x + ox - .052, y, s * z], [.004, big ? .19 : .042, big ? .085 : .068], '#aeb9bf', { p: ids['mir' + n], b: 0, r: .03, k: MAT.CHROME, d: 1 });
    if (!big) K.box([x + ox + .01, y - .035, s * (z - .09)], [.025, .015, .05], '#17181a', { p: ids['mir' + n], d: 2, b: .005 });
  }
  seats(K, look, S, R, o);
  lamps(K, look, S);
  return S;
}

function seats(K, look, S, R, o) {
  const d = look.body, ox = o.ox || 0, big = d.W > 2.25, roof = Math.min(d.yRF, d.yRR), bus = look.kind === 'bus', floor = look.floor = bus ? Math.max(d.sill + .1, look.sub === 'coach' ? 1.15 : look.sub === 'school' ? .95 : .45) : big ? S.H(d.xA) - .62 : d.sill + .1;
  const open = look.open, y = bus ? floor + .48 : Math.min(floor + (look.kind === 'suv' || look.kind === 'pickup' || look.kind === 'van' || look.kind === 'minibus' ? .42 : big ? .55 : .24), roof - (open ? .72 : .84)), wz = d.W * (d.W < 1.55 ? .21 : .2);
  const x0 = d.xA - (big ? .72 : d.xA - d.xRF < .35 ? .62 : lerp(.8, 1.02, clamp((d.xA - d.xRF) / .8))), seat = (x, yy, z, who, extra) => K.seats.push({ x: x + ox, y: yy, z, driver: false, who: who ? 1 + (R() * 9999 | 0) : 0, ...extra });
  look.wheelAt = [x0 + .52 + ox, y + .3, -wz];
  seat(x0, y, -wz, true, { driver: true }); seat(x0, y, wz, R.yes(.5));
  if (o.cab) return;
  if (bus) {
    const n = look.rows, x1 = d.xC + .55, xs = x0 - .95; let full = 0;
    for (let i = 0; i < n; i++) for (const z of [-.95, -.5, .5, .95]) { if (i === 0 && z > 0) continue; const w = full < 9 && R.yes(.24); full += w; seat(lerp(xs, x1, i / (n - 1)), y, z, w); }
    if (look.decks > 1) for (let i = 0; i < 6; i++) for (const z of [-.95, .95]) { const w = full < 10 && R.yes(.2); full += w; seat(lerp(x0, x1, i / 5), look.floor2 = S.H(0) + (roof - S.H(0)) * .46 + .45, z, w, { up: true }); }
    return;
  }
  if (look.hearse || look.cargo) return;
  const rows = look.rows, end = look.rear === 'bed' ? d.xC + .32 : Math.max(d.xC + .3, look.rear === 'hatch' ? -d.L / 2 + .55 : 0);
  for (let i = 1; i < rows; i++) {
    const step = look.limo ? 0 : Math.min(look.kind === 'minibus' ? .82 : .92, (x0 - end) / (rows - 1)), x = look.limo ? lerp(x0 - 1.35, end + .05, (i - 1) / (rows - 2)) : x0 - step * i;
    if (!look.limo && step < .55) break;
    const zs = look.kind === 'minibus' ? [-wz * 1.35, wz * .55, wz * 1.45] : d.W > 1.7 ? [-wz * 1.25, 0, wz * 1.25] : [-wz * 1.1, wz * 1.1];
    for (const z of zs) seat(x, y + .03, z, R.yes(z === 0 ? .12 : i === 1 ? .34 : .2));
  }
}

/* places the lamps on the nose and tail; the mesh builder reads look.front and look.back */
function lamps(K, look, S) {
  const d = look.body, ox = look.ox, hl = d.L / 2, big = d.W > 2.25, hN = S.H(hl), yb = look.yb, t = look.lamp, slim = t === 'blade' || t === 'bar' || t === 'dots';
  const rm = { round: .095, twin: .075, square: .1, stack: .08, slab: .1, popup: .09, oval: .12, slant: .13, blade: .15, split: .1, bar: .2, dots: .12 }[t] * (big ? 1.25 : d.W < 1.55 ? .95 : d.W / 1.78);
  const gap = hN - yb, ry = slim ? .028 : Math.min(rm * (t === 'slab' || t === 'oval' ? .66 : t === 'slant' ? .52 : t === 'square' ? .8 : 1), gap * .42), rx = t === 'round' || t === 'twin' || t === 'stack' || t === 'square' ? Math.min(rm, ry / (t === 'square' ? .8 : 1)) : rm;
  const zl = d.W / 2 * (t === 'bar' ? .7 : .77) - (t === 'twin' ? .06 : 0), y = big ? yb + .12 : lerp(yb, hN, t === 'blade' || t === 'bar' ? .62 : .46);
  let u = 0; for (let i = 0; i < 60; i++) { u = S.U * .3 * i / 60; if (S.shell(u, y)[2] >= zl) break; }
  look.front = { u, y, rx, ry, type: t };
  const ir = look.tails, yT = d.skirt, h0 = look.ybR, h1 = S.H(-hl), tall = look.rear === 'hatch' || look.rear === 'cargo' || look.rear === 'bed' || look.rear === 'bus';
  const by = { block: [.13, .075], round: [.075, .075], fin: [.05, .14], wide: [.2, .06], oval: [.12, .08], bar: [.22, .035], slant: [.15, .06], tall: [.06, .17], blade: [.2, .028] }[ir].slice();
  if (tall && by[0] > .1 && look.rear !== 'bus') { by[1] = Math.min((h1 - h0) * .36, by[0] * 1.15); by[0] = .075; }
  by[1] = Math.min(by[1], (h1 - h0) * .4);
  let v = 0; const zt = d.W / 2 - by[0] - .06, yL = h0 + (h1 - h0) * (tall ? .55 : .52); for (let i = 0; i < 60; i++) { v = S.U * .3 * i / 60; if (S.shell(S.U - v, yL)[2] >= zt) break; }
  look.back = { v, y: yL, rx: by[0], ry: by[1], type: ir };
  for (const s of [1, -1]) {
    const f = S.shell(s * u, y); K.lamp('head', [f[0] + ox + .02, f[1], f[2]], [0, 0, 0], { bare: true });
    K.lamp(s > 0 ? 'indR' : 'indL', [f[0] + ox - .06, f[1] - ry - .03, f[2] + s * .1], [0, 0, 0], { bare: true, dir: 1 });
    if (!look.hasCab) { const b = S.shell(s * (S.U - v), yL); K.lamp('tail', [b[0] + ox - .02, b[1], b[2]], [0, 0, 0], { bare: true }); K.lamp(s > 0 ? 'indR' : 'indL', [b[0] + ox - .01, b[1] + by[1] * .7, b[2]], [0, 0, 0], { bare: true }); }
  }
}

/* cage stations of a complete car body */
export function stations(look, S) {
  const d = look.body, hl = d.L / 2, big = look.kind === 'bus', X = [hl - .09, -hl + .09], tryX = (x, gap) => { if (X.every(v => Math.abs(v - x) > gap)) X.push(x); return X.reduce((b, v) => Math.abs(v - x) < Math.abs(b - x) ? v : b, 1e9); };
  const xa = tryX(d.xA, .3), xc = tryX(d.xC, .3); tryX(d.xF, .38); tryX(d.xR, .42);
  X.sort((a, b) => b - a); const lim = big ? 2.9 : d.L > 6 ? 1.7 : 1.45;
  for (let i = 0; i + 1 < X.length; i++) { const g = X[i] - X[i + 1], n = Math.ceil(g / lim); if (n > 1) { for (let k = 1; k < n; k++) X.splice(i + k, 0, X[i] - g * k / n); i += n - 1; } }
  return X.map(x => {
    const h = S.H(x), end = x === X[0] || x === X[X.length - 1], z = S.at(S.uAt(x))[1] * (end ? .97 : 1), y0 = Math.min(d.sill + (end ? .12 : .06), h - .25), lv = [[y0, z * .9], [h - .05, Math.min(S.zb(x), z) * .96]];
    if (x <= xa + 1e-6 && x >= xc - 1e-6) {
      const s = clamp((d.xA - x) / (d.xA - d.xC)), top = S.yr(s) - .03, zt = S.zt(s) * .97, xr = S.roofX(s);
      if (look.decks > 1) lv.push([lerp(h, top, .46), lerp(lv[1][1], zt, .5), (S.roofX(s) - x) * .5]);
      if (look.open) lv.push([h + (top - h) * .45, lerp(lv[1][1], zt, .5), (xr - x) * .45]); else lv.push([top, zt, xr - x]);
    }
    return { x, lv };
  });
}
export function hulls(K, look, S) {
  const d = look.body, hl = d.L / 2, w = d.W / 2, bot = d.sill - .02, top = look.open ? S.H(d.xA) + .35 : Math.max(d.yRF, d.yRR) + d.crown + d.roofUp * .5;
  const high = (a, b) => { let h = 0; for (let i = 0; i <= 8; i++) h = Math.max(h, S.H(lerp(a, b, i / 8))); return h; }; /* tallest belt line between two places */
  if (hl - d.xA > .4) K.hull(d.xA, hl, bot, high(d.xA, hl) + d.crown * .5, w * .97);
  const f = hl - d.xA > .4 ? d.xA : hl, b = d.xC + hl > .4 ? d.xC : -hl; K.hull(b, f, bot, high(b, f), w);
  if (b > -hl) K.hull(-hl, d.xC, bot, high(-hl, d.xC) + .02, w * .97);
  const m = Math.min(d.xA, d.xRF + .12), e = Math.max(d.xC, d.xRR - .12); K.hull(e, m, S.H(d.xA) - .05, top, Math.min(w, d.zR + .07));
}
