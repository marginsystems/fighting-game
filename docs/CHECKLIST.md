# Checklist

Every line here was corrected more than once in the owner's other games (Rainline, Spider Simulator, The Lost Storm, Coastline and more). None of them may come up again. **A part is not done, not shown and not landed as finished until each line that touches it was checked in the running game, in motion, and looked at.** Write in the PR text which lines you checked and how.

## Before you start
- [ ] Read the owner's game skills first: `git clone --depth 1 https://github.com/marginsystems/threejs-game-rendering`, then every `skills/*/SKILL.md` that touches your part, plus `KIT.md`. Build on them and on the npm package `threejs-skills`. Do not invent a second way for something they already solve.
- [ ] Never MakeHuman, for anything: not its body, shapes, rig, weights, skins, clothes or poses.
- [ ] Characters come from a pack whose bodies, hands and clips were made for one skeleton (Quaternius, CC0). Nobody warps a foreign body onto it, moves its joints or poses fingers by hand: fists and grips come from the library clips.

## Picture
- [ ] Put next to a frame of the reference at the same size. If ours is not better, it is not shown.
- [ ] No low poly: no blobs, boxes, smooth humps, crossed cards, bare cylinders, toy parts, plain slabs. Every object has bevels, a second level of shapes, real texture, wear, and meets the ground with dirt and a contact shadow.
- [ ] Real light: Cycles bake for bounced light, directional probes for everything that moves, live key light with shadows. Switch each one off and on: every one must make a visible difference and nothing may be counted twice.
- [ ] Strong, clean colour with a mood of its own per scene, graded after tone mapping. Not muted, not grey, not dark brown-orange all over, no white haze, no washed-out highlights. White and grey things measure as neutral.
- [ ] Never neon outlines, glowing lines, hoops or tubes, never purple, never dark blue. Light comes from a thing one can see: fire, steel, a lamp, a window.
- [ ] Glow stays inside its fixture. No coloured fog balls, no coloured pools on the floor, no white spot that follows somebody on wet floor.
- [ ] Highlights on skin, hair and metal keep their colour and shape, they never burn out to a white patch.
- [ ] Nothing changes from one picture to the next: no popping detail levels, shadows that start at a line, lamps that switch, late textures (a late one starts as its average colour). Take two pictures a few centimetres apart and count changed pixels.
- [ ] No shimmer with anti-aliasing switched off: nothing thinner than one pixel at the distance it is seen from. Fix it at the model, not with a filter.
- [ ] No stretched textures, visible tiling, seams, flickering surfaces that share a plane, or a pattern running on over another material.
- [ ] Nothing cuts through anything: hands, sleeves, straps, hair, boots, floor, walls, the other fighter. Contact is exact where the bodies touch.
- [ ] No black or flashing pixels: a shader never raises a negative number to a power, divides by zero or normalises a zero vector.
- [ ] Reflections move when the thing or the camera moves, eyes included.

## Fighters
- [ ] Fitted clothes. No coats, capes, drapes, skirts, waist cloths or any hanging flap: they hide the body and make it look heavy.
- [ ] A finished face: brows, lashes, wet eyes, lips, skin with pores and colour changes, a clean hairline, full hair with soft ends. First picture you look at is the front three-quarter close-up.
- [ ] Hands: a close-up sheet of both fists, open hands and every grip. No crushed, crossed or stretched finger.
- [ ] Standing pose as a person would judge it: weight on the feet, knees soft, elbows bend forward, arms hang with gravity, head up. From the front, the back and three-quarter.
- [ ] Standing still means calm: breathing and small shifts, no twitch, no jitter, no shaking against a wall or against each other.
- [ ] Feet are planted. No sliding in stance, steps, blows, stops and turns, tested in numbers.
- [ ] Detail matches: a finished head does not sit on a plain body, boots are as good as the face, the back is as good as the front.
- [ ] Nobody is just squashed, scaled or faded away. Defeat, falls and finishers follow the cause of them, and what they hold falls from their hands. The fall is seen before any panel comes.

## Motion, effects, camera
- [ ] Nothing moves at constant speed: thrown things, dust, numbers, doors and panels start, run and settle.
- [ ] Effects are never flat rings, discs, perfect circles, plain ovals or ribbons. Broken, uneven, lit matter that flies the way of the blow and lights what it passes.
- [ ] Each blow throws what the struck place is made of, lights the struck body from the side of the blow and pushes the camera along it, harder for a heavy one.
- [ ] The camera is calm, never makes one sick, never enters a wall or a hollow thing, never loses the fighters.
- [ ] Scenes flow into each other. Never a cut to black between title, select, fight, finisher and result.
- [ ] Ease into blows and stops, planted at the hit. Test at 30, 60 and 120 pictures a second and with uneven steps.

## Interface
- [ ] Small tight buttons, 28 to 32 px high, text exactly centred, equal insets left and right, every letter whole (look zoomed in), small radius. No pills, no thick or bright borders, no focus rings, no boxes around everything, no template look.
- [ ] Neutral greys with one warm accent. No dark blue, no blue plus green.
- [ ] No control the browser draws itself, no browser dialogs, no title tooltips.
- [ ] Every change of label, number, panel or layout moves on a spring. No single-picture swap.
- [ ] A hint or text to read stays until it is closed, and can be found again.
- [ ] Few words, short, large enough, readable on a bright moving picture.
- [ ] One column, one scroller at most, no empty areas, looked at 1720 and 390 px wide, 844 x 390, and 366 x 229 (the small box phones get on the arcade page).
- [ ] On phones: buttons never overlap each other or the picture's important parts, nothing under the notch, a finger lifted by accident never leaves a fighter walking.

## Loading, speed, phones
- [ ] The first thing one sees is the game's own picture, exactly the view the live scene opens on, and the live picture fades in over it. A real progress line that never stands still.
- [ ] Everything downloads at once, one lost connection costs one file, not all of them.
- [ ] No freeze when something happens for the first time: first hit, first blood, first super, first finisher, first result screen. Shaders compiled, textures uploaded and effects drawn once behind the loading picture.
- [ ] Computers always get the full picture. Lighter files only for touch devices, decided by touch, never by memory. Never lower quality silently, never compress a shipped picture again.
- [ ] Works on a real phone browser: memory under 600 MB, thumb controls, sound after the first touch.
- [ ] Goes quiet and pauses when the player leaves the page, comes back clean after the graphics card was lost.

## Sound
- [ ] Voices are American, for every character and the announcer.
- [ ] A sound comes from the place where it happens, only while it happens. Nothing repeats like a machine: rotate variations.
- [ ] The room is heard: the tail of the hall, dull sound in slow motion.

## Before anybody says "done"
- [ ] Play the real route in the built game, not the test page: load, title, select, fight, finisher, result, rematch.
- [ ] Look at your own pictures as a picky art director. Name the five weakest things, fix them, look again.
- [ ] Fix the kind of mistake, not the one place: search every other place that has it.
- [ ] State plainly what was measured, what was only planned, and what is still below the bar.
