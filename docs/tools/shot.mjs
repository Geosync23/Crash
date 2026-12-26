// Runs the real game in Chromium without a graphics card and takes pictures of it. Time only moves when a step says so,
// so a picture shows the same moment on a slow machine as on a fast one.
//
//   node docs/tools/shot.mjs <mode> <name for the pictures> <step> [<step> ...]
//     mode   jet | a320 | dolphin | ship | cars | road
//     step   shot                 save <name>0.png, <name>1.png, ...
//            run 3                let three simulated-screen seconds pass without drawing (time scale applies)
//            (ship: start with "__ship.go();__ship.setTs('1');__ship.ice()", or nothing will be hit)
//            hit 60               go on until something has crashed, for at most 60 screen seconds
//            profile 1            how long the next screen second takes without drawing, and which functions take it
//            seq 6 .5             a picture every half second for six seconds, named <name>-00.png, <name>-01.png, ...
//            drag .5 .4 .8 .4     a finger (PHONE=1) or the mouse from one place to another, in parts of the picture; it stays down
//            release              the finger goes up        pinch 1.8   two fingers apart, or together below 1        wheel 300
//            anything else        JavaScript, run in the page; its result is printed
//
//   node docs/tools/shot.mjs jet /tmp/a "__jet.fail('wing')" "__jet.setTs('1')" "hit 40" "run 1" shot
//
// Environment: SIZE=960x540  Q=low|phone|high  PHONE=1 (touch screen)  QUERY='map=alps' (more address parameters)  SEED=3 (the same accident every time)  DPR=3 (pixels of the screen for each one of the page)
// Needs Playwright with Chromium, either in node_modules or installed globally, and node_modules/three (docs/development.md).
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module'; import { execSync } from 'child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), [, , mode = 'jet', name = 'shot', ...steps] = process.argv, env = process.env;
let play; try { play = createRequire(root + '/')('playwright'); } catch { play = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(root, u === '/' ? 'index.html' : path.normalize(u)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
const [width, height] = (env.SIZE || '960x540').split('x').map(Number), browser = await play.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: +env.DPR || 1, hasTouch: !!env.PHONE, isMobile: !!env.PHONE });
page.on('pageerror', e => { console.log('PAGE ERROR', e.stack.slice(0, 900)); process.exitCode = 1; });
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_FAILED/.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
// the library comes from node_modules instead of the network, and the web font is left out
await page.route('https://cdn.jsdelivr.net/npm/three@*/**', r => r.fulfill({ path: path.join(root, 'node_modules/three', r.request().url().replace(/.*three@[^/]*\//, '')), contentType: 'text/javascript' })); /* SEED: the same accident every time. The library's own random numbers (names of its objects) are kept apart, or drawing differently would change the accident */
if (env.SEED) { await page.addInitScript(n => { const old = Math.random; let q = n; window.__own = old; window.__seed = k => { q = k; }; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, +env.SEED); await page.route('https://cdn.jsdelivr.net/npm/three@*/build/**', r => r.fulfill({ body: fs.readFileSync(path.join(root, 'node_modules/three', r.request().url().replace(/.*three@[^/]*\//, '')), 'utf8').replace(/Math\.random\(\)/g, '__own()'), contentType: 'text/javascript' })); }
await page.route('https://fonts.g*/**', r => r.abort());
const t0 = Date.now(), hook = mode === 'ship' ? '__ship' : mode === 'cars' ? '__tl' : mode === 'train' ? '__train' : mode === 'road' ? '__road' : '__jet';
await page.goto(`http://localhost:${server.address().port}/?manual&app=${mode}&q=${env.Q || 'low'}${env.QUERY ? '&' + env.QUERY : ''}`);
/* a mode that cannot start says so at once instead of running into the timeout */
await page.waitForFunction(k => window[k] || /could not start/.test(document.getElementById('msg')?.textContent), hook, { timeout: 240000 }); if (!await page.evaluate(k => !!window[k], hook)) { console.log(mode + ' could not start'); await browser.close(); server.close(); process.exit(1); } console.log(`${mode} ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await page.evaluate(k => { const X = window[k], G = X.G; G.locked = true; /* never drop steps because the machine is slow */ const hit = () => k === '__ship' ? X.M.hit >= 0 : k === '__road' ? !!G.first : G.first >= 0;
  window.advance = (sec, until) => { const dt = 1 / 30; G.noDraw = true; const draw = X.stage?.render; if (draw) X.stage.render = () => { }; let n = 0; while (n < sec / dt && !(until && hit())) { X.tick(dt); n++; } G.noDraw = false; if (draw) X.stage.render = draw; return until ? hit() : undefined; };
  window.picture = () => { if (X.vol) X.vol.wait = 0; X.tick(1e-5); }; }, hook);
let cdp; const finger = async (kind, pts) => { if (env.PHONE) { cdp ||= await page.context().newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touch' + kind, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); } else { if (pts[0]) await page.mouse.move(...pts[0]); if (kind === 'Start') await page.mouse.down(); if (kind === 'End') await page.mouse.up(); } };
let n = 0, sq = 0; for (const s of steps) {
  const [word, arg, arg2] = s.split(' ');
  if (s === 'shot') { await page.evaluate(() => picture()); await page.screenshot({ path: `${name}${n}.png` }); console.log(`${name}${n++}.png`); }
  else if (word === 'run' && +arg) await page.evaluate(t => advance(t), +arg);
  else if (word === 'seq' && +arg) for (let t = 0; t < +arg; t += +arg2 || .5) { await page.evaluate(d => { if (d) advance(d); picture(); }, t ? +arg2 || .5 : 0); await page.screenshot({ path: `${name}-${String(sq++).padStart(2, '0')}.png` }); }
  else if (word === 'drag') { const [a, b, c, d] = s.split(' ').slice(1).map(Number), at = u => [(a + (c - a) * u) * width, (b + (d - b) * u) * height]; await finger('Start', [at(0)]); for (let u = .125; u <= 1; u += .125) { await finger('Move', [at(u)]); await page.evaluate(() => advance(1 / 30)); } }
  else if (word === 'release') await finger('End', []);
  else if (word === 'pinch') { const g = u => [-1, 1].map(k => [width * (.5 + k * .12 * u), height * .4]); await finger('Start', g(1)); for (let u = 1; u <= 8; u++) { await finger('Move', g(1 + (+arg - 1) * u / 8)); await page.evaluate(() => advance(1 / 30)); } await finger('End', []); }
  else if (word === 'wheel') { await page.mouse.move(width / 2, height * .4); await page.mouse.wheel(0, +arg); await page.waitForTimeout(80); await page.evaluate(() => advance(.2)); }
  else if (word === 'hit') console.log('crashed:', await page.evaluate(t => advance(t, true), +arg || 60));
  else if (word === 'profile') {
    const cdp = await page.context().newCDPSession(page), sec = +arg || 1, own = {}; await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
    const ms = await page.evaluate(t => { const t0 = performance.now(); advance(t); return performance.now() - t0; }, sec), { profile } = await cdp.send('Profiler.stop'), node = new Map(profile.nodes.map(q => [q.id, q.callFrame])), frames = sec * 30;
    profile.samples.forEach((id, i) => { const f = node.get(id), k = `${f.functionName || 'anonymous'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; own[k] = (own[k] || 0) + profile.timeDeltas[i] / 1000; });
    console.log(`${(ms / frames).toFixed(1)} ms a picture of 1/30 s, drawing not included`); for (const [k, t] of Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, +env.TOP || 14)) console.log('  ', (t / frames).toFixed(2), k);
  }
  else { const r = await page.evaluate(s); if (r !== undefined) console.log(s.slice(0, 60), '=>', JSON.stringify(r)); }
}
console.log(`done after ${((Date.now() - t0) / 1000).toFixed(0)} s`); await browser.close(); server.close();
