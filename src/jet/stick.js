/* Hands-on flying: a thumb stick (pitch and roll), a throttle lever, and a row of switches. Writes F.input once a frame.
   Keyboard: arrows for the stick, Z/X rudder, + and - throttle, F flaps, G gear, B brakes. Pull back (down) to climb. */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, el = (t, c, h) => { const e = document.createElement(t); e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
export class Stick {
  constructor(root) {
    this.on = false; this.x = this.y = this.r = 0; this.keys = new Set(); this.v = { throttle: .6, flaps: 0, gear: false, brake: false };
    const b = this.el = el('div', 'fly'); b.hidden = true; const pad = this.pad = el('div', 'pad', '<i></i>'); pad.setAttribute('aria-label', 'Control stick'); this.knob = pad.firstChild; const L = this.lever = document.createElement('input'); L.type = 'range'; L.min = 0; L.max = 1; L.step = .01; L.className = 'lever'; L.setAttribute('aria-label', 'Throttle'); L.addEventListener('input', () => { this.v.throttle = +L.value; });
    const sw = this.sw = el('div', 'switches'); this.btn = {}; for (const [k, t] of [['gear', 'Gear'], ['flaps', 'Flaps'], ['brake', 'Brakes']]) { const q = el('button', '', t); q.addEventListener('click', () => { this.flip(k); q.blur(); }); this.btn[k] = q; sw.append(q); }
    b.append(pad, sw, L); root.append(b); let id = null; const at = e => { const R = pad.getBoundingClientRect(), h = R.width / 2 - 26; let x = (e.clientX - R.left - R.width / 2) / h, y = (e.clientY - R.top - R.height / 2) / h; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.x = x; this.y = y; this.held = true; };
    pad.addEventListener('pointerdown', e => { id = e.pointerId; pad.setPointerCapture(id); at(e); e.preventDefault(); e.stopPropagation(); }); pad.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); }); for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, e => { if (e.pointerId === id) { id = null; this.held = false; } });
    addEventListener('keydown', e => { if (!this.on || e.target.tagName === 'INPUT' && e.target.type === 'text' || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'z', 'x', '+', '=', '-'].includes(k)) { this.keys.add(k); e.preventDefault(); e.stopImmediatePropagation(); } else if (!e.repeat && { g: 1, f: 1, b: 1 }[k]) this.flip({ g: 'gear', f: 'flaps', b: 'brake' }[k]); }, true); addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
  }
  flip(k) { const v = this.v; if (k === 'flaps') v.flaps = v.flaps >= 1 ? 0 : v.flaps + .5; else v[k] = !v[k]; this.show(); }
  show() { const v = this.v, B = this.btn; B.gear.setAttribute('aria-pressed', v.gear); B.gear.textContent = v.gear ? 'Gear down' : 'Gear up'; B.flaps.setAttribute('aria-pressed', v.flaps > 0); B.flaps.textContent = 'Flaps ' + ['0', '1/2', 'full'][v.flaps * 2]; B.brake.setAttribute('aria-pressed', v.brake); this.lever.value = v.throttle; }
  set(on) { this.on = on; this.el.hidden = !on; this.keys.clear(); if (on) this.show(); }
  take(F) { const g = F.gear > .5; Object.assign(this.v, { throttle: clamp(F.input?.throttle ?? .6, 0, 1), flaps: g ? .5 : 0, gear: g, brake: false }); this.x = this.y = this.r = 0; this.show(); }
  frame(dt, F) {
    if (!this.on || !F.input) return; const K = this.keys, a = (p, m) => (K.has(p) ? 1 : 0) - (K.has(m) ? 1 : 0), kx = a('arrowright', 'arrowleft'), ky = a('arrowdown', 'arrowup'), e = 1 - Math.exp(-dt * 6); if (!this.held) { this.x += (kx * .8 - this.x) * e; this.y += (ky * .7 - this.y) * e; } this.r += (a('x', 'z') - this.r) * e; const t = (K.has('+') || K.has('=') ? 1 : 0) - (K.has('-') ? 1 : 0); if (t) { this.v.throttle = clamp(this.v.throttle + t * dt * .5, 0, 1); this.lever.value = this.v.throttle; }
    const c = x => x * (.45 + .55 * Math.abs(x)); Object.assign(F.input, this.v, { roll: c(this.x), pitch: c(this.y), yaw: this.r }); this.knob.style.transform = `translate(${this.x * 100}%,${this.y * 100}%)`;
  }
}
