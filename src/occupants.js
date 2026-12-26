/* The two people in a car of the cars mode: src/people/body.js hung on the nodes of the ragdolls in car.js. Ten meshes each, cheaper than the balls and tubes of the
   test dummies they replace. Only the picture: weights, belts and joints are as before.
     const P = new Occupants(car, carNumber, add)     add(geometry, material, castsShadow) -> Mesh, already in the scene
     P.update(positions)                              after every step of the physics        P.hide(k)   whose eyes the camera has: that head is left out */
import * as THREE from 'three';
import { look, figure, frame, REACH, SEAT } from './people/figure.js';
const SHAPES = new Map(), LONG = REACH(SEAT), LIMBS = [['uaR', 'sr', 'er'], ['faR', 'er', 'hr'], ['thR', 'pr', 'kr'], ['shR', 'kr', 'fr'], ['uaL', 'sl', 'el'], ['faL', 'el', 'hl'], ['thL', 'pl', 'kl'], ['shL', 'kl', 'fl']], SIZE = 1.05, NOD = .21; /* the neck of the ragdoll leans forward, the face does not */
const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true }); PAINT.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm;varying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM=rm;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vRM.y;'); }; PAINT.customProgramCacheKey = () => 'occupant';
/* shapes are kept: the same two people sit in car number n every time */
const shapes = who => { let q = SHAPES.get(who); if (!q) { const F = figure(look(who, { hat: '', scarf: '' }), SEAT, 0); q = {}; for (const k in F) { q[k] = F[k].geometry(); q[k].userData.keep = true; } SHAPES.set(who, q); } return q; };
const F4 = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], set = (m, [X, Y, Z, O]) => { const e = m.matrix.elements; e[0] = X[0]; e[1] = X[1]; e[2] = X[2]; e[4] = Y[0]; e[5] = Y[1]; e[6] = Y[2]; e[8] = Z[0]; e[9] = Z[1]; e[10] = Z[2]; e[12] = O[0]; e[13] = O[1]; e[14] = O[2]; m.matrixWorldNeedsUpdate = true; };
export class Occupants {
  constructor(car, n, add) {
    this.list = car.T.dummies.map((d, k) => { const G = shapes(n * 2 + k + 11), N = {}; for (const e in d.nodes) N[e] = (d.nodes[e] + car.n0) * 3; const M = {}; for (const e in G) { M[e] = add(G[e], PAINT, true); M[e].matrixAutoUpdate = false; } return { N, M }; });
  }
  hide(k) { this.list.forEach((q, i) => { q.M.he.visible = i !== k; }); }
  update(P) {
    const at = n => [P[n], P[n + 1], P[n + 2]], mid = (a, b) => [0, 1, 2].map(i => (P[a + i] + P[b + i]) / 2), unit = v => { const l = Math.hypot(...v) || 1; return v.map(e => e / l); }, less = (a, b) => a.map((v, i) => v - b[i]);
    for (const { N, M } of this.list) {
      const top = mid(N.sl, N.sr), hip = mid(N.pl, N.pr), side = unit(less(at(N.sr), at(N.sl))), hips = unit(less(at(N.pr), at(N.pl))), T = frame(top, hip, side, SEAT.shoulder, SIZE, F4); T[3][0] = hip[0]; T[3][1] = hip[1]; T[3][2] = hip[2]; set(M.to, T); /* the head turns about the top of the neck; the ragdoll lets it wander further than a neck is long */ const neck = [0, 1, 2].map(i => hip[i] + T[1][i] * .495 + T[0][i] * .004), up = unit(less(at(N.hd), neck));
      const H = frame(at(N.hd), at(N.sp), side, 1, 1, F4), c = Math.cos(NOD), s = Math.sin(NOD); { const X = unit(H[0]), Y = unit(H[1]); for (let i = 0; i < 3; i++) { H[0][i] = (X[i] * c + Y[i] * s) * SIZE; H[1][i] = (Y[i] * c - X[i] * s) * SIZE; H[2][i] *= SIZE; H[3][i] = neck[i] + up[i] * .145; } } set(M.he, H);
      for (const [k, a, b] of LIMBS) set(M[k], frame(at(N[a]), at(N[b]), k[0] === 't' || k[0] === 's' ? hips : side, LONG[k.slice(0, 2)], SIZE, F4));
    }
  }
}
