// The cars' beam solver compiled to WebAssembly: the same arithmetic in the same order as World.solveBeams().
// Where WebAssembly is missing the JavaScript version simply stays in place. Source (AssemblyScript) is at the end.
const BYTES = 'AGFzbQEAAAABFwFgE398fH9/f39/f39/f39/f39/f38AAg8BA2VudgZtZW1vcnkCAAADAgEABhICfAFEAAAAAAAAAAALfwFBAAsHIwQEd29yawMAB3NuYXBwZWQDAQVzb2x2ZQAABm1lbW9yeQIACv8IAfwIAgh/EnwDQCAAIBpKBEACQCAPIBpqLQAARQ0AIAYgGkECdCIUaigCACIXQRhsIhkgA2ohFSAHIBRqKAIAIhZBGGwiGCADaiEUIAUgF0EDdGorAwAhKSAFIBZBA3RqKwMAISxEAAAAAAAA8D8gFCsDACAVKwMAoSIiICKiIBQrAwggFSsDCKEiKCAooqAgFCsDECAVKwMQoSInICeioJ9EldYm6AsuET6gIiGjISYgISAIIBpBA3QiFWorAwAiIKEhJSAKIBVqKwMAIRsgCyAVaisDACErIBAgGmotAAAiFARAIBRBAUYgJUQAAAAAAAAAAGRxDQEgFEEDRiAlRAAAAAAAAAAAY3ENASAUQQJGBEAgISAJIBVqKwMAIh2jIhxErkfhehSu5z9jBHwgISAdRK5H4XoUruc/oiIcoSAgIByhIBuiIBtEAAAAAAAAOUCiIhujoSElIBsFIBxEzczMzMzM9D9kBHwgISAdRM3MzMzMzPQ/oqEhJSAbRAAAAAAAAChAogUgGwsLIRsLCyAbICWiIh+aIB8gH0QAAAAAAAAAAGMbIh0gDSAaQQN0aisDAGQEQCAPIBpqQQA6AAAgEyIUQQFqIRMgEiAUQQJ0aiAaNgIADAELIB0gDCAaQQN0IhRqKwMAIh5kBEAgISAJIBRqKwMAIiSjIiMgDiAaQQJ0aioCALsiHEQAAAAAAADwP6BkICNEAAAAAAAA8D8gHKFjcgRAIA8gGmpBADoAACATIhRBAWohEyASIBRBAnRqIBo2AgAMAgsgHSAjRAAAAAAAAOA/YwR8IB5EAAAAAAAA4D8gI6FEAAAAAAAALECiRAAAAAAAAPA/oKIFICNEAAAAAAAA9D9kBHwgHiAjRAAAAAAAAPS/oEQAAAAAAAAoQKJEAAAAAAAA8D+gogUgHgsLIh5kBEAgISAemiAeIB9EAAAAAAAAAABjGyAboyIloSIdICChIRwgCCAaQQN0IhRqIB05AwAgKiAcmiAcIBxEAAAAAAAAAABjGyIcIB6ioCEqIBwgJKMiHUSamZmZmZnhP6IhHCACRAAAAAAAAAAAYiAjRM3MzMzMzNw/ZHEEQCAMIBRqIhQgFCsDAEQAAAAAAADwPyAdIAKiRAAAAAAAAOA/pKGiOQMACyARIBdBAnRqIhQgFCoCALsgHKC2OAIAIBEgFkECdGoiFCAUKgIAuyAcoLY4AgALCyABmiAbICUgASAEIBhqIhUrAwAiJSAEIBlqIhQrAwAiJKEgIiAmoiIjoiAVKwMIIiIgFCsDCCIhoSAoICaiIiCioCAVKwMQIh8gFCsDECIeoSAnICaiIh2ioCIcoqCiICsgHKKgoiABICkgLKCiIAEgG6IgK6CiRAAAAAAAAPA/oKMiHCApoiEbIBQgJCAjIBuioTkDACAUICEgICAboqE5AwggFCAeIB0gG6KhOQMQIBUgJSAjIBwgLKIiG6KgOQMAIBUgIiAgIBuioDkDCCAVIB8gHSAboqA5AxALIBpBAWohGgwBCwsgKiQAIBMkAQs=';
const FIELDS = ['p', 'v', 'w', 'ba', 'bb', 'L', 'L0', 'k', 'c', 'fy', 'fb', 'mx', 'on', 'bt', 'dmg'];
export function attach(W) { // move the world's arrays into shared memory, then swap its solver
  let size = 1024; const at = {}; for (const n of FIELDS) { at[n] = size; size += W[n].byteLength + 15 & ~15; } const out = size; size += W.on.length * 4;
  let mem, X; try { mem = new WebAssembly.Memory({ initial: Math.ceil(size / 65536) }); X = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(BYTES), c => c.charCodeAt(0))), { env: { memory: mem } }).exports; } catch { return false; }
  for (const n of FIELDS) { const a = new W[n].constructor(mem.buffer, at[n], W[n].length); a.set(W[n]); W[n] = a; } const O = new Int32Array(mem.buffer, out, W.on.length), args = FIELDS.map(n => at[n]);
  W.solveBeams = h => { X.solve(W.nb, h, W.soft || 0, ...args, out); W.plastic += X.work.value; for (let i = 0, n = X.snapped.value; i < n; i++) W.broken.push(O[i]); }; return true;
}
/*
// Beam solver: same arithmetic, same order as World.solveBeams() in physics.js.
@inline function F(p: i32, i: i32): f64 { return load<f64>(p + (i << 3)); }
@inline function SF(p: i32, i: i32, x: f64): void { store<f64>(p + (i << 3), x); }
@inline function I(p: i32, i: i32): i32 { return load<i32>(p + (i << 2)); }
@inline function B(p: i32, i: i32): i32 { return load<u8>(p + i); }
export let work: f64 = 0; export let snapped: i32 = 0;
export function solve(nb: i32, h: f64, soft: f64, p: i32, v: i32, w: i32, ba: i32, bb: i32, L: i32, L0: i32, k: i32, c: i32, fy: i32, fb: i32, mx: i32, on: i32, bt: i32, dmg: i32, out: i32): void {
  let W: f64 = 0, n = 0;
  for (let i = 0; i < nb; i++) {
    if (!B(on, i)) continue; const na = I(ba, i), n2 = I(bb, i);
    const pa = p + na * 24, pb = p + n2 * 24, va = v + na * 24, vb = v + n2 * 24, wa = F(w, na), wb = F(w, n2), dx = load<f64>(pb) - load<f64>(pa), dy = load<f64>(pb, 8) - load<f64>(pa, 8), dz = load<f64>(pb, 16) - load<f64>(pa, 16), l = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, il = 1.0 / l, t = B(bt, i), Li = F(L, i);
    let ext = l - Li, ki = F(k, i); const ci = F(c, i);
    if (t != 0) { if (t == 1 && ext > 0) continue; if (t == 3 && ext < 0) continue; if (t == 2) { const l0 = F(L0, i), s = l / l0; if (s < .74) { ext = l - l0 * .74 - (Li - l0 * .74) * ki / (ki * 25); ki *= 25; } else if (s > 1.3) { ext = l - l0 * 1.3; ki *= 12; } } }
    const f = ki * ext, af = f < 0 ? -f : f; if (af > F(fb, i)) { store<u8>(on + i, 0); store<i32>(out + (n++ << 2), i); continue; }
    let y = F(fy, i);
    if (af > y) {
      const l0 = F(L0, i), s = l / l0, m = <f64>load<f32>(mx + (i << 2)); if (s > 1 + m || s < 1 - m) { store<u8>(on + i, 0); store<i32>(out + (n++ << 2), i); continue; }
      if (s < .5) y *= 1 + 14 * (.5 - s); else if (s > 1.25) y *= 1 + 12 * (s - 1.25);
      if (af > y) { const e = (f < 0 ? -y : y) / ki, nl = l - e, dl = nl - Li; SF(L, i, nl); ext = e; const q = dl < 0 ? -dl : dl; W += q * y; const d = q / l0 * .55; if (soft != 0 && s > .45) SF(fy, i, F(fy, i) * (1 - min(.5, q / l0 * soft))); const da = dmg + (na << 2), db = dmg + (n2 << 2); store<f32>(da, <f32>(<f64>load<f32>(da) + d)); store<f32>(db, <f32>(<f64>load<f32>(db) + d)); }
    }
    const nx = dx * il, ny = dy * il, nz = dz * il, ax = load<f64>(va), ay = load<f64>(va, 8), az = load<f64>(va, 16), bx = load<f64>(vb), by = load<f64>(vb, 8), bz = load<f64>(vb, 16);
    const rel = (bx - ax) * nx + (by - ay) * ny + (bz - az) * nz, j = -h * (ki * (ext + h * rel) + ci * rel) / (1 + h * (wa + wb) * (h * ki + ci)), ja = j * wa, jb = j * wb;
    store<f64>(va, ax - nx * ja); store<f64>(va, ay - ny * ja, 8); store<f64>(va, az - nz * ja, 16); store<f64>(vb, bx + nx * jb); store<f64>(vb, by + ny * jb, 8); store<f64>(vb, bz + nz * jb, 16);
  }
  work = W; snapped = n;
}
*/
