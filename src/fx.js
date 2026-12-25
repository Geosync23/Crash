// Sparks, smoke, fire, and tumbling fragments (glass shards and torn plastic/metal).
import * as THREE from 'three';
const R = Math.random, rr = (a, b) => a + (b - a) * R();

export class Sparks {
  constructor(scene, n = 5000) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.l = new Float32Array(n * 4); // life, max, width, tint
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('ip', this.ap = new THREE.InstancedBufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iv', this.av = new THREE.InstancedBufferAttribute(this.v, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('il', this.al = new THREE.InstancedBufferAttribute(this.l, 4).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uE: { value: .016 } }, vertexShader: `uniform float uE;attribute vec3 ip,iv;attribute vec4 il;varying vec4 c;varying vec2 q;void main(){float k=il.x/max(il.y,.001);if(il.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec4 a=viewMatrix*vec4(ip,1.);vec3 d=(viewMatrix*vec4(iv,0.)).xyz*uE;float L=length(d);if(L<.012)d=vec3(0.,.012,0.);if(L>.6)d*=.6/L;vec3 s=normalize(cross(d,a.xyz)+1e-5);float w=il.z*(1.+max(0.,-a.z)*.05);vec3 p=a.xyz-d*position.y+s*position.x*w;q=position.xy;
      vec3 hot=mix(vec3(1.,.25,.04),vec3(1.,.78,.42),k);if(il.w>.5)hot=mix(vec3(.3,.5,1.),vec3(.8,.9,1.),k);c=vec4(hot*(1.6+5.5*k*k),1.);gl_Position=projectionMatrix*vec4(p,1.);}`, fragmentShader: 'varying vec4 c;varying vec2 q;void main(){float a=(1.-q.x*q.x)*(1.-q.y*.85);gl_FragColor=vec4(c.rgb*a,1.);}' }));
    this.m.frustumCulled = false; this.m.renderOrder = 9; scene.add(this.m); this.live = 0;
  }
  add(x, y, z, vx, vy, vz, life, w = .0045, tint = 0) { if (this.tap && !this.inner) this.tap(x, y, z, vx, vy, vz, life, w, tint); const i = this.i = (this.i + 1) % this.n, a = i * 3, b = i * 4; this.p[a] = x; this.p[a + 1] = Math.max(.01, y); this.p[a + 2] = z; this.v[a] = vx; this.v[a + 1] = vy; this.v[a + 2] = vz; this.l[b] = this.l[b + 1] = life; this.l[b + 2] = w; this.l[b + 3] = tint; }
  burst(x, y, z, vx, vy, vz, n, spread, tint = 0) { for (let i = 0; i < n; i++) { const a = R() * 6.283, u = R() * 2 - 1, s = Math.sqrt(1 - u * u), k = spread * R() ** .6; this.add(x, y, z, vx * rr(.4, 1.1) + Math.cos(a) * s * k, vy * rr(.4, 1) + Math.abs(u) * k * .9 + .4, vz * rr(.4, 1.1) + Math.sin(a) * s * k, rr(.25, 1.1) * (R() < .1 ? 1.8 : 1), rr(.003, .007), tint); } }
  step(dt, statics) {
    const { p, v, l, n } = this, dr = Math.exp(-dt * 1.1); let live = 0; this.inner = true;
    for (let i = 0; i < n; i++) { const b = i * 4; if (l[b] <= 0) continue; live++; l[b] -= dt; const a = i * 3; v[a] *= dr; v[a + 2] *= dr; v[a + 1] = v[a + 1] * dr - 9.8 * dt; p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt; if (p[a + 1] < .008) { p[a + 1] = .008; if (v[a + 1] < -1.2 && R() < .3 && l[b] > .15) for (let k = 0; k < 2; k++) this.add(p[a], .01, p[a + 2], v[a] * .4 + rr(-1, 1), rr(.5, 1.6), v[a + 2] * .4 + rr(-1, 1), .18, .003); v[a + 1] *= -rr(.25, .5); v[a] *= .75; v[a + 2] *= .75; } }
    this.inner = false; this.live = live; this.ap.needsUpdate = this.av.needsUpdate = this.al.needsUpdate = true; this.m.visible = live > 0;
  }
  exposure(ts) { this.m.material.uniforms.uE.value = Math.min(.016, .0025 + ts * .2); } // short shutter in slow motion: streaks become dots
  clear() { this.l.fill(0); }
}

// kinds: 0 dust, 1 tyre smoke, 2 steam, 3 black smoke, 4 fire
const KIND = [[[.42, .39, .35], .34, 1.5, 2.2, 1.0], [[.72, .72, .74], .26, 1.8, 2.8, .7], [[.85, .9, .92], .2, 1.5, 2.6, -1.2], [[.035, .033, .032], .62, 2.4, 3.6, -1.7], [[1, .5, .15], .9, .55, 1.1, -3.2]];
export const thick = { k: 1 }; /* graphics settings: how dense smoke is drawn, cards and volume alike */
export class Smoke {
  constructor(scene, n = 700) {
    this.n = n; this.P = []; const g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(n * 4); this.b = new Float32Array(n * 4); this.c = new Float32Array(n * 4); const A = (k, x) => { const t = new THREE.InstancedBufferAttribute(x, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); return t; }; this.at = [A('ia', this.a), A('ib', this.b), A('ic', this.c)];
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { fogC: { value: scene.fog.color } }, vertexShader: 'attribute vec4 ia,ib,ic;varying vec2 q;varying vec4 c;varying vec4 e;varying float gy;void main(){q=position.xy;c=ic;e=ib;float s=sin(ib.x),k=cos(ib.x);vec4 v=viewMatrix*vec4(ia.xyz,1.);v.xy+=mat2(k,s,-s,k)*position.xy*ia.w;gy=ia.y;gl_Position=projectionMatrix*v;}', fragmentShader: `varying vec2 q;varying vec4 c;varying vec4 e;varying float gy;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){float r=length(q);if(r>1.)discard;vec2 p=q*1.7+e.z;float f=n(p)*.5+n(p*2.3+e.y)*.3+n(p*5.1-e.y)*.2;float d=smoothstep(1.,.15,r+(.55-f)*1.1);float a=d*c.a;float lit=.55+.55*clamp(q.y*.5+.5+(f-.5),0.,1.);vec3 k=c.rgb*lit;float gl=0.;
      if(e.w>0.){float t=clamp(d*1.5*e.w-(1.-f)*.75,0.,1.);k=mix(vec3(.03,.02,.015),vec3(1.,.15,.02)*1.5,smoothstep(.05,.35,t));k=mix(k,vec3(1.,.42,.08)*2.8,smoothstep(.3,.6,t));k=mix(k,vec3(1.,.72,.32)*4.5,smoothstep(.6,.95,t));a=clamp(d*1.6,0.,1.)*c.a;}
      gl_FragColor=vec4(k*a,a*(1.-min(e.w,1.)*.35));}` })); this.m.frustumCulled = false; this.m.renderOrder = 8; scene.add(this.m);
  }
  add(kind, x, y, z, vx, vy, vz, size = .3, o = {}) { const K = KIND[kind], life = K[2] * rr(.7, 1.35) * (o.life || 1); const e = { kind, x, y, z, vx, vy, vz, s: size * rr(.7, 1.3), g: K[3] * (o.grow || 1), a: K[1] * (o.a || 1), t: 0, life, r: R() * 6, w: rr(-.7, .7), sd: R() * 40, up: -K[4], c: o.c || K[0] }; if (this.tap) this.tap(e); this.push(e); }
  push(e) { if (this.P.length >= this.n) this.P.shift(); this.P.push(e); }
  advance(dt) { const P = this.P; for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.t += dt; if (q.t > q.life) { P[i] = P[P.length - 1]; P.pop(); continue; } const d = Math.exp(-dt * 2.4); q.vx *= d; q.vz *= d; q.vy = q.vy * d + q.up * .9 * dt; q.x += q.vx * dt; q.y = Math.max(q.s * .25, q.y + q.vy * dt); q.z += q.vz * dt; q.s += q.g * dt * (1 - q.t / q.life) * .75; q.r += q.w * dt; } }
  step(dt, cam) {
    if (dt) this.advance(dt); const P = this.P;
    P.forEach(q => q.d = (q.x - cam.x) ** 2 + (q.y - cam.y) ** 2 + (q.z - cam.z) ** 2); P.sort((a, b) => b.d - a.d); const { a, b, c } = this;
    P.forEach((q, i) => { const k = q.t / q.life, o = i * 4, near = Math.min(1, Math.max(0, (Math.sqrt(q.d) - .5) / 1.6)); a[o] = q.x; a[o + 1] = q.y; a[o + 2] = q.z; a[o + 3] = q.s; b[o] = q.r; b[o + 1] = q.t * .6; b[o + 2] = q.sd; b[o + 3] = q.kind === 4 ? 1.25 * (1 - k) : 0; c[o] = q.c[0]; c[o + 1] = q.c[1]; c[o + 2] = q.c[2]; c[o + 3] = Math.min(Math.max(.9, q.a), q.a * thick.k) * Math.min(1, k * 9) * (1 - k) ** 1.3 * near; });
    this.g.instanceCount = P.length; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, P.length * 4); t.needsUpdate = true; } this.m.visible = P.length > 0;
  }
  clear() { this.P.length = 0; }
}

// Fragments behave as thin rigid discs: lowest rim point collides, so they tumble, skitter and settle flat.
export class Fragments {
  constructor(n) { this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.w = new Float32Array(n * 3); this.q = new Float32Array(n * 4); this.r = new Float32Array(n); this.th = new Float32Array(n); this.on = new Uint8Array(n); this.still = new Float32Array(n); this.awake = 0; }
  put(i, p, q, v, w, r, th = .003) { const a = i * 3; for (let k = 0; k < 3; k++) { this.p[a + k] = p[k]; this.v[a + k] = v[k]; this.w[a + k] = w[k]; } for (let k = 0; k < 4; k++) this.q[i * 4 + k] = q[k]; this.r[i] = r; this.th[i] = th; this.on[i] = 1; this.still[i] = 0; }
  step(dt, grid, W) {
    const { p, v, w, q, r, th, on, still, n } = this; let awake = 0;
    for (let i = 0; i < n; i++) {
      if (on[i] !== 1) continue; awake++; const a = i * 3, b = i * 4, dr = 1 - .35 * dt; v[a + 1] -= 9.81 * dt; v[a] *= dr; v[a + 1] *= dr; v[a + 2] *= dr; p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      const x = q[b], y = q[b + 1], z = q[b + 2], s = q[b + 3], hx = w[a] * dt / 2, hy = w[a + 1] * dt / 2, hz = w[a + 2] * dt / 2; let Q0 = x + hx * s + hy * z - hz * y, Q1 = y + hy * s + hz * x - hx * z, Q2 = z + hz * s + hx * y - hy * x, Q3 = s - hx * x - hy * y - hz * z; const l = 1 / Math.sqrt(Q0 * Q0 + Q1 * Q1 + Q2 * Q2 + Q3 * Q3); q[b] = Q0 *= l; q[b + 1] = Q1 *= l; q[b + 2] = Q2 *= l; q[b + 3] = Q3 *= l;
      const nx = 2 * (Q0 * Q2 + Q3 * Q1), ny = 2 * (Q1 * Q2 - Q3 * Q0), nz = 1 - 2 * (Q0 * Q0 + Q1 * Q1);
      if (p[a + 1] < r[i] + .02) this.hit(i, nx, ny, nz, 0, 1, 0, p[a + 1], .28);
      if (W) for (const o of W.statics) { const B = o.box; if (p[a] < B[0] || p[a] > B[3] || p[a + 1] > B[4] || p[a + 2] < B[2] || p[a + 2] > B[5]) continue; let m = -1e9, f; for (const e of o.planes) { const d = e[0] * p[a] + e[1] * p[a + 1] + e[2] * p[a + 2] - e[3]; if (d > m) { m = d; f = e; } } if (m < r[i]) this.hit(i, nx, ny, nz, f[0], f[1], f[2], m, .3); }
      if (grid && p[a + 1] > .1) grid.test(this, i, nx, ny, nz);
      const e = v[a] * v[a] + v[a + 1] * v[a + 1] + v[a + 2] * v[a + 2] + (w[a] * w[a] + w[a + 1] * w[a + 1] + w[a + 2] * w[a + 2]) * r[i] * r[i]; if (e < .012 && p[a + 1] < r[i] + .03) { still[i] += dt; if (still[i] > .25) { on[i] = 2; } } else still[i] = 0;
    }
    this.awake = awake;
  }
  hit(i, ax, ay, az, nx, ny, nz, dist, e, vx = 0, vy = 0, vz = 0) {
    const { p, v, w, r, th } = this, a = i * 3, R0 = r[i], an = ax * nx + ay * ny + az * nz, s = Math.sqrt(Math.max(0, 1 - an * an)); let ox = 0, oy = 0, oz = 0; if (s > .02) { const k = -R0 / s; ox = (nx - an * ax) * k; oy = (ny - an * ay) * k; oz = (nz - an * az) * k; }
    const pen = R0 * s + th[i] - dist; if (pen <= 0) return; const ux = v[a] + w[a + 1] * oz - w[a + 2] * oy - vx, uy = v[a + 1] + w[a + 2] * ox - w[a] * oz - vy, uz = v[a + 2] + w[a] * oy - w[a + 1] * ox - vz, vn = ux * nx + uy * ny + uz * nz; p[a] += nx * pen * .6; p[a + 1] += ny * pen * .6; p[a + 2] += nz * pen * .6; if (vn > 0) return;
    const ii = 1 / (.32 * R0 * R0), cx = oy * nz - oz * ny, cy = oz * nx - ox * nz, cz = ox * ny - oy * nx, jn = -(1 + (vn < -.6 ? e : 0)) * vn / (1 + ii * (cx * cx + cy * cy + cz * cz)); let tx = ux - vn * nx, ty = uy - vn * ny, tz = uz - vn * nz; const t = Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-6, jt = -Math.min(.42 * jn, t * .3) / t;
    const jx = nx * jn + tx * jt, jy = ny * jn + ty * jt, jz = nz * jn + tz * jt; v[a] += jx; v[a + 1] += jy; v[a + 2] += jz; w[a] += (oy * jz - oz * jy) * ii; w[a + 1] += (oz * jx - ox * jz) * ii; w[a + 2] += (ox * jy - oy * jx) * ii; for (let k = 0; k < 3; k++) { w[a + k] *= .965; if (w[a + k] > 60) w[a + k] = 60; else if (w[a + k] < -60) w[a + k] = -60; }
  }
}
// orientation and position of fragment i, `lag` seconds before its last step
function past(F, i, lag, o) { const a = i * 3, b = i * 4, k = F.on[i] === 1 ? lag : 0, x = -F.w[a] * k / 2, y = -F.w[a + 1] * k / 2, z = -F.w[a + 2] * k / 2, X = F.q[b], Y = F.q[b + 1], Z = F.q[b + 2], S = F.q[b + 3], l = 1 / Math.sqrt(1 + x * x + y * y + z * z);
  o[0] = F.p[a] - F.v[a] * k; o[1] = F.p[a + 1] - F.v[a + 1] * k; o[2] = F.p[a + 2] - F.v[a + 2] * k; o[4] = (X + x * S + y * Z - z * Y) * l; o[5] = (Y + y * S + z * X - x * Z) * l; o[6] = (Z + z * S + x * Y - y * X) * l; o[7] = (S - x * X - y * Y - z * Z) * l; }
const PT = new Float64Array(8);
export class TriGrid { // spatial hash of car skins, rebuilt once a frame while fragments are moving
  constructor() { this.head = new Int32Array(8192); this.next = new Int32Array(120000); this.t = new Int32Array(120000); }
  key(x, y, z) { return ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 8191; }
  build(W) { this.W = W; this.head.fill(-1); let n = 0; const { p, tri, nt } = W, C = 2.2; for (let i = 0; i < nt; i++) { const a = tri[i * 3] * 3, b = tri[i * 3 + 1] * 3, c = tri[i * 3 + 2] * 3; const x0 = Math.floor(Math.min(p[a], p[b], p[c]) * C), x1 = Math.floor(Math.max(p[a], p[b], p[c]) * C), y0 = Math.floor(Math.min(p[a + 1], p[b + 1], p[c + 1]) * C), y1 = Math.floor(Math.max(p[a + 1], p[b + 1], p[c + 1]) * C), z0 = Math.floor(Math.min(p[a + 2], p[b + 2], p[c + 2]) * C), z1 = Math.floor(Math.max(p[a + 2], p[b + 2], p[c + 2]) * C); if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 40) continue; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { if (n >= 119999) return; const k = this.key(x, y, z); this.t[n] = i; this.next[n] = this.head[k]; this.head[k] = n++; } } }
  test(F, i, ax, ay, az) {
    const P = F.p, a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2], C = 2.2, W = this.W, { p, v, tri } = W, r = F.r[i];
    for (let e = this.head[this.key(Math.floor(x * C), Math.floor(y * C), Math.floor(z * C))]; e >= 0; e = this.next[e]) {
      const t = this.t[e], A = tri[t * 3] * 3, B = tri[t * 3 + 1] * 3, D = tri[t * 3 + 2] * 3, X = p[A], Y = p[A + 1], Z = p[A + 2], ux = p[B] - X, uy = p[B + 1] - Y, uz = p[B + 2] - Z, sx = p[D] - X, sy = p[D + 1] - Y, sz = p[D + 2] - Z, nx = uy * sz - uz * sy, ny = uz * sx - ux * sz, nz = ux * sy - uy * sx, n2 = nx * nx + ny * ny + nz * nz; if (n2 < 1e-10) continue;
      const qx = x - X, qy = y - Y, qz = z - Z, il = 1 / Math.sqrt(n2), d = (qx * nx + qy * ny + qz * nz) * il; if (d > r || d < -.05) continue; const b = ((qy * sz - qz * sy) * nx + (qz * sx - qx * sz) * ny + (qx * sy - qy * sx) * nz) / n2; if (b < 0) continue; const c = ((uy * qz - uz * qy) * nx + (uz * qx - ux * qz) * ny + (ux * qy - uy * qx) * nz) / n2; if (c < 0 || b + c > 1) continue;
      F.hit(i, ax, ay, az, nx * il, ny * il, nz * il, d, .15, v[A], v[A + 1], v[A + 2]); return;
    }
  }
}

// All of one car's shards in one draw call; each vertex looks up its fragment's transform
export class GlassSet {
  constructor(scene, car) {
    const T = car.T; this.car = car; this.scene = scene; let n = 0; for (const p of T.panes) { p.s0 = n; n += p.shards.length; } this.F = new Fragments(n); const rows = this.rows = Math.ceil(n / 128); this.data = new Float32Array(256 * rows * 4); this.tex = new THREE.DataTexture(this.data, 256, rows, THREE.RGBAFormat, THREE.FloatType);
    if (!T.gShards) { const P = [], N = [], I = [], C = [], ix = []; const h = .0024; T.panes.forEach(p => p.shards.forEach((s, k) => { const id = p.s0 + k, m = s.l.length, c = p.kind === 'tail' ? [.6, .02, .02, .85] : p.kind === 'lamp' ? [.75, .8, .82, .5] : p.kind === 'screen' ? [.62, .8, .78, .62] : [.42, .66, .62, .55]; const V = (x, y, z, nx, ny, nz, e) => { P.push(x, y, z); N.push(nx, ny, nz); I.push(id); C.push(c[0] * e, c[1] * e, c[2] * e, Math.min(1, c[3] * (e > 1 ? 1.5 : 1))); return I.length - 1; };
      for (const z of [1, -1]) { const f = s.l.map(q => V(q[0], q[1], z * h, 0, 0, z, 1)); for (let i = 1; i < m - 1; i++) z > 0 ? ix.push(f[0], f[i], f[i + 1]) : ix.push(f[0], f[i + 1], f[i]); } for (let i = 0; i < m; i++) { const a = s.l[i], b = s.l[(i + 1) % m], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1, q = [V(a[0], a[1], -h, nx / l, ny / l, 0, 1.35), V(b[0], b[1], -h, nx / l, ny / l, 0, 1.35), V(b[0], b[1], h, nx / l, ny / l, 0, 1.35), V(a[0], a[1], h, nx / l, ny / l, 0, 1.35)]; ix.push(q[0], q[1], q[2], q[0], q[2], q[3]); } }));
      const g = T.gShards = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('sid', new THREE.BufferAttribute(new Float32Array(I), 1)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 4)); g.setIndex(ix); }
    const m = this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .06, metalness: .1, envMapIntensity: 2.4, depthWrite: true }), tex = this.tex;
    m.onBeforeCompile = s => { s.uniforms.tS = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sid;uniform sampler2D tS;vec3 rq(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}').replace('void main() {', 'void main() {int k=int(sid+.5);ivec2 c=ivec2((k&127)*2,k>>7);vec4 A=texelFetch(tS,c,0),Q=texelFetch(tS,c+ivec2(1,0),0);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=rq(Q,normal);').replace('#include <begin_vertex>', 'vec3 transformed=A.w>.5?A.xyz+rq(Q,position):vec3(0.,-90.,0.);'); }; m.customProgramCacheKey = () => 'shard';
    this.m = new THREE.Mesh(T.gShards, m); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 4; scene.add(this.m); this.count = 0;
  }
  shatter(pane, burst, dir) {
    const { car, F } = this, W = car.world, A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(); this.m.visible = true;
    pane.shards.forEach((s, k) => { const p = car.point(s.a), t = car.point(s.t), b = car.point(s.b), v = car.point(s.a, W.v); A.set(t[0] - p[0], t[1] - p[1], t[2] - p[2]).normalize(); B.set(b[0] - p[0], b[1] - p[1], b[2] - p[2]).normalize(); N.crossVectors(A, B).normalize(); B.crossVectors(N, A); M.makeBasis(A, B, N); Q.setFromRotationMatrix(M); const e = burst * rr(.2, 1); F.put(pane.s0 + k, [p[0], Math.max(.01, p[1]), p[2]], Q.toArray(), [v[0] * rr(.85, 1.08) + dir[0] * e + rr(-.8, .8), v[1] + dir[1] * e + rr(-.4, 1.2), v[2] * rr(.85, 1.08) + dir[2] * e + rr(-.8, .8)], [rr(-14, 14), rr(-14, 14), rr(-14, 14)], s.r * .75, .003); }); this.count += pane.shards.length;
  }
  step(dt, grid) { if (!this.m.visible) return; const F = this.F; if (F.awake || this.count !== this.last) { F.step(dt, grid, this.car.world); this.last = this.count; this.dirty = true; } }
  sync(lag = 0) { if (!this.dirty && !this.F.awake) return; this.dirty = false; const F = this.F, D = this.data; for (let i = 0; i < F.n; i++) { if (!F.on[i]) continue; const o = i * 8; past(F, i, lag, PT); PT[3] = 1; for (let k = 0; k < 8; k++) D[o + k] = PT[k]; } this.tex.needsUpdate = true; }
  dispose() { this.scene.remove(this.m); this.tex.dispose(); this.mat.dispose(); }
}

export class Chunks { // torn trim, plastic and metal scraps
  constructor(scene, n = 700) { this.F = new Fragments(n); this.i = 0; this.scene = scene; const g = new THREE.BufferGeometry(), P = [[-.9, -.5], [.3, -.8], [1, -.1], [.5, .7], [-.4, .55]], v = [], ix = []; for (const z of [.12, -.12]) P.forEach((p, i) => v.push(p[0], p[1], z + (i % 2 ? .1 : -.05))); for (let i = 1; i < 4; i++) ix.push(0, i, i + 1, 5, 5 + i + 1, 5 + i); for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; ix.push(i, i + 5, j + 5, i, j + 5, j); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const f = g.toNonIndexed(); f.computeVertexNormals(); this.m = new THREE.InstancedMesh(f, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .3, side: THREE.DoubleSide }), n); this.m.frustumCulled = false; this.m.castShadow = true; this.sc = new Float32Array(n * 2); this.M = new THREE.Matrix4(); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0)); this.m.setColorAt(i, new THREE.Color('#111')); } scene.add(this.m); }
  look(i, a, b, color) { this.sc[i * 2] = a; this.sc[i * 2 + 1] = b; this.m.setColorAt(i, new THREE.Color(color)); this.m.instanceColor.needsUpdate = true; }
  add(p, v, size, color) { const i = this.i = (this.i + 1) % this.F.n, q = new THREE.Quaternion().random().toArray(); this.F.put(i, [p[0], Math.max(.03, p[1]), p[2]], q, v, [rr(-22, 22), rr(-22, 22), rr(-22, 22)], size * .8, size * .12); const b = size * rr(.4, 1); this.look(i, size, b, color); if (this.tap) this.tap(i, size, b, color); this.F.awake++; }
  step(dt, grid, W) { if (this.F.awake) { this.F.step(dt, grid, W); this.dirty = true; } }
  sync(lag = 0) { const F = this.F; if (!this.dirty && !F.awake) return; this.dirty = false; const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); for (let i = 0; i < F.n; i++) if (F.on[i]) { past(F, i, lag, PT); p.set(PT[0], PT[1], PT[2]); q.set(PT[4], PT[5], PT[6], PT[7]); s.set(this.sc[i * 2], this.sc[i * 2 + 1], this.sc[i * 2]); this.m.setMatrixAt(i, this.M.compose(p, q, s)); } this.m.instanceMatrix.needsUpdate = true; }
  clear() { this.F.on.fill(0); this.F.awake = 0; for (let i = 0; i < this.F.n; i++) this.m.setMatrixAt(i, this.M.makeScale(0, 0, 0)); this.m.instanceMatrix.needsUpdate = true; }
}
