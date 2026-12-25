/* Paint for railway cars: one picture for colour, one for relief, roughness and metal. The side walls, roof and floor of a car lie unrolled
   across the top (x: along the car, y: round it from the roof centre by the right side), the end walls and the partition below.
     sheet(spec, W, draw) -> [colour, relief]     draw(k) paints with the helper k made here
     uvOf(J)(tri corners) is set on J.uvAt        roughness under .035: no sheet at all (door openings); under .09: a pane of glass;
                                                  its outline is kept in the alpha channel of the relief (pane-edge.js)
   Helper k: X(x), Y(per) pixels; at(y, side) -> per: how far round the outline a height on a side wall lies; m: pixels per metre
             both(f) runs f(c, r) on colour (r 0) and relief (r 1); rect(x0, x1, p0, p1, colour, relief); glass(...) ; hole(...); face(n, f) draws an end in metres */
import * as THREE from 'three';
import { listen } from './pane-edge.js';
export const SKINH = .72, FACE = 1 / 5; // share of the height taken by the unrolled car; an end wall is a fifth of the width
export const rough = (g, metal = .1, bump = .5) => `rgb(${bump * 255 | 0},${g * 255 | 0},${metal * 255 | 0})`, GLASS = `rgb(128,15,0)`, VOID = 'rgb(128,0,0)';
const OPEN = new Set(['#800f00', '#800000']); /* the same two as a canvas gives them back */
export function sheet(spec, W, draw) {
  const H = Math.round(W * .8), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); }, A = mk(), R = mk(), x0 = spec.xs[spec.xs.length - 1], x1 = spec.xs[0], L = x1 - x0, P = spec.prof, NA = P.length, per = [0]; for (let a = 0; a < NA; a++) { const p = P[a], q = P[(a + 1) % NA]; per.push(per[a] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const all = per[NA], X = x => (x - x0) / L * W, Y = p => p / all * H * SKINH, m = W / L, my = H * SKINH / all, half = P.length / 2, [tp, sp] = spec.faceY || [3.95, 3.1];
  const at = (y, side) => { let i = 1; while (i < half && P[i + 1][1] > y) i++; const a = P[i], b = P[i + 1], t = Math.min(1, Math.max(0, (a[1] - y) / (a[1] - b[1] || 1))), q = per[i] + (per[i + 1] - per[i]) * t; return side > 0 ? q : all - q; };
  const both = f => { f(A, 0); f(R, 1); }, k = { A, R, X, Y, at, all, m, my, W, H, per, both, x0, x1,
    rect(a, b, p, q, col, rel) { const x = X(Math.min(a, b)), w = Math.abs(b - a) * m, y = Y(Math.min(p, q)), h = Math.abs(q - p) * my; if (col) { A.fillStyle = col; A.fillRect(x, y, w, h); } if (rel) { R.fillStyle = rel; R.fillRect(x, y, w, h); } },
    pill(a, b, p, q, r, col, rel) { const x = X(Math.min(a, b)), w = Math.abs(b - a) * m, y = Y(Math.min(p, q)), h = Math.abs(q - p) * my; for (const [c, s] of [[A, col], [R, rel]]) if (s) { c.fillStyle = s; c.beginPath(); c.roundRect(x, y, w, h, r * m); c.fill(); } },
    frame(a, b, p, q, r, w, col, rel) { const x = X(Math.min(a, b)), l = Math.abs(b - a) * m, y = Y(Math.min(p, q)), h = Math.abs(q - p) * my; for (const [c, s] of [[A, col], [R, rel]]) if (s) { c.strokeStyle = s; c.lineWidth = w * m; c.beginPath(); c.roundRect(x, y, l, h, r * m); c.stroke(); } },
    /* on both sides of the car, heights in metres above the rail */
    side(f) { for (const s of [1, -1]) f((y) => at(y, s), s); },
    text(s, x, y, side, size, col, font = '900') { const c = A; c.save(); c.translate(X(x), Y(at(y, side))); if (side < 0) c.rotate(Math.PI); c.scale(1, my / m); c.fillStyle = col; c.font = `${font} ${size * m}px Archivo, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 0); c.restore(); },
    /* an end wall: metres, z to the right as seen from outside in front, y up from the rail */
    face(n, f) { const w = W * FACE, ox = (n - 1) * w, oy = H * SKINH; edge.scale(sp / w, sp / (H - oy), [ox, oy, ox + w, H]); for (const [c, r] of [[A, 0], [R, 1]]) { c.save(); c.beginPath(); c.rect(ox, oy, w, H - oy); c.clip(); c.translate(ox + w / 2, oy); c.scale(w / sp, (H - oy) / sp); c.translate(0, tp); c.scale(1, -1); f(c, r); c.restore(); } edge.scale(1 / m, 1 / my, [0, 0, W, oy]); },
    dirt(n) { let s = 7; const q = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const x = q() * W, y = q() * H * SKINH, l = 10 + q() * 50; A.fillStyle = `rgba(40,34,26,${.012 + q() * .03})`; A.fillRect(x, y, 1 + q() * 2, l * W / 2048); } } };
  const edge = listen(R, c => OPEN.has(c)); edge.scale(1 / m, 1 / my, [0, 0, W, Y(all)]); A.fillStyle = '#888'; A.fillRect(0, 0, W, H); R.fillStyle = rough(.5); R.fillRect(0, 0, W, H); draw(k); edge.done();
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c.canvas); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return [T(A, true), T(R, false)];
}
/* corner values left by body.js -> place on the sheet */
export function uvAt(spec, u) { if (u.length === 3) { const [z, y, f] = u, [tp, sp] = spec.faceY || [3.95, 3.1]; return [(f - 1 + .5 + (f === 1 ? -1 : 1) * z / sp) * FACE, SKINH + (tp - y) / sp * (1 - SKINH)]; } const x0 = spec.xs[spec.xs.length - 1], x1 = spec.xs[0]; return [(u[0] - x0) / (x1 - x0), u[1] / spec.all * SKINH]; }
