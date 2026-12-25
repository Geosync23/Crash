// What the eye makes of a fast rotor: each blade drags a fading smear over the arc it swept while the shutter was open,
// and the tail fan melts into a disc. In slow motion the arcs shrink to nothing and only the real blades are left.
import { retire } from '../spare.js';
import * as THREE from 'three';
import { FAN } from './dolphin-airframe.js';
const SEG = 10, SHUT = 1 / 45; // seconds of smear at full speed
export class Blur {
  constructor(J, scene) {
    this.J = J; const nb = J.blades.length, n = nb * (SEG + 1) * 3, m = 40; this.n = n; this.p = new Float32Array((n + m * 2) * 3); this.a = new Float32Array((n + m * 2) * 2); const ix = [];
    for (let b = 0; b < nb; b++) for (let i = 0; i < SEG; i++) for (let k = 0; k < 2; k++) { const o = b * (SEG + 1) * 3 + i * 3 + k; ix.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } for (let i = 0; i < m; i++) { const o = n + i * 2, q = n + (i + 1) % m * 2; ix.push(o, o + 1, q, o + 1, q + 1, q); } this.m = m;
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', this.P = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('al', this.A = new THREE.BufferAttribute(this.a, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec2 al;varying vec2 v;void main(){v=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){vec3 c=v.y>.86?mix(vec3(.62,.1,.07),vec3(.7,.42,.08),step(.93,v.y)):vec3(.1,.11,.115);gl_FragColor=vec4(c,v.x);}' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }
  update(F, speed, ox, oy, oz) { // speed: simulated seconds per real second
    const { J, p, a, n, m } = this, P = J.S.p, T = J.top * 3, B = J.bot * 3, w = F.nr * 36.6, arc = Math.min(1.35, Math.abs(w) * SHUT * speed); this.mesh.visible = arc > .06 && speed > .1; if (!this.mesh.visible) return; this.mesh.position.set(ox, oy, oz); let X = P[T] - P[B], Y = P[T + 1] - P[B + 1], Z = P[T + 2] - P[B + 2]; const l = Math.hypot(X, Y, Z) || 1; X /= l; Y /= l; Z /= l; const sg = Math.sign(w) || 1;
    J.blades.forEach((q, b) => { const live = q.live, at = [1, Math.max(1, Math.min(6, live)), Math.max(1, live)].map(s => { const k = q.st[s]; return [0, 1, 2].map(j => (P[k[0] * 3 + j] + P[k[1] * 3 + j]) / 2 - P[T + j]); }); for (let i = 0; i <= SEG; i++) { const u = i / SEG, t = u * arc * sg, c = Math.cos(t), s = Math.sin(t), f = live < 2 ? 0 : (1 - u) ** 1.5 * .34 * Math.min(1, arc * 1.6); for (let k = 0; k < 3; k++) { const [x, y, z] = at[k], d = (x * X + y * Y + z * Z) * (1 - c), o = (b * (SEG + 1) * 3 + i * 3 + k), e = o * 3; p[e] = P[T] - ox + x * c + (Y * z - Z * y) * s + X * d; p[e + 1] = P[T + 1] - oy + y * c + (Z * x - X * z) * s + Y * d; p[e + 2] = P[T + 2] - oz + z * c + (X * y - Y * x) * s + Z * d; a[o * 2] = f * (k ? 1 : .5); a[o * 2 + 1] = k / 2; } } });
    const D = J.duct, on = !F.gone && (!F.noFan || F.stuck) ? .34 * Math.min(1, speed) : 0, N = D.inR.length; for (let i = 0; i < m; i++) { const h = i / m * N - .5, k = Math.floor(h + N) % N, k2 = (k + 1) % N, u = h - Math.floor(h); for (let r = 0; r < 2; r++) { const o = n + i * 2 + r, f = r ? .97 : .2; for (let j = 0; j < 3; j++) { const c = (P[J.fanAx[0] * 3 + j] + P[J.fanAx[1] * 3 + j]) / 2, e = (q => (P[D.inR[q] * 3 + j] + P[D.inL[q] * 3 + j]) / 2), v = e(k) * (1 - u) + e(k2) * u; p[o * 3 + j] = c + (v - c) * f - [ox, oy, oz][j]; } a[o * 2] = on; a[o * 2 + 1] = 0; } }
    this.P.needsUpdate = this.A.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); retire(this.mesh.material); }
}
