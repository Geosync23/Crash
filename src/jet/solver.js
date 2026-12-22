// The beam solver compiled to WebAssembly: the same arithmetic in the same order as Shell.solve(), about 1.7x faster.
// Where WebAssembly is missing the JavaScript version simply stays in place. Source (AssemblyScript) is at the end.
const BYTES = 'AGFzbQEAAAABHQFgGX9/fHx/f39/f39/f39/f39/f39/f39/f38AAg8BA2VudgZtZW1vcnkCAAEDAgEABhcDfAFEAAAAAAAAAAALfwFBAAt/AUEACwcrBQR3b3JrAwAGcG9wcGVkAwEGZmFpbGVkAwIFc29sdmUAAAZtZW1vcnkCAAqrCAGoCAMKfxB8AX0DQCAAIBtKBEACQCAPIBtqLQAARQ0AIAggG0ECdCIcaigCACEfIAcgHGooAgAiICAVai0AAEEPSwR/IBUgH2otAABBD0sFQQALDQAgBiAgQQN0aisDACEoIAYgH0EDdGorAwAhJUQAAAAAAADwPyAfQRhsIh0gBGoiHisDACAgQRhsIhwgBGoiISsDAKEiKSApoiAeKwMIICErAwihIiogKqKgIB4rAxAgISsDEKEiKyAroqCfRJXWJugLLhE+oCIsoyEtIAsgG0EDdCIeaisDACInICwgCSAeaisDACIuoSIkoiIvmSIwIA0gHmorAwAiI2QEQCAKIB5qKwMAITEgDiAeaisDACEyIBAgG2otAAAiIQRAICFBAkYEfyAsIDFEZmZmZmZm9j+iZCAwIDJkciAsIDFEzczMzMzM3D+iY3IFQQALBEAgDyAbakEAOgAADAMLBSAvRAAAAAAAAAAAZAR/IBMgG0ECdGooAgAgAUgFQQALBEAgESAbaiIiLQAAIh4EfyAvIDIgHrdEmpmZmZmZ4T+iIBIgG2otAAC3o0TNzMzMzMzcP6CiZAR/ICIgHkEBazoAACATIBtBAnRqIAFBAWo2AgAgGCAaSgRAIBYgGkECdGogGzYCACAaQQFqIRoLIB5BAUYgGCAZSnEEfyAXIBlBAnRqIBs2AgAgGUEBagUgGQsFIBkLBSAsIDEgA6JkIC8gMmRyBH8gEyAbQQJ0aiABQQZqNgIAIBggGUoEfyAXIBlBAnRqIBs2AgAgGUEBagUgGQsFIBkLCyEZCwsgLCAxoyIyRM3MzMzMzNw/YwRAICNEzczMzMzM3D8gMqFEAAAAAAAAKECiRAAAAAAAAPA/oKIhIwsgIyAwYwRAIAkgG0EDdGogLiAsICOaICMgL0QAAAAAAAAAAGMbICejIiShIC6hIiygOQMAICYgLJkiLCAjoqAhJiAUICBBAnRqIh4qAgAhMyAeIDMgIUEBRwR8ICwgMaNEmpmZmZmZ6T+iBSAsRJqZmZmZmbk/ogu2IjOSOAIAIBQgH0ECdGoiHiAeKgIAIDOSOAIACwsgBSAdaiIdKwMAIiMgBSAcaiIcKwMAIiyhICkgLaIiKaIgHSsDCCIuIBwrAwgiL6EgKiAtoiIqoqAgHSsDECIwIBwrAxAiMaEgKyAtoiIroqAhLSAcICwgKSACmiAnICQgAiAtoqCiIAwgG0EDdGorAwAiJCAtoqCiIAIgKCAloKIgAiAnoiAkoKJEAAAAAAAA8D+goyIkICiiIieioTkDACAcIC8gKiAnoqE5AwggHCAxICsgJ6KhOQMQIB0gIyApICQgJaIiI6KgOQMAIB0gLiAqICOioDkDCCAdIDAgKyAjoqA5AxALIBtBAWohGwwBCwsgJiQAIBokASAZJAIL';
const FIELDS = ['p', 'v', 'w', 'ba', 'bb', 'L', 'L0', 'k', 'c', 'fy', 'fb', 'on', 'bt', 'riv', 'rivN', 'cool', 'dmg', 'slp'], CAP = 4096;
let mod; const compiled = () => { if (mod === undefined) try { mod = new WebAssembly.Module(Uint8Array.from(atob(BYTES), c => c.charCodeAt(0))); } catch { mod = null; } return mod; };
export function attach(S, tear) { // move the shell's arrays into shared memory, then swap its solve()
  const m = compiled(); if (!m) return false; let size = 1024; const at = {}; for (const n of FIELDS) { at[n] = size; size += S[n].byteLength + 15 & ~15; } const pops = size, fails = size + CAP * 4; size += CAP * 8;
  let mem, X; try { mem = new WebAssembly.Memory({ initial: Math.ceil(size / 65536) }); X = new WebAssembly.Instance(m, { env: { memory: mem } }).exports; } catch { return false; }
  for (const n of FIELDS) { const a = new S[n].constructor(mem.buffer, at[n], S[n].length); a.set(S[n]); S[n] = a; } const P = new Int32Array(mem.buffer, pops, CAP), Q = new Int32Array(mem.buffer, fails, CAP), args = FIELDS.map(n => at[n]);
  S.solve = () => { X.solve(S.nb, S.tick, S.h, tear.e, ...args, pops, fails, CAP); S.plastic += X.work.value; const n = X.popped.value, f = X.failed.value; S.popped += n; for (let i = 0; i < n; i++) S.pop(P[i]); for (let i = 0; i < f; i++) S.fail.push(Q[i]); }; return true;
}
/*
// Beam solver: same arithmetic, same order as Shell.solve() in shell.js.
@inline function F(p: i32, i: i32): f64 { return load<f64>(p + (i << 3)); }
@inline function SF(p: i32, i: i32, x: f64): void { store<f64>(p + (i << 3), x); }
@inline function I(p: i32, i: i32): i32 { return load<i32>(p + (i << 2)); }
@inline function B(p: i32, i: i32): i32 { return load<u8>(p + i); }
export let work: f64 = 0; export let popped: i32 = 0; export let failed: i32 = 0;
export function solve(nb: i32, tick: i32, h: f64, tuf: f64, p: i32, v: i32, w: i32, ba: i32, bb: i32, L: i32, L0: i32, k: i32, c: i32, fy: i32, fb: i32, on: i32, bt: i32, riv: i32, rivN: i32, cool: i32, dmg: i32, slp: i32, pops: i32, fails: i32, cap: i32): void {
  let W: f64 = 0, np = 0, nf = 0;
  for (let i = 0; i < nb; i++) {
    if (!B(on, i)) continue; const na = I(ba, i), n2 = I(bb, i); if (B(slp, na) > 15 && B(slp, n2) > 15) continue;
    const pa = p + na * 24, pb = p + n2 * 24, va = v + na * 24, vb = v + n2 * 24, wa = F(w, na), wb = F(w, n2), dx = load<f64>(pb) - load<f64>(pa), dy = load<f64>(pb, 8) - load<f64>(pa, 8), dz = load<f64>(pb, 16) - load<f64>(pa, 16), l = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, il = 1.0 / l, ki = F(k, i);
    const Li = F(L, i); let ext = l - Li; const f = ki * ext, af = abs(f), fyi = F(fy, i);
    if (af > fyi) {
      const t = B(bt, i), l0 = F(L0, i), fbi = F(fb, i);
      if (t == 0) { if (f > 0 && I(cool, i) < tick) { const r = B(riv, i); if (r) { if (f > fbi * (.45 + .55 * f64(r) / f64(B(rivN, i)))) { store<u8>(riv + i, r - 1); store<i32>(cool + (i << 2), tick + 1); if (np < cap) store<i32>(pops + (np++ << 2), i); if (r == 1 && nf < cap) store<i32>(fails + (nf++ << 2), i); } } else if (f > fbi || l > l0 * tuf) { store<i32>(cool + (i << 2), tick + 6); if (nf < cap) store<i32>(fails + (nf++ << 2), i); } } }
      else if (t == 2 && (af > fbi || l > l0 * 1.4 || l < l0 * .45)) { store<u8>(on + i, 0); continue; }
      let y = fyi; const s = l / l0; if (s < .45) y *= 1 + 12 * (.45 - s);
      if (af > y) { const e = (f < 0 ? -y : y) / ki, d = l - e - Li; SF(L, i, Li + d); ext = e; const q = abs(d); W += q * y; const z = f32(t != 1 ? q / l0 * .8 : q * .1), da = dmg + (na << 2), db = dmg + (n2 << 2); store<f32>(da, load<f32>(da) + z); store<f32>(db, load<f32>(db) + z); }
    }
    const nx = dx * il, ny = dy * il, nz = dz * il, ax = load<f64>(va), ay = load<f64>(va, 8), az = load<f64>(va, 16), bx = load<f64>(vb), by = load<f64>(vb, 8), bz = load<f64>(vb, 16), ci = F(c, i);
    const rel = (bx - ax) * nx + (by - ay) * ny + (bz - az) * nz, j = -h * (ki * (ext + h * rel) + ci * rel) / (1 + h * (wa + wb) * (h * ki + ci)), ja = j * wa, jb = j * wb;
    store<f64>(va, ax - nx * ja); store<f64>(va, ay - ny * ja, 8); store<f64>(va, az - nz * ja, 16); store<f64>(vb, bx + nx * jb); store<f64>(vb, by + ny * jb, 8); store<f64>(vb, bz + nz * jb, 16);
  }
  work = W; popped = np; failed = nf;
}
*/
