# Hit effects

You build the **hit effects** in `src/fx/` (textures in `public/fx/`), with the calls listed in `docs/PLAN.md` under Effects. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skills to read: `threejs-game-rendering`, `KIT.md`.

When somebody is hit, the player must feel it in the stomach.

- **Never a flat ring, disc, perfect circle, plain oval or solid ribbon.** The owner has refused them again and again. Shock and smoke are torn, uneven and lit; a parry is a hard fan of sparks and a short bend of the picture.
- **A blow has layers, each with its own timing:** a white-hot core for one or two pictures, a burst shaped along the blow, long thin streaks, white-hot slag that flies, bounces on the floor, cools from white to orange to dark and lights what it passes, rolling smoke, dust at the feet, sweat and blood torn off the way of the blow. What flies depends on what was struck: skin, leather, steel, the floor. Light, solid, heavy and crushing blows differ in size, time and shape; blocks are hard, small and metallic.
- **Filmed, not drawn:** smoke and dust as lit volumes from high-quality flip-book pictures made by a script, with their own light direction; sparks as streaks with real motion; blood as stretchy drops and sheets that shine and leave marks on the floor for the match. Nothing moves at constant speed. No glow that whites out the fighters.
- **Light:** `flashes` holds up to 4 lights the effects cast right now.
- **Distortion:** a group `warp` whose meshes write a screen offset (red and green, 0.5 is none); the lead bends the picture by it: heat above molten steel, the hardest blows.
- **Motion** of fast limbs, blades and the chain: smeared air and light along the true path, thin and broken.
- Throwing blades with a spinning glint, chain lash with sparks along the links, falling debris at the wall, dust and stones at a slam, a knock-out blow nobody forgets. For scenes: `beam`, `fire`, `steam`, `sparks(at, dir, amount, seconds)`, `rain(freeze)`, `gore(level)` with `off` replacing blood by sparks and dark dust.
- `deck.js` is the floor that Bram tears toward himself: a row of tread plates whose seams light up, that fold together like a paper in front of their feet, and the bed of slag that lies open where they were. It moves with the steps of the rules, so nobody slides over it.
- `coals.js` is the strip of burning coals that Wren strikes out of the floor. It has no program of its own: the lumps are the slag of `forge.js` with another place for each, and what glows between them is the bed of `deck.js`, which has four places, two for the torn floor and two for the coals. How hot it looks goes with the steps of the rules, so nobody is burned by coals that look cold.
- `lightning.js` draws everything of the Dawn Mage that is electric in one mesh: the bolt, the ball that hangs in the air, and the current that runs from joint to joint over whoever the ball has caught. The ball is a small sun out of the ladle, so that it stands out in front of the blue machines and the stream of steel alike: blue-white threads crawl over it, and hoops of gold turn around it as long as she can still strike it and send it off. It grows between her palms before she lets go. What it meets bursts white with a few arcs and a rain of sparks; at the end of its way it only goes out.
- `forge.js` is what Mako does with the crane: the chain in his hand, the casting that is let down over a place, falls and bursts into lumps that cool from orange to scale. One mesh for each kind, drawn as many times as needed.
- Fixed pools on the graphics card, no memory made during a fight, at most 25 draw calls, under 2.5 ms at the worst moment. `warm(renderer, scene, camera)` draws every effect once behind the loading picture, so the first hit never stutters. Shaders safe against negative powers and zero division.
- Matter uses slowed time `dt`, flashes true time `real`.
- **Check** in `dev/fx.html` (every call on a key): twelve pictures in a row for each kind of blow, and a real match from `index.html?still&muted&demo`, beside the reference.
