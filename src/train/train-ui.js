/* Markup and styles of the train mode, put under #t-root when it starts. Same look and class names as the other modes: one bar at the bottom,
   trays that open above it. Buttons carry data-*: tcam, tts (time), tfail, tnotch, tact, ttrain, tplace, open (tray). */
export const NOTCH = [['0', 'Stop'], ['1', 'Quarter'], ['2', 'Half'], ['3', 'Full'], ['4', 'Too fast']];
export const crossTray = things => `<div class="grid" role="group" aria-label="Put something on the crossing">${things.map(([k, n]) => `<button data-fail="${k}">${n}</button>`).join('')}</div>`;
export const trainTray = trains => `<div class="strip" role="group" aria-label="Train">${trains.map(([k, n]) => `<button data-ttrain="${k}">${n}</button>`).join('')}</div><h3>Speed lever</h3><div class="strip" role="group" aria-label="Speed lever">${NOTCH.map(([k, n]) => `<button data-tnotch="${k}">${n}</button>`).join('')}</div><h3>In the cab</h3><div class="acts"><button data-tact="brake">Emergency brake</button><button data-tact="horn">Horn</button><button data-tact="doors" aria-pressed="false">Doors</button><button data-tact="lamps" aria-pressed="true">Lights</button></div>`;
export function mount() {
  if (document.getElementById('t-root')) return; const r = document.createElement('div'); r.id = 't-root'; r.innerHTML = `<canvas id="t-view" aria-label="A train running through open country. Drag to look around."></canvas>
<div class="tally"><span>Claim so far</span><strong id="t-sum">$0</strong><dl><div><dt>Speed</dt><dd id="t-spd"></dd></div><div><dt>Advised here</dt><dd id="t-lim"></dd></div><div><dt>Off the rails</dt><dd id="t-off"></dd></div><div><dt>Welds popped</dt><dd id="t-riv">0</dd></div><div><dt>Peak load</dt><dd id="t-pk">0 g</dd></div></dl><p id="t-crew" class="crew" aria-live="polite" hidden></p><ul id="t-feed" class="feed" aria-live="off"></ul></div>
<aside id="t-report" class="sheet report" hidden aria-label="Claim form"><button id="t-hide" class="hide" aria-label="Close claim form">Close</button><h2>Railway claim form</h2><div class="fig"><strong id="t-rt">$0</strong><em id="t-stamp" class="stamp">Total loss</em></div><p id="t-rb"></p><div id="t-rows" class="rows"></div><div class="row"><button id="t-replay2">Watch replay</button><button id="t-again2">Run again</button></div></aside>
<p id="t-note" class="note" role="status" hidden></p><p id="t-tag" class="camtag" hidden></p><p id="t-wait" hidden><span></span></p>`; document.body.append(r); const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
}
const CSS = `body[data-app=train] :is(#cars,#j-root,#s-root){display:none!important}body:not([data-app=train]) #t-root{display:none}
#t-view{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none}
#t-wait{position:fixed;inset:0;margin:0;display:grid;place-items:center;background:#0b1b1fe8;color:#fff;font-size:22px;font-weight:700;z-index:9}#t-wait[hidden]{display:none}
`;
