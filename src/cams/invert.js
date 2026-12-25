/* Up and down when the picture is dragged. Two habits meet here: piloting feels like the right stick of a controller (up is down), looking at a scene
   like moving a picture (it goes along with the finger). So there is one switch for each kind of camera, in the menu under Display. Inverted means:
   a finger that goes up looks down (a camera outside climbs).

     flip(controls)     OrbitControls (the free camera): call once when made
     look(dy)           for a view from on board: how far the head goes up for a finger that has moved dy pixels down
     inverted(kind)     'free', 'outside', 'inside'; while somebody pilots, 'fly' stands for all of them      piloting(on)   a mode says so */
const KEY = 'tl-invert2', on = { fly: true, free: false, outside: false, inside: false }; try { const old = JSON.parse(localStorage.getItem('tl-invert')), v = JSON.parse(localStorage.getItem(KEY)); if (old === true && !v) on.free = on.outside = on.inside = true; Object.assign(on, v); } catch { }
let pilot = false; export const piloting = v => { pilot = !!v; };
export const inverted = kind => on[pilot ? 'fly' : kind];
export const look = dy => inverted('inside') ? dy : -dy;
export const flip = c => { const up = c._rotateUp; c._rotateUp = function (a) { up.call(this, inverted('free') ? -a : a); }; return c; };
const one = (k, label, hint) => ({ kind: 'switch', label, hint, get: () => on[k], set: v => { on[k] = !!v; try { localStorage.setItem(KEY, JSON.stringify(on)); } catch { } } });
/* where: the vehicle can be piloted */
export const switches = fly => [...fly ? [one('fly', 'Invert Y while piloting', 'Turning the camera while you fly.')] : [], one('free', 'Invert Y: free camera', 'On: drag up to look down.'), one('outside', 'Invert Y: director and outside cameras'), one('inside', 'Invert Y: on board', 'Cabin, window, cockpit, cab and the like.')];
