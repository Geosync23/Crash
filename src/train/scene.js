/* Puts a place together: the land with its line, what the physics may touch, and the drawing of the railway.
     await place(id, { R3, scene, comp, overlay, quality, World, progress }) ->
       { id, world, L (track), look (LineLook or null), ground, startFor(v, t), tear(s, len, kind), mend(), update(camera, t, dt, train) }   */
import { PLACES, trackFor } from './places.js';
import { LineLook } from './line-look.js';
export const PLACE_LIST = [['field', 'Field'], ['mountain', 'Mountain']];
export async function place(id, o) {
  const world = new o.World(o.R3, o.scene, { quality: o.quality, comp: o.comp, overlay: o.overlay, map: PLACES[id].map }); await world.build((f, m) => o.progress(f * .8, m)); const L = trackFor(id), look = new LineLook(world, L, { quality: o.quality }); await o.progress(.82, 'Laying the track'); await look.build(); await o.progress(1, 'Oiling the points');
  const ground = { max: world.maxHeight + 1.5, soil: world.soil, height: (x, z, n, k) => world.heightN(x, z, n, k), kind: (x, z) => world.kind(x, z), get solids() { return world.solids; }, get water() { return world.sea?.water; }, get barns() { return world.barns; }, get wood() { return world.wood; }, over: (x, y, z) => world.over(x, y, z) };
  return { id, world, L, look, ground, startFor: (v, t) => L.startFor ? L.startFor(v, t) : L.start, tear: (s, len, kind) => L.tear(s, len, kind), mend: () => { L.mend(); look.heal?.(); }, update: (cam, t, dt) => look.update(cam, t, dt) };
}
