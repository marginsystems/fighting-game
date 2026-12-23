# Sable

You build **Sable**, the fast kicker: one game-ready GLB in `public/fighters/sable/`, made by scripts in `tools/fighters/sable/`, loaded by `src/fighter/sable/index.js`. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skills to read: `threejs-character-animation`, `threejs-game-rendering`.

**The body is the pack's.** `bash tools/fighters/shared/fetch.sh` loads the owner's CC0 packs (Quaternius Universal Base Characters, hair, outfits, animation libraries). Start from `Superhero_Female_FullBody`: its mesh, UVs, skin weights and all 65 joints stay as they are, joint for joint. No other body, no foreign skeleton, no moved joints, no finger posing. If you already built on another body, throw that body away and keep only your tools, clothes and head work, fitted to this one.

What it takes
- An adult professional athlete, hard-trained: strong shoulders, back, thighs and calves. Never sexualised, no fashion pose.
- **Shape:** subdivide the pack body to a million triangles or more, sculpt real anatomy where skin shows (arms, shoulders, neck, midriff, hands), bake normal and occlusion onto the game mesh (up to 100,000 triangles with clothes). `check_glb.py` from the skill must pass.
- **Head:** the pack's head joints and neck ring stay. For a real face you may shape it with the scanned, MIT-licensed ICT-FaceKit head (identity and expression shapes), joined at the neck without a seam. Around thirty, sharp, calm, a little asymmetric, a small scar, tired eyes, brows and lashes. Deliver the face shapes named in the plan.
- **Hair:** shaved on one side with real stubble, the rest combed back into one long heavy braid with visible strands, soft ends and flyaway hairs. The braid carries `sim_braid_<row>_0` bones.
- **Skin:** up to 4096 px, blood under the skin, freckles, moles, darker knuckles, elbows, lips and ears, fine hair, pores in the normal map.
- **Clothes, fitted like a professional fighter's kit:** a sleeveless sports-cut fight top that leaves arms, shoulders and midriff free, high-waisted tight fight leggings in black and petrol with worn reinforced knees, shin guards of scuffed leather and steel, bound forearms, open-fingered gloves, light boots, a flat row of small throwing blades strapped to the thigh. Seams, weave, stitching, wear, real thickness. **No jacket, coat, cape, skirt, waist cloth, wide trousers or any hanging flap:** the owner has refused them more than once.
- **Check** in `dev/sable.html` under film-like light: front three-quarter face close-up first, then body from four sides, both fists and open hands close up, boots, ten fight poses with the high kicks above all. The lead's `src/fighter/pack.js` turns our poses into the pack's joints; until it lands, use the clips of the animation libraries.
