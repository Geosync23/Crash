/* The two places of the train mode: land, light, water, what grows and who lives there.

     import { PLACES, trackFor } from './places.js'          (registers both with the world of the aircraft mode)
     const world = new World(renderer, scene, { quality, comp, overlay, map: PLACES.field.map })
     await world.build(progress)
     const L = trackFor('field')                              the line; one object per place, shared with the world
     world.own                                                rivers and lake; updated and disposed by the world itself
     PLACES[id] = { id, name, blurb, map }

   The land itself is worked out in land.js, so that the same heights exist without a browser. Here it becomes a map
   of jet/world.js: soil that can be dug, trees that fall, houses that break. Water in the lake is at height zero; aircraft
   and trains float and sink in it with jet/water.js. */
import * as THREE from 'three';
import { DEF, LOOK } from '../jet/maps.js';
import { Water } from '../jet/water.js';
import { Track } from './track.js';
import { PLANS } from './plans.js';
import { GN, T, clamp, ss, pn, RNG } from './land.js';
const { abs, min, max, hypot, floor, round, cos, sin, atan2, PI } = Math, D = PI / 180;
const dir = (el, az) => [cos(el * D) * cos(az * D), sin(el * D), cos(el * D) * sin(az * D)];
const TRACKS = {}; export const trackFor = id => TRACKS[id] ||= new Track(id);
export const PLACES = { field: { ...PLANS.field, map: 't-field' }, mountain: { ...PLANS.mountain, map: 't-mountain' } };

/* ---------- light ---------- */
LOOK['t-field'] = { ...LOOK.valley, sun: dir(24, 128), sunC: [1, .84, .62], power: 6.2, land: 2.5, sky: [.31, .41, .60], bounce: [.16, .14, .08], fog: [.62, .62, .62], haze: [1 / 9000, 1 / 750, 6000, 7900],
  pal: [[.030, .115, .37], [.050, .145, .40], [.085, .24, .53], [.21, .35, .52], [.38, .48, .62], [.98, .82, .60], [1, .70, .42]], cloud: [[1.15, .93, .68], [.22, .28, .38], [.32, .44, .68], [.13, .11, .08], [.86, .82, .78]], clear: .02, disc: [1, .82, .58], core: [1, .92, .78], wisp: [1, .86, .68], vol: [[3.6, 3.0, 2.25], [.66, .78, 1]] };
LOOK['t-mountain'] = { ...LOOK.alps, sun: dir(33, 88), sunC: [1, .85, .64], power: 6.0, land: 2.25, sky: [.28, .40, .62], bounce: [.15, .15, .09], fog: [.60, .68, .78], haze: [1 / 8200, 1 / 520, 6200, 7900],
  pal: [[.022, .092, .33], [.040, .125, .37], [.080, .235, .54], [.18, .33, .56], [.40, .54, .72], [.92, .82, .68], [1, .72, .46]], cloud: [[1.16, .98, .76], [.24, .30, .42], [.34, .46, .72], [.13, .13, .10], [.90, .90, .90]], clear: .05, disc: [1, .85, .64], core: [1, .94, .82], wisp: [1, .90, .76], under: [.10, .11, .08], dirt: [.150, .108, .070], vol: [[3.6, 3.1, 2.4], [.66, .82, 1.1]] };

/* ---------- ground paint ----------
   uPav holds, for the tile with the railway: R edge of the nearest road, G middle of the line, B edge of the water, each as
   metres / 32 + .5, and A whether the road is sealed. */
const WAYS = /* glsl */`
  if(LAY<.5){ vec4 wy=textureLod(uPav,p/4096.+.5/1024.,0.); vec3 wd=(wy.rgb-.5)*32.; float fwx=clamp(fp,.05,4.), lo=clamp(fp*.5,0.,1.);
    float cs=1.-smoothstep(3.1,4.3,wd.y+(n2.g-.5)*2.6+(n3.g-.5)*1.6); vec3 cin=vec3(.205,.185,.158)*(.62+.76*n1.r)*(.8+.4*n2.g); float rough=(1.-smoothstep(6.,11.,wd.y+(n3.g-.5)*6.))*(1.-cs);
    o.col=mix(o.col,vec3(.185,.175,.070)*(.65+.7*n2.g),rough*.6); o.grass=mix(o.grass,.5,rough); o.bare*=1.-rough; o.dry*=1.-rough; o.col=mix(o.col,cin,cs); o.grass*=1.-cs; o.bare=max(o.bare*(1.-cs),cs*.6);
    float vg=1.-smoothstep(.2,2.,wd.x); o.col=mix(o.col,vec3(.150,.165,.060)*(.7+.6*n2.g),vg); o.grass=mix(o.grass,.30,vg); o.dry*=1.-vg; o.bare*=1.-vg;
    float rd=clamp(.5-(wd.x+(1.-wy.a)*(n2.r-.5)*.8)/fwx,0.,1.); vec3 as=vec3(.090,.090,.093)*(.78+.44*n3.g)*(.88+.24*n2.g)*(.8+.4*n1.r); as=mix(as,vec3(.045),smoothstep(.62,.72,n3.g*.6+n2.g*.4)*.45); as=mix(as,vec3(.42,.41,.38),clamp((.09-abs(wd.x+.38))/fwx+.5,0.,1.)*min(1.,.18/fwx)*.7);
    vec3 gr=vec3(.300,.265,.215)*(.6+.8*n1.r)*(.8+.4*n2.g); float ru=smoothstep(.5,.2,abs(abs(wd.x+2.4)-1.)); gr=mix(gr*vec3(.72,.80,.60),gr,max(ru,.35)); o.col=mix(o.col,mix(gr,as,wy.a),rd); o.grass*=1.-rd; o.dry*=1.-rd; o.bare=mix(o.bare,1.-wy.a,rd); o.hard=max(o.hard,rd*wy.a);
    float mu=1.-smoothstep(.3,1.3,wd.z+(n2.g-.5)*1.2); o.col=mix(o.col,vec3(.120,.098,.070)*(.6+.8*n1.r),mu); o.grass*=1.-mu; o.bare=max(o.bare,mu); }`;
const PEAKS = /* glsl */`
Land land(vec2 p,float y,float ny,float forest,vec2 gx,vec2 gy,vec4 n1,vec4 n2,vec4 n3){ float fp=max(length(gx),length(gy)), bl=n3.g*.6+TX(uNoise,vec2(-p.y,p.x)*(61./4096.)).g*.4; Land o; o.bare=0.; o.dry=0.; o.hard=0.; o.snow=0.;
  float big=TX(uNoise,p/1500.).g; vec3 mead=mix(vec3(.108,.158,.036),vec3(.190,.200,.062),smoothstep(.34,.64,bl)); mead=mix(mead,vec3(.082,.128,.030),smoothstep(.5,.7,big)*.6); o.grass=.24;
  float hi=smoothstep(230.,430.,y+(n3.g-.5)*150.); vec3 alp=mix(vec3(.170,.165,.070),vec3(.235,.180,.090),smoothstep(.40,.62,bl)); o.col=mix(mead,alp,hi)*(.80+.40*n2.g); o.grass=mix(o.grass,.13,hi);
  vec3 fl=mix(vec3(.52,.44,.12),vec3(.50,.50,.46),step(.5,fract(n2.r*7.))); o.col=mix(o.col,fl,smoothstep(.80,.86,n1.r)*smoothstep(.55,.72,n3.g)*.35*(1.-hi)*(1.-smoothstep(.1,.5,fp)));
  o.col=mix(o.col,vec3(.085,.072,.040)*(.6+.8*n2.g),smoothstep(.15,.6,forest)*.88); o.grass*=1.-.8*smoothstep(.2,.6,forest);
  float st=ny+(n2.g-.5)*.12+(bl-.5)*.24; float sc=smoothstep(.86,.78,st)*smoothstep(120.,330.,y); o.col=mix(o.col,mix(vec3(.225,.205,.175),vec3(.290,.270,.235),n2.r)*(.75+.5*bl),sc*.75); o.grass*=1.-sc;
  float rk=smoothstep(.77,.68,st); vec4 w1=TX(uNoise,vec2(p.x-p.y,y*1.1+(p.x+p.y)*.25)/210.), w2=TX(uNoise,vec2(p.x+p.y,y*1.5-(p.x-p.y)*.3)/118.); float wl=(w1.g+w2.g)*.5, wr=(w1.r+w2.r)*.5;  vec3 ro=mix(vec3(.180,.165,.150),vec3(.345,.305,.250),smoothstep(.34,.66,wl)); ro=mix(ro,vec3(.30,.215,.150),smoothstep(.55,.75,big)*.5); float ly=.5+.5*sin(y*.16+wl*7.+big*9.); ro*=.62+.24*ly+.52*wr; ro=mix(ro,ro*vec3(.62,.64,.70),smoothstep(.56,.70,w2.g)*.7); o.col=mix(o.col,ro,rk); o.grass*=1.-rk;
  float sl=y+(bl-.5)*170.+(big-.5)*160., sn=smoothstep(560.,650.,sl)*smoothstep(.60,.76,st); o.col=mix(o.col,vec3(.80,.84,.91)*(.92+.12*n3.g),sn); o.snow=sn; o.grass*=1.-smoothstep(500.,600.,sl);
  float be=smoothstep(2.2,.5,y+(n3.g-.5)*1.2)*(1.-rk); o.col=mix(o.col,vec3(.310,.285,.240)*(.55+.9*n1.r)*(.8+.4*n2.g)*mix(.55,1.,smoothstep(-.1,.7,y)),be); o.grass*=1.-be;
  ${WAYS}
  return o; }`;

/* ---------- the map entries ---------- */
function entry(id, more) {
  const land = () => trackFor(id).land;
  return {
    lay() { const L = land(), o = {}; L.grids; return { x: 0, z: 0, elev: 0, away: (x, z) => { L.way(x, z, o); return (min(o.rail, o.road + 3, o.water + 3) - 5) * 3; },
      clearance: (x, z) => { L.way(x, z, o); if (o.road < (id === 'mountain' ? 4.5 : 2.2) || o.water < 1.5) return 0; if (o.rail > 30) return 99; const i = L.D.si[(round(z / 4) & 1023) << 10 | round(x / 4) & 1023], K = trackFor(id), k = K.Q[i]; if (k === 5) { const s = i * K.h, w = K.works.find(w => w.kind === 'tunnel' && s >= w.s0 && s <= w.s1), m = w ? min(s - w.s0, w.s1 - s) : 99; return m < 15 ? max(0, (o.rail - 10) * 2) : 99; } if (k > 2) return o.rail < 7 ? max(0, K.Y[i] - 6 - L.sample(L.g.V, x, z)) : (o.rail - 6) * 2.5 + max(0, K.Y[i] - 5 - L.sample(L.g.V, x, z)); return max(0, (o.rail - 6.5) * 1.5); } }; },
    /* heights: what things land on goes to H and HA, what is drawn to VB */
    async fill(w, b, P) { const L = land(); for (const f of L.work()) { P(f); await b.breathe(); } const g = L.grids(), N = GN * GN; w.H.set(g.H); w.HA.set(g.F); w.VB.set(g.V); w.VB.set(g.F, N); },
    kind(w, x, z) { if (!w.home(x, z)) { const h = w.base(x, z), e = 4, a = w.base(x + e, z) - h, c = w.base(x, z + e) - h; return hypot(a, c) / e > (id === 'mountain' ? .85 : 1.2) ? 2 : 0; } const e = 3, a = w.base(x + e, z) - w.base(x - e, z), c = w.base(x, z + e) - w.base(x, z - e); return land().kindAt(x, z, w.base(x, z), hypot(a, c) / 6); },
    uniforms(w) { const { D } = land(), M = new Uint8Array(GN * GN * 4), q = v => clamp(v / 32 + .5) * 255 + .5; for (let o = 0; o < GN * GN; o++) { M[o * 4] = q(D.road[o]); M[o * 4 + 1] = q(D.rail[o]); M[o * 4 + 2] = q(D.water[o]); M[o * 4 + 3] = D.hard[o] * 255; } const t = new THREE.DataTexture(M, GN, GN, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; w.tx.ways = t; const K = trackFor(id), mouths = []; for (const q of K.works) if (q.kind === 'tunnel') for (const [s, e] of [[q.s0, 0], [q.s1, PI]]) { const o = K.at(s); mouths.push(new THREE.Vector4(...o.p, atan2(o.t[2], o.t[0]) + e)); } while (mouths.length < 8) mouths.push(new THREE.Vector4(0, -9e3, 0, 0)); return { uPav: { value: t }, uMouth: { value: mouths } }; },
    async after(w, G) { w.shaderText = G; w.own = new Waters(w, trackFor(id), G); if (id === 'mountain') w.sea = new Lake(w, trackFor(id).land); }, ...more };
}
const houseColour = [[.52, .44, .34], [.30, .13, .085], [.56, .55, .52]];
/* a stone church, a chalet, a station building, a goods shed: recipes for barn.js */
const CHURCH = [{ id: 'nave', name: 'Church, 13th century', price: 1450000, mat: 'brick', roof: 'timber', make: ['house', 0, 0, 19, 8.6, 6.2, 4.6, [.36, .33, .27], [.115, .115, .125], [[-7, 1.1, 1.6, 4.6], [-3.4, 1.1, 1.6, 4.6], [.2, 1.1, 1.6, 4.6], [3.8, 1.1, 1.6, 4.6], [7, 1.1, 1.6, 4.6]]] },
  { id: 'tower', name: 'Church tower', price: 900000, mat: 'brick', make: ['house', -12, 0, 5.2, 5.2, 15.5, .4, [.36, .33, .27], [.2, .2, .2], [[-.6, 1.2, 11.5, 13.8], [-.4, .8, 5, 7]]] }, { id: 'spire', name: 'Spire', price: 260000, mat: 'timber', make: ['cyl', -12, 15.2, 16.4, 0, 2.9, 6, [.10, .11, .115], 11] }];
const chalet = k => [{ id: 'chalet', name: 'Chalet', price: 510000, mat: 'timber', roof: 'timber', make: ['house', 0, 0, 11.5, 9, 4.8, 3, [[.255, .135, .065], [.30, .175, .09], [.215, .105, .05]][k], [.145, .125, .11], [[-4.6, 1.2, 1, 2.2], [-2, 1, 0, 2.1], [.8, 1.2, 1, 2.2], [3.4, 1.2, 1, 2.2], [-4.6, 1.2, 3.3, 4.3], [-1.4, 1.2, 3.3, 4.3], [2.4, 1.2, 3.3, 4.3]]] },
  { id: 'plinth', name: 'Cellar', price: 60000, mat: 'brick', make: ['house', 0, 0, 11.9, 9.4, .7, .14, [.44, .42, .38], [.4, .38, .34]] }, { id: 'stack', name: 'Chimney', price: 7000, mat: 'brick', make: ['house', 2.6, 1.4, .9, .9, 8.2, .1, [.42, .40, .37], [.2, .2, .2]] }];
const STATION = [{ id: 'station', name: 'Station building', price: 780000, mat: 'brick', roof: 'timber', make: ['house', 0, 0, 22, 7.5, 4.3, 2.9, [.345, .150, .090], [.12, .125, .14], [[-9.5, 1.3, 1, 2.9], [-7, 1.3, 1, 2.9], [-4.4, 1.5, 0, 2.6], [-1.4, 1.3, 1, 2.9], [1.4, 1.3, 1, 2.9], [4, 1.5, 0, 2.6], [7.4, 1.3, 1, 2.9]]] }, { id: 'stack', name: 'Chimney', price: 7000, mat: 'brick', make: ['house', -5, 0, 1.4, .9, 8.6, .15, [.30, .13, .08], [.2, .1, .08]] }, { id: 'stack2', name: 'Other chimney', price: 7000, mat: 'brick', make: ['house', 6, 0, 1.4, .9, 8.6, .15, [.30, .13, .08], [.2, .1, .08]] }];
const SHED = [{ id: 'shed', name: 'Goods shed', price: 340000, roof: 'sheet', make: ['house', 0, 0, 34, 12, 5.6, 3, [.20, .235, .22], [.23, .235, .24], [[-14, 4, 0, 4.2], [-4, 4, 0, 4.2], [8, 4, 0, 4.2]]] }];

/* rows of buildings along a road: [road, from, to, spacing, set back, sides] in metres along it */
function along(land, name, a, b, gap, back, seed, sides = [1, -1]) {
  const R = land.roads.find(r => r.name === name), r = RNG(seed), O = [], n = R.pts.length; let s = 0; const at = [0]; for (let i = 1; i < n; i++) at.push(s += hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1]));
  for (const e of sides) for (let u = a + r() * gap * .5; u < b; u += gap * (.85 + r() * .5)) { let i = 1; while (i < n - 1 && at[i] < u) i++; const [x0, z0] = R.pts[i - 1], [x1, z1] = R.pts[i], l = hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, d = R.w + back * (.85 + r() * .4), x = x1 - tz * d * e, z = z1 + tx * d * e; O.push([x, z, atan2(tz, tx) + (e > 0 ? PI : 0) + (r() - .5) * .16]); } return O;
}
const level = (land, x, z, a, r = 7) => { let lo = 1e9, hi = -1e9; for (let k = 0; k < 6; k++) { const h = land.sample(land.g.V, x + cos(k + a) * r, z + sin(k + a) * r); lo = min(lo, h); hi = max(hi, h); } return [lo, hi]; };
function settle(land, L, need, ox = []) { const o = {}, c = land.L.crossing.p; return L.filter(([x, z, a]) => { if (hypot(x - c[0], z - c[2]) < 52) return false; /* the crossing is left in the open */ land.way(x, z, o); const [lo, hi] = level(land, x, z, a); return o.road > 4 && o.rail > 20 && o.water > 10 && hi - lo < need && !ox.some(q => hypot(q[0] - x, q[1] - z) < 13) && ox.push([x, z]); }).map(([x, z, a]) => [x, level(land, x, z, a)[0] + .35, z, a]); }
function build(w, H, groups) { for (const [parts, list, id] of groups) { if (!list.length) continue; const m = H.mk(H.drawn(parts), list, -4200); w.props.push(m); list.forEach(([x, y, z, a], i) => H.B.add({ id: id + i, x, y, z, a, home: true, parts, hide: H.off(m, i) })); } }

DEF['t-field'] = entry('field', { n: 0, open: 2100, say: ['Flattening the field', 'Planting hedges', 'Mowing the verge', 'Laying track'],
  glsl: { farm: WAYS, defines: { SHZ: '2048.' } },
  forest(u, v, x, z, h, sl, pn) { const n = pn(u * 9, v * 9, 9, 31) + .4 * pn(u * 23, v * 23, 23, 32), X = x < 2048 ? x : x - T; return max(ss(.34, .44, n), ss(11, 24, h + 16 * n) * .9) * (1 - ss(.62, .85, sl)) * ss(170, 260, hypot(X - 530, z - 480)); },
  farms(w) { const land = trackFor('field').land, F = []; for (const [x, z, a] of [[-1180, 210, .4], [1128, -440, 2.2], [262, -480, .2], [-330, 420, 1.3], [1010, 1290, .3], [-420, 1380, 2.7], [-1250, 1500, 1], [560, -1650, .9], [-300, -1560, 2], [1840, 900, 1.2], [-900, -620, .7], [-1880, 600, 2.4]]) { const [lo] = level(land, x, z, a, 28); F.push([x, lo + .7, z, a]); } return F; },
  props(w, H) { const land = trackFor('field').land, K = trackFor('field'), ox = [], h = K.halt, m = K.at((h.s0 + h.s1) / 2), church = settle(land, [[478, 452, .1]], 3, ox); ox.push([478 - 12, 452]);
    const V = settle(land, [...along(land, 'Station Road', 560, 1100, 25, 13, 5), ...along(land, 'Mill Lane', 20, 330, 27, 12, 6), ...along(land, 'Far Lane', 20, 260, 27, 12, 7), ...along(land, 'Station Road', 840, 960, 30, 12, 9)], 2.4, ox);
    const st = [m.p[0] + m.r[0] * h.side * 13, m.p[2] + m.r[2] * h.side * 13, atan2(m.t[2], m.t[0]) + PI], sh = K.points[0].to, q = sh.at(sh.length - 150);
    build(w, H, [...[0, 1, 2].map(k => [H.houseParts(k), V.filter((_, i) => i % 3 === k), 'v' + k + '-']), [CHURCH, church, 'ch'], [STATION, [[st[0], level(land, st[0], st[1], 0, 4)[0] + .5, st[1], st[2]]], 'st'], [SHED, [[q.p[0] + q.r[0] * 12, level(land, q.p[0] + q.r[0] * 12, q.p[2] + q.r[2] * 12, 0, 6)[0] + .3, q.p[2] + q.r[2] * 12, atan2(q.t[2], q.t[0])]], 'sh']]); } });
DEF['t-mountain'] = entry('mountain', { n: 20, thick: .82, wild: true, isle: true, farms: () => [], say: ['Raising the pass', 'Planting firs', 'Combing the meadows', 'Blasting the tunnels'],
  glsl: { land: PEAKS, decl: 'uniform vec4 uMouth[8];', cut: 'for(int i=0;i<8;i++){ vec4 m=uMouth[i]; vec3 d=vW-m.xyz; if(dot(d,d)>400.) continue; vec2 e=vec2(cos(m.w),sin(m.w)); float a=dot(d.xz,e), b=abs(d.z*e.x-d.x*e.y); if(a>-2.5&&a<16.&&b<2.66&&d.y>-1.&&d.y<(b<.01?5.3:2.5+2.8*sqrt(max(0.,1.-b*b/7.1)))) discard; } ', tint: '*(sp==1?vec3(1.9,1.18,.34):sp==2?vec3(1.42,1.36,1.18):vec3(1.))', defines: { SHZ: '2048.' } },
  forest(u, v, x, z, h, sl, pn, air) { const n = pn(u * 13, v * 13, 13, 31) + .5 * pn(u * 31, v * 31, 31, 32); const X = x < 2048 ? x : x - T, open = air ? ss(330, 130, hypot((X - 420) * .8, z - 760)) * .8 + ss(260, 90, hypot(X + 170, z + 420)) * .7 : 0; return ss(-.34, .0, n - open + ss(.25, .6, sl) * .32) * ss(1.5, 7, h) * (1 - ss(400, 540, h + 170 * n)) * (1 - ss(.85, 1.15, sl)); }, tree: (r, h) => r < .16 && h < 330 ? 1 : r < .22 && h < 160 ? 0 : 2,
  props(w, H) { const land = trackFor('mountain').land, K = trackFor('mountain'), ox = [], r = RNG(3), P = [...along(land, 'Lake road', 20, 420, 34, 14, 11), ...along(land, 'Lake road', 900, 1300, 60, 16, 12)]; for (const [x, z, n, R] of [[410, 760, 8, 170], [-170, -430, 7, 120], [560, -40, 4, 90], [-1240, -1330, 4, 90], [300, 1000, 4, 110]]) for (let i = 0; i < n; i++) { const a = r() * 6.28, d = R * (.3 + .7 * r()); P.push([x + cos(a) * d, z + sin(a) * d, 1.6 + (r() - .5) * .9]); }
    const V = settle(land, P, 5.5, ox), at = (s, side) => { const m = K.at(s), x = m.p[0] + m.r[0] * side, z = m.p[2] + m.r[2] * side; return [x, land.sample(land.g.V, x, z) + .3, z, atan2(m.t[2], m.t[0]) + (side < 0 ? PI : 0)]; };
    build(w, H, [...[0, 1, 2].map(k => [chalet(k), V.filter((_, i) => i % 3 === k), 'c' + k + '-']), [STATION, [at(90, 13), at(K.length - 60, -13)], 'st']]); } });

/* ---------- water ---------- */
const WV = G => `
#define TX(s,u) textureLod(s,u,0.)
#include <common>
#include <shadowmap_pars_vertex>
in vec3 flow; out vec3 vW; out vec3 vF; ${G.COMMON}
void main(){ vF=flow; vW=position; lay(vW.xz); ${G.SHADOWV} gl_Position=projectionMatrix*viewMatrix*worldPosition; }`;
const WF = G => `
#define TX(s,u) texture(s,u)
in vec3 vW; in vec3 vF; uniform highp sampler2DArray uMacro; ${G.SHADOWF}${G.COMMON}${G.haze}
void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; float t=uTime; bool run=vF.z>=0.; LAY=0.;
  vec2 a=vW.xz*(run?.11:.022)+vec2(t*.013,t*.009), b=vW.zx*(run?.17:.041)-vec2(t*.011,-t*.015); if(run){ a=vec2(vF.x*.16,vF.y*.028-t*.030*(1.+vF.z*5.)); b=vec2(vF.x*.31+.3,vF.y*.055-t*.055*(1.+vF.z*4.)); }
  vec4 n1=texture(uNoise,a), n2=texture(uNoise,b), n3=texture(uNoise,vW.xz*.0021+t*.0007); float am=run?.45+vF.z*1.6:.05+.09*n3.g*n3.g*2.; am*=1./(1.+dist*.0022); vec3 N=normalize(vec3((n1.b+n2.b-1.)*am,1.,(n1.a+n2.a-1.)*am));
  float dp=vW.y-height(vW.xz); if(run) dp=.35+1.3*smoothstep(1.,.45,abs(vF.x)/6.5); float cl=cloudSh(vW.xz), sh=min(treeSh(vW.xz),dynSh())*cl*ground(vW.xz).z;
  vec3 deep=run?vec3(.030,.082,.070):vec3(.012,.066,.078), shal=vec3(.115,.190,.140); vec3 L=uSunC*max(uSun.y,0.)*sh+uSkyC; vec3 c=mix(shal,deep,1.-exp(-max(dp,0.)*(run?1.1:.42)))*L;
  vec3 R=reflect(V,N); R.y=abs(R.y)+.015; float F=.02+.98*pow(1.-max(dot(-V,N),0.),5.); vec3 sk=skyGrad(normalize(R)); 
#if MAP == 20
  if(!run){ /* the mountains in the lake: a coarse walk along the mirrored ray through the height map */
    vec3 r=normalize(R), q=vW; float st=34., hit=0.; for(int i=0;i<15;i++){ q+=r*st; st*=1.27; lay(q.xz); if(height(q.xz)>q.y){ hit=1.; break; } } if(hit>0.){ vec3 a0=q-r*st*.787, b0=q; for(int i=0;i<3;i++){ vec3 m=(a0+b0)*.5; if(height(m.xz)>m.y) b0=m; else a0=m; } vec4 gn=ground(b0.xz); vec3 GN=vec3(gn.x,sqrt(max(.01,1.-gn.x*gn.x-gn.y*gn.y)),gn.y); vec3 m=textureLod(uMacro,vec3(b0.xz/4096.,LAY),2.).rgb; m=mix(m,vec3(.045,.055,.028),smoothstep(.15,.6,gn.w)*.8); sk=haze(m*(uSunC*max(dot(GN,uSun),0.)*gn.z*cloudSh(b0.xz)+uSkyC*(.6+.4*GN.y)),b0); } LAY=0.; }
#endif
  c=mix(c,sk*(.55+.45*cl),F); float g=max(dot(normalize(uSun-V),N),0.); c+=uSunC*sh*pow(g,run?180.:420.)*(run?1.2:2.4);
  float fo=run?smoothstep(.62-vF.z*1.1,.95-vF.z*.9,n1.g*.55+n2.r*.65):smoothstep(.55,.0,dp+(n1.g-.5)*.55)*smoothstep(.35,.6,n2.g+.12)*.8; if(run) fo=max(fo,smoothstep(.80,1.02,abs(vF.x)/6.5+(n2.g-.5)*.5)*.6); c=mix(c,vec3(.80,.86,.88)*L*.62,clamp(fo,0.,1.));
  float al=run?clamp(.72+vF.z*2.+fo,0.,1.):smoothstep(-.05,.9,dp+fo*.4); gl_FragColor=vec4(haze(c,vW),al);${G.OUT}}`;
class Waters {
  constructor(w, L, G) {
    this.w = w; const land = L.land, R = land.river, P = [], F = [], I = [], hw = R.w + 1.6; let run = 0;
    R.pts.forEach(([x, z, y], i) => { const a = R.pts[max(0, i - 1)], b = R.pts[min(R.pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l, fall = clamp((a[2] - b[2]) / l * 1.4); if (i) run += hypot(x - a[0], z - a[1]); for (const e of [-1, 0, 1]) { P.push(x - tz * hw * e, y + .02 - abs(e) * .05, z + tx * hw * e); F.push(e * hw, run, fall); } if (i) { const o = i * 3; I.push(o - 3, o - 2, o, o - 2, o + 1, o, o - 2, o - 1, o + 1, o - 1, o + 2, o + 1); } });
    if (L.id === 'mountain') { const n = 34, x0 = -1100, x1 = 800, z0 = 880, z1 = 1960, b = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { P.push(x0 + (x1 - x0) * i / n, 0, z0 + (z1 - z0) * j / n); F.push(0, 0, -1); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let wet = false; for (let v = 0; v <= 8 && !wet; v++) for (let u = 0; u <= 8; u++) if (land.sample(land.g.V, x0 + (x1 - x0) * (i + u / 8) / n, z0 + (z1 - z0) * (j + v / 8) / n) < .3) { wet = true; break; } if (!wet) continue; const o = b + j * (n + 1) + i; I.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I); g.computeBoundingSphere();
    const u = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), w.U), m = this.mesh = new THREE.Mesh(g, G.SM({ vertexShader: WV(G), fragmentShader: WF(G), uniforms: u, lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.receiveShadow = true; m.renderOrder = 21; w.group.add(m);
  }
  update() { }
  dispose() { }
}
/* the lake as jet/water.js and the loose things know a sea: flat, at height zero, only where the lake is */
class Lake {
  constructor(w, land) { this.w = w; this.land = land; const flat = { set() { }, height: (x, z) => this.level(x, z) }; this.O = { waves: flat, foam() { }, disturb() { } }; this.water = new Water(this, w); this.live = 0; }
  /* what jet/water.js asks for a wreck in the water; loose pieces use float() */
  settime() { } height(x, z) { return this.level(x, z); } surface(x, z, o) { o.h = this.level(x, z); o.sx = o.sz = 0; return o; } flow(x, z, o) { o[0] = o[2] = 0; return o; }
  level(x, z) { return z > 850 && z < 2000 && x > -1200 && x < 900 && this.w.base(x, z) < 0 ? 0 : -1e4; }
  start() { } disturb() { } foam() { } calm() { }
  float(p, v, w, a, dt, buoy) { const h = this.level(p[a], p[a + 2]) - p[a + 1]; if (h < 0) return false; const s = min(1, h * 3 + .1), sp = hypot(v[a], v[a + 1], v[a + 2]), k = Math.exp(-dt * s * (1.6 + sp * .5)); v[a] *= k; v[a + 2] *= k; v[a + 1] = v[a + 1] * k + 9.81 * buoy * s * dt; const q = Math.exp(-dt * 2.5 * s); w[a] *= q; w[a + 1] *= q; w[a + 2] *= q; return true; }
  update() { }
  dispose() { }
}
