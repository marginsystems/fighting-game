# Notes on the files right under src

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/boot.ts

- The first lines that run: the loading picture is up at once, the game comes behind it.

## src/geometry.ts

- `bodyMesh`: a mesh that hangs on the bones of a fighter. three.js asks every such mesh for the ball around it, only to sort what is drawn, and works it out with every point through the bones. The bones of a fighter rest until the card moves them, so the ball is the one of the shape. Stone, the look inside, the statue and the cut pieces share the shape of the body and now also its ball: 139 meshes with 358,000 points at the start of the game, about a dozen shapes. `ball` knows a shape by its list of places, because cut pieces bring a geometry of their own around the same list. Whoever wants such a mesh left out when it is out of sight has to work out a ball of his own

## src/sim/events.ts

`src/events.ts` re-exports this catalog for runtime consumers.

- The one list of things that happen in a match. The rules send them; effects, camera, stage, interface and sound listen.
- round {n, final} fight {} timeup {by, match} extra {} by -1 = a draw, both get the round swingPause {side, frame, next, wait} resume a multi-hit swing after this many simulation ticks swing {who, side, move, x, y, level, special, hot} a limb cuts the air. hot = the version that costs meter hit {x, y, dmg, side, by, kind, dir, combo, counter, punish, level, launch, slam, air, dead, move, hot, armor, opener, scene, last, placed} side = the one who takes it, by = the attacker. kind: light, solid, heavy, crush, lash. counter = into a blow that was on its way, punish = into a missed one. placed = x, y, z are already where it lands block {x, y, side, by, kind, dir, move} parry {x, y, side, by, move, tech} miss {x, y, side} combo {side, hits, dmg} (hits 0 = over) dash {side, x, dir} jump {side, x, wall} land {side, x, heavy, fall} slam {x, y, power, side} wall {x, y, side, dir} throw {side, x, y} charge {side, x, look, time} shot {side, x, y, look, hot} burst {x, y, small, look} grow {kit, side, id, x, y} the button was kept down: the cast goes on as the move `id` super {who, side, x, name} cinema {id, side, x, face, len} cinemaEnd {id, side, tech} tech = torn loose: the scene stops at once heal {side} (training) slow {why} why: super, counter, ko, finish ko {side, by, fallen, x, y, match, double} fallen = the sides that go down. double = both on the same step, nobody won: fallen [0, 1], side and by -1 finish {side} the loser sways, `side` may choose finisher {id, side, name} win {side, perfect} ui {name} cue {name, x} named sounds of a cut scene
- `createEvents`: side: 0 left player, 1 right player. x and y are metres in the world.
- `createEvents.tape`: the trailer keeps a tape: seconds of the finished film

## src/main.ts

- Starts the game behind the loading picture.
- `mark`: the times of the start, to be read in the developer tools
- `start.touch`:
  - Phones and tablets, told by touch, get the light version: the full one asks for more than a gigabyte, and Safari closes the page for that. A computer gets it only when its player has chosen it in the settings
  - what goes wrong there is told below
- `start`:
  - The interface does not need the place and the bodies, only who there is. Its rehearsal is a good hundred pictures long, one after the other: while the files come nobody waits for them, after everything else it was half of the wait
  - canvas and interface are see-through until the first full picture is done on the card: as long as the browser has them in its pictures, each of these waits for all that the card still has to do for the game, and the loading line stands still (ui/first.ts)
  - for pictures: ?still runs nothing by itself. film(n) moves the game n pictures of 1/60 s on
  - everything that shows up later is drawn once now, small and unseen
- `start.room`: the renderer is made in the first line of createWorld, so its context can be asked for right after
- `start.fit`: every dot of the screen, up to two per point (one and a half on a phone) and as many as a 4K screen has. What the machine cannot hold at 60 pictures a second, quality.ts takes back
- `start.line`: as many pictures as the card can take, each with the keys of the last moment (view/line.ts). Skips `line.sent()` when `document.hidden` or the WebGL context is lost, and pauses the offline rAF loop while hidden (resuming on `visibilitychange`/`pageshow` with reset frame clocks while keeping `game.flow.net` ticking)

## src/math.ts

- `clamp`: Small vector and turn (quaternion) helpers on plain arrays, shared by the poses and the shards. No three.js here.
- `Q0`: turns are [x, y, z, w]
- `qbasis`: the turn whose x, y, z axes are the given (orthonormal) vectors
- `qlimb`: a bone that hangs along `down` with its hinge (local z) as close to `z` as possible
- `qbetween`: the shortest turn from one direction to another (unit vectors)
- `chance`: repeatable chance
