/* The camera tray, the same in every mode: what to look from, in whose style, and below that whatever the chosen one can be told.

     const T = new Tray(el, {
       ids: ['auto', 'orbit', ...]          the views this mode has (list.js); the order is always the same
       styles: ['doc', ...]                 the styles, all nine unless said otherwise
       views: id => ['Classic', ...]        the names of a camera's views, one or none if there is just the one
       get: () => ({ cam, view, track })    what is in use          set: (id, n) => {}   n undefined: the next view if it is in use already
       track: () => {}                      tracking of the free camera on or off
       places, setHere: () => {}, placing: () => {}     see place.js; placing is called whenever something about it has changed
       vehicle: 'vehicle'                   what a camera can ride on here
       more: id => [[key, name, on], ...], act: key => {}     switches only this mode has, beside the tracking of the free camera
       hidden: id => false })
     T.show()                               after anything has changed                                                       */
import { row, STYLES, HINTS } from './list.js';
const CSS = `.camtray{display:flex;flex-direction:column;max-width:100%}.camtray .strip{max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}.camtray .strip::-webkit-scrollbar{display:none}.camtray .strip+.strip,.camtray .c-more{border-top:1px solid #fff2;margin-top:3px;padding-top:3px}.camtray [hidden]{display:none!important}
.camtray button{flex:none;white-space:nowrap}.camtray .c-main button{display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1}.camtray i{display:flex;gap:3px;margin-top:3px}.camtray i:empty{display:none}.camtray u{width:4px;height:4px;border-radius:50%;background:currentColor;opacity:.35}.camtray u.on{opacity:1}
.camtray .c-more button{font-size:14px;padding:0 11px}.camtray .c-more .c-set{background:var(--red);color:#fff;font-weight:800}.camtray .c-more .num{min-width:40px;padding:0;font-weight:800}.camtray .c-more .gap{flex:none;width:10px}.camtray .c-more output{align-self:center;padding:0 4px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.camtray .c-more p{margin:0;align-self:center;padding:0 10px;font-size:14px;white-space:nowrap}
@media(max-height:500px){.camtray .c-pick{display:flex;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}.camtray .c-pick .strip{flex:none;max-width:none;overflow:visible}.camtray .c-pick .c-styles.strip{border:0;border-left:1px solid #fff4;margin:0 0 0 6px;padding:0 0 0 6px}.camtray button{min-height:40px}}`;
export class Tray {
  constructor(el, x) {
    this.x = x; this.el = el; if (!document.getElementById('camtray-css')) { const s = document.createElement('style'); s.id = 'camtray-css'; s.textContent = CSS; document.head.append(s); }
    const b = (k, n, t) => `<button data-camgo="${k}"${t ? ` title="${t}"` : ''}><span>${n}</span><i></i></button>`, S = STYLES.filter(q => !x.styles || x.styles.includes(q.id)); el.classList.add('camtray');
    el.innerHTML = `<div class="c-pick"><div class="strip c-main c-views" role="group" aria-label="Views">${row(x.ids).map(([k, n]) => b(k, n)).join('')}</div><div class="strip c-main c-styles" role="group" aria-label="Styles">${S.map(q => b(q.id, q.name, q.hint)).join('')}</div></div><div class="strip c-more" role="group" aria-label="This camera"></div>`; this.more = el.querySelector('.c-more');
    el.addEventListener('click', e => {
      const q = e.target.closest('button'); if (!q) return; const d = q.dataset, P = x.places; if (d.camgo) x.set(d.camgo); else if (d.view) x.set(x.get().cam, +d.view); else if (d.act === 'track') x.track(); else if (d.own) x.act(d.own); else if (P) {
        if (d.act === 'set') { if (x.setHere() === false) return; } else if (d.slot) P.use(+d.slot); else if (d.act === 'new') { P.moving = undefined; P.begin(); } else if (d.act === 'move') P.move(); else if (d.act === 'cancel') { P.moving = undefined; P.setting = false; } else if (d.act === 'on') { P.on = P.on === 'ride' ? 'ground' : 'ride'; } else if (d.act === 'ptrack') P.change('track', !P.cur.track); else if (d.act === 'slow') P.change('slow', !P.cur.slow); else if (d.act === 'in') P.zoom(.8); else if (d.act === 'out') P.zoom(1.25); else if (d.act === 'forget') P.forget(); else return; x.placing?.(d.act || 'use'); this.show(); }
    }); this.show();
  }
  show() {
    const { x } = this, g = x.get(), L = x.views(g.cam) || [], P = x.places;
    for (const b of this.el.querySelectorAll('[data-camgo]')) { const id = b.dataset.camgo, on = id === g.cam, V = x.views(id) || [], was = b.getAttribute('aria-pressed') === 'true'; b.setAttribute('aria-pressed', on); b.hidden = !!x.hidden?.(id); const i = V.length > 1 ? V.map((_, k) => `<u${on && k === g.view ? ' class="on"' : ''}></u>`).join('') : ''; if (b.lastChild.innerHTML !== i) b.lastChild.innerHTML = i; if (on && !was) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    const t = (act, name, on, cls = '') => `<button data-act="${act}"${on === undefined ? '' : ` aria-pressed="${on}"`} class="${cls}">${name}</button>`; let h = '';
    if (g.cam === 'orbit') h = t('track', g.track ? 'Tracking on' : 'Tracking off', !!g.track) + (x.more?.(g.cam) || []).map(([k, n, on]) => `<button data-own="${k}" aria-pressed="${!!on}">${n}</button>`).join('');
    else if (g.cam === 'place' && P) {
      const n = P.list.map((q, i) => `<button class="num" data-slot="${i}" aria-pressed="${!P.setting && i === P.at}" aria-label="Camera ${i + 1}, on the ${q.on === 'ride' ? x.vehicle : 'ground'}">${i + 1}</button>`).join('');
      if (P.setting) h = t('set', 'Set here', undefined, 'c-set') + t('on', P.on === 'ride' ? `On the ${x.vehicle}` : 'On the ground', P.on === 'ride') + (P.list.length ? t('cancel', 'Cancel') + '<span class="gap"></span>' + n : '<p>Fly to a good spot first.</p>');
      else if (P.cur) h = n + (P.list.length < 4 ? t('new', '+', undefined, 'num') : '') + '<span class="gap"></span>' + t('ptrack', P.cur.track ? 'Tracking on' : 'Tracking off', P.cur.track) + t('slow', 'Slow follow', P.cur.slow) + t('out', '\u2212', undefined, 'num') + `<output>${(50 / P.cur.fov).toFixed(1)}x</output>` + t('in', '+', undefined, 'num') + t('move', 'Move') + t('forget', 'Forget');
    } else if (L.length > 1) h = L.map((n, i) => `<button data-view="${i}" aria-pressed="${i === g.view}"${HINTS[n] ? ` title="${HINTS[n]}"` : ''}>${n}</button>`).join('');
    if (h !== this.last) { this.last = h; this.more.innerHTML = h; this.more.hidden = !h; this.more.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const z = this.more.querySelector('[data-act=out]'), i = this.more.querySelector('[data-act=in]'); z?.setAttribute('aria-label', 'Zoom out'); i?.setAttribute('aria-label', 'Zoom in'); this.more.querySelector('[data-act=new]')?.setAttribute('aria-label', 'Place another camera'); }
  }
}
