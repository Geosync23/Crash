/* The freight train of "Eventual Freight": one or two diesels, a string of mixed wagons put together afresh every time, a caboose.
   The bodies are in wagons.js, the looks in freight-look.js, the loads in freight-items.js and freight-loads.js.
     TRAIN.consist(n) -> [kind, direction] from the front, n vehicles in all; no two alike. TRAIN.cars is a new length each time it is asked
     kind: 'type' or 'type:variant', for example 'flat:logs', 'tank:tonic', 'boxes:1'; its first part names the body in WAGON
     PAINT(kind): which sheet of paint a kind uses; SPEC[kind] for whoever wants to know the figures                                    */
import { buildBody } from './body.js';
import { WAGON } from './wagons.js';

/* what a tank may hold. burns: 0 not at all, 1 like petrol; litres; thick: how slowly it runs */
export const TANKS = {
  tonic: { what: 'hair tonic', burns: .9, litres: 62000, thick: 1, text: 'HAIR TONIC, INDUSTRIAL' },
  milk: { what: 'milk', burns: 0, litres: 60000, thick: 1, text: 'MILK. Do not shake.' },
  syrup: { what: 'pancake syrup', burns: .15, litres: 58000, thick: 9, text: 'PANCAKE SYRUP' },
};
/* loads of the flat wagon and their weight in kg */
export const FLATS = { logs: 26000, pipes: 24000, coils: 62000, yacht: 14000, pineapple: 16000, organ: 12000, gnome: 11000 };
const ODD = ['yacht', 'pineapple', 'organ', 'gnome'];
const PLANS = [[[-6.3, -.24, 9000], [.24, 6.3, 12000]], [[-6.2, 6.0, 17000]]];

export const SPEC = {};
export function specOf(kind) {
  if (SPEC[kind]) return SPEC[kind]; const [type, v] = kind.split(':'), W = WAGON[type];
  return SPEC[kind] = { ...W.spec, id: 'freight', type, variant: v, stand: W.stand, load: J => { J.type = type; J.variant = v; if (type === 'flat') J.loadKg = FLATS[v]; if (type === 'boxes') J.plan = PLANS[+v]; if (type === 'tank') J.tank = TANKS[v]; W.spec.load?.(J); } };
}
/* kinds that look the same share one sheet of paint */
export const PAINT = kind => { const [t, v] = kind.split(':'); return t === 'flat' || t === 'carrier' ? 'flat' : t === 'box' || t === 'tank' || t === 'boxes' ? kind : t; };
export const make = kind => { const J = buildBody(specOf(kind)); J.kind = kind; return J; };

const pick = L => L[Math.random() * L.length | 0];
const DRAW = [ /* weight in the lottery, what comes out */
  [3, () => 'box:' + pick([0, 1])], [2.4, () => 'tank:' + pick(['tonic', 'tonic', 'milk', 'syrup'])], [3, () => 'boxes:' + pick([0, 0, 1])], [3, () => 'hopper'], [1.4, () => 'grain'], [1.8, () => 'carrier'],
  [1.7, () => 'flat:logs'], [1.4, () => 'flat:pipes'], [1.4, () => 'flat:coils']];
export const TRAIN = {
  id: 'freight', name: 'Freight', top: 25, notch: [0, .25, .5, 1, 1.75], price: 3.4e5, power: .75, brake: .8, few: 9,
  get cars() { return 12 + (Math.random() * 5 | 0); },
  /* only what this train needs is painted */
  ready(L) { for (const k in SPEC) delete SPEC[k]; for (const [k] of L) specOf(k); },
  consist(n) {
    n = Math.max(4, Math.min(28, n)); const locos = n > 13 ? 2 : 1, L = Array.from({ length: locos }, () => ['loco', 1]), left = n - locos - 1; let odd = pick(ODD), last = 'x', total = DRAW.reduce((a, b) => a + b[0], 0); const mid = [];
    while (mid.length < left) { let q = Math.random() * total, i = 0; while (q > DRAW[i][0]) q -= DRAW[i++][0]; const k = DRAW[i][1](); if (k.split(':')[0] === last || mid.filter(m => m === k).length > 1 + left / 8) continue; last = k.split(':')[0]; mid.push(k); }
    /* always something absurd, always coal or gravel, and in long trains a second oddity */
    mid[Math.min(left - 1, 1 + (Math.random() * Math.min(5, left - 1) | 0))] = 'flat:' + odd; if (!mid.includes('hopper')) mid[left > 2 ? 0 : left - 1] = 'hopper'; /* and a tank, of the kind that burns, or a leak would be dull */ if (!mid.includes('tank:tonic')) { const t = mid.findIndex(m => m.startsWith('tank')), i = t >= 0 ? t : mid.findLastIndex(m => m !== 'hopper' && m !== 'flat:' + odd); if (i >= 0) mid[i] = 'tank:tonic'; } if (left > 14) mid[left - 3] = 'flat:' + pick(ODD.filter(o => o !== odd));
    for (const k of mid) L.push([k, Math.random() < .5 ? 1 : -1]); L.push(['hut', -1]);
    this.ready(L); return L;
  },
};
