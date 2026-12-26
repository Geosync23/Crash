/* Turns a spec into triangles at three levels of detail: 2 close, 1 middle, 0 far. No three.js.
     build(spec, level, M, G) fills M (solid) and G (glass and light halos), both Mesh from mesh.js.
   Panels are cut from the surfaces of shape.js; everything else comes from spec.look.pieces. */
import { shapeOf, lerp, clamp, smooth } from './shape.js';
import { MAT } from './kit.js';
import { noise, PEOPLE, WHEELS } from './mesh.js';
import { figure as figure10 } from './figures.js';
import { look, figure, frame, REACH, SEAT } from '../people/body.js';
import { uvOf } from './atlas.js';

const DARK = '#141517', TRIM = '#1c1d1f', CHROME = '#d5dadd', STEEL = '#8d959a';
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const UP = [0, 1, 0];

export function build(v, q, M, G) {
  M.clear(); G.clear(); const L = v.look;
  if (L.body) bodywork(v, L, q, M, G, L.ox || 0);
  pieces(v, L.pieces, q, M, G);
  v.wheels.forEach((w, i) => wheel(M, w, i, L, q));
  if (q > 0) people(v, q, M);
  if (L.bike && L.plateAt && q === 2) plateOn(M, L, L.plateAt, [-1, 0, 0], .2, .14);
  halos(v, q, G);
}

/* ---------------------------------------------------------------------------------------------- body panels */
function bodywork(v, L, q, M, G, ox, nested = false) {
  const d = L.body, S = shapeOf(d), hl = d.L / 2, big = d.W > 2.25, id = nested ? {} : L.ids, B = k => id[k] || 0, base = nested ? M.bone : 0;
  M.o[0] += ox; G.o[0] += ox;
  const near = q === 2, far = q === 0, dent = L.dents * (big || L.livery ? .1 : .5) + (L.wreck || 0), gloss = lerp(.36, .1, L.gloss), paint = (col, o) => M.set({ k: MAT.PAINT, col, r: gloss, ao: 1, dent, wear: L.rust || 0, ...o });
  const two = L.two, c1 = L.paint, c2 = L.paint2, odd = key => (L.odd === key ? L.oddColor : c1);
  const plain = (col, r = .6, k = 0, ao = 1) => M.set({ k, col, r, ao, dent: 0, wear: 0 }), bone = k => { M.bone = nested ? base : B(k); };
  const hasHood = hl - d.xA > .4, top = Math.max(d.yRF, d.yRR) + d.crown;

  // coloured bands up the flank: [from, to, colour, kind, roughness]
  const bands = [], add = (a, b, c, k = MAT.PAINT, r = gloss) => bands.push([a, b, c, k, r]);
  if (L.wood && !far) { add(0, .24, c1); add(.24, .84, '#8a5a34', MAT.WOOD, .5); add(.84, 1, c1); }
  else if (L.clad && !far) { add(0, .17, '#26282a', 0, .75); if (two === 'lower') { add(.17, .5, c2); add(.5, 1, c1); } else add(.17, 1, c1); }
  else if (two === 'lower') { add(0, .62, c2); add(.62, 1, c1); } else if (two === 'band') { add(0, .3, c1); add(.3, .72, c2); add(.72, 1, c1); }
  else if (L.stripe === 'side' && !far) { add(0, .5, c1); add(.5, .56, L.stripeColor); add(.56, .585, c1); add(.585, .6, L.stripeColor); add(.6, 1, c1); }
  else if (L.taxi && !far) { add(0, .46, c1); add(.46, .56, '#17181a'); add(.56, 1, c1); }
  else add(0, 1, c1);
  const keys = far ? [0, .55, 1] : near ? [...new Set([...d.prof.map(p => p[0]), .2, .6])].sort((a, b) => a - b) : [0, d.prof[2][0], d.prof[4]?.[0] ?? .7, d.prof[d.prof.length - 2][0], 1];
  const flank = (s, x0, x1, key, gap = 0, col = null, dn = 1) => { // from x0 back to x1, right or left
    bone(key); const g = near ? gap : 0, X = []; let a = x0 - g, b = x1 + g; const len = a - b; if (len < .02) return;
    const n = far ? Math.max(1, Math.round(len / 1.6)) : near ? Math.max(2, Math.round(len / (big ? .4 : .2))) : Math.max(1, Math.round(len / (big ? 1.2 : .6))); for (let i = 0; i <= n; i++) X.push([a - len * i / n, 0]);
    for (const xw of S.arches) { const m = far ? 3 : near ? 12 : 6, A = []; for (let i = 0; i <= m; i++) { const x = xw + S.RA * Math.cos(Math.PI * i / m); if (x < a && x > b) A.push([x, 1]); } if (xw + S.RA > b && xw - S.RA < a) { for (let i = X.length - 1; i >= 0; i--) if (i && i < X.length - 1 && Math.abs(X[i][0] - xw) < S.RA + .03) X.splice(i, 1); X.push(...A); for (const e of [xw + S.RA, xw - S.RA]) if (e < a && e > b) X.push([e + (e > xw ? 1e-4 : -1e-4), 0]); } }
    X.sort((p, r) => r[0] - p[0]); const xs = X.map(p => p[0]), lows = xs.map(x => Math.max(S.low(x), d.sill * 0 + S.low(x)));
    for (const [t0, t1, c, k, r] of bands) {
      const T = [t0, ...keys.filter(t => t > t0 + .02 && t < t1 - .02), t1]; paint(col && k === MAT.PAINT ? col : c, { k, r, dent: dent * dn });
      const us = xs.map(x => s * S.uAt(x)), hs = xs.map(x => S.H(x));
      M.sheet((x, t, i) => { let xi = x, u, h, lo; if (i != null && xs[i] === x) { u = us[i]; h = hs[i]; lo = lows[i]; } else { u = s * S.uAt(xi); h = S.H(xi); lo = i != null ? lows[i] : S.low(xi); } return S.shell(u, Math.min(h, Math.max(lo, lerp(d.sill, h, t)))); }, xs, T, [0, .12, s], {});
    }
    if (!far) { paint(col || bands[bands.length - 1][2]); lip(xs.map(x => s * S.uAt(x))); }
  };
  /* a small flange under every upper edge hides the hairline where two sheets are cut into different steps */
  const lip = U => M.sheet((u, t) => { const p = S.top(u), n = S.at(Math.abs(u)), w = .035 * t; return [p[0] - n[2] * w, p[1] - .012 * t - .001, p[2] - Math.sign(u || 1) * n[3] * w]; }, U, [0, 1], UP, { flat: 1 });
  const xNose = S.at(L.uB)[0], xTail = L.hasCab ? -hl + .0 : S.at(L.uBR)[0];

  // nose and tail wrap round the corners, so they run along u
  const wrap = (u0, u1, y0, y1, key, o = {}) => { bone(key); const len = Math.abs(u1 - u0), n = far ? 4 : near ? Math.max(6, Math.round(len / .11)) : Math.max(5, Math.round(len / .28)), U = o.edge ? [...new Set([...steps(u0, u1, n), ...[-1, -.84, -.62, -.45, -.3, 0, .3, .45, .62, .84, 1].filter((_, i) => near || !far && i % 2 || i === 0 || i === 5 || i === 10).map(e => e * S.uh)])].sort((a, b) => a - b) : steps(u0, u1, n), ny = o.rows || (near ? 5 : far ? 1 : 2); M.sheet((u, t) => { const x = S.at(Math.abs(u))[0], a = typeof y0 === 'function' ? y0(x) : y0, b = typeof y1 === 'function' ? y1(x) : y1, y = lerp(a, b, t), p = S.shell(u, y); if (o.out) { const n = S.at(Math.abs(u)), f = o.out * (o.round ? Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) : 1); p[0] += n[2] * f; p[2] += Math.sign(u || 1) * n[3] * f; } return p; }, U, steps(0, 1, ny), o.dir || [1, .1, 0], {}); };
  const tailU = (v0) => (v0 < 0 ? -1 : 1) * (S.U - Math.abs(v0)), wrapR = (v0, v1, y0, y1, key, o = {}) => { bone(key); const len = Math.abs(v1 - v0), n = far ? 4 : near ? Math.max(4, Math.round(len / .12)) : Math.max(3, Math.round(len / .3)), ny = o.rows || (near ? 5 : far ? 1 : 2); M.sheet((w, t) => { const x = S.at(S.U - Math.abs(w))[0], b = typeof y1 === 'function' ? y1(x) : y1, y = lerp(y0, b, t), u = tailU(w), p = S.shell(u, y); if (o.out) { const n = S.at(S.U - Math.abs(w)), f = o.out * (o.round ? Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) : 1); p[0] += n[2] * f; p[2] += Math.sign(w || 1) * n[3] * f; } return p; }, steps(v0, v1, n), steps(0, 1, ny), [-1, .1, 0], {}); };
  const yb = L.yb, ybR = L.ybR, chromeB = L.bumper === 'chrome', ybF = chromeB || L.bumper === 'plastic' ? Math.max(d.chin + .12, yb - .16) : d.chin;
  paint(two === 'lower' || two === 'band' ? (two === 'lower' && !L.clad ? c2 : c1) : c1); wrap(-L.uB, L.uB, yb, x => S.H(x), '', { edge: 1 }); lip(steps(-L.uB, L.uB, near ? 16 : 8));
  // bumpers: body-coloured skin, black plastic, or a chrome bar over a dark valance
  if (chromeB || L.bumper === 'plastic') {
    plain('#202123', .8); wrap(-L.uB, L.uB, d.chin, yb - .01, '', { rows: 1 }); M.set(chromeB ? { k: MAT.CHROME, col: CHROME, r: .12, dent } : { k: 0, col: '#26282b', r: .7, dent }); wrap(-L.uB, L.uB, yb - (chromeB ? .15 : .19), yb - .0, 'bumpF', { out: .055, round: chromeB, rows: near ? 4 : 2 });
    if (!L.hasCab) { plain('#202123', .8); wrapR(-(S.U - L.uBR), S.U - L.uBR, d.skirt, ybR, '', { rows: 1 }); M.set(chromeB ? { k: MAT.CHROME, col: CHROME, r: .12, dent } : { k: 0, col: '#26282b', r: .7, dent }); wrapR(-(S.U - L.uBR), S.U - L.uBR, ybR - (chromeB ? .15 : .19), ybR, 'bumpR', { out: .055, round: chromeB, rows: near ? 4 : 2 }); }
  } else {
    const low = L.clad ? '#26282a' : two === 'lower' ? c2 : c1; paint(low, L.clad ? { k: 0, r: .75 } : {}); wrap(-L.uB, L.uB, d.chin, yb, 'bumpF', { out: .012 }); if (!L.hasCab) { paint(low, L.clad ? { k: 0, r: .75 } : {}); wrapR(-(S.U - L.uBR), S.U - L.uBR, d.skirt, ybR, 'bumpR', { out: .012 }); if (near && !L.clad) { plain('#1b1c1e', .8); wrapR(-(S.U - L.uBR) * .62, (S.U - L.uBR) * .62, d.skirt - .005, lerp(d.skirt, ybR, .3), 'bumpR', { out: .02, rows: 1 }); } }
  }
  const gap = near ? .0045 : 0, hair = near ? .005 : 0;
  for (const s of [1, -1]) {
    const n = s > 0 ? 'R' : 'L', bus = L.kind === 'bus', D = L.doorsAt;
    flank(s, xNose, L.door0, bus || !hasHood ? '' : 'wing' + n, 0, odd('wing' + n)); let x = L.door0;
    for (const [xa, xb, key] of D) { const real = !bus || s > 0; if (x - xa > .02) flank(s, x, xa, ''); flank(s, xa, xb, real ? key + n : '', real ? gap : 0, real ? odd(key + n) : null); x = xb; }
    flank(s, x, xTail, '');
    if (L.hasCab) continue;
    // rear quarter round the corner to the lid
    const u1 = S.U - L.uBR, uT = L.uT; if (u1 > uT) { paint(c1); wrapR(s * u1, s * uT, ybR, x => S.H(x), ''); }
  }
  // tail face
  if (!L.hasCab) {
    const uT = Math.min(L.uT, S.U - L.uBR), cargo = L.rear === 'cargo', H = x => S.H(x);
    if (cargo) for (const [s, n] of [[1, 'R'], [-1, 'L']]) { paint(c1); wrapR(s * .004, s * (uT - gap), ybR + hair * 1.6, H, 'lid' + n); }
    else { paint(odd('boot')); wrapR(-uT + gap, uT - gap, ybR + hair * 1.6, H, 'lid'); }
    if (!far) for (const s of [1, -1]) lip(steps(s * (S.U - .001), s * L.uBR, near ? 8 : 4));
  }
  // arches: lip, liner, cladding
  if (!far) for (const s of [1, -1]) for (const xw of S.arches) {
    const m = near ? 14 : 7, A = steps(0, Math.PI, m), rim = (a, r) => { const x = xw + Math.cos(a) * r, y = d.r + Math.sin(a) * r; return S.shell(s * S.uAt(x), Math.max(Math.min(y, S.H(x) - .01), d.sill * .5)); }; M.bone = base;
    plain('#0d0e0f', .95, 0, .35); M.sheet((a, t) => { const p = rim(a, S.RA); p[2] -= s * t * .3; return p; }, A, [0, 1], [0, -1, 0], { flat: 1 }); M.sheet((a, t) => { const p = rim(a, S.RA * (1 - t * .98)); p[2] = s * (Math.abs(rim(a, S.RA)[2]) - .3); return p; }, A, [0, 1], [0, 0, s], { flat: 1 });
    if (L.clad || L.flareBox) { if (L.clad) plain('#26282a', .75); else paint(two === 'lower' ? c2 : c1); M.sheet((a, t) => { const p = rim(a, S.RA + t * .055); p[2] += s * (t > .5 ? .008 : .022); return p; }, A, [0, 1], [0, 0, s], { flat: 1 }); }
  }
  // bonnet, scuttle, boot
  const hoodCol = L.odd === 'bonnet' ? L.oddColor : c1;
  if (hasHood) {
    const e = .84, sa = near ? [-e, -.7, -.62, -.5, -.3, 0, .3, .5, .62, .7, e] : far ? [-1, 0, 1] : [-e, -.45, 0, .45, e], aa = near ? steps(.04, .97, 9) : far ? [0, .5, 1] : steps(.04, .97, 4);
    paint(hoodCol); bone('hood'); M.sheet(S.hood, sa, aa, UP, { buckle: (i, j) => Math.sin(Math.PI * clamp((j - .05) / .95)) ** .8 * (1 - .35 * Math.abs(i * 2 - 1)) });
    if (!far) { paint(c1); for (const s of [1, -1]) { bone('wing' + (s > 0 ? 'R' : 'L')); M.sheet(S.hood, s > 0 ? [e + hair, .93, 1] : [-1, -.93, -e - hair], [0, ...aa, 1], UP, {}); } M.bone = base; M.sheet(S.hood, sa, [0, .04 - hair], UP, {}); plain(DARK, .8); M.sheet(S.hood, sa, [.97 + hair, 1], UP, {}); }
    if (L.stripe === 'twin' || L.stripe === 'single') { paint(L.stripeColor); bone('hood'); const W = L.stripe === 'single' ? [[-.2, .2]] : [[-.3, -.06], [.06, .3]]; for (const [a, b] of W) if (!far) M.sheet(S.hood, [a, (a + b) / 2, b], aa, UP, { off: .004, buckle: (i, j) => Math.sin(Math.PI * clamp((j - .05) / .95)) ** .8 * (1 - .35 * Math.abs(i * (b - a) + a)) }); }
    if (near && d.power) { plain(DARK, .8); bone('hood'); const p = S.hood(0, .2); M.box([p[0], p[1] + .012, 0], [.02, .012, d.W * .1], .004); }
  } else { paint(c1); M.bone = base; M.sheet(S.hood, near ? steps(-1, 1, 8) : [-1, 0, 1], [0, 1], UP, {}); }
  if (!L.hasCab) {
    if (L.rear === 'bed') bed(M, L, S, near, far, paint, plain, bone, base);
    else { const deck = L.rear === 'deck', e = deck ? .86 : 1, sa = near ? steps(-e, e, 8) : far ? [-1, 0, 1] : steps(-e, e, 2), aa = deck ? near ? steps(.03, 1, 6) : far ? [0, 1] : steps(.03, 1, 2) : [0, 1]; paint(L.odd === 'boot' ? L.oddColor : c1); bone(L.rear === 'cargo' ? '' : 'lid'); M.sheet(S.deck, sa, aa, UP, { buckle: (i, j) => (deck ? Math.sin(Math.PI * j) * .7 : 0) }); if (deck && !far) { paint(c1); M.bone = base; for (const s of [1, -1]) M.sheet(S.deck, s > 0 ? [e + hair, 1] : [-1, -e - hair], [0, ...aa], UP, {}); M.sheet(S.deck, [-e, 0, e], [0, .025], UP, {}); if (L.stripe === 'twin' || L.stripe === 'single') { paint(L.stripeColor); bone('lid'); for (const [a, b] of L.stripe === 'single' ? [[-.2, .2]] : [[-.3, -.06], [.06, .3]]) M.sheet(S.deck, [a, b], aa, UP, { off: .004 }); } } }
  } else { paint(c1); M.bone = base; M.quad([-hl, d.sill, -d.W / 2 + .02], [-hl, d.sill, d.W / 2 - .02], [-hl, S.H(-hl), d.W / 2 - .02], [-hl, S.H(-hl), -d.W / 2 + .02], [-1, 0, 0]); }
  cabin(v, L, S, q, M, G, { paint, plain, bone, base, B: nested ? () => 0 : B, two, c1, c2, hasHood, nested });
  if (!far) { fittings(v, L, S, near, M, { paint, plain, bone, base, hasHood, nested, top }); if (!nested) inside(v, L, S, near, M, { plain, base, hasHood }); else { plain('#17181a', .9, 0, .5); M.box([(d.xA + d.xC) / 2, S.H(0) - .12, 0], [(d.xA - d.xC) / 2 - .1, .05, d.W * .38]); } }
  else { lampsFar(M, L, S, plain); }
  // floor pan
  plain('#17181a', .95, 0, .4); M.bone = base; const f = d.sill + .03; M.quad([-hl + .15, f, -d.W * .44], [hl - .2, f, -d.W * .44], [hl - .2, f, d.W * .44], [-hl + .15, f, d.W * .44], [0, -1, 0]);
  if (L.livery && !L.hasCab && !far && !nested) liveryOn(v, L, S, near, M, plain, base);
  M.o[0] -= ox; G.o[0] -= ox; M.bone = base; M.dent = 0; M.wear = 0;
}

function bed(M, L, S, near, far, paint, plain, bone, base) { // open load bed of a pickup
  const d = L.body, hl = d.L / 2, x0 = -hl + d.tailLen * .42, x1 = d.xC - .02, fl = d.sill + .3, w = i => S.zb(i) - .012; M.bone = base;
  for (const s of [1, -1]) { paint(L.paint); const X = far ? [x1, x0] : steps(x1, x0, near ? 6 : 3); M.sheet((x, t) => [x, S.H(x) + .002, s * (w(x) - t * .075)], X, [0, 1], UP, { flat: 1 }); plain('#2a2c2e', .85, 0, .7); M.sheet((x, t) => [x, lerp(S.H(x), fl, t), s * (w(x) - .075 - t * .02)], X, [0, 1], [0, 0, -s], { flat: 1 }); if (near) for (let i = 0; i < 5; i++) { const x = lerp(x1, x0, (i + .5) / 5); M.box([x, (S.H(x) + fl) / 2, s * (w(x) - .1)], [.03, (S.H(x) - fl) / 2 - .02, .012], .004); } }
  plain('#303336', .85, 0, .7); M.sheet((x, z) => [x, fl, z * (w(x) - .08)], [x1, x0], [-1, 1], UP, { flat: 1 }); if (near) for (let i = -4; i <= 4; i++) M.box([(x0 + x1) / 2, fl + .006, i * d.W * .095], [(x1 - x0) / 2, .007, .022]);
  paint(L.paint); M.quad([x1, fl, d.W * .45], [x1, fl, -d.W * .45], [x1, S.H(x1), -d.W * .45], [x1, S.H(x1), d.W * .45], [-1, 0, 0]); bone('lid'); plain('#2a2c2e', .8, 0, .7); const zi = w(x0) - .06, y1 = S.H(-hl); M.quad([x0, fl, -zi], [x0, fl, zi], [x0, y1, zi], [x0, y1, -zi], [1, 0, 0]); paint(L.paint); const ut = Math.min(L.uT, S.U - L.uBR), rim = (a, t) => { const p = S.shell((a < 0 ? -1 : 1) * (S.U - Math.abs(a)), y1); return [lerp(p[0], x0, t), y1 + .002, lerp(p[2], clamp(p[2], -zi, zi), t)]; }; M.sheet(rim, near ? steps(-ut, ut, 8) : [-ut, 0, ut], [0, 1], UP, { flat: 1 }); M.bone = base; for (const s of [1, -1]) M.sheet(rim, s > 0 ? steps(ut, S.U - L.uBR, near ? 4 : 1) : steps(L.uBR - S.U, -ut, near ? 4 : 1), [0, 1], UP, { flat: 1 });
}

/* pillars, roof and glass */
function cabin(v, L, S, q, M, G, X) {
  const { paint, plain, bone, base, B, two, c1, c2 } = X, d = L.body, near = q === 2, far = q === 0, nest = X.nested, big = d.W > 2.25, roofC = two === 'roof' || two === 'band' && L.kind !== 'cab' ? c2 : c1, pillC = two === 'roof' && L.kind !== 'bus' ? c2 : L.era === 's10' || L.era === 's30' ? '#121315' : roofC, black = pillC === '#121315';
  const pane = (key, fn, a0, a1, b0, b1, out, boneKey, na, nb) => {
    const solid = far || nest, m = solid ? M : G, id = nest ? 0 : L.ids['g' + key] || 0; m.set({ k: MAT.GLASS, col: '#0e1518', r: .05, ao: 1, dent: 0, wear: 0, pane: solid ? 0 : id, bone: nest ? base : boneKey ? B(boneKey) : 0 }); if (!solid) m.set({ wear: L.tint });
    m.sheet(fn, steps(a0, a1, near ? na : 1), steps(b0, b1, near ? nb : 1), out, { uv: [0, 0, 1, 1] }); m.pane = 0; m.wear = 0; m.bone = nest ? base : 0;
  };
  const skin = c => (c === '#121315' ? plain(c, .25) : paint(c));
  // windscreen and its frame
  const open = L.open, ft = open ? .8 : .935, lo = .04; bone('');
  pane('front', S.front, -.92, .92, lo, ft, [1, .8, 0], '', 6, 4);
  if (!far) {
    skin(open ? '#121315' : pillC); for (const s of [1, -1]) M.sheet(S.front, s > 0 ? [.92, 1] : [-1, -.92], steps(0, open ? ft + .04 : 1, near ? 4 : 1), [1, .8, 0]); if (!open) skin(roofC); M.sheet(S.front, near ? steps(-.92, .92, 6) : [-.92, 0, .92], [ft, open ? ft + .05 : 1], [1, .8, 0]); plain('#0d0e0f', .5); M.sheet(S.front, near ? steps(-.92, .92, 6) : [-.92, 0, .92], [0, lo], [1, .8, 0]);
    if (near) { plain('#101112', .6); const n = big ? 3 : 2; for (let i = 0; i < n; i++) { const s0 = big ? lerp(-.8, .3, i / 2) : [-.62, .08][i], a = S.front(s0, .015), b = S.front(s0 + .42, .075); M.cyl([a[0] + .02, a[1] + .018, a[2]], [b[0] + .02, b[1] + .018, b[2]], .008, .006, 4); } }
  }
  if (open) { // hood folded behind the seats
    plain('#1a1b1d', .95); const y = S.H(d.xC), x = d.xC + .1; if (!far) M.box([x, y + .02, 0], [.17, .055, d.W * .36], .04); return;
  }
  if (!L.hasCab) {
    if (L.rear !== 'cargo') { const lid = L.rear === 'hatch' || L.rear === 'bus', b = lid ? 'lid' : ''; pane('rear', S.rear, -.86, .86, .08, .88, [-1, .6, 0], b, 5, 3); if (!far) { bone(b); skin(pillC); for (const s of [1, -1]) M.sheet(S.rear, s > 0 ? [.86, 1] : [-1, -.86], steps(0, 1, near ? 3 : 1), [-1, .6, 0]); skin(roofC); M.sheet(S.rear, near ? steps(-.86, .86, 5) : [-.86, .86], [.88, 1], [-1, .6, 0]); paint(c1); M.sheet(S.rear, near ? steps(-.86, .86, 5) : [-.86, .86], [0, .08], [-1, .6, 0]); } }
    else for (const s of [1, -1]) { const n = s > 0 ? 'R' : 'L', f = (a, t) => S.rear(s * a, t), O = [-1, .1, 0]; bone('lid' + n); paint(two === 'roof' ? c2 : c1); if (L.ice || far || nest) M.sheet(f, [.004, 1], [0, 1], O); else { pane('lid' + n, f, .1, .8, .1, .55, O, 'lid' + n, 2, 2); bone('lid' + n); paint(two === 'roof' ? c2 : c1); M.sheet(f, [.004, .1], [0, 1], O); M.sheet(f, [.8, .96], [0, 1], O); M.sheet(f, [.1, .8], [0, .1], O); M.sheet(f, [.1, .8], [.55, 1], O); bone(''); M.sheet(f, [.965, 1], [0, 1], O); } }
  } else { bone(''); skin(roofC); M.sheet(S.rear, [-1, 0, 1], [0, 1], [-1, 0, 0]); if (!far) { plain('#10171a', .08); M.sheet(S.rear, [-.5, .5], [.3, .8], [-1, 0, 0], { off: .006 }); } }
  // sides
  const W = L.win, tiers = L.tiers, multi = tiers.length > 1;
  for (const s of [1, -1]) {
    const n = s > 0 ? 'R' : 'L', f = (a, t) => S.side(a, t, s), O = [0, .1, s], rows = near ? 3 : 1, busL = L.kind === 'bus' && s < 0;
    for (let ti = 0; ti < tiers.length; ti++) {
      const [t0, t1] = tiers[ti], lo2 = ti ? (tiers[ti - 1][1] + t0) / 2 : 0, hi = ti < tiers.length - 1 ? (t1 + tiers[ti + 1][0]) / 2 : 1; let a = 0;
      const list = W.filter(w => w[3] === ti); if (!list.length) list.push();
      for (const [x0, x1, key] of list) {
        const bk = key === 'doorF' || key === 'doorB' ? key + n : '', real = bk && !busL; bone('');
        if (x0 - a > .002) { skin(ti || a === 0 ? pillC === '#121315' && a === 0 ? '#121315' : pillC : black || L.kind === 'bus' ? '#121315' : pillC); M.sheet(f, [a, x0], [lo2, ...(near ? [t0, (t0 + t1) / 2, t1] : []), hi], O); }
        bone(real ? bk : ''); skin(c1); M.sheet(f, [x0, x1], [lo2, t0], O); skin(roofC); M.sheet(f, near ? steps(x0, x1, 2) : [x0, x1], [t1, hi], O); pane(key + n, f, x0, x1, t0, t1, O, real ? bk : '', 3, rows);
        if (near && !nest) { const k = L.chrome && L.kind !== 'bus' ? 1 : 0; if (k) M.set({ k: MAT.CHROME, col: CHROME, r: .15, dent: 0, wear: 0 }); else plain('#0f1011', .5); bone(real ? bk : ''); M.sheet(f, [x0, x1], [t0 - .025, t0], O, { off: .006 }); }
        a = x1;
      }
      bone(''); if (1 - a > .002) { const solidSide = L.cargo || !list.length; skin(solidSide ? (two === 'roof' ? c2 : c1) : pillC); M.sheet(f, (near || solidSide) ? steps(a, 1, solidSide ? near ? 10 : 3 : 2) : [a, 1], near ? [lo2, t0, (t0 + t1) / 2, t1, hi] : [lo2, hi], O); }
    }
  }
  // roof
  bone(''); paint(roofC); const rs = near ? steps(-1, 1, 10) : far ? [-1, 0, 1] : steps(-1, 1, 4), ra = near ? steps(0, 1, big ? 14 : 8) : far ? [0, 1] : steps(0, 1, big ? 5 : 3);
  M.sheet(S.roof, rs, ra, UP, { n: (m, i) => { if (!far && (i === 0 || i === rs.length - 1)) { m[2] += rs[i] * .8; } } });
  if (!far && (L.stripe === 'twin' || L.stripe === 'single')) { paint(L.stripeColor); for (const [a, b] of L.stripe === 'single' ? [[-.24, .24]] : [[-.34, -.07], [.07, .34]]) M.sheet(S.roof, [a, b], ra, UP, { off: .004 }); }
}

/* a patch lying on a body surface: lamps, grilles, plates, badges. fn(u, y) -> point; pow 1 diamond, 2 round, 6 square */
function patch(M, fn, u, y, rx, ry, o = {}) {
  const n = o.n || 16, pow = 2 / (o.pow || 2), P = [], e = .01, c0 = fn(u, y), a = fn(u + e, y), b = fn(u, y + e), A = a.map((q, k) => q - c0[k]), D = b.map((q, k) => q - c0[k]);
  let N = [A[1] * D[2] - A[2] * D[1], A[2] * D[0] - A[0] * D[2], A[0] * D[1] - A[1] * D[0]]; const l = Math.hypot(...N) || 1, sg = N[0] * o.out[0] + N[1] * o.out[1] + N[2] * o.out[2] < 0 ? -1 : 1; N = N.map(q => q * sg / l);
  const off = o.off || .006, sh = o.shear || 0, g = (t, k) => { const c = Math.cos(t), s = Math.sin(t), px = Math.sign(c) * Math.abs(c) ** pow * rx * k, py = Math.sign(s) * Math.abs(s) ** pow * ry * k, p = fn(u + px * (o.flip || 1), y + py + px * sh); return p.map((q, i) => q + N[i] * off); };
  const mid = fn(u, y).map((q, i) => q + N[i] * (off + (o.dome || 0))), rim = o.rim || 0, c = M.v(mid[0], mid[1], mid[2], ...N, .5, .5), first = M.n;
  for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2 + Math.PI / n, p = g(t, 1 - rim), x = Math.cos(t), z = Math.sin(t), lean = o.dome ? .35 : 0; M.v(p[0], p[1], p[2], N[0] + (p[0] - mid[0]) / rx * lean, N[1] + (p[1] - mid[1]) / ry * lean, N[2] + (p[2] - mid[2]) / rx * lean, .5 + x * .5, .5 + z * .5); }
  const wind = (() => { const p = i => [M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]], q = p(c), r = p(first), s = p(first + 1), A1 = r.map((x, k) => x - q[k]), B1 = s.map((x, k) => x - q[k]); return (A1[1] * B1[2] - A1[2] * B1[1]) * M.nrm[c * 4] + (A1[2] * B1[0] - A1[0] * B1[2]) * M.nrm[c * 4 + 1] + (A1[0] * B1[1] - A1[1] * B1[0]) * M.nrm[c * 4 + 2] >= 0; })();
  if (rx * ry > .006 || rx > .16) { // a middle ring keeps wide patches on the curve of the body
    const r2 = M.n; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2 + Math.PI / n, p = g(t, .55); M.v(p[0] + N[0] * (o.dome || 0) * .7, p[1] + N[1] * (o.dome || 0) * .7, p[2] + N[2] * (o.dome || 0) * .7, N[0], N[1], N[2], .5 + Math.cos(t) * .275, .5 + Math.sin(t) * .275); }
    for (let i = 0; i < n; i++) { wind ? M.t(c, r2 + i, r2 + i + 1) : M.t(c, r2 + i + 1, r2 + i); wind ? M.q(r2 + i, first + i, first + i + 1, r2 + i + 1) : M.q(r2 + i, r2 + i + 1, first + i + 1, first + i); }
  } else for (let i = 0; i < n; i++) wind ? M.t(c, first + i, first + i + 1) : M.t(c, first + i + 1, first + i);
  if (o.bezel) { M.set(o.bezel); const w = o.bw || .012, base = M.n; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2 + Math.PI / n; for (const [k, h] of [[1 - rim, .004], [1 + w / Math.max(rx, ry) * 1.2, -off + .001]]) { const p = g(t, k); M.v(p[0] + N[0] * h, p[1] + N[1] * h, p[2] + N[2] * h, N[0] + (k > 1 ? (p[0] - mid[0]) / rx : 0), N[1] + (k > 1 ? (p[1] - mid[1]) / ry * .6 : 0), N[2] + (k > 1 ? (p[2] - mid[2]) / rx : 0)); } } for (let i = 0; i < n; i++) { const p = base + i * 2; wind ? M.q(p, p + 1, p + 3, p + 2) : M.q(p, p + 2, p + 3, p + 1); } }
  return N;
}
const LAMP = { head: '#f7f4ea', tail: '#a8120d', ind: '#ef8a1c', rev: '#e9ebe8' };

function fittings(v, L, S, near, M, X) {
  const { plain, bone, base, hasHood, nested } = X, d = L.body, hl = d.L / 2, big = d.W > 2.25, F = L.front, seg = near ? 18 : 8, bez = L.chrome || L.era === 's70' ? { k: MAT.CHROME, col: CHROME, r: .15, ao: 1 } : { k: 0, col: DARK, r: .4, ao: 1 }, out = [1, 0, 0], shell = S.shell;
  M.bone = base; M.dent = 0; M.wear = 0;
  // head lamps
  const lamp = (s, u, y, rx, ry, pow, o = {}) => { M.set({ k: o.k || MAT.HEAD, col: o.col || LAMP.head, r: .06, ao: 1 }); patch(M, shell, s * u, y, rx, ry, { n: o.n || seg, pow, out, off: o.off ?? .012, dome: near ? o.dome ?? .014 : 0, bezel: near || o.keep ? o.bezel === undefined ? bez : o.bezel : null, shear: (o.shear || 0) * s, bw: o.bw }); };
  for (const s of [1, -1]) {
    const { u, y, rx, ry, type } = F, ind = s > 0 ? MAT.INDR : MAT.INDL;
    if (type === 'round') lamp(s, u, y, rx, ry, 2, { dome: .025, bw: .02 }); else if (type === 'twin') { lamp(s, u, y, rx * .95, ry * .95, 2, { dome: .02 }); lamp(s, u - rx * 2.2, y, rx * .95, ry * .95, 2, { dome: .02 }); } else if (type === 'stack') { lamp(s, u, y + ry * .62, rx * .8, ry * .6, 2.4); lamp(s, u, y - ry * .62, rx * .8, ry * .6, 2.4); }
    else if (type === 'square') lamp(s, u, y, rx, ry, 9); else if (type === 'slab') lamp(s, u, y, rx, ry, 9, { bw: .008 }); else if (type === 'oval') lamp(s, u, y, rx, ry, 2.4, { bw: .006, shear: .12 }); else if (type === 'popup') { M.set({ k: MAT.PAINT, col: L.paint, r: .25 }); const p = S.hood(s * .72, .16); if (hasHood) { M.box([p[0] - .02, p[1] + .035, p[2]], [.09, .05, .1], .012); M.set({ k: MAT.HEAD, col: LAMP.head, r: .08 }); M.box([p[0] + .072, p[1] + .04, p[2]], [.004, .036, .085]); } lamp(s, u, y, rx, ry * .5, 9, { k: ind, col: LAMP.ind }); }
    else if (type === 'slant') { lamp(s, u, y, rx, ry, 3, { shear: .34 + L.slope * .3, bw: .006 }); if (near) lamp(s, u - rx * .2, y - ry * .05, ry * .5, ry * .5, 2, { off: .022, bezel: null, col: '#ffffff' }); } else if (type === 'blade') lamp(s, u, y, rx, ry, 8, { shear: .2, bw: .006 }); else if (type === 'split') { lamp(s, u, y + ry * .9, rx, ry * .24, 8, { shear: .12 }); lamp(s, u, y - ry * .6, rx * .8, ry * .5, 5); } else if (type === 'dots') for (let i = 0; i < 4; i++) lamp(s, u + (i - 1.5) * rx * .5, y, ry * .72, ry * .72, 8, { bw: .004 });
    if (type === 'bar') lamp(s, u, y, rx, ry, 9, { bw: .005 });
    if (type !== 'popup' && near) { const old = L.era === 's70' || L.era === 's80'; lamp(s, u + (old ? rx + .05 : rx * .2), y - (old ? 0 : ry + .035), old ? .04 : rx * .55, old ? ry * .6 : .016, old ? 7 : 5, { k: ind, col: LAMP.ind, bezel: null }); }
    if (near && !big && L.era !== 's70' && L.era !== 's80') lamp(s, u * .92, lerp(d.chin, L.yb, .42), L.era === 's30' ? .09 : .05, L.era === 's30' ? .012 : .04, L.era === 's90' ? 2 : 6, { col: '#dfe3e4' });
  }
  if (F.type === 'bar') { M.set({ k: MAT.HEAD, col: '#dfe8ee', r: .1 }); const u = F.u - F.rx; M.sheet((a, t) => shell(a, F.y + (t - .5) * .016), near ? steps(-u, u, 8) : [-u, 0, u], [0, 1], out, { off: .01 }); }
  // grille
  const gw = Math.max(.12, F.u - F.rx - (F.type === 'twin' ? F.rx * 2.4 : 0) - .05), g = L.grille, y0 = L.yb, yh = S.H(hl), gy = (y0 + yh) / 2, gh = Math.max(.03, (yh - y0) * .36), dark = { k: 0, col: '#0c0d0e', r: .7, ao: .6 }, chrome = { k: MAT.CHROME, col: CHROME, r: .15, ao: 1 }, bars = (u, y, rx, ry, n, vert, col = bez, off = .02) => { if (!near) return; M.set(col); for (let i = 0; i < n; i++) { const t = (i + .5) / n * 2 - 1; if (vert) M.sheet((a, b) => shell(u + t * rx + (b - .5) * .012, y + a * ry), steps(-1, 1, 3), [0, 1], out, { off }); else M.sheet((a, b) => shell(u + a * rx, y + t * ry + (b - .5) * Math.min(.014, ry / n)), steps(-1, 1, 6), [0, 1], out, { off }); } };
  const hole = (u, y, rx, ry, pow, bezel, o = {}) => { M.set(near ? dark : { ...dark, k: MAT.GRID, ao: 1 }); patch(M, shell, u, y, rx, ry, { n: near ? 24 : 10, pow, out, off: o.off || .008, bezel: bezel === undefined ? bez : bezel, bw: o.bw || .014, shear: o.shear }); };
  if (g !== 'none' && !L.rearEngine) {
    if (g === 'bars') { hole(0, gy, gw, gh, 9); bars(0, gy, gw * .95, gh * .85, 5); } else if (g === 'egg') { hole(0, gy, gw, gh, 12, chrome); bars(0, gy, gw * .95, gh * .85, 3, 0, chrome); bars(0, gy, gw * .95, gh * .85, 13, 1, chrome); } else if (g === 'wide') { hole(0, gy, F.u + F.rx * .2 - .06 > gw ? gw : gw, gh * .8, 14, chrome); bars(0, gy, gw * .97, gh * .6, 2, 0, chrome); } else if (g === 'slats') { hole(0, gy, gw, gh * .8, 10, null); bars(0, gy, gw * .95, gh * .7, 7, 0, { k: 0, col: '#2a2c2e', r: .5 }); }
    else if (g === 'mouth') { hole(0, lerp(d.chin, y0, .5), gw * .95, (y0 - d.chin) * .28, 4, undefined, { off: .022 }); hole(0, gy + gh * .2, gw * .5, gh * .22, 5); } else if (g === 'oval') { hole(0, gy, gw * .62, gh * .7, 2.2); bars(0, gy, gw * .5, gh * .4, 3); } else if (g === 'shield') { hole(0, gy - .02, Math.min(gw, .34), gh * 1.05, 3.2, chrome, { bw: .02 }); bars(0, gy - .02, Math.min(gw, .34) * .8, gh * .7, 5, 0); } else if (g === 'kidney') { for (const s of [1, -1]) { hole(s * .115, gy, .095, gh, 3.4, chrome); bars(s * .115, gy, .08, gh * .85, 5, 1, chrome); } } else if (g === 'mesh') { hole(0, gy, gw * .9, gh, 5); bars(0, gy, gw * .8, gh * .8, 4, 0, { k: 0, col: '#303335', r: .4 }); bars(0, gy, gw * .8, gh * .7, 11, 1, { k: 0, col: '#303335', r: .4 }); }
    else if (g === 'big') { const yy = lerp(d.chin + .06, yh - .03, .52), hh = (yh - d.chin) * .36; hole(0, yy, gw * .86, hh, 4.5, chrome, { bw: .022, off: .024 }); bars(0, yy, gw * .78, hh * .8, 7, 0, chrome, .034); } else if (g === 'thin') { hole(0, gy + gh * .3, gw, gh * .16, 9); } else if (g === 'tall') { hole(0, lerp(d.chin + .2, yh, .5), .52, (yh - d.chin - .2) * .46, 9, chrome, { bw: .04, off: .024 }); bars(0, lerp(d.chin + .2, yh, .5), .48, (yh - d.chin - .2) * .42, 13, 1, chrome, .034); }
  }
  if (near && L.era !== 's70' && L.era !== 's80' && !big) hole(0, lerp(d.chin, y0, .36), gw * .8, (y0 - d.chin) * .17, 7, null, { off: .022 });
  if (near) { M.set(chrome); patch(M, shell, 0, L.era === 's70' ? yh - .035 : gy + gh * .1, .035, .035, { n: 12, pow: [2, 3, 1.2, 6][L.hot * 4 | 0], out, off: g === 'none' ? .012 : .032, dome: .006 }); }
  if (big && near) { M.set(dark); patch(M, shell, 0, yh + .0 - .06, .01, .01, { n: 4, out }); }
  // number plates
  const plate = (fn, u, y, o, k) => { bone(k); M.set({ k: MAT.PLAIN, col: '#f1f0ea', r: .4, ao: 1 }); plateAt(M, L, fn, u, y, o, near); };
  if (L.plate && !(L.hasCab && nested)) plate(shell, 0, lerp(d.chin, y0, chromeB(L) ? .5 : .62), [1, 0, 0], 'bumpF');
  // tail
  if (L.hasCab) { bone(''); return; }
  const B = L.back, back = (w, y) => S.shell((w < 0 ? -1 : 1) * (S.U - Math.abs(w)), y), bo = [-1, 0, 0]; bone('');
  for (const s of [1, -1]) {
    const lampB = (k, col, w, y, rx, ry, pow, o = {}) => { M.set({ k, col, r: .1, ao: 1 }); patch(M, back, s * w, y, rx, ry, { n: near ? 16 : 8, pow, out: bo, off: .01, dome: near ? .01 : 0, bezel: near ? o.bezel === undefined ? { ...bez, ...(bez.k ? {} : {}) } : o.bezel : null, bw: .008, shear: (o.shear || 0) * s }); }, ind = s > 0 ? MAT.INDR : MAT.INDL, { v: w, y, rx, ry, type } = B;
    if (rx > ry) { lampB(MAT.TAIL, LAMP.tail, w - rx * .18, y, rx * .8, ry, type === 'round' || type === 'oval' ? 2.4 : 8, { shear: type === 'slant' ? .2 : 0 }); if (near) lampB(ind, LAMP.ind, w + rx * .72, y, rx * .2, ry * .9, 8, { bezel: null }); } else { const two = type === 'round'; lampB(MAT.TAIL, LAMP.tail, w, y + (two ? 0 : ry * .2), rx, ry * (two ? 1 : .8), two ? 2 : type === 'slant' || type === 'blade' ? 4 : 8); if (near) { lampB(ind, LAMP.ind, w, y - ry * .82, rx * .92, ry * .16, 8, { bezel: null }); } }
    if (near) lampB(MAT.REV, LAMP.rev, Math.max(.2, w - Math.max(rx, .05) - .06), y - (rx > ry ? 0 : ry * .5), .03, Math.min(.03, ry * .8), 6, { bezel: null });
  }
  if (B.type === 'bar') { bone('lid'); M.set({ k: MAT.TAIL, col: LAMP.tail, r: .12 }); const u = B.v - B.rx, f = (a, t) => back(a, B.y + (t - .5) * .03); if (u > .1) M.sheet(f, near ? steps(-u, u, 8) : [-u, 0, u], [0, 1], bo, { off: .012 }); }
  const cargo = L.rear === 'cargo', py = chromeB(L) || L.rear === 'bed' ? lerp(L.ybR, S.H(-hl), .28) : L.rear === 'deck' ? lerp(L.ybR, S.H(-hl), .4) : lerp(d.skirt, L.ybR, .72);
  if (L.plate) plate(back, cargo ? .32 : 0, py, bo, L.rear === 'deck' || chromeB(L) || L.rear === 'bed' ? cargo ? 'lidR' : 'lid' : 'bumpR');
  if (near && !nested) {
    if (L.sticker) { bone(cargo ? 'lidL' : 'lid'); M.set({ k: MAT.SIGN, col: '#ffffff', r: .5, ao: 1 }); const uv = uvOf('s:' + (L.hot * 24 | 0)), y = L.ybR + .06, w0 = -.52; M.sheet((a, t) => back(a, y + t * .05), steps(w0, w0 + .36, 3), [0, 1], bo, { off: .008, uv }); }
    M.set(chrome); bone(cargo ? 'lidR' : 'lid'); patch(M, back, cargo ? .1 : 0, lerp(L.ybR, S.H(-hl), .74), .05, .018, { n: 10, pow: 5, out: bo, off: .012 });
    // handles, fuel flap, sills
    for (const s of [1, -1]) for (const [xa, xb, key] of L.doorsAt) { if (L.kind === 'bus') continue; const x = xb + .15, y = lerp(d.sill, S.H(x), big ? .5 : .82), p = S.shell(s * S.uAt(x), y); bone(key + (s > 0 ? 'R' : 'L')); L.chrome ? M.set(chrome) : plain(L.era === 's10' ? L.paint : '#1b1c1e', .3); M.box([p[0], p[1], p[2] + s * .012], [.075, .012, .014], .005); }
    bone(''); plain('#0e0f10', .8); const x = d.xR - S.RA - .13, fy = lerp(d.sill, S.H(x), .74); if (x > -hl + d.tailLen * .7) { patch(M, (a, b) => S.shell(S.uAt(a), b), x, fy, .075, .075, { n: 14, pow: 5, out: [0, 0, 1], off: .001 }); M.set({ k: MAT.PAINT, col: L.paint, r: .25 }); patch(M, (a, b) => S.shell(S.uAt(a), b), x, fy, .069, .069, { n: 14, pow: 5, out: [0, 0, 1], off: .003 }); }
  }
  if (L.kind === 'bus') { bone(''); M.set({ k: MAT.SIGN, col: '#ffffff', r: .3 }); if (L.livery !== 'coach') M.sheet((a, t) => S.front(a, .84 + t * .12), steps(-.6, .6, 2), [0, 1], [1, 0, 0], { off: .02, uv: [uvOf('dest')[2], uvOf('dest')[1], uvOf('dest')[0], uvOf('dest')[3]] }); plain('#0e0f10', .6); if (near) { const xa = L.door0, xb = L.xB; bone('doorFR'); const m = (xa + xb) / 2, p = S.shell(S.uAt(m), .8); M.box([p[0], (d.sill + S.H(m)) / 2, p[2] + .004], [.018, (S.H(m) - d.sill) / 2 - .02, .006]); } }
  bone('');
}
const chromeB = L => L.bumper === 'chrome' || L.bumper === 'plastic';

function plateAt(M, L, fn, u, y, out, near) {
  const w = L.kind === 'bus' ? .3 : .23, h = .055, sg = out[0] > 0 ? 1 : -1; M.sheet((a, t) => fn(a, y + (t * 2 - 1) * h), near ? steps(u - w, u + w, 4) : [u - w, u + w], [0, 1], out, { off: .066 });
  if (!near) return; const s = L.plate, n = s.length, cw = Math.min(.052, w * 1.86 / n); M.set({ k: MAT.SIGN, col: '#ffffff', r: .4 });
  for (let i = 0; i < n; i++) { const c = (i - (n - 1) / 2) * cw, x = u - c * sg, a = x + cw / 2 * sg, b = x - cw / 2 * sg; const uv = uvOf('g:' + s[i]); M.sheet((e, t) => fn(e, y + (t * 2 - 1) * h * .8), [a, b], [0, 1], out, { off: .0675, uv }); }
}
function plateOn(M, L, c, n, w, h) { M.set({ k: 0, col: '#f1f0ea', r: .4, ao: 1, bone: 0 }); M.box(c, [.004, h / 2, w / 2]); const s = L.plate, N = s.length, cw = w * .94 / N; M.set({ k: MAT.SIGN, col: '#fff' }); for (let i = 0; i < N; i++) { const z = ((i - (N - 1) / 2) * cw) * 1; M.quad([c[0] - .006, c[1] - h * .3, z - cw / 2], [c[0] - .006, c[1] - h * .3, z + cw / 2], [c[0] - .006, c[1] + h * .3, z + cw / 2], [c[0] - .006, c[1] + h * .3, z - cw / 2], n, uvOf('g:' + s[i])); } }

function lampsFar(M, L, S, plain) {
  const F = L.front, d = L.body; M.bone = 0; for (const s of [1, -1]) { M.set({ k: MAT.HEAD, col: LAMP.head, r: .1 }); const f = (fn, u, y, rx, ry, out) => M.sheet((a, b) => fn(s * (u + a * rx), y + b * ry), [-1, 1], [-1, 1], out, { off: .012 }); f(S.shell, F.u, F.y, F.rx * .9, F.ry * .9, [1, 0, 0]); if (L.hasCab) continue; M.set({ k: MAT.TAIL, col: LAMP.tail, r: .1 }); f((u, y) => S.shell((u < 0 ? -1 : 1) * (S.U - Math.abs(u)), y), L.back.v, L.back.y, L.back.rx, L.back.ry, [-1, 0, 0]); }
  if (L.grille !== 'none') { plain('#0c0d0e', .7); const w = Math.max(.12, F.u - F.rx - .06), y = (L.yb + S.H(d.L / 2)) / 2, h = (S.H(d.L / 2) - L.yb) * .3; M.sheet((a, b) => S.shell(a * w, y + b * h), [-1, 0, 1], [-1, 1], [1, 0, 0], { off: .01 }); }
}

function liveryOn(v, L, S, near, M, plain, base) { // sign writing along the flank, over belt line and cabin side alike
  const d = L.body, key = L.livery, van = L.cargo, bus = L.kind === 'bus'; let x0, x1, y0, y1;
  if (van && !L.ice) { x0 = L.xB - .16; x1 = -d.L / 2 + .3; const w = Math.min(x0 - x1, 3.4), h = w / 4; const m = (x0 + x1) / 2; x0 = m + w / 2; x1 = m - w / 2; const c = lerp(S.H(m), d.yRF, .34); y0 = c - h / 2; y1 = c + h / 2; }
  else if (bus) { const w = L.sub === 'coach' ? 4.4 : L.livery === 'school' ? 3.2 : 0; if (!w) return; const m = -d.L * .06, c = lerp(d.sill, S.H(m), L.livery === 'school' ? .72 : .6), h = Math.min(w / 4, (S.H(m) - d.sill) * .62); x0 = m + w / 2; x1 = m - w / 2; y0 = c - h / 2; y1 = c + h / 2; }
  else if (L.taxi) { x0 = L.door0 - .12; x1 = x0 - .8; const c = lerp(d.sill, S.H(x0), .32); y0 = c - .1; y1 = c + .1; }
  else if (L.ice) { x0 = L.xB - .1; x1 = x0 - 2.2; const c = lerp(d.sill, S.H(x0), .56); y0 = c - .27; y1 = c + .27; } else return;
  const at = s => (x, y) => { const h = S.H(x); if (y <= h) return S.shell(s * S.uAt(x), y); const q = clamp((d.xA - x) / (d.xA - d.xC)), t = clamp((y - h) / (S.yr(q) - h)), p = S.side(q, t, s); return [x, y, p[2]]; };
  M.bone = base; const uv = uvOf(key); M.set({ k: MAT.SIGN, col: '#ffffff', r: .35, ao: 1, dent: 0, wear: 0 });
  const doorK = L.taxi && L.ids; for (const s of [1, -1]) { if (doorK) M.bone = L.ids['doorF' + (s > 0 ? 'R' : 'L')] || 0; const X = near ? steps(0, 1, 10) : steps(0, 1, 3); M.sheet((t, y) => at(s)(s > 0 ? lerp(x1, x0, t) : lerp(x0, x1, t), y), X, steps(y0, y1, near ? 4 : 2), [0, 0, s], { off: .007, uv: [uv[0], uv[1], uv[2], uv[3]] }); }
  M.bone = base;
}

/* ------------------------------------------------------------------------------------------------ what is inside */
function inside(v, L, S, near, M, X) {
  const { plain, hasHood } = X, d = L.body, ox = L.ox || 0, big = d.W > 2.25, fl = L.floor, hl = d.L / 2, c = L.inside, w = d.W * .43, yB = S.H(d.xA), lit = MAT.INSIDE; M.bone = 0;
  plain('#1d1d1e', .95, lit, .6); const x1 = L.hasCab ? -hl + .06 : L.rear === 'bed' ? d.xC + .02 : -hl + .2; M.quad([x1, fl, -w], [d.xA + .1, fl, -w], [d.xA + .1, fl, w], [x1, fl, w], UP); M.quad([d.xA + .1, fl, -w], [d.xA + .1, fl, w], [d.xA + .1, yB - .03, w], [d.xA + .1, yB - .03, -w], [-1, 0, 0]);
  // dashboard
  const dx = d.xA - (big ? .34 : .12), dh = big ? .2 : .13; plain(c === '#2a2b2d' ? '#202123' : c, .8, lit, .8); M.box([dx + ox * 0, yB - dh - .01, 0], [big ? .26 : .2, dh, w - .02], near ? .05 : 0); const [wx, wy, wz] = L.wheelAt, X0 = wx - ox;
  if (near) { plain('#0c0d0e', .4, lit); M.box([dx - .13, yB - .015, wz], [.1, .05, .17], .03); M.set({ k: MAT.NEON, col: L.era === 's70' ? '#8fd08a' : L.era === 's30' ? '#8ac8ff' : '#e0903a', r: .4 }); M.box([dx - .232, yB - .02, wz], [.002, .018, .1]); if (L.era === 's10' || L.era === 's30') { plain('#0b0c0d', .2, lit); M.box([dx - .225, yB + .0, 0], [.008, .055, .1]); M.set({ k: MAT.NEON, col: '#24476a' }); M.box([dx - .234, yB + .0, 0], [.001, .045, .09]); } plain('#2a2c2e', .6, lit); M.box([dx - .2, yB - .15, 0], [.04, .09, .12], .02); M.cyl([X0 + .06, wy - .06, wz], [X0 + .26, wy - .2, wz], .022, .03, 6); }
  plain('#101112', .6, lit); { const n = near ? 16 : 7, R = big ? .23 : .185, a = big ? 1.1 : .42, base = M.n; const C = steps(0, Math.PI * 2, n); for (const t of C) for (const e of near ? [0, 1, 2, 3, 4] : [0, 1, 2]) { const f = e / (near ? 4 : 2) * Math.PI * 2, r = R + Math.cos(f) * .014, h = Math.sin(f) * .014, y = Math.cos(t) * r, z = Math.sin(t) * r, ca = Math.cos(a), sa = Math.sin(a); M.v(X0 + y * -sa * -1 * -1 + h * ca, wy + y * ca + h * sa, wz + z, Math.cos(f) * Math.cos(t) * -sa + Math.sin(f) * ca, Math.cos(f) * Math.cos(t) * ca + Math.sin(f) * sa, Math.cos(f) * Math.sin(t)); } const m = near ? 5 : 3; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const p = base + i * m + j; M.q(p, p + 1, p + m + 1, p + m); } if (near) { M.box([X0 + .012, wy - .012, wz], [.02, .05, .055], .015, { pitch: a }); M.box([X0 + .012, wy - .01, wz], [.008, .014, R * .95], 0, { pitch: a }); } }
  // seats
  const bus = L.kind === 'bus', sc = L.seatStyle, soft = near ? .05 : 0; let prev = null;
  for (const s of v.seats) {
    const x = s.x - ox, y = s.y, z = s.z, sw = bus ? .2 : L.bench && prev !== s.x ? w * .92 : big ? .25 : Math.min(.25, d.W * .135); if (L.bench && prev === s.x) { continue; } prev = s.x; const zz = L.bench ? 0 : z, col = bus ? ['#2f4f7a', '#7a2f3a', '#2f6b5a'][sc] : c, hb = big || bus ? .36 : .31;
    plain(col, .85, lit, .85); M.box([x + .08, y - .09, zz], [.24, .075, sw], soft); M.box([x - .19, y + hb - .1, zz], [.065, hb, sw * .96], soft, { pitch: .16 }); if (near) { if (!bus && !L.open && y + .78 < (d.yRF + .02)) M.box([x - .3, y + hb * 2 - .05, zz], [.045, .09, sw * .5], .035); if (sc === 1 && !bus) { plain('#e8e4d8', .85, lit); M.box([x - .115, y + hb - .08, zz], [.01, hb * .8, sw * .35], .008, { pitch: .16 }); } plain('#151617', .9, lit); M.box([x + .04, (y - .16 + fl) / 2, zz], [.18, Math.max(.02, (y - .16 - fl) / 2), sw * .6]); }
  }
  if (L.floor2) { plain('#8f979b', .7, lit, .7); const y = L.floor2 - .47; M.box([(x1 + d.xA) / 2 - .1, y, 0], [(d.xA - x1) / 2 - .15, .05, w], 0); }
  // under the bonnet, seen when it folds or flies off
  if (hasHood && !L.hasCab || L.hasCab && hasHood) { const ex = d.xF + .02, ey = d.sill + .28, eh = (S.H(d.xF) - d.sill) * .3; plain('#111213', .95, 0, .5); M.quad([d.xA + .06, d.sill + .1, -w], [hl - .22, d.chin + .1, -w * .8], [hl - .22, d.chin + .1, w * .8], [d.xA + .06, d.sill + .1, w], UP); if (L.rearEngine || L.era === 's30') { plain('#2a2422', .95); M.box([ex, ey + .02, 0], [.32, .13, w * .6], near ? .04 : 0); } else { plain('#3a3d40', .55, MAT.METAL, .7); M.box([ex, ey + .06, 0], [.27, eh, .2], near ? .03 : 0); if (near) { plain(['#a3201c', '#1f2022', '#8d959a', '#2457a6'][L.hot * 4 | 0], .4, 0, .8); M.box([ex, ey + .08 + eh, 0], [.23, .035, .13], .02); plain('#17181a', .7, 0, .7); M.box([ex - .1, ey + .05 + eh, w * .55], [.13, .1, .1], .02); M.box([hl - d.noseLen * .3 - .08, ey, 0], [.03, .2, w * .62]); plain('#d9dcdc', .5, 0, .7); M.cyl([ex + .18, ey + .1, -w * .62], [ex + .18, ey + .28, -w * .62], .075, .075, 8); plain('#2c2f31', .6); M.cyl([ex + .1, ey + .1 + eh, .05], [hl - d.noseLen * .3 - .1, ey + .15, w * .3], .03, .03, 6); } } }
  if (L.rear === 'deck' && !L.open) { plain('#1a1a1b', .95, lit, .6); const x = d.xC + .1; M.quad([x, S.H(x) - .03, -w * .9], [x - .35, S.H(x) - .03, -w * .9], [x - .35, S.H(x) - .03, w * .9], [x, S.H(x) - .03, w * .9], UP); if (near && L.hot > .55) { plain('#8a4a2b', .7); M.box([-hl + .42, d.sill + .3, .2], [.18, .14, .3], .04); plain('#17181a', .9); M.cyl([-hl + .5, d.sill + .2, -.25], [-hl + .5, d.sill + .3, -.25], .27, .27, 12); } }
}

/* ------------------------------------------------------------------------------------------------------- people */
/* The same people as everywhere (src/people/body.js), hung on the joints of figures.js. Kept: a rush hour has more seats than faces */
const DRESSED = new Map(), KEYS = ['to', 'he', 'uaR', 'faR', 'thR', 'shR', 'uaL', 'faL', 'thL', 'shL'], SIDE = [0, 0, 1], LONG = REACH(SEAT), FR = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const belt = g => ({ body: (s, { lay }) => lay(.99, .16, y => g * lerp(.075, -.105, clamp((.99 - y) / .83)) - .021, y => g * lerp(.075, -.105, clamp((.99 - y) / .83)) + .021, '#17191b', .012, .6) }); /* from the shoulder at the window to the buckle */
function dressed(who, O, bike, near, side) {
  const n = who % 90, key = `${n} ${near} ${side} ${bike ? O.top + O.trim : O.hat}`; let q = DRESSED.get(key); if (q) return q;
  const L = look(n * 7 + 3, bike ? { wear: 'jumper', top: O.top, leg: O.leg, skirt: false, hat: '', glove: O.trim, boot: true, shoe: '#121213', bulk: .010, cover: true } : { hat: O.hat ? 'cap' : '', hatk: O.hat || undefined, scarf: '', extra: near ? belt(side) : undefined }), A = figure(L, SEAT, near ? 1 : 3), B = near ? figure(L, SEAT, 2) : A;
  q = KEYS.map((k, i) => { const s = (near && i < 2 ? A : B)[k], N = s.normals, C = new Uint8Array(s.c.length); for (let e = 0; e < C.length; e++) C[e] = Math.sqrt(Math.min(1, s.c[e])) * 255; return { p: s.p, N, C, m: s.m, i: s.i }; }); if (DRESSED.size > 240) DRESSED.clear(); DRESSED.set(key, q); return q;
}
function put(M, s, F) { const [X, Y, Z, O] = F, { p, N, C, m, i } = s, base = M.n, c = M.c = [0, 0, 0], lx = 1 / Math.hypot(...X), ly = 1 / Math.hypot(...Y), lz = 1 / Math.hypot(...Z); for (let a = 0, n = p.length; a < n; a += 3) { const x = p[a], y = p[a + 1], z = p[a + 2], u = N[a] * lx, v = N[a + 1] * ly, w = N[a + 2] * lz; c[0] = C[a]; c[1] = C[a + 1]; c[2] = C[a + 2]; M.r = m[a / 3 * 2]; M.v(O[0] + x * X[0] + y * Y[0] + z * Z[0], O[1] + x * X[1] + y * Y[1] + z * Z[1], O[2] + x * X[2] + y * Y[2] + z * Z[2], u * X[0] + v * Y[0] + w * Z[0], u * X[1] + v * Y[1] + w * Z[1], u * X[2] + v * Y[2] + w * Z[2]); } for (let e = 0; e < i.length; e += 3) M.t(base + i[e], base + i[e + 1], base + i[e + 2]); }
function people(v, q, M) {
  const near = q === 2, bike = !!v.look.bike; let n = 0;
  for (const s of v.seats) {
    if (!s.who || n > 10) continue; const f = figure10(s), O = f.look, P = f.parts, b0 = PEOPLE + n++ * 10, ao = bike || v.look.open ? 1 : .85, D = dressed(s.who, O, bike, near, s.z < 0 ? -1 : 1); M.pane = 0;
    const set = (i, col, r = .85, k = MAT.INSIDE) => M.set({ bone: b0 + i, col, r, k: bike && k === MAT.INSIDE ? 0 : k, ao, dent: 0, wear: 0, buckle: 0 });
    const [T, H] = P, w = T.h[2], U = [T.b[0] - T.a[0], T.b[1] - T.a[1], T.b[2] - T.a[2]], l = Math.hypot(...U), at = (t, x = 0, z = 0) => [T.a[0] + U[0] * t + U[1] / l * x, T.a[1] + U[1] * t - U[0] / l * x, T.a[2] + z], pitch = Math.atan2(U[1], U[0]) - Math.PI / 2;
    // torso, from the hip joints to the shoulders
    set(0, '#888888'); const hip = at(-.06 * f.size / l), top = at(.40 * f.size / l); put(M, D[0], frame(top, hip, SIDE, SEAT.shoulder, f.size, FR).map((e, i) => i === 3 ? hip : e));
    if (near) { if (O.trim) { set(0, O.trim, .4); M.box(at(.62, .118 * f.size), [.012, .1, w * .55], .006, { pitch }); M.box(at(.6, -.122 * f.size), [.012, .12, w * .6], .006, { pitch }); } }
    // head: a helmet, or a face that looks where the road goes, however the back leans
    const c = H.c;
    if (O.helmet) { set(1, O.helmet, .12, 0); M.ball([c[0], c[1] + .02, c[2]], [.145, .15, .125], near ? 14 : 7); set(1, '#0b0e10', .04, 0); M.ball([c[0] + .043, c[1] + .028, c[2]], [.114, .072, .112], near ? 12 : 6); if (near) { set(1, O.trim, .15, 0); M.ball([c[0] + .03, c[1] - .07, c[2]], [.12, .05, .1], 10); } }
    else { set(1, '#888888'); const a = pitch * .25, e = f.size; put(M, D[1], [[Math.cos(a) * e, Math.sin(a) * e, 0], [-Math.sin(a) * e, Math.cos(a) * e, 0], [0, 0, e], [c[0], c[1] - .022 * e, c[2]]]); }
    for (let i = 2; i < 10; i++) { const p = P[i]; set(i, '#888888'); put(M, D[i], frame(p.a, p.b, SIDE, LONG[KEYS[i].slice(0, 2)], f.size, FR)); }
  }
  M.reset();
}

/* ------------------------------------------------------------------------------------------------------- wheels */
function wheel(M, w, i, L, q, at = null) { // modelled at the origin with the axle along z; at = fixed place on a load
  const near = q === 2, far = q === 0, r = w.r, s = w.z < 0 ? -1 : 1, h = w.w / 2, truck = L.rim === 'truck' || w.twin, asp = truck ? .6 : L.bike ? (L.rim === 'steel' ? .6 : .76) : L.aspect, R = r * asp, n = near ? 24 : far ? 8 : 12; if (near && q !== 2) return;
  const o = at || [0, 0, 0], bone = at ? M.bone : WHEELS + i; M.reset(); M.bone = bone; const Z = (x, y, z, nx, ny, nz) => M.v(o[0] + x, o[1] + y, o[2] + z * s, nx, ny, nz * s), lathe = (P, col, k, rr, m = n, ao = 1) => { M.set({ k, col, r: rr, ao }); const b = M.n; for (let a = 0; a <= m; a++) { const t = a / m * Math.PI * 2, c = Math.cos(t), e = Math.sin(t); for (const [z, rad, nz, nr] of P) Z(c * rad, e * rad, z, c * nr, e * nr, nz); } const p = P.length; for (let a = 0; a < m; a++) for (let j = 0; j < p - 1; j++) { const x = b + a * p + j; s > 0 ? M.q(x, x + 1, x + p + 1, x + p) : M.q(x, x + p, x + p + 1, x + 1); } };
  const tyre = '#151516';
  if (far) { lathe([[-h, r * .96, -.3, 1], [h, r * .96, .5, 1], [h, R * .95, 1, 0]], tyre, MAT.TYRE, .95); lathe([[h * .8, R, 1, 0], [h * .8, 0, 1, 0]], L.rimColor, MAT.METAL, .4, 8); return; }
  const wall = (z0, z1, out) => lathe(near ? [[z0, R * 1.0, -1, 0], [z0, lerp(R, r, .55), -1, .1], [z0 + (z1 - z0) * .1, r * .985, -.6, 1], [z0 + (z1 - z0) * .3, r, 0, 1], [z1 - (z1 - z0) * .3, r, 0, 1], [z1 - (z1 - z0) * .1, r * .985, .6, 1], [z1, lerp(R, r, .55), 1, .1], [z1 - .006, R * 1.0, 1, -.1]] : [[z0, R, -1, 0], [z0, r * .97, -.5, 1], [z1, r * .97, .5, 1], [z1, R, 1, 0]], tyre, MAT.TYRE, .93);
  if (w.twin) { wall(-h, -h * .08); wall(h * .08, h); } else wall(-h, h);
  // rim
  const f = h - .008, type = L.rim, col = L.rimColor, m = near ? n : 10, dish = truck ? (w.steer ? .02 : h * .62) : L.kind === 'coupe' ? .055 : .035; M.set({});
  if (type === 'wire') { lathe([[f, R, 1, 0], [f, R * .9, 1, 0], [f - .05, R * .88, 0, -1], [f - .1, R * .86, 0, -1]], CHROME, MAT.CHROME, .15, m); if (near) { M.set({ k: MAT.CHROME, col: CHROME, r: .2 }); for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, b = a + (k % 2 ? .25 : -.25); M.cyl([o[0] + Math.cos(a) * R * .87, o[1] + Math.sin(a) * R * .87, o[2] + (f - .06) * s], [o[0] + Math.cos(b) * .03, o[1] + Math.sin(b) * .03, o[2] + (f - .01 - (k % 2) * .06) * s], .004, .004, 3, { open: 1 }); } M.cyl([o[0], o[1], o[2] + (f - .09) * s], [o[0], o[1], o[2] + (f + .01) * s], .035, .03, 8); } else lathe([[f - .06, R * .86, 1, 0], [f - .02, .02, 1, 0]], '#4d5255', MAT.METAL, .4, m); if (!L.bike) lathe([[f - .11, R * .9, 1, 0], [f - .11, 0, 1, 0]], '#141516', 0, .9, 8, .4); return; }
  if (truck) { lathe([[f, R, 1, 0], [f - .01, R * .93, .3, -1], [f - dish, R * .84, .4, -1], [f - dish - .005, R * .55, 1, 0], [f - dish + (w.steer ? .05 : .0), R * .42, .5, .8], [f - dish + (w.steer ? .1 : .06), R * .34, 1, 0], [f - dish + (w.steer ? .1 : .06), 0, 1, 0]], col, MAT.METAL, .38, m); if (near) { M.set({ k: 0, col: '#17181a', r: .8, ao: .5 }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const x = Math.cos(a) * R * .7, y = Math.sin(a) * R * .7, z = f - dish + .004, e = R * .085, b = M.n; for (let j = 0; j < 7; j++) Z(x + Math.cos(j) * e, y + Math.sin(j) * e, z, 0, 0, 1); for (let j = 1; j < 6; j++) s > 0 ? M.t(b, b + j, b + j + 1) : M.t(b, b + j + 1, b + j); } M.set({ k: MAT.CHROME, col: CHROME, r: .2, ao: 1 }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .39, z = f - dish; M.cyl([o[0] + Math.cos(a) * R * .48, o[1] + Math.sin(a) * R * .48, o[2] + z * s], [o[0] + Math.cos(a) * R * .48, o[1] + Math.sin(a) * R * .48, o[2] + (z + .025) * s], .014, .012, 5); } } return; }
  if (type === 'steel' || type === 'cap') { const c = type === 'cap' ? CHROME : L.hot < .4 ? '#1d1f21' : '#b9bfc3'; lathe([[f, R, 1, 0], [f - .01, R * .9, .3, -1], [f - .03, R * .8, .3, -1], [f - .012, R * .6, 1, .3], [f - .035, R * .36, 1, 0], [f - .035, 0, 1, 0]], type === 'cap' ? L.paint : c, type === 'cap' ? MAT.PAINT : MAT.METAL, .35, m); if (near) { M.set({ k: 0, col: '#0c0d0e', r: .9, ao: .5 }); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, e = R * .055, x = Math.cos(a) * R * .72, y = Math.sin(a) * R * .72, b = M.n; for (let j = 0; j < 6; j++) Z(x + Math.cos(j * 1.05) * e, y + Math.sin(j * 1.05) * e, f - .016, 0, 0, 1); for (let j = 1; j < 5; j++) s > 0 ? M.t(b, b + j, b + j + 1) : M.t(b, b + j + 1, b + j); } } lathe([[f - .012, R * (type === 'cap' ? .62 : .3), .5, 1], [f + .012, R * (type === 'cap' ? .5 : .22), 1, .5], [f + .02, 0, 1, 0]], type === 'cap' ? CHROME : c, type === 'cap' ? MAT.CHROME : MAT.METAL, .18, near ? 14 : 8); return; }
  if (type === 'aero' || type === 'turbine') { lathe([[f, R, 1, 0], [f - .008, R * .92, .4, -.6], [f - .004, R * .88, 1, 0], [f + .008, 0, 1, 0]], type === 'aero' ? '#c9ccd0' : '#3a3d40', MAT.METAL, .32, m); if (near) { M.set({ k: 0, col: type === 'aero' ? '#1a1b1d' : '#c9ccd0', r: .4 }); const N = type === 'aero' ? 5 : 14; for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, tw = type === 'aero' ? .22 : .35, wd = type === 'aero' ? .13 : .07, P = [[.82, a - wd], [.82, a + wd], [.36, a + tw + wd * .6], [.36, a + tw - wd * .6]].map(([k2, t]) => [Math.cos(t) * R * k2, Math.sin(t) * R * k2]), z = f + .009, b = M.n; for (const [x, y] of P) Z(x, y, z - .006, 0, 0, 1); s > 0 ? M.q(b, b + 1, b + 2, b + 3) : M.q(b, b + 3, b + 2, b + 1); } } return; }
  // spoked alloys: rim lip, dark barrel, spokes, hub
  lathe([[f, R, 1, 0], [f - .004, R * .94, 1, -.3], [f - .05, R * .9, 0, -1], [f - .11, R * .88, 0, -1]], col, MAT.METAL, .25, m); lathe([[f - .1, R * .9, 1, 0], [f - .1, 0, 1, 0]], '#121314', 0, .9, near ? 12 : 8, .4);
  const N = { spoke4: 4, spoke5: 5, spoke7: 7, spoke10: 10, twin5: 10, mesh: 16, dish: 5 }[type] || 5, wd = { spoke4: .3, spoke5: .2, spoke7: .13, spoke10: .075, twin5: .07, mesh: .045, dish: .34 }[type] || .2, dp = type === 'dish' ? .07 : dish;
  M.set({ k: MAT.METAL, col, r: .25 }); for (let k = 0; k < N; k++) { const a = type === 'twin5' ? (k >> 1) * Math.PI * .4 + (k % 2 ? .16 : -.16) : k / N * Math.PI * 2, lean = type === 'mesh' ? (k % 2 ? .28 : -.28) : 0, c = Math.cos, e = Math.sin, r0 = R * .16, r1 = R * .93, w0 = wd * .75 * R, w1 = wd * R * .55, P = (rad, off, t, z) => [c(t) * rad - e(t) * off, e(t) * rad + c(t) * off, z], z0 = f - dp + .012, z1 = f - .012, Q = [P(r0, -w0 * .6, a, z0), P(r0, w0 * .6, a, z0), P(r1, w1, a + lean, z1), P(r1, -w1, a + lean, z1)], b = M.n; for (const p of Q) Z(...p, 0, 0, 1); s > 0 ? M.q(b, b + 3, b + 2, b + 1) : M.q(b, b + 1, b + 2, b + 3); if (near) for (const [i0, i1, g] of [[0, 3, -1], [1, 2, 1]]) { const b2 = M.n, nx = -e(a) * g, ny = c(a) * g; Z(...Q[i0], nx, ny, .2); Z(...Q[i1], nx, ny, .2); Z(Q[i1][0], Q[i1][1], Q[i1][2] - .035, nx, ny, 0); Z(Q[i0][0], Q[i0][1], Q[i0][2] - .035, nx, ny, 0); (g > 0) === (s > 0) ? M.q(b2, b2 + 1, b2 + 2, b2 + 3) : M.q(b2, b2 + 3, b2 + 2, b2 + 1); } }
  lathe([[f - dp - .01, R * .24, .2, 1], [f - dp + .018, R * .2, .8, .6], [f - dp + .022, 0, 1, 0]], col, MAT.METAL, .25, near ? 12 : 6); if (near && !L.bike) { M.set({ k: MAT.METAL, col: '#5a5f63', r: .4, ao: .6 }); lathe([[f - .095, R * .66, 1, 0], [f - .095, R * .3, 1, 0]], '#6b7075', MAT.METAL, .35, 12, .6); }
}

/* --------------------------------------------------------------------------------------- pieces from kit.js */
function pieces(v, L, q, M, G) {
  const near = q === 2;
  for (const p of L) {
    if (p.d > q) continue; M.reset(); M.set({ bone: p.p, col: p.col, r: p.r, k: p.k, dent: p.k === MAT.PAINT ? .2 * (v.look.dents || 0) : 0, wear: p.k === MAT.PAINT ? v.look.rust || 0 : 0 }); M.still = p.s === 'sign' || p.s === 'box' && Math.max(...p.h) > .7 ? 1 : 0; /* large plain sheets have too few corners to ripple; they crease by shading */ const n = m => (near ? m : q ? Math.max(5, Math.ceil(m * .55)) : Math.max(4, Math.ceil(m * .35)));
    switch (p.s) {
      case 'box': M.box(p.c, p.h, near && p.b >= .008 ? p.b : p.b > .1 ? p.b : 0, p); break;
      case 'cyl': M.cyl(p.a, p.b, p.r0, p.r1, n(p.n), p); break;
      case 'ball': M.ball(p.c, p.h, n(p.n * 1.2), p); break;
      case 'ring': M.ring(p.c, p.R, p.q, p.ax, n(p.n || 18), near ? 10 : 5); break;
      case 'hex': M.hex(p.q); break;
      case 'tank': { const m = n(p.n || 18), [a, b, c] = p.h, D = near ? [[-1, 0], [-1, .55], [-.985, .85], [-.955, 1], [.955, 1], [.985, .85], [1, .55], [1, 0]] : [[-1, 0], [-.985, .8], [-.95, 1], [.95, 1], [.985, .8], [1, 0]]; M.sheet((t, j) => { const i = Math.min(D.length - 1, Math.max(0, Math.floor(j))), f = j - i, e = D[Math.min(D.length - 1, i + 1)], x = lerp(D[i][0], e[0], f), r = lerp(D[i][1], e[1], f); return [p.c[0] + x * a, p.c[1] + Math.cos(t) * r * b, p.c[2] + Math.sin(t) * r * c]; }, steps(0, Math.PI * 2, m), D.map((_, i) => i), [0, 0, 0], { flat: 0, n: (k, i, j) => { const t = i / m * Math.PI * 2, e = D[j][0], s = Math.abs(e) > .97 ? Math.sign(e) * (1.2 - D[j][1]) * 2 : 0; k[0] = s; k[1] = Math.cos(t); k[2] = Math.sin(t); } }); break; }
      case 'tube': { const m = n(p.n), z = p.b[2], [x, y] = p.a; M.cyl(p.a, p.b, p.r0, p.r0, m, { open: 1 }); const w = steps(0, Math.PI * 2, m); M.sheet((t, k) => [x + Math.cos(t) * p.r1, y + Math.sin(t) * p.r1, lerp(-z, z, k)], w, [0, 1], [0, 0, 0], { flat: 1, n: (N, i) => { const t = w[i]; N[0] = -Math.cos(t); N[1] = -Math.sin(t); N[2] = 0; } }); for (const s of [1, -1]) for (const [a, b] of near ? [[1, .8], [.8, .62], [.62, .42]] : [[1, .42]]) M.sheet((t, k) => { const r = p.r0 * lerp(a, b, k); return [x + Math.cos(t) * r, y + Math.sin(t) * r, s * (z - (near && k > .5 ? .008 : 0))]; }, w, [0, 1], [0, 0, s], { flat: 1 }); break; }
      case 'sign': { const f = p.f, X = p.w / 2, Y = p.y / 2, A = f === '+z' ? [[-X, 0], [X, 0]] : f === '-z' ? [[X, 0], [-X, 0]] : f === '+x' ? [[0, X], [0, -X]] : [[0, -X], [0, X]], N = f === '+z' ? [0, 0, 1] : f === '-z' ? [0, 0, -1] : f === '+x' ? [1, 0, 0] : [-1, 0, 0], u = uvOf(p.key).slice(); if (p.u) { const w = u[2] - u[0], [a, b] = f === '-z' ? [1 - p.u[1], 1 - p.u[0]] : p.u, o = u[0]; u[0] = o + w * a; u[2] = o + w * b; } const m = near && p.w > 1.5 ? 6 : 1; for (let i = 0; i < m; i++) { const a = i / m, b = (i + 1) / m, P = (t, y) => [p.c[0] + lerp(A[0][0], A[1][0], t), p.c[1] + y, p.c[2] + lerp(A[0][1], A[1][1], t)]; M.quad(P(a, -Y), P(b, -Y), P(b, Y), P(a, Y), N, [lerp(u[0], u[2], a), u[1], lerp(u[0], u[2], b), u[3]]); } break; }
      case 'pane': { const c = p.c, a = p.u, b = p.v, sg = near ? 3 : 1, m = q ? G : M; m.set({ bone: p.p, pane: q ? p.i : 0, k: MAT.GLASS, col: '#0e1518', r: .05, wear: .2, ao: 1 }); let N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; if (N[2] * p.n < 0 && Math.abs(N[2]) > 1e-4) N = N.map(e => -e); m.sheet((s, t) => [0, 1, 2].map(k => c[k] + a[k] * s + b[k] * t), steps(-1, 1, sg), steps(-1, 1, sg), N, { uv: [0, 0, 1, 1], flat: 1 }); m.pane = 0; m.wear = 0; m.bone = 0; break; }
      case 'heap': { const [a, b, c] = p.h; M.sheet((x, z) => [p.c[0] + x * a, p.c[1] + b * (1 - .28 * x * x - .22 * z * z - .1 + .16 * noise(x * 5 + 3, z * 3, 1)), p.c[2] + z * c], steps(-1, 1, near ? 14 : 6), steps(-1, 1, near ? 8 : 4), UP, { flat: 1 }); break; }
      case 'hull': boat(M, p, near); break;
      case 'pod': pod(M, p, near, q); break;
      case 'guard': { const c = p.c, m = near ? 10 : 5; M.sheet((t, z) => [c[0] + Math.cos(t) * p.R * (1 - .1 * z * z), c[1] + Math.sin(t) * p.R * (1 - .1 * z * z), z * p.w], steps(p.a0, p.a1, m), [-1, 0, 1], [0, 1, 0], { flat: 1 }); break; }
      case 'car': { const o = M.o.slice(), t = M.turn, B = p.p, V = { look: p.look, seats: [], wheels: [], panes: [] }; M.o = [p.x, p.y, p.z]; M.turn = p.turn; M.bone = B; const lk = p.look; bodywork(V, lk, q === 2 ? 1 : 0, M, M, 0, true); M.bone = B; for (const w of lk.wheels) { M.bone = B; wheel(M, w, 0, lk, q === 2 ? 1 : 0, [w.x, w.r, w.z]); } M.o = o; M.turn = t; break; }
    }
  }
  M.reset(); M.bone = 0;
}

function boat(M, p, near) {
  const [a, b, w] = p.h, [x0, y0, z0] = p.c, X = steps(1, -1, near ? 14 : 6), beam = x => w * (x > .1 ? Math.sqrt(Math.max(0, 1 - ((x - .1) / .9) ** 2)) : 1 - .08 * (x - .1) ** 2), sheer = x => .28 + .3 * Math.max(0, x) ** 2, keel = x => -.62 + (x > .35 ? 1.0 * ((x - .35) / .65) ** 2 : 0);
  for (const s of [1, -1]) { M.sheet((x, t) => { const k = Math.min(keel(x), sheer(x) - .02), z = beam(x) * [0, .62, .9, 1][Math.round(t * 3)], y = lerp(k, sheer(x), [0, .28, .55, 1][Math.round(t * 3)]); return [x0 + x * a, y0 + y * b * 1.6, z0 + s * z]; }, X, [0, 1 / 3, 2 / 3, 1], [0, -.4, s], { flat: 1 }); }
  M.set({ col: p.col2, k: 0, r: .3 }); M.sheet((x, z) => [x0 + x * a * .985, y0 + (sheer(x) - (x < .28 && Math.abs(z) < .75 ? .3 : .0)) * b * 1.6, z0 + z * beam(x) * .985], X, [-1, -.78, -.72, .72, .78, 1], UP, { flat: 1 }); M.quad([x0 - a, y0 - .6 * b, -w * .5], [x0 - a, y0 - .6 * b, w * .5], [x0 - a, y0 + .28 * b * 1.6, w * .9], [x0 - a, y0 + .28 * b * 1.6, -w * .9], [-1, 0, 0]);
  M.set({ k: MAT.CHROME, col: CHROME, r: .15 }); if (near) for (const s of [1, -1]) M.cyl([x0 + a * .35, y0 + sheer(.35) * b * 1.6 + .16, s * beam(.35) * .9], [x0 + a * .92, y0 + sheer(.92) * b * 1.6 + .2, s * beam(.92) * .6], .012, .012, 5);
}

function pod(M, p, near, q) { // caravan shell with a rounded or teardrop outline, in a front and a rear half
  const { x0, x1, y0, y1, w } = p, H = y1 - y0, L = x1 - x0, n = near ? 14 : q ? 7 : 4, r = p.tear ? 0 : .22, topAt = x => { const t = (x - x0) / L; if (p.tear) return y0 + H * (t > .62 ? Math.sqrt(Math.max(0, 1 - ((t - .62) / .38) ** 2 * .92)) : Math.sqrt(Math.max(.02, 1 - ((.62 - t) / .62) ** 2.2))); const e = Math.min(x - x0, x1 - x), k = Math.min(1, e / (r * 2.4)); return y0 + H * (.62 + .38 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2))); };
  const mid = (x0 + x1) / 2, u = i => (1 - Math.cos(i * Math.PI / 2)); for (const [a, b, bone] of [[x1, mid, p.p], [x0, mid, p.p2]]) {
    const X = steps(0, 1, n).map(i => lerp(a, b, u(i))), out = Math.sign(a - b); M.set({ bone, k: MAT.PAINT, r: p.r }); const T = near ? [0, .32, .4, .7, 1] : [0, .36, 1];
    for (const s of [1, -1]) { M.set({ col: p.col }); M.sheet((x, t) => [x, lerp(y0, topAt(x), t), s * (w - (t > .95 ? .03 : 0))], X, T, [0, 0, s], { flat: 1 }); M.set({ col: p.band }); M.sheet((x, t) => [x, lerp(y0, y1, .3 + t * .07), s * (w + .004)], [lerp(a, b, .02), b], [0, 1], [0, 0, s], { flat: 1 }); }
    M.set({ col: p.col }); M.sheet((x, z) => [x, topAt(x) + .015 * (1 - z * z), z * (w - .03)], X, near ? steps(-1, 1, 4) : [-1, 0, 1], [out * .4, 1, 0], {}); M.quad([a, y0, -w], [a, y0, w], [a, topAt(a), w - .03], [a, topAt(a), -w + .03], [out, 0, 0]); if (q) { M.set({ col: '#1a2429', k: 0, r: .06 }); if (!p.tear) M.quad([a + out * .006, y0 + H * .4, -w * .7], [a + out * .006, y0 + H * .4, w * .7], [a + out * .006, y0 + H * .6, w * .7], [a + out * .006, y0 + H * .6, -w * .7], [out, 0, 0]); } M.set({ k: MAT.PAINT, r: p.r });
  }
  M.set({ bone: 0, col: '#6a5138', k: MAT.WOOD, r: .8 }); M.quad([x0 + .03, y0 + .02, -w + .03], [x1 - .03, y0 + .02, -w + .03], [x1 - .03, y0 + .02, w - .03], [x0 + .03, y0 + .02, w - .03], UP);
}

/* light halos: one card per lamp, turned to the eye in the shader; uv = corner, wear = kind */
function halos(v, q, G) {
  const N = { head: MAT.HEAD, tail: MAT.TAIL, indL: MAT.INDL, indR: MAT.INDR, rev: MAT.REV, beacon: MAT.BEACON }, C = { head: '#fff1d6', tail: '#ff1a0a', indL: '#ff8a14', indR: '#ff8a14', rev: '#f4f6f4', beacon: '#ff9414' };
  for (const l of v.lamps) { if (!q && l.kind !== 'head' && l.kind !== 'tail') continue; G.reset(); G.set({ k: N[l.kind] + 32, col: C[l.kind], r: { head: .42, tail: .26, beacon: .4 }[l.kind] || .22 }); const i = G.n; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) G.v(...l.c, l.dir, 0, 0, a, b); G.q(i, i + 1, i + 2, i + 3); }
  const H = v.lamps.filter(l => l.kind === 'head'); if (H.length) { G.reset(); G.set({ k: 52, col: '#ffe9c4' }); const i = G.n, c = H[0].c; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) G.v(c[0], c[1], 0, 1, 0, 0, a, b); G.q(i, i + 1, i + 2, i + 3); }
  G.reset();
}
