/* The bottom of the screen: one bar of buttons, and trays that open above it. A tray stays open until it is closed, and
   the choice is remembered; only the failure tray steps aside by itself while something is going wrong. */
const I = {
  fail: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4.5M12 17.2v.3"/>', cams: '<path d="M3 7h11v10H3zM14 11l7-4v10l-7-4z"/>', speed: '<path d="M4 17a8.5 8.5 0 1 1 16 0"/><path d="m12 14 4-5"/>',
  touch: '<path d="M9 13V5.5a1.6 1.6 0 0 1 3.2 0V11l5 1.1a2.3 2.3 0 0 1 1.8 2.6l-.8 4A3 3 0 0 1 15.3 21h-3a4 4 0 0 1-3.1-1.5L5.6 15a1.6 1.6 0 0 1 2.4-2L9 14"/>', phys: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  fly: '<path d="M12 3v11"/><circle cx="12" cy="4.5" r="2"/><path d="M6 20c0-3.5 2.5-6 6-6s6 2.5 6 6z"/>', replay: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5"/><path d="M4 4v4.5h4.5M10.5 9v6l5-3z"/>', exit: '<path d="m6 6 12 12M18 6 6 18"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  pause: '<path d="M9 5v14M15 5v14"/>', play: '<path d="M8 5v14l11-7z"/>', again: '<path d="M20 12a8 8 0 1 1-2.6-5.9L20 8.5"/><path d="M20 4v4.5h-4.5"/>', hide: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
};
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
export class Deck {
  constructor(root, store) {
    this.root = root; this.store = store; this.open = store.get('trays', { fail: true, cams: false, speed: false }); this.aside = false; this.hush = new Set();
    for (const e of root.querySelectorAll('[data-icon]')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon));
    for (const b of root.querySelectorAll('[data-open]')) b.addEventListener('click', () => this.toggle(b.dataset.open));
    const d = root.querySelector('#j-deck'); new ResizeObserver(() => root.style.setProperty('--dk', d.offsetHeight + 'px')).observe(d); this.show();
  }
  shown(k) { return !!this.open[k] && !this.hush.has(k) && !(k === 'fail' && this.aside); }
  /* a mode (touch, flying) can take the place of some trays; pressing one of those buttons leaves the mode */
  quiet(...k) { this.hush = new Set(k); this.show(); }
  toggle(k, on = !this.shown(k)) {
    if (on && this.hush.has(k)) { this.onleave?.(); this.hush.clear(); }
    this.open[k] = on; if (on && k === 'speed') this.open.fail = false; if (on && k === 'fail') this.open.speed = false; /* these two share a place; the cameras stay up beside either */ if (k === 'fail') this.aside = false; this.store.set('trays', this.open); this.show(); }
  /* the failures step aside once one has been chosen, and come back with the next flight */
  yield_(on) { if (this.aside !== on) { this.aside = on; this.show(); } }
  show() { for (const t of this.root.querySelectorAll('[data-tray]')) t.classList.toggle('out', this.shown(t.dataset.tray)); for (const b of this.root.querySelectorAll('[data-open]')) b.setAttribute('aria-expanded', this.shown(b.dataset.open)); }
}
