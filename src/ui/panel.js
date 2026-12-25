/* The side menu. Sections are plain data so any part of the game can add its own:
   { id, title, items: [ item... ] | () => [ item... ] }
   item: { kind: 'buttons', label?, hint?, list: () => [{ id, text, hot?, off?, on?, hint? }], pick(id) }
         { kind: 'choice',  label, hint?, list: () => [[value, text]...], get(), set(value) }
         { kind: 'cards',   label, list: () => [[value, title, line]...], get(), set(value) }   one of many, each with a line about it
         { kind: 'switch',  label, hint?, get(), set(bool) }
         { kind: 'range',   label, hint?, min, max, step, get(), set(n), show?(n) }
         { kind: 'text',    text() }
         { kind: 'pairs',   label, list: [[what, line]...] }     a small table
         { kind: 'rows',    label, empty, list: () => [{ id, title, sub?, acts: [[act, text]...] }], rename?(id, text), pick(id, act) }
         { kind: 'fold',    list: () => [{ id, label, item | items }] }   collapsible groups inside a section
   A section may have note() (its current value, shown on its heading) and key() (redrawn when that changes). */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const fold = (title, open, onflip) => { const box = el('section', 'fold'), b = el('button', 'fold-h'), t = el('span', '', title), n = el('em'), body = el('div', 'fold-b'); b.append(t, n); b.setAttribute('aria-expanded', open); body.hidden = !open; b.addEventListener('click', () => { const on = body.hidden; body.hidden = !on; b.setAttribute('aria-expanded', on); onflip(on, body); }); box.append(b, body); return { box, body, note: n }; };
/* Collapsible sections in one list, or a single one by itself (open(id, true)). What is folded out stays folded out. */
export class Panel {
  constructor(root, button, { id = 'side', order = [] } = {}) {
    this.root = root; this.order = order;
    this.sections = []; this.unfolded = new Set(['start']); this.solo = null; this.button = button; this.live = [];
    const p = this.el = el('aside', 'sheet side'); p.id = id; p.hidden = true; p.setAttribute('aria-label', 'Menu');
    const top = el('div', 'side-top'); this.title = el('h2', '', 'Menu'); this.lead = el('button', 'side-x', ''); this.lead.addEventListener('click', () => this.first?.[1]()); const x = el('button', 'side-x', 'Close'); x.addEventListener('click', () => this.close()); top.append(this.title, this.lead, x);
    this.body = el('div', 'side-body'); p.append(top, this.body); root.append(p); button.addEventListener('click', () => p.hidden || this.solo ? this.open() : this.close());
    for (const k of ['pointerdown', 'wheel']) p.addEventListener(k, e => e.stopPropagation());
  }
  add(s) { const at = q => { const i = this.order.indexOf(q.id); return i < 0 ? 99 : i; }; this.sections.push(s); this.sections.sort((a, b) => at(a) - at(b)); return this; }
  toggle(id) { if (!this.el.hidden && this.solo === id) this.close(); else this.open(id, true); }
  open(id, solo) { this.solo = solo ? id : null; if (id && !solo) { this.unfolded.clear(); this.unfolded.add(id); } this.el.hidden = false; this.root.classList.add('side-open'); this.button.setAttribute('aria-expanded', !solo); this.draw(); this.onstate?.(); if (id && !solo) this.body.querySelector(`[data-sec="${id}"]`)?.scrollIntoView({ block: 'start' }); }
  close() { this.el.hidden = true; this.solo = null; this.root.classList.remove('side-open'); this.button.setAttribute('aria-expanded', 'false'); this.onstate?.(); }
  fill(s, body) { const keep = this.live; this.live = []; body.replaceChildren(...(typeof s.items === 'function' ? s.items() : s.items).map(i => this.item(i))); s.live = this.live; this.live = keep; s.was = s.key?.(); s.body = body; for (const f of s.live) f(); }
  draw() {
    for (const s of this.sections) s.live = null; const one = this.solo && this.sections.find(q => q.id === this.solo); this.title.textContent = one ? one.title : 'Menu'; this.lead.hidden = !!one || !this.first; this.lead.textContent = this.first?.[0] || ''; this.body.scrollTop = 0;
    if (one) { const b = el('div'); this.body.replaceChildren(b); this.fill(one, b); return; }
    this.body.replaceChildren(...this.sections.map(s => { const open = this.unfolded.has(s.id), f = fold(s.title, open, (on, body) => { if (on) { this.unfolded.add(s.id); this.fill(s, body); } else { this.unfolded.delete(s.id); s.live = null; body.replaceChildren(); } }); f.box.dataset.sec = s.id; s.noteEl = f.note; if (open) this.fill(s, f.body); return f.box; })); this.refresh();
  }
  refresh() { if (this.el.hidden) return; for (const s of this.sections) { if (s.noteEl) s.noteEl.textContent = s.note ? s.note() : ''; if (!s.live) continue; if (s.key && s.key() !== s.was) this.fill(s, s.body); else for (const f of s.live) f(); } }
  item(i) {
    if (i.kind === 'fold') { const box = el('div', 'folds'); for (const q of i.list()) { this.inner ||= new Set(); const f = fold(q.label, this.inner.has(q.id), on => on ? this.inner.add(q.id) : this.inner.delete(q.id)); f.body.append(...(q.items || [q.item]).map(k => this.item(k))); box.append(f.box); } return box; }
    const box = el('section', 'opt'), id = 'opt' + (Panel.n = (Panel.n || 0) + 1);
    if (i.kind === 'text') { const p = el('p'); this.live.push(() => { p.textContent = i.text(); }); box.append(p); return box; }
    if (i.kind === 'pairs') { box.append(el('h3', 'opt-h', i.label)); const d = el('dl', 'pairs'); for (const [a, b] of i.list) { const r = el('div'); r.append(el('dt', '', a), el('dd', '', b)); d.append(r); } box.append(d); return box; }
    const head = el(i.kind === 'range' || i.kind === 'switch' ? 'label' : 'h3', 'opt-h', i.label || ''); if (i.label) box.append(head);
    if (i.kind === 'range') { const out = el('output'), r = el('input'); r.type = 'range'; r.id = id; head.htmlFor = id; Object.assign(r, { min: i.min, max: i.max, step: i.step ?? 'any' }); head.append(out); const say = () => { out.textContent = i.show ? i.show(+r.value) : (+r.value).toFixed(2); }; r.addEventListener('input', () => { i.set(+r.value); say(); }); this.live.push(() => { r.value = i.get(); say(); }); box.append(r); }
    else if (i.kind === 'switch') { const b = el('button', 'tog'); b.id = id; b.setAttribute('role', 'switch'); head.htmlFor = id; b.setAttribute('aria-label', i.label); b.addEventListener('click', () => { i.set(!i.get()); this.refresh(); }); this.live.push(() => { const on = !!i.get(); b.setAttribute('aria-checked', on); b.textContent = on ? 'On' : 'Off'; }); head.append(b); }
    else if (i.kind === 'cards') { const row = el('div', 'cards'), B = i.list().map(([v, t, sub]) => { const b = el('button'); b.append(el('b', '', t), el('small', '', sub)); b.addEventListener('click', () => { i.set(v); this.refresh(); }); row.append(b); return [v, b]; }); this.live.push(() => { const on = i.get(); for (const [v, b] of B) b.setAttribute('aria-pressed', v === on); }); box.append(row); }
    else if (i.kind === 'rows') {
      const box2 = el('div', 'items'); let was = ''; this.live.push(() => { const L = i.list(), now = JSON.stringify(L); if (now === was || box2.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; was = now;
        box2.replaceChildren(...(L.length ? L.map(q => { const r = el('div', 'entry'), a = el('div', 'row'); if (i.rename) { const t = el('input'); t.type = 'text'; t.value = q.title; t.maxLength = 60; t.setAttribute('aria-label', 'Name'); t.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); }); t.addEventListener('blur', () => { if (t.value.trim() && t.value !== q.title) i.rename(q.id, t.value.trim()); else t.value = q.title; }); r.append(t); } else r.append(el('b', '', q.title)); if (q.sub) r.append(el('p', 'sub', q.sub)); for (const [act, text] of q.acts) { const b = el('button', act === 'watch' ? 'hot' : '', text); b.addEventListener('click', () => i.pick(q.id, act, b)); a.append(b); } r.append(a); return r; }) : [el('p', 'hint', i.empty)])); }); box.append(box2);
    }
    else { const row = el('div', 'row'); const fill = () => { const L = i.kind === 'choice' ? i.list().map(([v, t]) => ({ id: v, text: t, on: i.get() === v })) : i.list(); row.replaceChildren(...L.map(q => { const b = el('button', q.hot ? 'hot' : '', q.text); if (q.on !== undefined) b.setAttribute('aria-pressed', !!q.on); if (q.hint) b.title = q.hint; b.disabled = !!q.off; b.addEventListener('click', () => { (i.kind === 'choice' ? i.set : i.pick)(q.id); this.refresh(); }); return b; })); }; let was = ''; this.live.push(() => { const now = JSON.stringify(i.kind === 'choice' ? [i.list(), i.get()] : i.list()); if (now !== was) { was = now; fill(); } }); box.append(row); }
    if (i.hint) box.append(el('p', 'hint', i.hint)); return box;
  }
}
