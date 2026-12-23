# Mako

You build **Mako**, the heavyweight: one game-ready GLB in `public/fighters/mako/`, made by scripts in `tools/fighters/mako/`, loaded by `src/fighter/mako/index.js`. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skills to read: `threejs-character-animation`, `threejs-game-rendering`.

**The body is the pack's.** `bash tools/fighters/shared/fetch.sh` loads the owner's CC0 packs (Quaternius Universal Base Characters, hair, outfits, animation libraries). Start from `Superhero_Male_FullBody`: its mesh, UVs, skin weights and all 65 joints stay as they are, joint for joint. No other body, no foreign skeleton, no moved joints, no finger posing. If you already built on another body, throw that body away and keep only your tools, clothes and head work, fitted to this one.

What it takes
- **Shape:** subdivide the pack body to a million triangles or more and sculpt on it: every muscle with origin, insertion and tension, tendons, veins, ribs, collar bones, folds at the joints, knuckles, nails, a thick neck and heavy trunk. Bake normal and occlusion onto the game mesh (the pack mesh subdivided once or twice, up to 100,000 triangles with clothes). `check_glb.py` from the skill must pass.
- **Head:** the pack's head joints and neck ring stay. For a real face you may shape it with the scanned, MIT-licensed ICT-FaceKit head (identity and expression shapes), joined at the neck without a seam. Late thirties, once broken nose, scar through one eyebrow, short beard, shaved sides with short hair on top. Deliver the face shapes named in the plan. Hair and beard full, as strand cards with soft ends, no bare caps.
- **Skin:** up to 4096 px, blood under the skin, darker knuckles, elbows, lips and ears, veins, freckles, burn scars on the left forearm, forearm hair, pores in the normal map. Never one flat colour.
- **Clothes, fitted and real, with thickness:** wide worn leather lifting belt with steel buckle, dark work trousers close to the thigh with leather knees, tucked into big scuffed boots, dirty hand wraps with a steel plate over the knuckles, a chain of real links wound around the right forearm. Nothing hangs or flaps. Skin them from the body below, and check that nothing cuts through in the extreme frames.
- **Check** in `dev/mako.html` under film-like light: front three-quarter face close-up first, then body from four sides, both fists and open hands close up, boots, ten fight poses. The lead's `src/fighter/pack.js` turns our poses into the pack's joints; until it lands, use the clips of the animation libraries.
