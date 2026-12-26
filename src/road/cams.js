/* The cameras of the highway. What they show and how they move is in src/cams, shared by all modes; the free camera is here.

     const C = new Cams(camera, controls, ctx)     ctx() -> { S, tape, W, hero, ask(take), real, rt, slow, lag, shake, rescue }
     C.set(name, view)   C.update()   C.cut = true  forces a new shot   C.focus  a point worth lighting   C.look  { yaw, pitch } on board
     C.slow   the time scale the director asks for, or 0      C.tag   caption or ''      C.driver   [vehicle, seat] whose eyes we use, or null
     C.places, C.setHere()                                    see src/cams/place.js                                                  */
import { gfx } from '../gfx.js';
import * as THREE from 'three';
import { Studio } from '../cams/studio.js';
import { Places } from '../cams/place.js';
import { Grip } from '../cams/grip.js';
import { trail } from '../cams/steady.js';
import { Pan } from '../cams/pan.js';
import { wear, setHere } from '../cams/wear.js';
import { STYLES, DIRECTORS, row } from '../cams/list.js';
import { spot, height, laneD, LAY } from './lay.js';
import { RoadHost } from './cam-host.js';
const V3 = THREE.Vector3, { sin, exp } = Math;
export const IDS = ['auto', 'orbit', 'place', 'chase', 'inside', 'ground', 'drone', 'over', 'rescue'];
const VIEWS = { auto: DIRECTORS, chase: ['Standard', 'Close, low', 'High, far', 'Looking back'], inside: ['Driver', 'Dashcam', 'Passenger', 'Back seat'], ground: ['Passer-by', 'In its path', 'Hill'], drone: ['Follow', 'Along the queue'] };
export const viewsOf = id => VIEWS[id] || [];
export class Cams {
  constructor(camera, controls, ctx) { this.pan = new Pan(); this.c = camera; this.o = controls; this.ctx = ctx; this.focus = new V3(); this.at = new V3(); this.t = new V3(); this.cut = true; this.name = 'auto'; this.view = 0; this.look = { yaw: 0, pitch: 0 }; this.jolt = new V3(); this.track = true; this.host = new RoadHost(ctx); this.crew = new Studio(this.host); this.places = this.crew.places = new Places('road'); this.slow = 0; this.tag = ''; this.driver = null; this.cutNow = false; this.grip = new Grip(controls.domElement, { on: () => !this.free && !this.aboard && this.name !== 'place', key: () => this.name + this.view, K: () => 1 }); }
  clear() { this.host.clear(); this.cut = true; }
  /* another map: nothing of the old one is worth remembering */
  moved() { this.host.T = null; this.clear(); this.was = this.hw = null; this.hero(this.focus); }
  /* a drag belongs to the hand on the director's picture */
  get gripped() { return this.grip.x.on(); }
  get free() { return this.name === 'orbit' || this.name === 'place' && this.places.setting; }
  get aboard() { return this.name === 'inside' || this.name === 'place' && !this.free && this.places.cur?.on === 'ride'; }
  set(n, view = 0) { const was = this.free; if (n !== this.name || view !== this.view) this.cut = true; this.name = n; this.view = view; this.look.yaw = this.look.pitch = 0; this.freeing(was); }
  /* the free camera takes over from where the lens is now, unless that is too far away or too close to turn around anything */
  freeing(was) { const on = this.free; this.o.enabled = on; if (this.name === 'place') this.setTrack(this.places.on === 'ride'); if (!on || was) return; this.o.target.copy(this.focus); const d = this.c.position.distanceTo(this.focus); if (d > 170 || d < 4) this.c.position.copy(this.focus).add(this.t.set(-22, 13, 20)); this.c.up.set(0, 1, 0); }
  placing() { const was = this.wasFree; this.cut = true; this.freeing(was && this.free); this.wasFree = this.free; }
  setHere() { const ok = setHere(this.c, this.places, this.host, this.ctx().hero, this.t); if (ok) { this.o.enabled = false; this.cut = true; } return ok; }
  setTrack(on) { this.track = on; this.pan.reset(); this.o.enablePan = this.o.screenSpacePanning = true; this.o.maxDistance = on ? 320 : 700; }
  subject() { return this.free ? this.ctx().hero : this.crew.point || this.crew.subject; }
  /* where the thing we look at has been drawn, for docs/tools/smooth.js */
  shown() { const q = this.host.at(this.free ? this.ctx().hero : this.crew.subject); return q ? [q.x, q.y, q.z] : [0, 0, 0]; }
  kindName() { return this.crew.kind; }
  hero(o = this.at) { const { S, hero: i } = this.ctx(), q = this.host.at(i); if (q) return o.set(q.x, q.y, q.z); /* as drawn, between two steps of the physics */ const p = spot(S.scene?.x ?? 0, (S.scene?.side ?? 1) * laneD(1.5)); return o.set(p[0], LAY.hill ? p[1] + 1 : 1, p[2]); }
  update() {
    const g = this.grip, h = this.host; g.before(this.c); this.shoot(); const i = this.crew.subject, on = (this.name === 'seat' || this.name === 'wreck') && !this.free; g.after(this.c, this.ctx().rt, { id: i, cut: this.cutNow, eye: this.name === 'rescue' ? this.crew.eye : null, at: i => { const q = h.at(i); return q && [q.x, q.y, q.z]; }, inside: on, frame: i => { const F = h.frameOf(i); return F && new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.t.set(...F.x), new V3(...F.y), new V3(...F.z))).toArray(); }, ground: (x, z) => h.ground(x, z), solid: p => h.inside(p, .5, 0) });
  }
  shoot() {
    const c = this.ctx(), { rt, real, S } = c, cam = this.c; cam.position.sub(this.jolt); this.jolt.set(0, 0, 0); this.slow = 0; this.tag = ''; this.driver = null; this.cutNow = false; this.wasFree = this.free;
    if (this.free) { this.follow(c, cam); this.cut = false; this.shake(c, .5); return; } this.was = null;
    if (this.cut) { this.crew.cut(); this.cut = false; } const f = { rt, real, now: c.now, speed: c.slow, aspect: cam.aspect, look: this.look }; let q = this.crew.frame(this.name, this.view, f); if (!q) { this.crew.cut(); q = this.crew.frame('chase', 0, f) || this.crew.frame('auto', 0, f); if (!q) return; }
    this.slow = q.slow; this.tag = q.tag; this.cutNow = q.cut; wear(cam, q, this.t); if (q.q && (this.name === 'inside' || this.name === 'seat')) this.driver = [q.who, q.seat?.n ?? -1];
    const s = this.crew.S; if (s) { const k = q.cut ? 1 : 1 - exp(-rt * (this.focus.distanceTo(this.t.set(s.x, s.y, s.z)) > 60 ? 20 : 7)); this.focus.lerp(this.t.set(s.x, s.y, s.z), k); if (this.name === 'drone' && this.view === 1) this.focus.set(q.p[0] + q.d[0] * 24, LAY.hill ? height(q.p[0] + q.d[0] * 24, q.p[2] + q.d[2] * 24) : 0, q.p[2] + q.d[2] * 24); } this.shake(c, this.name === 'top' || this.name === 'news' || this.name === 'over' ? 0 : q.q ? .7 : .8);
  }
  /* have everything thought through once before it matters, so that the first cut in earnest does not stutter */
  rehearse() { const n = this.name, v = this.view; for (let k = 0; k < 3; k++) for (const id of ['auto', 'doc', 'phone', 'cctv', 'ground']) for (const w of id === 'auto' ? [0, 1, 2, 3] : [0]) { this.set(id, w); this.cut = true; this.update(); } this.set(n, v); this.cut = true; }
  /* fly it yourself */
  follow(c, cam) { const h = this.hero(), f = this.focus, rt = c.rt; { const w = this.hw ||= h.clone(), r = f.distanceTo(h) > 60 ? 20 : 7; if (w.distanceTo(h) > 12) w.copy(h); if (this.cut) f.copy(h); else f.set(trail(f.x, w.x, h.x, r, rt), trail(f.y, w.y, h.y, r, rt), trail(f.z, w.z, h.z, r, rt)); w.copy(h); } if (this.track) { const q = this.was ? this.t.copy(f).sub(this.was) : this.t.set(0, 0, 0); this.pan.follow(this.o, cam, f, q.length() < 40 ? q : null, rt, { cut: this.cut, ground: height }); } else this.o.update(); (this.was ||= new V3()).copy(f); const g = this.host.ground(cam.position.x, cam.position.z) + .5; if (cam.position.y < g) cam.position.y = g; cam.fov = 50; cam.updateProjectionMatrix(); }
  shake(c, k) { const s = c.shake * c.shake * .11 * k * gfx.v.shake; if (s < 1e-4) return; const t = c.real * 19 * (c.slow < .4 ? .35 : 1); this.jolt.set(sin(t * 1.7) * s, sin(t * 2.3 + 1) * s, sin(t * 1.9 + 4) * s); this.c.position.add(this.jolt); this.c.rotateZ(sin(t * 1.3 + 2) * s * .07); }
}
