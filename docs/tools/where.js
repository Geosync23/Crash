/* Where the script time of an aircraft goes, part by part, in the real game without drawing. Runs inside the page (shot.mjs):

     node docs/tools/shot.mjs a320 /tmp/x "__jet.setTs('1')" "__jet.fail('wing')" "hit 40" "import('/docs/tools/where.js').then(m => m.where(__jet, 3))"

   where(X, secs, fps = 60) -> one line: milliseconds for each simulated second, all of it and the dearest parts. A part is timed with everything it calls;
   'steps' contains the lines marked with a dot.
   where(X, secs, fps, 40, true) -> the eight longest pictures instead, each with the parts that took more than usual */
export function where(X, secs = 3, fps = 60, top = 40, spikes = false) {
  let T = {}; const all_ = [], undo = [], S = X.J.S, W = X.world, wrap = (o, k, name) => { if (!o || typeof o[k] !== 'function') return; const f = o[k], own = Object.hasOwn(o, k); o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a); T[name] = (T[name] || 0) + performance.now() - t; return r; }; undo.push(() => { if (own) o[k] = f; else delete o[k]; }); };
  wrap(S, 'step', 'steps'); for (const k of ['solve', 'aero', 'probe', 'contact', 'near', 'repel', 'tear', 'sever', 'doze', 'fall', 'move']) wrap(S, k, '.' + k); if (S.rub) wrap(S.rub, 'step', '.rub'); wrap(W.wood, 'contact', '.wood'); wrap(W.barns, 'contact', '.barns'); wrap(W.solids, 'contact', '.solids');
  wrap(X.F, 'step', 'flight'); wrap(X.F, 'state', 'flight state'); wrap(W.soil, 'tick', 'soil'); wrap(X.bits, 'step', 'bits'); wrap(X.bits, 'sync', 'bits sync'); wrap(X.cargo, 'step', 'cargo'); wrap(X.cargo, 'sync', 'cargo sync'); wrap(X.cargo, 'check', 'cargo check'); wrap(X.tape, 'tick', 'tape'); wrap(X.skin, 'update', 'skin'); wrap(X.skin, 'topology', 'skin topology');
  wrap(X.smoke, 'step', 'smoke'); wrap(X.smoke, 'advance', 'smoke advance'); wrap(X.sparks, 'step', 'sparks'); wrap(W, 'update', 'world'); wrap(X.rescue, 'step', 'rescue'); wrap(X.rescue, 'pose', 'rescue pose'); wrap(X.vol, 'gather', 'smoke volume');
  const G = X.G, no = G.noDraw, s0 = S.time; G.noDraw = true; const t0 = performance.now(); let most = 0; for (let i = 0; i < secs * fps; i++) { if (spikes) T = {}; const t = performance.now(); X.tick(1 / fps); const ms = performance.now() - t; most = Math.max(most, ms); if (spikes) all_.push([ms, i / fps, T]); } const all = performance.now() - t0, k = 1 / Math.max(.01, S.time - s0); G.noDraw = no; for (const u of undo) u();
  if (spikes) { const mid = k => { const L = all_.map(q => k ? q[2][k] || 0 : q[0]).sort((a, b) => a - b); return L[L.length >> 1]; }; return `middle ${mid().toFixed(1)} ms; ` + all_.slice().sort((a, b) => b[0] - a[0]).slice(0, 8).map(([ms, t, P]) => `${ms.toFixed(0)} at ${t.toFixed(2)} s (` + Object.entries(P).map(([n, v]) => [n, v - mid(n)]).sort((a, b) => b[1] - a[1]).slice(0, 4).filter(q => q[1] > .5).map(([n, v]) => `${n} +${v.toFixed(1)}`).join(', ') + ')').join('; '); }
  return `${(all * k).toFixed(0)} ms a second, longest picture ${most.toFixed(0)} ms | ` + Object.entries(T).sort((a, b) => b[1] - a[1]).slice(0, top).filter(([, v]) => v * k > 2).map(([n, v]) => `${n} ${(v * k).toFixed(0)}`).join(', ');
}
