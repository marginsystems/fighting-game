# Remix Last Rites

Last Rites is a fighting game seen from the side: the player picks SABLE or MAKO, climbs a ladder of eight computer opponents, or fights a friend on one keyboard, and ends a match with a finisher that uses the machines of a steel foundry. There are two fighters, so the opponent is always the one the player did not pick: usually Mako. It is built with plain JavaScript, Three.js (WebGL 2) and Vite, and the rules in `src/sim/` run without any picture.

## Start here

Node 20.19 or later. No key, no Blender, no other download.

```bash
npm ci
npm run dev       # http://localhost:5251, add ?muted for no sound
npm test          # the rules, scenes and sounds, about a minute and a half
npm run build     # the finished game in dist/, all paths relative
```

**A remix can be hosted on the arcade as it is**: `dist/` is about 65 MB zipped, some 110 files. The standalone download has no server; the hosted Arcade edition uses the Last Rites match service for online play (the limits are 150 MB zipped, 500 MB unpacked, 100 MB a file, 3,000 files). To publish, follow `https://openwebarcade.com/games/last-rites/remix.md`.

The Arcade build has six characters, each with moves of their own (`FIGHTERS` in `src/sim/moves.js`). It uses characters from Adobe Mixamo that may not be passed on. They are not in this repository: a clone, and so every remix, uses the free fighters in `public/fighters/`. Everything below is about those. The game asks for `local/manifest.json` to find that out, so a 404 for it in the console is normal (some servers give none).

The files in `docs/` are for the team that builds this game. To remix you need none of their working rules, no account and no extra repository.

## Change the numbers

There is no config file. Each value lives in one place; change it there. Times are steps, 60 a second. Distances are metres.

| Value | File | What a player notices | Sensible range |
| --- | --- | --- | --- |
| `walk`, `back`, `dash` | `src/sim/moves.js` | speed forward, backward, of a dash (metres a second) | 1.2 to 4, 1 to 3, 4 to 9 |
| `jump`, `gravity` | `src/sim/moves.js` | how high and how floaty a jump is | 5 to 8, 12 to 24 |
| `hp` | `src/sim/moves.js` | health; for Mako the one in `SEEN` counts, see below | 600 to 1600 |
| `dmg` | `src/sim/moves.js` | what each blow takes off | 20 to 150, a super up to 400 |
| `stop`, `stun` | `src/sim/moves.js` | freeze when a blow lands, how long the other one reels | 4 to 14, 12 to 36 |
| `shots`, `v`, `life` | `src/sim/moves.js` | blades and shock waves: when, speed, seconds they live | v 4 to 12, life 0.5 to 2 |
| `gone`, `behind` | `src/sim/moves.js` | Sable's VANISH (`bS`): between which steps she is ash, how far behind them she comes out | 8 to 30 steps apart, 0.8 to 1.6 |
| `statue` | `src/sim/moves.js` | Flint's HEADSTONE (`bS`): `life` and `stun` in steps, `tough` how many shots more than one it stops | life 60 to 400, stun 30 to 90 |
| `cost` | `src/sim/moves.js` | bars a hot move or a super costs | 0 to 3 |
| `RUNGS` | `src/game/ladder.js` | the levels of this game, one row for each opponent: `level` 1 to 5, `style`, share of health `hp`, `name` under the versus screen | hp 0.5 to 1.5 |
| `LEVELS`, `STYLES` | `src/game/ai.js` | how clever each level is (`delay` in steps, `guard` 0 to 1), and habits: even, rush, far, grab, wall, air | delay 10 to 40 |
| `BENDS` | `src/game/pace.js` | bullet time: `k` speed of time, `hold` and `back` in seconds | k 0.1 to 0.8 |
| `ladder`, `rules` | `src/game/flow.js` | rules of a ladder fight, in `FIGHT`; add `time: 60` (seconds) or `rounds: 1` (wins needed) next to `hp` | time 30 to 99, rounds 1 or 2 |
| `CHOOSE` | `src/sim/match.js` | steps the winner has to enter a finisher | 180 to 600 |
| `LENS`, `NEAR` | `src/view/camera.js` | angle of the camera, how close it stands | 28 to 40, 4 to 7 |
| `DEFAULTS` | `src/game/settings.js` | first settings: `blood`, `camera`, volumes | on or off, 0 to 1 |

- `FIGHTERS` in `src/sim/moves.js` holds both fighters. Further down, `SEEN` replaces some numbers for the free bodies: `wide`, `front`, `throwReach`, `chin`, Mako's `tall`, `low` and `hp`, and the reach and frames of many blows. **If a value is in `SEEN`, change it there**, the one in `FIGHTERS` does nothing in a remix.
- A move's letters: A, B, C light, medium, heavy; S special; T super; G throw; before it d low, j in the air, f forward, b back; `+` after it is the version that costs a bar.
- The blow of a move is timed to its animation. Change `dmg`, `stop`, `stun`, speeds freely; change `total` and the frames of a hit only together with the clip in `src/anim/sable.js` or `src/anim/mako.js`.
- **Some tests hold the balance of the original**, so even a moderate change (Mako's `walk` from 1.65 to 2.2) turns lines red in `test/cup.test.js`, `test/ai.test.js`, `test/first.test.js`, or `test/flow.test.js` where it expects the health of the first opponent. "Mako wins 59%", "only 23% beat the fourth" or a combo that does not connect is your new balance, not a broken game: widen that limit to your result, for the tables `free` and `recorded` alike. Anything else that turns red is a real mistake.

## Change what things are

| Thing | Look | Name and words | Sound |
| --- | --- | --- | --- |
| Mako | `createMako` in `src/fighter/mako/index.js`, body `public/fighters/mako/mako.glb` | see step 3 of the example | `mako_*`, `call_mako`, `chant_mako` in `public/audio/bank.json` |
| Sable | `createSable` in `src/fighter/sable/index.js`, body `public/fighters/sable/sable.glb` | the same places | `sable_*`, `call_sable`, `chant_sable` |
| Her blades, his chain | `src/fx/steel.js`, in scenes `src/cinema/blade.js` and `src/cinema/props.js` | move names in `src/sim/moves.js` | `throw_blade`, `chain` |
| The crowd | clothes `JACKET`, `SHIRT`, `SCARF` in `src/stage/workers.js` | none | `cheer`, `gasp`, `ooh`, `boo` |
| The machines | `src/stage/gears.js`, `src/stage/hammer.js`, `src/stage/furnace.js`, `src/stage/crane.js`, shapes in `public/stage/stage.glb` | finisher names in `FINISHERS`, `src/sim/moves.js` | in `src/audio/scene.js` |

- **Colours**: `LOOK` at the top of both `index.js` files has eyes and hair. Clothes: `for (const m of body.meshes) if (m.name === 'cloth_trousers') m.src.color.set(0x334466)` in a `change` function as in the example. It tints the picture of the cloth. Mako's parts are `skin`, `skin_head`, `cloth_trousers`, `cloth_wraps`, `leather_belt`, `leather_boots`, `leather_knees`, `metal_chain`; Sable's `skin_body`, `skin_head`, `cloth_top`, `cloth_leggings`, `cloth_wraps`, `leather_gloves`, `leather_boots`, `leather_guards`.
- **Add things to a body** (hats, horns, tails, armour): the function `part` of the example. Everything that is a part of the body is moved, lit, cut, burned and seen in the x-ray like the rest.
- **A whole new body**: replace the `.glb` under the same name. It must have the 65 joints of the Quaternius Universal Base Characters with the same names, look along +z, stand at y = 0 with the arms out, and name its materials `skin_*`, `eyes`, `teeth`, `hair_*`, `cloth_*`, `leather_*`, `metal_*`: `tools/fighters/shared/README.md`. Keep it under 100,000 triangles and 14 MB. A body with other joints does not work: clips, rules and finishers count on them. That is why the example keeps the body and changes what one sees.
- **Keep the ids** `mako` and `sable` in the code. Only names and looks change. The public build ships two fighters. The optional Arcade roster maps two additional bodies to the same styles in `src/fighter/roster.js`.

### Example: turn Mako into a cat

1. Make this new file: a cat's head, a tail that swings, a ginger body. It holds through fights, finishers, entrances and win poses.

```js
// src/fighter/cat.js
// Turns a fighter into a cat: a cat's head over the human one, a tail that swings, fur colour in place of skin colour.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { weld } from './shared/load.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const ball = (at, r, squash = [1, 1, 1]) => new THREE.SphereGeometry(r, 28, 20).scale(...squash).translate(...at)
// One more part of the body. joints: for a point of it two numbers in the list of bones and the share of the second one
function part(name, kind, colour, shapes, joints) {
  const g = mergeGeometries(shapes.map((s) => s.toNonIndexed())), p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) { const [a, b, w] = joints(V().fromBufferAttribute(p, i)); si.set([a, b], i * 4); sw.set([1 - w, w], i * 4) }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex([...Array(n).keys()])
  return { name, kind, geometry: g, twin: weld(p.array), shapes: null, dict: null, src: new THREE.MeshStandardMaterial({ color: colour }), extras: {} }
}
// body: what loadBody gives, { meshes, bones, index }. Metres, +x is the front, +y up, +z the fighter's right, soles at y = 0, arms out to the sides
export function turnIntoCat(body, { fur = 0xc8641e, pale = 0xf0dcc0, dark = 0x6b2c0c, iris = 0x9fd23a } = {}) {
  const head = body.index.get('Head'), hip = body.index.get('pelvis'), skull = body.meshes.find((m) => m.name === 'skin_head').geometry; skull.computeBoundingBox()
  const { min, max } = skull.boundingBox, at = (x, y, z) => [(min.x + max.x) / 2 - .012 + x, max.y - .135 + y, z], onHead = () => [head, head, 0], both = (make) => [1, -1].flatMap(make)
  // human hair goes, and one coat of fur colour takes the place of the painted skin. The human head stays inside the cat's: the game needs it
  body.meshes = body.meshes.filter((m) => !/^(hair|metal_ring)/.test(m.name))
  for (const m of body.meshes) if (m.kind === 'skin') { m.map = m.src.map = null; m.src.color.set(fur).multiplyScalar(.8) }
  const add = (name, kind, colour, shapes, joints = onHead) => body.meshes.push(part(name, kind, colour, shapes, joints))
  const ear = (s, k, x) => new THREE.ConeGeometry(.068 * k, .15 * k, 24).scale(.5, 1, 1).rotateX(s * .36).translate(...at(x, .170, s * .100))
  const whisker = (s, i) => new THREE.TubeGeometry(new THREE.LineCurve3(V(...at(.150, -.062 + i * .012, s * .060)), V(...at(.120, -.055 + i * .040, s * .235))), 1, .0014, 6)
  add('cat_fur', 'cloth', fur, [ball(at(0, 0, 0), .165, [1, .95, 1.06]), ball(at(-.005, -.085, 0), .135, [1, 1, 1.12]), ...both((s) => ear(s, 1, -.01))])
  add('cat_pale', 'cloth', pale, [ball(at(.070, -.125, 0), .090, [1, .8, 1]), ...both((s) => [ball(at(.135, -.066, s * .036), .050, [.9, .8, 1]), ear(s, .68, .012)])])
  add('cat_stripes', 'cloth', dark, [-.05, 0, .05].map((z) => new THREE.TorusGeometry(.1625, .006, 8, 24, .8).rotateZ(.72).scale(1, .95, 1).translate(...at(0, 0, z))))
  add('cat_nose', 'leather', 0xb5505a, [ball(at(.182, -.040, 0), .019, [.8, .75, 1.2])])
  // 'teeth' is the smooth, shiny surface. It draws a line at half the height of a part: a small ball hidden in the head keeps that line off the eyes
  const low = ball(at(0, -.140, 0), .01)
  add('cat_iris', 'teeth', iris, [low, ...both((s) => ball(at(.120, .018, s * .070), .042, [.9, 1, 1]))])
  add('cat_pupil', 'teeth', 0x050505, [low, ...both((s) => ball(at(.152, .020, s * .082), .0125, [.7, 2.1, .7]))])
  add('cat_whiskers', 'metal', 0xe8e4da, both((s) => [-1, 0, 1].map((i) => whisker(s, i))))
  // the tail: bones named sim_<piece>_<row>_0 swing by themselves (shared/sim.js). Row 0 is where it is tied on
  const from = body.bones[hip].p, ROWS = 7, rows = [], way = new THREE.CatmullRomCurve3([[-.10, .02], [-.26, -.10], [-.42, -.18], [-.58, -.10], [-.68, .08]].map(([x, y]) => V(from[0] + x, from[1] + y, from[2])))
  for (let r = 0; r < ROWS; r++) {
    const name = `sim_tail_${r}_0`; rows.push(body.bones.length); body.index.set(name, body.bones.length)
    body.bones.push({ name, up: r ? rows[r - 1] : hip, p: way.getPointAt(r / (ROWS - 1)).toArray(), q: [0, 0, 0, 1], ours: 'root', sim: { piece: 'tail', row: r, col: 0 } })
  }
  const onTail = (v) => { let t = 0, best = 9; for (let k = 0; k <= 60; k++) { const d = v.distanceTo(way.getPointAt(k / 60)); if (d < best) { best = d; t = k / 60 * (ROWS - 1) } } const r = Math.min(ROWS - 2, Math.floor(t)); return [rows[r], rows[r + 1], t - r] }
  add('cat_tail', 'cloth', fur, [new THREE.TubeGeometry(way, 60, .032, 14), ball(way.getPointAt(1).toArray(), .034)], onTail)
}
```

2. Let the fighter through it:
   - in `src/fighter/create.js`, in the first line of `createFighter`, replace `look = {} }) {` with `look = {}, change = null }) {`, and directly above the line `if (quality !== 'low') roundBody(body.meshes)` add the line `change?.(body)`;
   - in `src/fighter/mako/index.js` add `import { turnIntoCat } from '../cat.js'` at the top, and in `createMako` replace `look: LOOK[quality === 'low' ? 'low' : 'high'] })` with `look: { ...LOOK[quality === 'low' ? 'low' : 'high'], sim: { tail: { shape: 60, g: 1.5 } } }, change: turnIntoCat })`;
   - both fighters cats? In `createSable` in `src/fighter/sable/index.js` replace `look: LOOK })` with `look: { ...LOOK, sim: { ...LOOK.sim, tail: { shape: 60, g: 1.5 } } }, change: (body) => turnIntoCat(body, { fur: 0x555a63, iris: 0xf0b429 }) })`, with the same import.
3. Change the words a player reads:
   - in `src/sim/moves.js` add the line `FIGHTERS.mako.name = 'TOMCAT'` directly above the comment `// The free bodies strike with clips made by hand`. Do not change the name inside `FIGHTERS`: the loop before that comment still needs the old one;
   - in `src/ui/facts.js`, in `LINES`, give `mako` the line `'Nine lives and two fists. Never touch the belly.'` and the role `'Alley cat'`;
   - in `test/flow.test.js` change `['Mako', 'Sable']` to `['Tomcat', 'Sable']`. Other tests go on saying "Mako" in their messages.
4. Give him a voice with this new file:

```js
// src/audio/meow.js
// The voice of a cat, made in code. It takes the place of a fighter's recorded cries, and nobody calls the old name any more.
//   kind: [seconds, pitch in Hz at the start, in the middle, at the end, how rough]
const CRIES = {
  effort_light: [.22, 520, 700, 560, .1], effort_heavy: [.42, 420, 760, 380, .4], jump: [.25, 480, 820, 700, .1], shout: [.95, 380, 880, 420, .6],
  pain_light: [.28, 760, 980, 640, .2], pain_heavy: [.55, 700, 1150, 480, .5], land_hurt: [.4, 620, 560, 340, .3], ko: [1.3, 640, 1050, 260, .4], win: [1.1, 430, 640, 380, 0], breath: [.9, 27, 27, 25, 1],
}
function cry([seconds, a, b, c, rough], rate, turn) {
  const n = Math.round(seconds * rate), buffer = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), out = buffer.getChannelData(0), purr = a < 60; let phase = 0, top = 0
  for (let i = 0; i < n; i++) {
    const u = i / n, k = u < .35 ? u / .35 : (u - .35) / .65, e = k * k * (3 - 2 * k), pitch = (u < .35 ? a + (b - a) * e : b + (c - b) * e) * (1 + .06 * turn); phase += 2 * Math.PI * pitch * (1 + rough * .03 * Math.sin(i / rate * 440)) / rate
    // the mouth opens and closes: "mee" lies high, "ow" lies low
    const mouth = purr ? 220 : 900 + 1900 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2; let v = 0
    for (let h = 1; h <= (purr ? 24 : 12) && h * pitch < rate * .45; h++) v += Math.sin(phase * h) / h * (.12 + Math.exp(-(((h * pitch - mouth) / (purr ? 160 : 700)) ** 2)))
    out[i] = v * Math.min(1, u / .08) * Math.min(1, (1 - u) / .3); top = Math.max(top, Math.abs(out[i]))
  }
  for (let i = 0; i < n; i++) out[i] *= .5 / top
  return { buffer, start: 0, length: seconds, loop: false, word: seconds }
}
export function catVoice(sounds, who, rate) {
  for (const [kind, how] of Object.entries(CRIES)) sounds[`${who}_${kind}`] = [-1, 0, 1].map((turn) => cry(how, rate, turn))
  for (const name of [`call_${who}`, `call_${who}wins`, `chant_${who}`]) delete sounds[name]
}
```

   In `src/audio/bank.js` add `import { catVoice } from './meow.js'` at the top, and directly above `return { sounds, files }` the line `catVoice(sounds, 'mako', rate)`. The announcer and the crowd now leave out the name Mako: the code asks first whether a sound is there.
5. The loading picture still shows the free Sable and Mako. See "First picture" below.

## Change the look, the sound and the levels

- **First picture**: `public/first/wide.jpg` (1920 x 1080) and `public/first/tall.jpg` (1080 x 1920, upright phones) are the loading picture and show the free Sable and Mako. `cover.jpg` (1920 x 1080) still shows the original's Mixamo characters. Replace all three under the same names. `recorded/first/` holds the original's own loading pictures, which a remix never uses. The loading picture fades into the title, so take it from there: the script under "Check your remix" does it.
- **Title**: `<title>` in `index.html`. The logo is drawn in `src/ui/logo.js`: `LAST` and `RITES` share the long T of a dagger, so the first word must end in T and the second must begin with RIT, unless you rewrite `draw`. The call before a finisher is `finish` in `BIG`, `src/ui/calls.js`, with all other announcements; the voice for it is `call_rites`.
- **Interface colours**: `--bone`, `--dim`, `--hot`, `--ember` on the second line of `src/ui/ui.css`. Hints: `LESSONS` in `src/game/hints.js`.
- **Light and mood**: the lamps `key`, `pour`, `door`, `moon` and the table `MOODS` in `src/stage/index.js` (fight, super, finish). The light on the hall itself is baked into `public/stage/`: moving a wall or a machine leaves its light behind, and baking again needs Blender. There is one hall. Colours of the crowd, of lamps and of moods change the place the easiest way.
- **Hits**: what flies when somebody is hit is in `src/fx/index.js`; blood and sweat in `src/fx/liquid.js` (`skin` in `WET` is the colour of blood). More in `docs/parts/effects.md`.
- **Sounds**: `public/audio/bank.json` says where each sound lies in the packed files. To replace one, do as `catVoice` does: put your own `{ buffer, start, length, loop, word }` into `sounds`, from code or from a small file you load there. Music: the entries `menu`, `tension`, `fight_1` to `fight_5`, `victory`; the five fight layers run together and must be equally long. More in `docs/parts/sound.md`.

## How the code is laid out

`src/boot.js` and `src/main.js` start it. `src/sim/` holds the rules and all moves as data. `src/game/` is the loop, the flow from title to result, the computer opponent, input and settings. `src/anim/` has the clips and poses, `src/fighter/` draws the bodies, `src/cinema/` plays supers, throws, entrances and finishers, `src/view/` is camera and picture, `src/stage/` the hall, `src/fx/` sparks and smoke, `src/audio/` the sound, `src/ui/` every screen. `dev/` are test pages: `dev/fighter.html?who=mako` shows one fighter alone and loads in seconds. For pictures of it: `node tools/shoot.mjs shots/a.jpg --url 'dev/mako.html?still' --size 700x700 --js "look('face')" --js "look('two')"` (set `CHROME` to the path of a Chromium; `npm ci` brings none, `bash tools/setup.sh` loads one on Linux).

## Keep it working

- **Keep assets local** with relative paths, including fonts and models. The standalone build needs no network service.
- **Local and online play.** Two players can share a keyboard or two gamepads. Only the hosted edition requests a short-lived ticket from its parent for the [Last Rites match server](docs/ONLINE.md). The server is separate from this repository.
- **Saves work** on the arcade: it keeps `localStorage` for each game and player. Keep every use inside `try`, as the code does.
- **Phones**: buttons for the thumbs are in `src/ui/touch.js`. Look at 390 x 844 and 844 x 390. Phones load the same files, so do not let `dist/` grow.
- **Rules know no pictures**: nothing in `src/sim/` may use `Math.random`, time or Three.js, or tests and replays break.
- **Looks unused, is needed**: `src/anim/mocap/`, `src/fighter/actor/`, `src/fighter/mixamo.js` and `src/cinema/recorded.js` (code for the recorded fighters, parts of it also run for the free ones), `public/fighters/base/`, `src/stage/layout.json`, the hidden human head in the example.

## Check your remix

1. Delete `test/remix.test.js`: it only keeps this guide true for the original game, says nothing about yours, and turns red as soon as you change what the guide names. With all the other tests in place `npm test` and `npm run build` pass.
2. `npm run preview`, open `http://localhost:5252/?muted` (start a browser of your own with `--mute-audio`): choose Fight, take Sable. The versus screen shows TOMCAT, the cat stands on the right. Hammer `J` until a round is won, win two, press down, down, `U` for a finisher, and look at the result. Then pick the cat yourself. The console shows no error except the 404 named above.
3. For a script (Playwright with `--mute-audio`), open `http://localhost:5252/?still&muted` at the size of the picture you want. Nothing moves by itself then. Only `show` draws. Take pictures from outside (`page.screenshot`) after each `show()`. Without a graphics card start Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` and be patient: the first load takes one to three minutes, a picture up to twenty seconds, the match in between about one minute (`&quality=low` is faster). `?still` leaves out the loading picture: to see your new one, open the page without it.

```js
await window.ready
const run = (n, each) => { const draw = world.render; world.render = () => {}; for (let i = 0; i < n; i++) { each?.(i); game.tick(1 / 60) } world.render = draw }
const show = () => { for (let i = 0; i < 4; i++) game.tick(1 / 60) }    // four pictures, or the last one is smeared by the jump
const wait = () => new Promise((go) => setTimeout(go, 100)), ui = document.getElementById('ui')
run(60); ui.style.opacity = 0; show()                                    // take wide.jpg, tall.jpg here (opacity, not display: none)
ui.style.opacity = 1; game.act('play', { mode: 'ladder' }); run(60); await wait(); game.act('pick', { p1: 'sable' })
run(90); await wait(); run(30); show()                                   // the two names
for (let n = 0; n < 60 && game.flow.place !== 'fight'; n++) { run(30); await wait() }
// plays for you: 1 left, 2 right, 16 light, 64 heavy (IN in src/sim/match.js)
const bot = (i) => { if (game.match.phase !== 'fight') return; const [a, b] = game.match.f; game.tap(0, (Math.abs(a.x - b.x) > 1.3 ? (b.x > a.x ? 2 : 1) : 0) | (i % 9 < 3 ? (i % 4 ? 16 : 64) : 0)) }
const over = () => game.match.phase === 'daze' || game.flow.place === 'result'
for (let n = 0; n < 300 && !over(); n++) { run(60, bot); await wait() }
if (game.match.phase === 'daze' && game.match.winner === 0) { game.act('finisher', { id: 'cuts' }); run(200); show() }      // Sable: cuts, gears. Mako: furnace, breaker
for (let n = 0; n < 60 && game.flow.place !== 'result'; n++) { run(60); await wait() }
run(120); show()                                                         // the result
```

4. Get the uploader outside the repository and let it check the build. It sends nothing:

```bash
curl -o ../openwebarcade.mjs https://openwebarcade.com/cli/openwebarcade.mjs
node ../openwebarcade.mjs check dist
```

5. Before you publish, rewrite `openwebarcade.json`: the uploader reads the listing from it, and it still holds the title, texts, developer, source, contact address and rights statements of the original. Put in your own (the free fighters use clips made by hand, so leave out "motion capture"), and name the original with `"remix_of": "last-rites"` there or the flag `--remix-of last-rites`. The uploader then adds `LICENSE` to the build.

## Credit

`LICENSE` (MIT) and every copyright line stay as they are. `docs/CREDITS.md` stays, and so do the files that go into the build: `public/audio/CREDITS.md`, `public/fighters/mako/LICENSE-ICT-FaceKit.txt`, `public/fonts/archivo-OFL.txt`, `public/fonts/big-shoulders-display-OFL.txt` and `src/stage/kit/LICENSE`. "Built by Mergestorm" at the top of `README.md` stays too. Add your own name next to them, not in their place. The title screen says it as well, in the element `#maker` (`src/ui/maker.js`): please keep that line and add your own name beside it.
