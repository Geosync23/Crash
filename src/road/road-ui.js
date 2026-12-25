/* Markup and styles for the highway, added under #r-root when it boots: the same bar at the bottom, the same trays, the same pink paper
   as everywhere else. main.js does the thinking.                                                                        */
import { CONDS } from './lay.js';
import { MOODS } from './traffic.js';
export const ROAD_TRAY = `<div class="duo"><label>Traffic <output id="r-dn"></output><input id="r-dense" type="range" min="0" max="4" step="1"></label><label>Speed limit <output id="r-ln"></output><input id="r-limit" type="range" min="16" max="42" step="1"></label></div><h3>Drivers</h3><div class="strip" role="group" aria-label="Drivers">${Object.entries(MOODS).map(([k, m]) => `<button data-mood="${k}">${m.name}</button>`).join('')}</div><h3>Road surface</h3><div class="strip" role="group" aria-label="Road surface">${Object.entries(CONDS).map(([k, c]) => `<button data-cond="${k}">${c.name}</button>`).join('')}</div>`;
const HTML = `<canvas id="r-view" aria-label="An eight-lane highway in the late afternoon, full of traffic. Drag to look around."></canvas>
<div class="tally" id="r-tally"><span>Claim so far</span><strong id="r-sum">$0</strong><dl><div><dt>Vehicles involved</dt><dd id="r-inv">0</dd></div><div><dt>On the road</dt><dd id="r-cnt">0</dd></div><div><dt>Average speed</dt><dd id="r-spd"></dd></div><div><dt>Length of the mess</dt><dd id="r-len">0 m</dd></div><div><dt>Panes broken</dt><dd id="r-gls">0</dd></div></dl><p id="r-crew" class="crew" hidden></p><ul id="r-feed" class="feed" aria-live="off"></ul></div>
<input id="r-file" type="file" hidden>
<aside id="r-report" class="sheet report" hidden aria-label="Claim form"><button id="r-hide" class="hide" aria-label="Close claim form">Close</button><h2>Multi-vehicle claim form</h2><div class="fig"><strong id="r-rt">$0</strong><em id="r-stamp" class="stamp">Total loss</em></div><p id="r-rb"></p><div id="r-rows" class="rows"></div><div class="row"><button id="r-replay2">Watch replay</button><button id="r-again2">Start over</button></div></aside>
<p id="r-note" class="note" role="status" hidden></p><p id="r-tag" class="camtag" hidden></p>`;
const CSS = `body[data-app=road] :is(#cars,#j-root,#s-root){display:none}body:not([data-app=road]) #r-root{display:none}
#r-stamp{top:58px}#r-rb{max-width:190px;min-height:42px;margin-bottom:16px}
@media(max-width:600px){#r-tally dl div:nth-child(n+4){display:none}}`;
export function mount() { if (document.getElementById('r-root')) return; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const r = document.createElement('div'); r.id = 'r-root'; r.innerHTML = HTML; document.body.append(r); }
