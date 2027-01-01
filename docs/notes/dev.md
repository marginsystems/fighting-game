# Notes on dev

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## dev/audio.ts

- Every sound on a key, whole moments as the fight sends them, volumes, and the sound of a demo match as a file.
- `button`: a press before everything is loaded waits for it
- `real`: a super or a throw as the game sends it: the real rules and the real scene, played at once without a picture. clock: which step of the scene it is after so many seconds
- `last`: a finisher: the scene itself where the game has it, else how it may send its cues: [seconds, name]
- `taken`: The recorded bodies are not in this repository, so their scenes cannot run here. This is when they send what: seconds, read from the pace of src/cinema/recorded_*.ts

## dev/backdrop.ts

- A dark hall with a bright pour in the middle, painted by hand, so the interface can be judged over something like the real picture.
- `paint.body`: two rough bodies in the light, so there is something to stand clear of

## dev/blow_check.ts

- Measures a plain blow while it plays in dev/cinema.html?still: await import('/dev/blow_check.ts'), then await blow.begin({ who, foe, side, gap, keys, guard }) and blow.step() for every picture. Every step leaves one line in blow.lines: how far the striking limb is from the other body (below zero: inside it), and how deep the two bodies are inside each other. Both are read from the joints that are drawn, whatever rig they belong to.
- `BODY`: from, to, thickness at both ends in metres, and how far the first joint is moved up
- `apart`: the distance between two rounded sticks, looked at in small pieces
- `run`: all of it at once, nothing drawn
- `step.deep`: heads and trunks

## dev/bodies.ts

- Any two fighters of the roster in the real hall, in the poses that show a body, always the same picture for the same call: to compare a new body with an old one. It never makes a sound. dev/bodies.html?still&pair=wren,mako&quality=low await pair('bram', 'sable') other bodies, without a new page pose('jab') the camera of the game: idle jab kick crouch block face lying super (side 0 does it) and taken (side 1 does it to side 0) near(0, 'face', { yaw: 60 }) a close look at one of them: face head chest back hands legs boots body. yaw 0: from the camera, 90: from the front. hurt: after so many blows, wet: 0 to 1. The first picture after a jump of the camera is soft: ask twice, with t: 41 the second time facts() what the bodies are made of, and how many programs the graphics card holds
- `film`: pictures that nobody looks at are not drawn, only the last two: the blur of fast limbs needs the one before
- `strike`: one side strikes, the picture stops `after` steps behind the moment it lands

## dev/cast.ts

- Looks at downloaded bodies next to each other in one light. Only for choosing, nothing here goes into the game.

## dev/cinema.ts

- Plays any scene from any frame, for either side. Address: dev/cinema.html?scene=lastlight&side=0&x=-.6&gap=1.2 (add &still for pictures, &clay for bright bodies that show the poses). It never makes a sound Keys: space stops and goes on, arrow left and right one picture, R again, S the other side. In the console and for sheets: at('lastlight', 84), step(.25), film(3)
- until the hall is there: something for metal and drops to reflect
- from the start of a scene to one of its frames
- `start`: both stand ready, then the real move starts the scene, so that the way in is the one of the game. side 1: the one who does it stands on the right

## dev/clay.ts

- A bright workshop look for judging poses and shots: both bodies in plain two-colour training clothes, a grid on the floor, the walls of the arena, nothing in the dark.
- `LOOK`: skin and cloth, and how far up the cloth goes in the rest pose (arms stay bare)

## dev/fighter.ts

- Register the resize handler after the first pose. A still frame needs a redraw at the new size without advancing the pose.
- Test page for the fighter code: film light, close cameras, any move on any frame. dev/fighter.html?who=pack|packf|mako|sable&light=film|flat|back|probes&face=1|-1&quality=low pack and packf are the plain bodies in public/fighters/base, any other file: url=... For the picture tool: await shot('face'), await play('heavy', 14), await run(30) ... see the end of this file.

### A corner of a dark hall

- `hall`: the light field of the real hall, or an even one before anything is baked
- `VIEWS`: place relative to a bone, where the camera stands, field of view
- `own`: look=<json> tries another look, for who=pack and packf only: Mako and Sable bring theirs in their own files
- one wound by hand: wound('chest', [.12, .1, 0], 1, .02, 3) = bone, place, kind of stamp, size, drops of blood
- a blow on a bone: strike('head', 1, 'heavy')

## dev/fire.ts

- A thrown ball of fire for the test page, whether a fighter has one yet or not: a move and a clip of its own that live only here, never in the game. dev/fx.html?still&stage&muted throwFire('sable', { gap: 3.4 }), then film(n) for each picture of the row: it gathers until step 20, then it flies guard(1) lets side 1 hold its guard up, shoot({ ... }) puts a ball into the air without anybody who throws it, calls() counts everything a picture draws and names the shaders that are new since it was asked last
- `ARMS`: both hands come together at the hip, then the palms go forward. The arms were worked out for the skeleton of each body
- `fireBench.known`: the shaders that were there when calls() was asked first
- `fireBench.whose`: whose shader is it: the things in the hall that are drawn with it
- `fireBench.throwFire`: both: the other one throws as well, late: so many steps later

## dev/first.ts

- The loading screen alone, in the order of the real page: picture, first.ts, then everything else. The load is made up and slow. ?time=5 seconds for all files ?fail one file does not arrive ?bare without a picture ?hold stays at a third
- the live picture, and a stand-in for public/first/*.jpg: the same view

## dev/page.ts

- The first animation timestamp can predate the end of model loading. A negative time step drives facial damping backwards and can stretch skin across the frame. As in the game, each preview advances by at most 50 ms and never goes backwards.
- A shortcut runs in the current input event. The effects and interface pages both report a thrown error or a rejected promise. An unmapped key does nothing.

## dev/fx.ts

- Test page of the hit effects: the real game with two fighters that do what a key says, one key for every call. dev/fx.html one key for every call, Space makes time slower dev/fx.html?still nothing runs by itself. For pictures: await strike('mako', 'C'), then film(1) for each picture of a row
- `quiet`: screens and sound are not needed here: a stand-in that takes every call
- `hall`: a hall of our own with the light that docs/LOOK.md plans for the foundry, so that effects can be judged while the stage is being built: dark steel plates, a hard key from the front left, molten steel pouring behind the middle, a cool moon through the roof. ?stage shows the real stage instead
- `place`: a fresh match with both at a distance that suits the move
- `dot`: n pictures further. Only the last two are drawn (the blur of fast limbs needs the one before), so a long row does not wait for pictures that nobody looks at. One dot is read back, so that the answer comes when the picture is really there
- `strike`:
  - One side (0 left, 1 right) does a move, time runs until something happens to the other (or `until` comes), and stops at the first picture of it. gap: metres between them, at: where on the floor, guard: 'back' to block, 'parry' to turn it aside, dead: the blow ends the round, counter: the other was striking too, air: the other hangs in the air
  - once unseen, to learn when it lands, then with its last two pictures drawn
- `alone`: no fighters in the way: only the effect, for a close look
- `look`: a camera of our own for a close look. look() gives it back to the game
- `cover`: how much of the picture the effects cover right now, 0..1: the same picture with and without them, compared on a grid of 192 x 108

## dev/homes.ts

- Finds for every blow the best way home (src/anim/mocap/home.ts): await import('/dev/homes.ts') in dev/cinema.html?still, then homes(anim, id). tools/anim/homes.ts asks for all of them and writes the table. It plays the end of the blow with the real player, lets go of the take at every step, with every length and into every moment of the stance, and keeps the way in which every hand and foot moves once instead of twice.
- `COST`: what each fault of a way weighs, see faults()
- `LATE`: steps after the rules let go at which the body stands at the latest, and steps before it at the earliest
- `way`: centimetres a hand, a foot and the head travel in every step, once the blow is over: at: step of the blow at which the body leaves it, melt: steps into the stance, clock: moment of the stance planted: how far the feet on the floor slide, and a foot that carries the body alone must not slide at all high: how high the rules have the body in every step of the blow
- `twice`: how much a speed rises again after it has fallen: 0 when it goes up once and down once
- `hangs`: how far a speed stays below what is needed to be home on time: a limb that hangs on the way has to hurry later. 0 for a limb that only gets slower. n: steps until it is there
- `homes`:
  - at: leave the take at this step and no other, and give the speeds of all points too rules: { last: the last step in which it hits, high } from the rules, see tools/anim/homes.ts
  - the best four of the coarse search are looked at closely
- `homes.old`: as it was: any moment of the stance

## dev/kits.ts

- The moves of the kits, picture by picture, in the real hall: where a blow lands, whether the limb is there, and how one take goes over into the next. It never makes a sound. dev/kits.html?still&quality=low (the page is the sheet: --size 1560x1300) blows('wren', 'mako', ['S', 'fS']) per blow one row: the pictures around the moment it lands. side: 1 looks the other way, wall: 1 the other one stands at the wall whole('wren', 'mako', ['S', 'fS']) per move one row: from the stance through the move and back Both return for every blow how far the limb is from the body, in metres: [ahead, up], and how low the feet are
- `look`: the camera stands beside them, as far as the arms reach, and goes along with the one who strikes
- `far`: as far away as the move still reaches, so that the way it makes is seen as well
- `run`: runs a move and hands every step to `each`. Returns the steps on which its blows landed, and on which it was over

## dev/lab.ts

- The lab (open it with ?still): real exchanges from the real game as film strips. await exchange([{ who: 0, move: 'A', gap: 1 }, ...], { n: 12, every: 3 })
- rows: { by: 0 | 1, move, gap, y, block, from, every, then: [[step, side, keys], ...] }
- `set`: sets both up: gap metres apart, standing, full of meter
- `deep`: how deep the bodies are inside each other right now, in centimetres

### Pairs: two takes recorded together. fit() finds how both stood, duo() shows them in the hall

- grip: { picture: ['handR', ...] } which parts of a touch v on which picture. first: the picture both start with
- rows of pictures of two tracks in the hall. rows: { a: [who, list], v: [who, list], from, to, look: [x, y, z], d, yaw }
- fits a recorded pair and shows it from the side, the one who acts on the left. list: [[name, attacker, victim, grips, from, to], ...]
- a whole scene in full pictures of the real game: await show({ by: 0, move: 'G', gap: .9, from: 0, every: 8 }, { n: 20, cols: 5 }). jump: 20 starts the move in the air, that many pictures after the jump began
- the hall from free cameras: await view([[eye, at, fov], ...], cols). places in the world
- takes of one body seen by a still camera: await poses([['K', 'bow', 0, 82], ...], { turn: 90, n: 12 })

## dev/light_check.ts

- Measures the light on both fighters in the running picture. In dev/cinema.html?still: await import('/dev/light_check.ts'), then await lamps.shoot('middle', 'all'). Places: left, middle, right (the fight camera), or 'lastlight@248' for a frame of a scene. Switches: all, live (only the four real lamps), baked (only the baked light), none, or 'no-key', 'no-pour', 'no-door', 'no-moon'.
- no lamp is taken out of the scene: that would build every shader anew
- `tune`: tries other numbers: fill [cold, hot] on the fighters, night (the baked light of the hall: cold rgb, warm), fog, rim, moon. Without anything: as it is
- `shoot`: light, dark and colour of both faces, bodies and of what stands right behind them, in linear light of the finished picture

## dev/looks.ts

- Close pictures of both fighters in the real hall, with the real light and the real last step (open it with ?still). It never makes a sound shot(0, 'face', { yaw: 20, clip: 'idle', t: 0 }) sheet([[0, 'face'], [0, 'hands', { yaw: 40 }], ...], { cols: 4 }) cost()
- yaw 0: from the camera side, 90: from the front of the fighter, 180: from behind the ring. turn: both on the other side
- milliseconds of the graphics card for one picture, with and without the fighters. Short runs that alternate, the best of each counts: another page may be using the card too
- puts another file of the same body in the place of a fighter, its takes stay: await swap(0, 'local/sable-body.glb')
- `VIEWS`: what to look at: joint, a little beside it, how far away, width of the lens

## dev/machines.ts

- The machines and the body in pieces, one at a time, in the light of the hall. Address: dev/machines.html?still. In the console: show('hammer'), run(1), look([x,y,z],[x,y,z], fov)

## dev/mako.ts

- `at`: Mako under film light: the page of the fighter code (dev/fighter.ts) with the looks he has to hold up in. Same address options. For the picture tool: look('face'), look('handR', 'crouch'), fight(3) ... for example node tools/shoot.ts shots/mako.jpg --url 'dev/mako.html?still' --size 900x900 --cols 3 --js "look('face')" --js "look('back')" --js "fight(0)"
- `LOOK`: a bone (or null for the floor under him), a place beside it, where the camera stands from there, field of view

## dev/pack.ts

- Writes the small files of recorded takes. First start `node tools/anim/takes.ts <folder>`, then open this page: it reads the full bodies named in raw/full.json, keeps the takes the game names anywhere, and hands the files to that small server.

## dev/pose.ts

- A bench for animation: any clip, any frame, from any side, in plain light. Nothing here goes into the game. sheet('mako', 'C', { n: 12 }) the whole clip as a strip of frames sheet('mako', 'C', { at: [0, 7, 15] }) exact frames; yaw: turn of the camera, from: 'left' plays it mirrored board([['mako', 'C', 20], ...]) one frame of many clips test('mako', [{ aR: [...] }, ...], o) poses that are not written down yet, each on top of `from` (stance) rows('mako', ['A', 'B', 'C']) whole moves under each other: wind-up, contact (with its hit box), way back

## dev/sable.ts

- Test page for Sable: film light, any clip and frame, fixed looks for sheets. Drag to turn, wheel to come closer. No sound. node tools/shoot.ts shots/x.jpg --url 'dev/sable.html?still' --js 'look("face3")' --js 'look("front")' --js 'pose("C", 14)'
- plays a clip up to a frame like the game does, so cloth and hair are in motion
- `hall`: a dark hall with a glowing gate, a cold window and a low ceiling lamp, only seen as reflections
- `LOOKS`: turn round her (0 from the front, 90 from her right side), height of the camera, distance, field of view, what to look at, how high above it
- `shape`: hands on their own: fists, spread, a grip, held in front of the chest
- `aim.put`: the lights hang around the camera: key high on its left, a cold edge from behind on the right, fire from low behind

## dev/scene_check.ts

- Measures a super while it plays in dev/cinema.html?still: await import('/dev/scene_check.ts'), then await check.begin({ scene, side, x, gap, keys }) and check.next(n) until it says done. keys: a combo that leads into it, like ['A', 'B', 'T']: each press waits for the blow before it to land. Every step of the clock leaves one line in check.lines. Nothing here changes the fight.
- `begin.pair`: who does it and to whom, by the names of the roster, for a mirror match or a guest fighter
- `next`: n steps of the clock. draw: how many of the last ones are drawn. Gives where it is

## dev/speed.ts

- Times the picture on the graphics card, pass by pass and part by part. In index.html?still&muted: await import('/dev/speed.ts'), then await speed.passes('middle'). The clock of the graphics card needs EXT_disjoint_timer_query_webgl2 (Chrome on a real card). Without it only draws, triangles and the time of the processor are counted.
- `nameOf`: what a target is for
- `partOf`: which part of the place an object belongs to
- `go`: a place of the fight, 'blow' (the picture that stands still after a heavy one), or 'lastlight@92' for a step of a scene
- `passes`: the same picture n times. Milliseconds of the graphics card per pass (the middle of all), draws and triangles
- `shaders`: the source of every program that draws a place, named after what it draws first. For tools that count what a compiler makes of them
- `script`: how long the page itself needs for a step, without what the graphics card does. Two computers fight, the same fight every time
- `play`: a real fight in real time for so many seconds: the time between two pictures, and every one that came late with what was going on

## dev/stage.ts

- A still view keeps its drawing buffer for later inspection. Changing the canvas size clears it. Redraw the same camera at zero elapsed time after a resize. With `?run` the next animation frame supplies the picture.

- Looks at the stage alone: await look('fight'), look('left'), look('floor'), film(30). ?free lets the mouse turn the picture, ?dolls puts two dark figures in
- any place: await aim([x, y, z] of the eye, [x, y, z] it looks at, angle of the lens)
- the fight view a little to the side, time stands still: whatever changes between two of these pictures comes from the camera alone
- time goes on without pictures, then one picture is drawn: await go(1.5)
- slow motion: sec seconds of real time at a part of the speed: await slow(1, .15)
- `doll`: a rough grey figure, only to see scale, shadows and rims
- `lamps`: the floor reads the shadow pictures of the fighters. Dolls have none, so it gets an empty one

## dev/stage_air.ts

- Test page for molten steel and air: plain dark stand-ins for the foundry, the same camera and the same last step as the game. ?live runs by itself, ?only=pour or ?only=air shows one part. In the console: film(n), look(name), slow(k)
- the heat scale from 0 to 1.2, written into the points of the mesh as the stage file does it
- how many full screens of pixels each soft thing costs in this view (with the solid things in front of it taken off)
- the scene as the wet floor sees it: a camera under the floor
- `plain`: stand-ins

## dev/stage_crowd.ts

- Test page of the crowd: the fight camera, a dark stand-in for the room, two dummies for the fighters, the same last step as the game.
- run(seconds) lets time pass, look(name) sets a view and draws, film(name, seconds) both
- studio(move, second): the five bodies in one row, all in the same move, on a plain light
- `real`: ?stage puts the crowd into the real stage

## dev/still.ts

- Helpers for looking at the real game picture by picture. Open index.html?still&muted&demo&go=fight, then: await import('/dev/still.ts')
- `wake`: the game pauses itself when the window loses the focus
- `strip`: n pictures, step rule steps apart, as one sheet over the page
- `ending`: a finisher at once. left: who stands left, win: side of the winner, pick: 0 or 1, the first or second of his two

## dev/takes.ts

- Film strips of motion capture takes from the side, the way the game shows them. For choosing takes and finding the moment of contact.
- where the tips are in metres: forward from the hips at the start, up. 30 rows a second
- moment of the farthest reach forward per tip: [frame, reach from the hips, height], the hips travel, the length
- list: ['K', 'jab', from, to] per row. n pictures per row

## dev/trailer.ts

- The trailer, made of the real game and played picture by picture. tools/trailer.ts opens index.html?still&muted&demo&go=fight, loads this file and asks for one picture after the other. Every fight in it is a fight of two computers, played again from its button presses.
- `PIC`: one bar of the music is exactly 100 pictures
- `show`: what of the interface is in the picture
- `quiet`: pictures nobody sees: the game runs on, nothing is drawn but the last one
- `keysOf`: the button presses of a fight between two computers, found with tools/rounds.ts
- `titled`: the title, from the middle of the whip of the camera that leads to it
- `spring`: words of the film, in the typefaces of the game. They come up on a spring, worked out for every picture
- `PIECES`: len: pictures. see: what of the interface. rate(i): speed of time in picture i. cuts: only these pictures of the piece, [from, to]. They begin and end away from the cuts of the scene itself, or a picture flashes up
- `hook`: the end of a finisher comes first: the last cut, she lands in front of us and shuts her eyes, and in the moment he comes apart behind her the title stands there
- `rush`: four rounds between two computers: her counter in bullet time and the chase through the air, his, a parry that turns the fight, and both throws
- `ko`: Mako on his last sliver of health, the crushing finish on the next downbeat, then the replay from the other side
- `heard`: the sound of the piece until now, as base64. It rings on for the time that ran slowly and half a second into the next cut
- `next`: one picture. true: here begins another cut, and the sound until now has to be fetched first

## dev/trailer_music.ts

- The music of the trailer (dev/trailer.ts): the fight piece of the game, cut so that its strong bars fall on the cuts, single blows, the crowd and the hall. Runs in the page of the trailer: `await (await import('/dev/trailer_music.ts')).score()` gives the sound as base64.
- `LOUD`: in the game the music steps back behind the blows, in the film it leads (dB)
- `STARTS`: where every piece begins, in seconds
- `score.song`: the five layers from bar `from` of the piece, between two moments of the film. loud: how loud every layer is
- `score`:
  - the last cut, at once, and she rushes past. Then it is quiet: her closed eyes, a heart, only the low layer, and the piece climbs to the title
  - the title and the two faces
  - the fight: the two high layers come in with the first round
  - the two supers begin on the strongest bar
  - the finishers: the quiet part of the piece, it grows back and breaks out with the last one
  - the end card: two bars, one last blow, and the hall rings
  - people and machines under everything
- `score.say`: the announcer: the title, both names, and the title once more, whispered, when the hall has gone quiet

## dev/ui.ts

- Every part of the interface over a dark picture, joined to a small flow one can click through: title, choice, versus, fight, pause, result. Keys 1 to 9 start things of the fight, letters open a screen at once: t title, c choice, v versus, p pause, m moves, n settings, o training, x result, f finisher, h thumbs. With ?still pictures are made one by one: ui.update(seconds), film(n). With ?roster=sable,mako,vesper these fighters stand in the row of names.
- `mode`: what the game would do with the wishes of the interface
- `film`: moves the page on by n pictures of 1/60 s
