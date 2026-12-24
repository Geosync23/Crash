// Waves of the calmer waters (lake.js): a short sum of sines, written once and used twice. The processor asks height(), the graphics
// card gets the same formula as text, so what floats and what is drawn agree. A pure function of place and time: nothing to record.
//   const s = new Swell(SWELL.isles);  s.set(t);  s.height(x, z)  s.slope(x, z, out)     both for deep water, without the shore
//   s.shore(depth)      0 on land, 1 far out: waves die away where it gets shallow and never climb the beach
//   s.glsl()            float swell(vec2 p, float t, float d)   vec2 swellS(vec2 p, float t, float px)   float shoreK(float dep)
const T = 4096, { sin, cos, sqrt, PI, round, max } = Math;
// a: height of the largest waves in deep water, long: longest wave, deep: the depth at which half of it is left, dir: where it runs, wide: how much the directions differ
export const SWELL = {
  jungle: { a: .045, long: 7, deep: .8, dir: .35, wide: .9 },
  vines: { a: .045, long: 7, deep: .8, dir: 1.9, wide: .9 },
  terraces: { a: .030, long: 5, deep: .5, dir: 1.1, wide: 1.2 },
  isles: { a: .42, long: 34, deep: 5, dir: 2.5, wide: .55 },
  moor: { a: .66, long: 52, deep: 4.5, dir: -1.2, wide: .5 },
};
const N = 6, f = (x, n = 7) => { const s = (+x).toFixed(n); return s.includes('.') ? s : s + '.'; };
export class Swell {
  constructor(o) {
    this.o = o; this.t = 0; this.w = []; let l = o.long, sum = 0; for (let i = 0; i < N; i++) { const a = o.dir + o.wide * [0, .8, -.9, 1.5, -1.7, .35][i], k = 2 * PI / l, q = 2 * PI / T, kx = round(cos(a) * k / q) * q, kz = round(sin(a) * k / q) * q, g = sqrt(kx * kx + kz * kz); const s = l ** .82; sum += s; this.w.push({ kx, kz, w: sqrt(9.81 * g), a: s, l, ph: i * 2.399 }); l *= .61; }
    for (const q of this.w) q.a *= o.a / sum * 1.45; const g = 2 * PI / T; this.e = [round(T / (o.long * 5.3)) * g, round(T / (o.long * 9.7)) * g]; this.P = new Float64Array(this.w.flatMap(q => [q.kx, q.kz, q.w, q.a, q.ph])); }
  set(t) { this.t = t; }
  // sets of larger waves pass by, with calmer water between them
  gust(x, z, t) { const [a, b] = this.e; return .72 + .28 * sin(x * a - z * b + t * .11) * sin(z * a + x * b - t * .07); }
  height(x, z) { const P = this.P, t = this.t; let h = 0; for (let i = 0; i < 30; i += 5) h += P[i + 3] * sin(P[i] * x + P[i + 1] * z - P[i + 2] * t + P[i + 4]); return h * this.gust(x, z, t); }
  slope(x, z, out) { const P = this.P, t = this.t; let h = 0, u = 0, v = 0; for (let i = 0; i < 30; i += 5) { const a = P[i] * x + P[i + 1] * z - P[i + 2] * t + P[i + 4], c = P[i + 3] * cos(a); h += P[i + 3] * sin(a); u += c * P[i]; v += c * P[i + 1]; } const g = this.gust(x, z, t); out.h = h * g; out.sx = u * g; out.sz = v * g; return out; }
  shore(d) { return d > 0 ? d / (d + this.o.deep) : 0; }
  glsl(reach) { // reach: how many wave lengths away the grid can still carry a wave
    const [a, b] = this.e, ph = q => `dot(p,vec2(${f(q.kx)},${f(q.kz)}))-t*${f(q.w)}+${f(q.ph)}`; return `float shoreK(float d){ return d>0.?d/(d+${f(this.o.deep)}):0.; }
float swGust(vec2 p,float t){ return .72+.28*sin(p.x*${f(a)}-p.y*${f(b)}+t*.11)*sin(p.y*${f(a)}+p.x*${f(b)}-t*.07); }
float swell(vec2 p,float t,float d){ float h=0.; ${this.w.map(q => `h+=${f(q.a)}*(1.-smoothstep(${f(q.l * reach * .55)},${f(q.l * reach)},d))*sin(${ph(q)});`).join(' ')} return h*swGust(p,t); }
vec2 swellS(vec2 p,float t,float px){ vec2 s=vec2(0.); ${this.w.map(q => `s+=vec2(${f(q.kx)},${f(q.kz)})*(${f(q.a)}*(1.-smoothstep(${f(q.l * .12)},${f(q.l * .4)},px))*cos(${ph(q)}));`).join(' ')} return s*swGust(p,t); }
`; }
}
