/* The light rail as one sees it: sunny paint, big panes, wide doors, seats on boxes over the wheels, and a good many people on their feet.
     LOOK = { sheets(W) -> { head, mid }, cargo(J, at, rr), hold(J, c), windows(J), bogie() }   used by main.js, load.js, bogies.js */
import * as THREE from 'three';
import { sheet, rough, GLASS, VOID } from './car-paint.js';
import { SPEC, LAY, PROF, nose } from './fleet-lrv.js';
import { light, type, holder, panes, noseGlass, shape, ends, bent, ring, sideOf, STAND, outside, box, cyl, pad, pill, glow, col, COL as C } from './look-kit.js';

const F = LAY.floor, sun = '#f6b91f', chalk = '#f3f1e9', ink = '#14282d', teal = '#1f7f86', coral = '#ef5a45', plum = '#6d3a5d', mint = '#9fd8c4', zAt = sideOf(PROF), R = () => Math.random() /* looked up each time, so that a build can be repeated from a number */;
const DOTS = [teal, coral, chalk, plum, mint], NAME = 'DAWDLE LINE';

/* windows: middle and half width */
export const PANES = { head: [[2.52, .80], [-1.20, .92], [-3.42, 1.02]], mid: [[1.88, .92], [3.62, .62], [-1.88, .92], [-3.62, .62]] };
const Y0 = 1.18, Y1 = 2.62;
const WORDS = { head: ['DL 3-01', 'We will get there. We are not saying when.'], mid: ['DL 3-02', 'Please move down inside. No, further.'] };

/* ---- paint ---- */
function paint(kind, k) {
  const { x0, x1, rect, pill: hole, text, side, all, at, both, X, Y, m } = k, head = kind === 'head', shine = rough(.20, .04);
  rect(x0, x1, 0, all, chalk, shine);
  for (let x = Math.ceil(x0); x < x1; x += .8) { rect(x, x + .015, 0, at(3.2, 1), 'rgba(20,24,26,.14)', rough(.4, .1, .38)); rect(x, x + .015, at(3.2, -1), all, 'rgba(20,24,26,.14)', rough(.4, .1, .38)); }
  rect(x0, x1, at(.34, 1), at(.34, -1), '#2a2c2c', rough(.8));
  side((y, s) => {
    const D = head ? LAY.head.door : LAY.mid.door, w = LAY.doorW / 2;
    rect(x0, x1, y(2.80), y(.30), ink, rough(.12, .1));                   /* one dark glassy band from sill to eaves */
    rect(x0, x1, y(1.06), y(.30), sun, shine);
    if (head) { shape(k, y, [[3.0, 1.06], [3.7, 1.06, 4.15, 1.75], [4.5, 2.35, 4.6, 3.05], [5.5, 3.2], [5.5, .3], [3.0, .3]], sun, shine); shape(k, y, [[4.18, 3.42], [4.55, 2.95, 4.6, 2.75], [5.5, 2.75], [5.5, 3.42]], sun, shine); }
    /* confetti: dots that crowd towards the rear of a section */
    both((c, r) => { if (r) return; let q = head ? 5 : 11; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const u = rnd() ** 1.7, x = x0 + .25 + u * (x1 - x0 - (head ? 2.4 : .6)), h = .46 + rnd() * .52, d = .03 + rnd() * .075; if (D.some(p => Math.abs(x - p) < w + .16)) continue; c.fillStyle = DOTS[i % 5]; c.beginPath(); c.ellipse(X(x), Y(y(h)), d * m, d * k.my, 0, 0, 6.3); c.fill(); } });
    rect(x0, head ? 3.05 : x1, y(1.09), y(1.06), chalk, shine);
    for (const [x, q] of PANES[kind]) { hole(x - q - .04, x + q + .04, y(Y1 + .04), y(Y0 - .04), .13, '#05080b', rough(.5, 0, .38)); hole(x - q, x + q, y(Y1), y(Y0), .10, '#22302f', GLASS); }
    for (const d of D) {
      hole(d - w - .07, d + w + .07, y(2.64), y(.33), .07, '#b9bfc0', rough(.3, .6, .6)); hole(d - w, d + w, y(2.57), y(.36), .05, '#101314', VOID);
      hole(d + w + .10, d + w + .19, y(1.56), y(1.42), .03, coral, rough(.25));
    }
    if (head) shape(k, y, [[3.72, 1.30], [4.02, 1.32, 4.28, 1.85], [4.44, 2.2, 4.44, 2.56], [3.72, 2.56]], '#22302f', GLASS);
    text(NAME, head ? -2.2 : 2.75, 2.90 - .18, s, .11, chalk); text(WORDS[kind][0], head ? 2.35 : -4.1, .96, s, .085, ink); text(WORDS[kind][1], head ? -3.0 : 2.8, .40, s, .062, '#7a5a10', '700');
  });
  k.dirt(120);
  ends(k, 1, ({ f, rr, say }) => {
    f(sun, shine); rr(-1.7, .7, 3.4, 3.4, 0); f('#0c1418', rough(.10, .1)); rr(-1.10, 1.22, 2.20, 1.98, .30); f('#22302f', GLASS); rr(-1.0, 1.36, 2.0, 1.42, .22);
    f('#120d04', rough(.2)); rr(-.62, 2.86, 1.24, .24, .06); say('3  Somewhere near', 0, 2.975, .15, '#ffb52e');
    f(teal, shine); rr(-.8, 1.12, 1.6, .03, .01); say('DL', 0, 1.02, .12, ink);
    for (const s of [-1, 1]) { f('#0c1418', rough(.12, .2)); rr(s * .86 - .16, .90, .32, .26, .12); f('#fff7e0', rough(.12)); rr(s * .86 - .10, .95, .16, .16, .08); }
  });
  ends(k, 2, ({ f, rr }) => { f('#4c565a', rough(.6, .2)); rr(-1.7, .7, 3.4, 3.4, 0); f('#3c4549', rough(.6, .2, .35)); for (let x = -1.2; x < 1.3; x += .2) rr(x, .8, .02, 2.6, 0); f('#101314', VOID); rr(-.72, .7, 1.44, 1.84, .09); });
  ends(k, 3, ({ f, rr, say }) => { f('#e9e4d6', rough(.5)); rr(-1.7, .7, 3.4, 3.4, 0); f(teal, rough(.4)); rr(-1.7, .7, 3.4, .75, 0); f('#22302f', GLASS); rr(-1.02, 1.50, .92, .98, .08); rr(.10, 1.50, .92, .98, .08); say('The driver is thinking.', -.56, 1.30, .07, chalk, '700'); say('So should you.', .56, 1.30, .07, chalk, '700'); });
}

/* ---- furniture ---- */
const bulb = (c, r, k) => { const g = cyl(.02, 0, 0, r, r, .03, c, 8, 'x', .3), a = g.attributes.color.array; for (let i = 0; i < a.length; i++) a[i] *= k; return g; };
const tint = y => y < 1.06 ? sun : y < 1.09 ? chalk : ink;
const seatOf = c => [pad(.02, -.06, 0, .42, .09, .44, c, .035, .8), pad(-.22, .28, 0, .09, .62, .43, c, .035, .8, .08), pad(-.255, .26, 0, .04, .66, .46, '#e9e4d6', .015, .4), box(0, -.13, 0, .36, .06, .36, '#8d9698', .4, .6), pill(-.24, .62, .15, .016, .10, '#e9b63a', 0, 1.57, .35)];
type('lSeatA', [.28, .38, .24], seatOf(teal)); type('lSeatB', [.28, .38, .24], seatOf(coral)); type('lSeatC', [.28, .38, .24], seatOf(plum));
type('lBox', [1.10, .16, .30], [pad(0, 0, 0, 2.2, .32, .60, '#d6d8d2', .03, .45), box(0, -.08, -.305, 2.0, .05, .01, sun, .4)]);
const leafW = .66;
type('lLeaf', [leafW / 2, 1.09, .04], [...bent(PROF, leafW - .01, .37, 2.56, 1.465, 1.325, .045, tint, [.255, .62, 2.40], zAt, .2, .05), box(.25, -.25, -.05, .02, .5, .03, C.yellow, .35), box(0, -1.06, -.03, .60, .04, .05, C.yellow, .5)]);
type('lPole', [.03, 1.16, .03], [cyl(0, 0, 0, .019, .019, 2.36, '#f6b91f', 7, 'y', .3, .2), cyl(0, 1.16, 0, .05, .05, .04, '#9aa2a6', 7, 'y', .3, .8)]);
type('lFork', [.16, 1.16, .16], [cyl(0, -.55, 0, .022, .022, 1.25, '#f6b91f', 9, 'y', .3, .2), ...[0, 2.09, 4.19].flatMap(a => [pill(.07 * Math.cos(a), .16, .07 * Math.sin(a), .017, .22, '#f6b91f', -.55 * Math.cos(a), .55 * Math.sin(a), .3), cyl(.14 * Math.cos(a), .52, .14 * Math.sin(a), .017, .017, .55, '#f6b91f', 7, 'y', .3, .2)]), cyl(0, .98, 0, .15, .15, .4, '#e9e4d6', 12, 'y', .5)]);
type('lStraps', [.8, .18, .04], [cyl(0, .14, 0, .016, .016, 1.6, C.steel, 6, 'x', .3, .9), ...[-.6, -.2, .2, .6].flatMap((x, i) => [box(x, .03, 0, .03, .2, .008, '#2a2d2e', .8), col(new THREE.TorusGeometry(.055, .012, 3, 9).translate(x, -.11, 0), DOTS[i % 2 ? 1 : 0], .4)])]);
type('lScreen', [.03, .80, .30], [box(0, -.42, 0, .035, .75, .58, '#e9e4d6', .4), pill(0, 0, -.29, .018, 1.6, '#f6b91f', 0, 0, .3), box(0, .10, 0, .012, .25, .56, '#9fd8c4', .2)]);
type('lPerch', [.45, .10, .10], [pad(0, 0, 0, .9, .16, .10, coral, .03, .8), box(0, -.02, .07, .7, .04, .08, '#8d9698', .4, .6)]);
type('lPanel', [.45, .13, .01], [box(0, 0, 0, .90, .26, .012, chalk, .5), ...[-.3, 0, .3].map((x, i) => box(x, .02, .008, .22, .14, .004, DOTS[i], .5)), box(0, -.09, .008, .8, .015, .004, ink, .5)]);
type('lSign', [.30, .08, .03], [box(0, 0, 0, .62, .16, .05, '#101414', .4), ...Array.from({ length: 4 }, (_, i) => glow(-.21 + i * .14, i % 2 ? .02 : -.01, -.028, .055, .05, .004, '#ffb52e', 2))]);
type('lPlant', [.14, .30, .14], [cyl(0, -.20, 0, .13, .09, .20, coral, 10, 'y', .7), ...Array.from({ length: 7 }, (_, i) => col(new THREE.ConeGeometry(.05, .42, 4).translate(0, .21, 0).rotateZ(.35 + (i % 3) * .18).rotateY(i * .9).translate(0, -.12, 0), i % 2 ? '#3f7a3a' : '#5a9a4a', .8))]);
type('lPizza', [.19, .03, .19], [box(0, 0, 0, .36, .045, .36, '#d9b98a', .9), box(0, .024, 0, .26, .003, .2, coral, .8)]);
type('lSkate', [.38, .07, .10], [pad(0, .02, 0, .74, .025, .19, teal, .01, .6), ...[-.24, .24].flatMap(x => [-.07, .07].map(z => cyl(x, -.035, z, .03, .03, .035, sun, 9, 'z', .5)))]);
type('lBrolly', [.05, .42, .05], [cyl(0, .02, 0, .035, .012, .62, plum, 7, 'y', .7), box(0, 0, 0, .014, .84, .014, '#8d9698', .3, .8), box(0, .42, .03, .02, .02, .08, '#6b4427', .4)]);
type('lCello', [.30, .62, .18], [pad(0, -.18, 0, .50, .80, .28, '#23262b', .12, .5), pad(0, .38, 0, .20, .45, .18, '#23262b', .05, .5), box(0, -.15, .145, .3, .3, .004, coral, .5)]);
type('lDuckBox', [.24, .20, .20], [box(0, 0, 0, .46, .38, .38, '#c9a77a', .9), box(0, .192, 0, .08, .004, .38, '#e8dcc0', .7)]);
/* outside */
type('lHoop', [.2, 1.5, 1.35], [ring(PROF, .40, -.02, -.12, '#2f383b', 3)]);
type('lWalk', [.25, .06, .72], [cyl(0, -.02, 0, .70, .70, .04, '#7b8386', 22, 'y', .5, .4)]);
type('lCool', [1.0, .15, .75], [pad(0, 0, 0, 2.0, .28, 1.5, chalk, .10, .4), ...[-.5, .5].flatMap(x => [cyl(x, .145, 0, .36, .36, .02, '#30393c', 18, 'y', .6, .3), cyl(x, .16, 0, .09, .09, .03, '#8d9698', 10, 'y', .4, .6), ...[0, 1, 2].map(i => col(new THREE.BoxGeometry(.70, .012, .02).rotateY(i * 1.047).translate(x, .165, 0), '#8d9698', .4, .6))])]);
type('lOhm', [.7, .14, .5], [box(0, -.10, 0, 1.4, .05, 1.0, '#8d9698', .4, .5), ...Array.from({ length: 9 }, (_, i) => box(-.56 + i * .14, .03, 0, .05, .2, .9, i % 2 ? '#6d5a4a' : '#857060', .7, .2))]);
type('lPanto', [.95, .82, .85], [...[[-.5, .45], [-.5, -.45], [.5, .45], [.5, -.45]].map(([x, z]) => cyl(x, -.72, z, .05, .07, .16, '#7a3b2c', 10, 'y', .3)), box(0, -.62, .45, 1.2, .05, .05, coral, .4, .3), box(0, -.62, -.45, 1.2, .05, .05, coral, .4, .3), box(-.5, -.62, 0, .05, .05, .9, coral, .4, .3), box(.5, -.62, 0, .05, .05, .9, coral, .4, .3),
  col(new THREE.CylinderGeometry(.028, .04, 1.42, 8).rotateZ(.92).translate(0, -.20, 0), C.steel, .35, .7), ...[.17, -.17].map(z => col(new THREE.CylinderGeometry(.018, .026, 1.24, 7).rotateZ(-.76).translate(-.13, .68 - .45, z), C.steel, .35, .7)), ...[-.11, .11].map(x => box(.30 + x, .70, 0, .04, .035, 1.4, '#25292a', .4, .4)), ...[-1, 1].map(s => col(new THREE.BoxGeometry(.28, .03, .26).rotateX(s * .5).translate(.30, .64, s * .80), '#25292a', .4, .4))]);
const lowSkirt = l => [...bent(PROF, l - .02, .16, .41, .26, 1.27, .03, () => '#e0a616', null, () => 1.27, .25), box(0, .05, -.05, l - .2, .04, .05, '#6d7478', .5, .5)];
type('lSkirt', [.75, .10, .05], lowSkirt(1.5)); type('lSkirtS', [.5, .10, .05], lowSkirt(1.0));
type('lCrate', [.7, .08, .55], [box(0, 0, 0, 1.4, .14, 1.1, '#3b4143', .6, .3)]);
type('lBump', [.10, .13, .95], [pad(0, 0, 0, .16, .20, 1.84, '#22292b', .07, .6), box(.07, .02, 0, .03, .04, 1.5, coral, .5)]);
type('lEye', [.03, .08, .08], [cyl(0, 0, 0, .085, .085, .05, '#20282a', 8, 'x', .3, .6), bulb('#fff4d6', .062, 6)]); type('lRed', [.03, .06, .06], [bulb('#ff1a0a', .055, 5)]);
type('lEar', [.05, .17, .12], [box(0, 0, 0, .07, .30, .16, '#1b2224', .5), box(-.037, 0, 0, .004, .25, .12, '#bcd0d6', .05, .9), box(.02, .13, 0, .03, .03, .30, '#1b2224', .5)]);
type('lDesk', [.30, .26, .80], [pad(.05, .10, 0, .46, .10, 1.56, '#2b3436', .03, .6), box(.12, -.10, 0, .30, .34, 1.3, '#3c474a', .6), glow(.04, .175, -.24, .16, .02, .30, '#2f8f94', 1.7), glow(.04, .175, .24, .16, .02, .30, '#8a5a2a', 1.7), cyl(-.08, .20, .55, .028, .034, .10, '#111', 9), box(-.08, .26, .55, .05, .05, .10, coral, .4), pill(.10, .22, 0, .04, .04, coral, 0, 0, .5)]);
type('lStool', [.24, .42, .24], [pad(.02, .02, 0, .42, .10, .44, teal, .04, .8), pad(-.20, .34, 0, .08, .58, .42, teal, .035, .8, .1), cyl(0, -.20, 0, .05, .08, .34, '#6d7478', 10, 'y', .4, .7)]);

/* ---- what is where ---- */
const pick = a => a[R() * a.length | 0];
export const LOOK = {
  sheets(W) { const w = Math.min(W, light() ? 1024 : 1536); return { head: sheet(SPEC.head, w, k => paint('head', k)), mid: sheet(SPEC.mid, w, k => paint('mid', k)) }; },
  cargo(J, at, rr) {
    const head = J.kind === 'head', few = J.few || light(), seats = ['lSeatA', 'lSeatB', 'lSeatC']; let n = J.no || 0;
    /* boxes over the wheels, seats on them face to face */
    for (const xb of SPEC[J.kind].bogies.x) for (const s of [1, -1]) {
      if (head && xb > 0) { at('lBox', xb - .35, F + .16, s * .94, s > 0 ? 0 : Math.PI, 'floor', { hold: 1.6 }); for (const [x, a] of [[2.72, Math.PI], [1.98, 0]]) seat(x, s, a, x > 2.4 ? .32 : .32); continue; }
      at('lBox', xb, F + .16, s * .94, s > 0 ? 0 : Math.PI, 'floor', { hold: 1.6 }); for (const [d, a] of [[.72, Math.PI], [-.72, 0]]) seat(xb + d, s, a, .32);
    }
    function seat(x, s, yaw, up) { at(seats[n++ % 3], x, F + up + .16, s * .97, yaw, 'side', { hold: 1.4, sd: s }); if (R() < (few ? .35 : .62)) at('dummy', x + (yaw ? -.02 : .02), F + up + .18, s * .97, yaw, 'side', { hold: .5, sd: s, who: 'Passenger', loose: true }); else if (R() < .5) at(pick(['lPizza', 'tsackL', 'caseR', 'lDuckBox', 'brief'].filter(t => t !== 'tsackL')), x, F + up + (R() < .5 ? .34 : .30), s * .97, yaw, 'side', { hold: .1, sd: s, loose: true }); }
    const D = head ? LAY.head.door : LAY.mid.door, L = head ? [[.75, 1.6]] : [[0, 1.4]];
    for (const d of D) for (const s of [1, -1]) {
      for (const e of [-1, 1]) { outside(at)('lLeaf', d + e * leafW / 2, 1.465, s * 1.325, s > 0 ? 0 : Math.PI, 'side', { hold: .7, sd: s, door: e, dx: d }); if (!(head && e > 0)) at('lScreen', d + e * .82, F + .82, s * .97, s > 0 ? 0 : Math.PI, 'side', { hold: 1, sd: s }); }
      at('lSign', d, F + 2.32, s * 1.10, s > 0 ? 0 : Math.PI, 'side', { hold: .8, sd: s });
    }
    /* poles, straps, people holding on to them */
    for (const [x] of L) at('lFork', x, F + 1.17, 0, 0, 'floor', { hold: 1.2 }); for (const x of head ? [-1.75, -4.1] : [1.62, -1.62, 3.9, -3.9]) at('lPole', x, F + 1.18, (x > 0 ? 1 : -1) * .58, 0, 'floor', { hold: 1.2 });
    for (const x of head ? [-1.0, -2.9] : [2.75, -2.75, 0]) for (const s of [1, -1]) at('lStraps', x, F + 1.94, s * .42, 0, 'roof', { hold: .8 });
    const stand = head ? [[.35, .34, 2.2, 1], [1.1, -.40, -.5, 1], [-1.0, .22, 1.2, 1], [-1.5, -.30, -1.9, 0], [-2.7, .16, .2, 1], [-3.35, -.30, .3, 0]] : [[.35, .42, 2.4, 1], [-.35, -.40, -.7, 1], [.42, -.62, 1.6, 0], [-.55, .52, -2.2, 0], [1.6, .10, .2, 1], [2.75, -.16, -.2, 1], [-1.7, -.10, 3.0, 1], [-2.8, .18, 2.8, 1], [-3.55, .34, .1, 0]];
    for (const [x, z, a, r] of stand) if (R() < (few ? .4 : .8)) at('dummy', x, F + STAND, z, a + rr(-.3, .3), 'floor', { hold: .25, who: 'Passenger', loose: true, stand: true, reach: r });
    if (J.no === 1) at('adj', 0.02, F + STAND, 1.02, -Math.PI / 2, 'floor', { hold: .3, who: 'The adjuster', loose: true, stand: true });
    /* things people bring on a tram */
    const X = head ? [-1.6, -.4] : [1.35, -1.35, .9]; for (const [i, t] of [pick(['lCello', 'lPlant']), pick(['lSkate', 'lDuckBox']), pick(['lPlant', 'lBrolly', 'lCello'])].entries()) if (i < X.length && R() < .8) { const h = { lCello: .62, lPlant: .31, lSkate: .07, lDuckBox: .2, lBrolly: .43 }[t]; at(t, X[i], F + h, (i % 2 ? -1 : 1) * .98, rr(-.4, .4), 'floor', { hold: .15, loose: true }); }
    for (const x of head ? [-1.2] : [1.9, -1.9]) at('lPanel', x, F + 2.30, 1.10, 0, 'side', { hold: .3, sd: 1 }), at('lPanel', x, F + 2.30, -1.10, Math.PI, 'side', { hold: .3, sd: -1 });
    /* outside */ const inn = at; at = outside(at);
    if (head) { at('lCool', -2.2, 3.57, 0, 0, 'roof', { hold: 1.1 }); at('lOhm', .9, 3.57, 0, 0, 'roof', { hold: 1 }); } else { at('lPanto', 1.9, 4.24, 0, 0, 'roof', { hold: .8 }); at('lCool', -2.3, 3.57, 0, 0, 'roof', { hold: 1.1 }); at('lOhm', -.1, 3.57, 0, 0, 'roof', { hold: 1 }); }
    for (const s of [1, -1]) { const a = s > 0 ? 0 : Math.PI; for (const x of head ? [-.45, 1.4] : [.75, -.75]) at('lSkirt', x, .26, s * 1.27, a, 'under', { hold: .5 }); for (const x of head ? [-4.3] : [4.05, -4.05]) at('lSkirtS', x, .26, s * 1.27, a, 'under', { hold: .5 }); }
    at('lCrate', head ? .4 : 0, .24, 0, 0, 'under', { hold: 1.2 });
    const open = J.no !== undefined, rearJoint = head ? open : open && true; if (rearJoint) { const front = J.dir > 0; if (head ? front : true) { at('lHoop', (head ? -5.05 : -4.80), 1.87, 0, 0, 'rear', { hold: .9 }); inn('lWalk', (head ? -5.05 : -4.80), F - .03, 0, 0, 'rear', { hold: .9 }); } }
    if (head) {
      inn('lDesk', 4.62, F + .56, 0, 0, 'floor', { hold: 1.5 }); inn('lStool', LAY.head.seat - .05, F + .40, 0, 0, 'floor', { hold: 1.4 }); if (!J.tail) inn('dummy', LAY.head.seat - .02, F + .47, 0, 0, 'floor', { hold: .8, who: 'Driver' });
      const tip = z => nose(5.45, z, .55)[0]; at('lBump', tip(.6) + .02, .47, 0, 0, 'front', { hold: 1 });
      for (const s of [1, -1]) { at(J.tail ? 'lRed' : 'lEye', nose(5.45, s * 1.03, 1.03)[0] + .03, 1.03, s * .86, 0, 'front', { hold: 1.2, lamp: true }); at('lEar', 4.55, 2.35, s * 1.33, 0, 'out', { hold: .4 }); }
    }
  },
  hold: holder({}),
  windows(J) { const L = panes(J, PANES[J.kind].map(p => [...p, 0, 40]), Y0, Y1); if (J.kind === 'head') L.push(...panes(J, [[4.05, .35, 0, 20]], 1.4, 2.5), noseGlass(J, 0, 5.2, 1.0, 1.25, 80)); return L; },
  bogie() {
    const s = [], steel = '#4c5356'; for (const z of [-1, 1]) { s.push(box(0, .30, z * .93, 1.9, .12, .10, steel, .6, .3)); for (const x of [-.75, .75]) s.push(box(x, .30, z * .93, .24, .20, .13, '#2b2f31', .55, .4), cyl(x, .30, z * 1.0, .07, .07, .04, '#8d9698', 12, 'z', .4, .6)); s.push(cyl(0, .40, z * .80, .13, .15, .10, '#17191a', 14, 'y', .85), box(0, .10, z * .75, .9, .06, .06, '#2b2f31')); }
    s.push(box(0, .28, 0, .36, .12, 1.8, steel, .6, .3), cyl(.38, .27, 0, .10, .10, .6, '#5b6366', 12, 'z', .5, .4), cyl(-.38, .27, 0, .10, .10, .6, '#5b6366', 12, 'z', .5, .4)); return s;
  },
};
