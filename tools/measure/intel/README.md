# What a picture costs on built-in graphics

Counts the work of one picture of the fight on a chip from Intel, on a computer without any graphics card. It tells which part of the picture to make cheaper and whether a change paid off. It does not tell pictures per second: measure those on a real card with `tools/speed.mjs`.

```bash
bash tools/measure/intel/build.sh
CHROME=/opt/pw-browsers/chromium node tools/measure/intel/count.mjs --at middle --out before.json
CHROME=/opt/pw-browsers/chromium node tools/measure/intel/count.mjs --at middle --before before.json
```

`build.sh` needs Ubuntu 24.04, about five minutes and 2 GB in `/tmp/intel-count`. `CHROME` is only needed where Playwright has no Chromium of its own. `--at` takes the places of `dev/speed.js` (`left`, `middle`, `right`, `close`, `blow`, `lastlight@92`), several with commas. `--query quality=low` counts the Light version. All options stand at the top of `count.mjs`.

## How it counts

| File | What it does |
| --- | --- |
| `census.js` | Runs in the page. Asks every program where its corners land and lays the triangles on the dots, in the real order and against the real depth picture. Gives for every draw how often its program runs. |
| `compile.c` | Hands the shaders of the page to the driver of Intel that is part of Mesa. Mesa's own no-op device stands in for the chip, so the driver compiles and nothing is drawn. |
| `count.mjs` | Multiplies the two, for an Iris Xe (`0x9a49`) and a UHD 620 (`0x5917`), and prints passes and parts. |

- **seen:** dots of which at least one look is not hidden, once per triangle. **run:** the same in blocks of 2 x 2, because no chip works out fewer. Small triangles make this several times larger.
- **at best:** what `run` would be if the nearest thing always came first. The distance between the two is what a better order can save.
- **inst:** millions of instructions, each for 8 or 16 dots at once, whichever the driver managed. **cycles:** how long the threads take, in millions.

## What the numbers cannot tell

- Both are upper bounds. The compiler counts every branch as taken and guesses that a loop runs ten times. A shadow loop that is skipped for most dots looks far too dear, above all in cycles. Compare before and after of the same program, and say what really runs.
- What a program throws away by itself (`discard`: hair, wire, the crowd) is counted as if it stayed.
- Waiting for memory, writing the picture and the work on corners are not in it.
- A Mac or a phone hides what is covered before it runs anything, unless the program can throw dots away. There `seen` depends on the order only for the fighters and the crowd.
- Windows takes another compiler of Intel behind Direct3D. The size of a change is similar, the exact number is not.
