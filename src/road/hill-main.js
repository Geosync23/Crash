/* What the mode itself (main.js) needs on the hill: the land as the emergency services see it, and what the claim form has to say. */
import { along, across, spot, height, EDGE, END } from './lay.js';
import { rise, wide } from './hill.js';
const { abs } = Math;
/* they come by the road, on the shoulder; nothing on wheels leaves it where the ground falls away */
export const land = () => ({
  narrow: () => false, off: (x, z) => { const d = across(x, z); return abs(d) > wide(along(x, z), d < 0 ? -1 : 1) + 9; }, cut: (ax, az, bx, bz) => abs(rise(along(ax, az)) - height(bx, bz)) > 9, solids: { list: [] }, trees: { near: () => [] }, _unwarp: (x, z) => [x, z],
  lines: [-1, 1].flatMap(s => Array.from({ length: 24 }, (_, k) => -END + 40 + k * (2 * END - 80) / 24).map(x => { const a = spot(x, s * (EDGE - 1.4)), b = spot(x + (2 * END - 80) / 24, s * (EDGE - 1.4)); return { type: 3, seg: [[a[0], a[2]], [b[0], b[2]]] }; })) });
export const SAID = { 'Over the edge': 'The vehicle was last seen admiring the view.', 'Missing rail': 'The rail has since arrived. It has been signed for.', 'Rockslide': 'The hill has been contacted and declines to move back.', 'Brakes fail': 'The brakes were tested last at the top. They were needed further down.', 'Runaway wheel': 'The wheel finished ahead of its truck.' };
export function remark(S, r) {
  let over = 0, rails = 0, deep = 0; for (let i = 0; i < S.NV; i++) if (S.mode[i] && S.spec[i] && S.inv[i]) { const s = S.sx(i), d = abs(S.sd(i)); if (d > wide(s, S.sd(i) < 0 ? -1 : 1) + 2 && abs(s) < END) { over++; deep = Math.max(deep, rise(s) - S.P[i * 3 + 1]); } } for (let i = S.fixed0; i < S.fixed1; i++) if (S.kind[i] === 'rail' && S.mode[i] !== 4) rails++;
  if (over) r.splice(1, 0, `${over} ${over > 1 ? 'vehicles' : 'vehicle'} left the road by the scenic route${deep > 5 ? `, the lowest of them ${Math.round(deep)} meters below it` : ''}.`); if (rails > 4) r.splice(2, 0, `${rails * 4} meters of guardrail did what they could.`);
}
