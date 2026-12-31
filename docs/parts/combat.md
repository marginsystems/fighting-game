# Combat and game flow

You own how the game **plays**: rules and feel in `src/sim/`, computer opponent, controls and the whole flow in `src/game/`, tests in `test/`. Read `docs/WORKING.md` first and follow it: skills, checklist, PRs, clock.
Skill to read: `threejs-character-animation` (movement contract, blends, values).

- **Both blows of the same step are worked out before either is applied.** Today `strike(p, q)` runs first and changes the other fighter, so the left one wins every trade. Fix that first, with a test.
- **Feel:** a press shows on the very next step; generous input buffer; hit stop 4 to 6 steps light, 9 to 12 heavy, 16 to 22 counter and last hit; push-back, hit stun and block stun that make turns clear; easy first combos on one button, deep ones for those who learn. Steps start and stop with weight. Mako slow, armoured, grabs, controls space with the chain; Sable fast, long kicks, air, blades.
- **Slow motion** on counters, knock-outs and supers through the time scale in `src/game/game.js`; input stays responsive.
- **The finisher moment:** after the last knock-out the loser stands dazed, the winner has a few seconds for one of two finishers (`FINISHERS`) with a short, learnable input that is shown and stays shown. Scenes come from `src/cinema/`. Without input the loser falls, and the fall is seen before the result appears.
- **Computer opponent** with five levels that plays like a person: spacing, punishing, anti-air, human reaction time, habits it changes when you repeat yourself. Never reads your input. Same seed, same choices. It also plays both sides for the demo behind the title and for the trailer.
- **The first minute:** a new player lands a hit within five seconds, and one who tries things out wins the first fight more often than not. Hammering one button wins about one in four there and almost never from the second fight on. Short hints with drawn keys or a thumb, which stay until done or closed.
- **Controls:** two players on one keyboard, gamepads (plug in at any time, rumble), touch from the interface, changeable keys, all saved. A lifted finger never leaves a fighter walking.
- **Flow:** title with a demo fight behind it, one player ladder (rising levels, then endless with a win streak), two players, training (dummy behaviour, move list, frame data, hit boxes, refill), pause, settings, entrances, rounds, finisher, result, rematch in one press. No cut to black anywhere. Screens come from the interface through `ui`; you call them and react to `onAction`.
- **Leaving the page** pauses the game and makes it quiet.
- **Quality by itself:** measure the picture time and lower the inner picture size smoothly only when a machine cannot hold 60, and let the floor mirror at half size as long as it is lowered; a computer that can always gets the full picture. When even the smallest size is too slow, the title, the pause menu or the result of a fight says once that the settings have a light picture: the version phones get, chosen by the player only, from the next start on.
- Replays: seed plus input list plays the same match again (`window.replay(data)`, deterministic with `?still` and `film(n)`).
- Score for the arcade: `window.OWA?.score?.(value, { unit, board })` for the best win streak, when a run ends.
- **Tests** that mean something: thousands of steps with random input, same input same fight, no infinite combos, no stuck states, every move reachable by input, time-out and double knock-out, a second round after a knock-out, and a tournament of computer fighters where neither side wins more than 55 percent.
