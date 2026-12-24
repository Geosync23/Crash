/* The bullet train as one sees it: paint, saloons, bistro, cab, people, fairings and roof gear.
     LOOK = { sheets(W) -> { cab, std, bar, first }, cargo(J, at, rr), hold(J, c), windows(J), bogie() }   used by main.js, load.js, bogies.js
   Everything that is bolted on or lies about is an item of furniture in metres: x forward, y up, z to the right. */
import * as THREE from 'three';
import { sheet, rough, GLASS, VOID } from './car-paint.js';
import { SPEC, LAY, PROF, nose } from './fleet-bullet.js';
import { light, type, holder, panes, shape, ends, STAND, bent, ring, sideOf, box, cyl, pad, pill, glow, col, COL as C } from './look-kit.js';

const F = LAY.floor, pearl = '#eceeec', night = '#0f1a26', violet = '#2b2a63', deep = '#1d1c47', coral = '#ff5b3a', grey = '#8f979b', bone = '#e4dfd2';
const NAME = 'PREMATURE EXPRESS', R = Math.random;

/* ---- windows: middle and half width ---- */
const row = (a, b, n, w) => Array.from({ length: n }, (_, i) => [a + (b - a) * i / (n - 1), w]);
export const PANES = {
  std: row(8.73, -8.73, 10, .62), first: row(8.4, -8.4, 8, .78), cab: row(2.3, -8.73, 7, .62),
  bar: [...row(8.73, 4.85, 3, .62), [1.8, 1.35], [-1.9, 1.35], ...row(-4.85, -8.73, 3, .62)],
};
const Y0 = 2.06, Y1 = 2.76;

/* ---- paint ---- */
const ART = {
  std: { car: '2', plate: 'HI 9-02', word: 'Early, and sorry.' },
  bar: { car: 'Bistro', plate: 'HI 9-03', word: 'The soup leaves before you do.' },
  first: { car: '1', plate: 'HI 9-04', word: 'Same delay, wider seats.' },
  cab: { car: '2', plate: 'HI 9-01', word: 'Do not lean out. It has been tried.' },
};
function paint(kind, k) {
  const { x0, x1, rect, pill: hole, frame, text, side, all, at, dirt, both, X, Y } = k, cab = kind === 'cab', art = ART[kind];
  const shine = rough(.17, .05), dull = rough(.45, .15);
  rect(x0, x1, 0, all, pearl, shine);
  /* the long extrusions of the roof: fine lines along the car, not across it */
  for (const p of [.26, .52, .78, 1.04]) for (const q of [p, all - p]) rect(x0, cab ? 5.6 : x1, q - .006, q + .006, 'rgba(20,24,40,.22)', rough(.3, .1, .42));
  if (!cab) for (const x of [-6.2, 6.2]) for (const s of [0, 1]) rect(x - 1.7, x + 1.7, s ? all - .62 : 0, s ? all : .62, '#d3d7d6', rough(.4, .2, .54));
  side((y, s) => {
    const end = cab ? 4.4 : x1;
    /* window band, and on the driving car its long sweep up into the windscreen */
    const band = cab ? [[x0, 2.88], [end, 2.88], [6.0, 2.9, 7.4, 3.36], [9.4, 3.42], [8.4, 2.98, 7.2, 2.62], [6.0, 2.1, end, 1.96], [x0, 1.96]] : [[x0, 2.88], [x1, 2.88], [x1, 1.96], [x0, 1.96]];
    shape(k, y, band, night, rough(.10, .12));
    /* violet below, a coral line above it; both rise over the nose */
    const low = cab ? [[x0, 1.42], [6.4, 1.42], [10.2, 1.46, 13.3, 2.44], [13.3, .9], [x0, .9]] : [[x0, 1.42], [x1, 1.42], [x1, .9], [x0, .9]];
    shape(k, y, low, violet, shine);
    const ln = cab ? [[x0, 1.50], [6.2, 1.50], [10.2, 1.60, 13.3, 2.78], [13.3, 2.44], [10.2, 1.46, 6.4, 1.42], [x0, 1.42]] : [[x0, 1.50], [x1, 1.50], [x1, 1.42], [x0, 1.42]];
    shape(k, y, ln, coral, shine);
    /* welds between the extrusions */
    for (const h of [3.28, 1.84, 1.62, 1.22]) rect(x0, cab ? 8.5 : x1, y(h) - .004, y(h) + .004, 'rgba(16,20,40,.26)', rough(.25, .1, .43));
    for (const [x, w] of PANES[kind]) {
      hole(x - w - .035, x + w + .035, y(Y1 + .035), y(Y0 - .035), .19, '#05080b', rough(.45, .2, .38));
      hole(x - w, x + w, y(Y1), y(Y0), .16, '#1c2a30', GLASS);
    }
    /* doors: sill, frame, opening, a button, a number */
    for (const d of cab ? [LAY.cabDoor, -LAY.door] : [LAY.door, -LAY.door]) {
      const w = LAY.doorW / 2;
      hole(d - w - .07, d + w + .07, y(3.16), y(1.04), .12, '#b9bfc0', rough(.3, .7, .6));
      hole(d - w, d + w, y(3.10), y(1.06), .10, '#101314', VOID);
      hole(d + (d > 0 ? -1 : 1) * (w + .16) - .05, d + (d > 0 ? -1 : 1) * (w + .16) + .05, y(2.02), y(1.88), .03, coral, rough(.25));
    }
    if (cab) { /* side window of the cab, a small crew door, lamps on the shoulders of the nose */
      shape(k, y, [[5.45, 2.78], [6.55, 2.92], [6.9, 2.8, 6.3, 2.42], [5.45, 2.24]], '#1c2a30', GLASS);
      frame(5.15, 5.33, y(2.9), y(1.2), .04, .012, 'rgba(255,255,255,.12)', rough(.3, .1, .4));
      shape(k, y, [[9.55, 3.02], [10.6, 3.14, 11.65, 3.04], [10.8, 2.78, 9.55, 2.86]], '#0a0d10', rough(.10, .3));
      shape(k, y, [[9.85, 2.99], [10.6, 3.07, 11.3, 3.02], [10.7, 2.90, 9.85, 2.92]], '#f6f9ff', rough(.12, .1));
      shape(k, y, [[9.75, 2.86], [10.5, 2.84], [10.5, 2.80], [9.75, 2.82]], '#c31c12', rough(.12, .1));
      rect(12.35, 12.37, y(3.6), y(.9), 'rgba(10,12,30,.5)', rough(.4, .1, .3));
    }
    text(NAME, cab ? -3.1 : 0, 1.70, s, .19, violet); text(art.plate, cab ? 5.6 : 7.6, 1.24, s, .16, pearl);
    text(art.word, cab ? 1.4 : -6.9, 1.22, s, .10, '#c9c8e8', '600');
    text(art.car, (cab ? -1 : 1) * (LAY.door - .95), 2.45, s, kind === 'bar' ? .20 : .44, coral);
    text('No step', cab ? 7.6 : -3.3, 1.08, s, .055, '#a9a8cf', '600');
  });
  if (cab) for (const s of [1, -1]) { /* windscreen: round the ridge, painted from both edges of the sheet */
    const y = p => s > 0 ? p : all - p;
    shape(k, y, [[6.75, 0], [6.75, .62], [7.0, 1.25, 7.9, 1.36], [9.1, 1.24], [9.9, 1.05, 9.95, 0]], night, rough(.11, .12));
    shape(k, y, [[7.0, .03], [7.0, .52], [7.15, 1.02, 7.9, 1.10], [8.8, 1.0], [9.35, .8, 9.4, .03]], '#1c2a30', GLASS);
    /* the emblem on the bonnet */
    both((c, r) => { if (r) return; c.fillStyle = coral; c.beginPath(); c.ellipse(X(10.9), Y(s > 0 ? 0 : all), 26 * k.W / 2048, 13 * k.W / 2048, 0, 0, 6.3); c.fill(); });
  }
  void at; dirt(240);
  ends(k, 1, ({ f, rr }) => { f(pearl, shine); rr(-1.6, .8, 3.2, 3.3, 0); f(violet, shine); rr(-1.6, .4, 3.2, .52, 0); f('rgba(10,12,30,.6)', rough(.4, .1, .3)); rr(-.3, .84, .6, .012, 0); });
  ends(k, 2, ({ f, rr }) => { f('#5f6670', rough(.5, .3)); rr(-1.7, .7, 3.4, 3.4, 0); f('#444b55', rough(.5, .3, .35)); for (let x = -1.3; x < 1.4; x += .24) rr(x, 1, .02, 2.8, 0); f('#101314', VOID); rr(-.48, 1.06, .96, 2.04, .09); });
  ends(k, 3, ({ f, rr, say }) => { f('#d9d6cd', rough(.5)); rr(-1.7, .7, 3.4, 3.4, 0); f('#3b3a70', rough(.42)); rr(-.42, 1.04, .84, 2.02, .05); f('#1c2a30', GLASS); rr(-.2, 2.2, .4, .5, .08); say('Driver. Knock early.', 0, 1.95, .055, '#fff', '700'); f('#c9cccb', rough(.25, .9)); rr(.28, 1.8, .05, .24, .02); f('#1c2a30', GLASS); rr(-1.15, 2.1, .52, .66, .12); rr(.63, 2.1, .52, .66, .12); });
  ends(k, 4, ({ f, rr }) => { f('#d9d6cd', rough(.5)); rr(-1.7, .7, 3.4, 3.4, 0); f('#aeb5b8', rough(.3, .8)); rr(-.54, 1.0, 1.08, 2.12, .05); f('#1c2a30', VOID); rr(-.47, 1.04, .94, 2.02, .05); f('#1c2a30', GLASS); rr(-1.22, 1.75, .56, 1.15, .1); rr(.66, 1.75, .56, 1.15, .1); });
}

/* the bent side of the body: how far out it is at a height */
const zAt = sideOf(PROF);
const curved = (w, y0, y1, cy, z0, th, tint, hole, z = zAt, r, m) => bent(PROF, w, y0, y1, cy, z0, th, tint, hole, z, r, m), hoop = (d, out, inn, c) => ring(PROF, d, out, inn, c);

/* ---- furniture ---- */
const low = y => y < 1.42 ? violet : y < 1.50 ? coral : y > 1.96 && y < 2.88 ? night : pearl, cloth = '#4b4a78', cloth2 = '#6a5a72', hide = '#b98a5c';
const pair = (c, trim) => [-.24, .24].flatMap(z => [
  pad(.03, -.08, z, .47, .13, .45, c, .04, .85), pad(-.26, .30, z, .12, .74, .44, c, .045, .85, .06), pad(-.225, .60, z, .07, .17, .30, trim, .025, .8),
  pad(-.24, .36, z + .19, .13, .42, .05, c, .02, .85), pad(-.24, .36, z - .19, .13, .42, .05, c, .02, .85)]).concat([
  pad(-.335, .22, 0, .045, .90, .92, '#dfe0dc', .02, .35), box(-.375, .20, .24, .02, .24, .38, '#b9bdbd', .4), box(-.375, .20, -.24, .02, .24, .38, '#b9bdbd', .4),
  pad(.02, .10, 0, .40, .06, .05, '#23262b', .02, .5), pad(.02, .10, .485, .40, .06, .045, '#23262b', .02, .5), pad(.02, .10, -.485, .40, .06, .045, '#23262b', .02, .5),
  box(0, -.28, 0, .30, .28, .10, '#6d7478', .4, .7), box(0, -.17, 0, .42, .05, .9, '#6d7478', .4, .7)]);
const throne = [pad(.05, -.07, 0, .54, .15, .52, hide, .05, .55), pad(-.27, .32, 0, .14, .80, .52, hide, .06, .55, .05), pad(-.20, .62, 0, .09, .20, .36, bone, .03, .7),
  pad(-.23, .40, .25, .20, .56, .06, '#a5784d', .025, .55), pad(-.23, .40, -.25, .20, .56, .06, '#a5784d', .025, .55), pad(.03, .11, .30, .50, .09, .09, '#5a3823', .03, .35), pad(.03, .11, -.30, .50, .09, .09, '#5a3823', .03, .35),
  pad(-.36, .22, 0, .05, .96, .60, '#e8e5dc', .02, .35), pad(.40, -.12, 0, .30, .05, .42, hide, .02, .55), box(0, -.28, 0, .30, .28, .30, '#6d7478', .4, .7), glow(-.33, .72, .31, .03, .05, .03, '#ffd9a0', 2.5)];
const slats = (x, y, z, l, n, c) => Array.from({ length: n }, (_, i) => box(x, y, z + (i - (n - 1) / 2) * .075, l, .022, .03, c, .3, .8));
const L0 = LAY.doorW;
type('uSeat', [.36, .46, .51], pair(cloth, bone)); type('uSeat2', [.36, .46, .51], pair(cloth2, coral)); type('uThrone', [.4, .5, .35], throne);
type('uLeaf', [L0 / 2, 1.0, .06], [...curved(L0 - .02, 1.08, 3.08, 2.08, 1.47, .05, low, [.26, 2.06, 2.80], zAt, .2), box(0, -.93, -.07, .8, .05, .03, C.yellow, .5), pill(-.36, 0, -.08, .018, .42, C.steel, 0, 0, .3)]);
type('uRack', [1.16, .10, .24], [...slats(0, 0, 0, 2.32, 5, '#c5cacb'), pad(0, .03, .22, 2.32, .10, .02, '#e8e5dc', .008, .4), glow(0, -.022, -.17, 2.1, .012, .04, '#ffe9c9', 2.6), ...[-1, 0, 1].map(x => box(x, .02, .03, .03, .10, .46, '#8d9698', .4, .7))]);
type('uShelf', [.42, 1.0, .40], [...[-.40, .40].flatMap(x => [-.36, .36].map(z => cyl(x, 0, z, .018, .018, 2.0, C.steel, 7, 'y', .3, .8))), ...[-.85, -.15, .52].map(y => box(0, y, 0, .82, .03, .76, '#aeb5b8', .4, .6))]);
type('uTrunk', [.36, .24, .17], [pad(0, 0, 0, .70, .46, .32, '#5e7a4a', .05, .45), box(-.2, 0, 0, .03, .47, .33, '#3f5432', .5), box(.2, 0, 0, .03, .47, .33, '#3f5432', .5), box(0, .25, 0, .22, .03, .04, '#1b1d1e', .6)]);
type('uCase', [.17, .33, .12], [pad(0, 0, 0, .34, .60, .22, coral, .05, .3), ...[-.1, 0, .1].map(x => box(x, 0, 0, .015, .56, .235, '#d8472a', .3)), box(0, .38, -.06, .20, .02, .02, C.steel, .3, .8), box(.09, .34, -.06, .015, .09, .015, C.steel, .3, .8), box(-.09, .34, -.06, .015, .09, .015, C.steel, .3, .8)]);
type('uTable', [.36, .36, .46], [pad(0, .30, 0, .70, .04, .90, '#e8e5dc', .015, .35), box(0, -.02, -.30, .08, .62, .08, '#8d9698', .4, .7), box(0, .275, 0, .72, .02, .92, '#8d9698', .4, .6)]);
type('uPanto', [1.0, .42, .85], [...[[-.55, .55], [-.55, -.55], [.55, .55], [.55, -.55]].flatMap(([x, z]) => [-.32, -.24, -.16].map(y => cyl(x, y - .06, z, .085, .095, .035, '#7a3b2c', 10, 'y', .3))), box(0, -.16, .5, 1.3, .05, .06, '#3a4043', .4, .4), box(0, -.16, -.5, 1.3, .05, .06, '#3a4043', .4, .4), box(-.55, -.16, 0, .06, .05, 1, '#3a4043', .4, .4),
  col(new THREE.CylinderGeometry(.03, .045, 1.35, 8).rotateZ(1.18).translate(-.02, .08, 0), C.steel, .35, .7), ...[.16, -.16].map(z => col(new THREE.CylinderGeometry(.02, .03, 1.2, 7).rotateZ(-1.02).translate(.08, .54, z), C.steel, .35, .7)), ...[-.13, .13].map(x => box(-.44 + x, .84, 0, .045, .035, 1.4, '#25292a', .4, .4)), ...[-1, 1].map(s => col(new THREE.BoxGeometry(.34, .03, .28).rotateX(s * .5).translate(-.44, .77, s * .80), '#25292a', .4, .4))]);
type('uShield', [2.4, .22, 1.0], [...[1, -1].map(s => col(new THREE.BoxGeometry(4.8, .40, .05).rotateX(s * .32).translate(0, 0, s * .92), pearl, .2, .05)), ...[1, -1].map(s => col(new THREE.BoxGeometry(.05, .30, 1.7).rotateZ(s * .5).translate(s * 2.36, -.03, 0), pearl, .2, .05))]);
type('uVent', [1.5, .07, .62], [pad(0, 0, 0, 3.0, .12, 1.24, '#cfd4d3', .05, .4), ...[-1.05, -.35, .35, 1.05].map(x => box(x, .062, 0, .5, .01, .9, '#5b6366', .6, .3))]);
const flap = (l, h, y) => [...curved(l - .025, y - h / 2, y + h / 2, y, 1.40, .03, () => violet, null, q => 1.36 + .10 * Math.min(1, Math.max(0, (q - .45) / .6)), .2), box(0, h * .28, -.06, l - .2, .04, .05, '#6d7478', .5, .5), ...[-.32, .32].map(x => box(x * l, 0, -.05, .05, h * .8, .05, '#6d7478', .5, .5))];
/* the apron round the front bogie follows the lower edge of the nose; left and right are different pieces */
export const CHIN = [[5.85, 7.65], [7.65, 9.45], [9.45, 11.15]].map(([a, b], i) => {
  const e = x => { const q = nose(x, PROF[8][0], PROF[8][1]); return [q[1] + .05, q[2] - .015]; }, m = (a + b) / 2, [my, mz] = e(m), foot = x => x > 11 ? .5 : .40, c = [m, (my + .4) / 2, mz];
  for (const s of [1, -1]) {
    const P = [], n = 5, v = (x, k) => { const [y, z] = e(x); return [x - m, (k ? y : foot(x)) - c[1], (z - (k ? 0 : .05)) * s - mz * s]; }, face = (p, q, r, t) => P.push(...p, ...q, ...r, ...p, ...r, ...t);
    for (let j = 0; j < n; j++) { const x = a + .012 + (b - a - .024) * j / n, u = a + .012 + (b - a - .024) * (j + 1) / n, A = v(x, 0), B = v(u, 0), D = v(u, 1), E = v(x, 1), I = p => [p[0], p[1], p[2] - .03 * s]; if (s > 0) { face(A, B, D, E); face(I(B), I(A), I(E), I(D)); } else { face(B, A, E, D); face(I(A), I(B), I(D), I(E)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    type('uChin' + i + (s > 0 ? 'R' : 'L'), [(b - a) / 2, (my - .4) / 2, .06], [col(g, violet, .2, .05), box(0, .05, -.05 * s, (b - a) * .7, .04, .05, '#6d7478', .5, .5)]);
  }
  return c;
});
type('uDash', [.7, .06, .58], [pad(0, 0, 0, 1.4, .07, 1.12, '#23262e', .03, .9)]);
type('uSkirt', [1.2, .30, .06], flap(2.4, .60, .74)); type('uSkirtB', [.85, .19, .06], flap(1.7, .38, .86));
type('uBox', [1.5, .26, 1.1], [box(0, 0, 0, 3.0, .50, 2.2, '#4a5055', .55, .3), ...[-1, -.33, .33, 1].flatMap(x => [1, -1].map(s => box(x, 0, s * 1.105, .56, .38, .02, '#6d7478', .5, .4))), box(0, -.26, 0, 2.6, .03, .3, '#2a2d2e', .6)]);
type('uTank', [.8, .20, .20], [cyl(0, 0, 0, .19, .19, 1.5, '#9aa3a6', 14, 'x', .35, .6), box(.4, .1, 0, .06, .22, .42, '#2a2d2e'), box(-.4, .1, 0, .06, .22, .42, '#2a2d2e')]);
type('uHoop', [.2, 1.35, 1.5], [hoop(.40, -.03, -.14, '#22252d')]);
type('uWalk', [.25, 1.05, .55], [...Array.from({ length: 4 }, (_, i) => { const x = -.18 + i * .12, o = i % 2 ? .04 : 0, c = i % 2 ? '#262a31' : '#363b44'; return [box(x, 1.04 + o / 2, 0, .12, .06 + o, 1.12, c, .9), box(x, 0, .56 + o / 2, .12, 2.1, .06 + o, c, .9), box(x, 0, -.56 - o / 2, .12, 2.1, .06 + o, c, .9)]; }).flat(), box(0, -1.04, 0, .50, .04, 1.1, '#7b8386', .4, .6)]);
type('uCoup', [.42, .16, .2], [box(-.12, 0, 0, .6, .16, .2, '#3f4547', .5, .6), box(.28, 0, 0, .22, .28, .32, '#565d60', .4, .7), cyl(-.05, .2, .14, .03, .03, .6, '#1b1d1e', 7, 'x', .9), cyl(-.05, .2, -.14, .03, .03, .6, '#1b1d1e', 7, 'x', .9)]);
type('uDam', [.75, .13, .62], [pad(0, 0, 0, 1.4, .24, 1.2, '#23262b', .06, .6), box(.71, 0, 0, .02, .08, 1.0, coral, .5)]);
type('uDesk', [.42, .30, .82], [pad(.10, .12, 0, .62, .12, 1.62, '#2a2d36', .04, .6), box(.18, -.18, 0, .40, .50, 1.3, '#4a5058', .6), ...[-.5, 0, .5].flatMap((z, i) => [col(new THREE.BoxGeometry(.03, .24, .42).rotateZ(-.5).translate(.24, .27, z), '#0b0d0e', .3), col(new THREE.BoxGeometry(.012, .19, .36).rotateZ(-.5).translate(.222, .275, z), '#0b0d0e', .3)].concat(glow(.205, .28, z, .006, .15, .32, ['#1b4f3c', '#2f7fc4', '#8a4a2a'][i], 1.8))), cyl(-.08, .24, -.58, .022, .028, .12, C.black, 8), box(-.08, .32, -.58, .05, .05, .12, coral, .4), cyl(-.08, .21, .66, .035, .035, .05, C.red, 10), ...Array.from({ length: 9 }, (_, i) => glow(-.12, .188, -.36 + i * .09, .022, .008, .022, i % 3 ? '#e9ebe8' : '#e9b63a', 1.5))]);
type('uLamp', [.35, .05, .05], [glow(0, 0, 0, .62, .035, .05, '#f2f6ff', 6)]); type('uTail', [.30, .04, .04], [glow(0, 0, 0, .5, .03, .05, '#ff1a0a', 5)]);
/* the bistro */
type('uBar', [1.3, .55, .32], [pad(0, .50, 0, 2.6, .06, .64, '#efece4', .02, .2), box(0, -.04, .04, 2.5, 1.02, .50, violet, .4), ...Array.from({ length: 11 }, (_, i) => box(-1.2 + i * .24, -.04, -.215, .10, .96, .02, '#3a3985', .4)), glow(0, .44, -.24, 2.4, .02, .02, '#ffd9a0', 3), box(0, -.50, -.20, 2.5, .08, .05, C.steel, .3, .8)]);
type('uBack', [1.3, .95, .2], [box(0, 0, 0, 2.6, 1.9, .36, '#4a3a2c', .5), ...[-.25, .15, .55].flatMap((y, i) => [box(0, y, -.19, 2.4, .03, .16, '#8a6a4a', .4), ...Array.from({ length: 9 }, (_, j) => cyl(-1.05 + j * .26 + i * .05, y + .13, -.2, .035, .035, .2, ['#1c4a2a', '#7a2f2a', '#c9a24b', '#dfe6e6'][(i + j) % 4], 7, 'y', .15))]), glow(0, .82, -.19, 2.3, .03, .03, '#ffe2b0', 3)]);
type('uBrew', [.34, .28, .22], [pad(0, 0, 0, .66, .42, .40, C.steel, .04, .2), ...[-.18, .18].flatMap(x => [cyl(x, -.02, -.24, .035, .035, .10, '#23262b', 8, 'y', .4), box(x, -.05, -.30, .03, .03, .16, '#5a3823', .4)]), glow(0, .10, -.205, .3, .06, .01, '#7fd8ff', 1.6), box(0, .24, 0, .6, .04, .36, '#8d9698', .3, .8), ...[-.2, -.07, .06, .19].map(x => cyl(x, .29, 0, .035, .028, .07, '#f4f2ec', 8, 'y', .4))]);
type('uCake', [.30, .16, .20], [box(0, -.12, 0, .58, .04, .38, '#efece4', .3), ...[-.18, 0, .18].flatMap((x, i) => [-.08, .08].map(z => pad(x, -.05, z, .14, .09, .12, ['#c98f4a', '#8a5a2a', '#f0c9c0'][i], .035, .7))), box(0, .14, 0, .58, .015, .38, '#cfe0e0', .05), ...[-.28, .28].flatMap(x => [-.18, .18].map(z => box(x, .01, z, .012, .26, .012, C.steel, .3, .8)))]);
type('uStool', [.18, .38, .18], [pad(0, .35, 0, .34, .08, .34, coral, .035, .7), cyl(0, 0, 0, .03, .03, .66, C.steel, 9, 'y', .3, .9), cyl(0, -.36, 0, .17, .18, .03, C.steel, 14, 'y', .3, .9), col(new THREE.TorusGeometry(.13, .012, 5, 14).rotateX(Math.PI / 2).translate(0, -.12, 0), C.steel, .3, .9)]);
type('uHigh', [.30, .54, .30], [cyl(0, .52, 0, .30, .30, .035, '#efece4', 18, 'y', .25), cyl(0, 0, 0, .035, .035, 1.02, C.steel, 9, 'y', .3, .9), cyl(0, -.53, 0, .20, .22, .03, C.steel, 14, 'y', .3, .9)]);
type('uLedge', [1.3, .05, .16], [pad(0, 0, 0, 2.6, .045, .32, '#8a6a4a', .015, .35), ...[-1, 0, 1].map(x => box(x, -.08, .1, .03, .14, .14, C.steel, .3, .8))]);
type('uCup', [.04, .055, .04], [cyl(0, 0, 0, .042, .03, .1, '#f4f2ec', 9, 'y', .5), cyl(0, .052, 0, .044, .044, .012, violet, 9, 'y', .5)]);
type('uBun', [.08, .04, .05], [pad(0, 0, 0, .15, .07, .09, '#c98f4a', .03, .7), pad(.05, .01, .02, .05, .06, .06, '#b87a36', .02, .7)]);
type('uPod', [.62, 1.02, .46], [pad(0, 0, 0, 1.22, 2.02, .90, '#d9d6cd', .10, .4), box(.0, -.02, -.455, .62, 1.84, .02, violet, .4), box(.2, 0, -.47, .03, .2, .02, C.steel, .3, .8), glow(-.0, .80, -.47, .30, .08, .01, coral, 1.8)]);
type('uSign', [.40, .07, .02], [box(0, 0, 0, .78, .14, .03, '#15181f', .3), glow(.17, 0, .017, .34, .05, .004, '#ffb52e', 2), glow(-.22, 0, .017, .22, .05, .004, '#7fd8ff', 1.6)]);
type('uFlute', [.05, .10, .05], [cyl(0, .04, 0, .03, .012, .10, '#dcebe8', 8, 'y', .05), cyl(0, -.05, 0, .025, .025, .008, '#dcebe8', 8, 'y', .05), cyl(0, -.02, 0, .005, .005, .05, '#dcebe8', 5, 'y', .05)]);

/* ---- what is where ---- */
function saloon(J, at, rr, from, to, dir) { // rows of seats, face to face round a table in the middle
  const first = J.kind === 'first', few = J.few, P = LAY.pitch, step = first ? 1.2 : P, n = Math.floor((from - to) / step + .01) + 1, mid = n >> 1; let k = J.no || 0, seats = 0;
  for (let i = 0; i < n; i++) {
    const x = from - i * step, back = (i < mid) === (dir > 0), yaw = back ? Math.PI : 0;
    for (const s of [1, -1]) {
      if (J.pod && x > J.pod[0] && x < J.pod[1] && s === J.pod[2]) continue;
      const one = first && s < 0, z = one ? -1.0 : s * (first ? .79 : .87), kind = first ? 'uThrone' : (k++ + (s > 0)) % 6 ? 'uSeat' : 'uSeat2';
      for (const o of first ? one ? [0] : [-.27, .27] : [0]) at(kind, x, F + .43, z + o, yaw, 'side', { hold: 1.8, sd: s });
      for (const o of first ? one ? [0] : [-.27, .27] : [-.24, .24]) {
        seats++; if (R() < (few ? .12 : first ? .26 : .22)) at('dummy', x, F + .44, z + o, yaw, 'side', { hold: .6, sd: s, who: 'Passenger', loose: true });
        else if (R() < .10) at(['laptop', 'mag', 'tsack', 'brief', 'uCup'][R() * 4 | 0] === 'tsack' ? 'brief' : R() < .5 ? 'laptop' : 'mag', x + (back ? -.02 : .02), F + .46, z + o, yaw, 'side', { hold: .1, sd: s, loose: true });
      }
    }
    if (i === mid) { const xt = x + step / 2 + (back ? 0 : 0); for (const s of [1, -1]) { at('uTable', xt, F + .43, s * (first && s < 0 ? 1.0 : .92), s > 0 ? 0 : Math.PI, 'side', { hold: 1.4, sd: s }); for (let q = 0; q < 3; q++) at(first ? 'uFlute' : 'uCup', xt + rr(-.25, .25), F + (first ? .86 : .81), s * rr(.7, 1.2), 0, 'side', { hold: .06, sd: s, loose: true }); } }
  }
  return seats;
}
function racks(at, rr, a, b, few) {
  const n = Math.round((a - b) / 2.4), l = (a - b) / n; for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const x = a - (i + .5) * l; at('uRack', x, F + 1.82, s * 1.13, s > 0 ? Math.PI : 0, 'side', { hold: 1, sd: s });
    for (let q = 0; q < (few ? 1 : 2); q++) if (R() < .6) { const [t, h] = [['caseR', .17], ['caseT', .17], ['caseB', .17], ['brief', .14], ['uTrunk', .23]][R() * 5 | 0]; at(t, x + rr(-.45, .45) + (few ? 0 : q - .5) * .95, F + 1.84 + h, s * .99, R() < .3 ? .15 : 0, 'side', { hold: .12, sd: s, loose: true }); }
  }
}
function vestibule(J, at, rr, d, crew) {
  const e = Math.sign(d); for (const s of [1, -1]) at('uLeaf', d, 2.08, s * 1.47, s > 0 ? 0 : Math.PI, 'side', { hold: .8, sd: s, door: -e * s * s * 1.45, dx: d });
  if (crew) return;
  for (const s of [1, -1]) { const x = e * (LAY.wall - .50); if (J.pod && x > J.pod[0] - .3 && x < J.pod[1] + .3 && s === J.pod[2]) continue; at('uShelf', x, F + 1.02, s * .98, 0, 'floor', { hold: 1.2 }); for (const y of [.42, 1.12]) if (R() < .8) at(R() < .5 ? 'uTrunk' : 'caseR', x + rr(-.05, .05), F + y, s * .98, 0, 'floor', { hold: .2, loose: true }); at('uCase', x + rr(-.05, .05), F + 1.90, s * .93, 1.57, 'floor', { hold: .2, loose: true }); }
  at('uSign', e * (LAY.wall - .08), F + 2.16, 0, e > 0 ? -Math.PI / 2 : Math.PI / 2, 'roof', { hold: .8 });
}
function bistro(J, at, rr) {
  /* counter on the right, a shelf and standing room by the big panes on the left */
  for (const x of [-1.3, 1.3]) { at('uBar', x, F + .55, .72, 0, 'floor', { hold: 1.5 }); at('uBack', x, F + 1.12, 1.17, 0, 'side', { hold: 1.4, sd: 1 }); at('uLedge', x * 1.4, F + 1.02, -1.30, Math.PI, 'side', { hold: 1, sd: -1 }); }
  at('uBrew', 1.75, F + 1.40, .72, 0, 'floor', { hold: .5, loose: true }); at('uCake', -.2, F + 1.26, .70, 0, 'floor', { hold: .3, loose: true }); at('uCake', -1.6, F + 1.26, .70, 0, 'floor', { hold: .3, loose: true });
  for (let i = 0; i < 12; i++) at(i % 3 ? 'uCup' : 'uBun', rr(-2.3, 2.3), F + (i % 3 ? 1.15 : 1.13), rr(.48, .62), 0, 'floor', { hold: .05, loose: true });
  for (const x of [-2.1, -1.2, 0, 1.1, 2.1]) at('uStool', x, F + .39, .12, 0, 'floor', { hold: .4, loose: true });
  for (const x of [3.35, -3.35]) for (const s of [1, -1]) { if (s > 0 && x > 0) continue; at('uHigh', x, F + .55, s * .8, 0, 'floor', { hold: .8 }); at('uCup', x + .1, F + 1.15, s * .8, 0, 'floor', { hold: .05, loose: true }); }
  at('galley', 3.3, F + .47, 1.12, Math.PI / 2, 'side', { hold: 1, sd: 1 }); at('galley', 3.3, F + 1.40, 1.05, Math.PI / 2, 'side', { hold: 1, sd: 1 });
  at('dummy', .5, F + STAND, 1.0, -Math.PI / 2, 'floor', { hold: .5, who: 'Barista', loose: true, stand: true });
  for (const [x, z, a, r] of [[-1.7, -.15, 1.4, 0], [1.5, -.28, 1.7, 0], [-3.0, -.35, -2.6, 0], [2.5, -.75, -1.5, 0], [-.4, -.85, -1.6, 0]]) if (!J.few || R() < .5) at('dummy', x, F + STAND, z, a, 'floor', { hold: .3, who: 'Passenger', loose: true, stand: true, reach: r });
}
export const LOOK = {
  sheets(W) { const w = Math.min(W, light() ? 1024 : 1792), S = k => sheet(SPEC[k], k === 'cab' ? W : w, q => paint(k, q)); return { cab: S('cab'), std: S('std'), bar: S('bar'), first: S('first') }; },
  cargo(J, at, rr) {
    const kind = J.kind, cab = kind === 'cab', few = J.few || light(), no = J.no || 0; J.few = few; J.pod = cab ? null : [7.6, 9.2, no % 2 ? 1 : -1];
    if (cab) { saloon(J, at, rr, 1.95, -8.2, -1); racks(at, rr, 2.6, -9.2, few); vestibule(J, at, rr, LAY.cabDoor, true); vestibule(J, at, rr, -LAY.door); }
    else {
      if (kind === 'bar') { bistro(J, at, rr); for (const [a, b] of [[7.0, 5.0], [-5.0, -7.9]]) { saloon(J, at, rr, a, b, 1); racks(at, rr, a + .7, b - .5, few); } }
      else { saloon(J, at, rr, kind === 'first' ? 6.9 : 7.0, kind === 'first' ? -7.9 : -8.1, 1); racks(at, rr, 7.4, -9.0, few); }
      vestibule(J, at, rr, LAY.door); vestibule(J, at, rr, -LAY.door); at('uPod', 8.75, F + 1.03, J.pod[2] * .93, J.pod[2] > 0 ? 0 : Math.PI, 'floor', { hold: 1.5 });
    }
    if (no === 1) at('adj', kind === 'first' ? -.7 : -.7, F + .44, .62, 0, 'side', { hold: .5, sd: 1, who: 'The adjuster', loose: true });
    for (let i = 0; i < 3; i++) at('uCup', rr(-6, 2), F + .06, rr(-.25, .25), 0, 'floor', { hold: .05, loose: true });
    /* outside: skirts, boxes behind them, roof */
    const X = cab ? [1.2, -1.2, -3.6, -6.0] : [6.0 - .0, 3.6, 1.2, -1.2, -3.6, -6.0];
    for (const s of [1, -1]) { const a = s > 0 ? 0 : Math.PI; for (const x of X) at('uSkirt', x, .74, s * 1.40, a, 'under', { hold: .55 }); for (const x of cab ? [-8.05, -9.75, -11.25] : [8.05, 9.75, 11.2, -8.05, -9.75, -11.2]) at('uSkirtB', x, .86, s * 1.40, a, 'under', { hold: .45 }); if (cab) { at('uSkirt', 3.45, .74, s * 1.40, a, 'under', { hold: .5 }); at('uSkirt', 4.68, .742, s * 1.40, a, 'under', { hold: .5 }); CHIN.forEach((c, i) => at('uChin' + i + (s > 0 ? 'R' : 'L'), c[0], c[1], c[2] * s, 0, 'under', { hold: .45 })); } }
    for (const x of cab ? [1.6, -2.6] : [3.4, 0, -3.4]) at('uBox', x, .68, 0, 0, 'under', { hold: 1.4 }); at('uTank', -5.6, .74, .5, 0, 'under', { hold: 1 }); at('uTank', -5.6, .74, -.5, 0, 'under', { hold: 1 });
    for (const x of cab ? [-5] : [6.2, -6.2]) at('uVent', x, 3.83, 0, 0, 'roof', { hold: 1.1 });
    if (no === 1 || (kind === 'first' && no > 2)) { at('uPanto', 0, 4.22, 0, 0, 'roof', { hold: .8 }); at('uShield', 0, 3.92, 0, 0, 'roof', { hold: .7 }); }
    at('uCoup', -11.95, .92, 0, Math.PI, 'rear', { hold: 2 }); if (J.no !== undefined && !(cab && J.dir < 0)) { at('uHoop', -12.3, 2.37, 0, 0, 'rear', { hold: .9 }); at('uWalk', -12.32, F + 1.02, 0, 0, 'rear', { hold: .8 }); }
    if (!cab) at('uCoup', 11.95, .92, 0, 0, 'front', { hold: 2 });
    else {
      at('uDam', 11.9, .42, 0, 0, 'front', { hold: 1.2 }); at('uDesk', 7.55, F + .70, 0, 0, 'floor', { hold: 1.6 }); at('uDash', 8.55, F + .84, 0, 0, 'floor', { hold: 1.2 }); at('sofa', LAY.seat, F + .52, 0, 0, 'floor', { hold: 1.6 });
      if (!J.tail) at('dummy', LAY.seat + .03, F + .53, 0, 0, 'floor', { hold: .8, who: 'Driver' });
      for (const s of [1, -1]) { const y0 = J.tail ? 2.84 : 2.985, x0 = J.tail ? 10.1 : 10.55, L = PROF.findIndex(p => p[1] < y0), a = PROF[L - 1], b = PROF[L], u = (a[1] - y0) / (a[1] - b[1]), q = nose(x0, (a[0] + (b[0] - a[0]) * u) * s, y0); at(J.tail ? 'uTail' : 'uLamp', q[0], q[1] + .012, q[2] + s * .012, s * -.10, 'front', { hold: 1.2, lamp: true }); }
    }
  },
  hold: holder({}),
  windows(J) {
    const L = panes(J, PANES[J.kind], Y0, Y1); if (J.kind !== 'cab') return L;
    L.push(...panes(J, [[6.0, .5, 0, 26]], 2.3, 2.9)); const { S } = J, X = S.x0, t = [];
    for (let i = 0; i < S.nt; i++) { let a = 0, b = 0, c = 0; for (let k = 0; k < 3; k++) { const o = S.t[i * 3 + k] * 3; a += X[o] / 3; b += X[o + 1] / 3; c += X[o + 2] / 3; } if (J.uv[i]?.[0].length === 2 && a > 6.9 && a < 9.6 && b > 2.2 && Math.abs(c) < .95) t.push(i); }
    L.push({ t, x: 8.2, y: 2.9, z: 0, w: 1.2, n: 80 }); return L;
  },
  bogie() {
    const s = [], steel = '#565e63', d = '#2b2f31'; for (const z of [-1, 1]) {
      s.push(box(0, .60, z * .98, 1.7, .20, .15, steel, .55, .4)); for (const e of [1, -1]) s.push(col(new THREE.BoxGeometry(.78, .15, .14).rotateZ(-e * .22).translate(e * 1.03, .63, z * .98), steel, .55, .4), box(e * 1.25, .43, z * 1.02, .36, .26, .22, d, .55, .4), cyl(e * 1.25, .43, z * 1.15, .11, .11, .05, '#8d9698', 12, 'z', .4, .6), cyl(e * 1.09, .70, z * .98, .075, .075, .20, coral, 10, 'y', .5), cyl(e * 1.41, .70, z * .98, .075, .075, .20, coral, 10, 'y', .5), cyl(e * .75, .43, z * .50, .30, .30, .06, '#9aa2a6', 20, 'z', .3, .8));
      s.push(cyl(0, .84, z * .86, .27, .30, .26, '#17191a', 16, 'y', .85), col(new THREE.CylinderGeometry(.035, .035, 1.0, 7).rotateZ(1.45).translate(.1, .78, z * 1.12), '#e9b63a', .5));
    } s.push(box(0, .62, 0, .55, .22, 1.9, steel, .55, .4), cyl(.72, .50, .18, .25, .25, .8, '#5b6366', 16, 'z', .5, .4), cyl(-.72, .50, -.18, .25, .25, .8, '#5b6366', 16, 'z', .5, .4), box(1.62, .52, 0, .06, .1, 1.7, d), box(-1.62, .52, 0, .06, .1, 1.7, d)); return s;
  },
};
