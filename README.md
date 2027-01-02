<p align="center"><a href="https://mergestorm.ai/?utm_source=fighting-game&amp;utm_medium=readme&amp;utm_campaign=built-by"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/mergestorm-dark.svg"><img src="docs/mergestorm.svg" width="96" alt="Mergestorm logo"></picture></a></p>

<h1 align="center">Last Rites</h1>

<p align="center"><b>Built by <a href="https://mergestorm.ai/?utm_source=fighting-game&amp;utm_medium=readme&amp;utm_campaign=built-by">Mergestorm</a></b>, the software factory for AI agents.</p>

<p align="center">
  <a href="https://openwebarcade.com/games/last-rites"><b>Play it on Open Web Arcade</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/marginsystems/fighting-game/releases/latest"><b>Download</b></a> &nbsp;·&nbsp;
  <a href="#how-it-works"><b>How it works</b></a>
</p>

Eight fighters across four arenas: the Foundry, the Shrine, the Night Market and The Crossing.

We published Last Rites as plain JavaScript. That was the wrong way to ship it to other developers, and we apologize. The game, tests and tools now use strict TypeScript. Our merge checks cover types, lint, formatting, file length, tests and the production build. The [code audit](docs/audit.md) explains what changed and which parts of combat we kept intact.

Last Rites is an open-source fighting game for the browser, built with **Three.js** and WebGL 2. It is played from the side like the classics, but everything in it is real 3D: the fighters, the crowd, the molten steel and the wet floor that mirrors them.

[Play it free on Open Web Arcade](https://openwebarcade.com/games/last-rites). Choose **Open world** to walk around among everybody else who is online and challenge them with Space, or share a private room. Play as a guest, or save your fighter to an Arcade account. Keyboard, touch and gamepads work. [How online matches work](docs/ONLINE.md)

<p align="center"><img src="docs/fight.webp" width="880" alt="Sable kicks Mako in bullet time, sparks fly where her foot lands. Then a counter: the camera swings around the blow, he flies into the rail and she follows him into the air"></p>

## The fighters

- **SABLE** is quick. She throws splinters, rushes through half the hall with BLACKOUT and comes up under a jump with RISING EDGE. With **VANISH** she burns to ash and cuts from behind. Her super is LAST LIGHT. She finishes with THOUSAND CUTS or sends you INTO THE GEARS.
- **MAKO** is heavy. He walks through a blow to land his own, nails you with the RIVET GUN, runs you over with FREIGHT and brings the floor down with AFTERSHOCK. With **DROP FORGE** he hauls on a crane chain and a red-hot casting falls where you stood: get off the spot, or block it standing. His super is STEEL MILL. He finishes with the FURNACE or as the BONEBREAKER.
- **VESPER** keeps her rival at range with fire. **GROUNDFIRE** is a burning arrow along the floor: jump it, or block it low. **FLINT** can absorb a blow and close in for a grab. With **HEADSTONE** he hops back and leaves himself standing there in stone; whoever runs or strikes into it turns to stone for a moment.
- **WREN** chains kicks from the floor and handstands. With **HOTFOOT** she strikes burning coals out of the floor and leaves them lying between you: jump over them or wait until they are cold, because no guard helps against a floor. **BRAM** wrestles at close range. When you stay away, **DRAGLINE** tears the floor toward him with you on it: jump, or block it low.
- **GROK** is a machine built around a black hole, and a counter-fighter. With **FORESIGHT** (back + U) he waits for a blow, slips it and answers: an uppercut for a high blow, a knee for a middle one, a hop and an axe kick for a low one. What flies at him flies back. Throws and supers get through, and so do DROP FORGE, HOTFOOT and DRAGLINE. He remembers every blow he caught in the round, shows it as a red shadow the next time and answers it harder. His super MASTERCLASS is six blows in a row. He finishes with EVENT HORIZON, where his golden doubles strike you in the air before a black hole swallows you, or with the FURNACE.
- **DAWN MAGE** fights with fast punches, kicks and lightning. Chain `J`, `K`, `L` and **back + U** on hit for Stormbreak. **Back + U** throws a bolt. Keep it held and she hangs a slow **ball of lightning** in front of their face instead: crouch under it or burst it with a quick punch. When she strikes it herself, it shoots off, and while it hangs there **back + U** sends the bolt under it. With one bar, **back + I** gives a bigger ball at once. With three bars, press `I` for Tempest. Her full [Lost Storm rig](ranger/Mage-Credits.md) uses [in-house motion](ranger/boxing-credits.md). Fights involving her keep throws and supers on the arena camera.

## Fight school

Choose **Fight school** to practise one decision at a time. Get it right three times as the speed rises from 55% to 80% to full speed. A miss explains what to change. **Lessons** pauses a drill. You can resume, switch drills or go back to your run. After a lesson, choose **Try it in a fight** or **Continue run**. Pull the skill off in a solo or online fight to earn a **Used in a fight** mark in Fight school.

| Lesson | What to watch | How to respond |
| --- | --- | --- |
| Block punish | Their heavy swing hits your guard. | Release back and strike low while they recover. |
| Whiff punish | The tip of their swing falls short. | Step just outside its reach and strike before they can guard. |
| Anti-air | Their feet leave the ground. | Hit upward before the jump kick lands. |
| Hit confirm | Your first strike hits or meets their guard. | Follow a hit with a medium strike. Stop if they block. |

A solo result offers a drill or the lesson list. **Find opponent** on the same screen looks for a public match. You keep your place on the ladder until an online duel starts.

## Controls

| | Player one | Player two | Gamepad |
| --- | --- | --- | --- |
| Move, jump, crouch | `W` `A` `S` `D` | arrow keys | stick or cross |
| Light, medium, heavy | `J` `K` `L` | `Num 1` `2` `3`, or `,` `.` `/` | X, Y, B |
| Special (alone, down, forward, back, in the air) | `U` | `Num 4`, or `;` | A |
| Stronger special for one bar, super for three | `I` | `Num 5`, or `'` | right trigger |
| Throw | `O` | `Num 6`, or right `Shift` | left shoulder |

- Hold away from the other one to block. Tap away just before the blow lands to parry it.
- Tap a direction twice to dash.
- Sable, Flint and Vesper each keep their strangest move on back and special.
- When the hall shouts for the end, you have a few seconds: down, down and special, or back, forward and heavy.
- `Esc` pauses. Every key can be changed in the settings, and blood can be switched off there.

## Run it

Use Node 22.20 or later to run the TypeScript tests and tools directly.

```bash
npm install
```

```bash
npm run dev
```

Open [localhost:5251](http://localhost:5251). Run `npm run check` for the full suite, including the production build and its size budget. `npm test` runs just the tests without a browser. `npm run build` writes the game to `dist`.

The [download](https://github.com/marginsystems/fighting-game/releases/latest) is already built: unzip it, run `npx serve` in the folder and open the address it prints.

## Remix it

Tell your AI agent "remix this game, but make Mako a cat". [REMIX.md](REMIX.md) is the guide it needs: how the game is built, where speed, blows, opponents, looks and sounds live, and a worked example with code. Share the result on [Open Web Arcade](https://openwebarcade.com/games/last-rites/remix).

## The fighters in this repository

The source build includes Dawn Mage alongside the free Sable and Mako rigs. Her four model files are in `public/mage/`, with the motion data and the rig driver in `ranger/`. Her internal fighter ID is `ranger`. The Arcade edition also uses Adobe [Mixamo](https://www.mixamo.com) bodies and recorded takes for Sable, Mako, Vesper, Flint, Wren and Bram, and recorded takes for Grok. Those files can ship in the game but cannot be redistributed as raw assets. [docs/MOCAP.md](docs/MOCAP.md) shows how to put your own recorded fighters in.

## How it works

- **The rules run by themselves.** `src/sim` counts 60 steps a second, knows nothing about drawing and gives the same fight for the same keys, so a match can be replayed from its inputs and the computer can play thousands of rounds against itself in the tests. That is how both fighters are balanced.
- **Hit stop.** A blow that lands freezes both fighters for 4 to 12 steps. Camera, sparks and cloth go on, and the body that was hit already gives way inside the stop.
- **Bodies meet.** Every limb has a chain of balls. When two bodies touch they step apart in the same picture, and a blow that lands closes the last gap, so the fist is on the jaw in the picture that freezes ([src/anim/mocap/apart.ts](src/anim/mocap/apart.ts)).
- **Bullet time** slows the clock of the rules, not the picture: everything keeps its 60 pictures a second.
- **Light.** The hall is lit by light baked in Blender, the bounced light of every lamp, the molten steel and the furnace. The fighters read it from a field of light that knows for every 20 cm what arrives from six sides, so a face is lit by the steel that pours beside it and a back by the cold window. Three lamps throw real shadows, sharp at the foot and softer with distance, and four quick lamps follow the sparks.
- **Feet stand.** Every recorded step is read once to find where a sole stands. In the game the legs bend by the last centimetre, so nobody floats or sinks ([src/anim/mocap/feet.ts](src/anim/mocap/feet.ts)).
- **The last blow again.** The poses of the last seconds are kept, so a knock-out can run once more in bullet time from other places, with Dawn Mage too ([src/cinema/again.ts](src/cinema/again.ts)).
- **One pass for the floor.** The wet steel mirrors the hall from a second picture whose near plane lies in the floor.

The Three.js parts of this come from our free [Three.js skills](https://github.com/marginsystems/threejs-game-rendering) for AI agents: light field, wet ground, film camera and character animation.

## Licence

The code is under the [MIT licence](LICENSE). See the [asset credits](docs/CREDITS.md) and [sound credits](public/audio/CREDITS.md) for the sources, licences and generated recordings used in the game.
