/* Looks for popping: does anything jump when the coarser versions of herd.js and lean.js take over? Runs inside the page (shot.mjs):

     node docs/tools/shot.mjs jet /tmp/x ... "import('/docs/tools/pop.js').then(m => m.walk(window.__jet, { from: [30, 6, 0], to: [6, 2, 4], n: 40 }))"

   The scene stands still while the camera goes in a line past the thing it looks at. Every step is drawn twice, as in the game and with everything
   in full, and the difference between the two is followed from step to step.
   walk -> { error: share of pixels that differ from the full picture, worst step; pop: share whose difference is new in this step, worst step;
             patch: the largest connected spot of these, in pixels; where, at: its place and step; steps }    shares in percent;
             X.pops keeps that step as data URLs: [the step before, this step, this step in full]
   from, to: metres from look, along x, y and z; look: where the camera looks (the middle of the wreck when left out); ahead: look along the way instead */
import { tend } from '../../src/jet/herd.js';
/* the middle of everything aboard, or what the cameras of the mode look at */
const middle = X => { const h = X.lean?.holds[0], f = X.cams?.focus; if (!h) return [f.x, f.y, f.z]; const n = h.lists.length, D = h.data; return [0, 1, 2].map(k => Array.from({ length: n }, (_, i) => D[i * 8 + k]).sort((a, b) => a - b)[n >> 1]); };
export async function walk(X, { from = [40, 8, 0], to = [5, 2, 5], look, n = 40, ahead = false, fov = 50, limit = 40 } = {}) {
  const R = X.R3, cam = X.camera, c = R.domElement, w = c.width, h = c.height, gl = R.getContext(), G = X.G, L = look || middle(X), comp = X.comp;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x2 = cv.getContext('2d', { willReadFrequently: true }), grab = () => { gl.finish(); x2.drawImage(c, 0, 0); return x2.getImageData(0, 0, w, h).data; };
  const keep = [cam.position.clone(), cam.quaternion.clone(), cam.fov]; let was = null, worst = 0, at = -1, patch = 0, where = null, err = 0, prev = ''; const steps = [];
  const draw = full => { tend.full = full; if (X.lean) X.lean.frame(h); else tend(cam, h, X.world?.sun || X.W?.sun); comp.render(); return grab(); };
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = [0, 1, 2].map(k => L[k] + from[k] + (to[k] - from[k]) * t); cam.position.set(...p); if (ahead) cam.lookAt(p[0] + to[0] - from[0], p[1] + to[1] - from[1], p[2] + to[2] - from[2]); else cam.lookAt(...L); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (X.lean && X.world) X.world.update(cam, cam.position.clone().set(...L), 1, 0);
    const a = draw(false).slice(), url = cv.toDataURL('image/png'), b = draw(true), d = new Uint8Array(w * h), fresh = new Uint8Array(w * h); let e = 0, q = 0; for (let k = 0; k < w * h; k++) { const o = k * 4, v = Math.max(Math.abs(a[o] - b[o]), Math.abs(a[o + 1] - b[o + 1]), Math.abs(a[o + 2] - b[o + 2])); d[k] = v > limit ? 1 : 0; e += d[k]; }
    if (was) { /* new here, and nothing of the kind within two pixels a step ago */ for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const k = y * w + x; if (!d[k]) continue; let near = 0; for (let j = -2; j < 3 && !near; j++) for (let m = -2; m < 3; m++) near |= was[k + j * w + m]; if (!near) { q++; fresh[k] = 1; } } }
    const E = e / w / h * 100, Q = q / w / h * 100; steps.push(+Q.toFixed(3)); err = Math.max(err, E); worst = Math.max(worst, Q);
    /* the largest patch in one piece: that is what an eye would catch */ for (let s = 0; s < w * h; s++) if (fresh[s]) { const st = [s]; fresh[s] = 0; let m = 0, sx = 0, sy = 0; while (st.length) { const k = st.pop(); m++; sx += k % w; sy += k / w | 0; for (const o of [1, -1, w, -w]) if (fresh[k + o]) { fresh[k + o] = 0; st.push(k + o); } } if (m > patch) { patch = m; at = i; where = [Math.round(sx / m), Math.round(sy / m)]; X.pops = [prev, url, cv.toDataURL('image/png')]; } } was = d; prev = url; if (i % 8 === 7) await new Promise(r => setTimeout(r));
  }
  tend.full = false; cam.position.copy(keep[0]); cam.quaternion.copy(keep[1]); cam.fov = keep[2]; cam.updateProjectionMatrix(); void G; return { error: +err.toFixed(2), pop: +worst.toFixed(3), patch, where, at, steps };
}
