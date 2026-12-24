/* Puts what the crew has decided (Studio.frame) onto a three.js camera. v is any Vector3 to work with. */
export function wear(camera, q, v) {
  camera.position.set(...q.p);
  if (q.q) camera.quaternion.set(...q.q);
  else { camera.up.set(...q.u); camera.lookAt(v.set(q.p[0] + q.d[0], q.p[1] + q.d[1], q.p[2] + q.d[2])); if (q.r) camera.rotateZ(q.r); }
  camera.fov = q.f; camera.updateProjectionMatrix();
}
/* "Set here": what the free camera shows now becomes a place of its own */
export const setHere = (camera, places, host, id, v) => { const d = camera.getWorldDirection(v); return places.set(host, id, camera.position.toArray(), d.toArray(), camera.fov); };
