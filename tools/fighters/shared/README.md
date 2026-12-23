# The file of a fighter

One GLB per fighter in `public/fighters/<who>/`. `src/fighter/create.js` loads it, moves it and draws it:

```js
import { skeleton } from './skeleton.js'
import { createFighter } from '../create.js'
export const createMako = ({ renderer, quality }) => createFighter({ who: 'mako', url: 'fighters/mako/mako.glb', skeleton, renderer, quality })
```

`look` (optional) tunes a material by its name or its kind: `look: { skin: { pores: .85, veins: .0011 }, eyes: { iris: 0x4a6272, iris2: 0x7d6136 }, cloth_top: { fine: 'cloth_knit', depth: .8 }, hair: { tip: [1.2, 1.1, 1] } }`.

## Body
- A body of the pack (`Superhero_Male_FullBody`, `Superhero_Female_FullBody`) with its 65 joints as they are: names, parents, places, resting T pose, weights. Metres, y up, in the size of the pack. The loader turns it into the axes of the game and makes Mako 1.96 m and Sable 1.74 m tall (`size` in `createFighter` changes that).
- `src/fighter/shared/retarget.js` turns every pose of `src/anim` into those joints. The lowest point of all meshes stands on the floor, so thick soles are fine.
- Up to four weights per vertex. A mesh without a skin sticks to the joint it hangs under.
- The twist of upper arm, forearm and thigh is spread along the limb by the drawing code. Add no twist joints.
- Extra joints for everything that swings: `sim_<piece>_<row>_<column>`. Row 0 is the fixed end and hangs under a joint of the body, every next row hangs under the row above it. A braid or a chain has one column and 5 to 9 rows. A piece whose name holds `braid`, `hair`, `tail`, `lock` or `beard` moves like hair, `chain` like steel, everything else like a strap.
- No eye joints needed: the loader finds the two balls, gives each its own joint and lets them follow the opponent.

## Meshes, by material name
`skin`, `eyes`, `teeth`, `hair_*`, `cloth_*`, `leather_*`, `metal_*`. The kind decides how it is drawn, so a name may go on with any ending. Names with `knit jersey top shirt rib` get a jersey weave, `wrap band bind plain cotton` plain cotton, other cloth heavy twill.
- `skin`: one closed body if you can, because slices need a closed inside. Cut hidden parts away only where nothing can ever show them.
- `eyes`: two plain balls, no picture needed: iris, veins and the clear bulge are drawn by the shader (`look.eyes.iris`, `iris2`).
- `hair_*`: cards. The picture runs along the strand: v = 0 at the root, v = 1 at the tip. Soft alpha in the colour picture. A grey picture takes its colour from the material colour.
- `cloth_*`, `leather_*`, `metal_*`: the fine weave, grain and scratches are added by the shader at true size, so paint folds, seams, wear and dirt, not threads.

## Pictures
- Colour (sRGB), normal (OpenGL, +y up), one picture with occlusion, roughness, metal in red, green, blue.
- Skin also has a mask: red = how thin the flesh is (ears, nostrils, fingers bright), green = where sweat gathers, blue = the veins themselves, painted as soft lines of height; they swell when the muscle works. Put it into the emissive slot with emissive factor 0, or name its texture number in the material extras as `mask`.
- Pores and fine skin lines up to about 2 mm come from the shader. Paint what is bigger: wrinkles, scars, tendons, muscle fibres, stubble, moles, redness.
- WebP or JPEG inside the GLB.

## Face shapes
Morph targets on `skin` (also on `teeth` for the jaw, on beard, brows and lashes if they are separate): `blinkL blinkR jaw smile snarl brow_up brow_down cheek_puff mouth_wide lips_tight`, names in `mesh.extras.targetNames`, positions relative. Normals are worked out by the loader.

## Look at it
`dev/fighter.html?who=mako` (or `sable`, or `pack` and `packf` for the bare bodies after `bash tools/fighters/shared/fetch.sh`). Pictures: `node tools/shoot.mjs shots/x.jpg --url 'dev/fighter.html?still&who=mako' --js 'shot("face")' --js 'pose("C", 14); shot("body")'`. Views: `body side back front face profile eyes mouth ear chest shoulder arm hand belly legs feet`. `&face=-1` shows the mirrored fighter.

`bones.py` makes the skeleton inside, `details.py` the fine tiles.
