// Volumetric smoke and fire. The same puffs the card renderer draws are gathered into a 3D grid of density, heat and
// brightness; sunlight is swept through the grid so smoke shades itself; then the grid is ray-marched against the scene
// depth at reduced resolution and blended back with a depth-aware upsample.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const V = 'out vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec2 uNF; float lin(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }`;
const MARCH = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 u; out vec4 o; uniform sampler3D tG, tN; uniform vec3 uO, uS, uC, uSun, uSunC, uSky; uniform vec4 uA, uB, uF; uniform float uT; ${DEPTH}
const vec3 SMOG=vec3(.045,.040,.038), DUST=vec3(.40,.30,.19), VAP=vec3(.90,.87,.84);
void main(){ o=vec4(0.); vec2 q=u*2.-1.; vec3 f=uF.xyz, r=f+uA.xyz*q.x+uB.xyz*q.y; float L=length(r); vec3 d=r/L; float far=lin(texture(tDepth,u).r)*L;
  vec3 a=(uO-uC)/d, b=(uO+uS-uC)/d, lo=min(a,b), hi=max(a,b); float t0=max(max(max(lo.x,lo.y),lo.z),.3), t1=min(min(min(hi.x,hi.y),hi.z),far); if(t1<=t0) return;
  float dt=max((t1-t0)/float(STEPS),.12), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float t=t0+dt*j, T=1.; vec3 c=vec3(0.); float mu=dot(d,uSun), ph=.62+.9*pow(max(mu,0.),5.);
  for(int i=0;i<STEPS;i++){ if(t>t1||T<.03) break; vec3 p=uC+d*t, g=(p-uO)/uS; vec4 s=textureLod(tG,g,0.); if(s.r+s.g>.006){
      vec3 w=vec3(p.x-uT*1.1,p.y-uT*1.7,p.z+uT*.7); vec4 n=textureLod(tN,w*.105,0.), m=textureLod(tN,w*.37+n.rgb*.12-vec3(0.,uT*.12,0.),0.); s=textureLod(tG,g+(n.gba-.5)*1.5/uS,0.); float e=n.r*.40+m.r*.38; if(t<70.) e+=.22*textureLod(tN,w*1.15+m.gba*.2,0.).r; else e+=.11; e=clamp((e-.52)*2.1+.5,0.,1.); float hh=s.g*4.; hh=hh/(1.+hh*.95);
      float den=max(s.r*4.*(.3+1.2*e)-(1.-e)*.26,0.)*smoothstep(0.,.05,s.r), heat=clamp(hh*1.55-(1.-e)*1.25,0.,1.);
      den*=smoothstep(3.,20.,t)*.72; heat*=smoothstep(.5,3.,t); float ext=(den*.55+heat*.55); if(ext>.001){ float al=s.b/max(s.r*4.,.02); al=clamp(al,0.,1.); vec3 alb=al<.33?mix(SMOG,DUST,smoothstep(.06,.31,al)):mix(DUST,VAP,smoothstep(.33,.85,al));
        vec3 li=uSunC*s.a*ph+uSky*(.55+.45*g.y); li+=vec3(1.,.36,.09)*min(hh,1.)*1.1; vec3 em=mix(vec3(.55,.05,.004),vec3(1.05,.32,.045),smoothstep(.06,.40,heat)); em=mix(em,vec3(1.6,.92,.36),smoothstep(.5,1.,heat))*1.3;
        float k=exp(-ext*dt); vec3 src=(alb*li*den*.55+em*heat*.55)/ext; c+=T*src*(1.-k); T*=k; } }
    t+=dt; }
  o=vec4(c,1.-T); }`;
const BLEND = /* glsl */`
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tScene, tVol; uniform vec2 uPx; ${DEPTH}
void main(){ float z=lin(texture(tDepth,u).r); vec4 s=vec4(0.); float w=0.; vec2 q=u/uPx-.5, f=fract(q); vec2 b=(floor(q)+.5)*uPx;
  for(int y=-1;y<3;y++) for(int x=-1;x<3;x++){ vec2 v=b+vec2(x,y)*uPx, d=vec2(x,y)-f; float zz=lin(texture(tDepth,v).r), k=exp(-dot(d,d)*.75)/(.02+abs(zz-z)/max(z,1.)*6.); s+=texture(tVol,v)*k; w+=k; }
  s/=w; vec4 c=texture(tScene,u); o=vec4(c.rgb*(1.-s.a)+s.rgb,c.a); }`;

function noise3(N = 48) { // tileable: r soft billows, gba offsets
  const rnd = (() => { let s = 91; return () => (s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296; })(), A = new Uint8Array(N * N * N * 4), oct = [4, 8, 16].map(p => [p, Float32Array.from({ length: p * p * p * 4 }, rnd)]);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) for (let c = 0; c < 4; c++) { let v = 0, a = .56; for (const [p, G] of oct) { const X = x / N * p, Y = y / N * p, Z = z / N * p, i = X | 0, j = Y | 0, k = Z | 0; let u = X - i, w = Y - j, t = Z - k; u *= u * (3 - 2 * u); w *= w * (3 - 2 * w); t *= t * (3 - 2 * t); const g = (l, m, n) => G[(((k + n) % p * p + (j + m) % p) * p + (i + l) % p) * 4 + c], L = (m, n) => g(0, m, n) + (g(1, m, n) - g(0, m, n)) * u, M = n => L(0, n) + (L(1, n) - L(0, n)) * w, q = M(0) + (M(1) - M(0)) * t; v += (c ? q : 1 - Math.abs(q * 2 - 1)) * a; a *= .5; } A[o + c] = Math.max(0, Math.min(255, v * 262)); }
  const t = new THREE.Data3DTexture(A, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

export class Volume extends Pass {
  constructor(phone, sun) {
    super(); this.phone = phone; this.enabled = false; const [X, Y, Z] = this.n = phone ? [80, 28, 44] : [112, 40, 64], N = X * Y * Z; this.den = new Float32Array(N); this.hot = new Float32Array(N); this.alb = new Float32Array(N); this.lit = new Float32Array(N); this.px = new Uint8Array(N * 4); this.cell = [.5, .5, .5]; this.sun = sun.clone(); this.scale = phone ? .4 : .5; this.live = 0; this.cpu = 0;
    const t = this.tex = new THREE.Data3DTexture(this.px, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const v = () => new THREE.Vector3(), w = () => new THREE.Vector4();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); const M = (fs, uniforms, defines) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: V, fragmentShader: fs, uniforms, defines: defines || {}, depthTest: false, depthWrite: false, toneMapped: false });
    this.mm = M(MARCH, { tG: { value: t }, tN: { value: noise3() }, tDepth: { value: null }, uNF: { value: new THREE.Vector2(.25, 16000) }, uO: { value: v() }, uS: { value: new THREE.Vector3(1, 1, 1) }, uC: { value: v() }, uA: { value: w() }, uB: { value: w() }, uF: { value: w() }, uSun: { value: this.sun }, uSunC: { value: new THREE.Vector3(3.6, 2.7, 1.75) }, uSky: { value: new THREE.Vector3(.62, .72, .92) }, uT: { value: 0 } }, { STEPS: phone ? 28 : 52 });
    this.bm = M(BLEND, { tScene: { value: null }, tVol: { value: this.rt.texture }, tDepth: { value: null }, uNF: this.mm.uniforms.uNF, uPx: { value: new THREE.Vector2(1, 1) } }); this.quad = new FullScreenQuad(this.mm);
  }
  setSize(w, h) { this.rt.setSize(Math.max(2, w * this.scale | 0), Math.max(2, h * this.scale | 0)); this.bm.uniforms.uPx.value.set(1 / this.rt.width, 1 / this.rt.height); }
  // P: live puffs; focus: where the action is
  gather(P, focus, time) {
    const T0 = performance.now(), [X, Y, Z] = this.n, { den, hot, alb, cell } = this, U = this.mm.uniforms; let n = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], span = [.62 * X, 1.05 * Y, .62 * Z], c = [focus.x, focus.y, focus.z];
    for (const q of P) { const r = q.s * 1.2, w = [q.x, q.y, q.z]; let far = false; for (let k = 0; k < 3; k++) if (Math.abs(w[k] - c[k]) > span[k]) far = true; if (far) continue; n++; for (let k = 0; k < 3; k++) { if (w[k] - r < lo[k]) lo[k] = w[k] - r; if (w[k] + r > hi[k]) hi[k] = w[k] + r; } } this.live = n; if (!n) return;
    const O = [0, 0, 0], S = this.n; for (let k = 0; k < 3; k++) { let m = .3; const want = (hi[k] - lo[k]) / (S[k] - 4); while (m < want && m < 1.05) m *= 1.12; m = Math.min(m, 1.05); if (m > cell[k] || m < cell[k] * .75) cell[k] = m; let mid = (lo[k] + hi[k]) / 2; const half = S[k] * cell[k] / 2; if (hi[k] - lo[k] > half * 2) mid = Math.min(Math.max(c[k], lo[k] + half), hi[k] - half); O[k] = Math.floor((mid - half) / cell[k]) * cell[k]; }
    den.fill(0); hot.fill(0); alb.fill(0); const [a, b, d] = cell, XY = X * Y, mc = Math.max(a, b, d);
    for (const q of P) { const k = q.t / q.life; let R = q.s * 1.15, m = q.a * Math.min(1, k * 9) * (1 - k) ** 1.2; if (m < .004) continue; const R0 = R; R = Math.max(R, mc * 1.05); const z = (R0 / R) ** 2; m *= z ** .55 * 1.75 / Math.max(.45, R0) ** .75; const fire = q.kind === 4, h = fire ? m * (1 - k) * (R0 < 1 ? 4.4 : 2.6) : 0, s = fire ? m * k * .5 : m, L = (q.c[0] + q.c[1] + q.c[2]) / 3, px = (q.x - O[0]) / a - .5, py = (q.y - O[1]) / b - .5, pz = (q.z - O[2]) / d - .5, rx = R / a, ry = R / b, rz = R / d, x0 = Math.max(1, Math.ceil(px - rx)), x1 = Math.min(X - 2, Math.floor(px + rx)), y0 = Math.max(0, Math.ceil(py - ry)), y1 = Math.min(Y - 2, Math.floor(py + ry)), z0 = Math.max(1, Math.ceil(pz - rz)), z1 = Math.min(Z - 2, Math.floor(pz + rz)), sl = s * (fire ? .045 : L);
      for (let e = z0; e <= z1; e++) { const dz = (e - pz) / rz, A = 1 - dz * dz; for (let j = y0; j <= y1; j++) { const dy = (j - py) / ry, B = A - dy * dy; if (B <= 0) continue; let o = e * XY + j * X + x0; for (let i = x0; i <= x1; i++, o++) { const dx = (i - px) / rx, f = B - dx * dx; if (f <= 0) continue; const g = f * f; den[o] += s * g; alb[o] += sl * g; hot[o] += h * g; } } } }
    this.light(); const { lit, px } = this; for (let i = 0, o = 0; i < den.length; i++, o += 4) { const D = den[i]; if (D + hot[i] < .002) { px[o] = px[o + 1] = px[o + 2] = 0; px[o + 3] = lit[i] * 255; continue; } const q = D > 4 ? 4 / D : 1; px[o] = D * q * 63.7; px[o + 1] = hot[i] >= 4 ? 255 : hot[i] * 63.7; const l = alb[i] * q; px[o + 2] = l >= 1 ? 255 : l * 255; px[o + 3] = lit[i] * 255; }
    this.tex.needsUpdate = true; U.uO.value.set(...O); U.uS.value.set(X * a, Y * b, Z * d); U.uT.value = time % 600; this.cpu = this.cpu * .9 + (performance.now() - T0) * .1;
  }
  light() { // one pass from the sunward side, each layer reading the layer before it along the sun's slant
    const { den, lit, cell, sun } = this, [X, Y, Z] = this.n, XY = X * Y, s = sun.z > 0 ? 1 : -1, sz = Math.abs(sun.z), ox = sun.x / sz * cell[2] / cell[0], oy = sun.y / sz * cell[2] / cell[1], ix = Math.floor(ox), iy = Math.floor(oy), fx = ox - ix, fy = oy - iy, len = cell[2] / sz * .42, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
    for (let q = 0; q < Z; q++) { const z = s > 0 ? Z - 1 - q : q, o = z * XY, p = (z + s) * XY; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { let T = 1; if (q) { const u = x + ix, v = y + iy; if (u >= 0 && v >= 0 && u < X - 1 && v < Y - 1) { const k = p + v * X + u, D = den; T = lit[k] * a + lit[k + 1] * b + lit[k + X] * c + lit[k + X + 1] * d; const e = D[k] * a + D[k + 1] * b + D[k + X] * c + D[k + X + 1] * d; if (e > .002) T /= 1 + e * len + e * e * len * len * .5; } } lit[o + y * X + x] = T; } }
  }
  render(r, write, read) {
    if (!this.live) { this.needsSwap = false; return; } this.needsSwap = true; const c = this.cam, U = this.mm.uniforms, e = c.matrixWorld.elements, h = Math.tan(c.fov * Math.PI / 360), w = h * c.aspect; U.uC.value.setFromMatrixPosition(c.matrixWorld); U.uA.value.set(e[0] * w, e[1] * w, e[2] * w, 0); U.uB.value.set(e[4] * h, e[5] * h, e[6] * h, 0); U.uF.value.set(-e[8], -e[9], -e[10], 0); U.uNF.value.set(c.near, c.far);
    U.tDepth.value = this.bm.uniforms.tDepth.value = read.depthTexture; this.bm.uniforms.tScene.value = read.texture; this.quad.material = this.mm; r.setRenderTarget(this.rt); this.quad.render(r); this.quad.material = this.bm; r.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(r);
  }
}
