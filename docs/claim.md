# The claim report

What was one form is a short annual report. Page 1 is the form as it was. The pages after it are made from the crash that has just happened, the moment the form is opened. Swipe sideways, tap the arrows beside the page count, or use the left and right arrow keys.

![A flight that ended early](pictures/claim-jet.png)

## Pages

| Page | Aircraft | Cars | Ship | Highway | Trains |
|---|---|---|---|---|---|
| 1 | The form | The form | The form | The form | The form |
| 2 | Black box: height, speed, load, with the moments marked | Crash pulse of the three cars hit hardest | Bridge log: water, list, trim | Strong growth: vehicles involved over time | Event recorder: speed against permitted speed |
| 3 | Cockpit voices | What the belts did | Flooding schedule, bow to stern | Who was at fault, a pie of more than 100% | Order of departure from the rails |
| 4 | Still usable | Still usable | Still usable | Scene from above, to scale | Still usable |
| 5 | Where the money went | the same | the same | the same | the same |
| 6 | People | Risk matrix | People | Risk matrix | People |
| 7 | Recommendation, with the last claims and the premium | the same | the same | the same | the same |

A page for which there is nothing to show is left out.

![The highway](pictures/claim-road.png)

![The ship](pictures/claim-ship.png)

![In landscape, words on the left and the graph on the right](pictures/claim-wide.png)

The earlier claims on the last page of the highway and the ship were put there for the picture.

## Where the numbers come from

**Nothing is invented.** Each mode has a small collector that looks on while the crash runs: a few numbers a few times a second, thinned out when it gets long, emptied at a new start. It changes nothing in the physics, uses no random numbers and does nothing during a replay.

| Collector | Called from | Remembers |
|---|---|---|
| `Recorder` (`jet/claim-jet.js`) | `monitor()`, `crewNews()` | height, speed, load, working engines, distance without one, who was flying, warnings |
| `Pulse` (`claim-cars.js`) | `monitor()`, every 10 ms | load of each car, how far each dummy's chest moved in the cabin |
| `Log` (`ship/claim-ship.js`) | after `events()` | water, list, trim, how full each compartment is |
| `Counter` (`road/claim-road.js`) | `hud()`, hits and bangs in `events()` | vehicles involved; which end of each vehicle was hit |
| `Events` (`train/claim-train.js`) | `watch()` | speed, permitted speed, when each car left the rails |

- **Still usable**: every sheet drawn where it was when new. White: damage below 0.1; red: above 0.5, or cut on all three sides. The value is the insured price times the white share of the area.
- **Where the money went** is the claim list plus the metal. A capped claim (a sunk ship, for instance) has a list longer than its total; the difference is a line of its own.
- **Who was at fault**: for each vehicle, what it met with its front, back and sides. A vehicle can count more than once, so the shares come to more than 100%. The pie goes round again instead of being scaled down.
- **Risk matrix**: the claims by cost. They are all in the last column, since they have happened.
- **Premium**: the average of the claims shown (at most eight) plus 15%. The page says so.
- **Cockpit voices**: the moments, warnings and who was flying are real, the remarks are written for the failure that happened.
- **People** are counted when the form is opened. Close it and open it again during a rescue and the numbers are new, the words and the page the same.

The last claims of each mode (of each aircraft and each kind of train) are kept in the mode's own memory under `claims-<id>`.

## The words

`h.say(key, about, else_)` picks a line: first from those that are about this crash, else from the general ones, and not one of the last sixty shown. A line in `about` is only offered when its condition holds, so it must be true whenever it is.

People are not a joke. When somebody is not returning, the page about them has its own plain lines, the transcript turns factual and the closing page drops its thanks. No exclamation marks, no real names.

## Adding a page

Return one more object from the mode's `...Pages()`:

```js
P.push({ name: 'Tires', tone: 'white', title: 'Tires', big: '3 of 4', cap: 'still round.', art: (w, h) => bars(w, h, L), line: h.say('tires', [flat && 'One is flat on one side only.'], ['Round is a strong word.']) });
```

One point, one picture, one line. `art` gets the room in pixels and returns SVG; `paint` draws on a canvas instead. Tones: `pink`, `black`, `white`, `red`. The graphs are in `claim-draw.js`. Letters are drawn at their real size and never below 13 px. A graph moves once, when its page is first seen, and not at all with reduced motion.

Then look at it:

```sh
node docs/tools/claim.mjs jet /tmp/claim "__jet.setTs('1')" "__jet.fail('fire')" "hit 60" "run 8"
```

This makes a sheet of all pages for each of four screen sizes and reports text that is too small, cut off, overlapping or missing a number. With `check` after each of several crashes it prints the words without pictures.

## Known gaps

- The highway and cars have no page about people: the highway does not keep a health record, and the two people in a car have none either.
- A replay loaded from a file has no report, as before.
- Speeds in the transcript and warnings follow simple rules (sink rate, bank angle, seconds to the ground), not those of a real warning system.
