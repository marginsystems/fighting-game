# Camera and finishers

You direct the game: the **fight camera** in `src/view/camera.js`, and the **supers, throws, entrances, win poses and finishers** in `src/cinema/`. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skills to read: `threejs-character-animation` completely, `threejs-game-rendering`, `threejs-cad-machinery` (the machines you kill with).

The owner asked for "AAA style camera work, hit stops, bullet time" and "unique finishers, over the top type finishers". Calls in `docs/PLAN.md`; the timing of supers and throws is in `CINEMA` and `FINISHERS` in `src/sim/moves.js`.

- **Fight camera:** fighters fill 60 to 65 percent of the picture height, chest height, slight look down, about 32 degrees lens. Follows softly, never loses a fighter or a jump, frames corners well, pushes along heavy blows and settles. A knock-out gets one slow low swing around the falling body. Calm: no constant shaking, never inside a wall or a machine.
- **Choreography** in our own system: keys on frames like `src/anim/sable.js` and `src/anim/mako.js` (shorthand in `src/anim/rig.js`). Two bodies touch for real: write a helper that pins a hand to a throat, a foot to a chest, a body to a hook, and solves the rest. Weight, wind-up, contact, follow-through; planted feet; no limb through a body.
- **Shots:** six to eight per super in ten seconds or less, wide lens close to the bodies, limbs crossing the camera, one silhouette picture at the hardest blow, one look inside the body. Bullet time: time nearly stops, the camera moves on through hanging sweat, sparks and rain.
- **Supers:** Sable "LAST LIGHT" (a storm of kicks and blades that ends with one quiet cut), Mako "STEEL MILL" (chain, ram, lift, the floor breaks).
- **Four finishers**, started from the exact fight picture, in this very foundry:
  1. Sable, "THOUSAND CUTS": the rain stops in the air. She walks through the hanging drops around him, a thin line appears wherever she passes. She sheathes the last blade, time starts, every cut opens at once and he comes apart while the rain falls red.
  2. Sable, "INTO THE GEARS": a kick carries him across the hall into the turning gears. They catch, slow, strain, sparks everywhere; the camera rides on a tooth of the wheel. The machine wins.
  3. Mako, "FURNACE": he hooks the loser with the chain, drags them to the furnace, kicks the door shut, a shadow beats against the glowing window. The crane lifts a steel casting of the loser out of the mould; he rings it like a bell with his knuckles and it bursts.
  4. Mako, "BONEBREAKER": he catches the loser out of the air; three blows in near-standstill with a look inside, bones giving way one after the other; then under the drop hammer, his boot on the release.
  Make them better than this text. Violence is over the top and theatrical, never sexual, never about real groups of people. With blood off they work with sparks and dust. Nobody is simply squashed, scaled or faded.
- Entrances for both (three to four seconds), win poses, a dazed loser waiting for the finisher.
- Everything can be skipped, nothing jumps between two pictures, no cut to black, each scene flows back into the fight or the result.
- Start with the stand-ins, then retune on the real bodies. Machines are `stage.props`, body tricks `xray burn slice hide soak`, effects `src/fx/`. A small hook in `src/view/world.js` or `src/game/game.js` is fine in its own small PR.
- **Check** in `dev/cinema.html`, which plays any scene from any frame: a sheet with a picture every quarter second for every scene. Look at each as a film editor would, beside the reference.
