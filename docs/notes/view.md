# Notes on view

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## src/view/ahead.ts

- Shaders ahead of time. three.js builds a program when something is drawn with it for the first time, one after the other, and everything waits: half a minute on a first visit. dry(draw) goes through a picture with all its passes and draws nothing: every program it will need starts to build, all at the same time on all cores. ready() waits for them without holding the page. After that the picture is drawn for real.
- `DONE`:
  - Chrome builds the shaders of a page on a few threads, and on the same ones what it needs itself to draw the page. While a new pair keeps all of them busy and the page shows something it has not shown before, such as a notice, the whole page stands still until the last shader is done: 15 s on a machine with four cores. So while somebody plays one thread stays free, and the programs wait here for their turn. room: how many may be built at the same time. One that is needed at once is built at once. rush: what is asked for now goes before all the others that wait, in its own order.
  - COMPLETION_STATUS_KHR
- `PART`: programs that are drawn with for the first time in one portion behind the loading picture. 4 left the card waiting for the page on a computer, without a limit the page waited for the card up to 6.6 s
- `Turns.forget`: the card was away: nothing of what waited or was being built is there any more
- `Ahead.decimals`: Whole numbers that a shader reads as decimals (the joints of a skin, small texture places) make Direct3D build the vertex shader once more, inside the first picture that shows them: .1 to .2 s each time. The same numbers as decimals need no second one. three.js itself decides the same way which columns it hands over like that
- `Ahead.playing`: from now on somebody plays. Chrome has one thread less than the processor, but at least three
- `Ahead.everywhere`: three.js leaves out what lies beside the picture, and so it gets its program when the camera turns to it for the first time, like the trolley of the crane. Until back() is called nothing is left out for that
- `Ahead.dry`: draw may be async. Whatever it draws until it is done is only prepared
- `Ahead.dry.cuts`: the planes that cut a material are only taken over by three.js when something is drawn. So a mesh without a place asks to be drawn and breaks off (`ENOUGH`) where three.js asks for the name of its program: the planes are set by then, and nothing was built. It really was drawn before, outside of the picture, and its little program stood behind a hundred and fifty others: on a phone the page stood still for up to 1.9 s
- `Ahead.lamps`: three.js files a program under the number of lamps, and it draws the shadows of a picture before it has counted them: in the very first one the number is 0, so whatever throws a shadow got a second program there, built on the spot and never used again. Counted before, the first picture finds the programs that are there
- `Ahead.debts`: what a dry run has built for a scene (`noted`) and nobody has drawn yet: drops, blades, glowing metal, torn pieces. A phone leaves the real run of the scenes out while it loads, and the card makes its own code when something is drawn for the first time. So the first Last Light of a new player stopped three times (82 to 88, 67 to 71 and 54 to 56 ms) and the furnace once for .23 s, right at the blow. Bodies are left out, `kindle` takes care of them
- `Ahead.owes`: false as well when the material has been thrown away since, with an arena that is gone
- `Ahead.pay`: draws one of them for real in place of everything else, in the first target of the kind it was noted in: the code of a card belongs to a kind of target. Gives false when there is nothing left
- `something`: drops and sparks that are not in the air count as none, and with none nothing is drawn
- `empty`: the same the other way round: who is there but has nothing to show has not been drawn. Otherwise the splash of a super counted as done, and stopped it for .14 s on a computer
- `Ahead.some`: Draws for real, but only with programs that are done and that nobody has drawn with yet. Gives how many there were, or false when draw() says that it is not the time yet. A program that is linked is not ready to run: on a Mac the card's own code for it is made when something is drawn with it for the first time, .1 to .4 s for the skin of a fighter, one after the other on a single core. While the others are still being linked that core has nothing to do. most: no more than so many in this picture. behind: how many of it were asked for and are not there yet
- `Ahead.used`: Whether it has been drawn with. What shows through is mixed with what lies behind it, and a card needs code of its own for each way of mixing, although it is the same program: the look inside a body wears the skin once more, but clear
- `Ahead.met`: whatever stands in the picture anyway has been drawn with
- `Ahead.rush`: what draw() asks for is built before everything that waits already
- `Ahead.only`: Draws for real, but nothing except what wears one of these materials
- `Ahead`: said(share): how much is built. only: these programs and no others. One that is thrown away meanwhile is not waited for. draw: a picture whose parts are drawn as soon as they can be
- `Ahead.ready.room`: waits for the card after each portion (createRoom in line.ts). Without it everything that is done is drawn at once. With it the last ones are drawn here too, and said() counts what has been drawn with more than what is built: that is where the time goes
- `STUCK`: ms after which the loading picture no longer waits for the oldest program alone. One that takes long kept a hundred finished ones from the card for up to four seconds. Looking at all of them every time costs more than it brings: each one that is not done is a question to the graphics process
- `Ahead.ready.far`: more programs may be asked for while one waits, the share that was told never goes back
- `Ahead.ready.done`: each question waits for the answer of the graphics process, and it answers late while it builds: so only the first one that is not done is asked again, not all of them sixty times a second
- `Ahead.ready`:
  - pictures are shown: the first question comes when there may be an answer
  - some may have come while we waited
  - the wait goes on all the same
  - the first time a program is used the page asks the driver for everything about it, about 12 ms on Windows. Asked now, also for those that only a scene or a rare blow needs

## src/view/camera.ts

- The camera operator. In a fight it stands at chest height, follows softly and keeps both in the picture; a blow makes it lean in and settle; a long combo draws it closer, lower and around the one who strikes; a body in the air is seen from below; a knock-out gets one slow low swing around the falling body; scenes give it exact shots.
- `HEAD`: head of a jumper above their feet: up to here everybody stays in the picture
- `EDGES`: space kept beside a fighter, how far the camera goes into a corner
- `LOGO`: so much of the width belongs to the logo of the title: it ends at .375, the rest is air for an arm or a leg
- `Director.constructor.brow`: so much of the height is covered by the bars, on a phone held sideways more: a head in the air stays below them
- `Director.constructor.aside`: aside 1: something large stands at the left of the picture (the title), so the fight takes the rest of it
- `Director.reset`: another picture stands in its place at once, also beside the logo
- `Director.free`: the shape of the part of the picture that belongs to the fight
- `Director.fight`:
  - where the calm camera stands for these two
  - small steps do not move the camera
  - a jump is over in .7 s: the camera has to be back in time, or the edge of the picture pushes it with a jolt
- `Director.fight.soon`: a jump and a flight are seen coming: where they will be in a moment counts too
- `Director.fight.lead`: a run is met, not chased
- `Director.fight.least`: whatever the springs do, nobody leaves the picture (the slight look down costs two percent at the top)
- `Director.fight.hh`: On upright screens leave the lower third for both thumbs. The width still follows the distance between fighters.
- `Director.blow`: a blow: a short push in, a nudge along its way, a little roll. A tremble only when it is really heavy. Everything returns by itself
- `Director.lean`: stay close to a place for a moment: a counter, a crushing blow, a super that starts
- `Director.swing`: a heavy counter: the picture swings around the blow while time crawls and is back in its place within a second. Rare on purpose: once in five seconds, never for somebody who wants a calm camera
- `Director.combo`: one more blow of a combo. n: how many so far, dir: where they drive the other one
- `Director.knock`: the knock-out: a slow low swing around the falling body, then back. body() tells where the body is
- `Director.play`: A shot list: [[time, { at, yaw, pitch, d, fov, roll, on }, ease], ...]. Places count from `x`, with +x toward the opponent (`face`). The caller moves shot.t. ease: 'io' (default), 'lin', 'in', 'out', 'snap', 'cut'. on: [side, bone] adds the place of a bone. blend: seconds to come from the fight camera, 0 = cut
- `Director.film`: a scene that works its own camera: look(real) gives { eye, at, fov, roll, focus } in the world for every picture
- `Director.frame`: from "look at this place from there" to the place of the lens itself
- `Director.rolling`: around a combo and under a launched body. The picture always stays wide enough for both
- `Director.leaning.yaw`: as near as it goes with both in the picture. When the angle needs more room than the fight had, the camera gives it
- `Director.whole`: the nearest frame in which these bodies are whole. want: { x, y, d, yaw, pitch, roll, fov }, who: [{ x, lo, hi, air }]: feet, top of the head, room beside them, in metres. Seen at an angle, one of them stands nearer to the lens than the other, so each needs its own distance. A camera that looks up lifts the nearer one and lowers the other, one that leans lifts one side
- `Director.swinging.s`: a knock-out takes over: it fades, it never cuts
- `Director.swinging`: as near as it goes with both from head to foot
- `Director.knocked.o`: the fallen lies long, so they need more room beside them than somebody who stands. Whoever is left standing stays in the picture too, from head to foot
- `Director.update`: base: another view than that of a fight, for as long as it is set (src/view/roam.ts)
- `Director.update.sx`: rx, rz: to the right of the lens. by: the whole picture moves over
- `Director.toScreen`: where a place of the world is on the screen, 0..1

## src/view/feel.ts

- What a blow does beyond its clip: bodies snap and spring back, the picture jolts for a moment. Only looks, no rules.
- `Feel.listen`:
  - a body with springs of its own
  - the one who strikes feels it too, if it was a hand or a foot and not a thrown thing
- `Feel.update`: where the blow is on the screen, and how much is left of the jolt

## src/view/fronts.ts

- What stands in front is drawn first, so the card never works out a point that something else covers afterwards. The picture is the same: solid things hide each other whatever comes first. early(group) a body goes before the hall behind it: boots, belts and guards first, then cloth, then the skin that lies under them. Of each part the side at the camera comes before the far side: a resting body looks along +x and stands sideways in the fight, its right (+z) at the camera. Of the free fighters the one who looks left is its mirror image, so one order serves both. The recorded ones are turned round instead: their order is the other way about for the side that looks left, which costs a little time and changes nothing in the picture. The two-sided parts are marked for the second step frontsFirst(renderer) cloth shows both of its sides, and its triangles lie in the file in any order: up to half of the work went into the inside of sleeves and trousers that the outside covered a moment later. The same mesh in two goes, first the sides that look here, then the others: they show only where one really sees into it. It is the same program and the same target
- `early.sort`: not on touch devices: their chips leave out hidden dots by themselves, and every corner of a suit was worked out twice for it, in the picture and in the mirror
- `TURNS`: skin and everything else: 2
- `early`: metal covers so few dots that it keeps its list, and hair its turn and its list. Nameless are the copies for shadows and movement, which share the shape of their part
- `BANDS`: The triangles of a resting body by how far they lie to its right (z), in steps of 3 cm: arm and leg at the camera, trunk, arm and leg behind it. A new list: wounds and cuts go on with the old one, whose order they know. Phones keep the old list alone, for its memory
- `frontsFirst.meet`:
  - three.js starts with a new state when the browser has taken the card away and given it back
  - where outside and inside meet at an outline they lie at the same depth: the outside keeps the dot
- `frontsFirst`: three.js expects this side everywhere else and never says it again

## src/view/gaze.ts

- The head follows the last complete pose. The eyes can use this frame as soon as both bodies have been placed, including any separation at contact.
- `eye.p`: The free rig already includes its travel along the floor.

## src/view/guests.ts

- The others in the hall. Each of them walks where they walk on their own screen (src/game/roam.ts), and shows the blows they throw there. They jump down from the walkway when they come and back up when they go, so nobody appears or vanishes in the picture.
- `SPARE`: so many bodies wait unseen for somebody who picks the same fighter
- `createGuests`: load(id): a body of its own. dress(bodies, wanted): its shaders, before it is shown. light(): what the place and the blows shine on a body. most: so many are drawn, the rest only have a name
- `createGuests.bring`:
  - one after the other, so that the training never waits for two of them
  - the memory was given back meanwhile
- `createGuests.feed`:
  - the pictures of a body go to the graphics card one by one, so that nobody who arrives stops the training of the others
  - the first picture brings it
- `createGuests.update`:
  - list: [{ id, kit, shadow }] in the order they came. The first ones get a body
  - fewer bodies than before, because this computer is too slow for them: who came last goes back among the names
- `createGuests.update.g`: after a lost connection the same players come again, each with a new match behind them: the body follows that one from now on
- `createGuests.head`: over the head of somebody, in the world. Who has no body here is a name where they are
- `createGuests.clear`: a fight begins: nobody stands behind it. drop: their memory is given back as well

## src/view/line.ts

- `MOST`: How many pictures wait in line in front of the graphics card. A browser lets a page send picture after picture to a card that is busy, on a Mac five of them at 25 a second: what a button does was seen a fifth of a second later, and whoever asks the card something (is this program there?) stands behind all of them. With three in the line the card never runs dry, and the picture shows what was pressed much sooner. full() true: leave this one out, the next one shows more recent keys. Asked once before every picture. Twice as many are too many for anybody: not every browser holds a page back by itself sent() after every picture
- `LOST`: ms after which nobody waits for a card that does not answer
- `createRoom`: for the time behind the loading picture: room(most) marks what has been sent so far and comes back as soon as no more than so many marks are still on their way. The page asks with a timer and is free meanwhile. One on its way (most 1) keeps the card busy while the next portion is prepared
- `SLOW`: ms from picture to picture, on the whole, from where on the line is kept short. A machine that holds 60 has three there for a moment now and then, and gets no picture less for that.
- `createLine.full.count`: A lost card returns null. A slow one still owns each picture until its mark answers.
- `createLine.full`: Even a card that takes seconds per picture should finish before we try again.
- `createLine.sent`: After half a second without progress try one picture. Its mark covers the previous tail too.

## src/view/moods.ts

- `LOUD`: What the faces show while the rules run: calm and watchful at rest, a shout with a heavy blow, tired when much is lost, empty after the last one. Cut scenes set moods of their own.
- `Moods.listen`: a super begins with closed eyes; then they snap open
- `Moods.update`: m: the match, over: what a scene puts in place of the fight, real: true seconds

## src/view/motion.ts

- How far everything moved since the last picture, for the blur of fast limbs. Red and green: way on the screen, blue: distance.
- `z`: what flies in front of a body does not get the movement of the body: a spark stays a spark
- `TILE`: the longest way in each tile, then in the tiles around it
- `Motion.constructor.things`: What hangs on a body and has no joints, such as the knife in a fist: three.js asks this for every mesh right before it is drawn, whenever that mesh came. Without it the last place of another mesh stood here. Only what was in the last picture as well has a way behind it. Everything else starts where it is, so nobody has to say when a thing comes or goes
- `Motion.add`: group: everything whose own movement should blur
- `Motion.drop`: a body that is taken away again
- `Motion.cut`: the next picture has nothing to do with the last one

## src/view/optics.ts

- The camera's film: a target with 4x anti-aliasing in the full picture, checked and not just asked for, and with none in the light one (every phone, and a computer whose player chose it), and the picture that the wet floor mirrors. Both work the way the owner's kit does it (threejs-skills, src/optics.js): the floor is hidden, everything under it is cut away.
- `NO_MIRROR`: meshes on this layer are left out of the mirror picture
- `Optics.constructor.light`: for phones. The mirror picture is half as wide and high, nothing is ever drawn larger than the screen, and of the hall only what lies in the picture or throws a shadow into it is sent to the card
- `Optics.constructor.samples`: no 4x on this card: draw twice as large instead. The light picture is drawn without any: two samples cost 15 % of a picture on Apple's card (Foundry, 585x1051, Jan 1 2027) and the pass that smooths edges runs anyway. Both targets need the same number: one sample in the mirror alone made a picture slower, 4.6 against 3.0 ms
- `Optics.held`: the light picture has its mirror drawn for every second picture only (slip.ts). steady in draw() says that this is the next picture of the same film; warm-ups, and pictures that go somewhere else, always get a new mirror and never leave theirs to the next one: fighters may be dressed in something else for them
- `Optics.size.slow`: this machine cannot hold the full picture and draws a smaller one already. Half a mirror is then what the wavy floor misses least
- `Optics.setMirror`: keeps one `mirror` target for the life of the world and toggles its size to `4x4` when the active stage has `ground: null` (The Crossing), restoring full mirror resolution when entering an arena with a reflective floor, invoked in `world.enter()` strictly after `drop(old)` so no live arena's bound mirror is altered
- `Optics.draw`:
  - ground: the mesh that shows the mirror picture. Without one, no mirror is drawn
  - one set of shadows serves both pictures
- `Optics.draw.moves`: nothing has moved since the mirror
- `Optics.lean`: The near end of the camera lies in the floor, so nothing from below it gets into the mirror (Lengyel, "Oblique View Frustum Depth Projection and Clipping"). A clipping plane would do the same, but then three.js needs a second program for every surface there is

## src/view/slip.ts

- A mirror picture that serves two pictures, for phones. Everything in it costs as much as in the picture itself: a quarter of the whole.
- `slip`: how far the held mirror is looked up beside its place, in parts of the picture. Every floor that shows the mirror adds it (uSlip): steel.ts, floor.ts, shrine/surfaces.ts, night-market/water.ts. A new wet floor has to do the same, or its reflections shake on phones while the camera moves
- `AHEAD`, `DEEP`: the camera has moved since, so what it saw stands elsewhere. One point stands for all of it: ten metres ahead and below the floor, where the mirrored hall is. Measured against a new mirror for 3, 5, 8, 12 and 20 metres: 8 to 12 are the closest in all three arenas, about half the error of no offset when the camera goes sideways, a sixth when it turns
- `MOST`: further than this is a cut or a whip of the camera: a new mirror

## src/view/fewer.ts

- Fewer triangles for the same corners, worked out while loading, for phones. off: how far the shape may move, in its own units. allowed: how far a look may be off where the shape does not move at all. The corners stay, only the list gets shorter, so weights, wounds and cuts go on working.
- bend: how the bones pull at a corner counts as a look, so nothing goes where a limb bends. sewn: the edge of a part stays as it is: where two parts met there were dots of the hall between them

## src/view/lesser.ts

- Three lists for every part of a fighter on phones: all of it for a close look, a shorter one for the fight, where a fighter is 400 dots high, and the shortest for the mirror. Before, a fighter of 131,000 triangles was worked out whole for the picture, the mirror and the shadow.
- All three lists lie in one buffer, and a picture draws a stretch of it. With a buffer for each, three.js described the whole part to the card again whenever the list changed: 200 attributes and 250 buffers a picture
- `lesser`: puts the list in place right before three.js draws, and the old one back after it. A part that has got another list meanwhile (a cut) is drawn with that one
- `DOT`: metres that a dot of the screen covers at the fighter. From here on the shorter list is enough
- `Use`: face and firm get shorter lists. strands stay whole: hair is made of single cards and vanished. small is not in the mirror at all, also while it draws only some of its strands: brows do, and they used to slip in
- `TINY`: square metres. Nails, a ring or a plate of a strap are smaller, and in a mirror half as fine as the picture they are a handful of dots. They still throw their shadow

## src/view/layers.ts

- `NO_MIRROR`: seen by the camera and not by the mirror. `MIRROR_ONLY`: the other way round

## src/view/patches.ts

- Only what lies in a picture, or throws a shadow into it, is sent to the card for it. three.js leaves out a mesh that lies beside the picture as a whole, but the hall came out of its file as one mesh for each material, each as long as the hall. A phone held upright sees a narrow strip of it: of 362,000 triangles 94,000 lay in the picture of a usual fight, and all of them were worked out twice, for the wet floor mirrors them as well. On a phone that is most of the work, whatever size the picture has.
- Triangles per picture in a fight at 390 x 701 and phone quality. The build before this change and the one with it (Jan 1 2027): Foundry 892,889 and 484,527, Shrine 1,209,953 and 626,413. Night Market had other guests in the two builds, so it was counted in one build with the patches off and on: 587,000 and 424,000. The pictures are the same to the dot in Shrine and Night Market, and at most 8 dots differ in the Foundry.
- `PATCH`: triangles in a patch, as they follow each other in the file. What belongs together stands together there, so a patch is small. The list itself stays as it is: surfaces that lie on each other keep their order.
- `LEAST`: a smaller mesh is not worth a look. `ROOM`: metres that a leaf or a rope may swing out of its box. `BUSY`: triangles that are measured between two pictures, not more. `LONG`: metres from a thing to its shadow, at the most.
- `boxesOf`: middle and half size of the box around each patch, in the numbers of the mesh itself. A mesh without a list of corners has them in a row.
- `sidesOf`: five sides, four numbers each: how many metres inside of it a place lies. Left, right, bottom, top, and near: in the mirror that one is the floor, and what lies below it never shows.
- `seenFrom`: the same sides as a mesh sees them that stands at world, still in metres.
- `reaches`: does a box reach over all five sides? far: how much nearer to each side its shadow may lie.
- `stretches`: which patches show, as stretches of the list, in corners. One patch between two that show goes along, that is cheaper than a stretch of its own. shades: for a shadow, the pictures that it may fall into.
- `Strewn`: a plant or a lantern that is there many times. Those beside the picture are left out, one by one. `after()` gives the hall its own lists back, for it moves its lanterns by their numbers. A hall that sets `frustumCulled = false` on them says `userData.strewn = true`.
- `patches`: `take(group)`: this hall stands in the picture from now on. `before(cameras)` and `after()` stand around each picture, with all cameras that look at the hall for it. Without an `after()` the last picture broke off half way.
- `patches.inOneCall`: three.js says what it wants to draw of the mesh, and the card gets the stretches of it instead. Safari and Chrome take them all in one call.
- `patches.isAsMeasured`: what has got another shape or another list meanwhile is drawn whole. So is everything with `frustumCulled = false`, which is how the programs are made ahead (`ahead.ts`).

## src/view/post.ts

- From the raw picture to the finished one: creases, lens, motion, glow, film tone, grade, clean edges, and the big gestures of a fight (impact frames, a push toward the blow, the cut through the whole picture).
- `HEAD`: tap: none of these pictures has smaller copies of itself, so the level is said and not looked for. A plain look asks the neighbouring pixels, and Direct3D then runs a loop to its end on every pixel, however early it could stop

### Dark creases where surfaces meet, measured in metres

- `at`: exact pixels, or flat floors shade themselves

### Lens: what is not in focus melts into soft discs. uKeep: that many metres before and behind the focus stay as sharp as they are drawn, so that a whole head or body is crisp and only the hall melts

- `FILL`: a small lamp out of focus is a ring of dots after that: neighbours fill the gaps between them, and nothing sharp is mixed in
- `b`: single hairs are thinner than a dot of the depth picture: whatever touches something sharp in front of it stays sharp too
- `crisp`: At the outline of something sharp a dot holds a part of the body and a part of the hall. The body keeps its part, the rest comes from the melted hall: with the sharp hall in it, a line of dark or bright dots runs around everybody
- `k`: light that bounces inside a crease is warm
- `back`: what stands well behind the fighters steps back a little, so that they are read at once. What glows there keeps its light
- `o`: how far a dot belongs to the hall: a streak goes through the hall and leaves the fighters sharp

### Everything together

- angle, how far the halves slide, width of the gap, light of the edge
- the jolt of a blow on top of what a scene asks for: streak, split colours, scratches, flash, and where it landed
- a short streak toward the blow or along the pan
- red runs a little ahead in the streak, blue behind, as in a lens
- hot air and the hardest blows bend the picture
- the picture itself is cut in two
- fine scratches of light at the border of the picture, all running to the blow. They never reach the fighters
- one or two frames in pure black and white
- `curve`: the film curve: a firm dark end, a straight middle, a soft shoulder (the form of Uchimura's curve for Gran Turismo). uToe: end of the dark part, length of the straight part, how firm the dark is
- `film`: each colour through the curve alone bleaches and turns red to orange; the brightest alone keeps the colour but looks like plastic. Half of both, and what is far too bright goes white
- `smear`: how many dots something smears while the shutter is open. What is slower than a strike stays sharp: the hall while the camera follows, a body that walks
- `blur`: fast limbs smear along their way, still things stay sharp (after McGuire 2012)
- `half_`: enough looks that they need no noise between them
- `gl`: soft glow stays as it is, but forty bright sparks side by side never lay a veil over what is behind them

- `seen`: phones have no picture for this step to read: creases and lens are not for them, so the step before this one only made the hall step back a little. That is done here instead, one pass over the whole picture less

### Stairs that are left at very bright edges, then a touch of sharpness

- four looks per dot have smoothed the quiet edges already, this is for the glaring ones
- sharper within the range of the neighbours: an edge gets steeper and never a halo
- `Post.constructor.lens`: focus: metres, open: radius of a far point in pixels at 1080p
- `Post.constructor.soft`: metres to the fighters, how much darker and how much greyer the hall behind them is
- `Post.hall`: the hall that stands in the picture from now on
- `Post.size`: w, h: dots that are drawn, W, H: dots of the canvas
- `Post.render`: The whole picture. ground: mesh with the mirror picture. warp: group that bends the picture. real: seconds since the last picture
- `Post.finish`: the shutter stays open equally long at every frame rate

## src/view/roam.ts

- The picture of the hall while nobody fights: bodies that walk any way they like, and a camera that goes along with me.
- `walk`: One body at its place in the hall. man: { x, y, z, yaw, speed, turn, dance }, f: the fighter of the match that plays its blows, a: how far between two steps. While that one stands, the body wears the gait, and a blow melts out of it and back into it
- `settle`: back into the lane of a fight
- `spring`: Follows softly from the front, a little above. It never leaves the hall: near its wall the camera stays and looks further down
- `createEye.far`: held upright there has to be room for somebody beside me

## src/view/skills.ts

- The skills in the picture: who burns up is not drawn while she is gone, a figure of stone stands where somebody left it, and who touches it turns to stone. It only reads the match. The surfaces are a chapter in the programs the fighters have anyway (fighter/shared/craft.ts), the ash, the fire and the rubble come from fx/craft.ts.
- `ashAt`: how much of a body has burned up at step t of a move
- `second`: a move whose second half is another take: out of the statue, up for the second arrow
- `FADE`: steps of a move in which a body burns away, in which it is whole again, and in which the camera has caught up with it; seconds until the pieces of a statue are gone; how far under the floor it waits until the card has drawn it once
- `leaves`: whether somebody leaves a double of stone. Then the program for it is needed (world.ts)
- `Statue`:
  - The body of somebody once more, in a pose that is copied once, all of stone. It shares every picture, every vertex and every program with the body, so the driver has nothing to build when it is raised. Only its shadow falls to pieces with it: that is a small program of its own
  - for the shadow box: nothing as long as it waits under the floor
- `Statue.constructor.part`: single hairs are no stone, and its mouth is shut
- `Statue.dress`: rich: stone is built. Then it has a shadow, and it is drawn under the floor once more
- `Statue.wear`: under the floor it wears stone, so that nothing is new when it stands there. It grows out of the body in the body's own programs
- `Statue.raise`: it stands where the rules have it. The picture may have shown the body a little beside that place: the difference melts away
- `Skills.constructor`: world: scene, fx, cast. Everything is found again when others step into the ring
- `Skills.listen`:
  - the crane: a chain is let down to a hand, a casting comes down, and breaks on what it meets
  - the floor: he tears it toward himself, and somebody comes along
  - the storm: a ball is wound up in another way than a bolt
  - the coals: they lie, somebody burns their feet, they are out
- `Skills.pose`: the pose of a fighter. Stone does not move: it keeps the picture in which it was caught, and only falls
- `Skills.eyes`: where the camera thinks they are: somebody who is gone wanders over to where they will come out, and what is missing when they do melts away, so that it does not have to jump
- `Skills.update`: over: poses of a scene or of the replay. dt: slowed seconds
- `Skills.update.gone`: burning up and coming back. A picture right after the jump would smear the body over the whole way
- `Skills.update.hidden`: only what a skill has hidden comes back here: a scene hides bodies too, a finisher the one it took apart
- `Skills.update.to`: stone grows over a body from step to step, and falls off it when it is free
- `Skills.crane`:
  - who hauls has the chain in the hand from the moment the place is chosen until a few steps after the last one has been let go
  - the foot that is further out is the one that scrapes
- `Skills.state`: what the replay keeps of a body besides its pose

## src/view/slots.ts

- Textures that many materials share keep one slot of the card. three.js counts from 0 for every material, so the room, the light volumes and the shadow pictures of a fighter sat somewhere else for each of some sixty materials and were bound again each time. Counted in the Foundry on the light version, one picture: 564 `bindTexture` and 508 `activeTexture` before, 320 and 270 with it, for 115 `uniform1i` more
- `places`: the slots above those of three.js. One shader may use 16, the card has at least 32. The last one stays free: three.js works there when it has not bound anything yet
- `Place.id`: the number of a texture and not the texture itself. Otherwise sixteen pictures of the last arena would stay in the memory of a phone
- `Known.first`, `second`: the first two materials that used it. The third makes it shared. Whoever lost a slot has to be seen with three of them again
- `settle`: a slot changes its owner only after `AWAY` materials without it, some eight pictures. So nobody loses a slot in the middle of a material, and the mirror, which is drawn for every second picture, keeps its own
- `hold`: shadow samplers that compare stay out: a card refuses two kinds of sampler on one slot, and the same picture can be read both ways
- `allocateTextureUnit`: three.js counts on for a shared texture too. Otherwise the textures after it would move by one and every program would have to be told

## src/view/sparing.ts

- `WIDE`:
  - Sends the card only what has changed. three.js compares single numbers with what it sent last, but never the lists of a shader (lamps, flashes, wounds, shadow matrices): they went out again for every material of every pass, about a third of all the work the processor had with a picture. The picture is the same to the bit, because a program keeps what it was given.
  - how many numbers one entry has: float, vec2, vec3, vec4, mat4
- `sendList`: u: the list as three.js knows it ({ addr, size, type }), v: flat numbers, or vectors, colours or matrices. Gives back whether it was sent
- `sendList.put`: each number is written first and then compared, so that both sides are rounded the same way
- `lampsOff`: the four lamps for flashes are off in nearly every picture. three.js still told every program of a fighter where each of them stands, as the camera sees it, so once for the picture and once for the mirror. On the light version a program hears it when one lights up, and once more when all are out
- `sparing`: three.js does not hand out the class that does this, but every program that was built knows it. Returns false as long as there is none

## src/view/unseen.ts

- Parts of a body that lie outside of a picture are not sent to the card for it. three.js does that for things that stand still; the bodies are bent on the card, so nobody here knew where their corners land. In the picture that the wet floor mirrors this is most of a body: in a usual view of the fight only feet and shins lie in it, and heads, hair, chests and arms were still moved, corner by corner, for nothing. A corner lies between the places where its joints would put it alone (MOVE in fighter/shared/glsl.ts). So each joint gets a ball around all corners that listen to it, once for each part. When all balls of a part lie beyond one side of the picture, the part does as well. When in doubt it is drawn: ROOM is for muscles, flesh that lags, waves of a blow, the face and hair in the wind
- `ballsOf`: a list of joint, middle of its ball (x, y, z, in the resting body) and radius
- `outside`: pose: four rows of as many turns, moves and so on as there are joints (fighter/create.ts). world: where the body stands. True when nothing of the part can lie in the picture
- `outside.u`: the side of the picture as the body sees it
- `met`: A card makes its own code for a program when something is drawn with it for the first time in a kind of picture (ahead.ts): if a head came into the mirror for the first time when its owner falls, the fight would stand still for it. So a part is left out only after it has been drawn there once, as it is now. witness() sits next to the card: what is only prepared or put off does not get so far
- `shades`: three.js draws all shadows with one material of its own and hands it the picture of each thing in turn. A thing without one leaves the last picture where it is, and it is sent to the card along with it. When an arena is gone, that would be one of its pictures: back on the card for nothing, and nobody would ever take it away again. So the shadows forget it
- `gone`: draws a picture of the scene without the parts that lie outside of it. A body that falls apart is drawn whole: its pieces fly by themselves. In the Light version three.js draws the shadows of the bodies in the same go, so what casts one stays there
- `unseen`: the balls of a large part take a few ms: one part for each picture

## src/view/world.ts

- Puts the picture together: stage, both fighters, effects, camera, last step. It only reads the match, it never changes it.
- `waiting`: How many finished fighters wait unseen for the next choice. One takes about 130 MB of pictures at full quality and 40 MB in the light one. A phone keeps only the one who stood there last, and only while the choice is open (thin). With three made ahead it grew by 430 MB in the seconds after a tap on a name, and Safari closed the page
- `FIRST`: who stands there when the game starts
- `createWorld`:
  - passes `depth: false, stencil: false` to `WebGLRenderer` because all 3D passes render into offscreen targets and only depthless fullscreen quads draw to the default framebuffer
  - `world.render(target = null)` returns early when the context is lost or `(!target && document.hidden)` so hidden tabs stop GPU submissions while offscreen captures still run
  - the log of every shader costs the start of the built game about a second and a half on Windows
  - What the bodies need comes beside the files of the stage. Asked for only when the place stood, it was a second and a third trip, and the line had nothing to do in between
  - waits unseen, clean, until somebody chooses it again
  - The cinematic director and event listeners retain this exact array.
- `createWorld.begun`: the fighters do not wait for the place, except the one who takes something of it (`needsStage`). Its files take five seconds on a line of 40 Mbit, theirs are there earlier, and making two of them is one to two seconds in which the page had nothing to do but wait
- The bones for the look inside, 1 MB, are not asked for here. They come while the card builds the shaders (game.ts, rehearse), before that they only take the line away from what everybody waits for
- `createWorld.back`: The browser may take the card away and give it back empty. Whatever comes before everybody is there is made up for at the end
- `createWorld.solid`: both have a body of balls, so blows end on it and nobody stands in the other one. Only the plain free figures have none
- `createWorld.gather`: Windups track the casting hands up to the simulation's release frame.
- `createWorld.dressPair.lane`: her rig keeps to the lane the other one leaves free
- `createWorld.dress`: Newcomers get their shaders while the others go on: one picture with them in it that draws nothing (ahead.ts), then the wait. Without it the first picture of a new pair stood still for 25 s on Windows. The look inside and the fire are asked for as well, but nobody waits for them: only a finisher needs them. For somebody who has been chosen they come after the picture he appears in, a bite after each picture while they enter the ring and between the rounds, and never while two fight (room): to lay the bones into a body takes a phone two seconds, half of the wait
- `createWorld.dress.unseen`: a body that stands in the ring already stays there
- `createWorld.deepen`: the same for the two a phone starts with. Until it is through, a finisher leaves the look inside out
- `createWorld.dress.deep`: go: whether anybody still needs it. While its programs are asked for the look inside must not hide
- `createWorld.dress.ripen`: what a fighter was spared before he appeared (see `MocapBody.ripen`), at most 3 ms in a picture and then the next one. Once for every body, also for the two that the game starts with. It goes on during a fight, because a step is small and the alternative is a blow that works out its own clip. It waits while another fighter has been chosen and is not there yet, and it ends with the body: whoever flicks through the fighters does not pay for the ones left behind. It counts as laying, so the quality does not take it for slow drawing
- `createWorld.dress.after.rest`: not while somebody fights, and not while another fighter has been chosen and is not there yet. On a slow phone the bones of the one before took half a second from the one somebody was waiting for, and whoever is left behind needs none
- `createWorld.dress.pictures`: their pictures go to the card one by one, or the first picture with them in it stands still for up to .4 s
- `createWorld.wear`: Stone is a program of its own (fighter/shared/craft.ts), and only a double of stone shows it. It is asked for as soon as somebody who leaves one stands in the ring, before what only a finisher needs, and nobody waits for it. Built is not enough: a card makes its own code for a program when something is drawn with it for the first time (ahead.ts). So each body is drawn in stone once, right before an ordinary picture that covers it (render)
- `apart`, `STILL`: one surface of the body at a time, eight pictures apart, seven ordinary ones in between. All seven of Flint in one picture were a stop of 468, 469 and 475 ms in the choice on the very first visit (phone, this Mac, empty shader cache), one by one the longest is 89, 94 and 101 ms. It is stone about a second later, long before anybody can touch a double
- `createWorld.harden.h`: while it is grey it stays grey, a body that is away for a moment would not be drawn, and its double comes with the next picture
- `createWorld.harden`: who went away in the middle and is back, and who came meanwhile
- `played`: first what a super needs, because it can come in the first round: the black picture on white once for each pair, then the surfaces of the scenes (`Ahead.pay`), one in a turn. The black one is drawn as the super shows it, without the hall: with its lamps in the scene three.js would build it anew, .15 s on the page itself
- `open`: the look inside the next body that has not been drawn with, one program. True as long as there is somebody left
- `inked`: whose shape has been drawn in black
- `createWorld.lit`: The look inside a body and its fire are only built while the game loads on a phone, or when a newcomer comes, and a finisher that showed them for the first time stood still for a second and more. So they are drawn with once in the moments when nobody plays and a finisher is still far: while the names stand there, and between two rounds. One program each time. A computer has done that behind the loading picture
- `createWorld.veil`: The picture that stands there now lies over the next ones and melts away: nobody jumps from one frame to the next when another fighter comes. A second change in the middle of it takes along what is left of the first

### Another arena while the game goes on. arrive() builds it beside the one that stands there, enter() melts it in, and the old one gives its memory back.

- `createWorld.within`:
  - Both are never in the picture together: with twice the lamps every shader would have to be another one
  - whoever has looked for lamps in there looks once more
- `createWorld.drop`: wanted(): whether anybody still waits for it. said(share): how far it is. It gives nothing when it was called off, and throws when it did not come, or when the browser took the card away meanwhile (again: it is worth another try)
- `createWorld.arrive`:
  - on a phone nobody waits unseen while two arenas are there
  - and each of them draws once, one in a picture: the card makes its own code for it then (ahead.ts)
- `createWorld.arrive.pictures`: its pictures go to the card one by one, unpacked before, so that the one that is shown goes on
- `createWorld.enter`: nobody fights now and no scene plays (src/game/arenas.ts)
- `createWorld.sketch`: the picture as it is now, small and unseen
- `createWorld.shine`: what the place and the blows shine on a body
- `createWorld.stand`:
  - both stand where the rules have them, but never inside each other
  - A strike has finished aiming. Only separate a real overlap, once, while the defender recoils.
- `createWorld.stand.lying`: even a super can freeze a get-up
- `createWorld.guests`: How many of the others in the hall get a body. A phone has the memory for one more
- `createWorld.taped`: can the last blow of a round be shown again? Then every body keeps its pictures (src/cinema/again.ts)
- `createWorld.size.k`: share of the canvas that is really drawn. The canvas itself is only touched when it changes, because that is what stops the picture
- `createWorld.size`: drawn: dots of height the sparks and lines measure their thickness by
- `createWorld.listen`:
  - Anchor sparks to the approaching limb before effects and camera hear the event.
  - the camera goes to somebody who has no entrance scene (src/game/flow.ts): they do a short move of their own. It begins with a cut, so nothing melts into it
- `createWorld.update`:
  - m: the match, a: how far between two steps (0..1), df: steps since the last picture, dt: slowed seconds, real: true seconds over: what a scene puts in place of the fight, [{ name, t, key, x, y, ... }, ...]. over.fix(cast, spots) may move the solved bodies so that they touch, over.by is the side that strikes in it (a replay names none: in slow motion the smear of a kick would hang there like paint)
  - a scene counts from another place: the body stays where it is
  - A recorded body needs a separate root, a procedural rig already has world travel in its pose. Contact solvers require like rigs.
- `createWorld.update.o`: the last blow once more: kept poses instead of clips. What the body did before waits and goes on
- `createWorld.wander`: The hall while nobody fights: I walk around in it, and so does everybody else. The match m only plays my blows, the one it needs across from me is not there. me: my place now (src/game/roam.ts)
- `createWorld.back`: The hall paints its pictures again by itself (stage/index.ts), the bodies are made again from their files. Until then nobody is drawn, for half of a body is a horror. The new ones melt into the picture

## src/view/seer.ts

- `Seeing`: everything Grok's Foresight shows on and around his body. It feeds `src/fx/foresight.ts` and drives `uOwn2` of his shader: y charge, z a surge after a catch or a landed answer, w how many moves he remembers (1 at four).
- `Seeing.owns`: in a fight only `Seeing` writes Grok's charge, `MocapBody.charge` is left out for him. A full meter alone gives 0.6, so that a stance, a catch or the super can still go up to 1. In the open world `Seeing` rests and `charge` lets the glow fade.
- `Seeing.caught`: the event arrives before the body moves on, so the shell that breaks still holds the pose he stood in.

## src/view/echo.ts

- `shaped`: the copy is made in pieces of about 4 ms over several pictures and kept with the body. In one go it held a picture for up to 160 ms when Grok was picked. Shared echo geometries are reference-counted across `Echoes` instances and disposed only when the last user releases them.
- `merging`: one lighter copy of the whole body. Vertices on the border of two cells are doubled and every cell hangs on one bone, so the pieces part cleanly when the copy breaks.
- `CELL`: pieces of 13 cm. Some cells carry one more triangle, marked by a `hair` value of 2 and up, which is hidden until the copy falls apart and then flies off as a sliver of glass.

## src/view/omen.ts

- `Omen.watch`: when the opponent begins a move Grok remembers, a red copy shows where that blow will arrive.

## src/view/fracture.ts

- `FRACTURE`: `uStill` drains and darkens only what lies behind the fighters (the alpha of the joined picture), `uSplit` breaks that background into shifted panes, `uBars` closes cinema bars.

## src/view/horizon-doubles.ts

- `RiteDoubles`: the golden doubles of EVENT HORIZON. Orders come through `staging.rite`.
- `RiteDoubles.aim`: the doubles strike from the floor, lifted 10 cm at most. Until the blow lands the double is moved every picture so that fist or foot meets whatever part of the loser is at that height, with 1 cm of give, measured with the same balls as in the fight. `miss` keeps that gap. For this the loser sinks to about 20 cm over the floor before the blows begin.
- `RiteDoubles.overlap`: in every picture the double is pushed back out of the body: 1 cm of give against head and trunk, 4 cm against arms and legs. `sunk` keeps the deepest overlap with head and trunk.
- `RiteDoubles.prepare`: the golden shell of the loser is made beside the `Omen` and kept, so that nothing is built in the middle of the scene.

## src/view/victim.ts

- `victimOf`: what the golden doubles need to know about the loser, for a recorded body and for Dawn Mage alike: the joints in the world for the balls they aim at, and a body for the golden shell. Her joints already hold her lane, so the z of her group is not added again.

## src/view/mage-husk.ts

- `huskOf`: Dawn Mage as a body the echoes can copy, for the golden shell that breaks. Her skin is baked once into the pose of `MageRig.rest`, scales included (1.24 for the body, 0.86 for the head), so at run time a turn and a place for each bone are enough.
- `huskOf.sources`: one garment at a time, so that the work spreads over several pictures before the fight. It is made only when she meets the recorded Grok.
