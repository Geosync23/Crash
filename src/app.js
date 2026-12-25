// Opens the main menu, and each mode only when it is first wanted.
import { Home } from './ui/home.js';
import { barFor } from './ui/bar.js';
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), kept = () => { try { return localStorage.getItem('tl-app'); } catch { return null; } }, loaded = {};
const progress = (f, m) => { $('prog').style.width = f * 100 + '%'; if (m) $('msg').textContent = m; return new Promise(r => setTimeout(r, 16)); };
let now = null, busy = false;
// jet, a320 and dolphin share one flight simulator and differ by the aircraft it loads
const AIR = { jet: 'light', a320: 'a320', dolphin: 'dolphin' };
/* A part of the game did not arrive: a gap in the connection, or a new version was put up at this very moment. A module that has failed once stays failed
   in this page, so it is started over, by itself up to three times; then the person is asked. */
const tries = n => { try { if (n === undefined) return +sessionStorage.getItem('tl-tries') || 0; n ? sessionStorage.setItem('tl-tries', n) : sessionStorage.removeItem('tl-tries'); } catch { } return 3; };
const restart = want => location.replace(location.pathname + '?app=' + want + (q.has('q') ? '&q=' + q.get('q') : ''));
function stuck(want, e) {
  const net = /import|fetch|module|network|load/i.test(String(e?.message || e)) || !navigator.onLine, n = tries(), L = $('load');
  if (net && n < 3 && !q.has('manual')) { tries(n + 1); $('msg').textContent = 'A part went missing on the way. Trying again.'; setTimeout(() => restart(want), 900 + n * 1800); return; }
  $('msg').textContent = net ? 'A part of the game did not arrive. Please check the connection.' : 'This could not start here. If other apps are open, closing some may help.'; tries(0);
  const box = document.createElement('div'); box.className = 'again'; for (const [t, f] of [['Try again', () => restart(want)], ['Main menu', () => location.replace(location.pathname)]]) { const b = document.createElement('button'); b.textContent = t; b.addEventListener('click', f); box.append(b); } L.querySelector('.again')?.remove(); L.append(box);
}
async function open(want) {
  const name = AIR[want] ? 'jet' : want; if (busy || now === want) return;
  /* Downtown and the flying maps share one set of land: whoever comes second starts the page over */ const town = () => { try { return JSON.parse(localStorage.getItem('tl.place')) === 'town'; } catch { return false; } }; if (name !== 'cars' && loaded.cars?.inTown() || name === 'cars' && !loaded.cars?.inTown() && (loaded.jet || loaded.ship || loaded.train) && town()) { busy = true; $('load').hidden = false; await progress(.02, 'Changing the scenery'); try { localStorage.setItem('tl-app', want); } catch { } location.replace(location.pathname + '?app=' + want + (q.has('manual') ? '&manual' : '') + (q.has('q') ? '&q=' + q.get('q') : '')); return; }
  busy = true; if (name !== 'cars') window.tlLand = true; document.body.dataset.app = name; for (const b of document.querySelectorAll('[data-app-go]')) b.setAttribute('aria-pressed', b.dataset.appGo === want); try { localStorage.setItem('tl-app', want); } catch { }
  for (const k in loaded) loaded[k].active(k === name);
  if (!loaded[name]) { $('load').hidden = false; await progress(.02, name === 'jet' ? 'Preparing the aircraft' : name === 'ship' ? 'Casting off' : name === 'road' ? 'Joining the highway' : name === 'train' ? 'Opening the depot' : 'Opening the test hall'); try { const m = await (name === 'jet' ? import('./jet/main.js') : name === 'ship' ? import('./ship/main.js') : name === 'road' ? import('./road/main.js') : name === 'train' ? import('./train/main.js') : import('./main.js')); await m.boot(progress, AIR[want]); loaded[name] = m; tries(0); $('load').hidden = true; } catch (e) { console.error(e); stuck(want, e); return; } }
  else if (name === 'jet') { $('load').hidden = false; await progress(.3, 'Rolling out the ' + document.querySelector(`[data-app-go="${want}"]`).textContent); try { await loaded.jet.pick(AIR[want]); } catch (e) { console.error(e); } $('load').hidden = true; }
  now = want; busy = false;
}
/* the row of modes scrolls on narrow screens: keep the one in use in sight */
new MutationObserver(() => { const b = document.querySelector('[data-app-go][aria-pressed=true]'), n = b?.parentNode; if (n && n.scrollWidth > n.clientWidth) n.scrollLeft = b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2; }).observe(document.querySelector('header nav'), { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
document.addEventListener('tl-craft', e => { now = Object.keys(AIR).find(k => AIR[k] === e.detail) || now; for (const b of document.querySelectorAll('[data-app-go]')) b.setAttribute('aria-pressed', b.dataset.appGo === now); }); // a replay brought its own aircraft
document.addEventListener('click', e => { const b = e.target.closest('[data-app-go]'); if (b) { b.blur(); open(b.dataset.appGo); } });
/* the main menu. It comes first; an address that names a mode (?app=, a change of scenery that starts the page over, the tests) goes straight in */
const PRE = { cars: '', jet: 'j-', ship: 's-', road: 'r-', train: 't-' }, nameOf = w => AIR[w] ? 'jet' : w;
const wake = () => { for (const k in loaded) loaded[k].active(k === nameOf(now)); };
const home = new Home({
  ask: () => { if (busy || !$('load').hidden) return; for (const k in loaded) loaded[k].active(false); home.open(now); }, back: () => { home.close(); wake(); },
  async go(want, picks, keep) {
    if (busy) return; const name = nameOf(want), here = loaded[name], bar = here && barFor(PRE[name]);
    await home.leave(); if (!here) { keep(); await open(want); wake(); home.close(); return; }
    if (name === 'train') { const read = k => { try { return JSON.parse(localStorage.getItem('tl-train-' + k)); } catch { return null; } }, same = (read('kind') ?? 'commuter') === picks.kind && bar.o.places.get() === picks.place; keep(); if (!same) { $('load').hidden = false; await progress(.02, 'Shunting'); location.replace(location.pathname + '?app=train' + (q.has('q') ? '&q=' + q.get('q') : '')); return; } }
    await open(want); if (nameOf(now) !== name) return; wake(); if (picks.cond) document.querySelector(`#r-root [data-cond="${picks.cond}"]`)?.click();
    if (picks.place && bar.o.places && bar.o.places.get() !== picks.place) { await bar.o.places.set(picks.place); bar.refresh(); } else if (name === 'cars') bar.o.back(); else bar.o.again();
    home.close();
  } });
if (location.hostname === 'localhost') window.__home = home; /* for the tests */
document.addEventListener('tl-home', () => home.o.ask());
document.body.classList.remove('first');
if (q.has('app') || q.has('manual')) { open(q.get('app') || 'jet').then(() => { if (!q.has('manual')) try { history.replaceState(null, '', location.pathname + (q.has('q') ? '?q=' + q.get('q') : '')); } catch { } }); /* opened again, the menu comes first */ } else { document.body.dataset.app = ''; $('load').hidden = true; home.open(); }
