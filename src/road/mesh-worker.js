/* Builds vehicle meshes away from the main thread. In: { job, spec, level, slot }. Out: { job, solid, glass }. */
import { build } from './body-parts.js';
import { Mesh } from './mesh.js';
const M = new Mesh(12000), G = new Mesh(600);
onmessage = e => {
  const { job, spec, level, slot } = e.data; build(spec, level, M, G);
  const solid = M.take(spec.cage, slot), glass = G.take(spec.cage, slot), T = [];
  for (const m of [solid, glass]) for (const k in m) if (m[k].buffer) T.push(m[k].buffer);
  postMessage({ job, solid, glass }, T);
};
postMessage({ ready: true });
