/* Puts a place together: the land with its line, what the physics may touch, and the drawing of the railway.
     await place(id, { R3, scene, comp, overlay, quality, World, progress }) ->
       { id, world, L (track), look (LineLook or null), ground, spots, spot(s, kinds): the best place to stand for a train at s, startFor(v, t), tear(s, len, kind), mend(), update(camera, t, dt, train) }   */
import { PLACES, trackFor } from './places.js';
import { LineLook } from './line-look.js';
import { findSpots, pick } from './spots.js';
export const PLACE_LIST = [['field', 'Field'], ['mountain', 'Mountain']];
export async function place(id, o) {
  const world = new o.World(o.R3, o.scene, { quality: o.quality, solid: o.solid, comp: o.comp, overlay: o.overlay, map: PLACES[id].map, grass: /phone/.test(o.quality) ? .72 : 1 }); await world.build((f, m) => o.progress(f * .8, m)); const L = trackFor(id), look = new LineLook(world, L, { quality: o.quality }); await o.progress(.82, 'Laying the track'); await look.build(); await o.progress(.94, 'Oiling the points'); const spots = findSpots(L, world); await o.progress(1);
  const ground = { max: world.maxHeight + 1.5, soil: world.soil, /* same height field: the compiled probe may look it up itself */ get field() { return world.field; }, height: (x, z, n, k) => world.heightN(x, z, n, k), kind: (x, z) => world.kind(x, z), get solids() { return world.solids; }, get water() { return world.sea?.water; }, get barns() { return world.barns; }, get wood() { return world.wood; }, over: (x, y, z) => world.over(x, y, z),
    /* does a tree still standing touch this car? c: a Car of sim.js */
    stands(x, z, r, c) { const N = world.trees?.near ? world.trees.near(x, z, r + 2) : []; for (const i of N) { const t = world.trees.tree(i); if (!t || t.down || t.bush || c.c[1] - t.y > t.h) continue; const T = 4096, dx = t.x - x - T * Math.round((t.x - x) / T), dz = t.z - z - T * Math.round((t.z - z) / T), a = Math.abs(dx * c.m[0] + dz * c.m[6]), b = Math.abs(dx * c.m[2] + dz * c.m[8]); if (a < c.J.spec.len / 2 + .6 && b < (c.J.spec.half || 1.45) + .7) return true; } for (const b of world.solids.list) if (b.barn && Math.hypot(b.x - x, b.z - z) < r + Math.hypot(b.hl, b.hw) + 1) return true; return false; } };
  return { id, world, L, look, ground, spots, spot: (s, kinds) => pick(spots, s, L, kinds), startFor: (v, t) => L.startFor ? L.startFor(v, t) : L.start, tear: (s, len, kind) => L.tear(s, len, kind), mend: () => { L.mend(); look.heal?.(); }, update: (cam, t, dt) => look.update(cam, t, dt) };
}
