# Notes on tools

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## tools/anim/body.ts

- A primitive can omit its material. An explicit index must refer to an input material. Clamp normal components before packing so a rounding overshoot cannot turn +1 into a negative byte.
- Makes the small file of a recorded fighter from the full private one: body, joints and pictures, without the takes. node tools/anim/body.ts <full.glb> <small.glb> [pictures to leave out: shine gloss glow] Needs cwebp. Both files stay outside of this repository, see docs/MOCAP.md. It never writes over a file that is there.

## tools/anim/materials.ts

- A texture carries its sampler. Two textures may share the converted picture but wrap or filter it differently. Texture slots retain their settings when the packer remaps indices, including normal scale, transforms and occlusion strength.
- Both specular maps use the shine option. A material can keep ambient occlusion when the gloss map is omitted. The body stores just the first UV and skin influence sets. Unsupported references and non-triangle geometry must be handled before packing.

## tools/anim/glb.ts

- The binary chunk may have up to three trailing bytes of padding. The declared buffer length limits both image extraction and vertex reads. Explicit strides must be multiples of four between 4 and 252 bytes. A tightly packed accessor without a stride uses the element width.
- The stride generator blends adjacent keys. Only the default and explicit `LINEAR` modes are supported. Rejecting `STEP` and `CUBICSPLINE` at import prevents the generator from changing the motion between keys.
- Normalization belongs to the accessor. A signed byte range has two encodings of -1, so decoding divides by 127 and clamps the lower end. Indices and joints stay integers. Texture coordinates must be decoded before testing their range.
- Both the accessor offset and its address in the buffer must align with the component width. The reader rejects sparse data because it reads only contiguous or interleaved elements.

## tools/anim/homes.ts

- Writes src/anim/mocap/home.ts: node tools/anim/homes.ts [port] [fighter,fighter] [clip,clip]. Needs the recorded fighters in public/local. Run it again when the keys of a blow or a stance change (score.ts).
- `OWN`: its take brings the leg home by itself, keyed by hand for the jab that follows
- `rules`: the blow itself, by the rules: when it hits for the last time and how high the body is in every step

## tools/anim/takes.ts

- Receives the packed takes from dev/pack.html and writes them into a folder outside of this repository: node tools/anim/takes.ts <folder> [--count N]. Closes on POST /done or once N files are written.

## tools/audio/render.ts

- Renders sound without anybody listening: a demo match, or moments from dev/audio.ts, as wav files. node tools/audio/render.ts out/match.wav 60 seconds, seed 1 node tools/audio/render.ts out/match.wav --seed 3 --seconds 90 --cast sable,mako node tools/audio/render.ts out/ --moments all every moment of the check page, each as a file node tools/audio/render.ts out/hits.wav --only hits,body only these groups node tools/audio/render.ts out/shrine.wav --stage shrine with the sounds of the Shrine

## tools/blows.ts

- Films plain blows from the camera of the game and measures where they end: does the fist stop on the body, or go through it? node tools/blows.ts shots/before --cases 'sable-mako:0:1.1:A+B+C,ranger-mako:0:1.1:A' --size 960x540 --every 1 --parts 3 A case is who-foe:side:gap:keys, and :guard behind it when the other one blocks. keys: a string, each press waits for the blow before it to land. dA is down and A, fS forward and S. cases all: every plain move of everybody against everybody, --cases hers: only those with Dawn Mage measure 1 draws nothing and only writes the numbers. Prints one line for each blow: how deep the limb is inside the body, below zero is inside.
- `read`: one line for each blow that met something: the limb that came closest in the picture of the contact, how far it was from the body then and in the freeze, the deepest it ever got, and how far the head of the other one went

## tools/measure/camera.ts

- What the fight camera shows, counted over many computer rounds with the real rules and the real camera. node tools/measure/camera.ts [rounds] [aspect]
- throws, supers and finishers have cameras of their own
- `send.m`: the same calls as in src/view/world.ts and src/cinema/index.ts

## tools/measure/intel/census.ts

- Runs in the page of the game before anything else (count.ts puts it there). census.take() draws one picture and tells for every draw what a graphics chip has to work out for it. Every program is asked where its corners land (transform feedback), and the triangles are then laid on the dots here, with four looks per dot and the depth picture that is there at that moment, as a chip does it: seen dots of which at least one look is not hidden: so often the program runs, once per triangle and dot run the same in blocks of 2 x 2 dots, because no chip works out fewer at a time. With small triangles this is several times more front triangles that look here and lie in the picture, of all tris Nothing is really drawn meanwhile, so a machine without a graphics card needs seconds and not minutes. It does not know what a program throws away by itself (discard), so hair and wire count a little too much
- only: passes whose triangles are laid out, all others are only counted. best: the depth pictures of the last count stay, so this one tells what would be left if nothing that is hidden in the end were ever worked out
- `corners`: where all corners of a draw land: x, y, z, w each
- `lay`: lays triangles on the dots. idx: corners of the triangles, at: corners(), step: corners per copy
- `lay.tri.m0`: the value of an edge at a point is -(ex * (px - vx) + ey * (py - vy)). Tiles that lie wholly outside of one are left out at once
- `take.wrap.s`: counter-clockwise dots have a positive area here

## tools/measure/intel/count.ts

- What a picture of the fight costs on a chip from Intel, without one: dots that are worked out x what Intel's own compiler makes of the program that does it. See README.md. First: bash tools/measure/intel/build.sh node tools/measure/intel/count.ts --at middle,right,lastlight@92 --out after.json --before before.json Options: --at places of dev/speed.ts, --query 'quality=low' (more of the address), --size 1440x810, --cards 0x9a49,0x5917, --rows 25, --dir /tmp/intel-count, --port 5260, --out file, --before file (an older --out, for the difference)

### The compiler: what each of them is made of. The driver writes one line for each width it managed (8 or 16 dots at a time)

- a program that is missing would look as if it cost nothing
- `pick`: of two widths the chip takes the one that needs less for a dot

### The bill. inst: millions of instructions, each for 8 or 16 dots, the way the chip works them off. cycles: how long threads take for it, millions

- `named`: two pictures need not have the same draws (a part of a body may lie outside of the second), so each one looks for itself in the other: the same part with the same program, counted from the first

## tools/real.ts

- Plays the built game the way a player gets it and tells how smooth it is: a fresh browser, the real loading, then two computers fight and use everything they have. It starts muted. node tools/real.ts dist shots/real --size 1920x1080 --seconds 60 --quality high --touch 0 Writes report.json: how long the start took, pictures a second, and every picture that came late with what was going on. --profile 1: what the page was doing meanwhile
- picture full: always the whole picture, as in the settings of the game. --seed n: the same fight every time, as far as the pace of the machine allows
- the game reads this choice once, while it starts

## tools/roam/pose.ts

- The stride sampler evaluates local translation, rotation and uniform scale at each key time. Scaling a parent moves its children. The rig can store rotations and positions, so the sampler rejects nonuniform scale and matrix joints instead of losing shear. Rotation uses shortest-path spherical interpolation.
- The offline generator reads uncompressed float samples in increasing time order. The checked-in movement data stays fixed until the generator is run with the source take.

## tools/roam/strides.ts

- node tools/roam/strides.ts <UAL1_Standard.glb> Every bone is kept as its turn away from the T pose, in the axes of a fighter (+x ahead, +y up, +z own right), so any skeleton that knows its own T pose can wear it.
- a round begins where the right foot is furthest ahead, so that walk and run melt into each other step by step
- `CLIPS`: clip, pictures a second, and the metres one round covers in the edition of the library with root motion
- `side`: it looks along +z, a fighter along +x
- `ball`: the height of the soles above the floor: ball and heel, against the T pose
- `swing`: The recording stands ready for a fight, one foot far behind the other. Nobody waits like that in a hall: both feet come closer together, and the legs find their way to them
- `closer.hips`: and with them the hips a little higher
- `calm`: loose fingers: how they hang while somebody stands, seen from the hand

## tools/rounds.ts

- Finds rounds between two computers that are worth filming (the replays in dev/trailer.ts): node tools/rounds.ts [rounds] [level] [pattern] Prints the best stretches of a fight, and the best last blows. Each line: seed, first step, points, what happens. pattern: only lines that fit it, like 'SC!.*slow-counter' S and M: whose blow. ! counter, ^ throws into the air, ~ lands in the air, # the last one
- `play`: the same fight as keysOf() in dev/trailer.ts
- `last`: a blow on somebody who lies there is no end

## tools/shoot.ts

- Takes pictures of a page and puts them on one sheet. node tools/shoot.ts shots/name.jpg --url 'index.html?still&muted&demo' --size 960x540 --cols 3 --js 'await look("front")' --js 'await look("side")' Each --js runs in the page, then one picture is taken. window.ready (a promise) is awaited first. One expression prints its value; several statements in one --js print what they `return`. Options: --scale .5 (size on the sheet), --each dir (also keep single pictures), --wait 200 (ms before each picture), --port 5250, --touch 1 (the page sees a phone: a finger as the main pointer, so the lighter hall and the thumb buttons are there)
- `box`: a machine without a graphics card needs other flags
- `server`: a cache for each port: two sheets at a time would throw away each other's

## tools/speed.ts

- Measures how fast the game draws on this machine and writes report.json. It starts muted. node tools/speed.ts shots/speed --size 1920x1080 --places middle,right,blow,lastlight@92 --parts middle --play 30 --quality high passes 30: pictures per place, --parts: places to take apart by what is drawn, --script 900: steps for the time of the processor, --play 30: seconds of a real fight, --vsync 0: as fast as it can clock 600: holds an NVIDIA card at that many MHz while it runs, to stand in for a weaker one (needs the rights for nvidia-smi). --memory 405: its memory too shaders middle: writes the source of every program that draws that place, for tools that count what a compiler makes of them stage and --local: folders copied over public/stage and public/local first. --shot 1: keeps a picture of every place. --js: runs in the page before anything is measured

## tools/options.ts

- Only a numeric field requires nonblank input. An empty string can clear a text option. Use a literal zero for a numeric zero.

## tools/supers.ts

- A crashed page in serve mode ends the process with failure so the server cannot keep routing jobs to it. A single run can finish its browser cleanup before returning failure.
- Films both supers from the camera of the game and measures them. One folder per case: pictures named by the step of the clock, sheet.jpg, film.mp4 (when ffmpeg is there) and trace.json. node tools/supers.ts shots/before --cases 'lastlight:0:-.6:1.2:T,steelmill:1:3.1:1.0:A+B+T' --size 960x540 --every 2 --sheet 4 --parts 3 A case is scene:side:x:gap:keys, and :who-foe behind it for others than Sable and Mako (lastlight:0:-.6:1.2:T:sable-vesper). side 1 stands on the right; x counts toward the wall in front of the one who strikes. Every case runs in --parts processes at once, each draws its share of the picture numbers. serve 2 keeps that many browsers open with the game loaded, on port 5261. Later calls with --use 1 hand their cases to them and are done in the time the pictures take; --fresh 1 takes src/cinema/recorded_*.ts anew first, --reload 1 the whole page. looks file.json: [[name, js], ...] runs each line and keeps one picture of it, name.jpg, and what it answered in looks.json. --size counts for the call. js runs once after loading (with --use 1: before the cases). measure 1 draws nothing and only writes the numbers: all cases side by side in one minute.
- only the bodies count then
- `shoot.o`: the options of the call, [from, to] the share of the pictures this page draws
- `cut`: all jobs of a call, each page takes the next one when it is free
- `CONFIG`: one server for all pages. Everything they take from three.js is bundled before the first one opens: a bundle that is made anew under an open page breaks it

## tools/trailer.ts

- Films the trailer (dev/trailer.ts) picture by picture in Chrome with the real graphics card. The dev server has to run on port 5251. node tools/trailer.ts <folder> [--only hook,rush] [--sheet 12] [--sharp 1.5] --sheet: only every 12th picture, small, to look at a piece before it is filmed node tools/trailer.ts <folder> --only music only the music again (dev/trailer_music.ts) node tools/trailer.ts <folder> --join trailer.mp4 the filmed pieces, their sounds and the music become one film. Needs no browser Filming leaves one film without sound for every piece and one sound for every cut. --sharp: how many times larger the pictures are drawn than the film is
- `FIT`: pictures come as JPEG (matrix 601, full range), films for the web are 709
- `glue.sounds`: every sound at the picture where its cut begins. It rings on into the next one, half a second long
- `glue.loud`: as loud as films on the web are, with no peak over -1 dB
