# The recorded fighters

The recorded bodies and takes come from [Mixamo](https://www.mixamo.com) (Adobe). They are free to use [inside a game](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html). Keep the files private. A clone runs with the free bodies and our own clips.

## Two casts, one game

| | Recorded fighters | Free fighters |
| --- | --- | --- |
| Bodies | Mixamo, in `public/local/` (ignored by git) | Quaternius, CC0, in `public/fighters/` |
| Moves | takes, 30 pictures a second, `src/anim/mocap/` | our own clips, `src/anim/sable.ts`, `mako.ts` |
| Scenes | `src/cinema/recorded_*.ts` | the other files in `src/cinema/` |

`src/fighter/cast.ts` looks for `public/local/manifest.json` and picks the cast. The rules, the stage, effects, sound and interface are the same for both.

```json
{ "fighters": {
  "sable": { "file": "sable-body.glb", "takes": "sable-takes.bin", "tall": 1.72 },
  "mako": { "file": "mako-body.glb", "takes": "mako-takes.bin", "tall": 1.90, "big": 1.08 },
  "vesper": { "file": "vesper-body.glb", "takes": "vesper-takes.bin", "tall": 1.72 },
  "flint": { "file": "flint-body.glb", "takes": "flint-takes.bin", "tall": 1.90, "big": 1.08 },
  "wren": { "file": "wren-body.glb", "takes": "wren-takes.bin", "tall": 1.70 },
  "bram": { "file": "bram-body.glb", "takes": "bram-takes.bin", "tall": 1.94, "big": 1.12 },
  "grok": { "file": "grok-body.glb", "takes": "grok-takes.bin", "tall": 1.835 }
} }
```

Everybody but Sable and Mako is optional: who has no `file` in the manifest is shown nowhere. A two-entry manifest still works. Each fighter has a roster ID for their body, their takes and their kit: the numbers of the moves. The style is what the sounds, the scenes, the finishers and the voice go by, two fighters may share one.

| Fighter | Mixamo model | Style | Takes | Atlas size |
| --- | --- | --- | ---: | ---: |
| Vesper | Eve by J. Gonzales | Sable | 67 | 2048 × 2048 |
| Flint | Ely by K. Atienza | Mako | 67 | 1024 × 1024 |
| Wren | Lola B Styperek | Sable | 104 | 2048 × 2048 |
| Bram | Brute | Mako | 65 | 2048 × 2048 |
| Grok | our own machine, see [credits](CREDITS.md) | Mako | 97 | 2048 × 2048 |

The game builds use the original diffuse and tangent normal maps and pack roughness and metalness derived from each suit's specular map. Flint also has an emissive map. The takes in these two packs were fitted to each rig using the world rotations of the joints and their parents in the bind pose. Hip height scales with leg length while horizontal travel stays in metres for throws and paired scenes. Keep the takes with the body they were fitted to.

Wren and Bram were put together again: one mesh, one picture. Bram came as eight meshes with five sets of pictures; his axe, the bag of his mouth and the legs of the trousers inside the boots are gone, the rest moved to free places of his skin picture. Wren's pieces were packed anew so that her face gets four times as many dots. What lies where is read from the picture by the recipes in `src/fighter/actor/looks.ts`. Their hair is painted across triangles that also show skin: with `tress` in the plan these are drawn as both, and every dot belongs to one of them.

Wren's pack has Sable's 65 takes and 39 capoeira takes of her own (names with `c_`). Bram's has Mako's 64 and `hook_lead`. In 20 of his takes (stance, steps, guard, jumps, blows) both hands are closed: the pack holds the grip that `Player.closed` finds for every fighter who strikes, because his bare hands stood half open in the guard.

Grok is a machine built for this game on the same 65 joints. His pack has Mako's 64 takes and 33 of his own (names with `g_`), most of them from the Open Motion Project of ACCAD, a few generated with NVIDIA Kimodo. Every move he makes in place starts and ends with the feet on the same two spots. He shares Mako's style for throws. His sounds are those of a machine (`src/audio/machine.ts`). His entrance, victory, super flash (`src/cinema/recorded_grok.ts`, `recorded_crown.ts`) and his finisher EVENT HORIZON (`src/cinema/recorded_horizon.ts`) are picked by his ID, and only while his body is in the fight. `finishersOf` in `src/sim/moves.ts` gives him his own list of finishers; where his scene cannot play he gets Mako's.

## One more fighter

A fighter with moves of their own is data only. `test/kits.test.ts` fails until all of it is there:

- `src/sim/moves.ts`: the ID with its style in `STYLE` and its name in `PEOPLE`, the numbers in a file of its own in `src/sim/kits/` (a copy of the style's moves with what differs) and the heights at which the blows land in `MEET`. The roster follows from `STYLE`.
  Beside the moves everybody has there may be a second blow on the light button (`AA`, reached by `next`) and another heavy one with forward (`fC`). The words a move can carry (armour, a body that is low or off the floor, a grab on the run) stand at the top of the file.
- `src/sim/frames.ts`: five combos in `STRINGS`. `node test/strings.ts vesper "A B S"` tells whether one connects and how much time each press has.
- `src/anim/mocap/score.ts`: the takes of the moves that are not those of the style.
- `src/game/ai.ts`: `ROUTES`, `PLAY`, `HABITS` and `LEAN`, how the computer plays them.
- `src/ui/facts.ts`: one line in `LINES`.
- `public/local/manifest.json`: the body and the takes. Who has no entry there is not offered. An entry may also name a `light` body, which phones and tablets load instead of `file`: the same file with the surface picture at 1024 x 1024, since a phone paints its fighters at that size.

`node test/kits.ts 200` lets all of them fight each other at every level, `node test/kits.ts hammer 40` shows how far one button gets, `node test/mashers.ts 40 kits worst` how far up the ladder. The free bodies have numbers for the two styles only (`FREE`).

## Your own recorded fighters

1. Download a character and its takes from Mixamo with your own account: FBX, 30 pictures a second, without "in place".
2. Join them in Blender into one GLB, one animation per take, named as in `src/anim/mocap/score.ts` and `src/cinema/recorded_*.ts`.
3. `node tools/anim/body.ts full.glb body.glb` makes the small body. `node tools/anim/takes.ts <folder>` and `dev/pack.html` keep the takes the game uses and write them as 16 bit numbers: about 2 MB for 64 takes.
4. Put both into `public/local/` with a manifest.

## How a take becomes a move

- `score.ts` says which take a move uses and which picture of it belongs to which step of the rules. The blow lands on the step the rules say, at the picture where the performer's fist or foot arrives. Nothing inside a take is changed.
- The rules move the fighter, not the take: what a take walks is taken out (`go: true`), so the body is never moved twice. A lunge that comes back by itself stays in the take (`go: 'home'`). A take that travels sideways, like a cartwheel, is turned on its spot while it runs (`turn`), so the feet come over ahead.
- `apart.ts` keeps the bodies from going through each other. Each has balls along its limbs; when two touch, the bodies step apart along the line of the fight, only as far as the parts are inside each other, so nobody jumps. Limbs that merely pass each other do not count. Both stand 4 cm beside the line, one in front of it and one behind, so that the front feet pass.
- `aim.ts` lets a blow reach its mark. The rules decide with boxes who is hit, and a box is longer than an arm. Up to 12 steps before contact the pose of the blow and the place of the other body are known, and the one who strikes glides over the space between them, never further than the rest of the body has room. In the air both also move up or down. Afterwards the way is given back by at most 5 cm a step. None of this changes the rules.
- `feet.ts` sets the soles on the floor. The body of a take was another one than ours, so a foot can hang two or four centimetres in the air. Every take is read once: where does a sole stand still, and how high is it there? That small error, faded between two steps, is taken out by bending the leg, never by moving the picture. Feet in the air, falls and lying bodies stay as they were performed.
- `home.ts` says when a blow leaves its take. The rules often end a blow while the limb is still in the air. Played to that point, a leg folded fast, hung there and was pulled into the stance afterwards: two motions. Now the body goes over into the stance while the limb is still on its way, with the speed it has, and to a moment of the stance that suits it. `node tools/anim/homes.ts` searches these numbers with the real player and writes the table. Run it again when the keys of a blow or a stance change.
- Throws, supers and finishers use takes that two people performed together. `pair()` in `src/cinema/takes.ts` puts both back where they stood on the day.
- A scene with `planted: true` keeps every standing foot where it stands on the floor, also where one take melts into the next (`hold()` in `src/anim/mocap/feet.ts`).
- A super with `opens` shows the blow that starts it. The rules stand still for a moment when it lands, and the picture of the fight stays until then: `clip` and `step` say which attack and where in it the reach is longest, `limb`, `from` and `far` where it lies on the rival's head. Then comes the cut.
