# The recorded fighters

The recorded bodies and takes come from [Mixamo](https://www.mixamo.com) (Adobe). They are free to use [inside a game](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html). Keep the files private. A clone runs with the free bodies and our own clips.

## Two casts, one game

| | Recorded fighters | Free fighters |
| --- | --- | --- |
| Bodies | Mixamo, in `public/local/` (ignored by git) | Quaternius, CC0, in `public/fighters/` |
| Moves | takes, 30 pictures a second, `src/anim/mocap/` | our own clips, `src/anim/sable.js`, `mako.js` |
| Scenes | `src/cinema/recorded_*.js` | the other files in `src/cinema/` |

`src/fighter/cast.js` looks for `public/local/manifest.json` and picks the cast. The rules, the stage, effects, sound and interface are the same for both.

```json
{ "fighters": {
  "sable": { "file": "sable-body.glb", "takes": "sable-takes.bin", "tall": 1.72 },
  "mako": { "file": "mako-body.glb", "takes": "mako-takes.bin", "tall": 1.90, "big": 1.08 },
  "vesper": { "file": "vesper-body.glb", "takes": "vesper-takes.bin", "tall": 1.72 },
  "flint": { "file": "flint-body.glb", "takes": "flint-takes.bin", "tall": 1.90, "big": 1.08 }
} }
```

Vesper and Flint are optional. A two-entry manifest still works. Each fighter has a roster ID for their body and a separate style for the combat rules and move timing.

| Fighter | Mixamo model | Style | Takes | Atlas size |
| --- | --- | --- | ---: | ---: |
| Vesper | Eve by J. Gonzales | Sable | 64 | 2048 × 2048 |
| Flint | Ely by K. Atienza | Mako | 63 | 1024 × 1024 |

The game builds use the original diffuse and tangent normal maps and pack roughness and metalness derived from each suit's specular map. Flint also has an emissive map. The takes in these two packs were fitted to each rig using the world rotations of the joints and their parents in the bind pose. Hip height scales with leg length while horizontal travel stays in metres for throws and paired scenes. Keep the takes with the body they were fitted to.

## Your own recorded fighters

1. Download a character and its takes from Mixamo with your own account: FBX, 30 pictures a second, without "in place".
2. Join them in Blender into one GLB, one animation per take, named as in `src/anim/mocap/score.js` and `src/cinema/recorded_*.js`.
3. `node tools/anim/body.mjs full.glb body.glb` makes the small body. `node tools/anim/takes.mjs <folder>` and `dev/pack.html` keep the takes the game uses and write them as 16 bit numbers: about 2 MB for 64 takes.
4. Put both into `public/local/` with a manifest.

## How a take becomes a move

- `score.js` says which take a move uses and which picture of it belongs to which step of the rules. The blow lands on the step the rules say, at the picture where the performer's fist or foot arrives. Nothing inside a take is changed.
- The rules move the fighter, not the take: what a take walks is taken out (`go: true`), so the body is never moved twice. A lunge that comes back by itself stays in the take (`go: 'home'`).
- `apart.js` keeps the bodies from going through each other. Each has balls along its limbs; when two touch, the bodies step apart along the line of the fight, only as far as the parts are inside each other, so nobody jumps. Limbs that merely pass each other do not count. Both stand 4 cm beside the line, one in front of it and one behind, so that the front feet pass.
- `aim.js` lets a blow reach its mark. The rules decide with boxes who is hit, and a box is longer than an arm. Up to 12 steps before contact the pose of the blow and the place of the other body are known, and the one who strikes glides over the space between them, never further than the rest of the body has room. In the air both also move up or down. Afterwards the way is given back by at most 5 cm a step. None of this changes the rules.
- `feet.js` sets the soles on the floor. The body of a take was another one than ours, so a foot can hang two or four centimetres in the air. Every take is read once: where does a sole stand still, and how high is it there? That small error, faded between two steps, is taken out by bending the leg, never by moving the picture. Feet in the air, falls and lying bodies stay as they were performed.
- Throws, supers and finishers use takes that two people performed together. `pair()` in `src/cinema/takes.js` puts both back where they stood on the day.
