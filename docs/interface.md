# Interface

Everything the modes have in common is one module, `src/ui/bar.js`: the bar, the trays, the icons at the top right, the row after a crash, the replay bar, the menu (`src/ui/panel.js`), the keys, and their styles. A mode hands it what it has (failures, tools, speeds, two places of its own, what the buttons do); where things sit and what they are called is decided there. Each mode adds its canvas, its figures, its claim form and its planning sheet: cars and aircraft in `index.html`, ship, highway and trains in their own `*-ui.js`. `style.css` holds the paper, the header, the menu and the flying controls. Ids carry a prefix: none for cars, `j-`, `s-`, `r-`, `t-`.

The look: pink carbon-copy paper, red for things that break something, dark see-through strips over the picture, the typeface Archivo.

## The screen, in every mode

| Place | Content |
|---|---|
| Top left | Mode switch, claim so far (tap it to fold the figures away), the mode's figures, the crew's or rescue's line, the last few claims |
| Top right | Pause, start over. The tab at the right edge hides everything. On an upright phone below each other, so that a claim of eight figures has room |
| Bottom | The bar, nine places |
| Above the bar | One tray at a time on a phone (the speeds may stand beside the tools); on wide screens the cameras stay up beside the others. Messages and, on an upright phone, the camera's caption |
| Right side, or bottom on an upright phone | The menu |

| Place | Aircraft | Ship | Highway | Trains | Cars | In a replay |
|---|---|---|---|---|---|---|
| 1 | Fail | Fail | Fail | Fail | Fail | grey |
| 2 | Camera | Camera | Camera | Camera | Camera | Camera |
| 3 | Speed | Speed | Speed | Speed | Speed | Speed |
| 4 | Touch | Touch | Touch | Touch | Touch | Save, where the mode can |
| 5 | Fly | Rescue | Rescue | Crossing | Test | |
| 6 | Physics | Ship | Traffic | Train | Edit | |
| 7 | Replay | Replay | Replay | Replay | Replay | Exit |
| 8 | Map | grey | Map | Map | Map | |
| 9 | More | More | More | More | More | More |

- **Main menu** (`src/ui/home.js`, 3D in `src/ui/hall.js`): what comes up first, before any mode is loaded. See [The gallery](#the-gallery). Back to it with the house in the header or *Main menu* under More; the game waits behind it. An address with `?app=` (tests, a change of scenery that starts the page over) goes straight into the mode.
- **Map**: the locations of the mode in a tray, with a line about the one in use. They used to be in the menu, where nobody found them.
- **Up and down** when the picture is dragged: one switch for each kind of camera (`src/cams/invert.js`, Display): while piloting (inverted at first), free camera, director and outside, on board (not inverted at first). The owner's reason: piloting is a controller's right stick, looking is a picture one moves.

A place never moves. What a mode does not have just now is grey or empty.

- **Fail**: eight failures, *All failures*, *Edit list*. A swipe across them, or the small red arrows at the sides, turn pages: first the player's own choice, then all others, eight at a time (`pages()` in `bar.js`); the number keys work on the page in sight. Up to twelve of one's own choice, kept per mode (per aircraft in the air). The tray steps aside at the first damage and comes back with the next start; opened again by hand it stays.
- **The tab at the right edge** (`bare()`, key H) takes the whole interface away and brings it back, at any time; it stays in the same place, so that one can tap twice. It replaced an eye at the top right that nobody found.
- **Speed**: Auto, 1x, 1/4, 1/20, 1/100, 1/400; the ship has 4x, 16x and 60x after them. The word under the icon is the speed there is, not the one asked for: `rateText()` in `pace.js`, "1x" only when it is.
- **Touch**: the tools in a grid and one line about the chosen one. Switched on it stays on while other trays open; Fail or one of the mode's own trays ends it.
- **After a crash**: *Start over*, *Watch replay*, *Claim form*, in this order.
- **Replay**: Pause, timeline, time, Mark; marks; steps; then the bar.
- **Menu**: Flight, Voyage or Test, All failures, Mid-air collision, Touch tools, Replays, Physics, Graphics, Display, Help. A mode shows the ones it has, always in this order.
- What is open is remembered for all modes together (`tl-trays`).

**Graphics** (`src/gfx.js`) is the same section in every mode, and one set of settings for all of them (`tl-gfx`). On top six presets from *Minimum* to *Maximum*, and *Custom* once a single thing has been changed; below them the groups Picture, Shadows, Effects, World and Post-processing, folded in. A mode shows only what it has. Everything applies at once except *Landscape*, which is built at the start; a button starts the game over with it. *Read-out* shows pictures a second, resolution and the share of the speed that is kept, at the right edge below the icons. What the settings do: [rendering.md](rendering.md#graphics-settings).

**Planning sheets** (cars, ship) are pink paper with the red start button at the lower right. Only the menu icon is at the top right then.

**Menu items** are plain data. The header of `panel.js` lists the kinds: `buttons`, `choice`, `cards`, `switch`, `range`, `text`, `pairs`, `rows`, `fold`. To add a setting:

```js
bar.panel.add({ id: 'extra', title: 'Extra', note: () => G.extra ? 'On' : '', items: [
  { kind: 'switch', label: 'Extra bolts', hint: 'They were left over.', get: () => !!G.extra, set: on => { G.extra = on; store.set('extra', on); } }] });
```

### Cameras

The tray is the same in every mode that uses `src/cams/tray.js`: views in the first row, styles in the second, and below them what the chosen camera can be told. The names of its views stand there; tapping the camera again goes to the next one. The choice is stored. Which camera exists where, and why one is missing: [cameras.md](cameras.md).

After a crash with a rescue, *Claim form* is a button next to *Start over* and *Watch replay*. The form opens by itself when the rescue is over, because who was saved is part of the outcome. While a rescue runs, a *See total loss* button (it was called Skip rescue) beside *Start over* and *Watch replay*, grey once it has been used, (`bar.skip`) hands it out at once, with the outcome as it stands; put away, the scene goes on behind it. While flying by hand, dragging the picture turns the camera with up and down inverted (menu, Flight); a double tap looks ahead again.

The form is the first of about seven pages, swiped sideways or turned with the arrows below or the arrow keys: [claim.md](claim.md).

The Rescue camera has three views: Crews (goes by itself to whatever is happening), Press line, Investigators.

In Free, one finger turns, two fingers move the view sideways and up and down (kept as an offset while tracking), pinching zooms, a double tap glides to a spot on the ground. In inside views, dragging turns the head. While a director or style is at work, a drag turns the picture and pinch or wheel zooms, until the next cut.

### Touch mode

The first finger on the metal works; fingers elsewhere, or a second one, move the camera. Aircraft, trains and the ship share `jet/touch.js`: Poke, Pull, Cut, Hole, Hammer, Rivets, Burn; trains add Uncouple, Rail and Blast (`train/hand.js`), the ship Blast (`ship/hand.js`; a hole below the waterline floods her). Highway and cars take single taps (`road/failures.js`, `car-mishaps.js`). For aircraft, size and force are in the menu under Touch tools.

### Flying

Stick with horizon, rudder, throttle, and switches for gear, flaps and brakes. Taking over switches to the chase camera at 1x; the menu option "When you take over" keeps camera and speed instead.

## Keys

| Key | Everywhere |
|---|---|
| Space | pause, play; on the cars' planning sheet and before sailing: start |
| R | start over |
| V, Escape | replay on and off; leave the replay, or close the menu |
| C | next camera |
| 1 to 9 | the failures on the main screen |
| H | hide or show the controls |
| T | tracking of the free camera on, off |
| Arrow left, right | frame steps in the replay, with Shift ten |
| M, B | set a mark, back to it |

Only here: X detonates (cars) or looks through the hull (ship); Escape goes back to planning, Delete removes the selected item (cars); W A S D, Q E, Shift wander in Free (aircraft, ship); arrows, Z X, + -, G, F, B fly the aircraft.

## Conventions

- **Pause is pause.** Choosing a speed while paused only chooses it. Play starts.
- **Tapping an active camera** shows its next view, in every mode that has views.
- **Nothing covers the crash.** New controls go into a tray or the menu, not onto the screen. If a button belongs to a moment, show it only then.
- **Touch targets** are at least 44 px high and wide in the bar and trays; the bar runs edge to edge on a phone because eight of them do not fit otherwise. The replay's step buttons are narrower. Test at 390 x 844, 844 x 390 and on a wide screen.
- **Pressed state** is `aria-pressed`, open state `aria-expanded`; styles hang on those, so assistive technology sees the same. Icon buttons have an `aria-label`.
- **`prefers-reduced-motion`** turns interface animation off.
- **Text from files or keyboards** passes `label()` or `esc()` before it reaches the page.
- **Events are delegated** from the root element by `data-` attributes: `data-fail`, `data-open` (tray), `data-ts` (speed), `data-tool`, `data-menu`.

## Texts

English, short, dry. The voice is a claims department that has seen worse.

- Buttons name the thing: "Rip a wing off", "Burst tyre".
- Notes state facts with a straight face: "Gear lever down. Gear not."
- Claim lines read like a form: "Uncontained engine failure".
- No exclamation marks, no gore, no jokes about victims. The joke is the paperwork.
- Names are invented and suit the trade: Total Loss Air, Overdue Jets, Small Print Insurance, The Old Clause.

## Known gaps

- Ship voyages and car tests cannot be saved to a file; Physics exists for the aircraft only.
- There is one language, and texts are spread through the code.

## The gallery

The owner found the first menu (a photograph under a gradient, bold type, rounded buttons) ordinary and asked for a presentation that leaves the usual paths but stays clean and works. The idea comes from sculpture, not from games: things taken apart and hung in the air, after Cornelia Parker's *Cold Dark Matter* and Damian Ortega's *Cosmic Thing*.

- **Rules.** One exhibit, one lamp, one wall colour, its shadow on the wall. White lettering straight on the wall (Ysabeau, only used here and on the loading screen; the game keeps Archivo). The row of names is title and navigation in one. Photographs have white frames; the chosen one is in colour, the others are dimmed. Labels are dry and say something true. No gradients, panels, chips or icons.
- **Exhibits** are files in `src/ui/hall/`: `<id>.bin` (pieces) and `<id>.webp` (what is painted on them). `node docs/tools/hang.mjs . all` takes them from the running game: the sheets are painted into a flat picture by the game's own shader, seats, people and engines keep their colours. `node docs/tools/hang-road.mjs .` makes the van and the coupe. Run them again when a vehicle has changed. Format at the top of `hang.mjs`.
- **`hall.js`** moves each piece through a small table on the graphics chip (`Exhibit.pose`): assembled, hung, falling. `LOOK` says per vehicle how far apart it hangs and how it is turned. 10,000 to 70,000 triangles, one shadow map; thrown away once a mode is up.
- **Photographs** of the locations: `src/ui/hall/places/<mode>-<id>.webp`, 480 x 300. A new location needs one.
- **Entrance** (only when the app starts, `intro` in `home.js`): the room is dark, the title is on the floor, the light comes up slowly over a vehicle in one piece (it flickered once; the owner found that jarring); a tap or any key takes it apart and the lettering appears. The dark first second also covers the loading of the 3D. Nothing red or bright may flash before it: `#load` and the app's own window are nearly black.
- **Start**: `leave()` lets everything fall; `#load` then writes on the heap (`body.heap`); `close()` fades into the game.
- A new mode or vehicle needs: an entry in `EXHIBITS` (`home.js`), its files, a wall colour that white text can be read on (4.5 to 1).
