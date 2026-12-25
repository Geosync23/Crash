/* Up and down when the picture is dragged, the same in every camera of every mode. Inverted, as the owner likes it: a finger that goes up looks
   down (a camera outside climbs). One switch in the menu (Display) turns it round everywhere.

     inverted()            what the person has chosen            invert(on)     and choosing it
     flip(controls)        OrbitControls: call once when made
     look(dy)              for a view from on board: how far the head goes up for a finger that has moved dy pixels down */
let on = true; try { on = JSON.parse(localStorage.getItem('tl-invert')) ?? true; } catch { }
export const inverted = () => on;
export const invert = v => { on = !!v; try { localStorage.setItem('tl-invert', on); } catch { } };
export const look = dy => on ? dy : -dy;
export const flip = c => { const up = c._rotateUp; c._rotateUp = function (a) { up.call(this, on ? -a : a); }; return c; };
export const SWITCH = { kind: 'switch', label: 'Invert the Y axis', hint: 'For dragging the picture, in every camera. On: drag up to look down.', get: inverted, set: invert };
