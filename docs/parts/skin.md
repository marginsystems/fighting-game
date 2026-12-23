# Skin, hair and cloth

You make the fighters look alive: the shared code in `src/fighter/*.js` and `src/fighter/shared/` that loads a fighter GLB, moves it and draws it. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skills to read: `threejs-game-rendering` (light, probes, materials), `threejs-character-animation`, `KIT.md`.

You deliver `createFighter({ who, url, skeleton, renderer, quality })`, used by both fighters, which returns everything the plan lists. Work on the pack's own body with a clip of the animation library (`bash tools/fighters/shared/fetch.sh`) until the real ones land, then tune on them.

- **Moving:** the GLB has the pack's 65 joints; the lead's `src/fighter/pack.js` writes a pose into them. Mirror image for the left-looking fighter with correct normal maps, face shapes with quick natural blends, blinking, eyes that follow the opponent and mirror the room.
- **Skin:** light scattering under the surface (soft red edge between light and shadow, light through ears and nose), two highlight layers with a soft ceiling so that nothing burns white, pores up close, veins and tighter muscles when a joint is loaded, redness after hits. Never plastic, never clay.
- **Sweat, dirt, wounds:** sweat builds up over the match, gathers, runs and flies off; bruises, cuts and blood go into a damage picture at the place that was hit, run down with gravity and stay for the match; dust after a fall.
- **Flesh:** a ripple that runs away from the blow; heavy muscles follow a little late.
- **Hair, chain, straps:** bones named `sim_*` swing as a stable simulation with body collision. Never jitter, explode, cut through the body or jump when the fighter turns; correct in slow motion and hit stop, at 30, 60 and 120 pictures a second. Clothes are fitted, so there is no cloth simulation to hide behind: weave, wear and creases must be right.
- **Light:** the kit's directional probes (six directions, `loadProbes`, `lightActors`) plus the live key light and up to 4 flashes. Crisp self-shadowing, dark creases, a clean contact under the feet, a rim that cuts the fighter out of the background.
- **For the finishers:** `xray(amount, bone)` with a believable skeleton inside, `burn(amount)`, `soak(amount)`, `slice(planes)` that really separates the body along planes with a closed inside, `hide(joints)`.
- Every shader is safe: no negative base in a power, no division by zero, no zero vector normalised. Expose `warm(renderer, scene, camera)` that draws every variant once behind the loading picture.
- **Check** in `dev/fighter.html`: face three-quarter close-up, eyes, shoulder dry and soaked, eight pictures after a heavy blow, hair through a spinning kick, wounds after ten hits, x-ray, burn, slice, both facings.
