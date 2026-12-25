/* The main menu: what to wreck, where, and Start. It is there before any 3D is loaded, so it opens at once, and again from the game
   (the house in the header, or Main menu under More). Everything chosen is written where the modes themselves remember it.

     const H = new Home({ go(want, picks), back() })     go: start this; back: to the game that is still there
     H.open(running)   H.close()   H.shown               running: the button of the mode that is waiting behind the menu, or null

   want is the name app.js knows a mode by (cars, jet, a320, dolphin, ship, road, train); picks: { row id: value }. */
import { MAPS } from '../jet/maps.js';
import { ZONES, CONDS } from '../road/lay.js';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const place = (label, key, def, list) => ({ id: 'place', label, key, def, list });
/* rows: id, label, key in the browser's memory, what it is at first, [[value, name, a word about it]] */
export const MODES = [
  { id: 'air', name: 'Aircraft', line: 'Eighteen thousand rivets. Bring some back.', rows: [{ id: 'craft', label: 'Aircraft', key: 'tl-craft', def: 'jet', list: [['jet', 'Private jet'], ['a320', 'A320'], ['dolphin', 'Dolphin helicopter']] }, place('Location', 'tl-jet-map', 'valley', MAPS.map(m => [m.id, m.name, m.blurb]))] },
  { id: 'road', name: 'Highway', line: 'Rush hour, both directions, nobody concentrating.', rows: [place('Location', 'tl-road-zone', 'open', ZONES.map(z => [z.key, z.name])), { id: 'cond', label: 'Road surface', key: 'tl-road-cond', def: 'dry', list: Object.entries(CONDS).map(([k, c]) => [k, c.name]) }] },
  { id: 'train', name: 'Trains', line: 'The timetable is more of a suggestion.', rows: [{ id: 'kind', label: 'Train', key: 'tl-train-kind', def: 'commuter', list: [['commuter', 'Commuter'], ['bullet', 'Bullet train'], ['lrv', 'Light rail'], ['freight', 'Freight']] }, place('Location', 'tl-train-place', 'field', [['field', 'Field', 'Flat, open, and full of level crossings.'], ['mountain', 'Mountain', 'Steep grades, tight curves, long drops.']])] },
  { id: 'ship', name: 'Ship', line: 'The iceberg was there first.', rows: [], note: 'Speed, course, waves and the iceberg are set on the chart before she sails.' },
  { id: 'cars', name: 'Cars', line: 'Two vehicles, one opinion about right of way.', rows: [place('Location', 'tl.place', 'hall', [['hall', 'Test hall', 'A clean floor. Not for long.'], ['town', 'Downtown', 'Corners, shop windows, other people.']])], note: 'Vehicles are placed on the floor before the test starts.' }];
const AIR = ['jet', 'a320', 'dolphin'], CSS = `
#home{position:fixed;inset:0;z-index:8;background:#0b1b1f;color:#fff;overflow:hidden;--pad:clamp(16px,4vw,56px)}#home[hidden]{display:none}
#home .shot{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .45s}#home .shot.on{opacity:1}
#home::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0b1b1ff0 0,#0b1b1fc0 38%,#0b1b1f00 72%),linear-gradient(0deg,#0b1b1fe0 0,#0b1b1f00 46%)}
#home .in{position:absolute;inset:0;z-index:1;display:grid;grid-template:auto 1fr auto/minmax(250px,.8fr) 1.2fr;grid-template-areas:"t t" "m s" "m g";gap:0 clamp(16px,4vw,64px);padding:max(var(--pad),env(safe-area-inset-top)) var(--pad) max(var(--pad),env(safe-area-inset-bottom))}
#home h1{grid-area:t;margin:0 0 clamp(10px,3vh,36px);font-size:clamp(44px,8.4vw,116px);line-height:.86;font-weight:900;font-stretch:125%;letter-spacing:-.035em}
#home .modes{grid-area:m;align-self:end;display:flex;flex-direction:column;align-items:flex-start;gap:2px}#home .modes button{min-height:0;padding:.1em .28em .12em;margin-left:-.28em;font-size:clamp(30px,5.4vh,54px);line-height:1;font-weight:900;font-stretch:118%;letter-spacing:-.025em;border-radius:3px;opacity:.72}#home .modes button:hover{opacity:1}#home .modes button[aria-pressed=true]{background:var(--pink);color:var(--ink);opacity:1}
#home .set{grid-area:s;align-self:end;min-height:0;max-height:100%;overflow-y:auto;scrollbar-width:none;max-width:640px;width:100%;justify-self:end}#home .set p{margin:0 0 10px;font-size:16px;font-weight:600;text-shadow:0 1px 6px #000a}#home .set h2{margin:10px 0 5px;font-size:15px;font-weight:700;text-shadow:0 1px 6px #000a}
#home .opts{display:flex;flex-wrap:wrap;gap:4px}#home .opts button{padding:0 13px;background:#0b1b1fd0;font-size:15px;font-weight:700}#home .opts button:hover{background:#0b1b1f}#home .opts button[aria-pressed=true]{background:var(--pink);color:var(--ink)}
#home .go{grid-area:g;justify-self:end;width:100%;max-width:640px;display:flex;gap:6px;margin-top:16px}#home .go .start{flex:1;min-height:68px;background:var(--red);font-size:34px;font-weight:900;font-stretch:125%;letter-spacing:-.02em}#home .go .start:hover{background:#ff3a2e}#home .go .back{background:#0b1b1fe0;padding:0 20px;font-size:17px}
#homeb{pointer-events:auto;flex:none;width:44px;padding:0;display:grid;place-items:center}#homeb svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 4px #0009)}
@media(orientation:portrait){#home .shot{height:46%}#home::after{background:linear-gradient(0deg,#0b1b1f 54%,#0b1b1f00 74%,#0b1b1f00 84%,#0b1b1f90 100%)}#home .in{grid-template:auto calc(38vh - 24vw) auto 1fr auto/minmax(0,1fr);grid-template-areas:"t" "." "m" "s" "g"}#home h1{margin:0;font-size:clamp(48px,15.5vw,120px)}#home .modes{flex-flow:row wrap;gap:0 2px;margin-left:-7px}#home .modes button{margin:0;padding:0 7px;font-size:clamp(26px,7.7vw,56px);min-height:44px}#home .set,#home .go{justify-self:start;max-width:none}#home .set{align-self:start;margin-top:8px}#home .set p{margin-bottom:6px}#home .opts button{padding:0 11px;font-size:14px}#home .opts button:not([aria-pressed=true]){background:#fff2}}
@media(max-height:500px){#home{--pad:14px}#home h1{font-size:44px;margin-bottom:6px}#home .modes{gap:0}#home .modes button{font-size:29px;min-height:44px}#home .set h2{margin:6px 0 3px;font-size:14px}#home .set p{margin-bottom:4px;font-size:14px}#home .opts button{min-height:40px;padding:0 10px;font-size:14px}#home .go{margin-top:8px}#home .go .start{min-height:52px;font-size:26px}#home .in{grid-template:auto 1fr auto/200px 1fr;grid-template-areas:"t s" "m s" "m g"}#home .set{align-self:end}}
@media(prefers-reduced-motion:reduce){#home .shot{transition:none}}`;
const HOUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.2 12 4.5l8 6.7M6.2 9.6V19.5h11.6V9.6M10 19.5v-5.4h4v5.4"/></svg>';
export class Home {
  constructor(o) {
    this.o = o; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const e = this.el = document.createElement('div'); e.id = 'home'; e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Main menu');
    e.innerHTML = `${MODES.map(m => `<img class="shot" data-shot="${m.id}" alt="">`).join('')}<div class="in"><h1>Total Loss</h1><nav class="modes" aria-label="What to wreck">${MODES.map(m => `<button data-m="${m.id}">${m.name}</button>`).join('')}</nav><div class="set"></div><div class="go"><button class="back" hidden>Back</button><button class="start">Start</button></div></div>`; document.body.append(e);
    const app = read('tl-home', null); let was = null; try { was = localStorage.getItem('tl-app'); } catch { } if (AIR.includes(was)) write('tl-craft', was); this.m = MODES.find(m => m.id === (AIR.includes(was) ? 'air' : was || app)) || MODES[0];
    e.addEventListener('click', q => { const b = q.target.closest('button'); if (!b) return; if (b.dataset.m) { this.m = MODES.find(m => m.id === b.dataset.m); this.draw(); } else if (b.dataset.row) { const r = this.m.rows.find(r => r.id === b.dataset.row); this.picks ||= {}; this.picks[this.m.id + r.id] = b.dataset.v; this.draw(); } else if (b.classList.contains('start')) this.start(); else o.back(); });
    addEventListener('keydown', q => { if (!this.shown) return; q.stopImmediatePropagation(); if (q.key === 'Escape' && this.running) o.back(); else if (q.key === 'Enter' && !(q.target.tagName === 'BUTTON')) this.start(); else if (q.key === 'ArrowDown' || q.key === 'ArrowUp') { q.preventDefault(); const n = MODES.length, i = MODES.indexOf(this.m); this.m = MODES[(i + (q.key === 'ArrowDown' ? 1 : n - 1)) % n]; this.draw(); } }, true);
    const h = document.createElement('button'); h.id = 'homeb'; h.innerHTML = HOUSE; h.setAttribute('aria-label', 'Main menu'); h.addEventListener('click', () => { h.blur(); o.ask(); }); document.querySelector('header').prepend(h);
  }
  get shown() { return !this.el.hidden; }
  get(r) { return this.picks?.[this.m.id + r.id] ?? (v => r.list.some(q => q[0] === v) ? v : r.def)(read(r.key, r.def)); }
  open(running = null) { this.running = running; this.picks = {}; if (running) { this.m = MODES.find(m => m.id === (AIR.includes(running) ? 'air' : running)) || this.m; if (AIR.includes(running)) write('tl-craft', running); } this.el.querySelector('.back').hidden = !running; this.el.hidden = false; this.draw(); }
  close() { this.el.hidden = true; }
  start() { const picks = {}; for (const r of this.m.rows) picks[r.id] = this.get(r); this.o.go(this.m.id === 'air' ? picks.craft : this.m.id, picks, () => { for (const r of this.m.rows) write(r.key, picks[r.id]); }); }
  draw() {
    const { el: e, m } = this; for (const b of e.querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === m.id);
    const craft = m.id === 'air' ? this.get(m.rows[0]) : m.id; for (const i of e.querySelectorAll('.shot')) { const on = i.dataset.shot === m.id; if (on) { const u = new URL(`./home/${craft}.jpg`, import.meta.url).href; if (i.src !== u) i.src = u; } i.classList.toggle('on', on); }
    const rows = m.rows.map(r => { const v = this.get(r), t = r.list.find(q => q[0] === v)?.[2]; return `<h2>${r.label}${t ? `: <span>${esc(t)}</span>` : ''}</h2><div class="opts" role="group" aria-label="${r.label}">${r.list.map(q => `<button data-row="${r.id}" data-v="${q[0]}" aria-pressed="${q[0] === v}">${esc(q[1])}</button>`).join('')}</div>`; }).join('');
    const a = document.activeElement?.dataset, key = a?.row && [a.row, a.v]; e.querySelector('.set').innerHTML = `<p>${esc(m.line)}</p>${rows}${m.note ? `<p style="margin:12px 0 0">${esc(m.note)}</p>` : ''}`; if (key) e.querySelector(`[data-row="${key[0]}"][data-v="${key[1]}"]`)?.focus({ preventScroll: true });
  }
}
