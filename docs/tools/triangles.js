/* What is drawn, and how much of it. Runs inside the page (shot.mjs), counts one real picture, every pass of it:

     node docs/tools/shot.mjs jet /tmp/x "import('/docs/tools/triangles.js').then(m => m.count(window.__jet))"

   count(X, top) -> { calls, triangles, list }: X has R3 and tick(); list: the dearest meshes as
   'name or geometry, material: triangles in the picture + in the shadow pass (draw calls)'. Compiling and the volume of the smoke are included. */
export function count(X, top = 24) {
  const R = X.R3, old = R.renderBufferDirect, by = new Map();
  let calls = 0, tri = 0;
  R.renderBufferDirect = function (cam, scene, g, mat, o, group) {
    const i = R.info.render, t = i.triangles, c = i.calls;
    old.call(this, cam, scene, g, mat, o, group);
    const d = i.triangles - t; calls += i.calls - c; tri += d;
    const path = []; for (let p = o; p && p.type !== 'Scene' && path.length < 3; p = p.parent) if (p.name) path.push(p.name);
    const key = `${path.join('<') || o.type + ' ' + g.type.replace('BufferGeometry', 'merged').replace('Geometry', '')} ${o.id}`, b = by.get(key) || { p: 0, s: 0, n: 0, m: '' };
    if (cam.isOrthographicCamera && mat.isMeshDepthMaterial) b.s += d; else { b.p += d; b.m = mat.name || mat.customProgramCacheKey?.().slice(0, 24) || mat.type; }
    b.n += i.calls - c; by.set(key, b);
  };
  X.tick(1 / 60); R.renderBufferDirect = old;
  const list = [...by].filter(([, b]) => b.p + b.s > 300).sort((a, b) => b[1].p + b[1].s - a[1].p - a[1].s).slice(0, top).map(([k, b]) => `${k}, ${b.m}: ${b.p} + ${b.s} (${b.n})`);
  return { calls, triangles: tri, list };
}
