# Last Rites, for agents

A fighting game for the browser: Three.js, Vite, strict TypeScript, no framework. Read this file first, then the notes on the part you change.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | the game on http://localhost:5251 |
| `npm run check` | types, lint, format and all tests. It must pass before every pull request |
| `npm run types` | the TypeScript check alone |
| `npm run lint` | the ESLint rules alone |
| `npm run format` | puts every file in shape |
| `npm test` | all tests, no browser needed. One file: `node --test test/kits.test.ts` |
| `npm run build` | the finished page in `dist` |

Node 22.18 or later runs the `.ts` files of tests and tools directly. There is no build step for them.

## Where things are

| Folder | What lives there |
| --- | --- |
| `src/sim` | the rules: 60 fixed steps a second, no pictures, no clock, no `Math.random` |
| `src/game` | rounds, menus, computer opponents, replays, the open world |
| `src/anim` | poses: recorded takes (`mocap`), clips written by hand, walking (`roam`) |
| `src/fighter`, `ranger` | bodies, cloth, skin, wounds. Dawn Mage has a rig of her own in `ranger` |
| `src/cinema` | supers, finishers and the camera of a scene |
| `src/fx`, `src/stage`, `src/view` | blood and sparks, the arenas, renderer and fight camera |
| `src/ui`, `src/audio` | interface, sound and music |
| `test` | one test file per part, named after it |
| `tools`, `dev` | asset makers and measuring tools, pages for looking at one part alone |
| `docs/notes` | reasons, measured numbers and traps, by file and function |

[docs/PLAN.md](docs/PLAN.md) has the calls between the parts, [docs/LOOK.md](docs/LOOK.md) how good it must look, [docs/MOCAP.md](docs/MOCAP.md) the recorded fighters, [docs/ONLINE.md](docs/ONLINE.md) online play, [REMIX.md](REMIX.md) how to make a game of your own out of this one.

## Code

- Strict TypeScript only. No new `.js`, `.mjs` or `.jsx` file, also not for a tool or a test.
- No `any`, no `@ts-ignore`, no `@ts-expect-error`, no `eslint-disable`. Say what a value is. Use `unknown` and narrow it when you cannot know.
- No comments in the code. Names, types and tests carry the meaning. A reason, a measured number or a trap goes into `docs/notes/<part>.md`. Licence lines stay.
- Read the notes on a function before you change it, and change the note in the same pull request.
- Import with the real file name, `./math.ts`. Types come in through `import type`.
- Only syntax that disappears when types are removed: no enums, no namespaces, no constructor parameter properties. A class field that only names a type is written `declare name: Type`.
- Look for an existing helper in `src/math.ts` and the folder you are in before you write one.
- New files stay under 1,000 lines. Split a file by what it does before you add to one that is longer.
- A bug fix brings a test that fails without it.

## What must not change by accident

- **The fight.** The same input gives the same fight. When a change to `src/sim` can end a fight another way, raise `REVISION` in `src/sim/limits.ts`, or old replays and online play break. Damage, timing and input windows only change on purpose.
- **A picture never changes a match.** `src/view`, `src/fx`, `src/cinema` and `src/audio` read it.
- **Desktop quality.** Lighter files and passes are for phones and tablets, decided by touch.
- **Shaders.** A new program variant can freeze the game for seconds on Windows. Build it ahead of time (`src/view/ahead.ts`).

## Safety

- The recorded fighters are private. `public/local`, FBX files and takes never go into this repository.
- Only assets that may be shared, each listed in [docs/CREDITS.md](docs/CREDITS.md).
- Start the game muted in every test: `?muted`.

## Pull requests

Every change goes on a branch and through a pull request, never straight to `main`. Keep it small, say in plain words what changed for the player and how it was checked. [docs/WORKING.md](docs/WORKING.md) has the way to landing.
