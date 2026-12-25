/* What the ship tells the sound engine, once per picture (src/sound). It reads and changes nothing */
import { Live } from '../sound/live.js';
const FAM = ['crash', 'pane', 'body', 'blast', 'debris', 'earth', 'tear', 'glass', 'creak', 'rivet', 'plate', 'heavy', 'splash', 'sea', 'shipeng', 'shiphorn', 'rapids', 'ice', 'grind0', 'grind2', 'scree1', 'wind1'];
export class ShipEars {
  /* get() -> { M, G, S, tape, camera, sea(x, z) } */
  constructor(get) { this.get = get; this.was = null; this.shake = 0; this.snd = new Live({ scene: 'ship', active: () => get().G.active, only: FAM }); }
  frame(moved) {
    const { M, G, S, tape, camera, sea } = this.get(), s = this.snd; if (!s.on || !M) return; if (G.phase !== 'run') { if (this.was) { this.was = null; s.reset(); } return; } const cam = camera.position.toArray(), ts = G.tsUser === '0' ? 0 : Math.min(1, G.ts), wet = cam[1] < sea(cam[0], cam[2]) - .2 && G.inside < 0 ? 1 : 0, inn = G.inside >= 0 ? 1 : 0;
    if (tape.on) { s.now2 = [inn, wet]; s.again(tape.t, cam, tape.hold || tape.done ? 0 : ts, inn); return; } if (this.was !== M) { this.was = M; this.t0 = M.time; this.shake = G.shake; s.reset(); } if (!moved) { if (!ts) s.rest(); return; }
    let flow = 0; for (const P of M.parts) for (const f of P.F?.flows || []) if (f.b < 0) flow += Math.abs(f.Q || 0); const i = M.info || {}, jolt = Math.max(0, G.shake - this.shake); this.shake = G.shake; const touch = M.iceAt >= 0 && M.time >= M.iceAt;
    s.tick({ t: M.time, cam, pos: M.parts[0].com.slice(), pop: S.popped, tear: S.tears, plastic: S.plastic, ice: touch && M.time < M.iceAt + 40, speed: M.hitV || M.V || 0, eng: M.sunk >= 0 || flow > 60 ? 0 : Math.min(1, (i.speed ?? M.V ?? 0) / 8 + .12), list: i.list || 0, trim: i.trim || 0, flow, parts: M.parts.length, waves: G.waves ?? 1, in: inn, deep: wet, sunk: M.sunk >= 0, jolt: touch && M.time < M.iceAt + .3 ? 0 : jolt }, [], ts);
  }
}
