# How every session works

1. **First** `git clone --depth 1 https://github.com/marginsystems/threejs-game-rendering` next to this repo and read its `KIT.md` and every `skills/*/SKILL.md` your brief names, completely. They are the owner's own, proven methods. Then read [LOOK.md](LOOK.md), [CHECKLIST.md](CHECKLIST.md) and [PLAN.md](PLAN.md). Only then write code.
2. The base is PR 1 (branch `base`). As long as `src/view/world.js` is not on `origin/main`, work from `origin/base`, afterwards cut your branches from `origin/main`. Fetch before every PR and read `docs/` again when it changed.
3. Change only your own folders (see the plan). What you need from another part goes into your PR text under "Needs".
4. Never push to `main`. Branch, push, open a PR with a short plain description and the checklist lines you checked, then `mergestorm stack adopt marginsystems/fighting-game#<number> --auto-land on --auto-patch off` and `mergestorm stack watch <stack-id>` as one plain background command (no loop, no pipe, no wrapper, no `--max`) until it prints `MS-WATCH LANDED`. On `MS-WATCH ATTENTION` fix the cause yourself (conflict, review finding: check it against the code, fix the real ones, dismiss wrong ones with `mergestorm dismiss` and a reason), push, start the watch again. Go on working while it runs. If `mergestorm` is missing: `npm install -g mergestorm`, its key is already on the machine. Never ask anybody about landing problems.
5. Small PRs, one after the other, in the same turn. Do not stop at the first version that works. After each one: look at your pictures beside the reference, name the five weakest things, fix them.
6. Pictures: `bash tools/setup.sh`, then `node tools/shoot.mjs`. Light checks while you work (`npm test` for what you touched), no GitHub Actions. If the machine cannot run a browser: `mergestorm run --fetch 'shots/**' -- '<command>'`.
7. The game starts muted in every test (`?muted`).
8. Only sources that are free to share (CC0, MIT, Apache, CC-BY, OFL), each listed in [CREDITS.md](CREDITS.md). No MakeHuman, no paid services, nothing from existing fighting games, never clone or run somebody else's game.
9. Delete with `rm` and a full literal path, never through a variable. No em dashes in files, commits or PRs. Never apologise in any text. Never use the word "fair".
10. Design choices are yours: take the best one, land it, say in one line what you chose. Never wait for an answer.
11. End every turn with `STATUS: <working|waiting|needs-you|done|idle> - <one short line>`. When finished, list what landed, what is still below the bar and what you need from other parts.

**The clock (UTC, 24 December 2026):** first full version in the game landed by 01:15, stage and fighters complete enough for the final light bake by 01:45, last changes landed by 03:00. After that nothing new.
