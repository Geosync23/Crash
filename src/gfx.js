/* Graphics settings, one set for all modes. Nothing in here may change the physics or how a crash goes: fewer triangles yes, gone no.
   One exception, and it says so: 'cars', how many vehicles are on the highway (road/traffic.js).

     import { gfx } from './gfx.js'
     gfx.v.shadows                     the value in force (GROUPS below lists them all)
     gfx.set('shadows', 2)             changes one thing: the preset becomes 'custom'. Stored at once
     gfx.preset('high')                all of them; gfx.level: the preset in force, or 'custom'
     gfx.on((changed, v) => ...)       changed: Set of names
     gfx.quality()                     'low' | 'phone' | 'high': what a mode builds its world with. ?q= in the address comes first
     gfx.device()                      the same for what can be bumped into; no setting changes it
     gfx.section(() => view)           the section 'Graphics' for the menu (ui/panel.js); view: the Screen of that mode (screen.js), which says
                                       what the mode has. What it does not have is not shown
     ?gfx=low in the address           a preset for this visit only, nothing stored (tests)

   To add a setting: a line in GROUPS, a value in every row of PRESETS, and somebody who listens. No setting without an effect. */
const touch = globalThis.matchMedia?.('(pointer: coarse)').matches, KEY = 'tl-gfx', query = new URLSearchParams(globalThis.location?.search || '');
export const LEVELS = [['min', 'Minimum'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High'], ['ultra', 'Ultra'], ['max', 'Maximum']];
/* 'high' is what a phone always got, 'ultra' what a computer always got */
const TASTE = { fps: 0, keep: 'auto', auto: true, floor: .5, reach: 1, thick: 1, fringe: 1, vignette: 1, bars: true, ripple: true, shake: 1, bright: 1, color: 1, blur: 0 };
const PRESETS = {
  min:   { ...TASTE, res: .8, aa: 0, shadows: 0, smoke: 0, sparks: .4, debris: .5, objects: .5, traffic: .5, cars: 0, trees: .5, grass: 0, water: 0, world: 'low', bloom: 0, grain: 0, sharpen: 0 },
  low:   { ...TASTE, res: 1, aa: 0, shadows: 1, smoke: 0, sparks: .7, debris: .7, objects: .7, traffic: .7, cars: 1, trees: .7, grass: .5, water: 1, world: 'low', bloom: 1, grain: 1, sharpen: 0 },
  med:   { ...TASTE, res: 1.3, aa: 2, shadows: 2, smoke: 1, sparks: 1, debris: .85, objects: .85, traffic: .85, cars: 2, trees: .85, grass: .75, water: 1, world: 'phone', bloom: 1, grain: 1, sharpen: 0 },
  high:  { ...TASTE, res: 1.6, aa: 2, shadows: 2, smoke: 2, sparks: 1, debris: 1, objects: 1, traffic: 1, cars: 3, trees: 1, grass: 1, water: 2, world: 'phone', bloom: 1, grain: 1, sharpen: 0 },
  ultra: { ...TASTE, res: 2, aa: 4, shadows: 3, smoke: 3, sparks: 1, debris: 9, objects: 9, traffic: 1, cars: 4, trees: 1, grass: 1, water: 2, world: 'high', bloom: 1, grain: 1, sharpen: 0 },
  max:   { ...TASTE, res: 99, aa: 8, shadows: 4, smoke: 3, sparks: 1, debris: 9, objects: 9, traffic: 1, cars: 5, trees: 1.4, grass: 1, water: 3, world: 'high', bloom: 1, grain: 1, sharpen: 0 },
};
const NAMES = Object.keys(PRESETS.high), HOME = touch ? 'high' : 'ultra';

class Settings {
  constructor() {
    this.fns = new Set(); this.base = { ...PRESETS[HOME] }; let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* private window */ }
    const want = query.get('gfx'); this.dry = !!PRESETS[want]; if (this.dry) this.v = { ...PRESETS[want] }; else { this.v = { ...PRESETS[PRESETS[kept?.level] ? kept.level : HOME] }; if (kept?.level === 'custom') for (const k of NAMES) if (typeof kept.v?.[k] === typeof this.v[k]) this.v[k] = kept.v[k]; }
    if (!kept && !this.dry) try { if (localStorage.getItem('tl.vol3d') === '0') this.v.smoke = 0; } catch { /* the old switch */ }
    this.show = !!kept?.show; this.find();
  }
  find() { this.level = LEVELS.find(([k]) => NAMES.every(n => PRESETS[k][n] === this.v[n]))?.[0] || 'custom'; }
  save() { this.find(); if (this.dry) return; try { localStorage.setItem(KEY, JSON.stringify({ level: this.level, v: this.v, show: this.show })); } catch { /* not kept, then */ } }
  tell(C) { this.save(); if (C.size) for (const f of this.fns) f(C, this.v); }
  on(f) { this.fns.add(f); return () => this.fns.delete(f); }
  set(k, x) { if (this.v[k] === x) return; this.v[k] = x; this.tell(new Set([k])); }
  preset(id) { const P = PRESETS[id]; if (!P) return; const C = new Set(NAMES.filter(k => this.v[k] !== P[k])); Object.assign(this.v, P); this.tell(C); }
  quality() { const q = query.get('q'); return q === 'low' || q === 'phone' || q === 'high' ? q : this.v.world; }
  /* the same for everything that somebody can bump into (trees, rubble, ice, the number of cars): that goes by the device alone, never by a setting */
  device() { const q = query.get('q'); return q === 'low' || q === 'phone' || q === 'high' ? q : touch ? 'phone' : 'high'; }
  get home() { return HOME; }
  section(view) { return section(view); }
}
export const gfx = new Settings();

const PC = L => L.map(([v, t]) => [v, t]), LESS = [[.5, 'Low'], [.7, 'Reduced'], [.85, 'Medium'], [1, 'High']], DETAIL = [...LESS, [9, 'Everything']], ON = [[0, 'Off'], [1, 'On']], some = (a, b) => [[0, 'Off'], [.5, a], [1, b]];
/* need: what the mode must have (Screen.has); later: takes effect when the game is started again */
export const GROUPS = [
  ['picture', 'Picture', [
    { k: 'res', label: 'Resolution', hint: 'Share of the screen\'s own pixels, each way. The dearest thing there is for the graphics chip.', list: v => v.sharp() },
    { k: 'auto', label: 'Lower it by itself', hint: 'When the graphics chip cannot keep up, the picture gets coarser, and sharper again when there is room.', kind: 'switch' },
    { k: 'floor', label: 'Never below', hint: 'Of the resolution chosen above.', list: () => [[.5, '50 %'], [.7, '70 %'], [.85, '85 %']], when: v => v.auto },
    { k: 'fps', label: 'Pictures a second, at most', hint: 'Fewer pictures leave more time for each of them, and more battery.', list: v => v.rates() },
    { k: 'keep', label: 'When it gets tight', hint: 'What gives way when the sums take too long. Automatic: smoothness while Speed is on Auto, the speed you chose otherwise.', list: () => [['auto', 'Automatic'], ['speed', 'Keep the speed'], ['smooth', 'Keep it smooth']] },
    { k: 'aa', label: 'Edge smoothing', hint: 'Fewer steps along slanting edges. Costs memory and a little speed.', list: v => v.edges() },
    { k: 'show', label: 'Read-out', hint: 'Pictures a second, resolution, and the share of the speed that is kept.', kind: 'switch', own: true }]],
  ['shadows', 'Shadows', [
    { k: 'shadows', need: 'shadows', label: 'Moving shadows', hint: 'Of wreckage, vehicles and people. Low draws them every second picture. Trees and houses keep theirs, which cost nothing.', list: () => [[0, 'Off'], [1, 'Low'], [2, 'Medium'], [3, 'High'], [4, 'Ultra']] },
    { k: 'reach', need: 'reach', label: 'Shadow distance', hint: 'Near is crisper, far covers more ground. The cost is about the same.', list: () => [[.6, 'Near'], [1, 'Normal'], [1.6, 'Far']] }]],
  ['effects', 'Effects', [
    { k: 'smoke', need: 'vol', label: '3D smoke and fire', hint: 'Smoke with real depth and its own shadows. Off: flat puffs, far cheaper.', list: () => [[0, 'Off'], [1, 'Low'], [2, 'Medium'], [3, 'High']] },
    { k: 'thick', need: 'thick', label: 'Smoke', hint: 'How dense it is. Costs nothing. It stays see-through.', list: () => [[.5, 'Thin'], [1, 'Normal'], [1.5, 'Thick']] },
    { k: 'sparks', need: 'sparks', label: 'Sparks', hint: 'Costs little.', list: () => [[.4, 'Few'], [.7, 'Some'], [1, 'All']] },
    { k: 'debris', need: 'debris', label: 'Small debris', hint: 'How finely rivets and scraps are drawn. None of them goes missing.', list: () => DETAIL }]],
  ['world', 'World', [
    { k: 'world', label: 'Landscape', hint: 'Fineness of land, sky, clouds, water and buildings. Costs memory more than speed.', list: () => [['low', 'Low'], ['phone', 'Medium'], ['high', 'High']], later: true },
    { k: 'objects', need: 'objects', label: 'People and cargo', hint: 'From how far away seats, cases, people and rescue vehicles are drawn in full.', list: () => DETAIL },
    { k: 'traffic', need: 'traffic', label: 'Vehicles', hint: 'From how far away cars and trucks are drawn in full.', list: () => LESS },
    { k: 'cars', need: 'cars', label: 'Traffic', hint: 'How many vehicles are on the highway. The one setting here that changes the crash: fewer of them make a smaller pileup, and a much quicker picture. The same as Traffic in the bar.', list: v => v.crowds() },
    { k: 'trees', need: 'trees', label: 'Trees', hint: 'How far the woods reach.', list: () => [[.5, 'Near'], [.7, 'Reduced'], [.85, 'Medium'], [1, 'Far'], [1.4, 'Very far']] },
    { k: 'grass', need: 'grass', label: 'Grass', hint: 'How far around the camera there are blades.', list: () => [[0, 'Off'], [.5, 'Little'], [.75, 'Some'], [1, 'Full']] },
    { k: 'water', need: 'water', label: 'Reflections', hint: 'What the water shows of ship, shore and wreckage.', list: () => [[0, 'Sky only'], [1, 'Low'], [2, 'Normal'], [3, 'High']] },
    { k: 'water', need: 'mirror', label: 'Reflections', hint: 'The floor of the test hall as a mirror. Draws the cars a second time.', list: () => [[0, 'Off'], [2, 'On']], get: v => v.water > 1 ? 2 : 0 }]],
  ['post', 'Post-processing', [
    { k: 'bloom', label: 'Glow', hint: 'Light that spills over from fire, lamps and sun.', list: () => some('Less', 'Full') },
    { k: 'blur', label: 'Motion blur', hint: 'When the camera turns fast. The middle of the picture stays sharp.', list: () => some('Less', 'Full') },
    { k: 'sharpen', label: 'Sharpening', hint: 'Brings back edges at a lower resolution.', list: () => some('Less', 'Full') },
    { k: 'grain', label: 'Film grain', list: () => ON }, { k: 'vignette', label: 'Dark corners', list: () => some('Less', 'Full') },
    { k: 'fringe', label: 'Color fringes', hint: 'Like a cheap lens, stronger at the moment of impact.', list: () => ON },
    { k: 'ripple', need: 'ripple', label: 'Blast ripple', hint: 'The air bends where a shock wave passes.', kind: 'switch' },
    { k: 'bars', label: 'Black bars in slow motion', hint: 'Above and below, on a wide screen, while the camera is on Auto.', kind: 'switch' },
    { k: 'shake', label: 'Camera shake', list: () => [[0, 'None'], [.5, 'Less'], [1, 'Full']] },
    { k: 'bright', label: 'Brightness', kind: 'range', min: .6, max: 1.5, step: .05 }, { k: 'color', label: 'Color', kind: 'range', min: 0, max: 1.6, step: .05 }]],
];

function item(q, view) {
  const get = () => q.own ? gfx[q.k] : q.get ? q.get(gfx.v) : view.shown?.(q.k) ?? gfx.v[q.k], set = x => { if (q.own) { gfx[q.k] = x; gfx.tell(new Set()); } else gfx.set(q.k, x); };
  const more = q.later ? { hint: q.hint + ' Applies after the next start.' } : {}, it = { kind: q.kind || 'choice', label: q.label, hint: q.hint, get, set, ...more };
  if (q.kind === 'range') return { ...it, min: q.min, max: q.max, step: q.step, show: n => Math.round(n * 100) + ' %' }; if (!q.kind) it.list = () => PC(q.list(view)); return it;
}
function section(of) {
  const L = { get v() { return of(); } }, view = new Proxy({}, { get: (_, k) => { const q = L.v, x = q?.[k]; return typeof x === 'function' ? x.bind(q) : x; } }); /* the menu is built before the picture */ const late = () => view.built && view.built !== gfx.quality(), has = q => !q.need || L.v?.has.has(q.need);
  return { id: 'gfx', title: 'Graphics', note: () => LEVELS.find(q => q[0] === gfx.level)?.[1] || 'Custom', key: () => [late(), view.hz].join(), items: () => [
    { kind: 'choice', label: 'Everything at once', list: () => [...LEVELS, ...(gfx.level === 'custom' ? [['custom', 'Custom']] : [])], get: () => gfx.level, set: id => gfx.preset(id) },
    { kind: 'text', text: () => ({ min: 'For a phone that has seen better days.', low: 'Plain, and quick.', med: 'A little less of everything.', high: 'Made for a good phone.', ultra: 'Made for a computer with a graphics card.', max: 'Everything there is. Too much for a phone, and for most computers.', custom: 'Your own mixture.' })[gfx.level] + (L.v?.has.has('cars') ? ' It also sets how much traffic there is; the crash is otherwise the same at every level.' : ' The crash itself is the same at every level.') },
    ...(late() ? [{ kind: 'buttons', hint: 'The landscape is built when the game starts. The present crash is not kept.', list: () => [{ id: 'go', text: 'Start again with the new landscape', hot: true }], pick: () => view.restart() }] : []),
    { kind: 'fold', list: () => GROUPS.map(([id, label, L]) => ({ id: 'gfx-' + id, label, items: L.filter(has).map(q => item(q, view)) })).filter(q => q.items.length) },
    { kind: 'buttons', list: () => [{ id: gfx.home, text: 'Reset to ' + LEVELS.find(q => q[0] === gfx.home)[1], off: gfx.level === gfx.home }], pick: id => gfx.preset(id) }] };
}
