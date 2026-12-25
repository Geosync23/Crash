/* What the graphics settings (gfx.js) mean for the picture of one mode: its size, pace, shadows and the passes behind it.

     const view = new Screen({ R3, comp, camera, bloom, fin, vol, sun: () => light, has: ['vol', 'grass'], k: 1, part: 2, sized(ratio), apply(changed, v), ... })
        k: pixels of this mode in relation to the setting; part: the glow is worked out in 1/part of the size; shade: size of its shadow map likewise
        coarse, fine: a picture this long is too slow at reduced and at full resolution (seconds), while no other pace has been asked for
        apply(changed, v)   whatever only this mode can do; called once at the start with everything
     view.size()                          the window has changed, or the resolution
     if (!view.due(now)) return           first thing in the loop: is it time for another picture? (limit of pictures a second)
     view.most(asked), view.asked(asked)  longest picture that is made up for; whether speed goes before smoothness (pace.js)
     view.keepUp(rt, js)                  after a picture: rt seconds long, js of them spent by the script. Lowers and raises the resolution
     view.before(turning)                 just before a picture is drawn
     view.jolt                            share of the camera shake that is wanted
   The film pass of a mode needs no switches of its own: dress() puts them into its shader. */
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { LONG, ASKED } from './pace.js';
const { min, max, round, abs } = Math, SHADE = [512, 512, 1024, 2048, 4096], RATES = [30, 40, 45, 48, 60, 72, 80, 90, 120, 144, 165, 240];

/* uOn: grain, dark corners, fringes, bars. uTo: sharpening, brightness, color. uMove: how far the picture has turned since the last one */
const SHARP = 'if(uTo.x>0.){vec2 p=1./vec2(textureSize(tDiffuse,0));vec3 s=texture2D(tDiffuse,@+vec2(p.x,0.)).rgb+texture2D(tDiffuse,@-vec2(p.x,0.)).rgb+texture2D(tDiffuse,@+vec2(0.,p.y)).rgb+texture2D(tDiffuse,@-vec2(0.,p.y)).rgb;vec3 e=c-s*.25;c+=clamp(e*uTo.x*1.4,-.08,.08);}';
const BLUR = 'if(uMove.z>0.){vec2 n=(@-.5)*2.;vec2 m=uMove.xy+vec2(-n.y,n.x)*uMove.w;m*=smoothstep(.06,.42,length(@-.5));vec3 s=c;for(int i=1;i<7;i++)s+=texture2D(tDiffuse,@+m*(float(i)/6.-.5)).rgb;c=s/7.;}';
function dress(fin) {
  const m = fin.material, U = { uOn: { value: new THREE.Vector4(1, 1, 1, 1) }, uTo: { value: new THREE.Vector3(0, 1, 1) }, uMove: { value: new THREE.Vector4() } }; let f = m.fragmentShader;
  const put = (a, b) => { if (!f.includes(a)) throw new Error('film pass: ' + a); f = f.replace(a, b); }, at = f.includes('vec2 q=u') ? 'q' : 'u';
  put('void main(){', 'uniform vec4 uOn,uMove;uniform vec3 uTo;void main(){'); put('dot(d,d)*uCA', 'dot(d,d)*uCA*uOn.z'); put(`texture2D(tDiffuse,${at}+d*a).b);`, `texture2D(tDiffuse,${at}+d*a).b);` + (BLUR + SHARP).replaceAll('@', at));
  f = f.replace(/c\*=1\.-([.\w]+)\*smoothstep/, 'c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,uTo.z)*uTo.y;c*=1.-$1*uOn.y*smoothstep'); if (!f.includes('uOn.y')) throw new Error('film pass: corners');
  f = f.replace(/-\.5\)\*(\.\d+);/, '-.5)*$1*uOn.x;'); if (!f.includes('uOn.x')) throw new Error('film pass: grain'); put('.5-uBars', '.5-uBars*uOn.w');
  m.fragmentShader = f; Object.assign(m.uniforms, U); if (fin.uniforms !== m.uniforms) Object.assign(fin.uniforms, U); m.needsUpdate = true; return U;
}

let box = null, boxT = 0; /* the read-out in the corner, one for all modes */
export class Screen {
  constructor(o) {
    Object.assign(this, { k: 1, part: 2, shade: 1, coarse: .0245, fine: .0245, turn: 0 }, o); this.has = new Set([...(o.has || []), ...(o.vol ? ['vol'] : []), ...(o.sun ? ['shadows'] : [])]); this.touch = matchMedia('(pointer: coarse)').matches;
    this.share = 1; this.slow = 0; this.easy = 0; this.wait = 15; this.eased = false; this.built = gfx.quality(); this.hz = 0; this.gaps = []; this.next = 0; this.seen = 0; this.count = 0; this.since = 0; this.quiet = false; this.live = () => true;
    this.U = dress(o.fin); this.level = o.bloom.strength; this.was = new THREE.Quaternion(); this.now = new THREE.Quaternion(); this.fresh = true; this.apply(new Set(Object.keys(gfx.v)), gfx.v); gfx.on((C, v) => this.apply(C, v));
  }
  get v() { return gfx.v; }
  get asIs() { return this.eased && gfx.v.smoke > 0; } /* smoke switched off for the time being */
  get jolt() { return gfx.v.shake; }
  /* ---- size ---- */
  get full() { return min(devicePixelRatio || 1, gfx.v.res >= 90 ? 4 : gfx.v.res * this.k); }
  get ratio() { return this.full * this.share; }
  size() {
    const w = innerWidth, h = innerHeight, d = this.ratio, { R3, comp, bloom, camera } = this; R3.setPixelRatio(d); R3.setSize(w, h, false); comp.setPixelRatio(d); comp.setSize(w, h); bloom.setSize(max(2, w * d / this.part), max(2, h * d / this.part));
    camera.aspect = w / h; camera.updateProjectionMatrix(); this.sized?.(d); this.fresh = true;
  }
  sharp() { const n = devicePixelRatio || 1, L = [.6, .8, 1, 1.3, 1.6, 2, 2.5].filter(r => r * this.k < n * .97).map(r => [r, round(r * this.k / n * 100) + ' %']); return [...L, [99, 'As sharp as the screen']]; }
  edges() { const m = this.R3.capabilities.maxSamples || 4; return [[0, 'Off'], [2, '2x'], [4, '4x'], [8, '8x']].filter(q => q[0] <= m); }
  rates() { const z = this.hz || 60, L = RATES.filter(r => r < z * .97 && abs(z / r - round(z / r)) < .06).map(r => [r, String(r)]); if (gfx.v.fps && !L.some(q => q[0] === gfx.v.fps)) L.push([gfx.v.fps, String(gfx.v.fps)]); return [...L.sort((a, b) => a[0] - b[0]), [0, 'All ' + round(z) + ' of the screen']]; }
  /* what the menu shows as chosen, where the device allows less than the setting */
  shown(k) { const v = gfx.v; if (k === 'res') return v.res < 90 && v.res * this.k >= (devicePixelRatio || 1) * .97 ? 99 : v.res; if (k === 'aa') return min(v.aa, this.R3.capabilities.maxSamples || 4); if (k === 'cars' && this.most_ !== undefined) return min(v.cars, this.most_); return v[k]; }
  /* ---- pace ---- */
  due(now) {
    const G = this.gaps, gap = now - (this.tick || now); this.tick = now; if (gap > 2 && gap < 60) { G.push(gap); if (G.length >= 90) { const s = G.slice().sort((a, b) => a - b), z = 1000 / s[40], known = [60, 72, 75, 90, 120, 144, 165, 240].find(q => abs(q - z) < q * .06); if (known && known > this.hz) this.hz = known; G.length = 0; } }
    const f = gfx.v.fps; if (!f) return true; const step = 1000 / f; if (now < this.next - 4) return false; this.next = max(this.next + step, now - step * .5 + step); if (this.next > now + step * 1.5) this.next = now + step; return true;
  }
  asked(a) { return gfx.v.keep === 'speed' || gfx.v.keep !== 'smooth' && a; }
  most(a) { return this.asked(a) ? ASKED : LONG; }
  keepUp(rt, js = 0) {
    const v = gfx.v; this.count++; this.since += rt; if (this.quiet) return this.read(); let lim = this.share > .76 ? this.fine : this.coarse; if (v.fps) lim = max(lim, 1.25 / v.fps); const busy = js < rt * .6; /* only when the graphics chip is what holds things up: for the sums a coarser picture would be thrown away */
    this.slow += ((rt > lim && busy ? 1 : 0) - this.slow) * .028; if (v.auto && this.slow > .75) { this.slow = 0; this.easy = 0; if (this.share > v.floor + .01) { if (this.up) { this.wait = min(240, this.wait * 4); this.up = false; } this.share = max(v.floor, this.share - .14); this.size(); this.lower?.(this.share); } else if (this.vol && v.smoke && !this.eased) { this.eased = true; this.smoke(); this.note?.('3D smoke switched off to keep up.'); } }
    /* room again for a good while: a step sharper; if that was too much, the next attempt comes much later */
    if (v.auto && this.share < 1) { this.easy = rt < lim * .8 ? this.easy + rt : max(0, this.easy - rt * 4); if (this.easy > this.wait) { this.easy = 0; this.up = true; this.share = min(1, this.share + .14); this.size(); } } this.read();
  }
  read() { if (!gfx.show) { if (box && !box.hidden) box.hidden = true; return; } if (this.since < .5 || !this.live()) return; if (!box) { box = document.createElement('div'); box.id = 'readout'; box.setAttribute('aria-hidden', 'true'); document.body.append(box); } box.hidden = false; const k = this.kept?.(); box.textContent = `${round(this.count / this.since)} fps\n${round(this.ratio / (devicePixelRatio || 1) * 100)} %${k === undefined ? '' : `\nspeed ${round(k * 100)} %`}`; this.count = this.since = 0; }
  /* ---- the rest ---- */
  smoke() { const n = this.eased ? 0 : gfx.v.smoke; if (!this.vol) return; const { vol, comp } = this, on = n > 0; if (on) vol.tune?.(n); vol.enabled = on; for (const t of [comp.renderTarget1, comp.renderTarget2]) if (on && !t.depthTexture) { t.dispose(); t.depthTexture = new THREE.DepthTexture(t.width, t.height, THREE.UnsignedIntType); } else if (!on && t.depthTexture) { t.dispose(); t.depthTexture.dispose(); t.depthTexture = null; } this.smoky?.(on); }
  shadows() {
    const s = this.sun?.(), n = gfx.v.shadows; if (!s) return; const q = min(this.R3.capabilities.maxTextureSize, SHADE[n] * (n < 3 ? this.shade : 1)), S = s.shadow; if (S.mapSize.x !== q) { S.mapSize.set(q, q); S.map?.dispose(); S.map = null; }
    /* off: the light keeps its place in every program, only its shadow has no weight and is not drawn; nothing has to be compiled for it */
    S.intensity = n ? 1 : 0; S.autoUpdate = n > 1; S.needsUpdate = n > 0;
  }
  apply(C, v) {
    if (C.has('auto') || C.has('floor') || C.has('res')) { this.share = v.auto && !C.has('res') ? max(this.share, v.floor) : 1; this.wait = 15; this.easy = this.slow = 0; }
    if (C.has('smoke') || C.has('res')) this.eased = false; if (C.has('smoke')) this.smoke(); if (C.has('shadows')) this.shadows();
    if (C.has('aa')) { const n = min(v.aa, this.R3.capabilities.maxSamples || 4); for (const t of [this.comp.renderTarget1, this.comp.renderTarget2]) if (t.samples !== n) { t.samples = n; t.dispose(); } }
    this.bloom.enabled = v.bloom > 0; this.bloom.strength = this.level * v.bloom; this.U.uOn.value.set(v.grain, v.vignette, v.fringe, v.bars ? 1 : 0); this.U.uTo.value.set(v.sharpen, v.bright, v.color);
    if (this.ready) this.change?.(C, v); if (this.ready && ['res', 'aa', 'auto', 'floor', 'smoke'].some(k => C.has(k))) this.size();
  }
  /* the mode has been built */ start() { this.ready = true; this.change?.(null, gfx.v); this.shadows(); this.size(); }
  before() {
    const v = gfx.v, S = this.sun?.()?.shadow; if (S && v.shadows === 1) S.needsUpdate = (this.odd = !this.odd); const M = this.U.uMove.value, c = this.camera; if (!v.blur) { M.set(0, 0, 0, 0); this.fresh = true; return; }
    /* only turning is blurred, and towards the edges: the middle, where the subject is, stays sharp. A cut is no movement */
    c.getWorldQuaternion(this.now); const q = this.d ||= new THREE.Quaternion(); q.copy(this.was).invert().multiply(this.now); this.was.copy(this.now); const s = q.w < 0 ? -2 : 2, x = q.x * s, y = q.y * s, z = q.z * s, t = 2 * Math.tan(c.fov * Math.PI / 360), a = v.blur * .5, l = Math.hypot(x, y); if (this.fresh || l > .35) { this.fresh = false; M.set(0, 0, 0, 0); return; } const w = min(1, .07 / (l / t * a + 1e-6)); M.set(y / t / c.aspect * a * w, -x / t * a * w, l + abs(z) > 4e-4 ? 1 : 0, min(.04, max(-.04, z * a * .5)));
  }
  restart() { location.replace(location.pathname + '?app=' + this.id + (new URLSearchParams(location.search).get('q') ? '&q=' + new URLSearchParams(location.search).get('q') : '')); }
}
