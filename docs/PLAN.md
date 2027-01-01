# How this game is built

One browser game, nine parts, one owner per folder. The fighters on screen are recorded ones, see [MOCAP.md](MOCAP.md); the bodies described below are the free cast every clone can run. Read [WORKING.md](WORKING.md) first (the owner's skills come before any code), then [LOOK.md](LOOK.md) and [CHECKLIST.md](CHECKLIST.md).

## Who owns what

Change only files in your own folders. If you need something from another part, write it in your PR text under "Needs" and work around it until it lands. The lead joins the parts.

| Part | Folders |
| --- | --- |
| Mako (heavyweight) | `src/fighter/mako/`, `tools/fighters/mako/`, `public/fighters/mako/` |
| Sable (kicker) | `src/fighter/sable/`, `tools/fighters/sable/`, `public/fighters/sable/` |
| Fighter rendering | `src/fighter/*.ts`, `src/fighter/shared/`, `public/fighters/shared/`, `tools/fighters/shared/` |
| Stage | `src/stage/`, `tools/stage/`, `public/stage/` |
| Hit effects | `src/fx/`, `public/fx/` |
| Camera, supers, finishers | `src/view/camera.ts`, `src/cinema/` |
| Combat and game flow | `src/sim/`, `src/game/`, `test/` |
| Interface | `src/ui/`, `public/fonts/` |
| Sound and music | `src/audio/`, `public/audio/` |
| Lead | `index.html`, `src/main.ts`, `src/math.ts`, `src/events.ts`, `src/anim/`, the rest of `src/view/` (world, driver, post, anti-aliasing, light probes), `tools/bake/`, `tools/shoot.ts`, `docs/`, `package.json` |

Test pages go into `dev/<your part>.html` and `dev/<your part>.ts`.

## The world

- Metres. `x` runs along the fight, `y` is up, `z` points to the camera. The fight happens at `z = 0`, walls at `x = +-5.1`, fighters stay within `x = +-4.55`.
- `src/sim` holds the rules: 60 fixed steps a second, no pictures, no `Math.random`, no clock. Same input, same fight. It tells the rest what happened through `src/events.ts`; read that file, it is the full list.
- A picture reads the match and never changes it. During a hit stop the rules stand still while camera, sparks, cloth and sweat go on. Bullet time is a time scale: `dt` is slowed time, `real` is true time.
- Poses come from `src/anim`: a pose solver (`rig.ts`), clips as keys on move frames (`clip.ts`), one file of clips per fighter. A move's pose depends only on the move and its frame.

## The calls between the parts

The game runs from the first day on plain stand-ins (`src/fighter/body.ts`, `src/stage/index.ts`, `src/fx/index.ts`, `src/ui/index.ts`, `src/audio/index.ts`). They only hold what the running game calls today; the list below is what each part must offer in the end, and `src/cinema/` starts empty. Guard calls to another part's newer functions with `?.` until they land. Replace the inside, keep the calls. New optional calls are welcome.

### Fighter: `createMako(opts)`, `createSable(opts)` (async)
`opts = { renderer, quality: 'high' | 'low' }`, returns

- `who`, `group` (goes into the scene), `skeleton` (`{ bones: [{ name, parent, at, up }], index, size, sole }`, one bone for every joint of the pack body, see `src/fighter/skeleton.ts`)
- `setPose(rig, facing, dt)`: `rig.p[i]` and `rig.q[i]` are place and turn of bone `i` in the fighter's own space, which looks along `+x`. `facing` is `1` or `-1`; a free fighter who looks left is a mirror image (`group.scale.x = -1`), a recorded one is the same body turned round, so check normal maps and any lettering both ways
- `where(bone, offset)`: a point in the world, for sparks and cameras
- `hurt({ at, dir, power, kind })`: flesh ripples, sweat flies, bruises, cuts and blood stay for the match
- `face(name, amount)`: `neutral effort pain shout ko rage grin blink`
- `update(dt, real)`: cloth, hair and muscle follow; `reset()` for a clean round, `dispose()`
- `light({ field, flashes })`: `field` is the stage's baked light field, `src/stage/light.ts` (light from six sides at every point, so head and feet differ); `flashes` is a list of up to 4 moving lights `{ at, colour, power, radius }` from sparks and molten steel
- for finishers: `xray(amount, bone)`, `burn(amount)`, `soak(amount)`, `slice(planes)`, `hide(bones)`

### Fighter asset
One GLB per fighter, made by `tools/fighters/<who>/`. **The body is Quaternius' `Superhero_Male_FullBody` or `Superhero_Female_FullBody` with its 65 joints untouched: same names, parents, places and rest pose, same skin weights** (`pelvis`, `spine_01..03`, `neck_01`, `Head`, `clavicle_ upperarm_ lowerarm_ hand_` with fingers, `thigh_ calf_ foot_ ball_`, each `_l` and `_r`; y up, looking along +z). Everything worn is skinned to the same joints. Build in the pack's own size. `src/fighter/pack.ts` does the rest: `fitPack(skeleton, joints)` takes the joints of your GLB in their rest pose and gives `place(p)` and `turn(q)` (from the GLB's space into the fighter's: metres at real size, looking along `+x`, soles on the floor), `rest` (all joints there) and `pose(rig, P, Q)` (place and turn of every joint for a solved pose, ready for the skinning). Joints that are not ours (`sim_*`, finger tips) ride on the nearest one above. `src/fighter/body.ts` is a complete small example. `src/fighter/skeleton.ts` lists the bones; the numbers in `src/fighter/<who>/skeleton.ts` and the hands in `src/anim/hands.ts` come from the packs through `tools/anim/pack.py`.
Meshes are named by material (`skin`, `eyes`, `teeth`, `hair_*`, `cloth_*`, `leather_*`, `metal_*`), face shapes are morph targets (`blinkL blinkR jaw smile snarl brow_up brow_down cheek_puff mouth_wide lips_tight`), textures: colour, normal, occlusion-roughness-metal, and a mask (red: how thin the flesh is, green: where sweat gathers, blue: where veins show). Hair, chain and straps that swing carry extra joints named `sim_<piece>_<row>_<column>` hanging on a pack joint.
`bash tools/fighters/shared/fetch.sh` loads the packs once into `tools/fighters/shared/packs/` (CC0: bodies, hair, outfits, both animation libraries). They stay out of git.

### Stage: `createStage({ renderer, quality, reflection })` (async)
`reflection` is a render target with the mirrored picture of everything above the floor, always exactly as big as the main picture: hand it to the kit's `wetGround`, which reads it at `gl_FragCoord.xy / size`. `ground` is the mesh that shows it (it is hidden while the mirror picture is taken), `field` the baked light field (`src/stage/light.ts`), handed on to the fighters.
`group`, `env` (PMREM texture), `update(dt, real, { camera, fighters })`, `slam({ x, y, power })`, `wall({ side, y, power })`, `crowd(mood, amount)` (`idle cheer gasp chant`), `mood(name, amount)` (`fight super finish`), `reset()`, `dispose()`, `props` for finishers: `gears { at, spin(speed), jam() }`, `furnace { at, door(open), heat(amount) }`, `hammer { at, drop() }`, `crane { hook, move(x, y) }`.

### Effects: `createFx({ renderer, quality })`
`group`, `flashes` (up to 4 lights the effects cast right now), `update(dt, camera, real)`, `hit(e)`, `block(e)`, `parry(e)`, `dust({ x, z, dir, power, kind })`, `slam(e)`, `wall(e)`, `burst(e)`, `shots(list)`, `lash(on, from, to)`, `limb(side, bone, from, to, speed)` (motion trail), `blood({ at, dir, power })`, `sweat({ at, dir, power })`, `clear()`, `dispose()`. `e` is the event data plus `power` 0..1.2 and `who`.

### Picture: `Post` in `src/view/post.ts`
The game draws one picture in this order: floor mirror, scene with checked 4x anti-aliasing (`optics.ts`), dark creases where surfaces meet, lens blur, motion blur of fast limbs (`motion.ts`), glow, film tone (ACES), grade, clean edges. So: no glow, vignette, fog of light, blur, ambient occlusion pass or tone curve in any other part, and colours are linear light (white cloth in full light about 1, sparks 4 to 20, glow starts at 1.1).
- `world.post.u` for scenes: `uAt` (the blow on screen, 0..1), `uZoom`, `uPan`, `uLines`, `uInk`, `uWhite`, `uFlash`, `uFlashCol`, `uFade`, `uFringe`, `uTint`, `uCut` (angle, slide, gap, edge light), `uExp`. `world.post.lens = { focus: metres, open: blur of a far point in pixels at 1080p }`: 0 to 4 in the fight, 10 to 24 in close-ups.
- `world.post.motion.cut()` after every hard camera cut, otherwise the cut smears.
- On phones only what lies in a picture, or throws a shadow into it, is sent to the card (`src/view/patches.ts`): the big meshes of an arena are looked at in patches of 128 triangles, and plants or lanterns one by one. The picture is the same to the dot in Shrine and Night Market, and at most 8 dots differ in the Foundry. A mesh whose list of corners changes is drawn whole. An instanced mesh with `frustumCulled = false` needs `userData.strewn = true` to be looked at.
- Layer 3 (`object.layers.set(3)`) is left out of the floor mirror: smoke, tiny things. Parts of a body that lie outside of the mirror are left out by themselves (`src/view/unseen.ts`). It knows the pose and allows 22 cm more: a shader that moves corners farther than that away from the pose has to say so there, like the bodies that fall apart. `userData.noBlur = true` on a skinned mesh keeps it out of the motion blur.
- `fx.warp` (optional): a group that bends the picture (hot air, the push of a heavy blow). It is drawn alone on grey: red and green say how far to push right and up, .5 is still.

### Camera: `Director` in `src/view/camera.ts`
`cam`, `reset(a, b)`, `update(real, a, b)`, `blow(dir, power)`, `quake(power)`, `play(shots, base)`, `stop(blend)`. Cut scenes live in `src/cinema/`: `createCinema({ world, events })` with `play(id, side, match)`, `update(dt, real)`, `active`.

### Interface: `createUI(root, { onAction })`
`hud { show, set({ time, round, p1, p2 }), combo(side, hits, damage), fresh() }`, `call(name)`, `versus(a, b)`, `letterbox(on)`, `prompt(text)`, `toast(text)`, `title()`, `select()`, `pause()`, `moves(who)`, `result(data)`, `finishers(list)`, `close()`, `open`, `touch { show, ready }`, `sound(state)`. Moving in or out is animated, calls that show something return a promise.

### Sound: `createAudio(events, { muted })`
`wake()` on the first key or click, `setMuted(on)`, `muted`, `volume(kind, amount)`, `music(name)`, `duck(amount, seconds)`, `slow(amount)`, `say(name)`. Everything else it hears from the events.

## Budgets

60 pictures a second at 1080p on an ordinary laptop graphics card. A fighter: up to 100,000 triangles, 14 MB on disk. Stage: 500,000 triangles, 24 MB. Sound: 8 MB. Whole game: under 70 MB, playable after 35 MB. Textures as KTX2 or WebP. Only `three` at run time.

## Working rules

In [WORKING.md](WORKING.md). In short: skills first, small PRs, Auto land on, watch to landed, pictures looked at before anything is called done.
Code: strict TypeScript without comments, see [AGENTS.md](../AGENTS.md). `npm run check` must pass. `bash tools/setup.sh && node tools/shoot.ts shots/x.jpg --url 'index.html?still&muted&demo' --js 'film(40)' --js 'film(80)'` writes a sheet; `film(n)` moves the game on by `n` pictures of 1/60 s; several statements in one `--js` end with `return ...`.
