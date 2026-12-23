/* The side menu. Sections are plain data so any part of the game can add its own:
   { id, title, items: [ item... ] | () => [ item... ] }
   item: { kind: 'buttons', label?, hint?, list: () => [{ id, text, hot?, off?, on?, hint? }], pick(id) }
         { kind: 'choice',  label, hint?, list: () => [[value, text]...], get(), set(value) }
         { kind: 'switch',  label, hint?, get(), set(bool) }
         { kind: 'range',   label, hint?, min, max, step, get(), set(n), show?(n) }
         { kind: 'text',    text() }
         { kind: 'rows',    label, empty, list: () => [{ id, title, sub?, acts: [[act, text]...] }], rename?(id, text), pick(id, act) }
   `refresh()` re-reads every value; `open(id)`, `close()`. */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export class Panel {
  constructor(root, button) {
    this.sections = []; this.at = null; this.button = button;
    const p = this.el = el('aside', 'sheet side'); p.id = 'j-side'; p.hidden = true; p.setAttribute('aria-label', 'More options');
    const top = el('div', 'side-top'); this.tabs = el('div', 'strip tabs'); this.tabs.setAttribute('role', 'tablist'); const x = el('button', 'side-x', 'Close'); x.addEventListener('click', () => this.close()); top.append(this.tabs, x);
    this.body = el('div', 'side-body'); p.append(top, this.body); root.append(p); button.addEventListener('click', () => p.hidden ? this.open() : this.close());
    for (const k of ['pointerdown', 'wheel']) p.addEventListener(k, e => e.stopPropagation());
  }
  add(s) { this.sections.push(s); return this; }
  open(id) { const s = this.sections.find(q => q.id === (id || this.at)) || this.sections[0]; if (!s) return; this.at = s.id; this.el.hidden = false; document.body.classList.add('side-open'); this.button.setAttribute('aria-expanded', 'true'); this.draw(); }
  close() { this.el.hidden = true; document.body.classList.remove('side-open'); this.button.setAttribute('aria-expanded', 'false'); }
  draw() {
    this.tabs.replaceChildren(...this.sections.map(s => { const b = el('button', '', s.title); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', s.id === this.at); b.addEventListener('click', () => this.open(s.id)); return b; }));
    const s = this.sections.find(q => q.id === this.at); this.live = []; this.body.replaceChildren(...(typeof s.items === 'function' ? s.items() : s.items).map(i => this.item(i))); this.refresh(); this.body.scrollTop = 0; this.tabs.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  refresh() { const s = this.sections.find(q => q.id === this.at); if (!this.el.hidden && s?.key && s.key() !== this.was) { this.was = s.key(); return this.draw(); } if (!this.el.hidden && this.live) for (const f of this.live) f(); }
  item(i) {
    const box = el('section', 'opt'), id = 'opt' + (Panel.n = (Panel.n || 0) + 1);
    if (i.kind === 'text') { const p = el('p'); this.live.push(() => { p.textContent = i.text(); }); box.append(p); return box; }
    const head = el(i.kind === 'range' || i.kind === 'switch' ? 'label' : 'h3', 'opt-h', i.label || ''); if (i.label) box.append(head);
    if (i.kind === 'range') { const out = el('output'), r = el('input'); r.type = 'range'; r.id = id; head.htmlFor = id; Object.assign(r, { min: i.min, max: i.max, step: i.step ?? 'any' }); head.append(out); const say = () => { out.textContent = i.show ? i.show(+r.value) : (+r.value).toFixed(2); }; r.addEventListener('input', () => { i.set(+r.value); say(); }); this.live.push(() => { r.value = i.get(); say(); }); box.append(r); }
    else if (i.kind === 'switch') { const b = el('button', 'tog'); b.id = id; b.setAttribute('role', 'switch'); head.htmlFor = id; b.setAttribute('aria-label', i.label); b.addEventListener('click', () => { i.set(!i.get()); this.refresh(); }); this.live.push(() => { const on = !!i.get(); b.setAttribute('aria-checked', on); b.textContent = on ? 'On' : 'Off'; }); head.append(b); }
    else if (i.kind === 'rows') {
      const box2 = el('div', 'items'); let was = ''; this.live.push(() => { const L = i.list(), now = JSON.stringify(L); if (now === was || box2.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; was = now;
        box2.replaceChildren(...(L.length ? L.map(q => { const r = el('div', 'entry'), a = el('div', 'row'); if (i.rename) { const t = el('input'); t.type = 'text'; t.value = q.title; t.maxLength = 60; t.setAttribute('aria-label', 'Name'); t.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); }); t.addEventListener('blur', () => { if (t.value.trim() && t.value !== q.title) i.rename(q.id, t.value.trim()); else t.value = q.title; }); r.append(t); } else r.append(el('b', '', q.title)); if (q.sub) r.append(el('p', 'sub', q.sub)); for (const [act, text] of q.acts) { const b = el('button', act === 'watch' ? 'hot' : '', text); b.addEventListener('click', () => i.pick(q.id, act, b)); a.append(b); } r.append(a); return r; }) : [el('p', 'hint', i.empty)])); }); box.append(box2);
    }
    else { const row = el('div', 'row'); const fill = () => { const L = i.kind === 'choice' ? i.list().map(([v, t]) => ({ id: v, text: t, on: i.get() === v })) : i.list(); row.replaceChildren(...L.map(q => { const b = el('button', q.hot ? 'hot' : '', q.text); if (q.on !== undefined) b.setAttribute('aria-pressed', !!q.on); if (q.hint) b.title = q.hint; b.disabled = !!q.off; b.addEventListener('click', () => { (i.kind === 'choice' ? i.set : i.pick)(q.id); this.refresh(); }); return b; })); }; let was = ''; this.live.push(() => { const now = JSON.stringify(i.kind === 'choice' ? [i.list(), i.get()] : i.list()); if (now !== was) { was = now; fill(); } }); box.append(row); }
    if (i.hint) box.append(el('p', 'hint', i.hint)); return box;
  }
}
