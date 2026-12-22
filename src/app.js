// Chooses between the car hall and the jet, loading each one only when it is first opened.
const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), kept = () => { try { return localStorage.getItem('tl-app'); } catch { return null; } }, loaded = {};
const progress = (f, m) => { $('prog').style.width = f * 100 + '%'; if (m) $('msg').textContent = m; return new Promise(r => setTimeout(r, 16)); };
let now = null, busy = false;
async function open(name) {
  if (busy || now === name) return; busy = true; document.body.dataset.app = name; for (const b of document.querySelectorAll('[data-app-go]')) b.setAttribute('aria-pressed', b.dataset.appGo === name); try { localStorage.setItem('tl-app', name); } catch { }
  for (const k in loaded) loaded[k].active(k === name);
  if (!loaded[name]) { $('load').hidden = false; await progress(.02, name === 'jet' ? 'Preparing the aircraft' : 'Opening the test hall'); try { const m = name === 'jet' ? await import('./jet/main.js') : await import('./main.js'); await m.boot(progress); loaded[name] = m; $('load').hidden = true; } catch (e) { console.error(e); $('msg').textContent = 'This could not start. It needs WebGL 2 and a connection to load its 3D library.'; busy = false; return; } }
  now = name; busy = false;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-app-go]'); if (b) { b.blur(); open(b.dataset.appGo); } });
open(q.get('app') || (kept() === 'cars' ? 'cars' : 'jet'));
