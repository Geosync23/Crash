/* What goes to the graphics chip while a mode runs, picture by picture: new shader programs, new buffers and textures, and bytes. Anything that is
   compiled or allocated after loading is a hitch on a phone. Runs inside the page (shot.mjs) with real drawing, so it is slow:

     node docs/tools/shot.mjs a320 /tmp/x "__jet.setTs('1')" "import('/docs/tools/uploads.js').then(m => m.watch(__jet, 2, () => __jet.fail('wing')))"

   watch(X, secs, act, step = 1 / 30) -> what is usual and the pictures that stand out */
export function watch(X, secs = 3, act, step = 1 / 30) {
  const R = X.R3, gl = R.getContext(), log = [], undo = []; let c; const size = d => d?.byteLength ?? (typeof d === 'number' ? d : 0);
  const wrap = (k, f) => { const old = gl[k]; gl[k] = function (...a) { f(a); return old.apply(this, a); }; undo.push(() => { delete gl[k]; }); };
  wrap('linkProgram', () => { c.programs++; }); wrap('createBuffer', () => { c.buffers++; }); wrap('createTexture', () => { c.textures++; });
  wrap('bufferData', a => { c.whole += size(a[1]) / 1024; const n = size(a[1]) / 1024; if (n > c.big) c.big = n; }); wrap('bufferSubData', a => { const v = a[2], n = a[4] ? a[4] * v.BYTES_PER_ELEMENT : size(v); c.part += n / 1024; if (n / 1024 > c.big) c.big = n / 1024; });
  for (const k of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) wrap(k, a => { const [w, h, d] = k === 'texSubImage2D' ? [a[4], a[5], 1] : k === 'texImage2D' ? [a[3], a[4], 1] : k === 'texImage3D' ? [a[3], a[4], a[5]] : [a[5], a[6], a[7]], v = a[a.length - 1]; if (v === null) return; const n = typeof w === 'number' && typeof h === 'number' && w * h > 1 ? Math.min(v?.byteLength ?? 1e12, w * h * (d || 1) * (v instanceof Float32Array ? 16 : 4)) : v?.byteLength ?? 0; c.tex += n / 1024; });
  act?.(); for (let i = 0; i < secs / step; i++) { c = { t: i * step, programs: 0, buffers: 0, textures: 0, whole: 0, part: 0, tex: 0, big: 0 }; X.tick(step); log.push(c); } for (const u of undo) u();
  const mid = k => { const L = log.map(q => q[k]).sort((a, b) => a - b); return L[L.length >> 1]; }, sum = q => q.whole + q.part + q.tex, first = log.filter(q => q.programs || q.buffers || q.textures);
  return `usual: ${mid('part').toFixed(0)} KB into buffers, ${mid('whole').toFixed(0)} KB whole buffers, ${mid('tex').toFixed(0)} KB into textures; new: ` + (first.map(q => `${q.t.toFixed(2)} s ${q.programs} programs ${q.buffers} buffers ${q.textures} textures`).join(', ') || 'nothing') + '; most: ' + log.slice().sort((a, b) => sum(b) - sum(a)).slice(0, 5).map(q => `${q.t.toFixed(2)} s ${sum(q).toFixed(0)} KB (buffers ${q.part.toFixed(0)}, whole ${q.whole.toFixed(0)}, textures ${q.tex.toFixed(0)}, largest ${q.big.toFixed(0)})`).join(', ');
}
