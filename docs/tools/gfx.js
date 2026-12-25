/* What a preset of the graphics settings costs, measured inside the page:

     Q=- QUERY=gfx=low DPR=3 PHONE=1 SIZE=195x422 SEED=3 node docs/tools/shot.mjs jet /tmp/x "__jet.fail('wing')" "hit 40" "run 3" "import('/docs/tools/gfx.js').then(m => m.cost(__jet))"

   Q=- leaves the landscape to the preset. A quarter of a phone's picture is enough, and quicker.
   cost(X, n = 6) -> draw calls and triangles of one picture, its pixels in millions (what the scene is drawn at, times the samples), script and drawing in
   milliseconds. The graphics chip of a test machine is often a program: its times say which of two presets is cheaper, not how long a phone takes. */
export function cost(X, n = 6) {
  const R = X.R3 || X.stage.renderer, gl = R.getContext(), V = X.view, comp = V.comp, px = new Uint8Array(4), G = X.G, render = comp.render, S = R.shadowMap; let draw = 0, all = 0, calls = 0, tris = 0; void S;
  comp.render = function (...a) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); render.apply(this, a); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); draw += performance.now() - t; calls += R.info.render.calls; tris += R.info.render.triangles; };
  X.tick(1 / 60); X.tick(1 / 60); draw = calls = tris = 0; const t0 = performance.now(); for (let i = 0; i < n; i++) X.tick(1 / 60); all = performance.now() - t0; comp.render = render; void G;
  const t = comp.renderTarget1; return { level: V.v && X.gfx.level, world: V.built, calls: Math.round(calls / n), triangles: Math.round(tris / n / 1000) + 'k', pixels: +(t.width * t.height / 1e6).toFixed(2), samples: t.samples, script: +((all - draw) / n).toFixed(1), draw: +(draw / n).toFixed(0) };
}
