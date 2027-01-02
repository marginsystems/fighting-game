# Remix Last Rites

Last Rites is a side-view fighting game. Choose Sable, Mako or Dawn Mage. Climb the ladder against the computer or play a friend on one keyboard. In the foundry, you can use the machinery for a finisher. This guide turns Mako into a cat and uses Sable as the opponent. The game uses TypeScript, Three.js (WebGL 2) and Vite. The rules in `src/sim/` run without graphics.

## Start here

Node 22.20 or later. No key, no Blender, no other download.

```bash
npm ci
npm run dev       # http://localhost:5251, add ?muted for no sound
npm test          # the rules, scenes and sounds, about a minute and a half
npm run build     # the finished game in dist/, all paths relative
```

**A remix can be hosted on the arcade as it is**: `dist/` is about 65 MB zipped, some 110 files. The standalone download has no server; the hosted Arcade edition uses the Last Rites match service for online play (the limits are 150 MB zipped, 500 MB unpacked, 100 MB a file, 3,000 files). To publish, follow `https://openwebarcade.com/games/last-rites/remix.md`.

The Arcade build has eight characters, each with moves of their own (`src/sim/kits/`). It uses characters from Adobe Mixamo that may not be passed on. They are not in this repository: a clone, and so every remix, uses the free fighters in `public/fighters/` plus Dawn Mage in `public/mage/`. Everything below is about those. The game asks for `local/manifest.json` to find that out, so a 404 for it in the console is normal (some servers give none).

The files in `docs/` are for the team that builds this game. To remix you need none of their working rules, no account and no extra repository.

## Change the numbers

There is no config file. Each value lives in one place; change it there. Times are steps, 60 a second. Distances are metres.

| Value | File | What a player notices | Sensible range |
| --- | --- | --- | --- |
| `walk`, `back`, `dash` | `src/sim/kits/mako.ts` | speed forward, backward, of a dash (metres a second) | 1.2 to 4, 1 to 3, 4 to 9 |
| `jump`, `gravity` | `src/sim/kits/mako.ts` | how high and how floaty a jump is | 5 to 8, 12 to 24 |
| `hp` | `src/sim/kits/mako.ts` | health; for Mako the one in `SEEN` counts, see below | 600 to 1600 |
| `dmg` | `src/sim/kits/mako.ts` | what each blow takes off | 20 to 150, a super up to 400 |
| `stop`, `stun` | `src/sim/kits/mako.ts` | freeze when a blow lands, how long the other one reels | 4 to 14, 12 to 36 |
| `shots`, `v`, `life` | `src/sim/kits/sable.ts` | blades and shock waves: when, speed, seconds they live | v 4 to 12, life 0.5 to 2 |
| `gone`, `behind` | `src/sim/kits/sable.ts` | Sable's VANISH (`bS`): between which steps she is ash, how far behind them she comes out | 8 to 30 steps apart, 0.8 to 1.6 |
| `statue` | `src/sim/kits/flint.ts` | Flint's HEADSTONE (`bS`): `life` and `stun` in steps, `tough` how many shots more than one it stops | life 60 to 400, stun 30 to 90 |
| `cost` | `src/sim/kits/mako.ts` | bars a hot move or a super costs | 0 to 3 |
| `RUNGS` | `src/game/ladder.ts` | the levels of this game, one row for each opponent: `level` 1 to 5, `style`, share of health `hp`, `name` under the versus screen | hp 0.5 to 1.5 |
| `LEVELS`, `STYLES` | `src/game/ai.ts` | how clever each level is (`delay` in steps, `guard` 0 to 1), and habits: even, rush, far, grab, wall, air | delay 10 to 40 |
| `BENDS` | `src/game/pace.ts` | bullet time: `k` speed of time, `hold` and `back` in seconds | k 0.1 to 0.8 |
| `ladder`, `rules` | `src/game/flow.ts` | rules of a ladder fight, in `FIGHT`; add `time: 60` (seconds) or `rounds: 1` (wins needed) next to `hp` | time 30 to 99, rounds 1 or 2 |
| `CHOOSE` | `src/sim/limits.ts` | steps the winner has to enter a finisher | 180 to 600 |
| `LENS`, `NEAR` | `src/view/camera.ts` | angle of the camera, how close it stands | 28 to 40, 4 to 7 |
| `DEFAULTS` | `src/game/settings.ts` | first settings: `blood`, `camera`, volumes | on or off, 0 to 1 |

- Every fighter has a file of their own in `src/sim/kits/`, `src/sim/kits/sable.ts` and `src/sim/kits/mako.ts` for the two fighters used here. `SEEN` in `src/sim/kits/free.ts` replaces some numbers for the free bodies: `wide`, `front`, `throwReach`, `chin`, Mako's `tall`, `low` and `hp`, and the reach and frames of many blows. **If a value is in `SEEN`, change it there**, the one in the fighter's file does nothing in a remix. `FIGHTERS` in `src/sim/moves.ts` puts them all together.
- A move's letters: A, B, C light, medium, heavy; S special; T super; G throw; before it d low, j in the air, f forward, b back; `+` after it is the version that costs a bar.
- The blow of a move is timed to its animation. Change `dmg`, `stop`, `stun`, speeds freely; change `total` and the frames of a hit only together with the clip in `src/anim/sable.ts` or `src/anim/mako.ts`.
- **Some tests hold the balance of the original**, so even a moderate change (Mako's `walk` from 1.65 to 2.2) turns lines red in `test/cup.test.ts`, `test/ai.test.ts`, `test/first.test.ts`, or `test/flow.test.ts` where it expects the health of the first opponent. "Mako wins 59%", "only 23% beat the fourth" or a combo that does not connect is your new balance, not a broken game: widen that limit to your result, for the tables `free` and `recorded` alike. Anything else that turns red is a real mistake.

## Change what things are

| Thing | Look | Name and words | Sound |
| --- | --- | --- | --- |
| Mako | `createMako` in `src/fighter/mako/index.ts`, body `public/fighters/mako/mako.glb` | see step 3 of the example | `mako_*`, `call_mako`, `chant_mako` in `public/audio/bank.json` |
| Sable | `createSable` in `src/fighter/sable/index.ts`, body `public/fighters/sable/sable.glb` | the same places | `sable_*`, `call_sable`, `chant_sable` |
| Her blades, his chain | `src/fx/steel.ts`, in scenes `src/cinema/blade.ts` and `src/cinema/props.ts` | move names in `src/sim/kits/sable.ts` and `src/sim/kits/mako.ts` | `throw_blade`, `chain` |
| The crowd | clothes `JACKET`, `SHIRT`, `SCARF` in `src/stage/workers.ts` | none | `cheer`, `gasp`, `ooh`, `boo` |
| The machines | `src/stage/gears.ts`, `src/stage/hammer.ts`, `src/stage/furnace.ts`, `src/stage/crane.ts`, shapes in `public/stage/stage.glb` | finisher names in `FINISHERS`, `src/sim/kits/scenes.ts` | in `src/audio/scene.ts` |

- **Colours**: `LOOK` at the top of both `index.ts` files has eyes and hair. Clothes: `for (const m of body.meshes) if (m.name === 'cloth_trousers') m.src.color?.set(0x334466)` in a `change` function as in the example. It tints the picture of the cloth. Mako's parts are `skin`, `skin_head`, `cloth_trousers`, `cloth_wraps`, `leather_belt`, `leather_boots`, `leather_knees`, `metal_chain`; Sable's `skin_body`, `skin_head`, `cloth_top`, `cloth_leggings`, `cloth_wraps`, `leather_gloves`, `leather_boots`, `leather_guards`.
- **Add things to a body** (hats, horns, tails, armour): the function `part` of the example. Everything that is a part of the body is moved, lit, cut, burned and seen in the x-ray like the rest.
- **A whole new body**: replace the `.glb` under the same name. It must have the 65 joints of the Quaternius Universal Base Characters with the same names, look along +z, stand at y = 0 with the arms out, and name its materials `skin_*`, `eyes`, `teeth`, `hair_*`, `cloth_*`, `leather_*`, `metal_*`: `tools/fighters/shared/README.md`. Keep it under 100,000 triangles and 14 MB. A body with other joints does not work: clips, rules and finishers count on them. That is why the example keeps the body and changes what one sees.
- **Keep the ids** `mako` and `sable` in the code. Only names and looks change. The public build ships three fighters. The optional Arcade roster maps five additional bodies (including Grok) in `src/fighter/roster.ts`.

### Example: turn Mako into a cat

1. Make the new file `src/fighter/cat.ts`: a cat's head over the human one, a tail that swings, a ginger body. It holds through fights, finishers, entrances and win poses. What to know when you change it:
   - Lengths are metres: `+x` is the front, `+y` up, `+z` the fighter's right, the soles stand at `y = 0` and the arms point out to the sides.
   - The human hair goes and the painted skin gets one coat of fur. The human head stays inside the cat's, the game needs it.
   - `joints` gives for a point of a part two numbers in the list of bones and the share of the second one.
   - Bones named `sim_<piece>_<row>_0` swing by themselves (`src/fighter/shared/sim.ts`). Row 0 is where the piece is tied on.
   - `teeth` is the smooth, shiny surface. It draws a line at half the height of a part, so the small ball `low`, hidden in the head, keeps that line off the eyes.

```ts src/fighter/cat.ts
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { weld, type Body, type BodyPart, type PartKind } from './shared/load.ts'
import { requiredJoint } from './shared/joints.ts'
import type { Vec3 as Point } from '../math.ts'

type Ends = [first: number, second: number, share: number]
type Joints = (point: THREE.Vector3) => Ends

interface Coat {
  fur?: number
  pale?: number
  dark?: number
  iris?: number
}

const ROWS = 7
const BOTH = [1, -1] as const

const ball = (at: Point, r: number, squash: Point = [1, 1, 1]): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, 28, 20).scale(...squash).translate(...at)

function part(name: string, kind: PartKind, color: number, shapes: THREE.BufferGeometry[], joints: Joints): BodyPart {
  const geometry = mergeGeometries(shapes.map((s) => s.toNonIndexed())),
    points = new Float32Array(geometry.getAttribute('position').array),
    count = points.length / 3,
    bones = new Uint16Array(count * 4),
    weights = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const [first, second, share] = joints(new THREE.Vector3().fromArray(points, i * 3))
    bones.set([first, second], i * 4)
    weights.set([1 - share, share], i * 4)
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
  geometry.setIndex([...Array(count).keys()])
  const src = new THREE.MeshStandardMaterial({ color })
  return { name, kind, geometry, twin: weld(points), shapes: null, dict: null, src, extras: {} }
}

function paint(body: Body, fur: number): void {
  body.meshes = body.meshes.filter((m) => !/^(hair|metal_ring)/.test(m.name))
  for (const m of body.meshes) {
    if (m.kind !== 'skin') continue
    m.map = m.src.map = null
    m.src.color?.set(fur).multiplyScalar(0.8)
  }
}

function addHead(body: Body, { fur = 0xc8641e, pale = 0xf0dcc0, dark = 0x6b2c0c, iris = 0x9fd23a }: Coat): void {
  const head = requiredJoint(body.index, 'Head'),
    skull = body.meshes.find((m) => m.name === 'skin_head')
  if (!skull) throw new Error('The body has no head')
  const position = skull.geometry.getAttribute('position')
  if (!(position instanceof THREE.BufferAttribute)) throw new Error('Expected a position buffer')
  const { min, max } = new THREE.Box3().setFromBufferAttribute(position),
    at = (x: number, y: number, z: number): Point => [(min.x + max.x) / 2 - 0.012 + x, max.y - 0.135 + y, z],
    add = (name: string, kind: PartKind, color: number, shapes: THREE.BufferGeometry[]): void => {
      body.meshes.push(part(name, kind, color, shapes, () => [head, head, 0]))
    },
    ear = (s: number, k: number, x: number): THREE.BufferGeometry =>
      new THREE.ConeGeometry(0.068 * k, 0.15 * k, 24)
        .scale(0.5, 1, 1)
        .rotateX(s * 0.36)
        .translate(...at(x, 0.17, s * 0.1)),
    whisker = (s: number, i: number): THREE.BufferGeometry => {
      const from = new THREE.Vector3(...at(0.15, -0.062 + i * 0.012, s * 0.06)),
        to = new THREE.Vector3(...at(0.12, -0.055 + i * 0.04, s * 0.235))
      return new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 1, 0.0014, 6)
    },
    stripe = (z: number): THREE.BufferGeometry =>
      new THREE.TorusGeometry(0.1625, 0.006, 8, 24, 0.8)
        .rotateZ(0.72)
        .scale(1, 0.95, 1)
        .translate(...at(0, 0, z)),
    low = ball(at(0, -0.14, 0), 0.01)
  add('cat_fur', 'cloth', fur, [
    ball(at(0, 0, 0), 0.165, [1, 0.95, 1.06]),
    ball(at(-0.005, -0.085, 0), 0.135, [1, 1, 1.12]),
    ...BOTH.map((s) => ear(s, 1, -0.01)),
  ])
  add('cat_pale', 'cloth', pale, [
    ball(at(0.07, -0.125, 0), 0.09, [1, 0.8, 1]),
    ...BOTH.flatMap((s) => [ball(at(0.135, -0.066, s * 0.036), 0.05, [0.9, 0.8, 1]), ear(s, 0.68, 0.012)]),
  ])
  add('cat_stripes', 'cloth', dark, [-0.05, 0, 0.05].map(stripe))
  add('cat_nose', 'leather', 0xb5505a, [ball(at(0.182, -0.04, 0), 0.019, [0.8, 0.75, 1.2])])
  add('cat_iris', 'teeth', iris, [low, ...BOTH.map((s) => ball(at(0.12, 0.018, s * 0.07), 0.042, [0.9, 1, 1]))])
  add('cat_pupil', 'teeth', 0x050505, [
    low,
    ...BOTH.map((s) => ball(at(0.152, 0.02, s * 0.082), 0.0125, [0.7, 2.1, 0.7])),
  ])
  add(
    'cat_whiskers',
    'metal',
    0xe8e4da,
    BOTH.flatMap((s) => [-1, 0, 1].map((i) => whisker(s, i))),
  )
}

function addTail(body: Body, fur: number): void {
  const hip = requiredJoint(body.index, 'pelvis'),
    [x0, y0, z0] = body.bones[hip].p,
    way = new THREE.CatmullRomCurve3(
      [
        [-0.1, 0.02],
        [-0.26, -0.1],
        [-0.42, -0.18],
        [-0.58, -0.1],
        [-0.68, 0.08],
      ].map(([x, y]) => new THREE.Vector3(x0 + x, y0 + y, z0)),
    ),
    rows: number[] = []
  for (let row = 0; row < ROWS; row++) {
    const name = `sim_tail_${row}_0`,
      up = row ? rows[row - 1] : hip,
      { x, y, z } = way.getPointAt(row / (ROWS - 1))
    rows.push(body.bones.length)
    body.index.set(name, body.bones.length)
    body.bones.push({ name, up, p: [x, y, z], q: [0, 0, 0, 1], ours: 'root', sim: { piece: 'tail', row, col: 0 } })
  }
  const along = (point: THREE.Vector3): Ends => {
      const steps = [...Array(61).keys()].map((k) => point.distanceTo(way.getPointAt(k / 60))),
        t = (steps.indexOf(Math.min(...steps)) / 60) * (ROWS - 1),
        row = Math.min(ROWS - 2, Math.floor(t))
      return [rows[row], rows[row + 1], t - row]
    },
    end = way.getPointAt(1)
  body.meshes.push(
    part(
      'cat_tail',
      'cloth',
      fur,
      [new THREE.TubeGeometry(way, 60, 0.032, 14), ball([end.x, end.y, end.z], 0.034)],
      along,
    ),
  )
}

export function turnIntoCat(body: Body, coat: Coat = {}): void {
  const fur = coat.fur ?? 0xc8641e
  paint(body, fur)
  addHead(body, coat)
  addTail(body, fur)
}
```

2. Let the fighter through it:
   - In `src/fighter/create.ts` add `change?: (body: Body) => void` to `FighterModel`. In `Construction` replace `Omit<FighterModel, 'url'>` with `Omit<FighterModel, 'url' | 'change'>`.
   - In `createFighter` add `change,` on the line after `look = {},`. Add `change?.(body)` immediately above `if (quality !== 'low') roundBody(body.meshes)`.
   - in `src/fighter/mako/index.ts` add `import { turnIntoCat } from '../cat.ts'` at the top, and in `createMako` replace `look: LOOK[quality === 'low' ? 'low' : 'high'],` with `look: { ...LOOK[quality === 'low' ? 'low' : 'high'], sim: { tail: { shape: 60, g: 1.5 } } }, change: turnIntoCat,`;
   - both fighters cats? In `createSable` in `src/fighter/sable/index.ts` replace `look: LOOK })` with `look: { ...LOOK, sim: { ...LOOK.sim, tail: { shape: 60, g: 1.5 } } }, change: (body) => turnIntoCat(body, { fur: 0x555a63, iris: 0xf0b429 }) })`, with the same import.
3. Change the words a player reads:
   - in `src/sim/kits/mako.ts` replace `name: 'MAKO',` with `name: 'TOMCAT',`;
   - in `src/ui/facts.ts`, in `LINES`, give `mako` the line `'Nine lives and two fists. Never touch the belly.'` and the role `'Alley cat'`;
   - in `test/flow.test.ts` and `test/flow-return.test.ts` replace every `Mako` with `Tomcat`. This changes `['Mako', 'Sable']` to `['Tomcat', 'Sable']` and updates the expected messages after a loss, a timeout or a deciding hit. Keep the fighter id `mako` in lowercase.
   - The checksums in `test/kits.test.ts` include display names. For this exact remix only, replace `af7a8b8177059386` with `cccf130cb9c8579e` for `FIGHTERS` and `6dcd20a1e93fd5ec` with `eed91ad3ed164939` for `FREE`. Keep all eight replay traces and revision 8 unchanged. A different result means more than the display name changed.
4. Give him a voice with the new file `src/audio/meow.ts`. It is made in code and takes the place of the recorded cries. Each cry is its length in seconds, the pitch in Hz at the start, in the middle and at the end, and how rough it is. The mouth opens and closes: "mee" lies high, "ow" lies low.

```ts src/audio/meow.ts
type Cry = [seconds: number, start: number, middle: number, end: number, rough: number]

import type { Take as Sound } from './bank.ts'
import { ease } from '../math.ts'

const CRIES: Record<string, Cry> = {
  effort_light: [0.22, 520, 700, 560, 0.1],
  effort_heavy: [0.42, 420, 760, 380, 0.4],
  jump: [0.25, 480, 820, 700, 0.1],
  shout: [0.95, 380, 880, 420, 0.6],
  pain_light: [0.28, 760, 980, 640, 0.2],
  pain_heavy: [0.55, 700, 1150, 480, 0.5],
  land_hurt: [0.4, 620, 560, 340, 0.3],
  ko: [1.3, 640, 1050, 260, 0.4],
  win: [1.1, 430, 640, 380, 0],
  breath: [0.9, 27, 27, 25, 1],
}

function cry([seconds, start, middle, end, rough]: Cry, rate: number, turn: number): Sound {
  const length = Math.round(seconds * rate),
    buffer = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: rate }),
    out = buffer.getChannelData(0),
    purrs = start < 60,
    voices = purrs ? 24 : 12
  let phase = 0,
    top = 0
  for (let i = 0; i < length; i++) {
    const u = i / length,
      bend = u < 0.35 ? start + (middle - start) * ease(u / 0.35) : middle + (end - middle) * ease((u - 0.35) / 0.65),
      pitch = bend * (1 + 0.06 * turn),
      mouth = purrs ? 220 : 900 + 1900 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 2
    phase += (2 * Math.PI * pitch * (1 + rough * 0.03 * Math.sin((i / rate) * 440))) / rate
    let sum = 0
    for (let h = 1; h <= voices && h * pitch < rate * 0.45; h++) {
      const near = Math.exp(-(((h * pitch - mouth) / (purrs ? 160 : 700)) ** 2))
      sum += (Math.sin(phase * h) / h) * (0.12 + near)
    }
    out[i] = sum * Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.3)
    top = Math.max(top, Math.abs(out[i]))
  }
  for (let i = 0; i < length; i++) out[i] *= 0.5 / top
  return { file: 'meow', buffer, start: 0, length: seconds, loop: false, word: seconds }
}

export function catVoice(sounds: Record<string, Sound[]>, who: string, rate: number): void {
  for (const [kind, how] of Object.entries(CRIES))
    sounds[`${who}_${kind}`] = [-1, 0, 1].map((turn) => cry(how, rate, turn))
  for (const name of [`call_${who}`, `call_${who}wins`, `chant_${who}`]) delete sounds[name]
}
```

   In `src/audio/bank.ts` add `import { catVoice } from './meow.ts'` at the top, and directly above `return { sounds, files }` the line `if (typeof AudioBuffer !== 'undefined' && Object.hasOwn(sounds, 'mako_win')) catVoice(sounds, 'mako', rate)`. This leaves small test banks and environments without Web Audio alone. The announcer and crowd skip Mako’s name when the cat replaces him.
5. The loading picture still shows the free Sable and Mako. See "First picture" below.

## Change the look, the sound and the levels

- **First picture**: `public/first/wide.jpg` (1920 x 1080) and `public/first/tall.jpg` (1080 x 1920, upright phones) are the loading picture and show the free Sable and Mako. `cover.jpg` (1920 x 1080) still shows the original's Mixamo characters. Replace all three under the same names. `recorded/first/` holds the original's own loading pictures, which a remix never uses. The loading picture fades into the title, so take it from there: the script under "Check your remix" does it.
- **Title**: `<title>` in `index.html`. The logo is drawn in `src/ui/logo.ts`: `LAST` and `RITES` share the long T of a dagger, so the first word must end in T and the second must begin with RIT, unless you rewrite `draw`. The call before a finisher is `finish` in `BIG`, `src/ui/calls.ts`, with all other announcements; the voice for it is `call_rites`.
- **Interface colours**: `--bone`, `--dim`, `--hot`, `--ember` on the second line of `src/ui/ui.css`. Hints: `LESSONS` in `src/game/hints.ts`.
- **Light and mood**: the lamps `key`, `pour`, `door`, `moon` and the table `MOODS` in `src/stage/index.ts` (fight, super, finish). The light on the foundry hall is baked into `public/stage/`: moving a wall or a machine leaves its light behind, and baking again needs Blender. The game ships four arenas (Foundry, Shrine, Night Market and The Crossing), and colours of the crowd, of lamps and of moods change a stage the easiest way.
- **Hits**: what flies when somebody is hit is in `src/fx/index.ts`; blood and sweat in `src/fx/liquid.ts` (`skin` in `WET` is the colour of blood). More in `docs/parts/effects.md`.
- **Sounds**: `public/audio/bank.json` says where each sound lies in the packed files. To replace one, do as `catVoice` does: put your own `{ buffer, start, length, loop, word }` into `sounds`, from code or from a small file you load there. Music: the entries `menu`, `tension`, `fight_1` to `fight_5`, `victory`; the five fight layers run together and must be equally long. More in `docs/parts/sound.md`.

## How the code is laid out

`src/boot.ts` and `src/main.ts` start it. `src/sim/` holds the rules and all moves as data. `src/game/` is the loop, the flow from title to result, the computer opponent, input and settings. `src/anim/` has the clips and poses, `src/fighter/` draws the bodies, `src/cinema/` plays supers, throws, entrances and finishers, `src/view/` is camera and picture, `src/stage/` the hall, `src/fx/` sparks and smoke, `src/audio/` the sound, `src/ui/` every screen. `dev/` are test pages: `dev/fighter.html?who=mako` shows one fighter alone and loads in seconds. For pictures of it: `node tools/shoot.ts shots/a.jpg --url 'dev/mako.html?still' --size 700x700 --js "look('face')" --js "look('two')"` (set `CHROME` to the path of a Chromium; `npm ci` brings none, `bash tools/setup.sh` loads one on Linux).

## Keep it working

- **Keep assets local** with relative paths, including fonts and models. The standalone build needs no network service.
- **Local and online play.** Two players can share a keyboard or two gamepads. Only the hosted edition requests a short-lived ticket from its parent for the [Last Rites match server](docs/ONLINE.md). The server is separate from this repository.
- **Saves work** on the arcade: it keeps `localStorage` for each game and player. Keep every use inside `try`, as the code does.
- **Phones**: buttons for the thumbs are in `src/ui/touch.ts`. Look at 390 x 844 and 844 x 390. Phones load the same files, so do not let `dist/` grow.
- **Rules know no pictures**: nothing in `src/sim/` may use `Math.random`, time or Three.js, or tests and replays break.
- **Looks unused, is needed**: `src/anim/mocap/`, `src/fighter/actor/`, `src/fighter/mixamo.ts` and `src/cinema/recorded.ts` (code for the recorded fighters, parts of it also run for the free ones), `public/fighters/base/`, `src/stage/layout.json`, the hidden human head in the example.

## Check your remix

1. Delete `test/remix.test.ts`: it only keeps this guide true for the original game, says nothing about yours, and turns red as soon as you change what the guide names. With all the other tests in place `npm test` and `npm run build` pass.
2. `npm run preview`, open `http://localhost:5252/?muted` (start a browser of your own with `--mute-audio`): choose Fight, take Sable. The versus screen shows TOMCAT, the cat stands on the right. Hammer `J` until a round is won, win two, press down, down, `U` for a finisher, and look at the result. Then pick the cat yourself. The console shows no error except the 404 named above.
3. For a script (Playwright with `--mute-audio`), open `http://localhost:5252/?still&muted` at the size of the picture you want. Nothing moves by itself then. Only `show` draws. Take pictures from outside (`page.screenshot`) after each `show()`. Without a graphics card start Chromium with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` and be patient: the first load takes one to three minutes, a picture up to twenty seconds, the match in between about one minute (`&quality=low` is faster). `?still` leaves out the loading picture: to see your new one, open the page without it.

```ts
await window.ready
const wait = () => new Promise((go) => setTimeout(go, 100))
const ui = document.getElementById('ui')
const run = (steps, each) => {
  const draw = world.render
  world.render = () => {}
  for (let i = 0; i < steps; i++) {
    each?.(i)
    game.tick(1 / 60)
  }
  world.render = draw
}
const show = () => {
  for (let i = 0; i < 4; i++) game.tick(1 / 60)
}
const bot = (i) => {
  if (game.match.phase !== 'fight') return
  const [a, b] = game.match.f
  const walk = Math.abs(a.x - b.x) > 1.3 ? (b.x > a.x ? 2 : 1) : 0
  const hit = i % 9 < 3 ? (i % 4 ? 16 : 64) : 0
  game.tap(0, walk | hit)
}
const isOver = () => game.match.phase === 'daze' || game.flow.place === 'result'

run(60)
ui.style.opacity = 0
show()

ui.style.opacity = 1
game.act('play', { mode: 'ladder' })
run(60)
await wait()
game.act('pick', { p1: 'sable' })
run(90)
await wait()
run(30)
show()

for (let n = 0; n < 60 && game.flow.place !== 'fight'; n++) {
  run(30)
  await wait()
}
for (let n = 0; n < 300 && !isOver(); n++) {
  run(60, bot)
  await wait()
}
if (game.match.phase === 'daze' && game.match.winner === 0) {
  game.act('finisher', { id: 'cuts' })
  run(200)
  show()
}
for (let n = 0; n < 60 && game.flow.place !== 'result'; n++) {
  run(60)
  await wait()
}
run(120)
show()
```

   Take `public/first/wide.jpg` and `public/first/tall.jpg` after the first `show()` (the words are hidden by opacity, `display: none` would not do), the two names after the second, the finisher after the third and the result after the last. `show` draws four pictures, because a single one is smeared by the jump in time. `bot` plays for you: 1 is left, 2 right, 16 light, 64 heavy (`IN` in `src/sim/limits.ts`). Sable's finishers are `cuts` and `gears`, Mako's `furnace` and `breaker`.

4. Get the uploader outside the repository and let it check the build. It sends nothing:

```bash
curl -o ../openwebarcade.mjs https://openwebarcade.com/cli/openwebarcade.mjs
node ../openwebarcade.mjs check dist
```

5. Before you publish, rewrite `openwebarcade.json`: the uploader reads the listing from it, and it still holds the title, texts, developer, source, contact address and rights statements of the original. Put in your own (the free fighters use clips made by hand, so leave out "motion capture"), and name the original with `"remix_of": "last-rites"` there or the flag `--remix-of last-rites`. The uploader then adds `LICENSE` to the build.

## Credit

`LICENSE` (MIT) and every copyright line stay as they are. `docs/CREDITS.md` stays, and so do the files that go into the build: `public/audio/CREDITS.md`, `public/fighters/mako/LICENSE-ICT-FaceKit.txt`, `public/fonts/archivo-OFL.txt`, `public/fonts/big-shoulders-display-OFL.txt` and `src/stage/kit/LICENSE`. "Built by Mergestorm" at the top of `README.md` stays too. Add your own name next to them, not in their place. The title screen says it as well, in the element `#maker` (`src/ui/maker.ts`): please keep that line and add your own name beside it.
