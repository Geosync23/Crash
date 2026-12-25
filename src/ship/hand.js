/* A hand on the ship: the tools of jet/touch.js on her plating, and one of our own. What a tool opens is a real opening: the sea finds it by itself.
     const H = new ShipHand({ canvas, camera, getState: () => ({ S, J, blast(p), begin(h, part, tool), wake(), blocked, paused, speed, ride, sparks }) })
     H.on, H.tool as in touch.js      H.frame(dt) once a picture      H.busy_ is it still at work (then she may not glide)                          */
import { Touch, TOOLS } from '../jet/touch.js';
import { HULL, HOUSE, DECK, FLOOR, BULK, TANK, FUNNEL, ROOF, WING } from './ship.js';
const HINT = { pull: 'Grab the plating and drag. It gives, then lets go.', cut: 'Draw a line along the hull. It opens where you drew it.', hole: 'Tap to punch out a plate. Below the waterline this has consequences.' };
export const HANDS = [...TOOLS.map(t => ({ ...t, hint: HINT[t.id] || t.hint })), { id: 'blast', name: 'Blast', hint: 'Tap anywhere on her. Stand back first.' }];
const PART = { [HULL]: 'Hull plating', [HOUSE]: 'Deckhouse', [DECK]: 'Deck', [FLOOR]: 'Lower deck', [BULK]: 'Bulkhead', [TANK]: 'Double bottom', [FUNNEL]: 'Funnel', [ROOF]: 'Roof', [WING]: 'Bridge wing' };
export class ShipHand extends Touch {
  shells() { const s = this.state(); return [{ S: s.S, J: s.J, craft: { len: 66 } }]; }
  name(h) { return PART[h.S.kind[h.tri]] || 'Ship'; }
  get busy_() { const S = this.state().S; return this._on && (this.busy || this.q.length > 0) || this.quiet > S.time && this.quiet < S.time + 1; }
  begin(h) { if (h && this.mine.tool === 'blast') { this.state().begin(h, this.name(h), 'blast'); this.state().wake(); this.state().blast(this.at(h)); this.mine = null; return; } super.begin(h); }
}
