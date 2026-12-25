# Interface

Markup for cars and aircraft is in `index.html`, styles in `style.css`. The ship adds its own from `src/ship/ship-ui.js`. Element ids start with `j-` for aircraft and `s-` for the ship; the cars use plain ids.

The look: pink carbon-copy paper, red for things that break something, dark see-through strips over the picture, the typeface Archivo.

## Aircraft screen

| Place | Content |
|---|---|
| Top left | Mode switch, claim so far, speed, height, rivets, pieces, peak load, the crew's line, the last few claims |
| Top right | Pause, restart, hide the controls |
| Bottom | One bar: Fail, Camera, speed, Touch, Physics, Fly, Replay, More |
| Above the bar | Trays, opened by the first three buttons |
| Right side, or bottom on an upright phone | The menu, from More; Physics opens just its own section |

**Trays** (`deck.js`): a tray stays open until closed, and the choice is remembered. Failures and speed share a place, so opening one closes the other. The failure tray steps aside once something has been chosen. Touch mode and flying replace some trays; pressing such a tray's button leaves the mode.

**Menu** (`panel.js`): sections that fold, described as plain data. The file header lists the kinds of item: `buttons`, `choice`, `switch`, `range`, `text`, `rows`, `fold`. To add a setting:

```js
panel.add({ id: 'extra', title: 'Extra', note: () => G.extra ? 'On' : '', items: [
  { kind: 'switch', label: 'Extra bolts', hint: 'They were left over.', get: () => !!G.extra, set: on => { G.extra = on; store.set('extra', on); } }] });
```

Sections today: Flight, All failures, Place, Mid-air collision, Touch tools, Replays, Physics, Display.

**After a crash**: "Fly again" and "Watch replay" appear above the bar. The claim form comes when the wreck is still and the crews have been at work.

### Cameras

The tray is the same in every mode that uses `src/cams/tray.js`: views in the first row, styles in the second, and below them what the chosen camera can be told. The names of its views stand there; tapping the camera again goes to the next one. The choice is stored. Which camera exists where, and why one is missing: [cameras.md](cameras.md).

After a crash with a rescue, *Claim form* is a button next to *Fly again* and *Watch replay* until the scene has calmed down; then the form opens by itself.

The Rescue camera has three views: Crews (goes by itself to whatever is happening), Press line, Investigators.

In Free, one finger turns, two fingers move the view sideways and up and down (kept as an offset while tracking), pinching zooms, a double tap glides to a spot on the ground. In inside views, dragging turns the head. While a director or style is at work, a drag turns the picture and pinch or wheel zooms, until the next cut.

### Touch mode

The tools Poke, Pull, Cut, Hole, Hammer, Rivets and Burn take the place of the failures. The first finger on the hull works; fingers elsewhere, or a second one, move the camera. Size and force are in the menu under Touch tools.

### Flying

Stick with horizon, rudder, throttle, and switches for gear, flaps and brakes. Taking over switches to the chase camera at 1x; the menu option "When you take over" keeps camera and speed instead.

## Keys

| Key | Aircraft | Cars | Ship |
|---|---|---|---|
| Space | pause, play | start, pause, play | pause, play |
| R | restart | run again | sail again |
| V | replay on, off | replay on, off | replay on, off |
| C | next camera | next camera | next camera |
| 1 to 9 | pinned failures | 1 to 5: camera | |
| X | | detonate | |
| Delete | | remove the selected item while planning | |
| Arrow left, right | frame steps in the replay, with Shift ten | same | same |
| W A S D, Q E, Shift | wander in Free | | same |
| T | tracking on, off | same | same |
| Escape | leave the replay | leave the replay, or go back to planning | leave the replay |
| Arrows, Z X, + -, G, F, B | stick, rudder, throttle, gear, flaps, brakes while flying | | |

## Cars and ship

The ship and the highway have the same bar as the aircraft, with their own buttons: ship Fail, Camera, Speed, Rescue, Ship, Replay; highway Fail, Camera, Speed, Touch, Traffic, Replay. Pause, start again and hide are icons at the top right. The cars keep an older layout: a dock while planning (tests, vehicles, start) and strips while running.

## Conventions

- **Pause is pause.** Choosing a speed while paused only chooses it. Play starts.
- **Tapping an active camera** shows its next view, in every mode that has views.
- **Nothing covers the crash.** New controls go into a tray or the menu, not onto the screen. If a button belongs to a moment, show it only then.
- **Touch targets** are at least 40 px high. Test at 390 x 844, 844 x 390 and on a wide screen.
- **Pressed state** is `aria-pressed`, open state `aria-expanded`; styles hang on those, so assistive technology sees the same. Icon buttons have an `aria-label`.
- **`prefers-reduced-motion`** turns interface animation off.
- **Text from files or keyboards** passes `label()` or `esc()` before it reaches the page.
- **Events are delegated** from the root element by `data-` attributes: `data-fail`, `data-jcam`, `data-jts`, `data-menu`.

## Texts

English, short, dry. The voice is a claims department that has seen worse.

- Buttons name the thing: "Rip a wing off", "Burst tyre".
- Notes state facts with a straight face: "Gear lever down. Gear not."
- Claim lines read like a form: "Uncontained engine failure".
- No exclamation marks, no gore, no jokes about victims. The joke is the paperwork.
- Names are invented and suit the trade: Total Loss Air, Overdue Jets, Small Print Insurance, The Old Clause.

## Known gaps

- The menu is built for the aircraft only; the other modes have no settings page.
- There is one language, and texts are spread through the code.
