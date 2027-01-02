# Notes on stage

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/stage/air.ts

- The air of the foundry: cool white light shafts high up under the broken roof, rain in them, steam over the glowing grates, low mist, embers, and dust after a slam. Everything is placed by the graphics card from a clock and a number per piece, in three draw calls.
- CROWD: how much of this shaft ends above the heads. 1: people stand behind it
- `S`: the last one falls through the tall window behind the pour: only its dust shines, the bake knows the other four
- `F`: the shaft beside the furnace knows nothing of its walls: it is left out while the camera looks out of the furnace
- `BASE`: shared by all parts: clock, gusts, slams, the shafts
- `clear`: so the light ends above their heads
- `HIDDEN`: the shafts that run through the wall of the furnace are gone while the camera looks out of it, and so is what drifts and falls in them

### Light shafts: each is five soft beams (the panes between the window bars), added up exactly along the line of sight

- the floor ends the beam; the second case is the mirrored view
- where a shaft ends above the heads (CROWD 1), nothing of it is left below 2.1 m (`clear`), and that is the lower half of a fight's picture. So whatever lies below is left out before the five beams are added up: none of them is farther than .43 of the width from the middle of the shaft, and the eye meets it no more than that divided by sn sooner or later. .2 ms of 8.7 on a phone. What does not help: the numbers of each beam worked out once at the corners (+.1 ms, ten more values to carry), and leaving out beams that are far to the side (.06)

### Clouds: steam over the grates, dust that falls from the beams after a slam (both are films out of one flip-book, tools/stage/dust.py works them out), mist that creeps along the pit

- `float`: the lowest strip, mirrored: what rolls over the floor toward the eye
- `vec3`: rust, soot and moulding sand: grey brown, it swallows light
- of each film: width and height of a picture, its first row, pictures in a row. uView: metres wide and high, largest movement, number of pictures
- aKind: 0 steam 1 mist 2 dust, number, x or slam, z
- steam: runs in a loop, every card starts somewhere else and is as large as aNth says. The large ones roll slowly. Each breathes in its own time, and a body that slams down near it drives a gust out of the runner
- after a slam: the first card falls above the place, the others beside it and a little later. A light blow brings down less
- the slag under the grate
- dust stands in the light of the lamps and the key light of the fight
- blows light up the dust around them
- a film: two pictures laid over each other along the movement between them, torn by fine noise that drifts along
- right over the hot bars steam is still clear, it turns white a hand above them. In the film it stands on the ground like a tent
- `mist`: drifts in slow pushes
- `size`: no two plumes of one shape, and below them one wide low wisp over the whole grate
- `R`: films stand upright and turn to the eye, the mist faces it. l in the frame of the card: x right, y up, z to the eye
- `o`: the inside of the cloud turns against its edge and is torn by drifting noise, so that it rolls

### Small things: embers, dust in the shafts, rain with its splashes, rust flakes. All are short streaks from where they were to where they are, never thinner than one picture point

- embers
- dust that turns in the light of the shafts
- thin rain. It falls straight, a little drawn by the wind, and is seen while it crosses the light of a shaft. A few tiny drops jump up where it lands
- rust flakes after a slam
- the same flakes however much it rains: they were counted when 230 drops fell, and at low quality none
- a raindrop fades in and out along its way: cut off hard it is a scratch on the picture
- `x`: round ends, a hot heart and a soft rim
- `VENTS`: steam over one runner: metres from its middle outward, size
- `card`: a card: x -1..1, y from low to 1. A round one with cut corners costs a quarter less
- `strip`: three rows. The lowest row of a film lies on the floor in front of it
- `createAir.simple`: a touch device or low quality, without the wide wisp over each grate
- `createAir`: without its pictures there is neither dust nor steam
- `createAir.all`: clouds from far to near, so that they cover each other correctly
- `createAir.update`: layer 3: soft and tiny things, the floor mirror leaves them out
- `createAir.slam`: dust and rust fall from the beams above x. power 0..1.2. z: how far back the blow was, the dust of a blow in the fight falls behind the fighters
- `createAir.gust`: a push of air at x, dir -1 or 1

## src/stage/air_puff.ts

- Small pictures of noise and clouds, shared by molten steel, smoke, steam and dust.
- `layer`: one layer of soft noise with p cells that repeats at the edges
- `noiseTexture`: red: clouds. green: other clouds. blue: distance to the nearest crack between cells. alpha: thin ridges
- `PUFFS`: Six real little clouds on one picture of 3 x 2, each worked out as a block of steam with light falling through it (tools/stage/puffs.py) red: light from the right, green: from the left, blue: from above, alpha: how thick. The lowest row comes first
- `DICE`: hash numbers for the graphics card: four random numbers from two whole numbers
- `SIX`: how much light from a direction leaves a cloud toward the eye. m: the cloud picture, l: direction to the light seen from the cloud picture (x right, y up, z to the eye)
- `TINT`: The colour of the air. Moon, haze, steam and dust are a cool white: how much light there is comes from the shared values, the tint is fixed here. Only what stands right at the steel is warm: heat(metres to the steel)

## src/stage/choice.ts

- `places`: The arenas one can choose from, and which of them stands there. The tabs that show them are in src/ui/arenas.ts.
- `arenaName`: as in "The Shrine is on the way"
- `arenaOnly`: Picture and sound must agree on which finishers need a machine.
- `mounted`: The mixer starts after the world loads. A failed download keeps its URL for retry, so read the mounted stage before falling back to the request.
- `mountChoice`: Called with the arena that actually stands there.
- `address`: The address of the game with this arena in it. The first one needs no word.
- `kept`: The address follows an arena that has changed without a new start, so a reload brings the same one back. A page that may not write its address (a game inside a closed frame) goes there when it is loaded again.

## src/stage/crane.ts

- The crane in front: the trolley drives, the hook hangs from it on four ropes and swings like the heavy pendulum it is. Built without memory use while it runs: the ropes are one small mesh whose points are written new every picture.
- the driver knows his crane: how much of a move ends up as swing, how fast it dies down, how far it may go
- `createCrane.ropes`: four open tubes with the same vertex data as the rest of the machines (uv in 1/800 metre, as the shader wants it)
- `createCrane.drive`: where the trolley wants the hook to hang when nothing swings
- `createCrane.step.ax`: the trolley pulls away over the hook, the load lags behind; a shorter rope swings faster
- `createCrane.step.x1`: it never swings out over the barriers
- `createCrane.update`: a draught in the hall: the hook never hangs quite still
- `createCrane.sway`: pushes the hook (metres per second), gives back how far it swings now (metres)
- `createCrane.shake`: a slam on the floor or a wall: the load jumps on its ropes and starts to swing

## src/stage/crossing/index.ts

- `createCrossing` holds the fight lane still. Travel in metres drives the passing train, bridge and canyon. A slam or wall hit throws up dust and startles nearby travellers.
- `route.ts` advances the tail by 0.44 m per metre travelled. The train wraps after 271 m of relative travel, with both ends out of view. `reveal` resets both the tail and the scenery for the same pass.
- `load.ts` selects the surface maps and loads the Cycles fields. The sky and its PMREM share a panorama and orientation. `daylight.ts` places the live lights and keeps the lens focused on the fight.
- `sun.ts` is the one sun for the deck, the cabin and the canyon. It keeps the elevation of the photograph (35.6°) and stands 36° off the front of the train. At the earlier 63° the light grazed the coach wall and never reached a face. Turning it means turning `sky.webp` and baking `field.bin`, the floor maps and `cabin.bin` again.

## src/stage/crossing/express.ts

- `createExpress` assembles six 18 m coaches. `coachLayout.ts` gives the sashes, furnishings and travellers the same window centres and widths. The observation platform takes space in the first car.
- `coachBuilder.ts` batches surfaces by finish within each coach so whole cars can leave the view. `coachLivery.ts` defines enamel, trim and lettering.
- `coachFrame.ts` builds the canopy, chassis and observation deck. `coachSash.ts` frames the openings. `coachSalon.ts` places facing seats, a ledge with a small table, curtains, sconces and rear windows. Cups stand only where no hand rests.
- `seatAt` shifts every compartment 7 cm away from the sun, so that the traveller on the left is not hidden behind the jamb shadow.

## src/stage/crossing/cabinLight.ts

- `cabin.bin` holds 8 × 8 × 12 probes for one bay, baked in Cycles at 256 samples. Each probe stores six directions of skylight and six of sun bounce as `sqrt(v / 4)`. Every bay reuses it, stretched to its width. `cabinMix` scales skylight, bounce and direct sun.
- `cabinThrough` finds where a ray to the sun crosses the glass and tests the arched opening, the curtains and the transom bar. The transom lets light through, otherwise the beam ends below the faces.
- `cabinCast` reads the shadow map that `passengers.ts` draws for the visible travellers, 4096 × 1024 on desktop and 1024 × 512 on phones, with depth packed in RGB.
- `cabinShade.ts` replaces the outdoor light inside the coach (|z| < 1.305, y from 0.15 to 2.3), rolls off highlights outside, adds weave and patina, and draws the glass and the view through the rear windows.

## src/stage/crossing/passengers.ts

- Six travellers made for this stage, 35,000 to 42,000 triangles each on desktop and 12,000 to 15,000 on phones. Desktop always uses the full meshes. Colour and normal maps are 2048², the packed map 1024² (occlusion, roughness, dye mask).
- `passengerFile.ts` unpacks the gzip files. Each stream is stored as differences, byte plane by byte plane; indices count back from the highest one seen. Positions are kept to 0.2 mm. Tangents are rebuilt on load. These files add about 6.5 MB, so `tools/build-budget.json` went from 125 to 130. `passengerRig.ts` checks the header. All six share 56 bones; the shader expects `Head` at index 5.
- The fourth normal byte is the surface: 0 skin, 1 cloth, 2 leather, 3 eye, 4 hair, 5 mouth, 6 metal, 7 felt. Hair triangles follow the solid ones and are drawn twice, cut out and then blended.
- `seating.ts` assigns empty bays, single travellers and 15 pairs. Each pair has a bond, two activities and one shared beat. The first appearance of a pair keeps the authored colours; only repeats are dyed. All 59 travellers keep a stable pose texture row. The pair in Juniper, bay 6, is staged for the opening second.
- `passengerMotion.ts` computes every pose from the clock alone, so a replay repeats exactly. The head follows the gaze 0.16 s after the eyes. Reactions start later with distance and by seat. The motion test checks every seat for head jumps over 5.6 cm in a sixtieth of a second.
- `passengerActs.ts` holds twelve activities and four reactions. Hand targets are given in seat, chest or head space. `passengerPose.ts` solves the limbs and shares wrist twist with a helper bone. `passengerHold.ts` lays folded arms on each other. `keep` holds hands out of the glass and off the partner's half.
- `passengerLight.ts` skins the instanced bodies, applies seven face shapes and breathing, and shades each surface. The brim also blocks skylight from above.
- A hidden mesh in the same group, drawn first, picks the travellers in view and renders their shadows. `reach` covers the body and the shadow it throws away from the sun, so a traveller just outside the view still casts into it. Travellers beyond 24 m from the lane centre are neither posed nor drawn. Empty batches set `visible = false` on solid, hair and shadow meshes, and `rows.needsUpdate` only triggers when the visible index set changes.

## src/stage/crossing/canyon.ts

- `canyon-ridges.ts` lays out five layers with different travel rates. The arch and its supports repeat once per train pass. `canyon-arch.ts` slopes the crown above an opening onto the far towers.
- `canyon-bluffs.ts` builds cliffs from ribs, three tiers with ledges and a talus skirt. `column` draws as many random numbers as the earlier generator did, which keeps the layout of the later layers.
- `canyon-stone.ts` gives the two UV endpoints of each ring one shared normal. `shade` marches from each vertex toward the sun through a coarse radial field of the nearby cliffs.
- `canyon-talus.ts` reads three scanned boulders, each in a desktop and a phone version.
- `canyon-sand.ts` projects the Cliff Side maps on three axes and lights the rock itself, because the scene environment ignores `envMapIntensity` and flattened the shadows. The terminator is tightened so that walls facing the camera split into light and shade. The packed map stores occlusion in red and roughness in green. Its blue displacement channel is unused, because the ledges are real geometry now. Haze increases with distance and below the rim.

## src/stage/crossing/freight.ts

- `deck-joinery.ts` aligns grain with each timber. Keep the running surface at y = 0 and the chain behind the fighters. `deck-cargo.ts` groups the crates at each end so they can rock together on impact.
- `deckLight.ts` mixes baked skylight and indirect sunlight independently of the live sun and its shadows.
- `bridge.ts` moves the trestle by travel modulo the 24 m span. `trestle-parts.ts` batches the beams, rails and fittings by finish.

## src/stage/crossing/wind.ts

- `plumeMap` puts the noise and edge falloff in alpha. White RGB preserves the tint of the impact sprites. The wind shader reads the same alpha for drifting dust.
- `streamers.ts` holds the warning cloth at its knots while the free ends follow the wind and the passing train’s wake.

## src/stage/crowd.ts

- The workers who watch the fight: about eighty people from five bodies, posed on the processor, skinned on the graphics card. They stand in the rows of layout.json, look at the fight, get restless, cheer, gasp, chant and jump back from the barriers. Bodies, clothes and movements come from tools/stage/crowd.py (free Quaternius packs).
- hands and scarves without the hard patches. The picture is plain grey here (mean .35 to .42 on the five bodies), the colour of glove, skin or cloth comes from the tint below
- the gold on a heat visor
- aluminium cloth. Folds of 16, 6 and 2 cm run over it, so the hall stands in it in bent streaks. A part of its shine is broad (wide): that comes from the creases too small to see. From far away they run together, and the cloth is brighter and more even: as a clear mirror of a dim hall it looked like glass before the brick wall
- and gets thin on the way there
- open mouth: dark red inside, a row of teeth under the upper lip
- dull reflecting stripes
- the lamps themselves only give highlights and the thin light round the edge: their light on the cloth is in the measured points
- a scarf or a collar lies in the shadow of head and shoulders
- a pool of light under each lamp, on caps and shoulders
- `STRIDE`: the share of one round of steps after which both feet are side by side (and again half a round later)
- `side`: the light that was measured at the chest of this worker, from six sides, cold and hot
- `toss`: folded cloth: the slope of a surface that runs on without a break and is bent sharply along lines. soft: how wide a bend is, counted in folds. xy: the slope, z: 1 in a bend
- `col`: 1: near enough to see the cloth itself
- `inner`: the inside of a collar or a sleeve. Half the people are mirrored, their faces turn the other way round
- `part`: a beard ends in hairs, not in a cut edge
- `tint`: a jacket is dyed everywhere: its alpha says which of the two colours
- `line`: a safety vest over the jacket: mk.a is the distance to its border. Bands: up to .46 only a vest has them, from .54 the jacket too
- `gx`: which way the cloth runs on the body: the two directions of its picture
- `wide`: the shape of the body without its folds, for all light that comes round from behind: on folds it would break into bright scraps. Where the far picture mixes two sides of the body it is no direction any more
- `u`: here it lies smooth, there it is crumpled
- `ex`: creases smaller than a pixel shine broadly, they do not flicker
- `low`: the collar and the chest throw light back up into the face
- `fire`: whoever stands before the open furnace gets a glowing edge, on dark cloth too: the fibres catch it, and the opening is so wide that its light reaches round
- `fl`: from behind, through the turning wheel
- `f`: metal mirrors the hall, with its lamps and fires already in the picture. A suit throws back 57 % of the light near by, and 70 % from far away, where it has fewer bright streaks: so it is as bright there as before
- `HOLD`: seconds after the jump back until they walk to the barrier again
- `HALO`: halos of the flares and helmet lamps: a card that faces the eye, a hand's breadth nearer to it than the light, added on top
- `createCrowd.closer`: the finer bodies: whatever is wrong with this file costs only them
- `createCrowd.walkers`: whoever walks has a row of his own in the picture of the light, mixed in every frame from the two measured points of the way that he is between
- `createCrowd.thin`: the border of the beards: 0 on it, 1 inside. The shader frays it along the hairs a beard gets thin towards the ear, over its upper four centimetres
- `createCrowd.draw`:
  - one draw call for each body in each row (order.ts), and one more for its finer version: those who lean on the side barriers come closest to the camera
  - the finer ones lean on the side barriers

### Acting: everybody plays one move at a time; a new one starts from wherever the body is

- `createCrowd.sang`: how many go on chanting after a short fright
- `createCrowd.jumps`: nothing else takes the jump back from them, not even while it is still to come
- `createCrowd.Q`: the last five centimetres of the stick burn
- `createCrowd.pose.J`: bones on top of each other, with the head turned to the fight
- `createCrowd.pose.A`: whoever changes place (from standing to leaning, or back to the barrier after the jump) does it in two steps: each foot stays where it stands while the other one swings
- `createCrowd.pose.yaw`: here: where he really is while the steps carry him away from his place
- `createCrowd.left`: whoever is on his way walks, stops in a gap between those at the rail, turns to the fight, watches, turns away and walks on. At the end of the way he goes back. A cheer or a fright stops him and turns him round
- `createCrowd.mood`: idle, cheer, gasp, chant. amount: how many join in and how strongly
- `createCrowd.jolt`: the barrier shakes: those behind it jump back
- `createCrowd.slam`: a body hits the floor: a short fright. A cheer that is bigger goes on, and a chant starts again when the fright is over
- `createCrowd.update.inside`: in the picture, or in its mirror on the floor: up and down do not count
- `createCrowd.update`:
  - eyes on the fight: the head takes what the shoulders do not
  - those behind the fight only move while a camera looks at them
  - only those who stand in the picture are drawn

## src/stage/fire.ts

- The flames of the stage: burning gas in the furnace, small flames on the moulds that were just filled. All of them are cards of one flip-book (tools/stage/fire.py works it out), drawn in one call. Two pictures of the book are laid over each other after the movement between them, so slow motion stays smooth.
- aFoot: place, which fire. aForm: size calm, size roaring, start in the book, drawn out upward. aWhen: rides on the door, wants it open, wants it shut, mirrored (-1, 1)
- `foot`: cards stand upright and turn to the eye
- `n`: a big fire moves slower than a small one
- `gl_FragColor`: it shines, and hides a little of what is behind it
- `createFire`: without its picture the furnace only glows
- `createFire.update`: roar: 0 as in the fight .. 1, open: how far the furnace door is open

## src/stage/flames.ts

- `WIDE`: Where the flames of the stage burn. Only places and sizes: fire.ts draws them, test/stage.test.ts counts them.
- `f`: x, y, z in the furnace's own frame (zero = middle of the closed door, x right, y up, z out to the hall). calm, roar: size in the fight and when the fire roars. pace: where in the book it starts. tall: how much it is drawn out upward. door: 1 rides on the lower edge of the door. open: 1 burns only while the door is open. shut: 1 only at the seams of the shut door
- out of the burners in the back wall
- over the bath of steel. The two in front sink when it roars: Mako's finisher looks out through the middle
- at both sides of the mouth and along the sill, only when it roars
- out under the door, up its face
- through the seams of the shut door: at its sides, over it, under it
- `MOULDS`: gas that burns off at the rims of the moulds, high beside the pour, low where the steel already sets: which mould, x and z from its middle, size, pace
- `PITS`: at the mouths of the heating furnaces behind the fight: out of the open ones up their doors, thin ones from the crack under the third. Which furnace, x from its middle, height over the sill, size, pace
- `COALS`: in the fire barrel in front of the gears: one wide fire that fills it, two tongues out of its middle, all with their foot under its rim (barrel in layout.json). x and z from its middle, size, pace
- `flames`: all flames with their foot in the hall (at). L: layout.json

## src/stage/flood.ts

- The work light behind the great wheel. It hangs on the walkway and shines through the turning spokes, so that slow rays sweep through the dust and touch the workers from behind. The shape of the wheel comes from the model itself, thrown on its own plane as the lamp sees it. Seen from the eye every ray of dust is that shape, drawn out in a straight line toward the lamp: so one fetch per layer that the graphics card averages along this line is enough. The layers stand between the rows of workers, who hide what is behind them.
- between lamp and wheel: the glow around the lamp, seen through the openings
- `f`: WIDE: metres from the axis to the edge of the picture. SLOPE: how wide the lamp shines, per metre
- `G`: metres from the lamp to the plane of the wheel
- `shape`: red: what comes through the wheel, green: the lamp alone. Every triangle is filled row by row in plain numbers The wheel turns, so seen from the wheel the lamp runs in a circle. The picture is made for a lamp on the axis: its shadows are 2 cm off at every angle. Made from the place of the lamp it would be right at one angle and up to 4 cm off at others. The half shadow of the lamp is 5 cm wide 1 m in front of the wheel
- `main`: aLayer: where the card stands, where its dust begins and ends (metres in front of the wheel), number
- `dir`: people stand in it: thin up to their heads
- `g`: dust throws most of the light onward
- `createFlood.api`: how much dust hangs in the light, 0..1. From the ring it draws the rays, but a camera right at the wheel looks through all of it, and whoever is in there fades. at once: for a cut

## src/stage/floor.ts

- The casting floor. Pools, ripples and the mirrored picture are the wet ground of the rendering kit (kit/road.ts); this file gives it steel plates, worn paint, chalk and damp steel that mirrors in long streaks, two layers of baked light and the shadows of the fighters. The mirrored picture comes from the camera (src/view/optics.ts).
- four neighbouring pixels look together, nothing is random: no grain
- the picture lies with v = -z / 2.5, so its up (green) points to +z of the world: no change of sign here
- no plate lies quite level or is quite flat
- two layers of light, stored with more steps in the dark
- the edge of a pool follows the dents of the plates, but water pulls itself together: it reads a smaller copy of the clouds, so there are bays and tongues and no bristles (fine scratches shine through into the clouds of the full picture). Away from the pools the dents count less: a drop as large as a hand mirrors one red spot and looks like a stain
- its water ends in a line, not in a haze: never softer than a finger, never thinner than a picture point
- plates: grey steel, scratches, worn paint, chalk, damp places around the pools
- the kit was made for a street seen from a hand above it. Here a wave is as long as a hand, and a heavy fall reaches every pool
- so its crests must not jitter every few centimetres either: long, calm rings that are only a little out of round
- which of the lamps reach the floor: the key and the light from behind, both with the shadows of the fighters, and the pour, which comes in so flat that it only shines
- seen flat a pool is a mirror, seen from above it is clear water: it hardly mirrors and shows the plates it stands on
- steel that is only damp or worn smooth: the mirrored picture in upright streaks
- a wave seen this flat moves the mirrored picture up and down, hardly sideways. Where it folds the picture together, four looks along the fold take the place of one, so that it melts and does not break into dashes
- `drops`: rain that falls through the roof
- `SHADOW`: The shadow of the fighters on the floor, from their own crisp pictures: first how far away the thing is that stands in the light, then an edge as wide as that distance makes it
- `K`: the edge of the shadow picture lies far from the fighters, a broken quad there shows nothing
- `PLATE`: The picture shows 5 x 2.5 m: four plates of 2.5 x 1.25 m. Every second pair of rows is shifted by whole plates, and each plate has a number of its own: how it lies, how dark and how smooth it is
- `SWAP`: each pair: a line of the kit or of three.js, and what stands there on this floor
- `steep`: the rim: from near one sees how the skin of the water rounds down to the steel, a finger wide. lip: how far that is at this point, lean: to which side
- `rail`: the rails stand clear of the water, their grooves are full of it
- `dry`: dry: plates only, no pool, no rail, no groove. roll: sheet steel comes out of the mill with long, faint bands. Without them, and with less metal, the plates read as concrete
- `createFloor.reflection`: target with the mirrored picture. It may be smaller than the main picture (src/view/optics.ts): the floor looks into it with shares of the main picture, 0 to 1
- `createFloor`: smaller copies of the mirrored picture for the blurred streaks
- `createFloor.lit`: both shadows are worked out once, before the lamps: three.js writes the loop over the lamps out, so inside of it the long search stood in the program six times
- `createFloor.level`: Plates at the height of the floor look into the same picture, so they must not be drawn into it: they become a mesh of their own. The walkways and platforms above them stay in it
- `createFloor.lay`: the pattern runs in metres over the whole floor

## src/stage/furnace.ts

- The furnace door: a heavy plate that hangs on chains. A winch pulls, the door follows with a jerk, sways and settles; the counterweight, the chain wheels and the links move with it, and the light of the fire follows the gap.
- `createFurnace.chain`: chain links stand in the mesh from the top down, so a shorter chain is just a shorter draw range
- `createFurnace.run.k`: the link that already lies over the wheel is left out
- `createFurnace.show.breath`: fire never stands still: a slow breath, and a quick flicker when it roars
- `createFurnace.step.breath`: the winch: runs up, runs, brakes in time
- `createFurnace.step.d`: the door: rust holds it until the chains are tight, then it breaks loose with a jerk
- `createFurnace.door`: 0 closed .. 1 open. seconds: how long the whole way takes (usual 1.4)
- `createFurnace.heat`: 0 as in the fight .. 1 roaring. When the fire calms down after a finisher, the door goes back to where it hangs in the fight
- `createFurnace.fire`: for the flames: how much the fire roars, how far the door is open

## src/stage/gears.ts

- The gear train on the left. It turns slowly and heavily all the time; a finisher can race it, or jam it with a body between the teeth. The steel meshes at angle 0 and stays in mesh, because every wheel follows gear_a with its exact ratio.
- `G`: gear_a: radians a second at speed 1, metres to the middle of the teeth
- `createGears.slack`: how far each one can rattle between the teeth of its neighbour, in radians
- `createGears`: the belt wheel sits on the shaft of gear_c
- `createGears.load`: the load is never even: one heavy place per turn of the big wheel, one per turn of the small ones, a trace of every tooth
- `createGears.run`: motor and belt pull with a limit, tons of iron follow: quick to feel, slow to arrive
- `createGears.stuck`: the shafts wind up like a spring, throw the wheels back, ring out, then the motor strains, slips a hair and strains again
- `createGears.speed`: 1 = normal, about 0 while it is stuck
- `createGears.strain`: 0..1 for sound, dust and the camera
- `createGears.feed`: metres a second at the nip, upwards: how fast it pulls something in

## src/stage/hammer.ts

- The steam drop hammer on the right. In the fight it works by itself: lift, hang, fall. For a finisher it lifts to the top, waits a breath and slams. Everything is moved with forces in small fixed steps, so the time of the blow is known in advance.
- `DROP`: metres a second squared: gravity plus steam on the piston. Speed of the hardest blow
- `createHammer.step`:
  - one step of 1/240 s. Returns the speed of a blow, or 0
  - steam under the piston: it sticks, jerks free, climbs, and is throttled near the top
- `createHammer.at`: where the die meets the steel
- `createHammer.drop`: lifts to the top, waits, slams. Returns the seconds until the blow
- `createHammer.lift`: lifts to the top and stays there until drop() or reset(). Returns the seconds until it stands
- `createHammer.heat`: glow of the billet, 0..1: jumps up with every blow
- `createHammer.advance`: a wish that came during a fall waits for the end of that blow

## src/stage/index.ts

- The stage: a steel foundry at night. Loads the built place and its baked light, sets the few real lamps, and lets everything move and react.
- `LIVE`: the four real lamps on the fighters. Pour and door draw the bright edge that parts a dark suit from the hall behind it
- `reflections`: the baked panorama becomes blurred reflections for steel, skin and leather. into: the picture that is already in use, it is drawn once more
- `home`: the haze and the furnaces of the foundry as they are at rest: its light moves around these numbers
- `createStage`:
  - Without an id the address decides, and an arena that does not come is replaced by the foundry: the game has to start. It says itself which one stands there. id: another arena while the game goes on (src/view/world.ts). That one comes whole or not at all, and it only counts once it stands in the picture
  - the wire lies over the people behind it, the steam over the wire
  - near things first (order.ts). Not on touch devices: their chips hide what is covered by themselves, and a draw costs them more. The parts of a machine go together, in the order of the file: letters lie on its plates
  - without the built place there is still a floor to stand on
  - Between the platform and the walkways beside it is a slot as wide as a hand, and its inside is baked far too bright. No fight looks in there, but whoever walks around in the hall does
  - steam and dust stay out of the floor's mirror. The flames are drawn there on purpose, the wet floor catches their orange: 16 cards, .12 million points at 1080p
- `createStage.redraw`: the graphics card forgets what was drawn on it when the browser takes it away: the reflections are the only drawn picture of the stage that has to last
- `createStage.place`: the built place: every mesh is named <node>__<material>[__dots]
- `createStage.box`: the baked light of a moving part was measured in front of its middle (machines() in tools/stage/bake.py)
- `createStage.key`: the real lamps. They light the fighters; the place itself keeps its baked light
- `createStage.lamps`: lamps on their cords: small pendulums, each with its own length and light
- `createStage.update`:
  - real: true seconds, dt: slowed seconds. flashes: the lights of the hit effects { at, colour, power, radius }
  - each of the furnaces behind the fight burns at its own pace
  - without a reach nobody works out a lamp that gives no light: with its old one every dot near the last blow went on doing so
- `createStage.slam`: a body hits the ground: dust falls, lamps swing, the water jumps
- `createStage.wall`: a body hits the side barrier. side -1 or 1
- `createStage.mood`: fight, super (colour and light leave the place), finish (dark and red hot)

- `createStage.round`: on phones the reflections come from a real cube picture (round.ts), the shorter lists of triangles from phone-lists.bin (lists.ts)

## src/stage/kit/road.ts

- `wetGround.slope`: The two footfalls in each impulse share phase. Sum signed surface gradients before lighting, so crests can reinforce or cancel.

## src/stage/light.ts

- The light field: what arrives from six sides (+x -x +y -y +z -z) at every point of two volumes, measured in Blender with all lamps and all bounced light. A fine volume lies over the line on which both fight (z = 0, two metres to each side), a wide one over the whole hall, also for the scenes that end at the gears or at the furnace. Cold and hot light stay apart, so that a mood or the flicker of the steel only changes two numbers. Fighters read it on the graphics card, at every pixel; machines and workers have a measuring point of their own. at() gives the same light to the program, for the light at the edges of a body. The method (small white faces that look six ways) is the one of the rendering kit, https://github.com/marginsystems/threejs-game-rendering, which keeps one main direction of it; here all six stay.
- `split`: A big wheel is not equally bright all over: the side of the pour gets more. So the light of the lamps comes out of the baked value again and the shader puts it back pixel by pixel. at: the measuring point, all: the 12 colours of cube(), lamps: [hot ones, cold ones], each { at, colour, size, cone }. Gives left: what remains (sky, bounced light), seen: the share of the lamps' light that arrives, for +x +y +z and -x -y -z, hot then cold. At the measuring point left + seen * lamps is the baked value again
- `opened`: how much light came through the door of the furnace in the bake: it stood open a little, and its seams always glow (motion in furnace.json)
- `onFighters`: How strong the cold and the hot half of the measured light are on the fighters. In a scene the place gets darker (gain), they do not: a face has to be read there as well. share: how much of each half is the bounce of a lamp that changes by itself (bake.json). lamps: how strong these burn now, 1: as in the bake. A lamp that is out sends nothing back from the walls
- `createLight`: raw: field.bin, one byte per colour (see tight() in tools/stage/bake.py), 36 bytes per point: six sides cold, six sides hot. bake: bake.json
- `createLight.deep`: one picture in depth per volume: twelve blocks one behind the other, cold +x -x +y -y +z -z, then hot
- `createLight.at`: light at a place on a surface that looks along n: the nearest point of the volume it lies in
- `createLight.cube`: six directions in cold and hot light for one machine part: 12 colours for the shader
- `createLight.rows`: the same for all workers: a small picture, 12 colours across, one row per worker, light = (value / 255) ^ 2.5 * reach. reach is the brightest light on any of them

## src/stage/lists.ts

- The hall with fewer triangles, for phones. `public/stage/phone-lists.bin` holds two lists for every mesh of the built place: near for the picture, far for the mirror in the puddles. `node tools/stage/phone_lists.ts` writes it again, and has to after every new stage.glb or bake (test/phone-lists.test.ts says so). `LETTERED` is the big wheel: its cast letters stand out by less than the ordinary slack and were flat without a finer one.
- `ShortList`: corners: how many the mesh has in the file, from: for every new corner whose place and whose turn it takes, charts: its numbers on the pictures (`CHARTS`)
- `grow`: new corners go behind the old ones, so the baked numbers keep their places
- `mirrorTwin`: what the mirror sees instead of the mesh. It shares the corners and has its own list and its own material

## src/stage/molten.ts

- Molten steel: the stream from the ladle with its torn strands, splash, sparks and smoke, and a material for pools, runners and the furnace inside.
- it bursts where it lands, or falls into the pool
- y: 0 the end of the trail, 1 its head. open: how long the trail is, in seconds
- it bursts: two to five thin pieces, one after the other, every one with its own way, speed, length and brightness. Alike they would look like an arrow
- scale that the hammer knocks off the hot bar: a flat fan of burning flakes to both sides, the air soon stops them. uBlow: seconds since the blow, its strength, its number
- heavy drops: thrown up by the splash, or shed by the stream
- p already lies on the flown path, at the tail for y = 0 and at the head for y = 1: that is the length of the trail. Along it only half a width is added at both ends
- `FACE`: the spout of the ladle as tools/stage/ladle.py builds it: it looks a little toward the camera (FACE) and slopes down to the lip (DIP). The steel runs in it for BACK metres, bends over the lip and falls H metres
- `BAR`: the hot bar under the hammer: its middle, and the way along it (tools/stage/hammer.py)
- `hotColour`: colour of glowing steel, linear, far brighter than white when hot. 0 cold, .25 dark red, .5 orange, .75 yellow, 1 yellow-white, 1.2 white
- `lens`: a camera that comes close to white-hot steel closes its lens a little, so that the surface stays readable
- `float`: the stream and the splash: white in the core, but without a big glow around them
- `PATH`: where the steel is: d = metres along the stream from the lip (less than 0: still in the spout), born = the moment this bit of steel passed the lip
- `pixel`: size of one picture point, in metres, at this distance
- `burst`: the same bursts in plain numbers, so that light and sparks belong together
- `BODY_V`: the stream is one thick body and two ropes that leave it below the lip, wind around it, swell, thin out and tear off in pieces
- `born`: the skin of the stream falls with the steel. The faster it falls, the longer every fold would be drawn, like hair: so finer folds take over, octave by octave, and they keep their shape. The shutter of the camera is open for uShut seconds: so far the pattern runs down in one picture, that is how long it blurs. In slow motion it is sharp
- `free`: a rope that still lies on the body has no rim of its own
- `soft`: what flies fast has a soft edge
- `gl_FragDepth`: body and ropes write one smooth depth, that of the middle of the stream: the picture chain darkens every step in it as a crease. The ropes lie a hair in front
- `STRAND_V`: strands that leave the stream, get longer as they fall and break into beads
- `SPARK_V`: sparks and drops: every one flies on its own arc, jumps on the mould or the floor and cools from white to dark red
- `mould`: what a spark falls on: a mould, the deck of one of the two cars (tools/stage/ladle.py), or the floor of the pit
- `arc`: place after t seconds: the first flight, for a good half one uneven jump from what it hits, then the end. late: 0 in the first flight, 0..1 in the jump, 1 dead
- `cut`: slow ones leave a longer trail, so that one sees its bow
- `SPLASH_V`: the boiling place where the stream lands: a crown of thrown steel and waves that run outward
- `SMOKE_V`: smoke that rolls up around the stream: grey, warm only where it stands right at the steel
- `SLAG`:
  - slag that swims on steel: plates with relief, glowing cracks, liquid between them. Set heat (0..1.2) before you call steel()
  - thin 0..1: how far the skin gets thin toward its edge and lets the glow through, instead of ending in a line
- `vec2`: runs that hang down a side: the pattern is drawn out by the fall
- `swell`: how high the skin stands: it swells slowly toward the middle of a plate
- `steel`: heat (x), height of the skin (y) and its slope along the picture (z, w) at a place of one flat side
- `cold`: how much of it is skin, a thin run on a side has more
- `broad`: smooth, a little brighter where it wells up
- `bent`: the light on the relief: normal n bent by the slope of the skin
- `TILT`: The steel in the ladle as one sees it through the mouth. A camera near the floor looks in at a flat angle: it sees the far wall and hardly any of the level steel. So this is a bowl inside the bricks: the bath leans a little toward the hall and runs to the lip, at the wall a skin of slag climbs up and ends in the bricks below the rim. Place and lean of the vessel are the numbers of tools/stage/ladle.py: x to the lip, y out of the mouth, z along the pins
- `c`: the wall: a round foot, then up, and over the heads of the bricks. At the lip the steel runs on into the spout instead
- `way`: the river to the lip is white, it wanders, comes from the far side and gets wide and dull toward the back
- `run`: rafts of slag drift with the steel, break up and melt before the lip. The skin on the wall stays where it is and is cold near the rim
- `edge`: a hand above the melt the slag on the wall ends, there one sees the glowing bricks. The melt itself and the first 4 cm of the wall stay closed. The lamps and the pour hang outside: what lights the wall is the bath below it
- `s`: between both the moving skin fades into the still one. One speed that changes from place to place would tear the pattern apart with time
- `strip`: a strip with n steps along y (0..1), x from -1 to 1
- `grid`: a grid a x b over 0..1
- `createPour.strike`: the hammer comes down on the hot bar
- `moltenMaterial`:
  - Liquid steel for any surface: pools, runners, mould tops, the inside of the furnace. It needs no UVs, the pattern hangs in the world. heat 0..1.2, flow: metres a second as [x, y, z] (runners) or 0 (a pool that only turns over slowly), crust 0..1: how much dark skin. Change it later with material.heat vertexHeat: the mesh carries its own heat in color.b (0..1 stands for 0..1.2), heat then turns all of it up and down. Where color.a is 1 it is a solid piece without slag
  - color.a: a solid piece out of the furnace. It glows right through, less at its edges, its ends and on the cold die. Scale grows on it, thickest where it is coldest: there plate lies beside plate with glowing cracks between them, in the hot middle a few thin flakes glow themselves. Every blow of the hammer breaks some off (uBlockCol: 1.5 right after it, about 1 at rest)
- `moltenMaterial.toss`: frozen slag is rock that swelled up: round lumps that press against each other. p: place, counted in lumps. xyz: the way uphill, w: height 0..1, gap: how far it is to the crease between two lumps
- `moltenMaterial.fire`: at the edge of a thin triangle the value runs on past its corners
- `moltenMaterial.own`: crust on the iron lip is cold and dark
- `moltenMaterial.open`: the glow lies in the creases: wide and bright where the slag is hot, a dull red thread where it is nearly cold, none in the cold lumps. Inside the furnace nothing is cold: there the lumps glow all through, a little less on their tops

## src/stage/night-market/audience.ts

- The Quaternius spectators use the game's existing crowd.bin rig and clips. Keep a clear sightline to the bridge between the two groups at the stalls.
- Their triangles are put in order as in the foundry (order.ts): each corner was worked out three times. 4.4 instead of 4.6 ms for a picture on a phone. The travellers of The Crossing have the same fault, twice for each corner, but it costs them .6%: too little for the 80,000 triangles to sort
- `places`: X, Z, body, coat dye. The last three watch from down the alley.
- `reed`: Brim radius, rise and the colour of the reed. The merchant's lacquered hat sits low, the porter's wider hat is bleached at the edges.
- `habits`: A favourite gesture, the first reaction to a fright and the answer. Vary these on subsequent cues so neighbours don't move as a chorus.
- `underBrim`: Raised forearms would pass through a wide brim. Those spectators call out, cover their mouths or keep time at chest height instead.
- `reaction`: Keep the overhead clap's inward swing clear of the temples on the narrower shoulder rig by using the chest-height version there.
- `vertexShader`: One draw per body. Each row contains the animated joint transforms of one person. The normal atlas is in bind space, so skin it with the same weights.
- `lift`: Sweep up towards the knot. Hair stays close to the scalp under a hat.
- `sole`: All market clips are stationary. Keep both outsoles on the stones through blends, softening the correction up to the ankle.
- `cloth`: The lapel, sash and threads live on the rest cloth and travel with the folds through a clap. Soften the thin piping in the distance.
- `skin`: The shared worker atlas includes coal soot. Lift its midtones on skin without lifting the eyes, brows or the shadows of the folds.
- `albedo`: The worker atlas is grey glove leather. Keep the underlying creases but scatter the lanterns across skin instead of flashing on the tips.
- `temple`: Keep the close crop fixed to the skull under turns. The packed face mask also carries lip coverage and the last hip component opens it.
- `spectatorFaces`: A face crossing a part boundary must be removed as one triangle.
- `fitHands`: The work gloves were padded over the hand and the jackets hung loose. Tailor the cuffs to the wrist, overlap the forearm inside the sleeve and round off the extra length beyond the last joint. Keep the palm intact.
- `bodies.index`: Strip all factory equipment from the triangle list, including the lamps.
- `bodies.fit`: Fit to the actual silhouette of either level of detail. The shared hip corrections were measured on the base mesh's lowest boot only.
- `bodies`: poses already include the street placement, also in the floor mirror
- `headwear`: One batch in bind space. A hat, knot or pin samples exactly the same packed head transform as its wearer, including the mirrored people.
- `headwear.brim`: Start with the inner headband seated on the crown, then run along the underside, over the rolled edge and back up to the bound tip.
- `headwear.strand`: Fade the weave before the thread spacing drops below two pixels.
- `applause`:
  - Keep the recorded torso, clavicles and footwork. The factory clap's arm keys mix a guard with an aim, so neither the wrists nor the palms meet. Solve in chest space, before blending into or out of a gesture. The same contact then survives head tracking, torso sway, mirroring and reflection.
  - The standing clips carry tight fighting fists. Borrow the relaxed finger articulation from the same rig's conversation take.
  - Match forearm roll to the open palm. Express the solved rotations relative to their parents without translating or stretching a bone.
- `applause.ray`: The relaxed thumb projects further through the contact plane than the palm. Abduct at its base just enough to clear the opposite hand.
- `applause.pad`: Wrist to contact plane in metres, measured at the skinned palm pads of the five bodies with the fingers tilted into the clap.
- `applause.cycle`: A short contact, quick rebound and an accelerating closing stroke. Only chanting locks to the beat. Let the stronger hand travel further.
- `applause.tilt`: Stagger the wrists so the palm pads overlap and the thumbs pass beside one another. The fingers lead slightly at impact.
- `createAudience`: The base mesh shares the same rig.
- `createAudience.feet`: Store each boot's centre and heading in otherwise unused fourth rows of the skin matrices. The denser contact patch turns with the sole.
- `createAudience.time`: A new reaction starts from the on-screen blend, even midway through a previous flinch. Root keys carry the maker's per-body sole corrections.
- `createAudience.play`:
  - A second call for applause should extend a spectator's current beat without freezing their hands mid-stroke and restarting the clip.
  - The chant beats every .75 s. The .4 s clap fits twice into that beat.
- `createAudience.pose.age`: Shift weight above the hips, leaving the corrected soles planted.
- `createAudience.pose`: unused fourth row of the pelvis matrix
- `createAudience.update.f`: Alternate allegiance without steering the whole crowd as a unit. A nearby blow pulls attention away from that fighter briefly.
- `createAudience.update`: When the hands come up to the mouth or cheek, keep the recorded neck pose. Resume tracking gradually as the arms come down.

## src/stage/night-market/index.ts

- `createNightMarket.update.frozen`: The Cuts finisher animates its own suspended droplets.

## src/stage/night-market/koi.ts

- A festival carp bent from bamboo hoops and stitched panels of dyed silk. The long crossbar is its hinge. All trim, cords and ribs share one draw.
- `basket`: Coordinates in the lantern's own frame. Keep these aligned with the hanging basket in the warm field when rearranging the stalls.
- `supports.base`: Foot plates land on the sloping roof at the two ends of the beam.
- `frame.flank`: Full shoulder and a narrow tail stock. The jaw ring sits lower than the cheek. Each rib follows the lopsided section of its own hoop.
- `frame.blend`: Continuous dye bleeds let both Blender and the runtime interpolate across the hand-painted borders without exposing the triangle grid.
- `frame.fan`: The two lobes are separate fans. A pleat runs from each bamboo ray to its scalloped outer edge. The trailing tips can flex in the wind.
- `scales`: Arcs of gold leaf printed over the dye, staggered by half a scale.
- `hangCarp`: Raycasting normally sees a mesh's rest vertices. Evaluate just the moving tips on demand so the clickable silhouette follows the shader.

## src/stage/night-market/lanterns.ts

- `lanterns`: Lamp positions are the centres of the paper shades. The first twelve are near enough to paint moving highlights on the street and on wet clothes.
- `hangLanterns.fittings`: A lacquered frame, gold ferrules, silk knot and flared fringe.
- `hangLanterns.edgeBand`: A translucent band of gold, between thin dark binding threads.
- `hangLanterns.update`: Spin about the pendant's own axis, after setting its two swing angles.
- `hangLanterns.tap`: Cap repeated taps, so the paper shade never somersaults over its cable.

## src/stage/night-market/light.ts

- `flashLight`: the same question first as in shade.ts, .2 ms of 4.8 on a phone. index.ts sets the reach of a dark flash to 0 for it
- `local`: The field includes the steady diffuse contribution. Replace part of that broad warm lobe with the twelve nearby pendulums at their live pose.
- `ray`: The carp's diffuse lobe is already in the field. Add the moving highlight where it catches damp timber and the brass around the door.
- `clothWind`: Also sampled by the eave droplets at the instant they leave the cloth.
- `gust`: Keep the rail and stitching pinned while a gust travels down the lane.

## src/stage/night-market/load.ts

- `loadMarket.actors`: Last Rites already distributes the spectators in the Foundry. The standalone viewer has its own self-contained copy of those five files.
- `sky`: The same 4K photographed sky and azimuth used to light the lane in Cycles. Only the cold environment goes into the permanent specular probe. The pendulums have their own moving highlights and a live mirror on the ground.

## src/stage/night-market/rain.ts

- Wind-driven rain, gravity-fed runoff and water kicked up from the cobbles.
- Cull the whole streak before looking up any of the lights.
- Larger drops are the ones that throw a crown up from a puddle.
- `rainCell`: The floor shader and the airborne drops sample the same cell. xy offsets the impact within the cell and z sets the phase of the expanding ring.
- `folds`: Four folds spill into the street. The floor reads these same landing coordinates, impacts/second and phase. Flight starts at the hem.
- `overhead`: The upward-facing probes see the sky close off under an awning and the lamps above the lane. Sample that broad light once per vertex.
- `drop`: Project the velocity into the moving lens. A streak shortens into a bead at the top of its flight. Soften the highlight as the filter widens to keep a subpixel raindrop from sparkling in and out between frames.
- `front`: Transparent drops do not write to the lens' depth texture. Spread the near ones here so they cannot lay sharp lines over the fighters.
- `left`: Several clumps may be falling together. Count backwards from each scheduled impact so the leading drop meets the ring at age zero.
- `start`: Freeze the fold at release. Later gusts cannot tug an airborne bead.
- `center`: hit.z is zero for the rain grid, positive for runoff and negative for the indexed footstep / body impact slots in the paving shader.
- `weather.wisps`: Evenly stagger the wisps so they cannot bunch into a glowing ball.

## src/stage/night-market/stalls.ts

- Dyed awnings, food counters and the wares of four market traders.
- `curtain`: Each panel has its own hanging angle and a woven stripe above its hem. Embroidered medallions use the same fold function as the hanging cloth.
- `stand`: Planks sit back from the stiles. The worn brass edge and end plates pick up the hanging lanterns from oblique angles.
- `banner`: The awning colour changes when the street turns the corner. Each flag hangs off a projecting timber arm tied to the first-floor gallery.
- `dressStalls`: Keep these rim positions in sync with the wisps of steam in the stage.

## src/stage/night-market/street.ts

- Timber shops, galleries, the old footbridge and the temple beyond the market.
- `builder`: Write indexed surfaces directly into one mesh per material. A metre of UV space means a metre of wall, wood grain or cloth, also on the side streets.
- `builder.turn`: Profiles run up the outside, over the lip and back down the inside.
- `eaves`: A folded hip roof. The bottom row of glazed caps turns upwards towards the corner ridges, and the curved timber fascia follows it from below.
- `shop`: Local +Z always faces the street. Build the lit interiors before their shutters so that oblique views and the mirror see the recess behind them.
- `temple`: The receding steps sit under the bridge in the opening fight shot.
- `createStreet`: Leave the positive-Z lane free for the travelling camera.

## src/stage/night-market/water.ts

- `cast`: The recorded cast renders its own depth atlas on desktop. Compare the sun slice here too, with the penumbra widening as a foot leaves the floor.
- `z`: The low sun projects a head beyond the fitted character frustum. Keep the real distance for softness, cap only the depth comparison.
- A drop makes a crown at the centre, followed by a pair of outgoing waves. Offset two grids so a neighbouring ring can cross a cell without a seam.
- A rough stone spreads a reflection vertically. The pool keeps the original pixels of the four-sample mirror apart from its moving waves.
- `basin`: Overlapping basins across the paving. Their edges follow the measured height of individual stones, independent of the repeated texture tile.
- `basinUV`: The same cobbles reappear through the shallow pockets between stones.
- `projected`: Project perturbations along the lens axes even when the camera turns around in Walk. Reduce the offset near a missing mirror border.
- `paving.own`: Borrow the fighters' shared uniforms. Lamps.add/remove owns the shadow target for this renderer, so disposing the ground must not release it.
- `paving.update`: Distance rather than the frame clock keeps independent footfalls in slow motion. Ignore cuts, pose corrections and airborne travel.

## src/stage/order.ts

- What stands in front is drawn first, in the hall as well. A card leaves out a dot that something nearer already covers, but only when the nearer thing came before. The hall came out of its file as one mesh for each material, each from the gallery behind the camera to the back wall: in the middle of a fight 2.4 million dots of it were worked out where .9 million would do. So the hall has zones of depth, drawn one after the other. A mesh that stands in several of them becomes a few pieces that use the same corners. This happens once, while the hall is loaded, and costs no picture anything. The meshes of a zone come by how far away the sides lie that look at the camera, weighed by how large they are in the picture. Inside of its zone each mesh goes from near to far as well, in steps of half a metre, by the nearest corner of a triangle. The picture is the same, solid things hide each other whatever comes first. Only where two surfaces lie exactly on each other the later one shows. So the floor comes after what lies on it. Inside of a mesh such surfaces are things that the file holds twice: with the same nearest corner they get the same step and stay as they were. Painted steel has stripes that lie on beams of the same mesh: it keeps its list Deep means along z: the camera of the fight looks along -z from wherever it stands, and on every line from it the nearer thing has the larger z
- `EDGES`: the ring, the crowd and the machines, the furnaces, the back wall. HOME: where the camera of the fight stands. LEAST: what covers less than this (square metres seen from one metre away) gets no draw of its own
- `STEP`: after the fighters (-1), before the sky (1). UNDER: what lies lower than this in the ring is hidden by the floor, and so is what ends at it and reaches lower than DEEP: the walls of the drain. EYE: how high the camera stands
- `stepOf`: how many steps before a depth lies behind the nearest thing there is
- `turnOf`: the turn of a mesh whose middle lies at this depth, in its zone
- `sorted`: the whole triangles of a list of corners in the order of their keys (whole numbers from 0, below many). Those with the same key stay as they were. The keys come back in the new order as well
- `row`: one row of a matrix over all corners of a mesh: how far to the side (0), how high (1) or how deep (2) they stand in the hall
- `zones`: a part of the hall that never moves. Its own triangles change places in the list, and the pieces are new meshes beside it, which come back. fine: from near to far inside of a zone, too
- `zones.seen`: how much of it looks at the camera, and how far away that is
- `zones.goes`: what is too small joins the zone behind it, and the last one the zone before
- `turn`: a part that moves stays whole: it gets the turn of the depth where its machine stands
- `solid`: The shrine is built by code, in one mesh for each material as well. still: the groups whose own meshes never move, moving: groups with parts that do, each goes by where it stands. Plants, animals, water and the loose walls beside the ring keep their place after all of this
- `ROWS`: The crowd stands in rows: behind the front barrier, a step behind that, and far away at the back wall. Each kind of worker stands in all of them, so one draw for a kind worked out men at the wall whom the front row of the next kind then covered. all: numbers of workers, deep: how deep one stands. Gives the rows that somebody stands in, each from near to far, with the depth of its last man: the first row also holds everybody at the sides and on the gallery behind the camera, so its middle would say nothing
- `tidy`: an order of the triangles in which the next one shares its corners with the last (Sander, Nehab and Barczak, Fast Triangle Reordering). A card keeps about twenty corners, and the bodies of the crowd come out of their file so scattered that each corner was worked out 2.8 times, with its four bones and for the mirror in the floor once more. Now it is 1.07. 1 ms for a body of 1,800 triangles
- `pieces`: where such a list starts on corners that are all new, it can be cut without loss. In a small mesh the pieces may be smaller
- `frontFirst`: a worker of the crowd looks at the fight and so at the camera: his chest is drawn before his back, and the outside of a sleeve before its inside. Corners in the pose of the file, z to the front. It sorts the pieces of a tidy list. On a phone as well, although it does not sort its objects: a picture of the fight takes 8.7 instead of 9.0 ms there, 21.2 instead of 21.7 on a computer. Tidy alone is a third of that. The bodies of the fighters gain nothing (.3%)

## src/stage/pictures.ts

- The pictures of the stage. Each one is unpacked beside the main thread and laid on the graphics card as soon as it is there, while the others still come, so that nothing stands still for them. Once it is on the card nobody needs the unpacked copy any more (all of them together are 700 MB). Only the small file stays, for the day the browser takes the card away. `pictures(renderer, small)` registers the active Foundry card and returns an owner-scoped release callback so a cancelled Foundry load cannot clear a live Foundry instance. `pictureBank(renderer, small)` gives Crossing, Night Market and Shrine each an isolated per-stage restore registry sharing only the bounded decode queue (2 phone / 6 desktop), storing each bitmap texture's `flip` option alongside its compressed `Blob` so both initial decode and `webglcontextrestored` restore pass `imageOrientation: 'flipY'` (when supported) for `flipY = true` textures and `AS_IT_IS` for `flipY = false` textures while alpha-bearing textures (`four: true`) stay on `TextureLoader`. `loadPicture(name, options)` loads a picture from `public/stage`, or a plain one when it does not come. `fresh(texture)` lays it on the card once more (coalescing concurrent restores so `environment.ts` `capture()` awaits `fresh(sky)` before `PMREMGenerator.fromScene(room)`).
- `again`: a lost connection costs .3 s, after three tries the file counts as missing. That costs one surface: plain grey, or flat where the picture holds the relief
- `can`: Can this browser unpack beside the main thread, and does it know every wish? It reads the wishes it knows and leaves out the others without a word
- `beside`: it does not know it
- `turn`: a few at a time: more of them hardly come sooner, they only fill the memory
- `SAME`: Touch devices get files of their own, a quarter of the size and of the memory (tools/stage/phone_pictures.py makes them); computers always get the full picture. The 4K sky and its lighting stay as they are, and so does what is small already
- `one`: a picture that holds only one number per point takes one byte there instead of four
- `lay`: what is on the card is put away here: the texture keeps its size and says that it has nothing more to give
- `loadPicture`: single: one number per point is enough. four: its fourth channel holds numbers too. Not every browser hands them over unspoilt when it unpacks beside the main thread, so these go the usual way

## src/stage/round.ts

- The blurred reflections as a real cube picture, for phones. three.js keeps them in one flat picture and works out the face, the place and two levels by hand for every look: about 60 steps each, and every wall, fighter and guest looks. A cube is one look. The pictures of both were the same to the eye in the Foundry (585 x 1051, Jan 2 2027).
- `LEVELS`: how rough each level of the cube is

## src/stage/shade.ts

- Light, air and colour for everything on the stage: one set of uniforms and one set of shader functions, so that steel, people, steam and sparks all sit in the same light and the same haze.
- `U`: share these objects, never copy them: index.ts drives the values every picture
- `uCool`: cold light: moon and lamps. 0 = off
- `uHot`: warm light: pour, furnace, grates. Flickers around 1
- `uNight`: how much of the baked light the built place keeps: cold red, green, blue, and warm. The people and the fighters keep theirs
- `uShaft`: moonlight in the dust under the broken roof
- `flashes`: most of the time no flash burns, and then one question for the whole picture is enough. Asked for each of the four at every dot it cost .4 ms of a phone picture (9.4 in all) and .7 of a computer's (23.1). A loop that ends at the first dark one is no better, and one with `while` costs 2.3 ms more. So whoever puts a flash out has to set its reach to 0 (`flashesAt` with `clearRadius`, fx/lamps.ts)
- `uDoor`: how far the furnace door is open, 0..1
- `uSat`: colour left in the stage
- `uGain`: brightness of the whole stage
- `uFog`: thickness, how fast it thins with height, where it starts (m from the eye), glow around hot things
- `uPourCol`: light at 1 m, times uHot
- `uDoorCol`: light at 1 m, times uHot * uDoor
- `uFireAt`: the heart of the fire inside the furnace (furnace.ts) ..
- `uFireCol`: .. and what it throws on the bricks and out of the door when it roars, at 1 m, times uHot. Its calm light is baked
- `uFireOut`: the way out of the furnace (x, z), metres to its mouth
- `uLampAt`: the hanging lamps, they swing
- `uFloodAt`: the work light behind the great wheel (flood.ts) ..
- `uFloodCol`: .. its light at 1 m, times uCool
- `uBlockAt`: the hot block under the hammer (hammer.ts) ..
- `uBlockCol`: .. and what it throws at the falling die, at 1 m, times uHot
- `tWheel`: red: what comes through the wheel, green: the lamp alone
- `uWheel`: the axis of the wheel, one over the half width of that picture
- `uSkyDir`: from the ground to the broken roof, cold
- `uAmbUp`: soft light on faces that look up ..
- `uAmbDown`: .. and down
- `uPitAt`: the heating furnaces behind the fight (tools/stage/pits.py), the first one is shut: the middle of each opening, 1: it only shines out to the fight. Last the rack of hot bars, 0: it shines all round
- `uPitCol`: .. their light at 1 m, times uHot. It is not in the baked light ..
- `uPitHalf`: .. and half their size, for what the wet floor mirrors
- `uFlashAt`: sparks of the hit effects: place, reach
- `uFlashCol`: colour times power at 1 m
- `AIR`: air(colour, place): haze and glow between the eye and the place, then the mood of the stage. Every stage shader ends with it. airAdd(colour, place): the same for light that is added on top (sparks, shafts, halos).
- `nightCool`: the baked light of the built place at night: less of the cold, more of the warm, but what lies right beside the pour does not burn out
- `FLOOD`: the work light behind the wheel. through(place): how much of it arrives there, the spokes take the rest
- `LIT`: light for things that move (machines, people): analytic lamps, no light map. lit(place, normal, to the eye, colour, roughness, metal, occlusion) gives the reflected light before air()
- `pits`: what comes out of the furnaces under the gallery. The deck over them, its front edge at z 12.4, keeps it low: a ray gets out only where it passes that edge below 1.9 m, so the wall and the people above get none. mirrored: what a surface sees of the openings themselves along r, as soft as it is rough
- `t`: drawn out towards the eye, as on every wet floor

## src/stage/spare.ts

- Shrine and Night Market on phones: a twin with fewer triangles for the mirror of everything heavy. Worked out while loading, so only for the mirror, where nobody checks the coordinates of a picture. skip: what moves its corners itself. unseen: what is too small to be found in a puddle

## src/stage/shrine/dapple.ts

- `sun`: Rolled to the disc in morning.webp, at azimuth -55 degrees.
- `shade`: Cast the same moving silhouette on every material, including the two families of character shaders. Only the sun sees this high canopy.
- `air`: Single scattering through a broken canopy. Integrate along the part of the ray behind the players. A broad shaft comes from a gap in the crown, narrow stripes from the leaves at its edges.
- `density`: Keep the altar in clear air. The damp valley starts beyond the mill.
- `q`: The shadow projection moves with the wind. Interpolate the distortion along the ray instead of resampling each frond.
- `mid`: A long tear in the canopy casts a pair of narrow shafts over the altar. Project onto the same plane as the drifting shadow pattern.

## src/stage/shrine/forest.ts

- `bank`: Broken soil terraces rise about half a metre at the sides. The same profile positions every tuft and the exposed roots. Leave the spring approach open.
- `limb`: Sweep fluted, tapering trunks along crooked spines. The first few rings follow the buttresses at ground level, the upper rings follow the grain.
- `forest.rand`: Each layer has a fixed layout in the light bake. Changing distant coverage or adding a chip must not move the trees and steps in the ring.
- `forest.boulder`: Keep the two offering surfaces clear even when the rubble shifts.
- `forest`:
  - Continue the wood around the reverse angles used by supers. The main camera can retreat above the swept path without passing through a trunk.
  - Weighted ivy follows older boughs. Individual shoots taper toward the floor, with their youngest leaves catching the low backlight.
  - A low line of broken masonry leaves a sight line to the mill.
  - Stone chips anchor the plants. Add a second course behind them, with a break along the line of the water.
  - Angular faces on the planted bank break up the low rubble. Place them partly underground and turn the long side into the bank at either end.
  - Half-buried, rain-polished steps flank the swept strip. An occasional broken corner and a worn lip catch glints along the edges.
  - A scatter of curled copper, ochre and olive leaves off the swept lane.
- `forest.trail`: Root each spray at its stem. Trailing shoots break the hard outline where the canopy crosses the head and along the stamp house eaves.

## src/stage/shrine/guardian.ts

- The sleeping guardian. Dimensions are in metres. The front of the carving faces +Z.
- The roots and moss use clones with vertex colours. Copy the shader hooks intact. Three.js uses the source of `onBeforeCompile` in its default program cache key, and bound functions lose that distinction.
- `guardianEyes`: The iris is cut by both lids. Its dark centre stays clear of the jade spilling onto the brow. All of it goes through the same haze as the stone.
- `ray`: Transform the direction to the same space as the scan normal.
- `gaze`: A convex polished inlay catches the bright opening above the spring.
- `carving`: Each surface has a UV seam down the back. Join the normals there after all the cuts and chips, keeping just one indexed draw per kind of material.
- `carving.surface`: Remnants of ochre and gold leaf in the incisions. No emission.
- `face`:
  - One continuous relief from the jaw to the hairline. Give the eyelids, nostrils and lips most of the samples, even on the small mesh.
  - Recessed sockets, curved brows, lowered lids and a narrow incision.
  - Plane of the nose, wings, philtrum and planes either side of the mouth.
- `face.fault`: A forked fracture near one temple, and the chipped corner of the jaw.
- `crown`: Section of the crown from the undercut at the forehead up to the broken finials. Each row is height, radius, cavity light and depth of fluting.
- `bud`: A carved bud at the join of the two bands on the brow.
- `branch`: Sweep a grooved, tapering root or a smooth carved ring along its centreline.
- `ivy`: Vine and tendril paths lie on the old roots. Each leaflet grows from its stem and folds along the midrib, casting a fine broken silhouette.
- `growth.spots`: Keep patches fixed across quality levels. These sit on projecting lips where leaf litter and water collect.
- `createGuardian`: The auricle tapers down into the carved pendant.

## src/stage/shrine/index.ts

- `createShrine`:
  - The distant forest is in the field. Cast from the walls, roots, rocks and mill close to the ring, including the travelling stone stamp.
  - What stands in front is drawn first (../order.ts). Not on touch devices: their chips leave out hidden dots by themselves, and draws cost them more.
- `createShrine.paved`: what the skills tear up here (fx/deck.ts)
- `createShrine.update.world`: The host publishes its post processor once the stage has loaded. Only drive the fight lens. Authored cuts own their own focus and grade.
- `createShrine.update`: the shadows go along with somebody who walks around in the open world

## src/stage/shrine/life.ts

- `add`: Everything here stays out of the floor reflection, like the Foundry's rain.
- `air`: Sunlit motes and the much larger, short-lived clouds of dry earth share one pass. Neither needs a simulation tick. Size is in metres until projection.
- `air.viewport`: A negative fourth component marks a puff. Zero marks a free slot.
- `air.edge`: WebGL clips whole points as soon as their centre crosses the frame.
- `shape`: Small folded surfaces in local space, with a brightness per vertex. The darker underside of a curl or chipped edge turns as the piece tumbles.
- `starling`: A starling faces along +X. Body sections from rump to bill, a short fanned tail and two swept wings, with the outer flight feathers behind the wrist.
- `wing`: The outer wing lags the shoulder and folds back on the recovery stroke.
- `batch`: A full pool skips new pieces so every visible one finishes its fade.
- `framing`: Branches just in front of the lens. Each twig or blade gets only a local patch of blur, leaving the centre of the picture entirely untouched.
- `fly`: Absolute paths in seconds, including deceleration and the point of first contact. A frame held for a blow can resume without missing the floor.
- `tumble.settle`: Flatten into the closest full turn. Interpolating the accumulated spin back to zero would run every turn backwards just above the ground.
- `createLife.stride`: The stage is given root positions. Count only travel along the lane, and forget the last stride across a camera cut or a replay seek.

## src/stage/shrine/mill.ts

- An old water mill. Keep the exact contact points used by both sets of finishers, including the shots with a camera inside the gate and on a cog.
- `weather`: The same scanned materials as the sanctuary. Age and darken the undersides before combining fixed parts, leaving a separate draw for each moving shaft.
- `turned`: Turned posts and stepped stone capitals. Radius and elevation in metres.
- `fixed`: Gate, stamp frame and fountain share three fixed draws. Keep the stamp, sliding door, wheels and hook separate so the cinematic tracks can move them.
- `rim`: Carve the rim as a continuous ring. At pitch radius each wooden cog occupies 42% of a pitch. The tips narrow into the gaps as the smaller wheel reverses.
- `wheels`: Only the working pair. A tree occupies the far end of the old shaft.
- `press`:
  - The stone stamp runs between the paired timbers. The two lintels leave a slot through the top for the central drawbar at full lift.
  - Stepped sockets and bands break the long shafts into individual stones. All projections face the garden and leave the stamp guides clear.
  - Loops of old binding around each upright, clear of the stamp guides.
- `press.unlit`: The stamp uses the existing timed lift, latch and rebound. Its old incandescent billet uniforms stay local and never enter the forest light.
- `hoist`: A hanging wooden block carried on the same four ropes used for the hand targets in the old performance. The camera is at the spring when it lowers.
- `hoist.hemp`: The Foundry's rope UVs are packed at 800 units per metre for its own shader.
- `waterwheel`: The falls drive the paddles on the left of this shaft. The lowest blade dips 9 cm into the pool and throws off a trace of water as it rises.
- `spring`:
  - A spring breaking through an old stone cairn. The spillway projects over the recorded contact mark. Keep the front and right side clear for the close shots. Water flows through the carved throat, separating as it falls.
  - A short carved lip protrudes through the split in the cliff.
  - Broken rock lips surround the headrace without blocking its centre.
  - Connect the pool to the forest floor with a loose sill of wet stone.
- `spring.outcrop`: The original rock's long axis points along Z. Turn the sediment beds across the waterfall and keep the spout and the wheel in front of them.
- `ritual`: The warm casting light exists only in the finisher.
- `waterfall`: Separate sheets leave different cuts in the lip. Their motion is evaluated at release time, so disturbances travel down with the water and accelerate.
- `waterfall.surge`: Neighbouring cuts in the spillway share the slow surge, but the lip and side walls set a different launch angle on each rivulet.
- `waterfall.ray`: Trace the transmitted ray into the scanned stone relief immediately behind the falling water, retaining gaps between the moving sheets.
- `waterfall.alpha`: Keep the hand and head visible through the front sheet on close-ups.
- `spindrift`: Large, soft motes lift above the impact. Smaller droplets either separate from a sheet in flight or follow individual ballistic paths from the pool.
- `createMill.cut`: The lens passes through the guardian on the cut to the lower mill. Both performances request the wheels on entry and release them on exit.
- `createMill.dust`: The recorded kick cuts straight to a close-up, before the jam.
- `createMill.shake`: While parked the ropes are asleep. An earlier hit must not move the hook away from the hands on the first frame of the furnace shot.

## src/stage/shrine/offerings.ts

- `lanterns`: Anchor the birds to the worn flat on top of each lotus finial.
- `offerings`: Two indexed draws. Keep the scanned grain at the scale of each object, with worn edges and small patches of verdigris in the recesses.
- `offerings.altar.block`: A broad chipped cap, recessed apron and a pair of splayed feet sunk into the rock bank. The upper face stays level under the urns.
- `offerings.harvest`: Split reeds pass over alternate uprights. Only the rolled rim projects past the weave. Each fruit has its own resting height.
- `offerings.lantern.carve`: Sections are radius, height and baked-in crevice shade. The tile follows the distance around the shaft and over the lip of the roof.
- `offerings.lantern`:
  - Six stone mullions sit under the eaves. A pierced bronze screen encloses the oil bowl, leaving the front opening clear to refill it.
  - Wind and rain have pulled a few runners over the low eaves.
- `offerings.ivy`: Ivy follows the outer post and curls around the lashed crosspiece.

## src/stage/shrine/scans.ts

- `scan`: Position, normal and UV are signed fixed point with 14 fractional bits. Keep the scanned meshes indexed, including the seams of the fronds.
- `loadGrove`: The cliff is one scan, used 28 times and seen from five metres and more. On a phone it was a third of all triangles, so phones get it with 1410 instead of 4700 of them. No corner lies more than 15 mm off the scan.

## src/stage/shrine/sedges.ts

- `sedges`: A clump of arching sedges. Each blade bends about its own foot, with a dark sheath and a thin sunlit edge. Shapes vary within a clump as well as between clumps, so the wind runs across the bank in small waves.

## src/stage/shrine/surfaces.ts

- `cast`: The recorded cast renders its own depth atlas on desktop. Compare the sun slice here too, with the penumbra widening as a foot leaves the floor.
- `z`: The low sun projects a head beyond the fitted character frustum. Keep the real distance for softness, cap only the depth comparison.
- `indirect`: The same six hemisphere samples as the fighters, looked up at the surface of a moving gate, wheel or stone. Offset the lookup out of the wall.
- The portrait camera can pull back into the forest on the reverse side. Keep those trees behind its lens. They are visible in reverse shots.
- Superpose signed slopes so consecutive splashes can interfere.
- The carving catches the cool opening in the forest to camera left.
- `rough`: Worn bronze glints on the votive fittings, dulled hemp elsewhere.
- `moss`: Damp hollows, moss on upward faces and in the cuts.
- `horizon`: Sky aperture above the gorge. The bank closes up under shelves.

## src/stage/shrine/undergrowth.ts

- `beds`: Loose clumps in cracks between the stones. The front of the path has a different, cropped growth habit. Keep the middle low for the wide shot.
- `plant`: Both tiers start with the same plants, including the ones by the walls.
- `clusters`: Rotate around each plant's own foot. Distance along the frond controls the lever arm so that a long, low leaf still moves while its stem stays fixed.
- `yellow`: Cream celandines, lavender vinca and the occasional dark red flower.
- `undergrowth.dispose`: The stage owns the shared scans, materials and textures.

## src/stage/shrine/wildlife.ts

- `anatomy`: One skeleton and one draw for the residents of the spring. Model each in its rest pose facing +X, with the tips of its toes on y=0. A section is [x,y,z,height radius,width radius,optional joint] in metres.
- `vertexShader`: The six opposing hemispheres are directional irradiance, already integrated in Cycles. Keep the two halves separate so supers can cool the skylight.
- `plumage`: Feather barbs scatter skylight across the otherwise dark sides of the plumage. The blue mantle has a broader sheen than the bill.
- `kingfisher`:
  - Amber breast, white throat, cobalt mantle and a spotted turquoise crown. The wrist folds back across the forearm to lay the primaries over the tail.
  - The two mandibles taper at different rates. A pale cutting edge catches the light even when the bill is seen against the dark stone.
  - Tapered nape feathers break up the outline of the head.
  - Scale-like wing coverts run from the scapula to the tips. A row of pale spots breaks up the flat colour of the folded mantle.
- `kingfisher.fan`: Fold the primaries into a stack at the wrist instead of turning a whole open fan sideways, where it would pass through the other wing.
- `west`: Trade lookouts in three flights, with one bird always watching the water.
- `fish.travel`: Fast launch into a shallow dive, then flare and extend the feet.
- `ledge`: Calculate the heights of the worn stone lips once. Only triangles around a skink's route enter the little grid. No raycasting while a fight runs.
- `skink.sections`: One continuous surface from the long taper of the tail through the shoulder girdle into a wedge-shaped snout. Narrow gold dorsolateral stripes carry the curvature of the spine even at gameplay distance.
- `halfSteps`: A short scurry to the opposite end of the stone, a pause to bask, then back along its far lip. Keep each diagonal pair of toes fixed in world space until its swing phase. The tail trails the undulating shoulders.

## src/stage/sky.ts

- The night behind the broken windows: a real sky from Poly Haven (4096 x 2048), the same one that lit the place in Blender, and in front of it the works outside, from the blast furnace to the last chimney (tools/stage/works.py). Both stay at the horizon, wherever the camera goes.
- `WORKS`: the part of the night that works.py has painted: degrees from left to right, the lowest and the highest line, and how much brighter it can be than sky.webp
- `SKY`: sky(way): light from a direction. The picture was turned when it was made, so the moon stands behind the hall on the right outside(way, blur): what stands out there. The picture fills the 90 degrees behind the pour. To both long sides it goes on, turned over and half as large again: there chimneys, lamps and lit steam stand in the high windows too. Behind the camera its middle stands once more, in the windows over the gallery. Above it is only sky. The flame on its mast flickers
- `createSky.dome`: the direction is exact at every pixel, so 12 triangles are enough

## src/stage/steel.ts

- Every solid surface of the foundry. One shader in three kinds: with a light map, with light per vertex, and for parts that move (lit by lamps). Paint wears off at the edges, dirt sits in the corners, oil shines and rubbed metal is bare, all from numbers that the builder stored per vertex.
- tread plate as on the casting floor and from the same picture: plates of 2.5 x 1.25 metres with open joints. What lies at the height of that floor goes on with its rows
- dirt and wear. The pattern lies in the world, so repeats do not show
- upright old steel: from a bolt or a seam rust runs down, wavers, grows thin and ends. No two runs alike
- the four walls (flat, at the edge of the hall: the round duct before them is none): sheets of 2.6 x .92 metres in rows, no two of the same age, some rusty all over. Rust runs down from their laps, and the smoke over the pour has blackened the middle of the back wall
- oil and rubbing (color.a). Where dirt lies it is black grease that shines, where metal runs on metal it is bare and bright, with fine marks
- right beside the fires the stored light ends at its ceiling, red first, and orange turned olive. Both fires lie on one line of colours, so green and blue tell how much red there was
- the roaring fire in the furnace: on all bricks inside, and on what it reaches through its mouth
- tone.a: the cold floodlight behind the great wheel
- old glass: every pane is a little crooked and wavy, so what stands outside breaks from pane to pane. Dirt scatters its lamps
- the wind took most panes of the middle window
- `uSort`: what else a surface does: 1 plain, without pictures, 2 rust under paint, 3 rust that runs down, 4 the sheets of the walls, 5 wet in its hollows (sort.ts). It is a number and not a #define, because every text of its own is a program of its own, .06 s each on a card that builds one after the other: on a first visit 12 of them fewer bring the title 1.3 s sooner on a phone. The picture costs the same (9.38 and 9.38 ms on a phone, 23.4 and 23.3 on a computer). Tread plates stay a #define: as a number they made every picture 3.7% dearer, their pictures are read with slopes of their own
- `LOOK`: metres per repeat, how strongly the edges are worn, the bare metal below, colour multiplier, how rough at least, bump, how much of the colour stays (greys must be grey)
- `scale`:
  - iron that is white hot again and again: dark scale
  - what glows has a dark skin
- `w`: the floor's mirror looks from below: nothing under the floor may hide it
- `vA`: where the part is at rest: dirt turns with it
- `REFLECT`: shared by the floor too
- `around`: the hall is a box, so reflections sit at the right place
- `here`: the same with the lamps where they are: h and c is their light at this pixel without anything in the way
- `n0`: what a corner knows must stay between the corners: below zero it was a black dot
- `m`: wire: a clean edge close up, and as much cover as it really has where a wire is thinner than a pixel, laid over what stands behind it. So it never breaks into dots
- `alb`: rust under old paint: the rust keeps its colour, and soot lies on the paint, in some places more. White spots between grey ones looked like camouflage
- `end`: old words in white paint on the long sides, one in each bay: SAFETY FIRST on the left, CASTING BAY 4 on the right, HOT METAL over the gallery behind the camera (tools/stage/build.py)
- `edge`: worn edges are thin, broken, and only where things were knocked: never a line around a whole part
- `seep`: damp in patches, like the casting floor
- `low`: the floor behind the fight is wet in its hollows: there it mirrors the furnaces at the end of the hall
- `tx`: a bevel or a wire turns away within one picture point: there the shine is as broad as that turn. A sharp one hits single points only, and an edge became a row of dots
- `pt`: over the bridge the tram rails run on, and their light is read from beside them
- `c`: at an edge the card goes on past the corners, below zero too
- `lp`: the light map knows how much light arrives, the lamps know from where: that is enough for the relief to answer
- `near`: soft and capped: a sharp glint on a thin edge would flicker
- `fire`: what glows by itself: in the colours of real heat (the same as hotColour in molten.ts). The joints between hot bricks stay darker, and drown where it is hottest. What is only dull red has black flakes of scale. At the edge of a thin triangle the value runs on past its corners: to the tenth power that was one dot of 10000 in the mirrored picture, and a splat of light on the wet floor
- `col`: the glint of a lamp on the edge of one triangle can be a thousand times brighter than all around it: in the glow and on the wet floor that was a flash
- `GLOW`: light that comes out of things: lamps, and the night behind dirty glass
- `floodlight`: the face of the floodlight, 45 cm wide: a short white-hot tube, around it the reflector in rings and facets behind ribbed glass, dark at its rim. One flat white disc looked like a hole in the picture
- `shut`: long sides: one pane in nine was closed with a board or a piece of sheet, in the light that was baked for it
- `envDefines`: the numbers three.js needs to read a prefiltered panorama
- `createSteel`: all materials share the pictures; ask for (name, kind): kind is 'mapped', 'dots' or 'moving'
- `createSteel.places`: node: for moving parts, each has its own measuring point of baked light. places: where that is, filled in when the built place is there. The light was baked with the door less open than it hangs in the fight

## src/stage/steel-far.ts

- The hall as the puddles show it on phones: baked light times the average colour of each picture, fog and holes, nothing else

## src/stage/thin.ts

- Fewer triangles for a part of the hall, seen from where a fight is watched. What is further away may be off by more, in the same share of its distance (`eye`).
- `thin`: corners at one place count as one, or every seam between two pictures would hold its triangles. The short list is then laid back on the real corners: on those whose numbers run on across the new triangle, or on new ones that continue the numbers of the nearest face. Where neither works, the corners are locked and it is done again. Without the check the bricks were smeared and the dial on the wall was gone; with the check but without new corners only an eighth of the triangles went.
- `loose`: for the mirror: one round, no check
- `NEAR`, `FAR`: how far a shape may be off, in parts of its distance: .0006 is less than a dot on a phone

## src/stage/track.ts

- `f`: What lies level with the casting floor: the tram rails that lead the eye to the pour, and damp steel that mirrors in upright streaks. The floor and the plates behind and beside it draw both with the same lines, so nothing changes where one ends and the other begins. The mirrored picture comes from the camera (src/view/optics.ts).
- `trackCode`: R: rails in layout.json. The text needs tDirt before it. uLens: half the picture in units of its focal length, one over it (from the camera that looks)
- `trackCode.track`: how much of this pixel is x: the head of a rail, y: the groove beside it, z: the lip that holds the plates. What is narrower than a pixel counts for as much as it covers, so nothing breaks into dots
- `trackCode.aside`: the light on the floor was measured with rails lying on it: under them it is read from beside them
- `trackCode.streaks`: damp steel: six looks into the mirrored picture, three on phones, one above the other. j: another number for each pixel
- `trackCode.leaning`: Where the look goes in the mirrored picture when the ground is not level. n: which way it faces, v: the way to the eye. What stands there is about as far behind the spot as the eye is before it
- `trackCode.rails`: The wheels have polished the rails. Their heads are a little round and rounder at the corners (300 and 13 mm), so somewhere across a head there is always the line where it mirrors the pour, and that line runs with it to the pour. p: the place on the floor, px, py: how it changes from pixel to pixel, at: the place in the picture, light: what arrives there, rail: what track() said
- `parted`: The triangles of a mesh in two lists of corners: those that lie level with the floor, and all others. y: the height of a corner in metres

## src/stage/workers.ts

- Who stands where, which of the five bodies, and what each of them wears. Only numbers, no picture and no graphics card: the test looks at them too.
- `MORE`: The table the shader reads has one row for each worker: a column for every piece (its colour; a last number below 0 hides it), then MORE (open mouth, stripes, height of the ground, light point), GAIN (how much light) and TWO (second colour of the jacket, 1: heat suit)
- `hex`: a colour as linear numbers, k: how much of its colour is left (washed out work clothes)
- `JACKET`: WOOL: dark and thick, for those who stand right at the pour. GREY: instead of a second brown jacket beside a brown one
- `faded`: old dark cloth is grey with dust and washing, never black
- `clear`: the moves that bring a hand to the face or to the helmet: whoever wears a visor or a hood does something else
- `CLEAR_OF`: who stands where. face: square to the barrier in front of them, reach: how far its top bar is, bar: how high above their ground gone: a place that stays empty. At a side barrier right behind the line of the fight a fighter who is thrown back would have his head inside the one who leans on it. And on the walkway behind the drop hammer its die hides every head: from the fight one saw a man without one. Whoever is gone keeps his number, so nobody else changes
- `place.rand`: a row that came later rolls dice of its own, so that everybody else stays as he was
- `place.own`: two are on their way: on the walkway beside the pour, behind those who stand there, and down behind the pit. They come last and draw from a row of their own, so that everybody else stays as he was
- `gain`: who stands in the dark gets a little more of it, who stands under a lamp a little less, so that all of them can be seen; the sides, close to the camera at both ends, as much as the front
- `dress`: what they wear. wears: which pieces each body has
- `dress.common`: what came later draws from a row of its own, so that places, bodies and moves stay as they were
- `dress.brown`: the row whose last man wears brown: the next one does not
- `dress.at`: the collar is worn without a scarf. A second colour on the jacket: overalls in the colour of the trousers, a leather apron, darker or lighter shoulders, sleeves or cuffs. Who works right at the pour wears a heat suit
